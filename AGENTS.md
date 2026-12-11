# Qat'iy Qoida: O'zgarishlarni Avtomatik Deploy Qilish (CI/CD)

Har qanday mijoz (client) qismiga (`apps/wails-desktop` yoki `apps/wails-desktop/frontend`) biron-bir UI, dizayn, funksional yoki xatolik tuzatish kiritilganda, AI agenti qat'iy ravishda quyidagi qoidaga amal qilishi SHART:

## ASOSIY TALAB:
Foydalanuvchi "deploy qilma" deb alohida aytmagan bo'lsa, **vazifani faqat kodni tahrirlash bilan yakunlash QAT'IYAN TAQIQLANADI**.
Har bir o'zgarishdan so'ng, AI yangi versiyani chiqarishi va serverga deploy qilishi SHART.

## QADAM-BAQADAM DEPLOY JARAYONI:
Ildizdagi universal deploy skriptidan foydalaning:
```bash
.\deploy_all.cmd "<YANGI_VERSIYA>" "<O'zgarishlar tavsifi>"
```
Yoki agar avtomatik patch versiya oshirilishi kerak bo'lsa:
```bash
.\deploy_all.cmd
```

Ushbu skript avtomatik tarzda:
1. TypeScript tekshiruvini o'tkazadi (`tsc --noEmit`).
2. Versiya fayllarini yangilaydi (`update_version.js`).
3. Desktop (Wails) `ChatDesktop.exe` ni yig'adi.
4. Android `ChatMobile.apk` ni yig'adi.
5. `maxava` serveriga Desktop va Android fayllarini yuklaydi (`ChatDesktop.exe`, `ChatMobile.apk`, `chat-android.apk`, `version.json`).
6. Serverdagi `/update/check` va `/update/android/check` endpointlarini tekshiradi.

## HISOBOT TALABI:
Foydalanuvchiga beriladigan yakuniy javobda:
- Yangi chiqqan versiya raqami (masalan, `v2.3.32`);
- Serverga deploy qilingani va endpointlar tekshirilgani tasdig'i keltirilishi shart.
