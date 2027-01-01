import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/uiora/avatar/avatar";
import { Badge } from "@/components/uiora/badge/badge";
import { BookCard } from "@/components/site/book-card";
import { getCached } from "@/lib/api/server";
import { mediaUrl, siteUrl } from "@/lib/site";
import styles from "@/styles/site-shell.module.css";
import profileStyles from "@/components/site/profile.module.css";

export const revalidate = 300;

type Params = { params: Promise<{ username: string }> };

interface ProfilePayload {
  user: {
    id: number;
    username: string;
    display_name: string;
    bio: string;
    website: string;
    avatar_attachment?: number;
    created_at?: string;
  };
  /** 头像直链，后端已解析成公开存储地址。 */
  avatar_url?: string;
  profile?: { signature: string } | null;
  works: {
    id: number;
    title: string;
    cover_url: string;
    synopsis: string;
    status: string;
    total_words: number;
    total_chapters: number;
    bayesian_rating: string;
    rating_count: number;
  }[];
  level?: { level: number; points: number; next_points: number };
  badges?: { name: string; icon?: string }[];
}

async function getProfile(username: string): Promise<ProfilePayload | null> {
  return getCached<ProfilePayload>(`/user/profile/${encodeURIComponent(username)}`, {
    revalidate: 300,
    tags: ["catalog", `profile:${username}`],
  });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { username } = await params;
  const data = await getProfile(username);
  if (!data) return { title: "用户不存在", robots: { index: false } };
  const name = data.user.display_name || data.user.username;
  return {
    title: `${name} 的主页`,
    description: data.user.bio || data.profile?.signature || `${name} 在站内的作品与动态。`,
    alternates: { canonical: `${siteUrl()}/u/${data.user.username}` },
    openGraph: { type: "profile", title: name, description: data.user.bio || undefined },
  };
}

export default async function ProfilePage({ params }: Params) {
  const { username } = await params;
  const data = await getProfile(username);
  if (!data) notFound();

  const name = data.user.display_name || data.user.username;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    alternateName: data.user.username,
    description: data.user.bio || undefined,
    url: `${siteUrl()}/u/${data.user.username}`,
    sameAs: data.user.website || undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className={profileStyles.hero}>
        <Avatar name={name} src={mediaUrl(data.avatar_url)} size="xl" />
        <div className={profileStyles.info}>
          <div className={profileStyles.nameRow}>
            <h1 className={styles.pageTitle}>{name}</h1>
            {data.level ? (
              <Badge tone="info" size="sm">
                Lv.{data.level.level}
              </Badge>
            ) : null}
          </div>
          <p className={styles.muted}>@{data.user.username}</p>
          {data.user.bio ? <p className={profileStyles.bio}>{data.user.bio}</p> : null}
          {data.profile?.signature ? (
            <p className={styles.secondary}>{data.profile.signature}</p>
          ) : null}
          {data.user.website ? (
            <a
              href={data.user.website}
              rel="nofollow noopener"
              className={profileStyles.website}
            >
              {data.user.website}
            </a>
          ) : null}
          {data.badges && data.badges.length > 0 ? (
            <div className={profileStyles.badges}>
              {data.badges.map((b) => (
                <Badge key={b.name} tone="neutral" size="sm">
                  {b.name}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <section className={profileStyles.section}>
        <h2 className={styles.sectionTitle}>作品</h2>
        {data.works.length === 0 ? (
          <p className={`${styles.muted} ${styles.spacedSm}`}>还没有公开作品。</p>
        ) : (
          <div className={`${styles.grid} ${styles.gridTight} ${styles.spaced}`}>
            {data.works.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
