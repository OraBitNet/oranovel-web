import "server-only";

/** The small public payload returned by GET /api/v1/install/status. */
export interface InstallStatus {
  db_connected: boolean;
  installed: boolean;
  version?: string;
}

interface Envelope<T> {
  success: boolean;
  data?: T;
}

/**
 * Read installation state directly from the API, without caching.
 *
 * This is used by route-group layouts before rendering the public site. A failed
 * API request is treated as "unknown", not "uninstalled": the API may be
 * temporarily unreachable, and redirecting to setup would hide the real outage.
 */
export async function readInstallStatus(): Promise<InstallStatus | null> {
  const base = (process.env.API_INTERNAL_URL ?? "http://localhost:8080").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}/api/v1/install/status`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const envelope = (await response.json()) as Envelope<InstallStatus>;
    if (!envelope.success || !envelope.data) return null;
    return envelope.data;
  } catch {
    return null;
  }
}

/** Pure predicate exported separately so the redirect rule is easy to test. */
export function shouldRedirectToInstall(status: InstallStatus | null): boolean {
  return status !== null && !status.installed;
}
