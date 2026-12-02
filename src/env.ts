export interface Env {
  DB: D1Database;
  KV: KVNamespace;
  CHECKS: Queue<QueueMessage>;
  /** Browser Rendering. Optional so local tests can run without it. */
  BROWSER?: Fetcher;
  AI?: Ai;
  ASSETS?: Fetcher;
  /** "off" (default) or "auto" (switch a site to Workers AI after 3 null checks). */
  AI_FALLBACK?: string;
  USER_AGENT?: string;
  /** Workers AI model used by the fallback extractor. */
  AI_MODEL?: string;
}

export type QueueMessage =
  | { kind: "check"; watcher_id: string; scheduled_at: string }
  | { kind: "profile"; watcher_id: string; date: string };

export const DEFAULT_USER_AGENT = "PortWatchWatcher/0.1 (+https://grandtheft.fail/#about)";

export function userAgent(env: Env): string {
  return env.USER_AGENT || DEFAULT_USER_AGENT;
}
