"use client";

import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useMutation, useQuery } from "@tanstack/react-query";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Checkbox } from "@/components/uiora/checkbox/checkbox";
import { CopyButton } from "@/components/uiora/copy-button/copy-button";
import { Dialog, DialogContent } from "@/components/uiora/dialog/dialog";
import { Input } from "@/components/uiora/input/input";
import { OtpInput } from "@/components/uiora/blocks/otp-input/otp-input";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { ApiError } from "@/lib/api/client";
import { siteAccountApi, type TFASetup, type TFAState } from "@/lib/api/site";
import { timeText } from "@/lib/site";
import shared from "./settings.module.css";
import styles from "./security.module.css";

/**
 * 两步验证（TOTP）的设置流程。
 *
 * 页面上只有一行状态与一个入口，四步流程放进弹窗：扫码、验证、保存备用码
 * 是一条连续的操作链，展开在页面里会把安全分区撑得很长。
 *
 * 四步与后端一一对应：开始设置 → 扫码 → 验证动态码 → 保存备用码后开启。
 * 密钥与备用码都只出现在 setup 的响应里，因此离开这一步就只能重新生成；
 * 界面不缓存、不回读，也不提供「稍后再看」。
 *
 * 这是 uiora 的 two-factor-setup 区块的等价实现：同一张卡片内切换步骤，
 * 扫码区在窄屏上堆叠，验证码用 OTP 输入，备用码可复制或下载。
 */
export function TwoFactorPanel() {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["tfa"],
    queryFn: () => siteAccountApi.tfa(),
    retry: false,
  });

  const state = query.data;

  return (
    <>
      <div className={shared.row}>
        <div className={shared.rowText}>
          <span className={shared.rowTitle}>两步验证</span>
          <span className={shared.rowHint}>
            登录时除密码外，再用验证器里的六位动态码确认一次。
          </span>
        </div>
        <div className={styles.rowActions}>
          {state ? (
            <Badge tone={state.enabled ? "success" : "neutral"} size="sm">
              {state.enabled ? "已开启" : "未开启"}
            </Badge>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            {state?.enabled ? "管理" : "设置"}
          </Button>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title="两步验证"
          description="用验证器 App 生成动态码，登录时额外验证一次。"
        >
          {query.isError ? (
            <Alert tone="danger" title="无法读取两步验证状态">
              检查网络后刷新页面重试。
            </Alert>
          ) : state ? (
            <TwoFactorFlow state={state} onChanged={() => void query.refetch()} />
          ) : (
            <Skeleton lines={3} label="正在读取两步验证状态" />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

type Stage = "idle" | "scan" | "verify" | "backup";

function TwoFactorFlow({ state, onChanged }: { state: TFAState; onChanged: () => void }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [setup, setSetup] = useState<TFASetup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [codesSaved, setCodesSaved] = useState(false);
  const [notice, setNotice] = useState("");

  const [disabling, setDisabling] = useState(false);
  const [disableCode, setDisableCode] = useState("");
  const [disableError, setDisableError] = useState("");
  const codeRef = useRef<HTMLDivElement>(null);

  const begin = useMutation({
    mutationFn: () => siteAccountApi.setupTFA(),
    onSuccess: (data) => {
      setSetup(data);
      setStage("scan");
      setCode("");
      setError("");
      setCodesSaved(false);
      setNotice("");
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "生成密钥失败，请稍后重试"),
  });

  const verify = useMutation({
    mutationFn: (value: string) => siteAccountApi.verifyTFA(value),
    onSuccess: (res) => {
      if (res.valid) {
        setStage("backup");
        setError("");
        return;
      }
      setCode("");
      setError("动态码不正确，请核对验证器里的六位数字。");
      window.setTimeout(() => codeRef.current?.querySelector("input")?.focus(), 40);
    },
    onError: (err) => {
      setCode("");
      setError(err instanceof ApiError ? err.message : "验证失败，请稍后重试");
    },
  });

  const enable = useMutation({
    mutationFn: () => siteAccountApi.enableTFA(),
    onSuccess: () => {
      setStage("idle");
      setSetup(null);
      setNotice("两步验证已开启");
      onChanged();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "开启失败，请稍后重试"),
  });

  const disable = useMutation({
    mutationFn: () => siteAccountApi.disableTFA(disableCode.trim()),
    onSuccess: () => {
      setDisabling(false);
      setDisableCode("");
      setDisableError("");
      setNotice("两步验证已关闭");
      onChanged();
    },
    onError: (err) => {
      setDisableCode("");
      setDisableError(err instanceof ApiError ? err.message : "关闭失败，请稍后重试");
    },
  });

  function cancelSetup() {
    setStage("idle");
    setSetup(null);
    setCode("");
    setError("");
    setCodesSaved(false);
  }
  if (state.enabled) {
    return (
      <div className={styles.stack}>
        <div className={styles.statusRow}>
          <Badge tone="success" size="sm">
            已开启
          </Badge>
          {state.added_at ? <span className={styles.meta}>开启于 {timeText(state.added_at)}</span> : null}
          <span className={styles.meta}>备用码剩余 {state.backup_codes_left} 个</span>
        </div>
        <p className={styles.hint}>登录时除密码外，还需要输入验证器里的六位动态码或一个备用码。</p>

        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
        {disableError ? (
          <Alert tone="danger" title="未关闭">
            {disableError}
          </Alert>
        ) : null}

        {disabling ? (
          <form
            className={styles.stack}
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              if (disableCode.trim().length < 6) return;
              setDisableError("");
              disable.mutate();
            }}
            noValidate
          >
            <Input
              label="动态码或备用码"
              description="输入验证器里的六位数字，或一个尚未使用的备用码。"
              value={disableCode}
              autoComplete="one-time-code"
              onChange={(event) => setDisableCode(event.target.value)}
              required
            />
            <div className={styles.actions}>
              <Button type="submit" loading={disable.isPending}>
                确认关闭
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDisabling(false);
                  setDisableCode("");
                  setDisableError("");
                }}
              >
                取消
              </Button>
            </div>
          </form>
        ) : (
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={() => setDisabling(true)}>
              关闭两步验证
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (stage === "idle" || !setup) {
    return (
      <div className={styles.stack}>
        <div className={styles.statusRow}>
          <Badge tone="neutral" size="sm">
            未开启
          </Badge>
          <span className={styles.meta}>推荐开启，防止密码泄露后被直接登录</span>
        </div>
        <p className={styles.hint}>
          用验证器 App（Google Authenticator、1Password、Microsoft Authenticator 等）扫描二维码，
          之后每次登录都要再输入一个六位动态码。
        </p>
        {notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
        {error ? (
          <Alert tone="danger" title="未能开始设置">
            {error}
          </Alert>
        ) : null}
        <div className={styles.actions}>
          <Button type="button" loading={begin.isPending} onClick={() => begin.mutate()}>
            开始设置
          </Button>
        </div>
      </div>
    );
  }

  if (stage === "scan") {
    return (
      <div className={styles.stack}>
        <p className={styles.hint}>用验证器扫描二维码，或手动输入下方密钥。</p>
        <div className={styles.scan}>
          <Image
            className={styles.qr}
            src={setup.qr_data_url}
            alt={`${setup.issuer} 两步验证二维码`}
            width={160}
            height={160}
            unoptimized
          />
          <div className={styles.scanText}>
            <span className={styles.meta}>
              账号：{setup.account}
            </span>
            <div className={styles.keyRow}>
              <code className={styles.setupKey}>{formatSecret(setup.secret)}</code>
              <CopyButton value={setup.secret} label="复制密钥" variant="plain" />
            </div>
            <p className={styles.hint}>密钥只显示这一次，关掉页面后需要重新生成。</p>
          </div>
        </div>
        <div className={styles.actions}>
          <Button type="button" onClick={() => setStage("verify")}>
            下一步
          </Button>
          <Button type="button" variant="ghost" onClick={cancelSetup}>
            取消
          </Button>
        </div>
      </div>
    );
  }

  if (stage === "verify") {
    return (
      <div className={styles.stack}>
        <p className={styles.hint}>输入验证器里当前显示的六位数字，确认密钥已经生效。</p>
        {error ? (
          <Alert tone="danger" title="验证未通过">
            {error}
          </Alert>
        ) : null}
        <form
          className={styles.stack}
          onSubmit={(event) => {
            event.preventDefault();
            if (code.length === 6 && !verify.isPending) verify.mutate(code);
          }}
          noValidate
        >
          <div ref={codeRef}>
            <OtpInput
              label="动态码"
              value={code}
              onChange={(value) => {
                setCode(value);
                if (error) setError("");
                if (value.length === 6 && !verify.isPending) verify.mutate(value);
              }}
              autoFocus
              disabled={verify.isPending}
            />
          </div>
          <div className={styles.actions}>
            <Button type="submit" loading={verify.isPending} disabled={code.length < 6}>
              验证
            </Button>
            <Button type="button" variant="ghost" onClick={() => setStage("scan")}>
              返回扫码
            </Button>
          </div>
        </form>
      </div>
    );
  }

  // stage === "backup"
  return (
    <div className={styles.stack}>
      <p className={styles.hint}>
        保存这 {setup.backup_codes.length} 个备用码。验证器丢失时，每个备用码可以代替一次动态码登录，
        用掉一个就少一个。
      </p>
      <ul className={styles.codes}>
        {setup.backup_codes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      {error ? (
        <Alert tone="danger" title="未能开启">
          {error}
        </Alert>
      ) : null}

      <div className={styles.actions}>
        <CopyButton value={setup.backup_codes.join("\n")} label="复制全部" />
        <Button type="button" variant="secondary" onClick={() => downloadCodes(setup.backup_codes)}>
          下载为文本
        </Button>
      </div>

      <Checkbox
        label="我已妥善保存这些备用码"
        checked={codesSaved}
        onCheckedChange={(next) => setCodesSaved(next === true)}
      />

      <div className={styles.actions}>
        <Button
          type="button"
          loading={enable.isPending}
          disabled={!codesSaved}
          onClick={() => enable.mutate()}
        >
          开启两步验证
        </Button>
        <Button type="button" variant="ghost" onClick={cancelSetup}>
          取消
        </Button>
      </div>
    </div>
  );
}

/** 密钥每四位加一个空格：手抄时不容易错位。复制仍然用原始值。 */
function formatSecret(secret: string) {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

/** 备用码下载是纯客户端动作，不经过服务端。 */
function downloadCodes(codes: string[]) {
  const blob = new Blob([codes.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "oranovel-backup-codes.txt";
  link.click();
  URL.revokeObjectURL(url);
}

export default TwoFactorPanel;
