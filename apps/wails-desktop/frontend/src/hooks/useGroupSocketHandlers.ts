import { Dispatch, SetStateAction, MutableRefObject, useCallback } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { IncomingCallPayload } from "../lib/callEvents";
import { messageMentionsUser } from "../lib/mentions";
import { ShowCallNotif, isNativeMobileRuntime } from "../platform/bridge";
import { Group, GroupMessage, PublicUser, CallStatus, Message, LastMessage } from "../types";
import { buildMessagePreview } from "../utils/messageUtils";
import { isFromAnotherConnection, isOffering } from "../lib/webrtc";
import { NotificationTarget } from "../lib/notificationTarget";

type GroupSocketHandlersOptions = {
  setGroups: Dispatch<SetStateAction<Group[]>>;
  selectedGroupIdRef: MutableRefObject<string>;
  setSelectedGroupId: Dispatch<SetStateAction<string>>;
  setGroupMessages: Dispatch<SetStateAction<GroupMessage[]>>;
  updateChatActivity: (chatId: string, timestamp?: string | number | undefined) => void;
  noteLastMessage: (chatId: string, message?: LastMessage | null) => void;
  editLastMessage: (chatId: string, messageId: string, change: Partial<LastMessage>) => void;
  forgetDeletedMessages: (messageIds: string[]) => boolean;
  fetchGroups: () => Promise<void>;
  currentUserIdRef: MutableRefObject<string>;
  usersRef: MutableRefObject<PublicUser[]>;
  currentUser: PublicUser | null;
  isUserActiveForReads: () => Promise<boolean>;
  markGroupMessagesSeen: (groupId: string, messagesToCheck: GroupMessage[]) => void;
  pendingSeenGroupIdsRef: MutableRefObject<Set<string>>;
  setUnreadCounts: Dispatch<SetStateAction<Record<string, number>>>;
  setMentionCounts: Dispatch<SetStateAction<Record<string, number>>>;
  notifyIncoming: (title: string, body: string, target?: NotificationTarget | undefined, sender?: string) => Promise<void>;
  announceInvite: (message: GroupMessage) => Promise<void>;
  setGroupTypingUserId: Dispatch<SetStateAction<string | null>>;
  setGroupActiveCallUsers: Dispatch<SetStateAction<Record<string, string[]>>>;
  callStatusRef: MutableRefObject<CallStatus>;
  callGroupIdRef: MutableRefObject<string | null>;
  setIncomingCall: Dispatch<SetStateAction<IncomingCallPayload | null>>;
  setCallPeerId: Dispatch<SetStateAction<string | null>>;
  setCallStatus: Dispatch<SetStateAction<CallStatus>>;
  showMobileIncomingCallNotification: (title: string, body: string, callerName: string) => Promise<void>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  groupPeerConnectionsRef: MutableRefObject<Map<string, RTCPeerConnection>>;
  setupGroupPeerConnection: (targetUserId: string) => RTCPeerConnection;
  groupRemoteDescriptionSetRef: MutableRefObject<Map<string, boolean>>;
  groupRemoteIceCandidatesBufferRef: MutableRefObject<Map<string, RTCIceCandidateInit[]>>;
  socketRef: MutableRefObject<Socket | null>;
  setCallMinimized: Dispatch<SetStateAction<boolean>>;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  setGroupCallParticipants: Dispatch<SetStateAction<{ userId: string; speaking: boolean; }[]>>;
  removeGroupPeerConnection: (targetUserId: string) => void;
  setCallStats: Dispatch<SetStateAction<{ upKbps: number; downKbps: number; rttMs: number | null; lossPct: number | null; durationSec: number; jitterMs: number | null; codec: string | null; iceState: string; connState: string; bytesSentTotal: number; bytesRecvTotal: number; isReconnecting: boolean; reconnectCountdown?: number | null | undefined; peerReconnecting?: boolean | undefined; }>>;
  groupRemoteAudioTracksRef: MutableRefObject<Map<string, MediaStreamTrack>>;
};

/** Socket events of groups and group calls. */
export function useGroupSocketHandlers({
  setGroups,
  selectedGroupIdRef,
  setSelectedGroupId,
  setGroupMessages,
  updateChatActivity,
  noteLastMessage,
  editLastMessage,
  forgetDeletedMessages,
  fetchGroups,
  currentUserIdRef,
  usersRef,
  currentUser,
  isUserActiveForReads,
  markGroupMessagesSeen,
  pendingSeenGroupIdsRef,
  setUnreadCounts,
  setMentionCounts,
  notifyIncoming,
  announceInvite,
  setGroupTypingUserId,
  setGroupActiveCallUsers,
  callStatusRef,
  callGroupIdRef,
  setIncomingCall,
  setCallPeerId,
  setCallStatus,
  showMobileIncomingCallNotification,
  localCallStreamRef,
  groupPeerConnectionsRef,
  setupGroupPeerConnection,
  groupRemoteDescriptionSetRef,
  groupRemoteIceCandidatesBufferRef,
  socketRef,
  setCallMinimized,
  stopCall,
  setGroupCallParticipants,
  removeGroupPeerConnection,
  setCallStats,
  groupRemoteAudioTracksRef,
}: GroupSocketHandlersOptions) {
  const attachGroupHandlers = useCallback(
    (socket: Socket) => {
      socket.on("group:created", (group: Group) => {
        setGroups((prev) => {
          if (prev.some((g) => g.id === group.id)) {
            return prev.map((g) => (g.id === group.id ? group : g));
          }
          return [group, ...prev];
        });
      });

      socket.on("group:updated", (group: Group) => {
        setGroups((prev) => {
          const exists = prev.some((g) => g.id === group.id);
          if (!exists) {
            return [group, ...prev];
          }
          return prev.map((g) => (g.id === group.id ? group : g));
        });
      });

      socket.on("group:removed", (payload: { groupId: string }) => {
        setGroups((prev) => prev.filter((g) => g.id !== payload.groupId));
        if (selectedGroupIdRef.current === payload.groupId) {
          setSelectedGroupId("");
          setGroupMessages([]);
        }
      });

      socket.on("group:message:new", async (message: GroupMessage) => {
        updateChatActivity(message.groupId, message.createdAt);
        noteLastMessage(message.groupId, message);
        const me = currentUserIdRef.current;
        const meUser = usersRef.current.find((u) => u.id === me) ?? currentUser;
        const selectedGrp = selectedGroupIdRef.current;

        let userIsActive = true;
        if (message.groupId === selectedGrp && message.senderId !== me) {
          userIsActive = await isUserActiveForReads();
        }

        if (message.groupId === selectedGrp) {
          setGroupMessages((prev) => {
            if (prev.some((m) => m.id === message.id)) return prev;
            return [...prev, message];
          });
          if (userIsActive) {
            markGroupMessagesSeen(message.groupId, [message]);
          } else {
            pendingSeenGroupIdsRef.current.add(message.groupId);
          }
        }

        if (message.senderId !== me) {
          if (message.groupId !== selectedGrp || !userIsActive) {
            setUnreadCounts((prev) => ({
              ...prev,
              [message.groupId]: (prev[message.groupId] || 0) + 1,
            }));
            // Check for @mention of current user
            if (message.text && messageMentionsUser(message.text, meUser)) {
              setMentionCounts((prev) => ({
                ...prev,
                [message.groupId]: (prev[message.groupId] || 0) + 1,
              }));
            }
          }
          if (message.gameInvite) {
            await announceInvite(message);
            return;
          }
          const senderName = message.sender?.displayName ?? "Guruh xabari";
          const body = buildMessagePreview(message as unknown as Message);
          await notifyIncoming(
            senderName,
            body,
            { chatMode: "group", groupId: message.groupId, messageId: message.id },
            message.sender?.displayName,
          );
        }
      });

      socket.on(
        "group:messages:deleted",
        (payload: { groupId: string; messageIds: string[] }) => {
          const deleted = new Set(payload.messageIds);
          setGroupMessages((prev) => prev.filter((m) => !deleted.has(m.id)));
          if (forgetDeletedMessages(payload.messageIds)) {
            void fetchGroups();
          }
        },
      );

      socket.on("group:message:edited", (updated: GroupMessage) => {
        editLastMessage(updated.groupId, updated.id, { text: updated.text });
        setGroupMessages((prev) =>
          prev.map((m) =>
            m.id === updated.id
              ? {
                  ...m,
                  text: updated.text,
                  editedAt: updated.editedAt,
                  replyMarkup: updated.replyMarkup,
                }
              : m,
          ),
        );
      });

      socket.on(
        "group:message:seen",
        (payload: {
          groupId: string;
          entries: Array<{
            messageId: string;
            userId: string;
            seenAt: string;
            user?: PublicUser;
          }>;
        }) => {
          if (
            !payload?.groupId ||
            !Array.isArray(payload.entries) ||
            payload.entries.length === 0
          ) {
            return;
          }

          if (payload.entries.some((entry) => entry.userId === currentUserIdRef.current)) {
            setUnreadCounts((prev) => {
              if (!prev[payload.groupId]) return prev;
              const { [payload.groupId]: _, ...others } = prev;
              return others;
            });
          }

          setGroupMessages((prev) =>
            prev.map((msg) => {
              if (msg.groupId !== payload.groupId) {
                return msg;
              }

              const matched = payload.entries.filter(
                (entry) => entry.messageId === msg.id,
              );
              if (matched.length === 0) {
                return msg;
              }

              const seenMap = new Map(
                (msg.seenBy ?? []).map((row) => [row.userId, row]),
              );
              for (const row of matched) {
                if (!seenMap.has(row.userId)) {
                  seenMap.set(row.userId, {
                    id: `${row.messageId}:${row.userId}`,
                    messageId: row.messageId,
                    userId: row.userId,
                    seenAt: row.seenAt,
                    user: row.user,
                  });
                }
              }

              const mergedSeenBy = [...seenMap.values()].sort((a, b) => {
                return (
                  new Date(a.seenAt).getTime() - new Date(b.seenAt).getTime()
                );
              });

              return { ...msg, seenBy: mergedSeenBy };
            }),
          );
        },
      );

      socket.on(
        "group:typing:start",
        (payload: { groupId: string; fromUserId: string }) => {
          if (payload.groupId === selectedGroupIdRef.current) {
            setGroupTypingUserId(payload.fromUserId);
          }
        },
      );

      socket.on(
        "group:typing:stop",
        (payload: { groupId: string; fromUserId: string }) => {
          setGroupTypingUserId((prev) =>
            prev === payload.fromUserId ? null : prev,
          );
        },
      );

      // Group call handlers
      socket.on(
        "group:call:status",
        (payload: { groupId: string; userIds: string[] }) => {
          if (!payload?.groupId || !Array.isArray(payload.userIds)) return;
          const deduped = [
            ...new Set(
              payload.userIds.filter(
                (id) => typeof id === "string" && id.length > 0,
              ),
            ),
          ];
          setGroupActiveCallUsers((prev) => {
            if (deduped.length === 0) {
              if (!(payload.groupId in prev)) return prev;
              const next = { ...prev };
              delete next[payload.groupId];
              return next;
            }
            const current = prev[payload.groupId] ?? [];
            if (
              current.length === deduped.length &&
              current.every((id, idx) => id === deduped[idx])
            ) {
              return prev;
            }
            return { ...prev, [payload.groupId]: deduped };
          });
        },
      );

      socket.on(
        "group:call:offer",
        async (payload: {
          groupId: string;
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (!payload?.groupId || !payload?.fromUserId || !payload?.sdp)
            return;

          setGroupActiveCallUsers((prev) => {
            const existing = new Set(prev[payload.groupId] ?? []);
            existing.add(payload.fromUserId);
            return { ...prev, [payload.groupId]: [...existing] };
          });

          if (callStatusRef.current === "idle") {
            callGroupIdRef.current = payload.groupId;
            setIncomingCall({
              fromUserId: payload.fromUserId,
              sdp: payload.sdp,
            });
            setCallPeerId(payload.fromUserId);
            setCallStatus("ringing");
            const callerUser = usersRef.current.find(
              (u) => u.id === payload.fromUserId,
            );
            const callerName = callerUser?.displayName ?? "Guruh qo'ng'irog'i";
            await notifyIncoming(
              "Guruh qo'ng'irog'i",
              `${callerName}: guruh qo'ng'irog'i boshlandi.`,
              { chatMode: "group", groupId: payload.groupId },
            );
            ShowCallNotif(callerName).catch(() => { });
            if (isNativeMobileRuntime) {
              await showMobileIncomingCallNotification(
                "Guruh qo'ng'irog'i",
                `${callerName} guruh qo'ng'irog'ini boshladi.`,
                callerName,
              );
            }
            return;
          }

          if (
            callStatusRef.current !== "in-call" ||
            callGroupIdRef.current !== payload.groupId ||
            !localCallStreamRef.current
          ) {
            return;
          }

          const existingPeer = groupPeerConnectionsRef.current.get(
            payload.fromUserId,
          );
          let peer = existingPeer;
          // Both sides made an offer at once: that of the smaller id stands, the other gives way.
          if (peer && isOffering(peer) && currentUserIdRef.current < payload.fromUserId) return;
          if (
            !peer ||
            isFromAnotherConnection(peer, payload.sdp) ||
            peer.connectionState === "closed" ||
            peer.connectionState === "failed" ||
            peer.iceConnectionState === "failed" ||
            peer.iceConnectionState === "disconnected"
          ) {
            peer = setupGroupPeerConnection(payload.fromUserId);
          } else if (peer.signalingState === "have-local-offer") {
            try {
              await peer.setLocalDescription({ type: "rollback" });
            } catch {
              peer = setupGroupPeerConnection(payload.fromUserId);
            }
          }

          await peer.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          groupRemoteDescriptionSetRef.current.set(payload.fromUserId, true);

          const buffered =
            groupRemoteIceCandidatesBufferRef.current.get(payload.fromUserId) ??
            [];
          groupRemoteIceCandidatesBufferRef.current.set(payload.fromUserId, []);
          for (const candidate of buffered) {
            await peer
              .addIceCandidate(new RTCIceCandidate(candidate))
              .catch(() => { });
          }

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          socketRef.current?.emit("group:call:answer", {
            groupId: payload.groupId,
            toUserId: payload.fromUserId,
            sdp: answer,
          });
        },
      );

      socket.on(
        "group:call:answer",
        async (payload: {
          groupId: string;
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          if (!payload?.fromUserId || !payload?.sdp) return;
          const peer = groupPeerConnectionsRef.current.get(payload.fromUserId);
          // An offer sent twice is answered twice; the first answer has done it.
          if (!peer || peer.signalingState !== "have-local-offer") return;
          await peer.setRemoteDescription(
            new RTCSessionDescription(payload.sdp),
          );
          groupRemoteDescriptionSetRef.current.set(payload.fromUserId, true);
          const buffered =
            groupRemoteIceCandidatesBufferRef.current.get(payload.fromUserId) ??
            [];
          groupRemoteIceCandidatesBufferRef.current.set(payload.fromUserId, []);
          for (const candidate of buffered) {
            await peer
              .addIceCandidate(new RTCIceCandidate(candidate))
              .catch(() => { });
          }
          setCallStatus("in-call");
          setCallMinimized(true);
        },
      );

      socket.on(
        "group:call:ice-candidate",
        async (payload: {
          groupId: string;
          fromUserId: string;
          candidate: RTCIceCandidateInit;
        }) => {
          if (!payload?.fromUserId || !payload?.candidate) return;
          const peer = groupPeerConnectionsRef.current.get(payload.fromUserId);
          // ⚠️ Even if peer not yet created (incoming during ringing), buffer the candidate.
          // It will be flushed once setRemoteDescription is called in acceptCall().
          if (
            !peer ||
            !groupRemoteDescriptionSetRef.current.get(payload.fromUserId)
          ) {
            const existing =
              groupRemoteIceCandidatesBufferRef.current.get(
                payload.fromUserId,
              ) ?? [];
            existing.push(payload.candidate);
            groupRemoteIceCandidatesBufferRef.current.set(
              payload.fromUserId,
              existing,
            );
            return;
          }
          await peer
            .addIceCandidate(new RTCIceCandidate(payload.candidate))
            .catch((err) => {
              console.warn("[WebRTC] group addIceCandidate failed:", err);
            });
        },
      );

      socket.on("group:call:end", (payload: { groupId: string }) => {
        if (!payload?.groupId) return;
        setGroupActiveCallUsers((prev) => {
          if (!(payload.groupId in prev)) return prev;
          const next = { ...prev };
          delete next[payload.groupId];
          return next;
        });

        if (payload.groupId !== callGroupIdRef.current) return;
        stopCall(true);
        toast("Guruh qo'ng'irog'i tugadi.");
      });

      // ── GROUP CALL PARTICIPANT TRACKING ──
      socket.on(
        "group:call:join",
        (payload: { groupId: string; userId: string }) => {
          if (
            !payload?.groupId ||
            !payload?.userId ||
            payload.groupId !== callGroupIdRef.current
          ) {
            if (!payload?.groupId || !payload?.userId) {
              return;
            }
          }

          setGroupActiveCallUsers((prev) => {
            const existing = new Set(prev[payload.groupId] ?? []);
            existing.add(payload.userId);
            return { ...prev, [payload.groupId]: [...existing] };
          });

          if (payload.groupId !== callGroupIdRef.current) {
            return;
          }
          setGroupCallParticipants((prev) => {
            if (prev.some((p) => p.userId === payload.userId)) return prev;
            return [...prev, { userId: payload.userId, speaking: false }];
          });

          if (
            payload.userId === currentUserIdRef.current ||
            callStatusRef.current !== "in-call" ||
            !localCallStreamRef.current
          ) {
            return;
          }

          const existingPeer = groupPeerConnectionsRef.current.get(
            payload.userId,
          );
          const isAlive =
            existingPeer &&
            !["closed", "failed", "disconnected"].includes(existingPeer.connectionState);
          // Already talking, or connecting after the answer that came just before this.
          if (isAlive && existingPeer.remoteDescription) return;
          if (isAlive && existingPeer.localDescription) {
            // Joined without answering the first offer, or the answer is still on its way.
            socketRef.current?.emit("group:call:offer", {
              groupId: payload.groupId,
              toUserId: payload.userId,
              sdp: existingPeer.localDescription,
            });
            return;
          }
          if (existingPeer) {
            removeGroupPeerConnection(payload.userId);
          }

          void (async () => {
            try {
              const peer = setupGroupPeerConnection(payload.userId);
              const offer = await peer.createOffer();
              await peer.setLocalDescription(offer);
              socketRef.current?.emit("group:call:offer", {
                groupId: payload.groupId,
                toUserId: payload.userId,
                sdp: offer,
              });
            } catch (err) {
              console.warn("[WebRTC] group offer on join failed:", err);
            }
          })();
        },
      );

      socket.on(
        "group:call:leave",
        (payload: { groupId: string; userId: string }) => {
          if (!payload?.groupId || !payload?.userId) return;

          setGroupActiveCallUsers((prev) => {
            const existing = prev[payload.groupId] ?? [];
            if (existing.length === 0) return prev;
            const nextUsers = existing.filter((id) => id !== payload.userId);
            const next = { ...prev };
            if (nextUsers.length === 0) {
              delete next[payload.groupId];
            } else {
              next[payload.groupId] = nextUsers;
            }
            return next;
          });

          if (payload.groupId !== callGroupIdRef.current) return;
          removeGroupPeerConnection(payload.userId);
          setGroupCallParticipants((prev) =>
            prev.filter((p) => p.userId !== payload.userId),
          );
          if (groupPeerConnectionsRef.current.size === 0) {
            setCallStats((prev) => ({
              ...prev,
              upKbps: 0,
              downKbps: 0,
              rttMs: null,
              lossPct: null,
              isReconnecting: false,
            }));
          }
        },
      );

      socket.on(
        "group:call:speaking",
        (payload: { groupId: string; userId: string; speaking: boolean }) => {
          if (!payload?.groupId || payload.groupId !== callGroupIdRef.current)
            return;
          setGroupCallParticipants((prev) =>
            prev.map((p) =>
              p.userId === payload.userId
                ? { ...p, speaking: payload.speaking }
                : p,
            ),
          );

          // If speaking events arrive but we have no remote track for this user,
          // recover by re-negotiating a direct group peer link.
          if (
            payload.speaking &&
            payload.userId !== currentUserIdRef.current &&
            callStatusRef.current === "in-call" &&
            !!localCallStreamRef.current &&
            !groupRemoteAudioTracksRef.current.has(payload.userId)
          ) {
            const existingPeer = groupPeerConnectionsRef.current.get(
              payload.userId,
            );
            const state = existingPeer?.connectionState;
            const shouldReconnect =
              !existingPeer ||
              state === "failed" ||
              state === "closed" ||
              state === "disconnected";
            if (!shouldReconnect) {
              return;
            }

            if (existingPeer) {
              removeGroupPeerConnection(payload.userId);
            }

            void (async () => {
              try {
                const peer = setupGroupPeerConnection(payload.userId);
                const offer = await peer.createOffer();
                await peer.setLocalDescription(offer);
                socketRef.current?.emit("group:call:offer", {
                  groupId: payload.groupId,
                  toUserId: payload.userId,
                  sdp: offer,
                });
              } catch (err) {
                console.warn(
                  "[WebRTC] group offer on speaking recovery failed:",
                  err,
                );
              }
            })();
          }
        },
      );
    },
    [
      markGroupMessagesSeen,
      notifyIncoming,
      removeGroupPeerConnection,
      setupGroupPeerConnection,
      showMobileIncomingCallNotification,
      stopCall,
    ],
  );

  return {
    attachGroupHandlers,
  };
}
