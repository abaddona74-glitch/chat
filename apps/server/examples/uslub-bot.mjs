// Namuna bot: inline rejim. Istalgan chatda "@botingiz_bot salom" deb yozing, bot matnni har xil uslubda taklif qiladi.
// Avval yoqing: Sozlamalar -> Botlarim -> bot -> "Inline rejim". Node 18+ yetarli.
// Ishga tushirish:  BOT_TOKEN=... API_URL=http://localhost:4000 node examples/uslub-bot.mjs
const { BOT_TOKEN, API_URL = "http://localhost:4000" } = process.env;
if (!BOT_TOKEN) throw new Error("BOT_TOKEN kerak");

async function call(method, params = {}) {
  const response = await fetch(`${API_URL}/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params)
  });
  const answer = await response.json();
  if (!answer.ok) throw new Error(`${method}: ${answer.description}`);
  return answer.result;
}

const me = await call("getMe");
if (!me.supports_inline_queries) console.warn("Inline rejim o'chiq: Sozlamalar -> Botlarim dan yoqing.");

const html = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const styles = [
  ["Qalin", (text) => `<b>${html(text)}</b>`],
  ["Qiya", (text) => `<i>${html(text)}</i>`],
  ["Yashirin", (text) => `<tg-spoiler>${html(text)}</tg-spoiler>`],
  ["KATTA HARFLAR", (text) => html(text.toUpperCase())],
  ["Teskari", (text) => html([...text].reverse().join(""))]
];

async function onInlineQuery({ id, query }) {
  const results = query
    ? styles.map(([title, style]) => ({
        type: "article",
        id: title,
        title,
        description: query,
        input_message_content: { message_text: style(query), parse_mode: "HTML" }
      }))
    : [];
  await call("answerInlineQuery", { inline_query_id: id, results });
}

console.log(`@${me.username} ishlayapti`);
let offset = 0;
while (true) {
  try {
    const updates = await call("getUpdates", { offset, timeout: 50 });
    for (const update of updates) {
      offset = update.update_id + 1;
      if (update.inline_query) await onInlineQuery(update.inline_query).catch((e) => console.error(e.message));
    }
  } catch (error) {
    console.error(error.message);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
