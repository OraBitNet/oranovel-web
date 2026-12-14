"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { installApi, installStatusKey } from "@/lib/api";
import { ApiError } from "@/lib/api/client";
import type {
  ApiEnvelope,
  InstallAdminInput,
  InstallSiteInput,
  InstallStatusPayload,
} from "@/lib/api/types";

export { installStatusKey };

/** Which step a message belongs to. `finalize` is the last step, not an extra action. */
export type InstallPhase = "migrate" | "site" | "admin" | "finalize" | "load";

export interface InstallFailure {
  phase: InstallPhase;
  message: string;
  /** Input that should show the error inline, when the server names one. */
  field?: "site_name" | "site_url" | "timezone" | "username" | "email" | "password";
}

const FIELD_CODES: Record<string, NonNullable<InstallFailure["field"]>> = {
  invalid_username: "username",
  invalid_email: "email",
  weak_password: "password",
  user_exists: "username",
};

const KNOWN_FIELDS = new Set<NonNullable<InstallFailure["field"]>>([
  "site_name",
  "site_url",
  "timezone",
  "username",
  "email",
  "password",
]);

function failure(phase: InstallPhase, error: unknown): InstallFailure {
  if (!(error instanceof ApiError)) {
    return { phase, message: "请求失败，请稍后重试。" };
  }
  const named = error.details?.field;
  const field =
    typeof named === "string" && KNOWN_FIELDS.has(named as NonNullable<InstallFailure["field"]>)
      ? (named as NonNullable<InstallFailure["field"]>)
      : FIELD_CODES[error.code];
  return { phase, message: error.message, field };
}

/** Site form state, seeded once from the server and then owned by the user. */
export type SiteForm = InstallSiteInput;

/**
 * Drives the install wizard.
 *
 * Server status is the only source of truth for how far the flow has come;
 * every write answers with the fresh status, so the page never guesses.
 */
export function useInstallWizard() {
  const queryClient = useQueryClient();

  const status = useQuery({
    queryKey: installStatusKey,
    queryFn: () => installApi.status(),
    // Progress changes only when this page acts, and every action returns the
    // new status. A cached read on mount keeps a refresh from flashing a
    // skeleton once the flow is under way.
    staleTime: 30_000,
    retry: 0,
  });

  const data: InstallStatusPayload | undefined = status.data?.data;

  // 站点表单：null 表示「尚未编辑」，此时直接回落到服务端已保存的值。
  // 编辑过之后以本地为准，后到的 refetch 不会覆盖操作员输入。
  const [siteDraft, setSiteDraft] = useState<SiteForm | null>(null);
  const serverSite: SiteForm = {
    site_name: data?.site_name ?? "",
    site_url: data?.site_url ?? "",
    timezone: data?.timezone ?? "",
  };
  const site = siteDraft ?? serverSite;

  const [admin, setAdmin] = useState<InstallAdminInput>({ username: "", email: "", password: "" });
  const [failureState, setFailure] = useState<InstallFailure | null>(null);
  const [busy, setBusy] = useState<InstallPhase | null>(null);

  const run = useCallback(
    async (
      phase: InstallPhase,
      action: () => Promise<ApiEnvelope<InstallStatusPayload> | ApiEnvelope<{ installed: boolean; site_url: string }>>,
    ) => {
      setBusy(phase);
      setFailure(null);
      try {
        const res = await action();
        const payload = res.data;
        if (payload.installed && !("migrated" in payload)) {
          // The finish response is the minimal installed shape; read back the
          // full status so the page can settle before it navigates away.
          await queryClient.invalidateQueries({ queryKey: installStatusKey });
        } else {
          queryClient.setQueryData(installStatusKey, { ...res, data: payload });
        }
        return payload;
      } catch (err) {
        setFailure(failure(phase, err));
        return null;
      } finally {
        setBusy(null);
      }
    },
    [queryClient],
  );

  const migrate = useCallback(() => run("migrate", () => installApi.migrate()), [run]);
  const saveSite = useCallback(
    (body: SiteForm) => run("site", () => installApi.saveSite(body)),
    [run],
  );
  const createAdmin = useCallback(
    (body: InstallAdminInput) => run("admin", () => installApi.createAdmin(body)),
    [run],
  );
  const finish = useCallback(() => run("finalize", () => installApi.finish()), [run]);

  const current = useMemo(() => currentStep(data), [data]);

  return {
    status,
    data,
    current,
    site,
    setSite: (patch: Partial<SiteForm>) => {
      setSiteDraft((prev) => ({ ...(prev ?? serverSite), ...patch }));
    },
    admin,
    setAdmin: (patch: Partial<InstallAdminInput>) =>
      setAdmin((prev) => ({ ...prev, ...patch })),
    failure: failureState,
    busy,
    clearFailure: () => setFailure(null),
    refetch: () => status.refetch(),
    migrate,
    saveSite,
    createAdmin,
    finish,
    installed: data?.installed === true,
  };
}

/**
 * Index of the step in progress: 0 database, 1 site, 2 admin, 3 finish, and 4
 * (which is also `steps.length`) once everything is saved and only finalizing
 * is left. Finalizing an installed site is `installed`, handled above the flow.
 */
export function currentStep(status?: InstallStatusPayload): number {
  if (!status || !status.db_connected) return 0;
  if (status.installed) return 4;
  if (!status.migrated) return 0;
  if (!status.site_configured) return 1;
  if (!status.has_admin) return 2;
  return 3;
}
