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
| `getFile` | `file_path`; yuklab olish: `<server>/file/bot<token>/<file_path>` |

- Bot faqat uni boshlagan odamga yoza oladi. To'xtatgan odamga yozilsa `403` qaytadi.
- Cheklov: bir odamga sekundiga 1 ta (qisqa muddatga 20 tagacha), jami sekundiga 30 ta. Oshsa `429` va `retry_after`.
- Olinmagan xabarlar 24 soat saqlanadi.
- Hozircha yo'q: tugmalar (`reply_markup`), webhook, xabarni tahrirlash, guruhlar, URL orqali fayl yuborish.

Namuna: [echo-bot.mjs](echo-bot.mjs).
