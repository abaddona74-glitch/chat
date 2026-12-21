import { askClaude } from "./claude.mjs";
import { check } from "./checks.mjs";
import { untilQuiet } from "./game.mjs";
import { collect, diffOf, keep, prepare } from "./copy.mjs";

const MAX_ROUNDS = 3;

const firstPrompt = (task) =>
  `Quyidagi muammoni tuzat.\n\n<xabar>\n${task.replace(/<\/?xabar>/gi, "")}\n</xabar>`;

/** Repairs, checks and, while the checks fail, repairs again. */
export async function work(config, job, signal, log) {
  await prepare(config, job.id);
  let prompt = firstPrompt(job.task);
  let session;
  let summary = "";
  let checks = "";
  let diff = "";
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    signal.throwIfAborted();
    log(`vazifa ${job.id}: Claude, ${round}-urinish`);
    const answer = await askClaude(config, prompt, { session, signal });
    ({ session, summary } = answer);
    log(`vazifa ${job.id}: Claude tugatdi, ${answer.used}`);
    signal.throwIfAborted();
    const { files, forbidden } = await collect(config);
    diff = await diffOf(config);
    if (!answer.fixed) return { ok: false, summary, checks: "", diff, branch: null };
    if (!files.length) return { ok: false, summary: `Claude hech narsani o'zgartirmadi. ${summary}`, checks: "", diff: "", branch: null };
    if (forbidden.length) {
      checks = `Tegish mumkin bo'lmagan fayllar: ${forbidden.slice(0, 10).join(", ")}`;
      prompt = `${checks}. Ularni avvalgi holiga qaytar, ruxsat etilgan fayllar bilan tuzat.`;
      continue;
    }
    // Claude mostly waits for the network, but the checks take the whole processor.
    await untilQuiet(config, signal, log);
    log(`vazifa ${job.id}: tekshiruv, ${files.length} fayl`);
    const results = await check(config, files, signal);
    checks = results.map(({ name, ok }) => `${ok ? "o'tdi" : "XATO"}: ${name}`).join("\n");
    const failed = results.filter((r) => !r.ok);
    if (!failed.length) return { ok: true, summary, checks, diff, branch: await keep(config, job.id, summary) };
    prompt = `Tekshiruv o'tmadi. Shuni to'g'rila.\n\n${failed.map((r) => `${r.name}:\n${r.log}`).join("\n\n")}`;
  }
  return { ok: false, summary: `${MAX_ROUNDS} urinishda ham tekshiruvdan o'tmadi. ${summary}`, checks, diff, branch: null };
}
