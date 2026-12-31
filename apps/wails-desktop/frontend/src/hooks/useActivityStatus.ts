import { MutableRefObject, useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import { EventsOn, EventsOff } from "../platform/bridge";
import {
  DetectedActivity,
  PresenceStatus,
  presenceStatus,
  withoutAfk,
} from "../lib/presenceStatus";
import type { CallStatus, PublicUser } from "../types";

type ActivityStatusOptions = {
  isWails: boolean;
  token: string | null;
  socketRef: MutableRefObject<Socket | null>;
  callStatusRef: MutableRefObject<CallStatus>;
  currentUser: PublicUser | null;
};

/** Discord-style status: the running game or app, and how long the user has been away. */
export function useActivityStatus({
  isWails,
  token,
  socketRef,
  callStatusRef,
  currentUser,
}: ActivityStatusOptions) {
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  useEffect(() => {
    if (!isWails) return;

    let activity: DetectedActivity | null = null;
    let afkMinutes = 0;
    let shown: PresenceStatus = { statusText: null, statusEmoji: null };

    const send = () => {
      const socket = socketRef.current;
      if (!socket || localStorage.getItem("discord_rich_presence") === "false") return;
      // Once connected, only the latest status counts. Dropping it could leave "AFK" behind.
      socket.off("connect", send);
      if (socket.connected) socket.emit("status:update", presenceStatus(shown, activity, afkMinutes));
      else socket.once("connect", send);
    };

    const applyActivity = (act: DetectedActivity | null) => {
      activity = act?.text ? act : null;
      shown = {
        statusText: activity?.text ?? null,
        statusEmoji: activity ? activity.emoji || "🎮" : null,
      };
      send();
    };

    const applyAfk = (minutes: number) => {
      // Talking in a call needs no keyboard.
      const next = callStatusRef.current === "in-call" ? 0 : minutes;
      if (next === afkMinutes) return;
      const user = currentUserRef.current;
      const text = withoutAfk(user?.statusText);
      // Taken from the profile, as the user may have typed a status since.
      if (!afkMinutes && text) shown = { statusText: text, statusEmoji: user?.statusEmoji ?? null };
      afkMinutes = next;
      send();
    };

    EventsOn("discord:activity:changed", applyActivity);
    EventsOn("presence:afk", applyAfk);

    const win = window as any;
    if (typeof win.go?.main?.App?.GetDetectedActivity === "function") {
      win.go.main.App.GetDetectedActivity()
        .then((act: DetectedActivity | null) => {
          if (act || socketRef.current?.connected) applyActivity(act);
        })
        .catch(() => { });
    }

    return () => {
      EventsOff("discord:activity:changed");
      EventsOff("presence:afk");
      socketRef.current?.off("connect", send);
    };
  }, [isWails, token]);
}
