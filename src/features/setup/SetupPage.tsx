"use client";

import { useEffect, useRef, useState } from "react";
import { useAdminNavigate } from "@/lib/admin/nav";
import { motion, useReducedMotion } from "motion/react";

import { Alert } from "@/components/uiora/alert/alert";
import { Badge } from "@/components/uiora/badge/badge";
import { Button } from "@/components/uiora/button/button";
import { Card } from "@/components/uiora/card/card";
import { Input } from "@/components/uiora/input/input";
import { Skeleton } from "@/components/uiora/skeleton/skeleton";
import { Stepper } from "@/components/uiora/stepper/stepper";
import { motionTokens } from "@/components/uiora/lib/motion-tokens";
import { PageHeader } from "@/components/admin/PageHeader";
import { ApiError } from "@/lib/api/client";
import { useInstallWizard } from "./useInstallWizard";
import type { InstallFailure } from "./useInstallWizard";
import styles from "./setup.module.css";

const STEP_COUNT = 4;
const LAST_STEP = STEP_COUNT - 1;

/**
 * The install wizard: a Stepper on top and one step at a time below it.
 *
 * 1. Check the database connection and run the migrations.
 * 2. Save the site name, URL, and timezone.
 * 3. Create the first admin account.
 * 4. Write the install record and hand over to the login page.
 *
 * Server status decides how far the flow has come; `view` only decides which
 * card is on screen, so an operator can step back to review what they saved.
 */
export default function SetupPage() {
  const navigate = useAdminNavigate();
  const reduceMotion = useReducedMotion() ?? false;
  const w = useInstallWizard();
  const { status, data, current, failure } = w;

  // 当前展示的卡片。null 表示「跟随服务端进度」；操作员手动回退时才写死。
  // 不再用 effect 在拿到数据后 setView：派生值在渲染期算即可。
  const [pinnedView, setPinnedView] = useState<number | null>(null);
  // The finish action needs the created username to prefill the login form.
  const createdAdmin = useRef("");

  const view = pinnedView ?? (data ? Math.min(current, LAST_STEP) : null);

  // Once the write lands the server flips the installed flag; leave the wizard.
  useEffect(() => {
    if (!w.installed) return;
    const username = createdAdmin.current;
    const query = new URLSearchParams({ next: "/dashboard/overview" });
    if (username) query.set("username", username);
    navigate(`/login?${query.toString()}`, { replace: true });
  }, [w.installed, navigate]);

  if (status.isLoading && !data) {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <Skeleton lines={6} label="正在读取安装状态" />
        </div>
      </main>
    );
  }

  if (status.isError && !data) {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <PageHeader title="安装 OraBit" description={`${STEP_COUNT} 步完成安装。每一步都可以安全重试。`} />
          <RecoveryAlert error={status.error} onRetry={() => status.refetch()} />
        </div>
      </main>
    );
  }

  if (!data) return null;
  if (data.installed) {
    // 渲染期不能调 router.replace；已安装时由上面的登录页 useEffect 接管，
    // 这里只给出过渡态。
    return <p className="muted">站点已安装，正在前往登录…</p>;
  }
  if (view === null) return null;

  const dbConnected = data.db_connected;
  const migrated = data.migrated === true;
  const siteConfigured = data.site_configured === true;
  const hasAdmin = data.has_admin === true;

  const fieldError = (field: InstallFailure["field"]) =>
    failure && failure.field === field ? failure.message : undefined;

  // Step 1 is not finished until the schema is in place, so it owns both the
  // connection check and the migration that makes the rest of the flow possible.
  const databaseReady = dbConnected && migrated;

  const back = (target: number) => setPinnedView(target);
  const advance = (target: number) => () => setPinnedView(target);

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <PageHeader title="安装 OraBit" description={`${STEP_COUNT} 步完成安装。每一步都可以安全重试。`} />

        <Stepper
          label="安装进度"
          orientation="horizontal"
          details="current"
          current={current}
          onStepSelect={setPinnedView}
          completeLabel={`${STEP_COUNT} 步全部完成`}
          steps={[
            {
              id: "database",
              label: "数据库连通性",
              description: "连接数据库并建表",
              error: failure?.phase === "migrate" ? failure.message : undefined,
            },
            {
              id: "site",
              label: "站点信息",
              description: "名称、地址与时区",
              error: failure?.phase === "site" ? failure.message : undefined,
            },
            {
              id: "admin",
              label: "创建管理员",
              description: "用于登录后台",
              error: failure?.phase === "admin" ? failure.message : undefined,
            },
            {
              id: "finish",
              label: "完成安装",
              description: "写入安装记录",
              error: failure?.phase === "finalize" ? failure.message : undefined,
            },
          ]}
        />

        <motion.div
          key={view}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduceMotion ? { duration: 0 } : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}
        >
          {view === 0 && !dbConnected ? (
            // No connection means no step can run: show only the recovery
            // message, without the step card or its disabled action.
            <RecoveryAlert onRetry={() => status.refetch()} />
          ) : null}

          {view === 0 && dbConnected ? (
            <Card title="1. 数据库连通性" description="确认服务能连上数据库，并执行建表与初始化数据。">
              <div className={styles.cardBody}>
                {migrated ? (
                  <p className={styles.note}>
                    <Badge tone="success" dot>已建表</Badge>
                    数据库连接正常，数据表已就绪。
                  </p>
                ) : (
                  <p className={styles.note}>
                    <Badge tone="success" dot>已连接</Badge>
                    数据库连接正常。
                  </p>
                )}
                {failure?.phase === "migrate" ? (
                  <Alert tone="danger" title="迁移失败">
                    {failure.message}
                  </Alert>
                ) : null}
                <div className={styles.panelActions}>
                  {databaseReady ? (
                    <>
                      <Button
                        variant="secondary"
                        loading={w.busy === "migrate"}
                        onClick={() => void w.migrate()}
                      >
                        重新执行迁移
                      </Button>
                      <Button onClick={advance(1)}>下一步</Button>
                    </>
                  ) : (
                    <Button
                      loading={w.busy === "migrate"}
                      onClick={async () => {
                        const res = await w.migrate();
                        if (res) setPinnedView(1);
                      }}
                    >
                      执行迁移
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ) : null}

          {view === 1 ? (
            <Card title="2. 站点信息" description="站点名称、访问地址与时区，之后可在后台修改。">
              <form
                className={styles.form}
                onSubmit={async (event) => {
                  event.preventDefault();
                  const res = await w.saveSite(w.site);
                  if (res) setPinnedView(2);
                }}
              >
                <Input
                  label="站点名称"
                  required
                  value={w.site.site_name}
                  error={fieldError("site_name")}
                  onChange={(event) => w.setSite({ site_name: event.target.value })}
                />
                <Input
                  label="站点地址"
                  placeholder="https://example.com"
                  value={w.site.site_url}
                  error={fieldError("site_url")}
                  onChange={(event) => w.setSite({ site_url: event.target.value })}
                />
                <Input
                  label="时区"
                  description="IANA 时区，例如 Asia/Shanghai"
                  value={w.site.timezone}
                  error={fieldError("timezone")}
                  onChange={(event) => w.setSite({ timezone: event.target.value })}
                />
                {failure?.phase === "site" && !failure.field ? (
                  <Alert tone="danger" title="保存站点信息失败">
                    {failure.message}
                  </Alert>
                ) : null}
                <div className={styles.panelActions}>
                  <Button type="button" variant="ghost" onClick={() => back(0)}>
                    上一步
                  </Button>
                  <div className={styles.actionGroup}>
                    {siteConfigured ? (
                      <>
                        <Badge tone="success" dot>已保存</Badge>
                        <Button variant="secondary" type="submit" loading={w.busy === "site"}>
                          保存站点信息
                        </Button>
                        <Button type="button" onClick={advance(2)}>
                          下一步
                        </Button>
                      </>
                    ) : (
                      <Button type="submit" loading={w.busy === "site"} disabled={!migrated}>
                        保存站点信息
                      </Button>
                    )}
                  </div>
                </div>
              </form>
            </Card>
          ) : null}

          {view === 2 ? (
            <Card title="3. 创建管理员" description="用这个账号登录 /admin 管理站点。">
              {hasAdmin ? (
                <div className={styles.cardBody}>
                  <p className={styles.note}>
                    <Badge tone="success" dot>已创建</Badge>
                    管理员已创建，可以进入下一步完成安装。
                  </p>
                  <div className={styles.panelActions}>
                    <Button type="button" variant="ghost" onClick={() => back(1)}>
                      上一步
                    </Button>
                    <Button onClick={advance(3)}>下一步</Button>
                  </div>
                </div>
              ) : (
                <form
                  className={styles.form}
                  onSubmit={async (event) => {
                    event.preventDefault();
                    createdAdmin.current = w.admin.username.trim();
                    const res = await w.createAdmin(w.admin);
                    if (res) setPinnedView(3);
                  }}
                >
                  <Input
                    label="用户名"
                    required
                    minLength={3}
                    autoComplete="username"
                    description="3 到 60 位字母、数字、下划线或连字符"
                    value={w.admin.username}
                    disabled={!siteConfigured}
                    error={fieldError("username")}
                    onChange={(event) => w.setAdmin({ username: event.target.value })}
                  />
                  <Input
                    label="邮箱"
                    type="email"
                    required
                    autoComplete="email"
                    value={w.admin.email}
                    disabled={!siteConfigured}
                    error={fieldError("email")}
                    onChange={(event) => w.setAdmin({ email: event.target.value })}
                  />
                  <Input
                    label="密码"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    description="至少 8 位"
                    value={w.admin.password}
                    disabled={!siteConfigured}
                    error={fieldError("password")}
                    onChange={(event) => w.setAdmin({ password: event.target.value })}
                  />
                  {!siteConfigured ? <p className={styles.hint}>请先保存站点信息。</p> : null}
                  {failure?.phase === "admin" && !failure.field ? (
                    <Alert tone="danger" title="创建管理员失败">
                      {failure.message}
                    </Alert>
                  ) : null}
                  <div className={styles.panelActions}>
                    <Button type="button" variant="ghost" onClick={() => back(1)}>
                      上一步
                    </Button>
                    <Button type="submit" loading={w.busy === "admin"} disabled={!siteConfigured}>
                      创建管理员
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          ) : null}

          {view === 3 ? (
            <Card title="4. 完成安装" description="写入安装记录后，站点即可正常访问。">
              <div className={styles.cardBody}>
                {failure?.phase === "finalize" ? (
                  <Alert tone="danger" title="完成安装失败">
                    {failure.message}
                  </Alert>
                ) : null}
                <p className={styles.hint}>完成后将跳转到登录页，用户名会自动填好。</p>
                <div className={styles.panelActions}>
                  <Button type="button" variant="ghost" onClick={() => back(2)}>
                    上一步
                  </Button>
                  <Button loading={w.busy === "finalize"} disabled={!hasAdmin} onClick={() => void w.finish()}>
                    完成安装，进入后台
                  </Button>
                </div>
              </div>
            </Card>
          ) : null}
        </motion.div>
      </div>
    </main>
  );
}

/** The one recovery message used whenever the wizard cannot reach the server. */
function RecoveryAlert({ error, onRetry }: { error?: unknown; onRetry: () => void }) {
  const failedToRead = error !== undefined;
  return (
    <Alert
      tone="danger"
      title={failedToRead ? "读取安装状态失败" : "数据库未连接"}
    >
      <span className={styles.recovery}>
        {failedToRead
          ? error instanceof ApiError
            ? error.message
            : "请求失败，请稍后重试。"
          : "服务启动时没能连上数据库，安装向导暂时无法继续。请检查 JIO_DATABASE_DSN 的地址、用户名与密码，确认数据库已启动后重启服务，再回到本页。"}
      </span>
      <span className={styles.recoveryActions}>
        <Button variant="secondary" size="sm" onClick={onRetry}>
          重新检测
        </Button>
      </span>
    </Alert>
  );
}
