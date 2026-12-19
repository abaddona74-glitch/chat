# Bot API

Botni ilovada yarating: **Sozlamalar → Botlarim → Yangi bot**. Token bir marta ko'rsatiladi.

So'rov manzili Telegramnikidek: `<server>/bot<token>/<method>`. Parametrlar JSON, forma, `multipart`
yoki so'rov satrida yuboriladi. Javob: `{ok, result}` yoki `{ok: false, error_code, description}`.

| Metod | Vazifasi |
|---|---|
| `getMe` | Bot haqida |
| `getUpdates` | Yangi xabarlar; `offset`, `limit`, `timeout` (ko'pi bilan 50 s kutadi) |
| `sendMessage` | Matn; `parse_mode`: `HTML`, `Markdown`, `MarkdownV2`; `reply_to_message_id` |
| `sendPhoto`, `sendDocument`, `sendVideo`, `sendAudio`, `sendVoice` | Fayl (`multipart`, 50 MB gacha) yoki avvalgi `file_id`; `caption` |
| `sendLocation`, `sendChatAction` | Joylashuv, "yozmoqda" |
| `editMessageText`, `editMessageCaption`, `editMessageReplyMarkup` | Bot o'z xabarini o'zgartiradi |
| `deleteMessage`, `deleteMessages` | Bot o'z xabarini o'chiradi |
| `answerCallbackQuery` | Tugma bosilganiga javob: `text`, `show_alert` |
| `setMyCommands`, `getMyCommands`, `deleteMyCommands` | `/` yozilganda chiqadigan ro'yxat |
| `setWebhook`, `deleteWebhook`, `getWebhookInfo` | Yangiliklarni o'z manzilingizga olish |
| `getFile` | `file_path`; yuklab olish: `<server>/file/bot<token>/<file_path>` |

- Bot faqat uni boshlagan odamga yoza oladi. To'xtatgan odamga yozilsa `403` qaytadi.
- Cheklov: bir odamga sekundiga 1 ta (qisqa muddatga 20 tagacha), jami sekundiga 30 ta. Oshsa `429` va `retry_after`.
- Olinmagan xabarlar 24 soat saqlanadi.
- Yangilik turlari: `message`, `edited_message`, `callback_query`. Keraklisini `allowed_updates` bilan tanlang.
- Hozircha yo'q: guruhlar, URL orqali fayl yuborish, to'lovlar, mini ilovalar, inline rejim.

## Tugmalar

`reply_markup` quyidagilardan biri (100 tagacha tugma):

- `{"inline_keyboard": [[{"text": "Ha", "callback_data": "ha"}]]}`: xabar ostida. Har tugmada bittasi:
  `callback_data` (64 baytgacha), `url` yoki `copy_text`.
- `{"keyboard": [["Ha", "Yo'q"]], "one_time_keyboard": true}`: yozish joyi ostida, bosilsa matni yuboriladi.
- `{"remove_keyboard": true}`: pastki klaviaturani olib tashlaydi.

Tugma bosilsa `callback_query` keladi. Har biriga `answerCallbackQuery` bilan javob bering: tugma
javobgacha (ko'pi bilan 15 s) kutib turadi.

## Webhook

`setWebhook` ga `url` bering, har yangilik shu manzilga `POST` qilinadi. Webhook yoqilganda `getUpdates` `409` qaytaradi.

- Faqat `https`, port 443, 80, 88 yoki 8443, ochiq internetdagi manzil va haqiqiy sertifikat.
- `secret_token` bersangiz, u `X-Telegram-Bot-Api-Secret-Token` sarlavhasida keladi. Uni tekshiring.
- 20 soniyada `2xx` qaytaring. Aks holda xabar qayta yuboriladi (2 s dan 5 daqiqagacha oraliq bilan, 24 soatgacha),
  navbatdagilar esa kutib turadi. Oxirgi xato `getWebhookInfo` da ko'rinadi.
- Javob tanasida metodni ham chaqirsa bo'ladi: `{"method": "sendMessage", "chat_id": 5, "text": "Salom"}`.

Namunalar: [echo-bot.mjs](echo-bot.mjs), [menu-bot.mjs](menu-bot.mjs) (tugmalar va buyruqlar).
