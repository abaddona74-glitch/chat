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
      return "Qo'ng'iroq rad etildi.";
    case "busy":
      return "Suhbatdosh boshqa qo'ng'iroqda band.";
    case "window-unload":
      return "Qo'ng'iroq tugadi: ilova yopildi.";
    case "peer-disconnected":
      return "Qo'ng'iroq tugadi: suhbatdosh uzildi.";
    case "update_restart":
      return "Suhbatdosh ilovasini yangilamoqda. Qayta ulanadi...";
    default:
      return "Qo'ng'iroq tugadi.";
  }
}
