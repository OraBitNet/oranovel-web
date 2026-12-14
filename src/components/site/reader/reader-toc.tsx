"use client";

import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";

import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Select } from "@/components/arc/select/select";
import { siteCatalogApi, type TocLastRead, type TocPage } from "@/lib/api/site";
import { accessLabel, accessTone } from "@/lib/site";
import styles from "./reader.module.css";

/** 每一窗的章数。100 章约十几 KB，够铺满一屏还留出滚动余量。 */
const PAGE_SIZE = 100;

/**
 * 抽屉里滚动的是 Arc Drawer 的 body（overflow:auto），不是我们自己的容器：
 * 向上找第一个真正可滚动的祖先，跳过那些内容还没撑开的中间层。
 */
function scrollParentOf(node: HTMLElement | null): HTMLElement | null {
  let el = node?.parentElement ?? null;
  while (el && el !== document.body && el.scrollHeight <= el.clientHeight) {
    el = el.parentElement;
  }
  return el && el !== document.body ? el : null;
}

/**
 * 阅读器目录。
 *
 * 书可能有上千章，因此这里**不一次拉全书**：服务端先给含当前章的一窗，
 * 之后的「加载更多」由 useInfiniteQuery 按页续接。搜索与选卷都是服务端
 * 过滤（转成新的 query key 从头取），客户端不再持有整本数组。
 *
 * 条目本身是服务端拼好的链接，点击由 Link 预取下一章。
 */
export function ReaderToc({
  bookId,
  currentId,
  currentNo,
  initial,
  lastRead,
  onNavigate,
}: {
  bookId: number;
  currentId: number;
  currentNo: number;
  initial: TocPage;
  lastRead: TocLastRead | null;
  onNavigate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [volumeId, setVolumeId] = useState(0);
  const currentRef = useRef<HTMLAnchorElement | null>(null);

  // 输入防抖 250ms：每一击都发请求会把目录接口打满。
  useEffect(() => {
    const timer = window.setTimeout(() => setQ(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  // 默认视图（不搜索、不限卷）直接用服务端给的首屏窗口，打开抽屉不发请求。
  const isDefaultView = volumeId === 0 && q === "";

  const toc = useInfiniteQuery({
    queryKey: ["reader-toc", bookId, volumeId, q, isDefaultView ? currentNo : 0],
    queryFn: ({ pageParam }) =>
      siteCatalogApi.toc(bookId, {
        page: pageParam as number,
        pageSize: PAGE_SIZE,
        // 只有默认视图按当前章定位；搜索/选卷是新集合，必须从第一页开始。
        current: isDefaultView ? currentNo : undefined,
        volumeId: volumeId || undefined,
        q: q || undefined,
      }),
    initialPageParam: isDefaultView ? initial.page : 1,
    getNextPageParam: (last) => (last.page * last.page_size < last.total ? last.page + 1 : undefined),
    // 首屏窗口从当前章所在页开始，前面的章节需要单独往前翻。
    getPreviousPageParam: (first) => (first.page > 1 ? first.page - 1 : undefined),
    initialData: isDefaultView ? { pages: [initial], pageParams: [initial.page] } : undefined,
    staleTime: 60_000,
  });

  // 默认视图没有额外数据时回落到服务端给的首屏窗口；搜索/选卷是新集合，
  // 加载期间必须是空列表，否则会先闪一下「当前章附近」再跳走。
  const pages = useMemo(
    () => toc.data?.pages ?? (isDefaultView ? [initial] : []),
    [toc.data, initial, isDefaultView],
  );
  const items = useMemo(() => pages.flatMap((page) => page.items), [pages]);
  // 卷摘要与总数不随窗口变化，取第一页即可。
  const meta = pages[0] ?? initial;

  const volumeOptions = useMemo(
    () =>
      meta.volumes.length <= 1
        ? []
        : [
            { value: "0", label: `全部 · ${meta.total} 章` },
            ...meta.volumes.map((volume) => ({
              value: String(volume.id),
              label: `${volume.title}（${volume.chapter_count} 章）`,
            })),
          ],
    [meta.volumes, meta.total],
  );

  // 把当前章滚到视野中间。抽屉里滚动的是 Arc Drawer 的 body，因此用 rect 差值
  // 计算 —— offsetTop 依赖 offsetParent，在抽屉里会算偏。
  useEffect(() => {
    if (!isDefaultView) return;
    const row = currentRef.current;
    if (!row) return;
    const scroller = scrollParentOf(row);
    if (!scroller) return;
    const top = row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2 + row.clientHeight / 2);
  }, [currentId, isDefaultView]);

  // 往前翻是「在列表上方插入一页」：不补偿滚动位置的话，读者眼前的内容会突然
  // 向下跳走一屏。插完把位置补回相同高度，视线停在原处。
  const earlier = useRef<{ scroller: HTMLElement | null; height: number } | null>(null);
  useLayoutEffect(() => {
    const pending = earlier.current;
    earlier.current = null;
    if (!pending?.scroller) return;
    pending.scroller.scrollTop += pending.scroller.scrollHeight - pending.height;
  }, [items.length]);

  const loadEarlier = () => {
    const scroller = scrollParentOf(currentRef.current);
    earlier.current = { scroller, height: scroller?.scrollHeight ?? 0 };
    void toc.fetchPreviousPage();
  };

  const showLastRead = Boolean(lastRead && lastRead.chapter_id !== currentId);

  return (
    <div className={styles.tocPanel}>
      <div className={styles.tocSearch}>
        <SearchField
          label="搜索章节"
          value={query}
          onValueChange={setQuery}
          placeholder="章名或章号"
        />
      </div>

      {volumeOptions.length > 0 ? (
        <Select
          label="分卷"
          hideLabel
          value={String(volumeId)}
          options={volumeOptions}
          onValueChange={(value) => setVolumeId(Number(value))}
        />
      ) : null}

      {isDefaultView && showLastRead && lastRead ? (
        <Link
          href={`/books/${bookId}/chapters/${lastRead.chapter_id}`}
          className={styles.lastRead}
          onClick={onNavigate}
        >
          <span className={styles.lastReadLabel}>上次读到</span>
          <span className={styles.lastReadTitle}>
            第 {lastRead.chapter_no} 章 · {lastRead.title}
          </span>
        </Link>
      ) : null}

      {toc.hasPreviousPage ? (
        <div className={styles.tocMore}>
          <Button
            variant="ghost"
            size="sm"
            disabled={toc.isFetchingPreviousPage}
            onClick={loadEarlier}
          >
            {toc.isFetchingPreviousPage ? "正在加载…" : "加载前面的章节"}
          </Button>
        </div>
      ) : null}

      <nav className={styles.tocList} aria-label="章节目录">
        {items.length === 0 ? (
          <p className={styles.tocEmpty}>{toc.isLoading ? "正在加载目录…" : "没有匹配的章节。"}</p>
        ) : (
          items.map((entry, index) => {
            const label = accessLabel(entry.state);
            const current = entry.id === currentId;
            // 多卷时才插卷标题：绝大多数作品只有一个「正文」卷，插了只是噪音。
            const newVolume = volumeId === 0 && entry.volume_id !== items[index - 1]?.volume_id;
            return (
              <Fragment key={entry.id}>
                {newVolume && meta.volumes.length > 1 ? (
                  <p className={styles.tocVolumeHead}>{entry.volume_title || "正文"}</p>
                ) : null}
                <Link
                  href={`/books/${bookId}/chapters/${entry.id}`}
                  ref={current ? currentRef : undefined}
                  className={styles.tocRow}
                  data-current={current ? "" : undefined}
                  aria-current={current ? "page" : undefined}
                  onClick={onNavigate}
                >
                  <span className={styles.tocNo}>{entry.chapter_no}</span>
                  <span className={styles.tocName}>{entry.title}</span>
                  {label ? (
                    <Badge tone={accessTone(entry.state)} size="sm">
                      {label}
                    </Badge>
                  ) : null}
                </Link>
              </Fragment>
            );
          })
        )}
      </nav>

      {toc.hasNextPage ? (
        <div className={styles.tocMore}>
          <Button
            variant="ghost"
            size="sm"
            disabled={toc.isFetchingNextPage}
            onClick={() => void toc.fetchNextPage()}
          >
            {toc.isFetchingNextPage ? "正在加载…" : `加载更多（${items.length}/${meta.total}）`}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
