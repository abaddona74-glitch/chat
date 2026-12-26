import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "react-hot-toast";
import { Call, CallSlash, CloseCircle, TickCircle, Warning2 } from "iconsax-react";
import App from "./App";
import "./styles.css";
import * as WailsApp from "../wailsjs/go/main/App";
import { Quit } from "../wailsjs/runtime/runtime";
import { ResizeEdges } from "./components/window/ResizeEdges";
import { TitleBar } from "./components/window/TitleBar";
import { watchWindowAway } from "./lib/windowAway";
import { isWailsRuntime } from "./platform/bridge";
import { reportCrash, watchCrashes } from "./lib/crashReport";
import { followServer } from "./lib/serverAddress";
import type { NotificationLook } from "./lib/notificationTarget";
import type { GameAnswer } from "./types";
import { getInitialLetter } from "./utils/formatters";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("React Error Boundary:", error, info);
    reportCrash(error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="crash-screen" role="alert">
          <Warning2 size={44} variant="Linear" color="currentColor" />
          <h1>Ilovada xatolik yuz berdi</h1>
          <p>Xabarlaringiz joyida. Ilovani qayta ochsangiz, davom etaverasiz.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Qayta ochish
          </button>
          <details>
            <summary>Texnik ma'lumot</summary>
            <pre>{this.state.error.stack ?? this.state.error.message}</pre>
          </details>
        </div>
      );
    }
    return this.props.children;
  }
}

type ToastBootstrapData = { isToast: boolean; title: string; body: string; target: string };

async function focusMainWindowFromToast() {
  try {
    const mainApp = (window as any)?.go?.main?.App;
    if (typeof mainApp?.FocusMainWindow === "function") {
      await mainApp.FocusMainWindow();
      return;
    }
    if (typeof mainApp?.ShowWindow === "function") {
      await mainApp.ShowWindow();
    }
  } catch {
    // Keep toast dismiss behavior even if focus fails.
  }
}

function ToastAvatar({ look }: { look: NotificationLook }) {
  const [broken, setBroken] = React.useState(false);
  return (
    <div className="desktop-toast-avatar" style={{ background: look.tint }}>
      {look.avatarUrl && !broken ? (
        <img src={look.avatarUrl} alt="" onError={() => setBroken(true)} />
      ) : (
        getInitialLetter(look.chatName)
      )}
    </div>
  );
}

function ToastWindow({ title, body, target }: { title: string; body: string; target: string }) {
  let parsedTarget: any = null;
  try {
    parsedTarget = target ? JSON.parse(target) : null;
  } catch {
    parsedTarget = null;
  }
  const isIncomingCall = parsedTarget?.kind === "incoming-call";
  const callUserId = typeof parsedTarget?.userId === "string" ? parsedTarget.userId : undefined;

  const inviteId = parsedTarget?.kind === "game-invite" ? String(parsedTarget.inviteId ?? "") : "";

  const look = parsedTarget?.look as NotificationLook | undefined;

  const openTargetAndQuit = () => {
    const mainApp = (window as any)?.go?.main?.App;
    if (target && typeof mainApp?.SetPendingNotificationTarget === "function") {
      void mainApp.SetPendingNotificationTarget(target);
    }
    void focusMainWindowFromToast();
    Quit();
  };

  const sendCallActionAndQuit = (action: "accept" | "decline") => {
    const mainApp = (window as any)?.go?.main?.App;
    if (typeof mainApp?.SetPendingNotificationTarget === "function") {
      const payload = JSON.stringify({ kind: "call-action", action, userId: callUserId });
      void mainApp.SetPendingNotificationTarget(payload);
    }
    void focusMainWindowFromToast();
    Quit();
  };

  /** The app answers without coming to the front: the person may be in a game. */
  const tellAndQuit = async (choice: { kind: "invite-answer"; answer: GameAnswer } | { kind: "invite-hide" }) => {
    const mainApp = (window as any)?.go?.main?.App;
    await mainApp?.SetPendingNotificationTarget?.(JSON.stringify({ ...choice, inviteId }));
    Quit();
  };
  const answerInviteAndQuit = (answer: GameAnswer) => void tellAndQuit({ kind: "invite-answer", answer });

  return (
    <div
      className={`desktop-toast-window${isIncomingCall ? " call" : ""}${inviteId ? " invite" : ""}`}
      role="button"
      tabIndex={0}
      title="Suhbatni ochish"
      onClick={openTargetAndQuit}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openTargetAndQuit();
        }
      }}
    >
      <button
        className="desktop-toast-close"
        type="button"
        title="Yashirish"
        aria-label="Bildirishnomani yashirish"
        onClick={(event) => {
          event.stopPropagation();
          // The app is still ringing for it.
          if (inviteId) void tellAndQuit({ kind: "invite-hide" });
          else Quit();
        }}
      >
        ×
      </button>
      {look && <ToastAvatar look={look} />}
      <div className="desktop-toast-text">
        <div className="desktop-toast-title">{title || "Yangi bildirishnoma"}</div>
        {look?.sender && <div className="desktop-toast-sender">{look.sender}</div>}
        <div className="desktop-toast-body">{body || "Sizga bildirishnoma keldi"}</div>
      </div>
      {inviteId && (
        <div
          className="desktop-toast-answers"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <button type="button" className="desktop-toast-later" onClick={() => answerInviteAndQuit("SOON")}>
            Keyinroq
          </button>
          <button
            className="desktop-toast-action accept"
            type="button"
            title="Qabul qilish"
            aria-label="Qabul qilish"
            onClick={() => answerInviteAndQuit("YES")}
          >
            <TickCircle size={26} variant="Linear" color="currentColor" />
          </button>
          <button
            className="desktop-toast-action decline"
            type="button"
            title="Rad etish"
            aria-label="Rad etish"
            onClick={() => answerInviteAndQuit("NO")}
          >
            <CloseCircle size={26} variant="Linear" color="currentColor" />
          </button>
        </div>
      )}
      {isIncomingCall && (
        <div className="desktop-toast-actions" onClick={(event) => event.stopPropagation()}>
          <button
            className="desktop-toast-action accept"
            type="button"
            title="Javob berish"
            aria-label="Javob berish"
            onClick={() => sendCallActionAndQuit("accept")}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <Call size={22} variant="Bold" color="currentColor" />
          </button>
          <button
            className="desktop-toast-action decline"
            type="button"
            title="Rad etish"
            aria-label="Rad etish"
            onClick={() => sendCallActionAndQuit("decline")}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <CallSlash size={22} variant="Bold" color="currentColor" />
          </button>
        </div>
      )}
    </div>
  );
}

async function resolveToastMode(): Promise<ToastBootstrapData> {
  try {
    if (typeof window === "undefined") {
      return { isToast: false, title: "", body: "", target: "" };
    }
    const hasWails = Boolean((window as any).go?.main?.App);
    if (!hasWails) {
      return { isToast: false, title: "", body: "", target: "" };
    }
    const data = await WailsApp.GetToastData();
    return {
      isToast: Boolean(data?.isToast),
      title: String(data?.title ?? ""),
      body: String(data?.body ?? ""),
      target: String(data?.target ?? ""),
    };
  } catch {
    return { isToast: false, title: "", body: "", target: "" };
  }
}

async function bootstrap() {
  const root = ReactDOM.createRoot(document.getElementById("root")!);
  const toast = await resolveToastMode();
  if (toast.isToast) {
    document.body.classList.add("toast-mode");
    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <ToastWindow title={toast.title} body={toast.body} target={toast.target} />
        </ErrorBoundary>
      </React.StrictMode>
    );
    return;
  }

  void followServer();
  if (isWailsRuntime) document.documentElement.classList.add("has-titlebar");
  watchWindowAway();
  root.render(
    <React.StrictMode>
      {isWailsRuntime && <TitleBar />}
      {isWailsRuntime && <ResizeEdges />}
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
      <Toaster position="top-center" containerStyle={{ top: "calc(16px + var(--titlebar-h))" }} toastOptions={{ duration: 3500, style: { background: "#1e293b", color: "#f8fafc", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.1)", boxShadow: "0 10px 25px rgba(0,0,0,0.5)" } }} />
    </React.StrictMode>
  );
}

watchCrashes();
void bootstrap();
