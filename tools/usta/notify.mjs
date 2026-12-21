import fs from "node:fs";
import { run } from "./run.mjs";

/** A quiet notification of Windows in the corner; no window opens. */
const SCRIPT = `
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$texts = $xml.GetElementsByTagName('text')
$texts.Item(0).AppendChild($xml.CreateTextNode($env:USTA_TITLE)) | Out-Null
$texts.Item(1).AppendChild($xml.CreateTextNode($env:USTA_TEXT)) | Out-Null
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))
`;

export function notify(title, text) {
  // Tests read the file instead of disturbing whoever sits at the computer.
  if (process.env.USTA_NOTIFY_FILE) return fs.appendFileSync(process.env.USTA_NOTIFY_FILE, `${title}: ${text}\n`);
  void run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", SCRIPT], { env: { USTA_TITLE: title, USTA_TEXT: text }, timeout: 30_000 });
}
