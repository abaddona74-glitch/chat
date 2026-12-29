import { App as CapacitorApp } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { API_URL } from "../lib/api";
import type { RemoteInput } from "../lib/remoteControl";
import * as WailsApp from "../../wailsjs/go/main/App";
import * as WailsRuntime from "../../wailsjs/runtime/runtime";

type ProxyConfig = {
  enabled: boolean;
  type: string;
  host: string;
  port: string;
};

function hasWailsWindowRuntime() {
  if (typeof window === "undefined") return false;
  const win = window as typeof window & {
    go?: { main?: { App?: unknown } };
    runtime?: { BrowserOpenURL?: unknown };
  };
  return Boolean(win.go?.main?.App && win.runtime?.BrowserOpenURL);
}

export const isWailsRuntime = hasWailsWindowRuntime();
export const isNativeMobileRuntime = Capacitor.isNativePlatform();

const MOBILE_UPDATE_LAST_SEEN_KEY = "mobile_update_last_seen_version";

function setStorageValue(key: string, value: string) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage failures
  }
}

function removeStorageValue(key: string) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(key);
  } catch {
    // ignore storage failures
  }
}

function compareVersions(a: string, b: string) {
  const parsePart = (part: string) => {
    const matched = part.match(/\d+/);
    return matched ? Number.parseInt(matched[0], 10) || 0 : 0;
  };

  const aParts = a.split(".").map(parsePart);
  const bParts = b.split(".").map(parsePart);
  const maxLength = Math.max(aParts.length, bParts.length);

  for (let index = 0; index < maxLength; index += 1) {
    const left = aParts[index] ?? 0;
    const right = bParts[index] ?? 0;
    if (left > right) return 1;
    if (left < right) return -1;
  }

  return 0;
}

export function getClientType() {
  if (isWailsRuntime) return "desktop";
  if (isNativeMobileRuntime) return "mobile";
  return "web";
}

function browserOpenFallback(url: string) {
  if (typeof window === "undefined") return;
  window.open(url, "_blank", "noopener,noreferrer");
}

function browserDownload(url: string, fileName: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function GetStartupEnabled(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.GetStartupEnabled() : false;
}

export async function SetStartupEnabled(enabled: boolean, launchMinimized = false): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.SetStartupEnabled !== "function") return false;
  return dynamicApp.SetStartupEnabled(enabled, launchMinimized);
}

export async function SetStartupLaunchMinimized(enabled: boolean): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.SetStartupLaunchMinimized !== "function") return false;
  return dynamicApp.SetStartupLaunchMinimized(enabled);
}

export async function MinimizeToTray(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.MinimizeToTray() : false;
}

export async function ShowWindow(): Promise<void> {
  if (isWailsRuntime) {
    return WailsApp.ShowWindow();
  }
}

export async function SetCloseToTray(enabled: boolean): Promise<boolean> {
  return isWailsRuntime ? WailsApp.SetCloseToTray(enabled) : false;
}

export type InviteGame = { name: string; steamAppId: number; running: boolean };

/** Games of this computer, the running one first. Only the desktop app can see them. */
export async function GetInviteGames(): Promise<InviteGame[]> {
  if (!isWailsRuntime) return [];
  return WailsApp.GetInviteGames().catch(() => []);
}

/** Returns false when the game can't be started from here. */
export async function OpenSteamGame(steamAppId: number): Promise<boolean> {
  if (!isWailsRuntime) return false;
  return WailsApp.OpenSteamGame(steamAppId).catch(() => false);
}

export async function GetSystemIdleTimeMs(): Promise<number> {
  if (isWailsRuntime && typeof (WailsApp as any).GetSystemIdleTimeMs === "function") {
    try {
      const ms = await (WailsApp as any).GetSystemIdleTimeMs();
      return typeof ms === "number" ? ms : 0;
    } catch (e) {
      console.warn("GetSystemIdleTimeMs error:", e);
      return 0;
    }
  }
  return 0;
}

export async function SetWindowCaptionTheme(captionHex: string, textHex: string, useDarkMode: boolean): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.SetWindowCaptionTheme !== "function") return false;
  return dynamicApp.SetWindowCaptionTheme(captionHex, textHex, useDarkMode);
}

/** Only the desktop app can play another person's mouse and keyboard on this computer. */
export const canBeControlled = isWailsRuntime;

export async function StartRemoteControl(viewer: string, sourceId: string, width: number, height: number) {
  if (!isWailsRuntime) return { token: "", hotkey: "", error: "not-desktop" };
  return WailsApp.StartRemoteControl(viewer, sourceId, width, height);
}

/** False when control is over. */
export async function SendRemoteControlInput(token: string, events: RemoteInput[]): Promise<boolean> {
  return isWailsRuntime && WailsApp.SendRemoteControlInput(token, events as Parameters<typeof WailsApp.SendRemoteControlInput>[1]);
}

export async function StopRemoteControl(token: string): Promise<void> {
  if (isWailsRuntime) return WailsApp.StopRemoteControl(token);
}

export async function ShowCallNotif(name: string): Promise<boolean> {
  return isWailsRuntime ? WailsApp.ShowCallNotif(name) : false;
}

export async function HideCallNotif(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.HideCallNotif() : false;
}

export async function CallNotifRespond(action: string): Promise<boolean> {
  return isWailsRuntime ? WailsApp.CallNotifRespond(action) : false;
}

export async function ShowOSNotification(title: string, body: string): Promise<boolean> {
  if (isWailsRuntime) return WailsApp.ShowOSNotification(title, body);
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") {
    new Notification(title, { body });
    return true;
  }
  if (Notification.permission === "default") {
    const permission = await Notification.requestPermission().catch(() => "denied");
    if (permission === "granted") {
      new Notification(title, { body });
      return true;
    }
  }
  return false;
}

export async function ShowCustomToast(title: string, body: string, target?: Record<string, unknown>): Promise<boolean> {
  if (isWailsRuntime) {
    const dynamicApp = (window as any)?.go?.main?.App;
    if (target && typeof dynamicApp?.ShowCustomToastWithTarget === "function") {
      return dynamicApp.ShowCustomToastWithTarget(title, body, JSON.stringify(target));
    }
    return WailsApp.ShowCustomToast(title, body);
  }
  return ShowOSNotification(title, body);
}

export async function ConsumePendingNotificationTarget(): Promise<string> {
  if (!isWailsRuntime) return "";
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.ConsumePendingNotificationTarget !== "function") {
    return "";
  }
  const value = await dynamicApp.ConsumePendingNotificationTarget();
  return typeof value === "string" ? value : "";
}

export async function GetToastData(): Promise<Record<string, any>> {
  if (isWailsRuntime) return WailsApp.GetToastData();
  return { isToast: false, title: "", body: "" };
}

export async function GetToastPosition(): Promise<string> {
  if (isWailsRuntime) return WailsApp.GetToastPosition();
  return "bottom-right";
}

export async function SetToastPosition(position: string): Promise<boolean> {
  if (isWailsRuntime) return WailsApp.SetToastPosition(position);
  return false;
}

export async function PlayNotificationSound(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.PlayNotificationSound() : false;
}

export async function CheckForUpdate(): Promise<Record<string, any>> {
  if (isWailsRuntime) {
    return WailsApp.CheckForUpdate();
  }

  if (!isNativeMobileRuntime) {
    return { available: false };
  }

  try {
    const currentVersion = await GetAppVersionInfo();
    const timestamp = Date.now();
    const response = await fetch(`${API_URL}/update/android/check?cv=${encodeURIComponent(currentVersion)}&ts=${timestamp}`, {
      cache: "no-store",
    });
    const info = await response.json() as { update?: boolean; version?: string; notes?: string };

    if (!info.update || !info.version || compareVersions(info.version, currentVersion) <= 0) {
      removeStorageValue(MOBILE_UPDATE_LAST_SEEN_KEY);
      return { available: false, currentVersion };
    }

    setStorageValue(MOBILE_UPDATE_LAST_SEEN_KEY, info.version);

    return {
      available: true,
      currentVersion,
      newVersion: info.version,
      notes: info.notes || "",
    };
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : "Update check failed.",
    };
  }
}

export async function GetUpdateHistory(): Promise<Record<string, any>> {
  if (isWailsRuntime) {
    return WailsApp.GetUpdateHistory();
  }

  return { versions: [] };
}

export interface AppUpdaterPlugin {
  downloadAndInstall(options: { url: string }): Promise<{ success: boolean; needPermission?: boolean; installing?: boolean }>;
  installExistingApk(): Promise<{ success: boolean; needPermission?: boolean; installing?: boolean }>;
  addListener(
    eventName: "downloadProgress",
    listenerFunc: (info: { progress: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}

const AppUpdater = registerPlugin<AppUpdaterPlugin>("AppUpdater");

export async function DownloadAndUpdateSilent(
  version = "",
  allowSameVersion = false,
): Promise<{ success?: boolean; error?: string }> {
  if (isWailsRuntime) {
    if (typeof (WailsApp as any)?.DownloadAndUpdateSilent === "function") {
      return (WailsApp as any).DownloadAndUpdateSilent(version, allowSameVersion);
    }
    return WailsApp.DownloadAndUpdate(version, allowSameVersion);
  }
  return { success: false };
}

export async function DownloadAndUpdate(
  version = "",
  allowSameVersion = false,
  onProgress?: (progress: number) => void,
): Promise<{ success?: boolean; error?: string; external?: boolean; needPermission?: boolean }> {
  if (isWailsRuntime) {
    return WailsApp.DownloadAndUpdate(version, allowSameVersion);
  }

  if (isNativeMobileRuntime) {
    const downloadUrl = `${API_URL}/update/android/download?ts=${Date.now()}`;
    try {
      let progressListener: { remove: () => Promise<void> } | undefined;
      if (onProgress) {
        progressListener = await AppUpdater.addListener("downloadProgress", (info) => {
          onProgress(info.progress);
        });
      }

      const res = await AppUpdater.downloadAndInstall({ url: downloadUrl });
      if (progressListener) {
        void progressListener.remove();
      }
      return { success: res.success, needPermission: res.needPermission };
    } catch (err: any) {
      console.warn("Native AppUpdater error, fallback to browser:", err);
      browserOpenFallback(downloadUrl);
      return { success: true, external: true };
    }
  }

  return { success: false, error: "Unsupported on this platform." };
}

export async function InstallExistingApk(): Promise<{ success?: boolean; needPermission?: boolean }> {
  if (isNativeMobileRuntime) {
    try {
      const res = await AppUpdater.installExistingApk();
      return { success: res.success, needPermission: res.needPermission };
    } catch (e: any) {
      console.warn("installExistingApk error:", e);
    }
  }
  return { success: false };
}

export async function GetAppVersionInfo(): Promise<string> {
  if (isWailsRuntime) {
    return WailsApp.GetAppVersionInfo();
  }

  if (isNativeMobileRuntime) {
    try {
      const info = await CapacitorApp.getInfo();
      return info.version || "mobile";
    } catch {
      return "mobile";
    }
  }

  return "web";
}

export async function ShowInExplorer(path: string): Promise<boolean> {
  return isWailsRuntime ? WailsApp.ShowInExplorer(path) : false;
}

export async function SaveFileFromURL(url: string, fileName: string): Promise<string> {
  if (isWailsRuntime) return WailsApp.SaveFileFromURL(url, fileName);

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    browserDownload(blobUrl, fileName);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    return fileName;
  } catch {
    browserDownload(url, fileName);
    return fileName;
  }
}

/** Saves a YouTube video on this computer and returns its path. Desktop only. */
export async function DownloadYouTube(videoId: string): Promise<string> {
  return (window as any).go.main.App.DownloadYouTube(videoId);
}

/** Where a video plays from this computer's disk, or "" when it is only on the server. Desktop only. */
export async function LocalMediaURL(url: string, fileName: string): Promise<string> {
  return (window as any).go.main.App.LocalMediaURL(url, fileName);
}

let sentFiles = 0;

/** Remembers where a file that was just uploaded is on the disk, to play it from there. */
export async function RememberSentFile(url: string, file: File): Promise<void> {
  const webview = (window as any).chrome?.webview;
  if (!isWailsRuntime || !webview?.postMessageWithAdditionalObjects) return;
  const id = ++sentFiles;
  await (window as any).go.main.App.ExpectSentFile(id, url, file.size);
  // A page cannot read a file's path; this hands the file to Go, which can.
  webview.postMessageWithAdditionalObjects(`file:drop:${id}:0`, [file]);
}

export async function FileExistsInDownloads(fileName: string): Promise<boolean> {
  return isWailsRuntime ? WailsApp.FileExistsInDownloads(fileName) : false;
}

export async function GetDownloadPath(fileName: string): Promise<string> {
  return isWailsRuntime ? WailsApp.GetDownloadPath(fileName) : "";
}

export async function GetGeoLocation(): Promise<Record<string, any>> {
  if (isWailsRuntime) return WailsApp.GetGeoLocation();

  try {
    if (isNativeMobileRuntime) {
      const current = await Geolocation.checkPermissions();
      const status = current.location === "prompt"
        ? await Geolocation.requestPermissions()
        : current;

      if (status.location !== "granted") {
        return {
          error: "Location permission denied.",
        };
      }
    }
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 10000,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Location unavailable.",
    };
  }
}

export async function BringToFrontForCall(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.BringToFrontForCall() : false;
}

export async function RestoreNormalWindow(): Promise<boolean> {
  return isWailsRuntime ? WailsApp.RestoreNormalWindow() : false;
}

export async function OpenDevTools(): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.OpenDevTools !== "function") return false;
  return dynamicApp.OpenDevTools();
}

export async function GetProxyConfig(): Promise<ProxyConfig> {
  return isWailsRuntime
    ? WailsApp.GetProxyConfig()
    : { enabled: false, type: "socks5", host: "", port: "" };
}

export async function SaveProxyConfig(config: ProxyConfig): Promise<boolean> {
  return isWailsRuntime ? WailsApp.SaveProxyConfig(config) : false;
}

export async function RestartApp(): Promise<boolean> {
  if (isWailsRuntime) {
    return WailsApp.RestartApp();
  }
  return false;
}

export async function FetchPublicIp(): Promise<{ ip?: string; error?: string }> {
  return isWailsRuntime ? WailsApp.FetchPublicIp() : { error: "Unsupported on this platform." };
}

export async function GetZeroTierNetworks(): Promise<Array<{ id: string; name: string; ip: string; status?: string; type?: string; assignedAddresses?: string[] }>> {
  if (isWailsRuntime && typeof WailsApp.GetZeroTierNetworks === "function") {
    try {
      return await WailsApp.GetZeroTierNetworks();
    } catch {
      return [];
    }
  }
  return [];
}

export async function GetAppliedProxy(): Promise<string> {
  return isWailsRuntime ? WailsApp.GetAppliedProxy() : "";
}

export async function OpenInstagramWindow(): Promise<boolean> {
  if (isWailsRuntime && typeof (WailsApp as any).OpenInstagramWindow === "function") {
    try {
      await (WailsApp as any).OpenInstagramWindow();
      return true;
    } catch (e) {
      console.warn("Wails OpenInstagramWindow error, falling back:", e);
    }
  }
  if (typeof window !== "undefined") {
    const win = window.open(
      "https://www.instagram.com/",
      "InstagramMobile",
      "width=410,height=820,menubar=no,toolbar=no,location=no,status=no,resizable=yes"
    );
    if (win) {
      try {
        win.focus();
      } catch {}
    }
    return true;
  }
  return false;
}


export function EventsOn(eventName: string, callback: (...args: any[]) => void) {
  if (isWailsRuntime) {
    return WailsRuntime.EventsOn(eventName, callback);
  }
}

export function EventsOff(eventName: string) {
  if (isWailsRuntime) {
    return WailsRuntime.EventsOff(eventName);
  }
}

export function BrowserOpenURL(url: string): void {
  if (isWailsRuntime) {
    WailsRuntime.BrowserOpenURL(url);
    return;
  }

  if (isNativeMobileRuntime) {
    void Browser.open({ url }).catch(() => browserOpenFallback(url));
    return;
  }

  browserOpenFallback(url);
}

export function OpenMiniBrowser(url: string): void {
  const win = typeof window !== "undefined" ? (window as any) : null;
  if (isWailsRuntime && typeof win?.go?.main?.App?.OpenMiniBrowser === "function") {
    void win.go.main.App.OpenMiniBrowser(url);
    return;
  }

  if (isNativeMobileRuntime) {
    void Browser.open({ url }).catch(() => browserOpenFallback(url));
    return;
  }

  const w = window.open(
    url,
    "_blank",
    "width=1080,height=750,menubar=no,toolbar=no,location=yes,status=no,resizable=yes",
  );
  if (!w) {
    browserOpenFallback(url);
  }
}

export async function SelectFileForP2P(): Promise<{ filePath: string; fileName: string; fileSize: number } | null> {
  if (isWailsRuntime && typeof (WailsApp as any).SelectFileForP2P === "function") {
    try {
      return await (WailsApp as any).SelectFileForP2P();
    } catch (e) {
      console.warn("SelectFileForP2P error:", e);
    }
  }
  return null;
}

export async function SelectSaveFileForP2P(defaultName: string): Promise<string> {
  if (isWailsRuntime && typeof (WailsApp as any).SelectSaveFileForP2P === "function") {
    try {
      return await (WailsApp as any).SelectSaveFileForP2P(defaultName);
    } catch (e) {
      console.warn("SelectSaveFileForP2P error:", e);
    }
  }
  return "";
}

export async function StartP2PReceiver(transferId: string, savePath: string): Promise<{ port: number; secretToken: string } | null> {
  if (isWailsRuntime && typeof (WailsApp as any).StartP2PReceiver === "function") {
    try {
      return await (WailsApp as any).StartP2PReceiver(transferId, savePath);
    } catch (e) {
      console.warn("StartP2PReceiver error:", e);
    }
  }
  return null;
}

export async function StartP2PSender(transferId: string, filePath: string, targetIp: string, targetPort: number, secretToken: string): Promise<boolean> {
  if (isWailsRuntime && typeof (WailsApp as any).StartP2PSender === "function") {
    try {
      return await (WailsApp as any).StartP2PSender(transferId, filePath, targetIp, targetPort, secretToken);
    } catch (e) {
      console.warn("StartP2PSender error:", e);
    }
  }
  return false;
}

export async function CancelP2PTransfer(transferId: string): Promise<boolean> {
  if (isWailsRuntime && typeof (WailsApp as any).CancelP2PTransfer === "function") {
    try {
      return await (WailsApp as any).CancelP2PTransfer(transferId);
    } catch (e) {
      console.warn("CancelP2PTransfer error:", e);
    }
  }
  return false;
}

export async function OpenFolderAndSelect(filePath: string): Promise<void> {
  if (isWailsRuntime && typeof (WailsApp as any).OpenFolderAndSelect === "function") {
    try {
      await (WailsApp as any).OpenFolderAndSelect(filePath);
      return;
    } catch (e) {
      console.warn("OpenFolderAndSelect error:", e);
    }
  }
}

export type ActivityMonitorStatus = {
  installed: boolean;
  running: boolean;
  state: string;
  exePath: string;
  dataDir: string;
  hasAuth: boolean;
  queued: number;
  lastLog: string;
  error?: string;
};

function emptyMonitorStatus(): ActivityMonitorStatus {
  return {
    installed: false,
    running: false,
    state: "unsupported",
    exePath: "",
    dataDir: "",
    hasAuth: false,
    queued: 0,
    lastLog: "",
  };
}

export async function SaveMonitorAuth(token: string, serverUrl?: string): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.SaveMonitorAuth !== "function") return false;
  try {
    return Boolean(await dynamicApp.SaveMonitorAuth(token, serverUrl || API_URL));
  } catch (e) {
    console.warn("SaveMonitorAuth error:", e);
    return false;
  }
}

export async function ClearMonitorAuth(): Promise<boolean> {
  if (!isWailsRuntime) return false;
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.ClearMonitorAuth !== "function") return false;
  try {
    return Boolean(await dynamicApp.ClearMonitorAuth());
  } catch (e) {
    console.warn("ClearMonitorAuth error:", e);
    return false;
  }
}

export async function GetActivityMonitorStatus(): Promise<ActivityMonitorStatus> {
  if (!isWailsRuntime) return emptyMonitorStatus();
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.GetActivityMonitorStatus !== "function") return emptyMonitorStatus();
  try {
    const status = await dynamicApp.GetActivityMonitorStatus();
    return { ...emptyMonitorStatus(), ...(status || {}) };
  } catch (e) {
    console.warn("GetActivityMonitorStatus error:", e);
    return emptyMonitorStatus();
  }
}

export async function InstallActivityMonitor(): Promise<{ status: ActivityMonitorStatus; error?: string }> {
  if (!isWailsRuntime) return { status: emptyMonitorStatus(), error: "Faqat desktop versiyada mavjud" };
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.InstallActivityMonitor !== "function") {
    return { status: emptyMonitorStatus(), error: "Desktop yangilanishini talab qiladi" };
  }
  try {
    const status = await dynamicApp.InstallActivityMonitor();
    return { status: { ...emptyMonitorStatus(), ...(status || {}) } };
  } catch (e: any) {
    const status = await GetActivityMonitorStatus();
    return { status, error: String(e?.message || e || "O'rnatishda xato") };
  }
}

export async function UninstallActivityMonitor(): Promise<{ status: ActivityMonitorStatus; error?: string }> {
  if (!isWailsRuntime) return { status: emptyMonitorStatus(), error: "Faqat desktop versiyada mavjud" };
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.UninstallActivityMonitor !== "function") {
    return { status: emptyMonitorStatus(), error: "Desktop yangilanishini talab qiladi" };
  }
  try {
    const status = await dynamicApp.UninstallActivityMonitor();
    return { status: { ...emptyMonitorStatus(), ...(status || {}) } };
  } catch (e: any) {
    const status = await GetActivityMonitorStatus();
    return { status, error: String(e?.message || e || "O'chirishda xato") };
  }
}

export async function RestartActivityMonitor(): Promise<{ status: ActivityMonitorStatus; error?: string }> {
  if (!isWailsRuntime) return { status: emptyMonitorStatus(), error: "Faqat desktop versiyada mavjud" };
  const dynamicApp = (window as any)?.go?.main?.App;
  if (typeof dynamicApp?.RestartActivityMonitor !== "function") {
    return { status: emptyMonitorStatus(), error: "Desktop yangilanishini talab qiladi" };
  }
  try {
    const status = await dynamicApp.RestartActivityMonitor();
    return { status: { ...emptyMonitorStatus(), ...(status || {}) } };
  } catch (e: any) {
    const status = await GetActivityMonitorStatus();
    return { status, error: String(e?.message || e || "Qayta ishga tushirishda xato") };
  }
}

/**
 * Fullscreen for a page element. WebView2 only stretches an element to the
 * app window, so on desktop the window itself goes fullscreen.
 */
export function SetWindowFullscreen(on: boolean, element: HTMLElement | null): void {
  if (isWailsRuntime) {
    document.documentElement.classList.toggle("window-fullscreen", on);
    if (on) WailsRuntime.WindowFullscreen();
    else WailsRuntime.WindowUnfullscreen();
    return;
  }
  if (on) element?.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
