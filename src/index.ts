import type { Env, QueueMessage } from "./env.ts";
import { activeWatchers, getWatcher } from "../config/watchers.ts";
import { runCheck } from "./check/runCheck.ts";
import { runProfile } from "./daily/runProfile.ts";
import { applyRetention, rollupDay } from "./daily/rollup.ts";
import { STANDINGS_KEY, publishStandings } from "./build/standings.ts";
import { addDays, isoDate } from "./lib/time.ts";

export const CRON = {
  hourlyChecks: "7 * * * *",
  hourlyBuild: "37 * * * *",
  daily: "23 4 * * *",
} as const;

/** Spread the hourly checks over ~25 minutes so we never hit everyone at once. */
const STAGGER_WINDOW_S = 25 * 60;

/** Queues accept at most 100 messages per sendBatch. */
async function sendAll(env: Env, msgs: { body: QueueMessage; delaySeconds: number }[]): Promise<void> {
  for (let i = 0; i < msgs.length; i += 100) await env.CHECKS.sendBatch(msgs.slice(i, i + 100));
}

export async function enqueueChecks(env: Env, now: Date): Promise<number> {
  const roster = activeWatchers();
  if (!roster.length) return 0;
  const step = Math.floor(STAGGER_WINDOW_S / roster.length);
  await sendAll(
    env,
    roster.map((w, i) => ({
      body: { kind: "check", watcher_id: w.id, scheduled_at: now.toISOString() } satisfies QueueMessage,
      delaySeconds: Math.min(i * step, 43_200),
    })),
  );
  return roster.length;
}

export async function enqueueProfiles(env: Env, date: string): Promise<number> {
  const roster = activeWatchers();
  if (!roster.length) return 0;
  const step = Math.floor(STAGGER_WINDOW_S / roster.length);
  await sendAll(
    env,
    roster.map((w, i) => ({
      body: { kind: "profile", watcher_id: w.id, date } satisfies QueueMessage,
      delaySeconds: i * step,
    })),
  );
  return roster.length;
}

export async function runDaily(env: Env, now: Date): Promise<void> {
  const today = isoDate(now);
  await rollupDay(env, activeWatchers(), addDays(today, -1));
  await applyRetention(env.DB, now);
  await enqueueProfiles(env, today);
}

async function handleMessage(env: Env, msg: QueueMessage): Promise<void> {
  const w = getWatcher(msg.watcher_id);
  // Removed (active: false) since it was queued: never fetch it again.
  if (!w || !w.active) return;
  if (msg.kind === "check") await runCheck(env, w);
  else if (msg.kind === "profile") await runProfile(env, w, msg.date);
}

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    ...init,
    headers: { "content-type": "application/json; charset=utf-8", ...(init.headers ?? {}) },
  });

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/api/standings.json") {
      if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
      const body = await env.KV.get(STANDINGS_KEY, { cacheTtl: 300 });
      if (!body) return json({ error: "standings not built yet" }, { status: 503, headers: { "retry-after": "600" } });
      return json(body, { headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" } });
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, { status: 404 });
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response("Not found", { status: 404 });
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const now = new Date(controller.scheduledTime);
    switch (controller.cron) {
      case CRON.hourlyChecks:
        ctx.waitUntil(enqueueChecks(env, now));
        break;
      case CRON.hourlyBuild:
        ctx.waitUntil(publishStandings(env, activeWatchers(), now).then(() => undefined));
        break;
      case CRON.daily:
        ctx.waitUntil(runDaily(env, now));
        break;
      default:
        console.warn(`unknown cron ${controller.cron}`);
    }
  },

  async queue(batch: MessageBatch<QueueMessage>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await handleMessage(env, message.body);
        message.ack();
      } catch (e) {
        console.error(`queue ${message.body.kind} ${message.body.watcher_id} failed: ${(e as Error).stack ?? e}`);
        message.retry({ delaySeconds: 60 });
      }
    }
  },
} satisfies ExportedHandler<Env, QueueMessage>;
