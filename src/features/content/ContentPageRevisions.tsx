"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { MarkdownBodyClient } from "@/components/site/markdown/markdown-body.client";
import { pagesApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import { timeText } from "@/lib/site";

import styles from "./content-pages.module.css";

/**
 * 快照历史与回滚。
 *
 * 回滚不是「把线上指针拨回旧版本」，而是「以旧内容再发布一次」：
 * 指针回拨会让 revision_no 的语义断裂，也会让「第 N 次发布是什么内容」
 * 在审计上无法解释。因此这里的按钮文案是「以这一版重新发布」。
 */
export function ContentPageRevisions({
  pageId,
  onClose,
}: {
  pageId: number | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<number | null>(null);
  const [confirmRev, setConfirmRev] = useState<number | null>(null);

  const list = useQuery({
    queryKey: ["content-page-revisions", pageId],
    queryFn: () => pagesApi.revisions(pageId as number),
    enabled: pageId !== null,
  });

  const detail = useQuery({
    queryKey: ["content-page-revision", pageId, preview],
    queryFn: () => pagesApi.revision(pageId as number, preview as number),
    enabled: pageId !== null && preview !== null,
  });

  const rollback = useMutation({
    mutationFn: (rev: number) => pagesApi.publishRevision(pageId as number, rev),
    onSuccess: async () => {
      setConfirmRev(null);
      await queryClient.invalidateQueries({ queryKey: ["content-pages"] });
      await queryClient.invalidateQueries({ queryKey: ["content-page", pageId] });
      await queryClient.invalidateQueries({ queryKey: ["content-page-revisions", pageId] });
      onClose();
    },
  });

  const items = list.data?.data.items ?? [];

  return (
    <Dialog
      open={pageId !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        title="发布历史"
        description="每次发布都会生成一份不可变快照。回滚会以所选内容重新发布，产生新的一次发布记录。"
      >
        {list.isLoading ? (
          <p className={styles.muted}>正在读取发布历史…</p>
        ) : items.length === 0 ? (
          <p className={styles.muted}>还没有发布记录。首次发布后，这里会保留每一版内容。</p>
        ) : (
          <div className={styles.revisions}>
            {items.map((item) => (
              <div key={item.revision_no} className={styles.revisionRow}>
                <div className={styles.revisionMain}>
                  <span className={styles.revisionNo}>第 {item.revision_no} 次</span>
                  <span className={styles.revisionTitle}>{item.title}</span>
                  <Badge tone="neutral">v{item.version}</Badge>
                  <span className={styles.muted}>{timeText(item.published_at)}</span>
                  <span className={styles.hash}>{item.content_hash.slice(0, 8)}</span>
                </div>
                <div className={styles.revisionActions}>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPreview(preview === item.revision_no ? null : item.revision_no)}
                  >
                    {preview === item.revision_no ? "收起" : "预览"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      rollback.reset();
                      setConfirmRev(item.revision_no);
                    }}
                  >
                    以这一版重新发布
                  </Button>
                </div>
                {preview === item.revision_no ? (
                  <div className={styles.preview}>
                    {detail.isLoading ? (
                      <p className={styles.muted}>正在读取该版本…</p>
                    ) : detail.data ? (
                      <MarkdownBodyClient source={detail.data.data.body} />
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {confirmRev !== null ? (
          <Alert tone="warning" title={`以第 ${confirmRev} 次发布的内容重新发布？`}>
            <div className={styles.stack}>
              <p>线上内容会立即切换为该版本，当前编辑态不受影响。</p>
              {rollback.isError ? <p>{apiErrorMessage(rollback.error)}</p> : null}
              <div className={styles.actions}>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRev(null)}>
                  取消
                </Button>
                <Button
                  size="sm"
                  loading={rollback.isPending}
                  onClick={() => rollback.mutate(confirmRev)}
                >
                  确认重新发布
                </Button>
              </div>
            </div>
          </Alert>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
