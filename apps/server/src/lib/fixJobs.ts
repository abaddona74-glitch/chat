import type { FixJob, FixStatus, Incident } from "@prisma/client";
import { env } from "../config/env.js";
import type { InlineButton } from "./botMarkup.js";
import { asCode, when, withoutLinks, type Reply } from "./cardinalText.js";
import { withoutSecrets } from "./incidents.js";
import { prisma } from "./prisma.js";

/** The queue between Cardinal and the "usta", which repairs the code on the administrator's computer. */

const DAY = 24 * 60 * 60 * 1000;
const MAX_AUTO_A_DAY = 5;
const MAX_WAITING = 10;
const MAX_TRIES = 2;
/** The worker reports twice a minute while it works. */
const SILENT_MS = 5 * 60 * 1000;
const AWAY_MS = 2 * 60 * 1000;
const DIFF_PAGE = 3000;

const STATUS: Record<FixStatus, string> = {
  QUEUED: "navbatda",
  RUNNING: "ishlanmoqda",
  READY: "tayyor, sizni kutmoqda",
  FAILED: "tuzatilmadi",
  REJECTED: "rad etildi"
};

const state = () => prisma.cardinalState.upsert({ where: { id: 1 }, update: {}, create: {} });

async function workerNote() {
  if (!env.WORKER_TOKEN) return "Usta hali serverga ulanmagan.";
  const { workerSeenAt, workerNote: note } = await state();
  if (!workerSeenAt || Date.now() - workerSeenAt.getTime() > AWAY_MS) return "Usta hozir yo'q, kompyuter yoqilganda boshlaydi.";
  if (note) return `Usta kutmoqda: ${note}`;
  return "Usta ulangan.";
}

const findActive = (incidentId: number) =>
  prisma.fixJob.findFirst({ where: { incidentId, status: { in: ["QUEUED", "RUNNING", "READY"] } } });

const taskOf = (i: Incident) =>
  `Xato #${i.id}, manbasi: ${i.source}${i.version ? ` v${i.version}` : ""}, ${i.count} marta chiqqan.\n\n${i.detail}`;

/** Gives fresh errors to the worker without being asked. Returns the ids of those it took. */
export async function fixByItself(incidents: Incident[]): Promise<Set<number>> {
  const taken = new Set<number>();
  if (!env.WORKER_TOKEN || !(await state()).autoFix) return taken;
  let left = MAX_AUTO_A_DAY - (await prisma.fixJob.count({ where: { auto: true, createdAt: { gte: new Date(Date.now() - DAY) } } }));
  for (const incident of incidents) {
    if (left <= 0) break;
    // One that was tried already waits for the administrator's word.
    if (await prisma.fixJob.findFirst({ where: { incidentId: incident.id } })) continue;
    await prisma.fixJob.create({ data: { incidentId: incident.id, task: taskOf(incident), auto: true } });
    taken.add(incident.id);
    left--;
  }
  return taken;
}

export async function fix(words: string): Promise<Reply> {
  if (!words) return "Nimani tuzatamiz? /fix 12 (xato raqami) yoki /fix muammoni yozing.";
  if ((await prisma.fixJob.count({ where: { status: "QUEUED" } })) >= MAX_WAITING) return "Navbat to'la. Avval /jobs ni ko'ring.";
  const id = Number(/^#?(\d{1,9})$/.exec(words)?.[1]);
  const incident = id ? await prisma.incident.findUnique({ where: { id } }) : null;
  if (id && !incident) return "Bunday xato yo'q. Ro'yxati: /errors";
  const active = incident && (await findActive(incident.id));
  if (active) return `Bu xato ustada: vazifa ${active.id}, ${STATUS[active.status]}.`;
  const job = await prisma.fixJob.create({
    data: incident ? { incidentId: incident.id, task: taskOf(incident) } : { task: withoutSecrets(words).slice(0, 4000) }
  });
  return `Vazifa ${job.id} navbatga qo'yildi. ${await workerNote()}`;
}

const nameOf = (job: FixJob) => withoutLinks(job.task.split("\n").filter(Boolean).at(job.incidentId ? 1 : 0) ?? "").slice(0, 120);

export async function jobs(): Promise<Reply> {
  const [list, { autoFix }, note] = [await prisma.fixJob.findMany({ orderBy: { id: "desc" }, take: 10 }), await state(), await workerNote()];
  const head = `${note}\nO'zi tuzatishi: ${autoFix ? "yoqilgan, kuniga " + MAX_AUTO_A_DAY + " tagacha" : "o'chiq"}`;
  return [head, ...list.map((j) => `**Vazifa ${j.id}**: ${STATUS[j.status]}\n${asCode(nameOf(j))}`)].join("\n\n");
}

export async function auto(words: string): Promise<Reply> {
  const on = /^(on|yoq)$/i.test(words) ? true : /^(off|o'chir|ochir)$/i.test(words) ? false : undefined;
  if (on === undefined) {
    return {
      text: `Yangi xatolarni ustaga o'zim beraman: ${(await state()).autoFix ? "yoqilgan" : "o'chiq"}.`,
      buttons: [[{ text: "Yoqish", callback_data: "/auto on" }, { text: "O'chirish", callback_data: "/auto off" }]]
    };
  }
  await prisma.cardinalState.upsert({ where: { id: 1 }, update: { autoFix: on }, create: { autoFix: on } });
  return on ? `Yangi xatolarni ustaga o'zim beraman, kuniga ${MAX_AUTO_A_DAY} tagacha.` : "Endi faqat /fix yozsangiz tuzatiladi.";
}

const findJob = async (words: string) => {
  const id = Number(/^#?(\d{1,9})$/.exec(words.split(/\s+/)[0])?.[1]);
  return id ? prisma.fixJob.findUnique({ where: { id } }) : null;
};

export async function diff(words: string): Promise<Reply> {
  const job = await findJob(words);
  if (!job?.diff) return "Bunday vazifa yo'q yoki unda o'zgarish yo'q. Ro'yxati: /jobs";
  const pages = Math.ceil(job.diff.length / DIFF_PAGE);
  const page = Math.min(Math.max(Number(words.split(/\s+/)[1]) || 1, 1), pages);
  const lines = job.diff.slice((page - 1) * DIFF_PAGE, page * DIFF_PAGE).split("\n");
  return {
    text: [`Vazifa ${job.id}, ${page}/${pages}`, ...lines.filter((l) => l.trim()).map((l) => `\`${withoutLinks(l.replace(/`/g, "'"))}\``)].join("\n"),
    buttons: page < pages ? [[{ text: "Davomi", callback_data: `/diff ${job.id} ${page + 1}` }]] : []
  };
}

export async function reject(words: string): Promise<Reply> {
  const job = await findJob(words);
  if (!job) return "Bunday vazifa yo'q. Ro'yxati: /jobs";
  const { count } = await prisma.fixJob.updateMany({
    where: { id: job.id, status: { in: ["QUEUED", "RUNNING", "READY"] } },
    data: { status: "REJECTED", finishedAt: new Date() }
  });
  return count ? `Vazifa ${job.id} rad etildi.` : `Vazifa ${job.id} allaqachon tugagan: ${STATUS[job.status]}.`;
}

// ── The worker's side ──

export async function workerIsHere(note: string | null) {
  const seen = { workerSeenAt: new Date(), workerNote: note };
  await prisma.cardinalState.upsert({ where: { id: 1 }, update: seen, create: seen });
}

const silentJob = () => ({ status: "RUNNING", seenAt: { lt: new Date(Date.now() - SILENT_MS) } }) as const;

export const jobWaits = async () => (await prisma.fixJob.count({ where: { OR: [{ status: "QUEUED" }, silentJob()] } })) > 0;

/** The next job, marked as taken. */
export async function takeJob(): Promise<{ id: number; task: string } | null> {
  const silent = silentJob();
  // Twice the computer went off in the middle of it: perhaps because of it.
  await prisma.fixJob.updateMany({
    where: { ...silent, tries: { gte: MAX_TRIES } },
    data: { status: "FAILED", summary: "Usta ish paytida ikki marta to'xtab qoldi.", finishedAt: new Date() }
  });
  const job = await prisma.fixJob.findFirst({ where: { OR: [{ status: "QUEUED" }, silent] }, orderBy: { id: "asc" } });
  if (!job) return null;
  const { count } = await prisma.fixJob.updateMany({
    where: { id: job.id, status: job.status, seenAt: job.seenAt },
    data: { status: "RUNNING", tries: { increment: 1 }, seenAt: new Date() }
  });
  return count ? { id: job.id, task: job.task } : null;
}

/** False when the job was taken away meanwhile, so the worker stops. */
export const stillWanted = async (id: number) =>
  (await prisma.fixJob.updateMany({ where: { id, status: "RUNNING" }, data: { seenAt: new Date() } })).count > 0;

export type JobResult = { ok: boolean; summary: string; checks: string; diff: string; branch: string | null };

export async function finishJob(id: number, { ok, ...result }: JobResult): Promise<Reply | null> {
  const clean = { ...result, summary: withoutSecrets(result.summary), checks: withoutSecrets(result.checks), diff: withoutSecrets(result.diff) };
  const { count } = await prisma.fixJob.updateMany({
    where: { id, status: "RUNNING" },
    data: { ...clean, status: ok ? "READY" : "FAILED", finishedAt: new Date() }
  });
  if (!count) return null;
  const job = await prisma.fixJob.findUniqueOrThrow({ where: { id } });
  const buttons: InlineButton[][] = [];
  if (job.diff) buttons.push([{ text: "O'zgarishni ko'rish", callback_data: `/diff ${id}` }]);
  if (ok) buttons.push([{ text: "Rad et", callback_data: `/reject ${id}` }]);
  return {
    text: [
      `**Vazifa ${id}: ${ok ? "tuzatildi" : "tuzatilmadi"}**${job.incidentId ? ` (xato #${job.incidentId})` : ""}`,
      asCode(nameOf(job)),
      withoutLinks(clean.summary).slice(0, 2000),
      clean.checks && `Tekshiruvlar:\n${withoutLinks(clean.checks).slice(0, 800)}`,
      ok && job.branch && `Branch: ${job.branch}. Hali hech qayerga chiqarilmadi.`
    ].filter(Boolean).join("\n\n"),
    buttons
  };
}
