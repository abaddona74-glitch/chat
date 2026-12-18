import { MutableRefObject, useRef, useEffect } from "react";
import { EventsOn, EventsOff } from "../platform/bridge";

type WailsCallNotificationsOptions = {
  acceptCallRef: MutableRefObject<(directCallPayload?: any) => Promise<void>>;
  declineCallRef: MutableRefObject<() => void>;
};

/** Answer buttons of desktop call notifications. */
export function useWailsCallNotifications({
  acceptCallRef,
  declineCallRef,
}: WailsCallNotificationsOptions) {
  const pendingCallActionHandlerRef = useRef<
    (action: "accept" | "decline", userId?: string) => void
  >(() => { });
  useEffect(() => {
    EventsOn("call-notif:action", (action: string) => {
      if (action === "accept") {
        acceptCallRef.current();
      } else {
        declineCallRef.current();
      }
    });
    return () => {
      EventsOff("call-notif:action");
    };
  }, []);

  return {
    pendingCallActionHandlerRef,
  };
}
