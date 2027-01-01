"use client";

import { useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { CopyButton } from "@/components/uiora/copy-button/copy-button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/uiora/drawer/drawer";
import { JsonViewer } from "@/components/uiora/json-viewer/json-viewer";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { opsApi } from "@/lib/api";
import { ApiError } from "@/lib/api/client";
import type { OpsLogItem } from "@/lib/api/types";

import { CATEGORY_COLOR, CATEGORY_LABEL, LEVEL_META, formatLogTime } from "./types";

interface LogDetailDrawerProps {
  selected: OpsLogItem | null;
  onClose: () => void;
}

/** The row is shown at once; the full record (with metadata) replaces it when it arrives. */
export function LogDetailDrawer({ selected, onClose }: LogDetailDrawerProps) {
  const row = useDrawerItem(selected);

  const detail = useQuery({
    queryKey: ["ops-log", row?.category, row?.id],
    queryFn: () => opsApi.getLog(row!.id, row!.category),
    enabled: !!row && Boolean(row.id) && Boolean(row.category),
    staleTime: 60_000,
  });

  const item = detail.data?.data ?? row;
  const level = item ? LEVEL_META[item.severity] : undefined;

  return (
    <Drawer
      open={selected !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DrawerContent
        title="日志详情"
        description={item ? item.summary || item.action : undefined}
        side="right"
      >
        {item ? (
          <div className="stack">
            <div className="form-group">
              <div className="form-row">
                <span className="form-row-label">时间</span>
                <span className="num">{formatLogTime(item.time)}</span>
              </div>
              <div className="form-row">
                <span className="form-row-label">级别</span>
                <span>
                  <Badge tone={level?.tone ?? "neutral"} dot>
                    {level?.label ?? item.severity}
                  </Badge>
                </span>
              </div>
              <div className="form-row">
                <span className="form-row-label">分类</span>
                <span>
                  <Badge color={CATEGORY_COLOR[item.category]} size="sm">
                    {CATEGORY_LABEL[item.category] ?? item.category}
                  </Badge>
                </span>
              </div>
              <div className="form-row">
                <span className="form-row-label">动作</span>
                <span className="mono">{item.action || "无动作"}</span>
              </div>
              {item.target_type || item.target_id ? (
                <div className="form-row">
                  <span className="form-row-label">对象</span>
                  <span className="mono muted">
                    {[item.target_type, item.target_id].filter(Boolean).join(" · ")}
                  </span>
                </div>
              ) : null}
              {item.result ? (
                <div className="form-row">
                  <span className="form-row-label">结果</span>
                  <span>{item.result}</span>
                </div>
              ) : null}
              {item.request_id ? (
                <div className="form-row">
                  <span className="form-row-label">请求号</span>
                  <span className="row">
                    <span className="mono">{item.request_id}</span>
                    <CopyButton value={item.request_id} iconOnly variant="plain" label="复制请求号" />
                  </span>
                </div>
              ) : null}
              <div className="form-row">
                <span className="form-row-label">来源</span>
                <span className="mono muted">{item.source || "未知来源"}</span>
              </div>
            </div>

            {detail.isLoading ? (
              <Skeleton lines={4} label="正在载入完整记录" />
            ) : detail.isError ? (
              <Alert tone="warning" title="完整记录未能载入">
                {detail.error instanceof ApiError ? detail.error.message : "可能已被清理。"}
              </Alert>
            ) : (
              <div>
                <h3 style={{ marginBottom: "var(--space-2)", fontSize: "var(--text-sm)" }}>原始记录</h3>
                <JsonViewer data={item} label="日志原始记录" maxHeight={360} defaultExpandDepth={2} />
              </div>
            )}
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
