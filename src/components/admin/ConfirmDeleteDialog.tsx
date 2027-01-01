"use client";

import type { ReactNode } from "react";

import { Alert } from "@/components/uiora/alert/alert";
import { Button } from "@/components/uiora/button/button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";

interface ConfirmDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** 删除的后果，渲染成警示条；没有后果需要说明时省略。 */
  warning?: ReactNode;
  /** 服务端返回的错误原文，为空时不渲染。 */
  error?: string | null;
  confirmLabel?: string;
  pending?: boolean;
  onConfirm: () => void;
}

/**
 * 删除前的二次确认。
 *
 * 行内的 ConfirmMorph 展开后比表格操作列宽，pill 的 overflow: clip 会把确认
 * 按钮裁到可视区外（点不到），所以需要说清后果的删除统一走这个弹窗。
 */
export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  warning,
  error,
  confirmLabel = "确认删除",
  pending = false,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        <div className="stack">
          {warning ? (
            <Alert tone="warning" title="删除后不可恢复">
              {warning}
            </Alert>
          ) : null}
          {error ? (
            <Alert tone="danger" title="删除失败">
              {error}
            </Alert>
          ) : null}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Button variant="ghost" disabled={pending} onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button variant="danger" loading={pending} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default ConfirmDeleteDialog;
