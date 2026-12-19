// Namuna bot: yozilgan matnni qaytaradi. Node 18+ yetarli, kutubxona kerak emas.
// Ishga tushirish:  BOT_TOKEN=... API_URL=http://localhost:4000 node examples/echo-bot.mjs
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

console.log("Ishga tushdi:", (await call("getMe")).username);

let offset = 0;
for (;;) {
  try {
    const updates = await call("getUpdates", { offset, timeout: 30 });
    for (const { update_id, message } of updates) {
      offset = update_id + 1;
      const text =
        message.text === "/start"
          ? `Salom, <b>${message.from.first_name.replace(/[<&]/g, "")}</b>! Menga biror narsa yozing.`
          : `Siz yozdingiz: ${(message.text ?? "matnsiz xabar").replace(/&/g, "&amp;").replace(/</g, "&lt;")}`;
      await call("sendMessage", { chat_id: message.chat.id, text, parse_mode: "HTML" });
    }
  } catch (error) {
    console.error(error.message);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
