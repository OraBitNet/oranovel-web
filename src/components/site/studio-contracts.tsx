"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSignature, ScrollText } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { ConfirmMorph } from "@/components/uiora/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { EmptyState } from "@/components/uiora/empty-state/empty-state";
import { FilterToolbar, type FilterChip } from "@/components/uiora/filter-toolbar/filter-toolbar";
import { Input } from "@/components/uiora/input/input";
import { MoneyInput } from "@/components/uiora/money-input/money-input";
import { OtpInput } from "@/components/uiora/blocks/otp-input/otp-input";
import { Pagination } from "@/components/uiora/pagination/pagination";
import { RadioCards } from "@/components/uiora/radio-cards/radio-cards";
import { ScrollArea } from "@/components/uiora/scroll-area/scroll-area";
import { Select } from "@/components/uiora/select/select";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { SortableDataTable, type DataColumn } from "@/components/uiora/sortable-data-table/sortable-data-table";
import { Stepper, type StepperStep } from "@/components/uiora/stepper/stepper";
import { Switch } from "@/components/uiora/switch/switch";
import { Textarea } from "@/components/uiora/textarea/textarea";
import {
  siteContractApi,
  siteStudioApi,
  type SiteBookGrant,
  type SiteContract,
  type SiteContractApplicationInput,
  type SiteContractStatus,
  type SiteContractTemplate,
  type SiteRoyaltyStatement,
} from "@/lib/api/site";
import { useAppToast } from "@/lib/toast/app-toast";
import styles from "./studio-contracts.module.css";

const PAGE_SIZE = 10;

/** 后端 status_label 直接可用，前端只补徽标颜色与可执行动作。 */
const statusMeta: Record<SiteContractStatus, { tone: BadgeTone }> = {
  draft: { tone: "neutral" },
  pending_review: { tone: "info" },
  rejected: { tone: "danger" },
  pending_sign: { tone: "warning" },
  pending_platform_sign: { tone: "warning" },
  active: { tone: "success" },
  terminating: { tone: "warning" },
  terminated: { tone: "neutral" },
  expired: { tone: "neutral" },
};

const cycleOptions = [
  { value: "monthly", label: "按月结算" },
  { value: "quarterly", label: "按季结算" },
  { value: "yearly", label: "按年结算" },
];

const steps: StepperStep[] = [
  { id: "clause", label: "阅读条款", description: "选择并确认合同版本" },
  { id: "terms", label: "填写条款", description: "分成、结算周期与主体信息" },
  { id: "confirm", label: "核对提交", description: "确认后进入运营审核" },
];

/** 表格行必须是 type alias 才能满足 uiora 的 Record<string, unknown> 约束。 */
type ContractRow = {
  id: number;
  title: string;
  status: string;
  tone: BadgeTone;
  share: string;
  cycle: string;
  applied: string;
  deadline: string;
  contract: SiteContract;
};

function cycleLabel(value: string): string {
  return cycleOptions.find((item) => item.value === value)?.label ?? value;
}

function shareText(bp: number): string {
  if (bp <= 0) return "未约定";
  return `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 2)}%`;
}

function dateText(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 金额全链路以「分」存放，展示时统一换回元并保留两位。 */
function moneyText(minor: number): string {
  return (minor / 100).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function periodText(statement: SiteRoyaltyStatement): string {
  return `${dateText(statement.period_start)} ~ ${dateText(statement.period_end)}`;
}

function grantStatusText(grant: SiteBookGrant): string {
  switch (grant.status) {
    case "pending":
      return "待审核";
    case "active":
      return "生效中";
    case "revoked":
      return "已撤销";
    case "expired":
      return "已到期";
    default:
      return grant.status;
  }
}

/** 作品授权单大多是 legacy 回填，没有合同编号，统一用 origin 说明来源。 */
function grantOriginText(grant: SiteBookGrant): string {
  return grant.origin === "legacy" ? "历史签约" : "合同授权";
}

export function StudioContracts() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<SiteContractStatus | "">("");

  const listQuery = useQuery({
    queryKey: ["studio-contracts", page, status],
    queryFn: () => siteContractApi.list({ page, page_size: PAGE_SIZE, status: status || undefined }),
  });

  const templatesQuery = useQuery({
    queryKey: ["studio-contract-templates"],
    queryFn: siteContractApi.templates,
    // 模板随运营发布变化，但一次会话内不需要反复拉取。
    staleTime: 5 * 60 * 1000,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [resubmitTarget, setResubmitTarget] = useState<SiteContract | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  const contracts = listQuery.data?.items ?? [];
  const total = listQuery.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["studio-contracts"] });
  };

  const withdraw = useMutation({
    mutationFn: (id: number) => siteContractApi.withdraw(id),
    onSuccess: (res) => {
      toast.success(res.message || "已撤回签约申请");
      refresh();
    },
    onError: (err) => toast.apiError(err, "撤回失败"),
  });

  const columns: DataColumn<ContractRow>[] = [
    {
      key: "title",
      label: "合同模板",
      sortable: true,
      render: (_, row) => <span>{row.title}</span>,
    },
    {
      key: "status",
      label: "状态",
      width: 128,
      render: (_, row) => (
        <Badge tone={row.tone} size="sm" dot>
          {row.status}
        </Badge>
      ),
    },
    { key: "share", label: "分成比例", width: 110 },
    { key: "cycle", label: "结算", width: 120 },
    { key: "applied", label: "申请时间", sortable: true, width: 130 },
    { key: "deadline", label: "签署期限", width: 130 },
    {
      key: "actions",
      label: "操作",
      width: 190,
      render: (_, row) => (
        <div className={styles.actionsCell}>
          <Button variant="ghost" size="sm" onClick={() => setDetailId(row.id)}>
            {row.contract.status === "rejected" ? "查看并重提" : "查看条款"}
          </Button>
          {row.contract.status === "pending_review" ? (
            <ConfirmMorph
              label="撤回"
              prompt="撤回这份申请？"
              pendingLabel="撤回中"
              doneLabel="已撤回"
              onConfirm={() => withdraw.mutateAsync(row.id)}
            />
          ) : null}
        </div>
      ),
    },
  ];

  const rows: ContractRow[] = contracts.map((contract) => ({
    id: contract.id,
    title: contract.template_title,
    status: contract.status_label,
    tone: statusMeta[contract.status]?.tone ?? "neutral",
    share: shareText(contract.revenue_share_bp),
    cycle: cycleLabel(contract.settlement_cycle),
    applied: dateText(contract.applied_at ?? contract.created_at),
    deadline: dateText(contract.sign_deadline),
    contract,
  }));

  const filters: FilterChip[] = status
    ? [{ id: "status", label: contractStatusLabel(status), value: status }]
    : [];

  return (
    <div className={styles.panel}>
      <div className={styles.toolbar}>
        <FilterToolbar
          filters={filters}
          onRemove={() => {
            setStatus("");
            setPage(1);
          }}
          onClearAll={() => {
            setStatus("");
            setPage(1);
          }}
          addFilter={{
            fields: [
              {
                id: "status",
                label: "状态",
                options: (Object.keys(statusMeta) as SiteContractStatus[]).map((value) => ({
                  value,
                  label: contractStatusLabel(value),
                })),
              },
            ],
            onAdd: (filter) => {
              setStatus(filter.value as SiteContractStatus);
              setPage(1);
            },
            label: "筛选状态",
          }}
        >
          <Button size="sm" onClick={() => setFormOpen(true)}>
            <FileSignature size={15} strokeWidth={1.75} />
            申请签约
          </Button>
        </FilterToolbar>
      </div>

      {listQuery.isPending ? (
        <Skeleton lines={4} label="正在加载签约合同" />
      ) : listQuery.isError ? (
        <EmptyState
          title="签约合同加载失败"
          description="网络或服务暂时不可用，重试即可；反复失败请稍后再来。"
          action={<Button onClick={() => void listQuery.refetch()}>重试</Button>}
        />
      ) : contracts.length === 0 ? (
        <EmptyState
          icon={<ScrollText size={22} strokeWidth={1.5} />}
          title={status ? "没有该状态的合同" : "还没有签约申请"}
          description={
            status
              ? "换个状态筛选，或清除筛选查看全部申请。"
              : "签约后作品可进入付费与推荐体系。先阅读条款，提交申请后由运营审核。"
          }
          action={
            status ? (
              <Button
                onClick={() => {
                  setStatus("");
                  setPage(1);
                }}
              >
                清除筛选
              </Button>
            ) : (
              <Button onClick={() => setFormOpen(true)}>申请签约</Button>
            )
          }
        />
      ) : (
        <>
          <SortableDataTable
            rows={rows}
            columns={columns}
            rowKey="id"
            caption="我的签约合同"
            defaultSort={{ key: "applied", direction: "desc" }}
          />
          {pageCount > 1 ? (
            <Pagination page={page} pageCount={pageCount} onPageChange={setPage} label="签约合同分页" />
          ) : null}
        </>
      )}

      <ContractApplyDialog
        key={resubmitTarget?.id ?? "new"}
        open={formOpen}
        onOpenChange={(next) => {
          setFormOpen(next);
          if (!next) setResubmitTarget(null);
        }}
        initial={resubmitTarget}
        templates={templatesQuery.data?.items ?? []}
        templatesLoading={templatesQuery.isPending}
        onSubmitted={refresh}
      />

      <ContractDetailDialog
        contractId={detailId}
        onOpenChange={(next) => {
          if (!next) setDetailId(null);
        }}
        onSigned={refresh}
        onResubmit={(contract) => {
          setDetailId(null);
          setResubmitTarget(contract);
          setFormOpen(true);
        }}
      />
    </div>
  );
}

/** 申请表单：三步，条款阅读与结构化条款分开，避免一屏塞满必填项。 */
function ContractApplyDialog({
  open,
  onOpenChange,
  templates,
  templatesLoading,
  onSubmitted,
  initial,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  templates: SiteContractTemplate[];
  templatesLoading: boolean;
  onSubmitted: () => void;
  /** 被驳回待重提的合同；为空表示新申请。 */
  initial: SiteContract | null;
}) {
  const toast = useAppToast();
  const [step, setStep] = useState(0);
  const [templateId, setTemplateId] = useState(0);
  const [exclusive, setExclusive] = useState(initial?.exclusive ?? true);
  const [sharePercent, setSharePercent] = useState(
    initial && initial.revenue_share_bp > 0 ? String(initial.revenue_share_bp / 100) : "60",
  );
  const [cycle, setCycle] = useState(initial?.settlement_cycle || "monthly");
  const [guaranteeMinor, setGuaranteeMinor] = useState<number | null>(
    initial && initial.min_guarantee_minor > 0 ? initial.min_guarantee_minor : null,
  );
  const [penName, setPenName] = useState("");
  const [account, setAccount] = useState("");

  const selected = templates.find((item) => item.id === templateId) ?? templates[0];
  const effectiveTemplateId = templateId || selected?.id || 0;

  const shareValue = Number(sharePercent);
  const shareValid = Number.isFinite(shareValue) && shareValue >= 0 && shareValue <= 100;

  const apply = useMutation({
    mutationFn: () => {
      const terms: Record<string, unknown> = {};
      if (penName.trim()) terms.pen_name = penName.trim();
      if (account.trim()) terms.settlement_account = account.trim();
      const payload: SiteContractApplicationInput = {
        template_id: effectiveTemplateId,
        exclusive,
        revenue_share_bp: Math.round((shareValid ? shareValue : 0) * 100),
        settlement_cycle: cycle,
        min_guarantee_minor: guaranteeMinor ?? 0,
        ...(Object.keys(terms).length > 0 ? { terms } : {}),
      };
      return initial
        ? siteContractApi.resubmit(initial.id, payload)
        : siteContractApi.apply(payload, crypto.randomUUID());
    },
    onSuccess: (res) => {
      toast.success(res.message || "签约申请已提交");
      onOpenChange(false);
      setStep(0);
      onSubmitted();
    },
    onError: (err) => toast.apiError(err, "提交失败"),
  });

  const canNext = step === 0 ? effectiveTemplateId > 0 : shareValid;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && apply.isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        title={initial ? "重新提交签约申请" : "申请签约"}
        description={
          initial
            ? "修改条款后重新提交，合同沿用原编号并回到待审核。"
            : "提交后由运营审核，审核通过才进入签署环节。"
        }
      >
        <div className={styles.form}>
          <Stepper steps={steps} current={step} />

          {step === 0 ? (
            <div className={styles.form}>
              {templatesLoading ? (
                <Skeleton lines={3} label="正在加载合同模板" />
              ) : templates.length === 0 ? (
                <EmptyState
                  title="暂无可用模板"
                  description="运营还没有发布生效中的主合同模板，稍后再来或联系编辑。"
                />
              ) : (
                <>
                  <Select
                    label="合同模板"
                    description="只列出已发布且已生效的版本。"
                    placeholder="选择模板"
                    options={templates.map((item) => ({
                      value: String(item.id),
                      label: `${item.title}（第 ${item.revision_no} 版）`,
                    }))}
                    value={effectiveTemplateId ? String(effectiveTemplateId) : ""}
                    onValueChange={(value) => setTemplateId(Number(value))}
                  />
                  {selected ? (
                    <ScrollArea className={styles.clause} maxHeight={260} label="合同条款正文">
                      {selected.body_md || "该版本暂无正文。"}
                    </ScrollArea>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          {step === 1 ? (
            <div className={styles.form}>
              <div className={styles.row}>
                <Input
                  label="分成比例（%）"
                  description="作者可得的分成百分比，0 表示未约定。"
                  inputMode="decimal"
                  value={sharePercent}
                  error={shareValid ? undefined : "请输入 0 到 100 之间的数值"}
                  onChange={(event) => setSharePercent(event.target.value)}
                />
                <Select
                  label="结算周期"
                  options={cycleOptions}
                  value={cycle}
                  onValueChange={setCycle}
                />
              </div>
              <MoneyInput
                label="最低保证金额"
                description="保底稿酬，可留空；结算时按实际分成补足。"
                currency="CNY"
                currencies={["CNY"]}
                value={guaranteeMinor}
                quickAdd={[]}
                onValueChange={(value) => setGuaranteeMinor(value)}
              />
              <div className={styles.row}>
                <Input
                  label="笔名"
                  description="合同署名使用，可留空。"
                  value={penName}
                  onChange={(event) => setPenName(event.target.value)}
                />
                <Input
                  label="结算账户"
                  description="稿酬结算用的收款账户或备注，可留空。"
                  value={account}
                  onChange={(event) => setAccount(event.target.value)}
                />
              </div>
              <Switch
                label="独家授权"
                checked={exclusive}
                onCheckedChange={setExclusive}
              />
              <p className={styles.notice}>
                独家授权后作品不得在其他平台发布；分成与结算周期以审核通过的合同为准。
              </p>
            </div>
          ) : null}

          {step === 2 ? (
            <div className={styles.summary}>
              <div className={styles.summaryRow}>
                <span>合同模板</span>
                <span className={styles.summaryValue}>
                  {selected ? `${selected.title}（第 ${selected.revision_no} 版）` : "未选择"}
                </span>
              </div>
              <div className={styles.summaryRow}>
                <span>分成比例</span>
                <span className={styles.summaryValue}>{shareValid ? `${shareValue}%` : "未填写"}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>结算周期</span>
                <span className={styles.summaryValue}>{cycleLabel(cycle)}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>最低保证金额</span>
                <span className={styles.summaryValue}>
                  {guaranteeMinor ? `¥${(guaranteeMinor / 100).toFixed(2)}` : "不设保底"}
                </span>
              </div>
              <div className={styles.summaryRow}>
                <span>授权方式</span>
                <span className={styles.summaryValue}>{exclusive ? "独家" : "非独家"}</span>
              </div>
              <p className={styles.notice}>
                提交后合同进入待审核状态，条款正文以所选模板快照为准，后续模板更新不影响这份申请。
              </p>
            </div>
          ) : null}

          <div className={styles.actions}>
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                上一步
              </Button>
            ) : null}
            {step < steps.length - 1 ? (
              <Button disabled={!canNext} onClick={() => setStep(step + 1)}>
                下一步
              </Button>
            ) : (
              <Button
                loading={apply.isPending}
                disabled={!shareValid || effectiveTemplateId <= 0}
                onClick={() => apply.mutate()}
              >
                {initial ? "重新提交" : "提交申请"}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** 详情弹窗：冻结条款正文与授权单，驳回的申请在这里进入重提。 */
function ContractDetailDialog({
  contractId,
  onOpenChange,
  onResubmit,
  onSigned,
}: {
  contractId: number | null;
  onOpenChange: (next: boolean) => void;
  onResubmit: (contract: SiteContract) => void;
  /** 签署成功后刷新列表：合同状态已变成待平台签署。 */
  onSigned: () => void;
}) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | undefined>();

  // 冷却倒计时：后端按 60 秒发码节流，前端把剩余秒数直接画在按钮上。
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const detail = useQuery({
    queryKey: ["studio-contract", contractId],
    queryFn: () => siteContractApi.detail(contractId as number),
    enabled: contractId !== null,
  });

  // 作者只能看到平台已确认的对账单；合同未加载时不提前发请求。
  const statementsQuery = useQuery({
    queryKey: ["studio-contract-statements", contractId],
    queryFn: () => siteContractApi.statements(contractId as number),
    enabled: contractId !== null && detail.data !== undefined,
  });

  const sendCode = useMutation({
    mutationFn: () => siteContractApi.sendSignCode(contractId as number),
    onSuccess: (res) => {
      setCooldown(res.data?.cooldown || 60);
      setSentTo(res.data?.target ?? "账号绑定通道");
      setCodeError(undefined);
      toast.success(res.message || "验证码已发送");
    },
    onError: (err) => toast.apiError(err, "验证码发送失败"),
  });

  const sign = useMutation({
    mutationFn: () => siteContractApi.sign(contractId as number, code),
    onSuccess: (res) => {
      toast.success(res.message || "签署完成");
      setCode("");
      setCooldown(0);
      setSentTo(null);
      setCodeError(undefined);
      void queryClient.invalidateQueries({ queryKey: ["studio-contract", contractId] });
      onSigned();
    },
    onError: (err) => {
      setCode("");
      setCodeError("验证码不正确或已过期，请重试或重新获取");
      toast.apiError(err, "签署失败");
    },
  });

  const contract = detail.data?.contract;

  const [grantOpen, setGrantOpen] = useState(false);
  const [terminateOpen, setTerminateOpen] = useState(false);

  // 授权单只存 book_id，作品标题与可选范围来自创作中心首页的书单。
  const booksQuery = useQuery({
    queryKey: ["studio-books-brief"],
    queryFn: () => siteStudioApi.home(),
    enabled: contractId !== null,
    staleTime: 60 * 1000,
  });
  const books = (booksQuery.data?.books ?? []) as Array<{ id: number; title: string }>;
  const bookTitle = (id: number) => books.find((book) => book.id === id)?.title ?? `作品 #${id}`;

  const withdraw = useMutation({
    mutationFn: (grantId: number) => siteContractApi.withdrawGrant(contractId as number, grantId),
    onSuccess: (res) => {
      toast.success(res.message || "已撤回授权申请");
      void queryClient.invalidateQueries({ queryKey: ["studio-contract", contractId] });
      onSigned();
    },
    onError: (err) => toast.apiError(err, "撤回失败"),
  });

  // 签署凭证：后端直接回 PDF 附件，这里落成浏览器下载，文件名带合同编号。
  const downloadCertificate = useMutation({
    mutationFn: () => siteContractApi.certificate(contractId as number),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `contract-${contract?.contract_uuid ?? contractId}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: (err) => toast.apiError(err, "凭证下载失败"),
  });

  return (
    <>
      <Dialog open={contractId !== null} onOpenChange={onOpenChange}>
      <DialogContent
        title={contract ? contract.template_title : "合同详情"}
        description={contract ? `${contract.status_label} · 第 ${contract.template_version} 版条款` : undefined}
      >
        {detail.isPending ? (
          <Skeleton lines={5} label="正在加载合同详情" />
        ) : detail.isError ? (
          <EmptyState
            title="合同加载失败"
            description="详情暂时取不到，关闭后重试。"
            action={<Button onClick={() => void detail.refetch()}>重试</Button>}
          />
        ) : contract ? (
          <div className={styles.form}>
            {contract.review_note ? (
              <p className={styles.notice}>审核意见：{contract.review_note}</p>
            ) : null}
            <ScrollArea className={styles.clause} maxHeight={280} label="合同条款正文">
              {detail.data?.body_md || "该版本暂无正文。"}
            </ScrollArea>
            <div className={styles.summary}>
              <div className={styles.summaryRow}>
                <span>分成比例</span>
                <span className={styles.summaryValue}>{shareText(contract.revenue_share_bp)}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>结算周期</span>
                <span className={styles.summaryValue}>{cycleLabel(contract.settlement_cycle)}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>生效时间</span>
                <span className={styles.summaryValue}>{dateText(contract.effective_at)}</span>
              </div>
              <div className={styles.summaryRow}>
                <span>签署期限</span>
                <span className={styles.summaryValue}>{dateText(contract.sign_deadline)}</span>
              </div>
            </div>
            {statementsQuery.data && statementsQuery.data.items.length > 0 ? (
              <div className={styles.summary}>
                <p className={styles.muted}>稿酬对账单 · 平台已确认</p>
                {statementsQuery.data.items.map((statement) => (
                  <div key={statement.id} className={styles.summaryRow}>
                    <span>{periodText(statement)}</span>
                    <span className={styles.muted}>分成 {shareText(statement.revenue_share_bp)}</span>
                    <span className={styles.summaryValue}>应付 ¥{moneyText(statement.payable_minor)}</span>
                  </div>
                ))}
              </div>
            ) : contract.status === "active" || contract.status === "terminating" ? (
              <p className={styles.muted}>暂无已确认对账单，平台结算确认后会在这里显示。</p>
            ) : null}
            {contract.status === "pending_sign" ? (
              <div className={styles.signBox}>
                <p className={styles.notice}>
                  审核已通过，请于 {dateText(contract.sign_deadline)} 前完成电子签署。验证码会发送到账号绑定的手机号或邮箱，
                  签署记录将保留你的账号、IP 与设备信息。
                </p>
                <div className={styles.signRow}>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={sendCode.isPending}
                    disabled={cooldown > 0 || sign.isPending}
                    onClick={() => sendCode.mutate()}
                  >
                    {cooldown > 0 ? `${cooldown} 秒后可重发` : sentTo ? "重新发送验证码" : "发送验证码"}
                  </Button>
                  {sentTo ? <span className={styles.muted}>已发送至 {sentTo}</span> : null}
                </div>
                <OtpInput
                  label="签署验证码"
                  description="输入 6 位数字，验证通过即完成签署。"
                  value={code}
                  onChange={(next) => {
                    setCode(next);
                    setCodeError(undefined);
                  }}
                  error={codeError}
                  disabled={sign.isPending}
                />
                <div className={styles.actions}>
                  <Button loading={sign.isPending} disabled={code.length !== 6} onClick={() => sign.mutate()}>
                    确认签署
                  </Button>
                </div>
              </div>
            ) : null}
            {detail.data && detail.data.grants.length > 0 ? (
              <div className={styles.summary}>
                {detail.data.grants.map((grant) => (
                  <div key={grant.id} className={styles.signRow}>
                    <span>
                      {bookTitle(grant.book_id)} · {grantOriginText(grant)}
                    </span>
                    <span className={styles.muted}>{grantStatusText(grant)}</span>
                    {grant.status === "pending" ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={withdraw.isPending && withdraw.variables === grant.id}
                        disabled={withdraw.isPending}
                        onClick={() => withdraw.mutate(grant.id)}
                      >
                        撤回
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className={styles.muted}>这份合同还没有关联的作品授权单。</p>
            )}
            {contract.status === "active" ? (
              <div className={styles.actions}>
                <Button variant="secondary" onClick={() => setGrantOpen(true)}>
                  申请作品授权
                </Button>
                <Button variant="ghost" onClick={() => setTerminateOpen(true)}>
                  申请解约
                </Button>
              </div>
            ) : null}
            {contract.status === "active" ||
            contract.status === "terminating" ||
            contract.status === "terminated" ||
            contract.status === "expired" ? (
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  loading={downloadCertificate.isPending}
                  onClick={() => downloadCertificate.mutate()}
                >
                  下载签署凭证
                </Button>
              </div>
            ) : null}
            {contract.status === "terminating" ? (
              <p className={styles.notice}>
                解约申请已提交{contract.terminate_reason ? `：${contract.terminate_reason}` : ""}
                ，等待平台审核。审核通过前合同仍然有效，名下授权保持生效。
              </p>
            ) : null}
            {contract.status === "rejected" ? (
              <div className={styles.actions}>
                <Button onClick={() => onResubmit(contract)}>修改后重新提交</Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
      <GrantApplyDialog
        open={grantOpen}
        onOpenChange={setGrantOpen}
        contract={contract ?? null}
        books={books}
        grants={detail.data?.grants ?? []}
        onSubmitted={() => {
          void queryClient.invalidateQueries({ queryKey: ["studio-contract", contractId] });
          onSigned();
        }}
      />
      <TerminateContractDialog
        open={terminateOpen}
        onOpenChange={setTerminateOpen}
        contract={contract ?? null}
        onSubmitted={() => {
          void queryClient.invalidateQueries({ queryKey: ["studio-contract", contractId] });
          onSigned();
        }}
      />
    </>
  );
}

/**
 * 解约申请：合同生效后作者只能发起申请，审核通过才终止并撤销名下授权。
 * 原因必填，后台审核页会原样展示。
 */
function TerminateContractDialog({
  open,
  onOpenChange,
  contract,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  contract: SiteContract | null;
  onSubmitted: () => void;
}) {
  const toast = useAppToast();
  const [reason, setReason] = useState("");

  const terminate = useMutation({
    mutationFn: () => siteContractApi.terminate(contract?.id as number, reason.trim()),
    onSuccess: (res) => {
      toast.success(res.message || "解约申请已提交");
      onOpenChange(false);
      setReason("");
      onSubmitted();
    },
    onError: (err) => toast.apiError(err, "提交失败"),
  });

  const valid = reason.trim().length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && terminate.isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        title="申请解约"
        description="解约需平台审核；审核通过前合同仍然有效，名下授权保持生效。"
      >
        <div className={styles.form}>
          <Textarea
            label="解约原因"
            description="请说明解约原因，运营与法务会据此审核。"
            value={reason}
            rows={4}
            error={valid ? undefined : "请填写解约原因"}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className={styles.notice}>
            审核通过后合同终止，名下作品授权将同步撤销，作品失去「签约作品」角标。如需重新签约需再次提交申请。
          </p>
          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={terminate.isPending}>
              取消
            </Button>
            <Button
              variant="danger"
              loading={terminate.isPending}
              disabled={!valid}
              onClick={() => terminate.mutate()}
            >
              提交解约申请
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * 授权单申请：主合同生效后按作品逐本提交，独家/非独家在授权单层面决定。
 *
 * 分成留空表示继承主合同比例；填了才覆盖（逐层覆盖的最后一层）。
 * 已经 pending/active 的作品不再出现在候选里，避免重复申请。
 */
function GrantApplyDialog({
  open,
  onOpenChange,
  contract,
  books,
  grants,
  onSubmitted,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  contract: SiteContract | null;
  books: Array<{ id: number; title: string }>;
  grants: SiteBookGrant[];
  onSubmitted: () => void;
}) {
  const toast = useAppToast();
  const [bookId, setBookId] = useState(0);
  const [scope, setScope] = useState<"exclusive" | "non_exclusive">("exclusive");
  const [sharePercent, setSharePercent] = useState("");
  const [buyoutMinor, setBuyoutMinor] = useState<number | null>(null);

  const occupied = new Set(
    grants.filter((grant) => grant.status === "pending" || grant.status === "active").map((grant) => grant.book_id),
  );
  const available = books.filter((book) => !occupied.has(book.id));
  const selectedBookId = bookId || available[0]?.id || 0;

  const shareValue = sharePercent.trim() === "" ? null : Number(sharePercent);
  const shareValid =
    shareValue === null || (Number.isFinite(shareValue) && shareValue >= 0 && shareValue <= 100);

  const apply = useMutation({
    mutationFn: () =>
      siteContractApi.applyGrant(contract?.id as number, {
        book_id: selectedBookId,
        scope,
        ...(shareValue === null ? {} : { revenue_share_bp: Math.round(shareValue * 100) }),
        ...(buyoutMinor === null ? {} : { buyout_minor: buyoutMinor }),
      }),
    onSuccess: (res) => {
      toast.success(res.message || "作品授权申请已提交");
      onOpenChange(false);
      setBookId(0);
      setSharePercent("");
      setBuyoutMinor(null);
      onSubmitted();
    },
    onError: (err) => toast.apiError(err, "提交失败"),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && apply.isPending) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        title="申请作品授权"
        description="授权单依附主合同，按作品提交；审核通过后作品获得签约角标。"
      >
        <div className={styles.form}>
          {available.length === 0 ? (
            <EmptyState
              title="暂无可授权的作品"
              description="所有作品都已提交过授权申请，或还没有创建作品。"
            />
          ) : (
            <>
              <Select
                label="选择作品"
                description="已申请过授权的作品不会重复列出。"
                placeholder="选择作品"
                options={available.map((book) => ({ value: String(book.id), label: book.title }))}
                value={selectedBookId ? String(selectedBookId) : ""}
                onValueChange={(value) => setBookId(Number(value))}
              />
              <RadioCards
                layout="list"
                options={[
                  {
                    value: "exclusive",
                    label: "独家授权",
                    description: "该作品只在本站发布，可获得更多推荐资源。",
                  },
                  {
                    value: "non_exclusive",
                    label: "非独家授权",
                    description: "可同时在其他平台发布，推荐资源相对较少。",
                  },
                ]}
                value={scope}
                onValueChange={(value) => setScope(value as "exclusive" | "non_exclusive")}
              />
              <div className={styles.row}>
                <Input
                  label="分成比例（%）"
                  description={
                    contract && contract.revenue_share_bp > 0
                      ? `留空继承主合同的 ${shareText(contract.revenue_share_bp)}。`
                      : "留空表示沿用主合同约定。"
                  }
                  inputMode="decimal"
                  value={sharePercent}
                  error={shareValid ? undefined : "请输入 0 到 100 之间的数值"}
                  onChange={(event) => setSharePercent(event.target.value)}
                />
                <MoneyInput
                  label="买断金额"
                  description="一次性买断稿酬，可留空；填写后不再按分成结算。"
                  currency="CNY"
                  currencies={["CNY"]}
                  value={buyoutMinor}
                  quickAdd={[]}
                  onValueChange={(value) => setBuyoutMinor(value)}
                />
              </div>
              <p className={styles.notice}>
                提交后由运营审核。同一作品在授权单生效期间不能重复申请，撤回待审核的授权单不影响主合同。
              </p>
            </>
          )}

          <div className={styles.actions}>
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={apply.isPending}>
              取消
            </Button>
            <Button
              loading={apply.isPending}
              disabled={available.length === 0 || selectedBookId <= 0 || !shareValid}
              onClick={() => apply.mutate()}
            >
              提交授权申请
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function contractStatusLabel(status: SiteContractStatus): string {
  switch (status) {
    case "draft":
      return "草稿";
    case "pending_review":
      return "待审核";
    case "rejected":
      return "已驳回";
    case "pending_sign":
      return "待作者签署";
    case "pending_platform_sign":
      return "待平台签署";
    case "active":
      return "生效中";
    case "terminating":
      return "解约中";
    case "terminated":
      return "已解约";
    case "expired":
      return "已到期";
    default:
      return status;
  }
}
