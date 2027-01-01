import { type MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { Socket } from "socket.io-client";
import type { NotificationTarget } from "../lib/notificationTarget";
import { answerReminderCall, finishReminder, loadReminderCall, loadReminderVoice, postponeReminder, type ReminderCall } from "../lib/reminders";
import { playSound, startLoop, startMusic, stopLoop } from "../lib/sounds";
import { HideCallNotif, ShowCallNotif, BringToFrontForCall, isNativeMobileRuntime } from "../platform/bridge";
import type { CallStatus } from "../types";

const TITLE = "Kiruvchi qo'ng'iroq";
/** Said twice: the first words are easily missed. */
const SAY_AGAIN_MS = 3000;
/** Nobody pressed anything: hang up. */
const MAX_TALK_MS = 90_000;
/** How long an answer given in the notification waits for the app to open. */
const NATIVE_ANSWER_MS = 60_000;

type ReminderCallOptions = {
  socketRef: MutableRefObject<Socket | null>;
  isSocketConnected: boolean;
  callStatus: CallStatus;
  callStatusRef: MutableRefObject<CallStatus>;
  /** From 0 to 1. */
  volume: number;
  notifyIncoming: (title: string, body: string, target?: NotificationTarget) => Promise<void>;
  showMobileIncomingCallNotification: (title: string, body: string, callerName: string) => Promise<void>;
  clearMobileCallNotification: () => Promise<void>;
  pendingCallNotificationRef: MutableRefObject<{ title: string; body: string; callerName: string } | null>;
  pendingNativeAnswerRef: MutableRefObject<{ callerId?: string; at: number } | null>;
};

type Current = { call: ReminderCall; stage: "ringing" | "talking" };

/** A call from the reminder bot. Nothing goes over WebRTC: the app rings and speaks by itself. */
export function useReminderCall(options: ReminderCallOptions) {
  const { socketRef, isSocketConnected, callStatus } = options;
  const latest = useRef(options);
  latest.current = options;

  const [current, setCurrent] = useState<Current | null>(null);
  const currentRef = useRef<Current | null>(null);
  const show = (next: Current | null) => {
    currentRef.current = next;
    setCurrent(next);
  };
  const voiceRef = useRef<Promise<Blob> | null>(null);
  const ringTimerRef = useRef<number>();
  /** Silences the voice and the music. */
  const hushRef = useRef<(() => void) | null>(null);

  const leaveRinging = () => {
    window.clearTimeout(ringTimerRef.current);
    // A real call may be ringing by now, with the same sound and notification.
    if (latest.current.callStatusRef.current !== "idle") return;
    stopLoop();
    latest.current.pendingCallNotificationRef.current = null;
    HideCallNotif().catch(() => undefined);
    void latest.current.clearMobileCallNotification();
  };

  const close = useCallback(() => {
    const was = currentRef.current;
    if (!was) return;
    if (was.stage === "ringing") leaveRinging();
    hushRef.current?.();
    hushRef.current = null;
    show(null);
  }, []);

  const speak = useCallback(() => {
    const volume = latest.current.volume;
    const music = startMusic(volume);
    const timers: number[] = [window.setTimeout(() => close(), MAX_TALK_MS)];
    let audio: HTMLAudioElement | null = null;
    let url = "";
    let hushed = false;
    hushRef.current = () => {
      hushed = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      audio?.pause();
      if (url) URL.revokeObjectURL(url);
      music.stop();
    };
    voiceRef.current
      ?.then((blob) => {
        if (hushed) return;
        url = URL.createObjectURL(blob);
        audio = new Audio(url);
        audio.volume = volume;
        let said = 0;
        const say = () => {
          music.setQuiet(true);
          audio?.play().catch(() => music.setQuiet(false));
        };
        audio.onended = () => {
          music.setQuiet(false);
          if (++said < 2) timers.push(window.setTimeout(say, SAY_AGAIN_MS));
        };
        say();
      })
      // The words are on the screen as well.
      .catch((error) => console.warn("[Reminder] voice failed:", error));
  }, []);

  const accept = useCallback(async () => {
    const now = currentRef.current;
    if (now?.stage !== "ringing") return;
    leaveRinging();
    show({ call: now.call, stage: "talking" });
    playSound("connect");
    speak();
    const ok = await answerReminderCall(now.call.callId, "accept").catch(() => null);
    // Answered on another device at the same moment.
    if (ok === false && currentRef.current?.call === now.call) close();
  }, []);

  const decline = useCallback(() => {
    const now = currentRef.current;
    if (now?.stage !== "ringing") return;
    close();
    answerReminderCall(now.call.callId, "decline").catch(() => undefined);
  }, []);

  /** Ends the talk, with what is to become of the reminder. */
  const finish = useCallback(async (then?: "done" | "later") => {
    const now = currentRef.current;
    if (now?.stage !== "talking") return;
    close();
    playSound("end");
    if (!then) return;
    try {
      await (then === "later" ? postponeReminder : finishReminder)(now.call.reminderId);
      if (then === "later") toast.success("10 daqiqadan keyin yana qo'ng'iroq qilaman");
    } catch {
      toast.error("Saqlanmadi. Internetni tekshiring.");
    }
  }, []);

  const start = useCallback((call: ReminderCall) => {
    if (currentRef.current?.call.callId === call.callId) return;
    const { callStatusRef, pendingNativeAnswerRef, notifyIncoming, showMobileIncomingCallNotification } = latest.current;
    if (currentRef.current || callStatusRef.current !== "idle") {
      answerReminderCall(call.callId, "busy").catch(() => undefined);
      return;
    }
    // Asked for while it rings, so that the bot speaks as soon as it is answered.
    voiceRef.current = loadReminderVoice(call.say);
    voiceRef.current.catch(() => undefined);
    show({ call, stage: "ringing" });

    const answered = pendingNativeAnswerRef.current;
    if (answered?.callerId === call.bot.id && Date.now() - answered.at < NATIVE_ANSWER_MS) {
      pendingNativeAnswerRef.current = null;
      void accept();
      return;
    }

    startLoop("incoming");
    ringTimerRef.current = window.setTimeout(close, call.ringMs);
    const body = `${call.bot.name} sizga qo'ng'iroq qilmoqda.`;
    void notifyIncoming(TITLE, body, { chatMode: "user", userId: call.bot.id, kind: "incoming-call" });
    ShowCallNotif(call.bot.name).catch(() => undefined);
    BringToFrontForCall().catch(() => undefined);
    if (isNativeMobileRuntime) void showMobileIncomingCallNotification(TITLE, body, call.bot.name);
  }, []);

  useEffect(() => {
    const socket = socketRef.current;
    if (!isSocketConnected || !socket) return;
    const onEnd = ({ callId }: { callId: string }) => {
      const now = currentRef.current;
      if (now?.stage === "ringing" && now.call.callId === callId) close();
    };
    socket.on("reminder:call", start);
    socket.on("reminder:call:end", onEnd);
    // It may have begun before the app was opened or while the connection was down.
    loadReminderCall()
      .then((call) => call && start(call))
      .catch(() => undefined);
    return () => {
      socket.off("reminder:call", start);
      socket.off("reminder:call:end", onEnd);
    };
  }, [isSocketConnected]);

  // A person calling, or being called, comes first.
  useEffect(() => {
    const now = currentRef.current;
    if (callStatus === "idle" || !now) return;
    close();
    if (now.stage === "ringing") answerReminderCall(now.call.callId, "busy").catch(() => undefined);
  }, [callStatus]);

  useEffect(() => close, []);

  return { reminderCall: current, acceptReminder: accept, declineReminder: decline, finishReminderCall: finish };
}
