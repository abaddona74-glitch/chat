import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import { finishJob, jobWaits, stillWanted, takeJob, workerIsHere } from "../lib/fixJobs.js";
import { recordIncident } from "../lib/incidents.js";
import { tellAdmins } from "../lib/serverConsole.js";

/** The doors of the "usta". It only asks: nothing here reaches the administrator's computer. */
export const workerRouter = Router();

const hash = (text: string) => createHash("sha256").update(text).digest();

// Counts only the wrong ones, so guessing is slow and the worker is not hindered.
workerRouter.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 20, skipSuccessfulRequests: true, legacyHeaders: false }));

workerRouter.use((req, res, next) => {
  const given = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
  if (!env.WORKER_TOKEN || !timingSafeEqual(hash(given), hash(env.WORKER_TOKEN))) {
    return res.status(401).json({ message: "Ruxsat yo'q." });
  }
  return next();
});

const hereSchema = z.object({
  /** Set when it cannot work, for example Claude is not signed in. */
  note: z.string().max(300).nullable().default(null),
  /** Minutes the server did not answer it, told once it answers again. */
  outageMinutes: z.number().int().min(1).max(100_000).optional(),
  /** Only asks whether there is work, without taking it. */
  peek: z.boolean().default(false)
});

workerRouter.post("/next", async (req, res) => {
  const { note, outageMinutes, peek } = hereSchema.parse(req.body ?? {});
  await workerIsHere(note);
  if (outageMinutes) recordIncident("server", `Server ${outageMinutes} daqiqa tashqaridan javob bermadi`);
  if (peek || note) return res.json({ job: null, waiting: await jobWaits() });
  return res.json({ job: await takeJob() });
});

workerRouter.post("/jobs/:id/alive", async (req, res) => {
  await workerIsHere(null);
  return res.json({ wanted: await stillWanted(Number(req.params.id) || 0) });
});

const resultSchema = z.object({
  ok: z.boolean(),
  summary: z.string().max(5000),
  checks: z.string().max(5000).default(""),
  diff: z.string().max(200_000).default(""),
  branch: z.string().regex(/^usta\/\d+$/).nullable().default(null)
});

workerRouter.post("/jobs/:id/result", async (req, res) => {
  const parsed = resultSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Noto'g'ri ma'lumot." });
  const reply = await finishJob(Number(req.params.id) || 0, parsed.data);
  if (reply) await tellAdmins(reply);
  return res.json({ taken: !!reply });
});
