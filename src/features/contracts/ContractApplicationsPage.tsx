"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable } from "@/components/admin/DataTable";
import type { DataColumn } from "@/components/admin/DataTable";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import type { BadgeTone } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { Select } from "@/components/arc/select/select";
import { Textarea } from "@/components/arc/textarea/textarea";
import { MarkdownBodyClient } from "@/components/site/markdown/markdown-body.client";
import { contractsApi } from "@/lib/api";
import { apiErrorMessage } from "@/lib/api/error-message";
import type {
  BookGrant,
  ContractApplicationRow,
  ContractEvent,
  ContractSignature,
} from "@/lib/api/types";

const PAGE_SIZE = 20;

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: "neutral",
  pending_review: "info",
  rejected: "danger",
  pending_sign: "warning",
  pending_platform_sign: "warning",
  active: "success",
  terminating: "warning",
  terminated: "neutral",
  expired: "neutral",
};

const STATUS_META: Record<string, string> = {
  draft: "草稿",
  pending_review: "待审核",
  rejected: "已驳回",
  pending_sign: "待作者签署",
  pending_platform_sign: "待平台签署",
  active: "生效中",
  terminating: "解约中",
  terminated: "已终止",
  expired: "已到期",
};

const STATUS_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "pending_review", label: "待审核" },
  { value: "pending_sign", label: "待作者签署" },
  { value: "pending_platform_sign", label: "待平台签署" },
  { value: "active", label: "生效中" },
  { value: "rejected", label: "已驳回" },
  { value: "terminating", label: "解约中" },
  { value: "terminated", label: "已终止" },
  { value: "expired", label: "已到期" },
];

const CYCLE_LABEL: Record<string, string> = {
  monthly: "按月结算",
  quarterly: "按季结算",
  yearly: "按年结算",
};

const GRANT_STATUS_LABEL: Record<string, string> = {
  pending: "待审核",
  active: "生效中",
  revoked: "已撤销",
  expired: "已到期",
};

const SIGN_METHOD_LABEL: Record<string, string> = {
  sms_otp: "短信验证码",
  email_otp: "邮箱验证码",
  password: "后台签署",
  upload: "上传签署件",
};

const EVENT_LABEL: Record<string, string> = {
  submitted: "提交申请",
  withdrawn: "撤回申请",
  approved: "审核通过",
  rejected: "审核驳回",
  signed: "作者签署",
  activated: "合同生效",
  terminate_requested: "申请解约",
  terminated: "合同终止",
  terminate_rejected: "解约驳回",
};

function text(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function timeOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("zh-CN", { hour12: false });
}

function statusLabel(row: ContractApplicationRow): string {
  return row.status_label || STATUS_META[row.status] || row.status;
}

function shareText(bp: number): string {
  if (!bp) return "—";
  const percent = bp / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(1)}%`;
}

function moneyText(minor: number): string {
  if (!minor) return "—";
  return `¥${(minor / 100).toFixed(2)}`;
}

// 附件下载：把 fetch 回来的 Blob 落成浏览器下载，不新开窗口。
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="form-row">
      <span className="form-row-label">{label}</span>
      <span style={{ textAlign: "right", overflowWrap: "anywhere" }}>{value}</span>
    </div>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <span style={{ color: "var(--text-muted)" }}>{children}</span>;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div style={{ padding: "var(--space-4)" }}>
      <Alert tone="danger" title="加载失败">
        <span className="row">
          <span>{message}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            重试
          </Button>
        </span>
      </Alert>
    </div>
  );
}

function GrantList({ grants }: { grants: BookGrant[] }) {
  if (!grants.length) {
    return <Muted>这份合同没有关联作品授权单。</Muted>;
  }
  return (
    <div className="stack">
      {grants.map((grant) => (
        <div key={grant.id} className="form-group">
          <DetailRow
            label={`作品 #${grant.book_id}`}
            value={
              <span className="row" style={{ justifyContent: "flex-end", gap: "var(--space-2)" }}>
                <Badge tone={grant.origin === "legacy" ? "neutral" : "info"}>
                  {grant.origin === "legacy" ? "历史签约" : "合同授权"}
                </Badge>
                <Badge tone={grant.status === "active" ? "success" : "neutral"}>
                  {GRANT_STATUS_LABEL[grant.status] ?? grant.status}
                </Badge>
              </span>
            }
          />
          <DetailRow
            label="授权范围"
            value={grant.scope === "exclusive" ? "独家" : grant.scope === "non_exclusive" ? "非独家" : "—"}
          />
          <DetailRow
            label="分成比例"
            value={grant.revenue_share_bp === null ? "继承主合同" : shareText(grant.revenue_share_bp)}
          />
          <DetailRow label="买断金额" value={moneyText(grant.buyout_minor)} />
          <DetailRow label="生效时间" value={timeOf(grant.effective_at)} />
          <DetailRow label="到期时间" value={timeOf(grant.expires_at)} />
          {grant.review_note ? <DetailRow label="审核备注" value={grant.review_note} /> : null}
        </div>
      ))}
    </div>
  );
}

function SignatureList({ signatures }: { signatures: ContractSignature[] }) {
  if (!signatures.length) return <Muted>尚无签署记录。</Muted>;
  return (
    <div className="form-group">
      {signatures.map((signature) => (
        <DetailRow
          key={signature.id}
          label={signature.signer_role === "platform" ? "平台签署" : "作者签署"}
          value={
            <>
              {SIGN_METHOD_LABEL[signature.method] ?? signature.method} · {timeOf(signature.signed_at)}
              {signature.ip ? ` · ${signature.ip}` : ""}
            </>
          }
        />
      ))}
    </div>
  );
}

function EventList({ events }: { events: ContractEvent[] }) {
  if (!events.length) return <Muted>尚无事件记录。</Muted>;
  return (
    <div className="form-group">
      {events.map((event) => (
        <DetailRow
          key={event.id}
          label={timeOf(event.created_at)}
          value={
            <>
              {EVENT_LABEL[event.event] ?? event.event}
              {event.note ? ` · ${event.note}` : ""}
            </>
          }
        />
      ))}
    </div>
  );
}

/**
 * 签约审核。
 *
 * 状态机切换全部由后端守卫：这里只按当前状态决定显示「审核」还是
 * 「平台签署」。审核通过后合同进入待作者签署，作者签署完成才轮到平台
 * 签署；平台签署即生效，不允许跳过。
 */
export default function ContractApplicationsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ContractApplicationRow | null>(null);
  const shown = useDrawerItem(selected);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState("");
  const [exportError, setExportError] = useState("");

  const list = useQuery({
    queryKey: ["contract-applications", { status, page }],
    queryFn: () =>
      contractsApi.listApplications({
        status: status === "all" ? undefined : status,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const detailId = shown?.id ?? null;
  const detail = useQuery({
    queryKey: ["contract-application", detailId],
    queryFn: () => contractsApi.getApplication(detailId as number),
    enabled: detailId !== null,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["contract-applications"] });
    if (detailId !== null) {
      void queryClient.invalidateQueries({ queryKey: ["contract-application", detailId] });
    }
  };

  const review = useMutation({
    mutationFn: (vars: { id: number; approve: boolean; note: string }) =>
      contractsApi.reviewApplication(vars.id, vars.approve, vars.note),
    onSuccess: () => {
      setActionError("");
      setNote("");
      refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  const sign = useMutation({
    mutationFn: (vars: { id: number; note: string }) =>
      contractsApi.signApplication(vars.id, vars.note),
    onSuccess: () => {
      setActionError("");
      setNote("");
      refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  const reviewTermination = useMutation({
    mutationFn: (vars: { id: number; approve: boolean; note: string }) =>
      contractsApi.reviewTermination(vars.id, vars.approve, vars.note),
    onSuccess: () => {
      setActionError("");
      setNote("");
      refresh();
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  // 归档导出按当前状态筛选，CSV 由后端带 BOM，Excel 直接打开不乱码。
  const exportArchive = useMutation({
    mutationFn: () =>
      contractsApi.exportArchive({ status: status === "all" ? undefined : status }),
    onSuccess: (blob) => downloadBlob(blob, "contract-archive.csv"),
    onError: (err) => setExportError(apiErrorMessage(err)),
  });

  // 签署凭证：只对已产生签署记录的合同开放，未签署时后端也没有内容可出。
  const downloadCertificate = useMutation({
    mutationFn: (id: number) => contractsApi.downloadCertificate(id),
    onSuccess: (blob) => {
      const uuid = detail.data?.data?.contract.contract_uuid;
      downloadBlob(blob, `contract-${uuid || "certificate"}.pdf`);
    },
    onError: (err) => setActionError(apiErrorMessage(err)),
  });

  function openDrawer(row: ContractApplicationRow) {
    setSelected(row);
    setNote("");
    setActionError("");
  }

  const rows = list.data?.data?.items ?? [];
  const contract = detail.data?.data?.contract;

  const columns: DataColumn<ContractApplicationRow>[] = [
    {
      key: "author_name",
      label: "作者",
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{row.author_name || `用户 ${row.author_id}`}</span>
          <Muted>#{row.author_id}</Muted>
        </span>
      ),
    },
    {
      key: "template_title",
      label: "模板",
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{row.template_title || "—"}</span>
          <Muted>v{row.template_version}</Muted>
        </span>
      ),
    },
    {
      key: "revenue_share_bp",
      label: "分成",
      width: 130,
      render: (_value, row) => (
        <span className="stack" style={{ gap: 0 }}>
          <span>{shareText(row.revenue_share_bp)}</span>
          <Muted>{row.exclusive ? "独家" : "非独家"}</Muted>
        </span>
      ),
    },
    {
      key: "settlement_cycle",
      label: "结算周期",
      width: 120,
      render: (_value, row) => CYCLE_LABEL[row.settlement_cycle] ?? text(row.settlement_cycle),
    },
    {
      key: "status",
      label: "状态",
      width: 130,
      render: (_value, row) => (
        <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{statusLabel(row)}</Badge>
      ),
    },
    {
      key: "applied_at",
      label: "申请时间",
      width: 170,
      render: (_value, row) => <Muted>{timeOf(row.applied_at ?? row.created_at)}</Muted>,
    },
    {
      key: "actions",
      label: "操作",
      sortable: false,
      width: 96,
      render: (_value, row) => (
        <Button variant="secondary" size="sm" onClick={() => openDrawer(row)}>
          {row.status === "pending_review" ||
          row.status === "pending_platform_sign" ||
          row.status === "terminating"
            ? "处理"
            : "查看"}
        </Button>
      ),
    },
  ];

  const canReview = contract?.status === "pending_review";
  const canSign = contract?.status === "pending_platform_sign";
  const canTerminate = contract?.status === "terminating";

  return (
    <>
      <PageHeader
        title="签约审核"
        description="审核作者的签约申请，并在作者签署完成后代表平台签署生效。"
      />

      <div className="toolbar">
        <div style={{ width: 190 }}>
          <Select
            label="状态"
            hideLabel
            value={status}
            options={STATUS_OPTIONS}
            onValueChange={(next) => {
              setStatus(next);
              setPage(1);
            }}
          />
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button
            variant="secondary"
            onClick={() => {
              setExportError("");
              exportArchive.mutate();
            }}
            loading={exportArchive.isPending}
          >
            导出归档
          </Button>
        </div>
        <div style={{ alignSelf: "flex-end" }}>
          <Button
            variant="secondary"
            onClick={() => list.refetch()}
            loading={list.isFetching}
          >
            刷新
          </Button>
        </div>
      </div>

      {exportError ? (
        <Alert tone="danger" title="导出失败">
          {exportError}
        </Alert>
      ) : null}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey="id"
        caption="签约申请"
        loading={list.isLoading}
        emptyTitle="暂无签约申请"
        emptyDescription="作者在创作中心提交签约申请后会出现在这里。"
        page={page}
        pageSize={PAGE_SIZE}
        total={list.data?.data?.total}
        onPageChange={setPage}
        error={
          list.isError ? (
            <LoadError message={apiErrorMessage(list.error)} onRetry={() => list.refetch()} />
          ) : undefined
        }
      />

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (open) return;
          setSelected(null);
          setNote("");
          setActionError("");
        }}
      >
        <DrawerContent
          title="签约申请"
          description={
            shown ? `${shown.author_name || `用户 ${shown.author_id}`} · ${statusLabel(shown)}` : undefined
          }
        >
          {detail.isLoading ? (
            <p style={{ color: "var(--text-muted)" }}>正在读取合同…</p>
          ) : detail.isError ? (
            <Alert tone="danger" title="加载失败">
              {apiErrorMessage(detail.error)}
            </Alert>
          ) : contract && detail.data?.data ? (
            <div className="stack">
              <div className="form-group">
                <DetailRow label="合同编号" value={<span className="mono">{contract.contract_uuid}</span>} />
                <DetailRow label="作者" value={`${contract.author_name || "—"} (#${contract.author_id})`} />
                <DetailRow
                  label="模板"
                  value={`${contract.template_title || "—"} · v${contract.template_version}`}
                />
                <DetailRow
                  label="状态"
                  value={<Badge tone={STATUS_TONE[contract.status] ?? "neutral"}>{statusLabel(contract)}</Badge>}
                />
                <DetailRow label="独家" value={contract.exclusive ? "独家授权" : "非独家授权"} />
                <DetailRow label="分成比例" value={shareText(contract.revenue_share_bp)} />
                <DetailRow
                  label="结算周期"
                  value={CYCLE_LABEL[contract.settlement_cycle] ?? text(contract.settlement_cycle)}
                />
                <DetailRow label="保底稿酬" value={moneyText(contract.min_guarantee_minor)} />
                <DetailRow label="申请时间" value={timeOf(contract.applied_at ?? contract.created_at)} />
                <DetailRow label="审核时间" value={timeOf(contract.reviewed_at)} />
                <DetailRow label="生效时间" value={timeOf(contract.effective_at)} />
                <DetailRow label="到期时间" value={timeOf(contract.expires_at)} />
                <DetailRow label="审核备注" value={text(contract.review_note)} />
                {contract.terminate_reason ? (
                  <DetailRow label="解约原因" value={contract.terminate_reason} />
                ) : null}
                {contract.terminated_at ? (
                  <DetailRow label="终止时间" value={timeOf(contract.terminated_at)} />
                ) : null}
                <DetailRow
                  label="条款哈希"
                  value={<span className="mono" style={{ overflowWrap: "anywhere" }}>{contract.body_hash}</span>}
                />
              </div>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>条款正文</h2>
                <p className="form-section-desc">作者签署时核对的就是这份快照，后台不可修改。</p>
                <div
                  style={{
                    maxHeight: 360,
                    overflow: "auto",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-panel)",
                    padding: "var(--space-4)",
                  }}
                >
                  <MarkdownBodyClient source={detail.data.data.body_md} />
                </div>
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>作品授权单</h2>
                <p className="form-section-desc">授权单随主合同一并提交，需单独审核后才对被授权作品生效。</p>
                <GrantList grants={detail.data.data.grants} />
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>签署留痕</h2>
                <p className="form-section-desc">包含签署渠道、时间与来源 IP，用于争议时举证。</p>
                <SignatureList signatures={detail.data.data.signatures} />
                {detail.data.data.signatures.length > 0 ? (
                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={downloadCertificate.isPending}
                      onClick={() => downloadCertificate.mutate(contract.id)}
                    >
                      下载签署凭证
                    </Button>
                  </div>
                ) : null}
              </section>

              <section className="form-section" style={{ marginBottom: 0 }}>
                <h2>事件流</h2>
                <EventList events={detail.data.data.events} />
              </section>

              {canReview || canSign ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>{canReview ? "审核" : "平台签署"}</h2>
                  <p className="form-section-desc">
                    {canReview
                      ? "通过后合同进入待作者签署；驳回会结束本次申请，作者可修改后重新提交。"
                      : "作者已完成签署。平台签署后合同立即生效，授权单同步生效。"}
                  </p>
                  <div className="stack">
                    <Textarea
                      label={canReview ? "审核备注" : "签署备注"}
                      description={
                        canReview ? "可选，驳回时会作为原因展示给作者。" : "可选，会写入事件流备注。"
                      }
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {actionError ? (
                      <Alert tone="danger" title={canReview ? "审核失败" : "签署失败"}>
                        {actionError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
                      {canReview ? (
                        <>
                          <ConfirmMorph
                            label="驳回"
                            prompt={`确认驳回合同 ${contract.contract_uuid}？`}
                            confirmLabel="确认驳回"
                            cancelLabel="取消"
                            pendingLabel="正在驳回"
                            doneLabel="已驳回"
                            errorLabel="驳回失败"
                            tone="danger"
                            disabled={!note.trim()}
                            onConfirm={() =>
                              review
                                .mutateAsync({ id: contract.id, approve: false, note: note.trim() })
                                .then(() => undefined)
                            }
                          />
                          <Button
                            onClick={() =>
                              review.mutate({ id: contract.id, approve: true, note: note.trim() })
                            }
                            loading={review.isPending}
                          >
                            通过
                          </Button>
                        </>
                      ) : (
                        <ConfirmMorph
                          label="平台签署"
                          prompt={`确认代表平台签署合同 ${contract.contract_uuid}？签署后立即生效。`}
                          confirmLabel="确认签署"
                          cancelLabel="取消"
                          pendingLabel="正在签署"
                          doneLabel="已生效"
                          errorLabel="签署失败"
                          tone="neutral"
                          onConfirm={() =>
                            sign
                              .mutateAsync({ id: contract.id, note: note.trim() })
                              .then(() => undefined)
                          }
                        />
                      )}
                    </div>
                  </div>
                </section>
              ) : null}

              {canTerminate ? (
                <section className="form-section" style={{ marginBottom: 0 }}>
                  <h2>解约审核</h2>
                  <p className="form-section-desc">
                    通过后合同立即终止，名下待审核与生效中的授权单同步撤销；驳回则合同回到生效中。
                  </p>
                  <div className="stack">
                    <Textarea
                      label="审核备注"
                      description="可选；驳回时必须填写，会作为原因通知作者。"
                      rows={3}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                    {actionError ? (
                      <Alert tone="danger" title="解约审核失败">
                        {actionError}
                      </Alert>
                    ) : null}
                    <div className="row" style={{ justifyContent: "flex-end", gap: "var(--space-3)" }}>
                      <ConfirmMorph
                        label="驳回解约"
                        prompt={`确认驳回合同 ${contract.contract_uuid} 的解约申请？合同将继续生效。`}
                        confirmLabel="确认驳回"
                        cancelLabel="取消"
                        pendingLabel="正在驳回"
                        doneLabel="已驳回"
                        errorLabel="驳回失败"
                        tone="neutral"
                        disabled={!note.trim()}
                        onConfirm={() =>
                          reviewTermination
                            .mutateAsync({ id: contract.id, approve: false, note: note.trim() })
                            .then(() => undefined)
                        }
                      />
                      <ConfirmMorph
                        label="通过解约"
                        prompt={`确认终止合同 ${contract.contract_uuid}？名下授权单会同步撤销，此操作不可恢复。`}
                        confirmLabel="确认终止"
                        cancelLabel="取消"
                        pendingLabel="正在终止"
                        doneLabel="已终止"
                        errorLabel="解约失败"
                        tone="danger"
                        onConfirm={() =>
                          reviewTermination
                            .mutateAsync({ id: contract.id, approve: true, note: note.trim() })
                            .then(() => undefined)
                        }
                      />
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </>
  );
}