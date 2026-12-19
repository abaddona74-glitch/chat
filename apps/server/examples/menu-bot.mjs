// Namuna bot: buyruqlar, xabar ostidagi tugmalar va pastki klaviatura. Guruhda ham ishlaydi. Node 18+ yetarli.
// Ishga tushirish:  BOT_TOKEN=... API_URL=http://localhost:4000 node examples/menu-bot.mjs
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

const counter = (count) => ({
  text: `Hisob: ${count}`,
  reply_markup: {
    inline_keyboard: [
      [
        { text: "−1", callback_data: `set:${count - 1}` },
        { text: "+1", callback_data: `set:${count + 1}` }
      ],
      [{ text: "Yordam", callback_data: "help" }, { text: "Yopish", callback_data: "close" }]
    ]
  }
});

async function onMessage({ chat, text: written = "", new_chat_members: newcomers }) {
  const send = (params) => call("sendMessage", { chat_id: chat.id, ...params });
  const inGroup = chat.type !== "private";
  // Guruhda buyruq bot nomi bilan keladi: /hisob@menyu_bot
  const text = written.replace(/^(\/\w+)@\w+/, "$1");
  if (newcomers) {
    const people = newcomers.filter((user) => !user.is_bot);
    if (people.length) await send({ text: `Xush kelibsiz, ${people.map((user) => user.first_name).join(", ")}!` });
  } else if (text === "/start" && !inGroup) {
    await send({
      text: "Salom! Pastdagi tugmalardan foydalaning yoki / yozing.",
      reply_markup: { keyboard: [["Hisoblagich"], ["Soat nechchi?", "Klaviaturani yopish"]] }
    });
  } else if (text === "/hisob" || text === "Hisoblagich") {
    await send(counter(0));
  } else if (text === "/soat" || text === "Soat nechchi?") {
    await send({ text: new Date().toLocaleTimeString("uz-UZ") });
  } else if (text === "Klaviaturani yopish") {
    await send({ text: "Yopildi. Qaytarish uchun /start", reply_markup: { remove_keyboard: true } });
  } else if (!inGroup) {
    await send({ text: "Tushunmadim. / yozsangiz, buyruqlarni ko'rasiz." });
  }
}

async function onButton({ id, data, message }) {
  const where = { chat_id: message.chat.id, message_id: message.message_id };
  // Har bosishga javob bering: tugma shungacha kutib turadi.
  if (data === "help") {
    await call("answerCallbackQuery", {
      callback_query_id: id,
      text: "Hisobni +1 va −1 bilan o'zgartiring.",
      show_alert: true
    });
    return;
  }
  if (data === "close") await call("deleteMessage", where);
  else await call("editMessageText", { ...where, ...counter(Number(data.split(":")[1])) });
  await call("answerCallbackQuery", { callback_query_id: id });
}

await call("setMyCommands", {
  commands: [
    { command: "hisob", description: "Hisoblagichni ochish" },
    { command: "soat", description: "Hozirgi vaqt" }
  ]
});
console.log("Ishga tushdi:", (await call("getMe")).username);

let offset = 0;
for (;;) {
  try {
    const updates = await call("getUpdates", { offset, timeout: 30 });
    for (const update of updates) {
      offset = update.update_id + 1;
      if (update.message) await onMessage(update.message);
      if (update.callback_query) await onButton(update.callback_query);
    }
  } catch (error) {
    console.error(error.message);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
