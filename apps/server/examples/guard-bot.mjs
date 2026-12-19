// Namuna bot: guruh qorovuli. Admin xabarga /chiqar deb javob yozsa, o'sha xabar egasi guruhdan chiqariladi.
// Bot guruhda admin bo'lishi kerak. Node 18+ yetarli.
// Ishga tushirish:  BOT_TOKEN=... API_URL=http://localhost:4000 node examples/guard-bot.mjs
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

async function onMessage({ message_id, chat, from, text = "", reply_to_message: target }) {
  const [, command, name] = /^\/(\w+)(?:@(\w+))?/.exec(text) ?? [];
  if (command !== "chiqar" || (name && name.toLowerCase() !== me.username.toLowerCase())) return;
  const answer = (words) =>
    call("sendMessage", { chat_id: chat.id, text: words, reply_to_message_id: message_id });

  if (chat.type === "private") return call("sendMessage", { chat_id: chat.id, text: "Meni guruhga qo'shib, admin qiling." });

  // Buni tekshirmasangiz, istalgan a'zo boshqalarni chiqarib yubora oladi.
  const { status } = await call("getChatMember", { chat_id: chat.id, user_id: from.id });
  if (!["creator", "administrator"].includes(status)) return answer("Bu buyruq faqat adminlar uchun.");
  if (!target) return answer("Chiqariladigan odamning xabariga javob qilib yozing.");

  try {
    await call("banChatMember", { chat_id: chat.id, user_id: target.from.id });
  } catch (error) {
    console.error(error.message);
    await answer("Chiqarib bo'lmadi. Men adminmanmi? Guruh egasi va adminlarni chiqara olmayman.");
  }
}

await call("setMyCommands", {
  commands: [{ command: "chiqar", description: "Javob qilingan xabar egasini chiqarish (adminlar)" }]
});
console.log("Ishga tushdi:", me.username);

let offset = 0;
for (;;) {
  try {
    const updates = await call("getUpdates", { offset, timeout: 30 });
    for (const update of updates) {
      offset = update.update_id + 1;
      if (update.message) await onMessage(update.message);
    }
  } catch (error) {
    console.error(error.message);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
