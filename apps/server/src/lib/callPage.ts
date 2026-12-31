const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Iconsax "Call", linear
const CALL_ICON =
  '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-miterlimit="10" aria-hidden="true"><path d="M21.97 18.33c0 .36-.08.73-.25 1.09-.17.36-.39.7-.68 1.02-.49.54-1.03.93-1.64 1.18-.6.25-1.25.38-1.95.38-1.02 0-2.11-.24-3.26-.73s-2.3-1.15-3.44-1.98a28.75 28.75 0 0 1-3.28-2.8 28.414 28.414 0 0 1-2.79-3.27c-.82-1.14-1.48-2.28-1.96-3.41C2.24 8.67 2 7.58 2 6.54c0-.68.12-1.33.36-1.93.24-.61.62-1.17 1.15-1.67C4.15 2.31 4.85 2 5.59 2c.28 0 .56.06.81.18.26.12.49.3.67.56l2.32 3.27c.18.25.31.48.4.7.09.21.14.42.14.61 0 .24-.07.48-.21.71-.13.23-.32.47-.56.71l-.76.79c-.11.11-.16.24-.16.4 0 .08.01.15.03.23.03.08.06.14.08.2.18.33.49.76.93 1.28.45.52.93 1.05 1.45 1.58.54.53 1.06 1.02 1.59 1.47.52.44.95.74 1.29.92.05.02.11.05.18.08.08.03.16.04.25.04.17 0 .3-.06.41-.17l.76-.75c.25-.25.49-.44.72-.56.23-.14.46-.21.71-.21.19 0 .39.04.61.13.22.09.45.22.7.39l3.31 2.35c.26.18.44.39.55.64.1.25.16.5.16.78Z"/></svg>';

const WINDOWS = { name: "Windows", scheme: "chatdesktop", file: "/update/download" };
const ANDROID = { name: "Android", scheme: "chatmobile", file: "/update/android/download" };

/** The page behind a call link: opens the app, or offers it to those who don't have it. Works without scripts. */
export function callPage(call: { token: string; name: string } | null, userAgent: string): string {
  const device = /Android/i.test(userAgent) ? ANDROID : /Windows/i.test(userAgent) ? WINDOWS : null;
  const title = call ? `${call.name} sizni qo'ng'iroqqa chaqiryapti` : "Link ishlamaydi";
  const about = call ? "Chat ilovasida ovozli qo'ng'iroq" : "Uning muddati tugagan yoki manzil noto'g'ri. Yangi link so'rang.";

  const download = ({ name, file }: typeof WINDOWS) =>
    `<a class="button" href="${file}">${name} uchun yuklab olish</a>`;
  const steps = !call
    ? ""
    : device
      ? `<a class="button main" href="${device.scheme}://call/${call.token}">Ilovada ochish</a>
      <h2>Ilova yo'qmi?</h2>
      <ol><li>Ilovani yuklab, o'rnating va kiring.</li><li>Shu sahifaga qaytib, «Ilovada ochish»ni bosing.</li></ol>
      ${download(device)}`
      : `<p class="note">Ilova Windows va Android'da ishlaydi. Shu linkni o'sha qurilmada oching.</p>
      ${download(WINDOWS)}${download(ANDROID)}`;

  return `<!DOCTYPE html>
<html lang="uz">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(about)}" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 20px; background: #17212b; color: #f2f5f7; font: 16px/1.5 system-ui, "Segoe UI", Roboto, sans-serif; }
  main { width: 100%; max-width: 380px; padding: 28px 24px; border-radius: 18px; background: #1f2c38; text-align: center; }
  .icon { display: inline-grid; place-items: center; width: 68px; height: 68px; border-radius: 50%; background: #1b4a45; color: #6fd6bd; }
  h1 { margin: 16px 0 4px; font-size: 21px; line-height: 1.3; overflow-wrap: anywhere; text-wrap: balance; }
  p { margin: 0; color: #a9b7c3; }
  h2 { margin: 24px 0 6px; padding-top: 20px; border-top: 1px solid #31404e; font-size: 16px; }
  ol { margin: 0; padding-left: 20px; color: #a9b7c3; font-size: 15px; text-align: left; }
  .note { margin-top: 18px; }
  .button { display: block; margin-top: 14px; padding: 13px 16px; border-radius: 11px; background: #31404e; color: #f2f5f7; font-weight: 600; text-decoration: none; }
  .button.main { margin-top: 22px; background: #0e7c66; }
  .button:hover { filter: brightness(1.12); }
  .button:focus-visible { outline: 2px solid #6fd6bd; outline-offset: 2px; }
</style>
</head>
<body>
<main>
  <span class="icon">${CALL_ICON}</span>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(about)}</p>
  ${steps}
</main>
</body>
</html>`;
}
