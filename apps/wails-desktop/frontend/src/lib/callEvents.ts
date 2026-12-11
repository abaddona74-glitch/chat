export type PresencePayload = {
  userId: string;
  isOnline: boolean;
  lastSeenAt?: string;
  clientType?: string;
  clientVersion?: string;
};

export type IncomingCallPayload = {
  fromUserId: string;
  sdp: RTCSessionDescriptionInit;
  isUpdateResume?: boolean;
};

export type DirectCallEndReason =
  | "ended"
  | "declined"
  | "busy"
  | "window-unload"
  | "peer-disconnected"
  | "unknown";

export type DirectCallEndPayload = {
  fromUserId?: string;
  reason?: DirectCallEndReason | string;
};

export function getCallEndToastText(reason?: string) {
  switch (reason) {
    case "declined":
      return "Call declined.";
    case "busy":
      return "User is busy in another call.";
    case "window-unload":
      return "Call ended (app closed).";
    case "peer-disconnected":
      return "Call ended (peer disconnected).";
    case "update_restart":
      return "Suhbatdosh ilovasini yangilamoqda. Qayta ulanadi...";
    default:
      return "Call ended.";
  }
}
