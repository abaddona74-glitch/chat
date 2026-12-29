import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { recordIncident } from "../lib/incidents.js";
import { authRequired } from "../middleware/auth.js";

/** Where the apps tell that they broke. */
export const incidentsRouter = Router();

const reportSchema = z.object({
  source: z.enum(["desktop", "mobile", "web"]),
  message: z.string().trim().min(1).max(500),
  stack: z.string().max(8000).default(""),
  version: z.string().max(20).regex(/^[\w.-]*$/).default("")
});

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.user!.id,
  message: { message: "Juda ko'p xabar." }
});

incidentsRouter.post("/", authRequired, limiter, (req, res) => {
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "Noto'g'ri ma'lumot." });
  const { source, message, stack, version } = parsed.data;
  // Its first lines repeat the message, in the words of the browser.
  const frames = stack.split("\n").filter((line) => /^\s*at |@/.test(line)).map((line) => `    at ${line.trim().replace(/^at /, "")}`);
  recordIncident(source, [message.replace(/\s+/g, " "), ...frames].join("\n"), version || null);
  return res.status(204).end();
});
