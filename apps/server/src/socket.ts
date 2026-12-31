import { MessageType } from "@prisma/client";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import { addUserSocket, isUserOnline, removeUserSocket } from "./lib/presence.js";
import { pushEventWithNames, trackOnlineUser, untrackOnlineUser } from "./lib/monitor.js";
import { buildPushPreview, sendDataPushToUser, sendPushToUser } from "./lib/push.js";
import { prisma } from "./lib/prisma.js";
import { SignedIn, describeSession, readSession, roomOfDevice } from "./lib/sessions.js";
import { areBlocked, emitPresence } from "./lib/blocks.js";
import { canMessageUser, whyCannotMessage } from "./routes/friends.js";
import { isTelegramPerson, NOT_IN_TELEGRAM, readInTelegram, sendDirect } from "./lib/telegram/bridge.js";
import { whyCannotWrite } from "./lib/groups.js";
import { pickInlineResult } from "./lib/botInline.js";
import { notifyBot, notifyGroupBots } from "./lib/bots.js";
import { answerGameInvite, sendGameInvite } from "./lib/gameInvites.js";
import { isReactionEmoji, toggleReaction } from "./lib/reactions.js";

const sendMessageSchema = z
  .object({
    recipientId: z.string().min(1),
    type: z.nativeEnum(MessageType).default(MessageType.TEXT),
    text: z.string().trim().min(1).max(4000).optional(),
    fileUrl: z.string().min(1).optional(),
    thumbUrl: z.string().optional(),
    replyToId: z.string().optional(),
    fileName: z.string().max(255).optional(),
    fileMime: z.string().max(120).optional(),
    fileSize: z.number().int().positive().max(200 * 1024 * 1024).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    durationSec: z.number().int().positive().max(36000).optional()
  })
  .superRefine((value, ctx) => {
    if (value.type === MessageType.TEXT && !value.text) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "TEXT uchun text kerak." });
    }
    if (value.type === MessageType.FILE && !value.fileUrl) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "FILE uchun fileUrl kerak." });
    }
    if (value.type === MessageType.VOICE && !value.fileUrl) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "VOICE uchun fileUrl kerak." });
    }
    if (
      value.type === MessageType.LOCATION &&
      (typeof value.latitude !== "number" || typeof value.longitude !== "number")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "LOCATION uchun latitude va longitude kerak."
      });
    }
  });

const groupMessageSchema = z
  .object({
    groupId: z.string().min(1),
    type: z.nativeEnum(MessageType).default(MessageType.TEXT),
    text: z.string().trim().min(1).max(4000).optional(),
    fileUrl: z.string().min(1).optional(),
    thumbUrl: z.string().optional(),
    replyToId: z.string().optional(),
    fileName: z.string().max(255).optional(),
    fileMime: z.string().max(120).optional(),
    fileSize: z.number().int().positive().max(200 * 1024 * 1024).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    durationSec: z.number().int().positive().max(36000).optional()
  })
  .superRefine((value, ctx) => {
    if (value.type === MessageType.TEXT && !value.text) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "TEXT uchun text kerak." });
    }
    if (value.type === MessageType.FILE && !value.fileUrl) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "FILE uchun fileUrl kerak." });
    }
    if (value.type === MessageType.VOICE && !value.fileUrl) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "VOICE uchun fileUrl kerak." });
    }
    if (
      value.type === MessageType.LOCATION &&
      (typeof value.latitude !== "number" || typeof value.longitude !== "number")
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "LOCATION uchun latitude va longitude kerak."
      });
    }
  });

const recipientSchema = z.object({
  recipientId: z.string().min(1)
});

const scheduleMessageSchema = z
  .object({
    chatMode: z.enum(["user", "group"]).default("user"),
    recipientId: z.string().optional(),
    groupId: z.string().optional(),
    type: z.nativeEnum(MessageType).default(MessageType.TEXT),
    text: z.string().trim().min(1).max(4000).optional(),
    fileUrl: z.string().min(1).optional(),
    thumbUrl: z.string().optional(),
    replyToId: z.string().optional(),
    fileName: z.string().max(255).optional(),
    fileMime: z.string().max(120).optional(),
    fileSize: z.number().int().positive().max(200 * 1024 * 1024).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    durationSec: z.number().int().positive().max(36000).optional(),
    silent: z.boolean().optional(),
    delaySeconds: z.number().int().min(1).max(365 * 86400).optional(),
    sendAt: z.string().optional()
  })
  .superRefine((value, ctx) => {
    if (value.chatMode === "group" && !value.groupId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Guruh xabari uchun groupId kerak." });
    }
    if (value.chatMode === "user" && !value.recipientId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Foydalanuvchi xabari uchun recipientId kerak." });
    }
    if (value.type === MessageType.TEXT && !value.text) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "TEXT uchun text kerak." });
    }
  });

const groupMessageSeenSchema = z.object({
  groupId: z.string().min(1),
  messageIds: z.array(z.string().min(1)).max(200).optional()
});

type AckFn = (payload: { ok: boolean; message?: unknown; error?: string; code?: string }) => void;
type CallSDP = Record<string, unknown>;
type CallCandidate = Record<string, unknown>;
type DirectCallEndReason =
  | "ended"
  | "declined"
  | "busy"
  | "window-unload"
  | "peer-disconnected"
  | "unknown";

type DirectCallSession = {
  callerId: string;
  calleeId: string;
  callerSocketId: string;
  calleeSocketId?: string;
  /** clientType (desktop/mobile/web) of the device bound to the call on each side. */
  callerClientType?: string;
  calleeClientType?: string;
  startedAt: number;
  answeredAt?: number;
  reconnectTimeout?: NodeJS.Timeout;
  disconnectedUserId?: string;
  /** Caller's offer, re-sent to a callee device that connects while it is still ringing (app was closed). */
  offerSdp?: CallSDP;
  isUpdateResume?: boolean;
  /** An incoming-call push was sent; a matching cancel push must follow when ringing stops. */
  callPushSent?: boolean;
  /** Server-side no-answer timer: ends a call nobody picked up (older callers never send call:end on timeout). */
  ringTimeout?: NodeJS.Timeout;
  /** Caller ICE candidates sent while the callee had no device in the call (app closed, woken by push). */
  pendingCallerCandidates?: CallCandidate[];
};

/** A ringing call nobody answers is ended by the server after this long. */
const RING_TIMEOUT_MS = 40_000;
const MAX_PENDING_CANDIDATES = 60;

function clearRingTimeout(session: DirectCallSession) {
  if (session.ringTimeout) {
    clearTimeout(session.ringTimeout);
    session.ringTimeout = undefined;
  }
}

/** How long a just-connected callee device may still pick up a ringing call. */
const RINGING_RESEND_WINDOW_MS = 45_000;

/** Remove the incoming-call notification on the callee's phones (app may be closed). */
function sendCallCancelPush(session: DirectCallSession, reason: string) {
  if (!session.callPushSent) return;
  session.callPushSent = false;
  void sendDataPushToUser(session.calleeId, {
    kind: "call-cancel",
    callerId: session.callerId,
    callId: String(session.startedAt),
    reason,
  });
}

type CallSocket = { id: string; data: { clientType?: unknown } };

const directCallSessions = new Map<string, DirectCallSession>();
const groupCallMembershipBySocket = new Map<string, Set<string>>();
const groupCallMemberSocketCounts = new Map<string, number>();
const groupCallUsersByGroup = new Map<string, Set<string>>();

function getGroupCallMemberKey(groupId: string, userId: string) {
  return `${groupId}:${userId}`;
}

function addGroupCallMember(groupId: string, userId: string) {
  const key = getGroupCallMemberKey(groupId, userId);
  const nextCount = (groupCallMemberSocketCounts.get(key) ?? 0) + 1;
  groupCallMemberSocketCounts.set(key, nextCount);

  const users = groupCallUsersByGroup.get(groupId) ?? new Set<string>();
  const wasPresent = users.has(userId);
  users.add(userId);
  groupCallUsersByGroup.set(groupId, users);

  return !wasPresent;
}

function removeGroupCallMember(groupId: string, userId: string) {
  const key = getGroupCallMemberKey(groupId, userId);
  const currentCount = groupCallMemberSocketCounts.get(key) ?? 0;
  const nextCount = currentCount - 1;

  if (nextCount > 0) {
    groupCallMemberSocketCounts.set(key, nextCount);
    return false;
  }

  groupCallMemberSocketCounts.delete(key);
  const users = groupCallUsersByGroup.get(groupId);
  if (users) {
    users.delete(userId);
    if (users.size === 0) {
      groupCallUsersByGroup.delete(groupId);
    } else {
      groupCallUsersByGroup.set(groupId, users);
    }
  }

  return true;
}

function clearGroupCall(groupId: string) {
  groupCallUsersByGroup.delete(groupId);
  for (const key of [...groupCallMemberSocketCounts.keys()]) {
    if (key.startsWith(`${groupId}:`)) {
      groupCallMemberSocketCounts.delete(key);
    }
  }
  for (const [socketId, joined] of groupCallMembershipBySocket.entries()) {
    if (!joined.has(groupId)) continue;
    joined.delete(groupId);
    if (joined.size === 0) {
      groupCallMembershipBySocket.delete(socketId);
    } else {
      groupCallMembershipBySocket.set(socketId, joined);
    }
  }
}

function getDirectCallSessionKey(callerId: string, calleeId: string) {
  return `${callerId}:${calleeId}`;
}

function findDirectCallSessionsByUser(userId: string) {
  const sessions: DirectCallSession[] = [];
  for (const session of directCallSessions.values()) {
    if (session.callerId === userId || session.calleeId === userId) {
      sessions.push(session);
    }
  }
  return sessions;
}

function findDirectCallSessionsBySocket(socketId: string) {
  const sessions: DirectCallSession[] = [];
  for (const session of directCallSessions.values()) {
    if (session.callerSocketId === socketId || session.calleeSocketId === socketId) {
      sessions.push(session);
    }
  }
  return sessions;
}

// ── Direct call: per-device routing ──
// A user may be logged in on several devices (desktop + phone + web), all joined to `user:<id>`.
// Once a device is bound to a call, signaling must go ONLY to that device. Otherwise an idle device
// receives e.g. an ICE-restart `call:renegotiate`, has no peer connection, replies with `call:end`,
// and kills the live call (exactly what happens on every network-drop reconnect).
function findDirectCallSession(userA: string, userB: string) {
  return (
    directCallSessions.get(getDirectCallSessionKey(userA, userB)) ??
    directCallSessions.get(getDirectCallSessionKey(userB, userA))
  );
}

function getBoundSocketId(session: DirectCallSession, userId: string) {
  if (session.callerId === userId) return session.callerSocketId;
  if (session.calleeId === userId) return session.calleeSocketId;
  return undefined;
}

function bindDirectCallSocket(session: DirectCallSession, userId: string, socket: CallSocket) {
  const clientType = String(socket.data?.clientType || "web");
  if (session.callerId === userId) {
    session.callerSocketId = socket.id;
    session.callerClientType = clientType;
  } else if (session.calleeId === userId) {
    session.calleeSocketId = socket.id;
    session.calleeClientType = clientType;
  }
}

/** Sends a still-ringing call to one callee device, with the caller's candidates it may have missed. */
function resendRingingOffer(socket: Pick<Socket, "emit">, session: DirectCallSession) {
  socket.emit("call:offer", {
    fromUserId: session.callerId,
    sdp: session.offerSdp,
    isUpdateResume: false
  });
  for (const candidate of session.pendingCallerCandidates ?? []) {
    socket.emit("call:ice-candidate", { fromUserId: session.callerId, candidate });
  }
}

function isSocketConnected(io: Server, socketId: string | undefined) {
  return Boolean(socketId && io.sockets.sockets.get(socketId)?.connected);
}

/** Room/socket to deliver a call event addressed to `targetUserId`. */
function directCallTarget(io: Server, session: DirectCallSession | undefined, targetUserId: string) {
  const bound = session ? getBoundSocketId(session, targetUserId) : undefined;
  if (bound && isSocketConnected(io, bound)) {
    return bound;
  }
  // Not bound yet (still ringing on every device) or bound device is gone: fall back to all devices.
  return `user:${targetUserId}`;
}

/**
 * The device in the call keeps signaling (ICE / renegotiate). After a network drop it comes back with a
 * NEW socket id, often before the server has noticed the old socket died (pingInterval+pingTimeout ≈ 85s).
 * Follow it, and cancel a pending grace timer that was started for this user.
 */
function rebindOnSignal(session: DirectCallSession, userId: string, socket: CallSocket) {
  if (getBoundSocketId(session, userId) !== socket.id) {
    console.info("[Call] rebinding call to new socket", { userId, socketId: socket.id });
    bindDirectCallSocket(session, userId, socket);
  }
  if (session.reconnectTimeout && session.disconnectedUserId === userId) {
    clearTimeout(session.reconnectTimeout);
    session.reconnectTimeout = undefined;
    session.disconnectedUserId = undefined;
    console.info("[Call] grace timer cancelled — user is signaling again", { userId });
  }
}

/** Remove a session and cancel its grace timer, so a stale timer can never close a newer call. */
function clearDirectCallSession(key: string) {
  const session = directCallSessions.get(key);
  if (!session) return;
  clearRingTimeout(session);
  if (session.reconnectTimeout) {
    clearTimeout(session.reconnectTimeout);
    session.reconnectTimeout = undefined;
  }
  if (!session.answeredAt) {
    sendCallCancelPush(session, "replaced");
  }
  directCallSessions.delete(key);
}

function formatDuration(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const hh = Math.floor(safe / 3600);
  const mm = Math.floor((safe % 3600) / 60);
  const ss = safe % 60;

  if (hh > 0) {
    return `${hh}h ${mm}m`;
  }
  if (mm > 0) {
    return `${mm}m ${ss}s`;
  }
  return `${ss}s`;
}

async function createCallLogMessage(io: Server, callerId: string, calleeId: string, text: string) {
  const message = await prisma.message.create({
    data: {
      senderId: callerId,
      recipientId: calleeId,
      type: MessageType.TEXT,
      text,
    },
  });

  io.to(`user:${callerId}`).emit("message:new", message);
  io.to(`user:${calleeId}`).emit("message:new", message);
}

async function closeDirectCallSession(
  io: Server,
  session: DirectCallSession,
  endedByUserId: string,
  reason: DirectCallEndReason = "ended"
) {
  clearRingTimeout(session);
  if (session.reconnectTimeout) {
    clearTimeout(session.reconnectTimeout);
    session.reconnectTimeout = undefined;
  }
  session.disconnectedUserId = undefined;

  const isAnswered = Boolean(session.answeredAt);
  if (isAnswered) {
    const durationSec = Math.round((Date.now() - (session.answeredAt ?? session.startedAt)) / 1000);
    const summary = `Call ended • ${formatDuration(durationSec)}`;
    await createCallLogMessage(io, session.callerId, session.calleeId, summary).catch(() => undefined);
  } else {
    sendCallCancelPush(session, reason);
    await createCallLogMessage(io, session.callerId, session.calleeId, "Missed call").catch(() => undefined);
  }

  const peerId = session.callerId === endedByUserId ? session.calleeId : session.callerId;
  io.to(`user:${peerId}`).emit("call:end", {
    fromUserId: endedByUserId,
    reason
  });

  directCallSessions.delete(getDirectCallSessionKey(session.callerId, session.calleeId));
}

export function registerSocketHandlers(io: Server) {
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== "string") {
      return next(new Error("Auth token berilmagan"));
    }

    let session: SignedIn | null;
    try {
      session = await readSession(token);
    } catch {
      return next(new Error("Server xatosi"));
    }
    if (!session) return next(new Error("Auth token noto'g'ri"));

    socket.data.session = session;
    socket.data.userId = session.userId;
    socket.data.email = session.email;
    socket.data.clientType = socket.handshake.auth?.clientType || "web";
    socket.data.clientVersion = socket.handshake.auth?.clientVersion || null;
    next();
  });

  io.on("connection", (socket) => {
    const userId = String(socket.data.userId);
    const clientType = String(socket.data.clientType || "web");
    const clientVersion = socket.data.clientVersion ? String(socket.data.clientVersion) : null;
    console.info("[Socket] connect", { userId, socketId: socket.id, clientType });
    addUserSocket(userId, socket.id);
    socket.join(`user:${userId}`);
    const session = socket.data.session as SignedIn;
    socket.join(roomOfDevice(session));
    if (session.sessionId) {
      // Nginx or Caddy stands in front: the last address in the header is the one it saw.
      const forwarded = String(socket.handshake.headers["x-forwarded-for"] ?? "").split(",").pop()?.trim();
      void describeSession(session.sessionId, {
        userAgent: socket.handshake.headers["user-agent"],
        ip: forwarded || socket.handshake.address,
        clientType: clientType.slice(0, 20),
        clientVersion: clientVersion?.slice(0, 40) ?? null
      }).catch(() => undefined);
    }
    trackOnlineUser({ userId, socketId: socket.id, clientType, clientVersion, connectedAt: Date.now() });
    void pushEventWithNames("connect", { userId, clientType, clientVersion });

    // Not awaited: the handlers below must be there before the first event, which comes at once
    // when a client reconnects with unsent messages.
    void prisma.user
      .update({
        where: { id: userId },
        data: { lastSeenAt: new Date() }
      })
      .catch(() => undefined);

    void emitPresence(io, "presence:update", {
      userId,
      isOnline: true,
      lastSeenAt: new Date().toISOString(),
      clientType: socket.data.clientType || "web",
      clientVersion: socket.data.clientVersion || null
    });

    // Ilova yopiq edi va push orqali ochildi: hali jiringlayotgan qo'ng'iroq offer'ini shu qurilmaga qayta yuborish.
    for (const session of findDirectCallSessionsByUser(userId)) {
      if (
        session.calleeId === userId &&
        !session.answeredAt &&
        session.offerSdp &&
        !session.isUpdateResume &&
        Date.now() - session.startedAt < RINGING_RESEND_WINDOW_MS
      ) {
        console.info("[Call] re-sending ringing offer to newly connected callee device", {
          userId,
          callerId: session.callerId,
          socketId: socket.id,
          clientType
        });
        resendRingingOffer(socket, session);
      }
    }

    // Qayta ulangan foydalanuvchining to'xtab qolgan faol qo'ng'irog'ini tiklash (grace period ichida)
    const interruptedSessions = findDirectCallSessionsByUser(userId);
    for (const session of interruptedSessions) {
      // Same kind of device (desktop/mobile/web) reconnecting while its old socket still looks alive:
      // the network dropped and came back before the server noticed. Move the call to the new socket now,
      // so the old socket's late `disconnect` does not start a grace timer for a call that is already back.
      if (!session.reconnectTimeout && session.answeredAt) {
        const bound = getBoundSocketId(session, userId);
        const boundType = session.callerId === userId ? session.callerClientType : session.calleeClientType;
        if (bound && bound !== socket.id && boundType === clientType) {
          console.info("[Call] same device type reconnected during active call — rebinding", {
            userId,
            oldSocketId: bound,
            socketId: socket.id,
            clientType
          });
          bindDirectCallSocket(session, userId, socket);
        }
      }

      // Only the same kind of device resumes the call: an idle desktop connecting while the phone is
      // reconnecting must not take the call over (its hang-up would then be ignored for the real device).
      const graceBoundType = session.callerId === userId ? session.callerClientType : session.calleeClientType;
      if (
        session.reconnectTimeout &&
        session.disconnectedUserId === userId &&
        (!graceBoundType || graceBoundType === clientType)
      ) {
        clearTimeout(session.reconnectTimeout);
        session.reconnectTimeout = undefined;
        session.disconnectedUserId = undefined;

        bindDirectCallSocket(session, userId, socket);

        const peerId = session.callerId === userId ? session.calleeId : session.callerId;
        console.info("[Call] User reconnected within 120s grace period — resuming session", {
          userId,
          peerId
        });
        io.to(`user:${session.callerId}`).emit("call:peer-reconnected", { peerId: session.calleeId });
        io.to(`user:${session.calleeId}`).emit("call:peer-reconnected", { peerId: session.callerId });
      }
    }

    socket.on("typing:start", async (payload: unknown) => {
      const parsed = recipientSchema.safeParse(payload);
      if (!parsed.success || (await areBlocked(userId, parsed.data.recipientId).catch(() => true))) {
        return;
      }
      io.to(`user:${parsed.data.recipientId}`).emit("typing:start", {
        fromUserId: userId
      });
    });

    socket.on("typing:stop", (payload: unknown) => {
      const parsed = recipientSchema.safeParse(payload);
      if (!parsed.success) {
        return;
      }
      io.to(`user:${parsed.data.recipientId}`).emit("typing:stop", {
        fromUserId: userId
      });
    });

    socket.on("status:update", async (payload: { statusText?: string | null; statusEmoji?: string | null }) => {
      const text = typeof payload?.statusText === "string" ? payload.statusText.slice(0, 100) : null;
      const emoji = typeof payload?.statusEmoji === "string" ? payload.statusEmoji.slice(0, 8) : null;
      await prisma.user.update({
        where: { id: userId },
        data: { statusText: text, statusEmoji: emoji }
      }).catch(() => undefined);
      await emitPresence(io, "status:changed", { userId, statusText: text, statusEmoji: emoji });
    });

    socket.on("user:zerotier:sync", async (payload: { networks?: any[] }) => {
      const networks = Array.isArray(payload?.networks) ? payload.networks : [];
      const infoStr = networks.length > 0 ? JSON.stringify(networks) : null;
      await prisma.user
        .update({
          where: { id: userId },
          data: { zerotierInfo: infoStr }
        })
        .catch(() => undefined);

      io.emit("user:zerotier:updated", {
        userId,
        zerotierNetworks: networks
      });
    });

    // ── P2P ZeroTier File Transfer Signaling ──
    socket.on("p2p:transfer-request", async (payload: {
      toUserId: string;
      transferId: string;
      fileName: string;
      fileSize: number;
      senderName?: string;
    }) => {
      if (!payload?.toUserId || !payload?.transferId) return;
      if (await areBlocked(userId, String(payload.toUserId)).catch(() => true)) {
        socket.emit("p2p:transfer-declined", {
          fromUserId: payload.toUserId,
          transferId: payload.transferId,
          reason: "Bu odamga fayl yuborib bo'lmaydi"
        });
        return;
      }
      io.to(`user:${payload.toUserId}`).emit("p2p:incoming-transfer", {
        fromUserId: userId,
        transferId: payload.transferId,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        senderName: payload.senderName
      });
    });

    socket.on("p2p:transfer-accept", (payload: {
      toUserId: string;
      transferId: string;
      receiverIp: string;
      port: number;
      secretToken: string;
    }) => {
      if (!payload?.toUserId || !payload?.transferId) return;
      io.to(`user:${payload.toUserId}`).emit("p2p:transfer-accepted", {
        fromUserId: userId,
        transferId: payload.transferId,
        receiverIp: payload.receiverIp,
        port: payload.port,
        secretToken: payload.secretToken
      });
    });

    socket.on("p2p:transfer-decline", (payload: { toUserId: string; transferId: string; reason?: string }) => {
      if (!payload?.toUserId || !payload?.transferId) return;
      io.to(`user:${payload.toUserId}`).emit("p2p:transfer-declined", {
        fromUserId: userId,
        transferId: payload.transferId,
        reason: payload.reason || "Rad etildi"
      });
    });

    socket.on("p2p:transfer-cancel", (payload: { toUserId: string; transferId: string }) => {
      if (!payload?.toUserId || !payload?.transferId) return;
      io.to(`user:${payload.toUserId}`).emit("p2p:transfer-cancelled", {
        fromUserId: userId,
        transferId: payload.transferId
      });
    });

    socket.on("p2p:transfer-complete", (payload: { toUserId: string; transferId: string }) => {
      if (!payload?.toUserId || !payload?.transferId) return;
      io.to(`user:${payload.toUserId}`).emit("p2p:transfer-completed", {
        fromUserId: userId,
        transferId: payload.transferId
      });
    });

    socket.on("message:send", async (rawPayload: unknown, ack?: AckFn) => {
      const inline = pickInlineResult(userId, rawPayload);
      if (inline === null) {
        ack?.({ ok: false, error: "Bu ro'yxat eskirgan, qaytadan qidiring." });
        return;
      }
      const parsed = sendMessageSchema.safeParse(inline?.message ?? rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: "Xabar formati noto'g'ri." });
        return;
      }

      const payload = parsed.data;
      const recipient = await prisma.user.findFirst({
        where: {
          id: payload.recipientId,
          isEmailVerified: true
        },
        select: { id: true }
      });

      if (!recipient) {
        ack?.({ ok: false, error: "Qabul qiluvchi topilmadi." });
        return;
      }

      const refusal = await whyCannotMessage(userId, payload.recipientId);
      if (refusal) {
        ack?.({ ok: false, error: refusal.message, code: refusal.code });
        return;
      }

      const sent = await sendDirect(io, { ...payload, senderId: userId }, (link) => prisma.message.create({
        data: {
          ...link,
          senderId: userId,
          recipientId: payload.recipientId,
          type: payload.type,
          text: payload.text,
          fileUrl: payload.fileUrl,
          thumbUrl: payload.thumbUrl,
          replyToId: payload.replyToId,
          fileName: payload.fileName,
          fileMime: payload.fileMime,
          fileSize: payload.fileSize,
          latitude: payload.latitude,
          longitude: payload.longitude,
          durationSec: payload.durationSec,
          ...inline?.extra
        },
        include: {
          replyTo: {
            select: {
              id: true,
              senderId: true,
              text: true,
              type: true,
              fileName: true,
              fileUrl: true,
              thumbUrl: true
            }
          }
        }
      }));
      if ("refusal" in sent) {
        ack?.({ ok: false, error: sent.refusal, code: "TELEGRAM" });
        return;
      }
      const { message } = sent;

      io.to(`user:${userId}`).emit("message:new", message);
      io.to(`user:${payload.recipientId}`).emit("message:new", message);
      void notifyBot(message);
      // The monitor shows the text; what is written to people in Telegram is not for it.
      if (!sent.viaTelegram) void pushEventWithNames("message", {
        fromUserId: userId,
        toUserId: payload.recipientId,
        messageType: payload.type,
        preview: payload.type === MessageType.TEXT ? String(payload.text ?? "").slice(0, 80) : null
      });

      if (!isUserOnline(payload.recipientId)) {
        const sender = await prisma.user.findUnique({
          where: { id: userId },
          select: { displayName: true, avatarUrl: true },
        });
        await sendPushToUser(payload.recipientId, {
          title: sender?.displayName ?? "Yangi xabar",
          body: buildPushPreview(message),
          avatarUrl: sender?.avatarUrl,
          data: {
            kind: "message",
            senderId: userId,
            messageId: message.id,
          },
        });
      }

      ack?.({ ok: true, message });
    });

    // ── EDIT MESSAGE REALTIME ──
    socket.on("message:edit", async (payload: { messageId: string; text: string }, ack?: AckFn) => {
      if (!payload?.messageId || typeof payload.text !== "string" || !payload.text.trim()) {
        ack?.({ ok: false, error: "messageId va text kerak." });
        return;
      }

      const message = await prisma.message.findUnique({
        where: { id: payload.messageId },
        include: { gameInvite: { select: { id: true } } }
      });

      if (!message || message.senderId !== userId) {
        ack?.({ ok: false, error: "Xabar topilmadi yoki sizga tegishli emas." });
        return;
      }

      const hoursSince = (Date.now() - message.createdAt.getTime()) / (1000 * 60 * 60);
      if (hoursSince > 48) {
        ack?.({ ok: false, error: "Xabarni faqat 48 soat ichida tahrirlash mumkin." });
        return;
      }
      if (message.viaBot) {
        ack?.({ ok: false, error: "Bot orqali yuborilgan xabarni tahrirlab bo'lmaydi." });
        return;
      }
      if (message.gameInvite) {
        ack?.({ ok: false, error: "Taklifni tahrirlab bo'lmaydi." });
        return;
      }

      if (await areBlocked(userId, message.recipientId)) {
        ack?.({ ok: false, error: "Bu suhbatda xabarni tahrirlab bo'lmaydi." });
        return;
      }
      if (await isTelegramPerson(message.recipientId)) {
        ack?.({ ok: false, error: NOT_IN_TELEGRAM });
        return;
      }

      const updated = await prisma.message.update({
        where: { id: payload.messageId },
        data: {
          text: payload.text.trim(),
          editedAt: new Date()
        },
        include: {
          replyTo: {
            select: {
              id: true,
              senderId: true,
              text: true,
              type: true,
              fileName: true,
              fileUrl: true,
              thumbUrl: true
            }
          }
        }
      });

      io.to(`user:${message.senderId}`).emit("message:edited", updated);
      io.to(`user:${message.recipientId}`).emit("message:edited", updated);
      void notifyBot(updated, "edited_message");

      ack?.({ ok: true, message: updated });
    });

    // ── READ RECEIPTS ──
    socket.on("message:read", async (payload: { senderId: string }, ack?: AckFn) => {
      if (!payload?.senderId || typeof payload.senderId !== "string") {
        ack?.({ ok: false, error: "senderId kerak." });
        return;
      }

      const now = new Date();
      const result = await prisma.message.updateMany({
        where: {
          senderId: payload.senderId,
          recipientId: userId,
          readAt: null
        },
        data: { readAt: now }
      });

      if (result.count > 0) {
        // Notify the sender that their messages have been read
        io.to(`user:${payload.senderId}`).emit("message:read", {
          readByUserId: userId,
          readAt: now.toISOString()
        });
        // Also notify the reader so their UI updates
        io.to(`user:${userId}`).emit("message:read", {
          readByUserId: userId,
          readAt: now.toISOString(),
          fromSenderId: payload.senderId
        });
        void readInTelegram(userId, payload.senderId);
      }

      ack?.({ ok: true });
    });

    // ── READ RECEIPT WAS SEEN BY SENDER (3rd checkmark) ──
    socket.on("message:seen", async (payload: { recipientId: string }, ack?: AckFn) => {
      if (!payload?.recipientId || typeof payload.recipientId !== "string") {
        ack?.({ ok: false, error: "recipientId kerak." });
        return;
      }

      const now = new Date();
      const result = await prisma.message.updateMany({
        where: {
          senderId: userId,
          recipientId: payload.recipientId,
          readAt: { not: null },
          seenAt: null,
        },
        data: { seenAt: now },
      });

      if (result.count > 0) {
        const eventPayload = {
          senderId: userId,
          recipientId: payload.recipientId,
          seenAt: now.toISOString(),
        };
        io.to(`user:${userId}`).emit("message:seen", eventPayload);
        io.to(`user:${payload.recipientId}`).emit("message:seen", eventPayload);
      }

      ack?.({ ok: true });
    });

    // ── MESSAGE REACTIONS ──
    // `active` tells whether the reaction was put or taken back.
    socket.on("message:react", async (payload: { messageId: string; emoji: string }) => {
      if (typeof payload?.messageId !== "string" || !isReactionEmoji(payload.emoji)) return;
      const { messageId, emoji } = payload;
      const message = await prisma.message.findFirst({
        where: { id: messageId, OR: [{ senderId: userId }, { recipientId: userId }] },
        select: { senderId: true, recipientId: true }
      });
      if (!message || (await areBlocked(message.senderId, message.recipientId))) return;
      // It would be seen only here.
      if (await isTelegramPerson(message.senderId, message.recipientId)) return;
      const active = await toggleReaction({ messageId }, userId, emoji);
      io.to([`user:${message.senderId}`, `user:${message.recipientId}`]).emit("message:react", {
        messageId,
        userId,
        emoji,
        active
      });
    });

    socket.on("group:message:react", async (payload: { messageId: string; emoji: string }) => {
      if (typeof payload?.messageId !== "string" || !isReactionEmoji(payload.emoji)) return;
      const { messageId, emoji } = payload;
      const message = await prisma.groupMessage.findFirst({
        where: { id: messageId, isService: false, group: { members: { some: { userId } } } },
        select: { groupId: true, group: { select: { members: { select: { userId: true } } } } }
      });
      if (!message) return;
      const active = await toggleReaction({ groupMessageId: messageId }, userId, emoji);
      io.to(message.group.members.map((m) => `user:${m.userId}`)).emit("group:message:react", {
        groupId: message.groupId,
        messageId,
        userId,
        emoji,
        active
      });
    });

    socket.on("game:invite", async (payload: unknown, ack?: AckFn) => {
      try {
        ack?.(await sendGameInvite(io, userId, payload));
      } catch (error) {
        console.error("[game:invite]", error);
        ack?.({ ok: false, error: "Taklif yuborilmadi." });
      }
    });

    socket.on("game:invite:answer", async (payload: unknown, ack?: AckFn) => {
      try {
        ack?.(await answerGameInvite(io, userId, payload));
      } catch (error) {
        console.error("[game:invite:answer]", error);
        ack?.({ ok: false, error: "Javob yuborilmadi." });
      }
    });

    socket.on("call:offer", async (payload: { recipientId: string; sdp: CallSDP; isUpdateResume?: boolean }) => {
      if (!payload?.recipientId || !payload?.sdp) {
        return;
      }

      if (!await canMessageUser(userId, payload.recipientId) || await isTelegramPerson(payload.recipientId)) {
        return;
      }

      // Both sides called each other at once. Keep the call that came first and ring it here: forwarding
      // this offer too would make both apps drop their own call, and the one not answered rings on.
      const incoming = directCallSessions.get(getDirectCallSessionKey(payload.recipientId, userId));
      if (
        !payload.isUpdateResume &&
        incoming?.offerSdp &&
        !incoming.answeredAt &&
        !incoming.isUpdateResume &&
        isSocketConnected(io, incoming.callerSocketId)
      ) {
        console.info("[Call] crossed calls — keeping the first one", {
          callerId: incoming.callerId,
          calleeId: userId
        });
        resendRingingOffer(socket, incoming);
        return;
      }

      // A resume/redial offer belongs to the device that was in the call, not to every device of the peer
      // (an idle desktop would otherwise auto-accept it). Remember that device before the old session goes.
      const previousSession = findDirectCallSession(userId, payload.recipientId);
      const previousPeerSocketId = previousSession ? getBoundSocketId(previousSession, payload.recipientId) : undefined;
      const resumePeerSocket =
        payload.isUpdateResume && previousSession?.answeredAt && previousPeerSocketId
          ? io.sockets.sockets.get(previousPeerSocketId)
          : undefined;

      // Drop stale direct sessions for this pair before starting a new one.
      // clearDirectCallSession also cancels a pending 120s grace timer: otherwise that old timer
      // would later fire, send `call:end` and delete the NEW session stored under the same key.
      clearDirectCallSession(getDirectCallSessionKey(userId, payload.recipientId));
      clearDirectCallSession(getDirectCallSessionKey(payload.recipientId, userId));

      const sessionKey = getDirectCallSessionKey(userId, payload.recipientId);
      const newSession: DirectCallSession = {
        callerId: userId,
        calleeId: payload.recipientId,
        callerSocketId: socket.id,
        startedAt: Date.now(),
        offerSdp: payload.sdp,
        isUpdateResume: Boolean(payload.isUpdateResume),
      };
      bindDirectCallSocket(newSession, userId, socket);
      if (resumePeerSocket?.connected) {
        bindDirectCallSocket(newSession, payload.recipientId, resumePeerSocket);
      }
      directCallSessions.set(sessionKey, newSession);

      // Nobody answered: end the call on the server, so the callee stops ringing (push cancel) and a
      // "Missed call" is logged even if the caller's app never says so.
      newSession.ringTimeout = setTimeout(() => {
        newSession.ringTimeout = undefined;
        if (directCallSessions.get(sessionKey) !== newSession || newSession.answeredAt) {
          return;
        }
        console.info("[Call] no answer — ending ringing call", {
          callerId: newSession.callerId,
          calleeId: newSession.calleeId
        });
        io.to(`user:${newSession.callerId}`).emit("call:end", {
          fromUserId: newSession.calleeId,
          reason: "unknown"
        });
        void closeDirectCallSession(io, newSession, newSession.callerId, "ended");
      }, RING_TIMEOUT_MS);

      // Ring the callee's phones even if the app is closed (data-only FCM → native call notification).
      // Not for auto-resume offers: those reconnect an existing call silently.
      if (!payload.isUpdateResume) {
        newSession.callPushSent = true;
        void (async () => {
          const caller = await prisma.user
            .findUnique({ where: { id: userId }, select: { displayName: true } })
            .catch(() => null);
          // The call may have been answered/cancelled while we looked the name up. Then the cancel push
          // already went out (callPushSent=false) and a late incoming-call push would ring a dead call.
          if (!newSession.callPushSent || directCallSessions.get(sessionKey) !== newSession) {
            return;
          }
          await sendDataPushToUser(payload.recipientId, {
            kind: "incoming-call",
            callerId: userId,
            callerName: caller?.displayName ?? "",
            callId: String(newSession.startedAt),
            sentAt: String(Date.now()),
          });
        })();
      }

      const recipientRoom = io.sockets.adapter.rooms.get(`user:${payload.recipientId}`);
      const recipientSize = recipientRoom?.size ?? 0;
      const audioMline = ((payload.sdp as any)?.sdp || "").split("\n").find((l: string) => l.startsWith("m=audio"));
      console.info("[Call] call:offer", {
        fromUserId: userId,
        toUserId: payload.recipientId,
        recipientOnline: recipientSize > 0,
        recipientSockets: recipientSize,
        sdpType: (payload.sdp as any)?.type,
        audioMline: audioMline?.trim(),
        isUpdateResume: Boolean(payload.isUpdateResume)
      });
      void pushEventWithNames("call_offer", { fromUserId: userId, toUserId: payload.recipientId });

      io.to(resumePeerSocket?.connected ? resumePeerSocket.id : `user:${payload.recipientId}`).emit("call:offer", {
        fromUserId: userId,
        sdp: payload.sdp,
        isUpdateResume: Boolean(payload.isUpdateResume)
      });
    });

    socket.on("call:answer", (payload: { recipientId: string; sdp: CallSDP }) => {
      if (!payload?.recipientId || !payload?.sdp) {
        return;
      }

      const sessionKey = getDirectCallSessionKey(payload.recipientId, userId);
      const existing = directCallSessions.get(sessionKey);
      if (existing) {
        clearRingTimeout(existing);
        existing.pendingCallerCandidates = undefined;
        existing.answeredAt = Date.now();
        bindDirectCallSocket(existing, userId, socket);
        directCallSessions.set(sessionKey, existing);
        // Stop ringing on the callee's other phones.
        sendCallCancelPush(existing, "answered");
      }

      console.info("[Call] call:answer", {
        fromUserId: userId,
        toUserId: payload.recipientId,
        sessionFound: Boolean(existing),
        sdpType: (payload.sdp as any)?.type,
      });
      void pushEventWithNames("call_answer", { fromUserId: userId, toUserId: payload.recipientId });

      // To every device of the caller: the bound socket may be a half-open one from before a network blip
      // (not rebound while ringing). Only the device that is calling has a peer connection, others ignore it.
      io.to(`user:${payload.recipientId}`).emit("call:answer", {
        fromUserId: userId,
        sdp: payload.sdp
      });
    });

    socket.on(
      "call:ice-candidate",
      (payload: { recipientId: string; candidate: CallCandidate }) => {
        if (!payload?.recipientId || !payload?.candidate) {
          return;
        }
        const c = payload.candidate as any;
        const candStr: string = c?.candidate || "";
        // Quick parse: typ host/srflx/relay
        const typMatch = candStr.match(/ typ (\w+)/);
        const protoMatch = candStr.match(/^candidate:\S+ \d+ (\w+)/);
        const iceKind = typMatch?.[1] ?? "unknown";
        console.info("[Call] call:ice-candidate", {
          fromUserId: userId,
          toUserId: payload.recipientId,
          typ: typMatch?.[1],
          proto: protoMatch?.[1],
        });
        void pushEventWithNames("ice", {
          fromUserId: userId,
          toUserId: payload.recipientId,
          iceKind,
          proto: protoMatch?.[1] ?? null
        });
        const iceSession = findDirectCallSession(userId, payload.recipientId);
        if (iceSession && getBoundSocketId(iceSession, userId)) {
          // Only the device that is in the call sends candidates; follow it after a reconnect.
          rebindOnSignal(iceSession, userId, socket);
        }
        // Callee still ringing with the app closed: keep the caller's candidates for the device that the
        // push wakes up (re-sent offer on connect), otherwise it would only get an offer without candidates.
        if (
          iceSession &&
          !iceSession.answeredAt &&
          iceSession.callerId === userId &&
          (iceSession.pendingCallerCandidates?.length ?? 0) < MAX_PENDING_CANDIDATES
        ) {
          (iceSession.pendingCallerCandidates ??= []).push(payload.candidate);
        }
        io.to(directCallTarget(io, iceSession, payload.recipientId)).emit("call:ice-candidate", {
          fromUserId: userId,
          candidate: payload.candidate
        });
      }
    );

    socket.on("call:renegotiate", (payload: { recipientId: string; type: string; sdp: CallSDP }) => {
      if (!payload?.recipientId || !payload?.type || !payload?.sdp) {
        return;
      }
      const renegSession = findDirectCallSession(userId, payload.recipientId);
      if (renegSession) {
        rebindOnSignal(renegSession, userId, socket);
      }
      io.to(directCallTarget(io, renegSession, payload.recipientId)).emit("call:renegotiate", {
        fromUserId: userId,
        type: payload.type,
        sdp: payload.sdp
      });
    });

    // ── LIVE CALL CAPTIONS (SUBTITLES) ──
    socket.on("call:caption", (payload: { recipientId?: string; groupId?: string; text: string; isFinal: boolean; lang?: string }) => {
      if (!payload?.text || typeof payload.text !== "string") {
        return;
      }
      const data = {
        speakerId: userId,
        text: payload.text.slice(0, 500),
        isFinal: Boolean(payload.isFinal),
        lang: payload.lang,
        timestamp: Date.now(),
      };
      if (payload.recipientId) {
        io.to(`user:${payload.recipientId}`).emit("call:caption", data);
      } else if (payload.groupId) {
        socket.to(`group:call:${payload.groupId}`).emit("call:caption", {
          groupId: payload.groupId,
          ...data,
        });
      }
    });

    socket.on("call:caption:state", (payload: { recipientId?: string; groupId?: string; enabled: boolean }) => {
      if (typeof payload?.enabled !== "boolean") {
        return;
      }
      const data = {
        userId,
        enabled: payload.enabled,
      };
      if (payload.recipientId) {
        io.to(`user:${payload.recipientId}`).emit("call:caption:state", data);
      } else if (payload.groupId) {
        socket.to(`group:call:${payload.groupId}`).emit("call:caption:state", {
          groupId: payload.groupId,
          ...data,
        });
      }
    });

    socket.on("call:end", async (payload: { recipientId: string; reason?: DirectCallEndReason }) => {
      if (!payload?.recipientId) {
        return;
      }

      const reason = payload.reason ?? "ended";

      const directKey = getDirectCallSessionKey(userId, payload.recipientId);
      const reverseKey = getDirectCallSessionKey(payload.recipientId, userId);
      const session = directCallSessions.get(directKey) ?? directCallSessions.get(reverseKey);
      console.info("[Call] call:end", {
        fromUserId: userId,
        toUserId: payload.recipientId,
        reason,
        hasSession: Boolean(session),
      });
      void pushEventWithNames("call_end", { fromUserId: userId, toUserId: payload.recipientId, reason });

      if (session) {
        // Ignore call:end from a device of this user that is NOT the one in the call
        // (e.g. idle desktop while the call runs on the phone). Accept it when this user's side
        // is not bound yet (callee declining while ringing) or the bound device is gone.
        const bound = getBoundSocketId(session, userId);
        const boundType = session.callerId === userId ? session.callerClientType : session.calleeClientType;
        const senderType = String(socket.data?.clientType || "web");
        // Same kind of device = the device in the call on a new socket (old one is half-open): accept.
        if (bound && bound !== socket.id && isSocketConnected(io, bound) && boundType !== senderType) {
          console.warn("[Call] call:end ignored — sent from a device that is not in the call", {
            userId,
            socketId: socket.id,
            boundSocketId: bound,
            reason
          });
          return;
        }
        await closeDirectCallSession(io, session, userId, reason);
        return;
      }

      io.to(`user:${payload.recipientId}`).emit("call:end", {
        fromUserId: userId,
        reason
      });
    });

    // ── GROUP MESSAGE ──
    socket.on("group:message:send", async (rawPayload: unknown, ack?: AckFn) => {
      const inline = pickInlineResult(userId, rawPayload);
      if (inline === null) {
        ack?.({ ok: false, error: "Bu ro'yxat eskirgan, qaytadan qidiring." });
        return;
      }
      const parsed = groupMessageSchema.safeParse(inline?.message ?? rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: "Xabar formati noto'g'ri." });
        return;
      }

      const payload = parsed.data;

      const refusal = await whyCannotWrite(payload.groupId, userId);
      if (refusal) {
        ack?.({ ok: false, error: refusal });
        return;
      }

      const message = await prisma.groupMessage.create({
        data: {
          groupId: payload.groupId,
          senderId: userId,
          type: payload.type,
          text: payload.text,
          fileUrl: payload.fileUrl,
          thumbUrl: payload.thumbUrl,
          replyToId: payload.replyToId,
          fileName: payload.fileName,
          fileMime: payload.fileMime,
          fileSize: payload.fileSize,
          latitude: payload.latitude,
          longitude: payload.longitude,
          durationSec: payload.durationSec,
          ...inline?.extra
        },
        include: {
          replyTo: {
            select: {
              id: true,
              senderId: true,
              text: true,
              type: true,
              fileName: true,
              fileUrl: true,
              thumbUrl: true
            }
          },
          sender: {
            select: { id: true, email: true, displayName: true }
          },
          seenBy: {
            include: {
              user: {
                select: { id: true, displayName: true, username: true, avatarUrl: true }
              }
            },
            orderBy: { seenAt: "asc" }
          }
        }
      });

      // Update group timestamp
      await prisma.group.update({
        where: { id: payload.groupId },
        data: { updatedAt: new Date() }
      }).catch(() => undefined);

      // Notify all group members
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId },
        select: { userId: true }
      });
      const group = await prisma.group.findUnique({
        where: { id: payload.groupId },
        select: { name: true, avatarUrl: true },
      });

      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:message:new", message);
        if (m.userId !== userId && !isUserOnline(m.userId)) {
          await sendPushToUser(m.userId, {
            title: group?.name ?? "Guruh",
            body: buildPushPreview(message, message.sender?.displayName),
            avatarUrl: group?.avatarUrl,
            data: {
              kind: "group-message",
              groupId: payload.groupId,
              senderId: userId,
              messageId: message.id,
            },
          });
        }
      }
      void notifyGroupBots(message);
      void pushEventWithNames("group_message", {
        fromUserId: userId,
        groupId: payload.groupId,
        groupName: group?.name ?? null,
        messageType: payload.type,
        preview: payload.type === MessageType.TEXT ? String(payload.text ?? "").slice(0, 80) : null
      });

      ack?.({ ok: true, message });
    });

    // ── EDIT GROUP MESSAGE REALTIME ──
    socket.on("group:message:edit", async (payload: { messageId: string; text: string }, ack?: AckFn) => {
      if (!payload?.messageId || typeof payload.text !== "string" || !payload.text.trim()) {
        ack?.({ ok: false, error: "messageId va text kerak." });
        return;
      }

      const message = await prisma.groupMessage.findUnique({
        where: { id: payload.messageId },
        include: { gameInvite: { select: { id: true } } }
      });

      if (!message || message.senderId !== userId) {
        ack?.({ ok: false, error: "Xabar topilmadi yoki sizga tegishli emas." });
        return;
      }

      const hoursSince = (Date.now() - message.createdAt.getTime()) / (1000 * 60 * 60);
      if (hoursSince > 48) {
        ack?.({ ok: false, error: "Xabarni faqat 48 soat ichida tahrirlash mumkin." });
        return;
      }
      if (message.viaBot) {
        ack?.({ ok: false, error: "Bot orqali yuborilgan xabarni tahrirlab bo'lmaydi." });
        return;
      }
      if (message.gameInvite) {
        ack?.({ ok: false, error: "Taklifni tahrirlab bo'lmaydi." });
        return;
      }

      const refusal = await whyCannotWrite(message.groupId, userId);
      if (refusal) {
        ack?.({ ok: false, error: refusal });
        return;
      }

      const updated = await prisma.groupMessage.update({
        where: { id: payload.messageId },
        data: {
          text: payload.text.trim(),
          editedAt: new Date()
        },
        include: {
          replyTo: {
            select: {
              id: true,
              senderId: true,
              text: true,
              type: true,
              fileName: true,
              fileUrl: true,
              thumbUrl: true
            }
          },
          sender: {
            select: { id: true, email: true, displayName: true }
          }
        }
      });

      const members = await prisma.groupMember.findMany({
        where: { groupId: message.groupId },
        select: { userId: true }
      });

      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:message:edited", updated);
      }
      void notifyGroupBots(updated, "edited_message");

      ack?.({ ok: true, message: updated });
    });

    // ── SCHEDULED MESSAGES (Server-side automatic send) ──
    socket.on("message:schedule", async (rawPayload: unknown, ack?: AckFn) => {
      const parsed = scheduleMessageSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: parsed.error.issues[0]?.message || "Xabar parametrlari noto'g'ri." });
        return;
      }

      const payload = parsed.data;
      let targetSendAt: Date;
      if (payload.sendAt) {
        targetSendAt = new Date(payload.sendAt);
        if (isNaN(targetSendAt.getTime())) {
          targetSendAt = new Date(Date.now() + (payload.delaySeconds || 10) * 1000);
        }
      } else {
        targetSendAt = new Date(Date.now() + (payload.delaySeconds || 10) * 1000);
      }

      if (payload.chatMode === "user" && payload.recipientId) {
        const recipient = await prisma.user.findFirst({
          where: { id: payload.recipientId, isEmailVerified: true },
          select: { id: true }
        });
        if (!recipient) {
          ack?.({ ok: false, error: "Qabul qiluvchi topilmadi." });
          return;
        }
        const refusal = await whyCannotMessage(userId, recipient.id);
        if (refusal) {
          ack?.({ ok: false, error: refusal.message, code: refusal.code });
          return;
        }
      } else if (payload.chatMode === "group" && payload.groupId) {
        const refusal = await whyCannotWrite(payload.groupId, userId);
        if (refusal) {
          ack?.({ ok: false, error: refusal });
          return;
        }
      }

      const scheduled = await prisma.scheduledMessage.create({
        data: {
          senderId: userId,
          recipientId: payload.chatMode === "user" ? payload.recipientId : null,
          groupId: payload.chatMode === "group" ? payload.groupId : null,
          type: payload.type,
          text: payload.text,
          fileUrl: payload.fileUrl,
          thumbUrl: payload.thumbUrl,
          fileName: payload.fileName,
          fileMime: payload.fileMime,
          fileSize: payload.fileSize,
          latitude: payload.latitude,
          longitude: payload.longitude,
          durationSec: payload.durationSec,
          replyToId: payload.replyToId,
          silent: Boolean(payload.silent),
          sendAt: targetSendAt,
          status: "PENDING"
        }
      });

      io.to(`user:${userId}`).emit("scheduled:created", scheduled);
      ack?.({ ok: true, message: scheduled });
    });

    socket.on("scheduled:cancel", async (payload: { id: string }, ack?: AckFn) => {
      if (!payload?.id) {
        ack?.({ ok: false, error: "ID berilmagan." });
        return;
      }

      const existing = await prisma.scheduledMessage.findFirst({
        where: { id: payload.id, senderId: userId, status: "PENDING" }
      });

      if (!existing) {
        ack?.({ ok: false, error: "Rejalashtirilgan xabar topilmadi yoki allaqachon yuborilgan." });
        return;
      }

      await prisma.scheduledMessage.update({
        where: { id: payload.id },
        data: { status: "CANCELLED" }
      });

      io.to(`user:${userId}`).emit("scheduled:cancelled", { id: payload.id });
      ack?.({ ok: true });
    });

    socket.on("scheduled:list", async (ack?: AckFn) => {
      const items = await prisma.scheduledMessage.findMany({
        where: { senderId: userId, status: "PENDING" },
        orderBy: { sendAt: "asc" }
      });
      ack?.({ ok: true, message: items });
    });

    socket.on("group:message:seen", async (rawPayload: unknown, ack?: AckFn) => {
      const parsed = groupMessageSeenSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: "groupId yoki messageIds noto'g'ri." });
        return;
      }

      const payload = parsed.data;

      const membership = await prisma.groupMember.findUnique({
        where: { groupId_userId: { groupId: payload.groupId, userId } },
        select: { userId: true }
      });

      if (!membership) {
        ack?.({ ok: false, error: "Siz bu guruhda emassiz." });
        return;
      }

      const requestedIds = (payload.messageIds ?? []).filter((id) => typeof id === "string" && id.trim());
      if (requestedIds.length === 0) {
        ack?.({ ok: true });
        return;
      }

      const messagesToMark = await prisma.groupMessage.findMany({
        where: {
          id: { in: requestedIds },
          groupId: payload.groupId,
          senderId: { not: userId }
        },
        select: { id: true }
      });

      const targetMessageIds = messagesToMark.map((m) => m.id);
      if (targetMessageIds.length === 0) {
        ack?.({ ok: true });
        return;
      }

      const now = new Date();
      await prisma.groupMessageSeen.createMany({
        data: targetMessageIds.map((messageId) => ({
          messageId,
          userId,
          seenAt: now
        })),
        skipDuplicates: true
      });

      const seenRows = await prisma.groupMessageSeen.findMany({
        where: {
          messageId: { in: targetMessageIds },
          userId
        },
        include: {
          user: {
            select: { id: true, displayName: true, username: true, avatarUrl: true }
          }
        }
      });

      if (seenRows.length > 0) {
        const members = await prisma.groupMember.findMany({
          where: { groupId: payload.groupId },
          select: { userId: true }
        });

        const entries = seenRows.map((row) => ({
          messageId: row.messageId,
          userId: row.userId,
          seenAt: row.seenAt.toISOString(),
          user: row.user
        }));

        for (const member of members) {
          io.to(`user:${member.userId}`).emit("group:message:seen", {
            groupId: payload.groupId,
            entries
          });
        }
      }

      ack?.({ ok: true });
    });

    // ── GROUP TYPING ──
    socket.on("group:typing:start", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId, userId: { not: userId } },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:typing:start", {
          groupId: payload.groupId,
          fromUserId: userId
        });
      }
    });

    socket.on("group:typing:stop", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId, userId: { not: userId } },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:typing:stop", {
          groupId: payload.groupId,
          fromUserId: userId
        });
      }
    });

    // ── GROUP CALL ──
    socket.on("group:call:offer", async (payload: { groupId: string; toUserId?: string; sdp: CallSDP }) => {
      if (!payload?.groupId || !payload?.sdp) return;
      if (payload.toUserId) {
        io.to(`user:${payload.toUserId}`).emit("group:call:offer", {
          groupId: payload.groupId,
          fromUserId: userId,
          sdp: payload.sdp
        });
        return;
      }
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId, userId: { not: userId } },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:call:offer", {
          groupId: payload.groupId,
          fromUserId: userId,
          sdp: payload.sdp
        });
      }
    });

    socket.on("group:call:answer", (payload: { groupId: string; toUserId: string; sdp: CallSDP }) => {
      if (!payload?.groupId || !payload?.toUserId || !payload?.sdp) return;
      io.to(`user:${payload.toUserId}`).emit("group:call:answer", {
        groupId: payload.groupId,
        fromUserId: userId,
        sdp: payload.sdp
      });
    });

    socket.on("group:call:ice-candidate", (payload: { groupId: string; toUserId: string; candidate: CallCandidate }) => {
      if (!payload?.groupId || !payload?.toUserId || !payload?.candidate) return;
      io.to(`user:${payload.toUserId}`).emit("group:call:ice-candidate", {
        groupId: payload.groupId,
        fromUserId: userId,
        candidate: payload.candidate
      });
    });

    socket.on("group:call:status", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      const member = await prisma.groupMember.findFirst({
        where: { groupId: payload.groupId, userId },
        select: { id: true }
      });
      if (!member) return;

      const activeUsers = [...(groupCallUsersByGroup.get(payload.groupId) ?? new Set<string>())];
      socket.emit("group:call:status", {
        groupId: payload.groupId,
        userIds: activeUsers
      });
    });

    // ── GROUP CALL PARTICIPANT TRACKING ──
    socket.on("group:call:join", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      socket.join(`group:call:${payload.groupId}`);
      const joined = groupCallMembershipBySocket.get(socket.id) ?? new Set<string>();
      const alreadyJoined = joined.has(payload.groupId);
      joined.add(payload.groupId);
      groupCallMembershipBySocket.set(socket.id, joined);
      if (alreadyJoined) {
        return;
      }
      const becameVisibleMember = addGroupCallMember(payload.groupId, userId);
      if (!becameVisibleMember) {
        return;
      }
      const activeUsers = [...(groupCallUsersByGroup.get(payload.groupId) ?? new Set<string>())];
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:call:join", {
          groupId: payload.groupId,
          userId
        });
        io.to(`user:${m.userId}`).emit("group:call:status", {
          groupId: payload.groupId,
          userIds: activeUsers
        });
      }
    });

    socket.on("group:call:leave", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      socket.leave(`group:call:${payload.groupId}`);
      const joined = groupCallMembershipBySocket.get(socket.id);
      let leftThisGroup = false;
      if (joined) {
        leftThisGroup = joined.delete(payload.groupId);
        if (joined.size === 0) {
          groupCallMembershipBySocket.delete(socket.id);
        } else {
          groupCallMembershipBySocket.set(socket.id, joined);
        }
      }
      if (!leftThisGroup) return;

      const becameFullyAbsent = removeGroupCallMember(payload.groupId, userId);
      if (!becameFullyAbsent) {
        return;
      }
      const activeUsers = [...(groupCallUsersByGroup.get(payload.groupId) ?? new Set<string>())];
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:call:leave", {
          groupId: payload.groupId,
          userId
        });
        io.to(`user:${m.userId}`).emit("group:call:status", {
          groupId: payload.groupId,
          userIds: activeUsers
        });
      }
    });

    socket.on("group:call:speaking", async (payload: { groupId: string; speaking: boolean }) => {
      if (!payload?.groupId || typeof payload.speaking !== "boolean") return;
      // Fast path: emit to socket room in-memory
      socket.to(`group:call:${payload.groupId}`).emit("group:call:speaking", {
        groupId: payload.groupId,
        userId,
        speaking: payload.speaking
      });
    });

    socket.on("group:call:end", async (payload: { groupId: string }) => {
      if (!payload?.groupId) return;
      clearGroupCall(payload.groupId);
      const members = await prisma.groupMember.findMany({
        where: { groupId: payload.groupId, userId: { not: userId } },
        select: { userId: true }
      });
      for (const m of members) {
        io.to(`user:${m.userId}`).emit("group:call:end", {
          groupId: payload.groupId,
          fromUserId: userId
        });
        io.to(`user:${m.userId}`).emit("group:call:status", {
          groupId: payload.groupId,
          userIds: []
        });
      }
    });

    socket.on("disconnect", async (reason: string) => {
      console.info("[Socket] disconnect", { userId, socketId: socket.id, reason });
      const activeCount = removeUserSocket(userId, socket.id);
      untrackOnlineUser(userId, socket.id);
      void pushEventWithNames("disconnect", { userId, reason });

      const joinedGroupIds = [...(groupCallMembershipBySocket.get(socket.id) ?? new Set<string>())];
      groupCallMembershipBySocket.delete(socket.id);
      for (const groupId of joinedGroupIds) {
        const becameFullyAbsent = removeGroupCallMember(groupId, userId);
        if (!becameFullyAbsent) {
          continue;
        }
        const activeUsers = [...(groupCallUsersByGroup.get(groupId) ?? new Set<string>())];
        const members = await prisma.groupMember.findMany({
          where: { groupId },
          select: { userId: true }
        });
        for (const m of members) {
          io.to(`user:${m.userId}`).emit("group:call:leave", {
            groupId,
            userId
          });
          io.to(`user:${m.userId}`).emit("group:call:status", {
            groupId,
            userIds: activeUsers
          });
        }
      }

      const sessions = findDirectCallSessionsBySocket(socket.id);
      for (const session of sessions) {
        // Agar qo'ng'iroqqa javob berilgan bo'lsa (answeredAt mavjud), darhol yopmaymiz — 2 daqiqa (120s) grace period beramiz!
        if (session.answeredAt && !session.reconnectTimeout) {
          session.disconnectedUserId = userId;
          const peerId = session.callerId === userId ? session.calleeId : session.callerId;
          console.info("[Call] Socket disconnected during active call — waiting 120s grace period for reconnect", {
            userId,
            peerId,
            callKey: getDirectCallSessionKey(session.callerId, session.calleeId)
          });
          io.to(`user:${peerId}`).emit("call:peer-reconnecting", {
            fromUserId: userId,
            timeoutSec: 120
          });
          const graceKey = getDirectCallSessionKey(session.callerId, session.calleeId);
          session.reconnectTimeout = setTimeout(async () => {
            session.reconnectTimeout = undefined;
            session.disconnectedUserId = undefined;
            // A new call for this pair may have replaced this session meanwhile — never close that one.
            if (directCallSessions.get(graceKey) !== session) {
              return;
            }
            // The user came back on another socket and the call was re-bound to it.
            if (getBoundSocketId(session, userId) !== socket.id) {
              return;
            }
            console.warn("[Call] 120s grace period expired without reconnect — closing call session", {
              userId,
              peerId
            });
            await closeDirectCallSession(io, session, userId, "peer-disconnected");
          }, 120000);
        } else if (!session.answeredAt) {
          // Javob berilmagan bo'lsa darhol yopiladi
          await closeDirectCallSession(io, session, userId, "peer-disconnected");
        }
      }

      if (activeCount > 0) {
        return;
      }

      const lastSeenAt = new Date();
      await prisma.user
        .update({
          where: { id: userId },
          data: { lastSeenAt, statusText: null, statusEmoji: null }
        })
        .catch(() => undefined);

      await emitPresence(io, "status:changed", { userId, statusText: null, statusEmoji: null });

      await emitPresence(io, "presence:update", {
        userId,
        isOnline: false,
        lastSeenAt: lastSeenAt.toISOString()
      });
    });
  });
}
