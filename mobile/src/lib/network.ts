/**
 * Whether an error thrown by `fetch` means the request never got an answer
 * (no connection, a name that does not resolve, a dropped socket).
 *
 * Three runtimes word it three ways, and only one throws a TypeError:
 * - Expo's native fetch (`expo/fetch`, installed as the global `fetch` since
 *   Expo 52) throws a plain Error, "fetch failed: java.net.UnknownHostException…";
 * - React Native's old fetch threw TypeError "Network request failed";
 * - a browser throws TypeError "Failed to fetch" (Firefox: "NetworkError…").
 * Matching only the last two let the phone show the raw Java message on Home
 * (2026-12-09). Any code that turns a direct provider fetch's failure into
 * words goes through this; the Worker's own client wraps it as
 * `ApiError` code `offline` (`lib/api.ts`).
 */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  if (!(e instanceof Error)) return false;
  return /^fetch failed\b|Network request failed|Failed to fetch|NetworkError/i.test(e.message);
}
