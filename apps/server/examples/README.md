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
| `answerInlineQuery` | Inline so'rovga javob (pastga qarang) |
| `setMyCommands`, `getMyCommands`, `deleteMyCommands` | `/` yozilganda chiqadigan ro'yxat |
| `setWebhook`, `deleteWebhook`, `getWebhookInfo` | Yangiliklarni o'z manzilingizga olish |
| `getChat`, `getChatMember`, `getChatAdministrators`, `getChatMemberCount` | Guruh va uning a'zolari haqida |
| `banChatMember` | A'zoni guruhdan chiqaradi: `chat_id`, `user_id`. Bot admin bo'lishi kerak |
| `restrictChatMember` | A'zoning yozishini cheklaydi yoki yechadi: `chat_id`, `user_id`, `permissions`, `until_date` |
| `unbanChatMember` | Hech narsani o'zgartirmaydi, kutubxonalar uchun (pastga qarang) |
| `leaveChat` | Guruhdan chiqish |
| `getFile` | `file_path`; yuklab olish: `<server>/file/bot<token>/<file_path>` |

- Bot faqat uni boshlagan odamga yoza oladi. To'xtatgan odamga yozilsa `403` qaytadi.
- Cheklov: bitta chatga sekundiga 1 ta (qisqa muddatga 20 tagacha), jami sekundiga 30 ta. Oshsa `429` va `retry_after`.
- Olinmagan xabarlar 24 soat saqlanadi.
- Yangilik turlari: `message`, `edited_message`, `callback_query`, `my_chat_member`. Keraklisini `allowed_updates` bilan tanlang.
- Hozircha yo'q: URL orqali fayl yuborish, to'lovlar, mini ilovalar.

## Inline rejim

Kimdir istalgan chatda `@botingiz_bot so'z` deb yozsa, bot variantlar taklif qiladi. Tanlangani o'sha odam nomidan,
"@botingiz_bot orqali" belgisi bilan yuboriladi. Bot o'sha chatda bo'lishi yoki boshlangan bo'lishi shart emas.

1. Yoqing: Sozlamalar → Botlarim → bot → "Inline rejim".
2. Bot `inline_query` oladi: `{id, from, query, offset}`. Odam 10 soniya kutadi.
3. Javob: `answerInlineQuery` bilan `inline_query_id` va `results` (50 tagacha, har birining `id` si boshqacha).

| Variant (`type`) | Kerakli maydonlar |
|---|---|
| `article` | `title`, `input_message_content`: `{"message_text", "parse_mode"}` yoki `{"latitude", "longitude"}`; `description` |
| `photo`, `gif`, `document`, `video`, `audio`, `voice` | `photo_file_id`, `gif_file_id` va h.k.; `title`, `caption` |
| `location` | `latitude`, `longitude`, `title` |

- `cache_time` (standart 300 s, ko'pi 3600): shu vaqt ichida bir xil so'rov botga qayta kelmaydi. Javob har kimga har xil
  bo'lsa, `is_personal: true` bering.
- `next_offset`: ro'yxat oxiriga yetganda shu qiymat `offset` bo'lib qayta keladi.
- `reply_markup` da faqat `url` va `copy_text` tugmalari ishlaydi.
- Hozircha yo'q: fayllarni URL orqali berish, `thumbnail_url`, `chosen_inline_result`, yuborilgan xabarni o'zgartirish.

Namuna: `uslub-bot.mjs`.

## Tugmalar

`reply_markup` quyidagilardan biri (100 tagacha tugma):

- `{"inline_keyboard": [[{"text": "Ha", "callback_data": "ha"}]]}`: xabar ostida. Har tugmada bittasi:
  `callback_data` (64 baytgacha), `url` yoki `copy_text`.
- `{"keyboard": [["Ha", "Yo'q"]], "one_time_keyboard": true}`: yozish joyi ostida, bosilsa matni yuboriladi.
- `{"remove_keyboard": true}`: pastki klaviaturani olib tashlaydi.

Tugma bosilsa `callback_query` keladi. Har biriga `answerCallbackQuery` bilan javob bering: tugma
javobgacha (ko'pi bilan 15 s) kutib turadi.

## Guruhlar

Botni guruhga egasi yoki admini **A'zo qo'shish** orqali qo'shadi. Guruhning `chat_id` si manfiy son.

- Bot odatda faqat o'ziga tegishlisini oladi: buyruqlar (`/hisob` yoki `/hisob@menyu_bot`), `@username` bilan
  chaqirilgan xabarlar, o'z xabariga javoblar, kim qo'shilgani va chiqqani (`new_chat_members`, `left_chat_member`).
- Hammasini olishi uchun uni admin qiling yoki **Botlarim → Barcha xabarlarni o'qiydi** ni yoqing. Bu sozlama
  faqat undan keyin qo'shilgan guruhlarga ta'sir qiladi. Guruh a'zolari bot nimani o'qishini ro'yxatda ko'radi.
- Bot qo'shilsa, chiqarilsa yoki roli o'zgarsa, `my_chat_member` keladi. Guruhda bo'lmagan botga `403` qaytadi.
- Admin bot boshqalarning xabarini o'chira oladi va oddiy a'zoni chiqara oladi. Guruh egasini va adminlarni chiqara olmaydi.
- Chiqarilgan odam o'zi qaytolmaydi, uni faqat guruh admini qayta qo'shadi. Shuning uchun alohida bloklash ro'yxati yo'q:
  `until_date` ta'sir qilmaydi, eski xabarlar ham o'chmaydi (`revoke_messages`), ularni `deleteMessage` bilan o'chiring.
- Yozishni cheklash: `permissions: {"can_send_messages": false}`, yechish: `true`. `until_date` unix vaqti; berilmasa,
  30 soniyadan kam yoki 366 kundan ko'p qolgan bo'lsa, cheklov yechilguncha turadi. Faqat rasm yoki ovozni taqiqlab bo'lmaydi: `400`.
- Cheklangan a'zo o'qiydi va tugma bosadi, lekin yozmaydi va xabarini tahrirlamaydi. `getChatMember` da u `restricted`.
  Guruh adminlari cheklovni ilovada ham yecha oladi. Guruhdan chiqib, qayta qo'shilsa, cheklov o'chadi.
- Buyruq bilan cheklaydigan yoki chiqaradigan bot **kim buyurganini tekshirishi shart**: `getChatMember` da `creator` yoki `administrator`.
- Tugmani guruhdagi istalgan odam bosa oladi, kimligi `callback_query.from` da. Pastki klaviatura (`keyboard`) guruhda ishlamaydi.
- Botlar bir-birining xabarini ko'rmaydi.

## Webhook

`setWebhook` ga `url` bering, har yangilik shu manzilga `POST` qilinadi. Webhook yoqilganda `getUpdates` `409` qaytaradi.

- Faqat `https`, port 443, 80, 88 yoki 8443, ochiq internetdagi manzil va haqiqiy sertifikat.
- `secret_token` bersangiz, u `X-Telegram-Bot-Api-Secret-Token` sarlavhasida keladi. Uni tekshiring.
- 20 soniyada `2xx` qaytaring. Aks holda xabar qayta yuboriladi (2 s dan 5 daqiqagacha oraliq bilan, 24 soatgacha),
  navbatdagilar esa kutib turadi. Oxirgi xato `getWebhookInfo` da ko'rinadi.
- Javob tanasida metodni ham chaqirsa bo'ladi: `{"method": "sendMessage", "chat_id": 5, "text": "Salom"}`.

Namunalar: [echo-bot.mjs](echo-bot.mjs), [menu-bot.mjs](menu-bot.mjs) (tugmalar va buyruqlar),
[guard-bot.mjs](guard-bot.mjs) (guruh qorovuli: `/jim`, `/gapir`, `/chiqar`).
