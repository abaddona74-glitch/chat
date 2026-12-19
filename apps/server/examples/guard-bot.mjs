// Namuna bot: guruh qorovuli. Admin biror xabarga javob qilib yozadi, buyruq o'sha xabar egasiga tegishli bo'ladi:
//   /jim 10   10 daqiqa yoza olmaydi (raqamsiz: admin yechguncha)
//   /gapir    yana yoza oladi
//   /chiqar   guruhdan chiqariladi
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

const actions = {
  jim: async (who, minutes) => {
    await call("restrictChatMember", {
      ...who,
      permissions: { can_send_messages: false },
      until_date: minutes ? Math.floor(Date.now() / 1000) + minutes * 60 : 0
    });
    return minutes ? `${minutes} daqiqa yoza olmaydi.` : "Admin ruxsat berguncha yoza olmaydi.";
  },
  gapir: async (who) => {
    await call("restrictChatMember", { ...who, permissions: { can_send_messages: true } });
    return "Yana yoza oladi.";
  },
  chiqar: async (who) => {
    await call("banChatMember", who); // Guruhda bu haqda yozuv o'zi chiqadi.
  }
};

async function onMessage({ message_id, chat, from, text = "", reply_to_message: target }) {
  const [, command, name, minutes] = /^\/(\w+)(?:@(\w+))?(?:\s+(\d{1,5}))?/.exec(text) ?? [];
  if (!Object.hasOwn(actions, command) || (name && name.toLowerCase() !== me.username.toLowerCase())) return;
  const answer = (words) =>
    call("sendMessage", { chat_id: chat.id, text: words, reply_to_message_id: message_id });

  if (chat.type === "private") return call("sendMessage", { chat_id: chat.id, text: "Meni guruhga qo'shib, admin qiling." });

  // Buni tekshirmasangiz, istalgan a'zo boshqalarni jim qila oladi yoki chiqarib yuboradi.
  const { status } = await call("getChatMember", { chat_id: chat.id, user_id: from.id });
  if (!["creator", "administrator"].includes(status)) return answer("Bu buyruq faqat adminlar uchun.");
  if (!target) return answer("Kerakli odamning xabariga javob qilib yozing.");

  try {
    const result = await actions[command]({ chat_id: chat.id, user_id: target.from.id }, Number(minutes));
    if (result) await answer(`${target.from.first_name}: ${result}`);
  } catch (error) {
    console.error(error.message);
    await answer("Bajarib bo'lmadi. Men adminmanmi? Guruh egasi va adminlarga tega olmayman.");
  }
}

await call("setMyCommands", {
  commands: [
    { command: "jim", description: "Yozishini cheklash, masalan /jim 10 (daqiqa)" },
    { command: "gapir", description: "Cheklovni yechish" },
    { command: "chiqar", description: "Guruhdan chiqarish" }
  ]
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
