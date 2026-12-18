import { Call, CallSlash, Setting4, Flash, SidebarRight } from "iconsax-react";
import { MutableRefObject, Dispatch, SetStateAction, RefObject } from "react";
import toast from "react-hot-toast";
import { Socket } from "socket.io-client";
import { IncomingCallPayload } from "../../lib/callEvents";
import { PublicUser, CallStatus, ChatMode, Group, AutoAnswerConfig } from "../../types";

type CallActionsProps = {
  activeUser: PublicUser | null;
  incomingCall: IncomingCallPayload | null;
  acceptCall: (directCallPayload?: any) => Promise<void>;
  declineCall: () => void;
  callStatus: CallStatus;
  chatMode: ChatMode;
  selectedUserId: string;
  currentUser: PublicUser;
  startCall: (overridePeerId?: string | undefined, isUpdateResume?: boolean | undefined) => Promise<void>;
  activeGroup: Group | null;
  joinableActiveGroupUserIds: string[];
  socketRef: MutableRefObject<Socket | null>;
  selectedGroupId: string;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  callGroupIdRef: MutableRefObject<string | null>;
  setCallMicMuted: Dispatch<SetStateAction<boolean>>;
  getCallMicStream: () => Promise<MediaStream>;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  setGroupCallParticipants: Dispatch<SetStateAction<{ userId: string; speaking: boolean; }[]>>;
  setGroupActiveCallUsers: Dispatch<SetStateAction<Record<string, string[]>>>;
  startVAD: (stream: MediaStream, groupId: string) => void;
  setCallPeerId: Dispatch<SetStateAction<string | null>>;
  setCallStatus: Dispatch<SetStateAction<CallStatus>>;
  setCallMinimized: Dispatch<SetStateAction<boolean>>;
  setupGroupPeerConnection: (targetUserId: string) => RTCPeerConnection;
  stopCall: (keepRemoteState?: boolean, keepPersistentState?: boolean) => void;
  deviceSettingsBtnRef: RefObject<HTMLButtonElement>;
  showDeviceSettings: boolean;
  enumerateAudioDevices: () => Promise<void>;
  setIsAutoAnswerModalOpen: Dispatch<SetStateAction<boolean>>;
  setShowDeviceSettings: Dispatch<SetStateAction<boolean>>;
  setAutoAnswerAnchor: Dispatch<SetStateAction<{ top: number; right: number; } | null>>;
  autoAnswerConfig: AutoAnswerConfig;
  hasPanelTarget: boolean;
  isMobileViewport: boolean;
  rightOpen: boolean;
  setRightOpen: (open: boolean) => void;
};

export function CallActions({
  activeUser,
  incomingCall,
  acceptCall,
  declineCall,
  callStatus,
  chatMode,
  selectedUserId,
  currentUser,
  startCall,
  activeGroup,
  joinableActiveGroupUserIds,
  socketRef,
  selectedGroupId,
  remoteAudioRef,
  callGroupIdRef,
  setCallMicMuted,
  getCallMicStream,
  applyRNNoiseFilter,
  localCallStreamRef,
  setGroupCallParticipants,
  setGroupActiveCallUsers,
  startVAD,
  setCallPeerId,
  setCallStatus,
  setCallMinimized,
  setupGroupPeerConnection,
  stopCall,
  deviceSettingsBtnRef,
  showDeviceSettings,
  enumerateAudioDevices,
  setIsAutoAnswerModalOpen,
  setShowDeviceSettings,
  setAutoAnswerAnchor,
  autoAnswerConfig,
  hasPanelTarget,
  isMobileViewport,
  rightOpen,
  setRightOpen,
}: CallActionsProps) {
  return (
    <div className="call-actions">
      {activeUser && activeUser.clientType && (
        <span
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            marginRight: 4,
            opacity: 0.6,
          }}
        >
          {activeUser.clientType === "web"
            ? "web"
            : `v${activeUser.clientVersion || "?"}`}
        </span>
      )}
      {incomingCall ? (
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button
            className="btn-call-header-accept"
            style={{
              background: "#16a34a",
              color: "#ffffff",
              fontWeight: 700,
              borderRadius: 8,
              padding: "6px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              border: "none",
              cursor: "pointer",
              boxShadow: "0 0 12px rgba(22, 163, 74, 0.7)"
            }}
            onClick={() => void acceptCall()}
          >
            <Call size={16} color="#ffffff" variant="Bold" />
            <span>Accept</span>
          </button>
          <button
            className="btn-call-header-decline"
            style={{
              background: "#dc2626",
              color: "#ffffff",
              fontWeight: 700,
              borderRadius: 8,
              padding: "6px 12px",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              border: "none",
              cursor: "pointer"
            }}
            onClick={() => declineCall()}
          >
            <CallSlash size={16} color="#ffffff" variant="Bold" />
            <span>Deny</span>
          </button>
        </div>
      ) : (
        callStatus === "idle" &&
        chatMode === "user" &&
        selectedUserId !== currentUser.id && (
          <button
            className="hdr-ic"
            disabled={!activeUser}
            onClick={() => startCall()}
            title="Call"
            aria-label="Call"
          >
            <Call size={20} color="currentColor" variant="Linear" />
          </button>
        )
      )}
      {callStatus === "idle" && chatMode === "group" && activeGroup && (
        <button
          className={joinableActiveGroupUserIds.length > 0 ? "header-call-btn" : "hdr-ic"}
          title={joinableActiveGroupUserIds.length > 0 ? "Join" : "Group Call"}
          aria-label={joinableActiveGroupUserIds.length > 0 ? "Join" : "Group Call"}
          onClick={async () => {
            if (!socketRef.current || !selectedGroupId) return;
            try {
              // In group calls, individual audio elements are created per participant.
              // remoteAudioRef remains inactive to avoid double playback.
              const audioEl = remoteAudioRef.current;
              if (audioEl) {
                audioEl.srcObject = null;
                audioEl.muted = true;
                try {
                  audioEl.pause();
                } catch { }
              }

              callGroupIdRef.current = selectedGroupId;
              setCallMicMuted(false);
              let rawStream = await getCallMicStream();
              rawStream = await applyRNNoiseFilter(rawStream);
              localCallStreamRef.current = rawStream;

              socketRef.current.emit("group:call:join", {
                groupId: selectedGroupId,
              });
              setGroupCallParticipants([
                { userId: currentUser.id, speaking: false },
              ]);
              setGroupActiveCallUsers((prev) => {
                const existing = new Set(prev[selectedGroupId] ?? []);
                existing.add(currentUser.id);
                return { ...prev, [selectedGroupId]: [...existing] };
              });
              startVAD(rawStream, selectedGroupId);
              setCallPeerId(selectedGroupId);
              setCallStatus("in-call");
              setCallMinimized(true);

              const activeTargetIds = joinableActiveGroupUserIds;
              const fallbackMemberIds = (activeGroup.members ?? [])
                .map((member) => member.userId)
                .filter((memberId) => memberId !== currentUser.id);
              const isJoiningExisting = activeTargetIds.length > 0;
              const memberIds = isJoiningExisting
                ? activeTargetIds
                : fallbackMemberIds;

              for (const memberId of memberIds) {
                // If starting new call, ring all members.
                // If joining existing call, only initiate offer if my ID < target ID to avoid glare.
                if (!isJoiningExisting || currentUser.id < memberId) {
                  const peer = setupGroupPeerConnection(memberId);
                  const offer = await peer.createOffer();
                  await peer.setLocalDescription(offer);
                  socketRef.current.emit("group:call:offer", {
                    groupId: selectedGroupId,
                    toUserId: memberId,
                    sdp: offer,
                  });
                }
              }
            } catch (err) {
              console.error("Group call start error:", err);
              toast.error("Group callni boshlab bo'lmadi.");
              stopCall(true);
            }
          }}
        >
          <Call size={20} color="currentColor" variant="Linear" />
          {joinableActiveGroupUserIds.length > 0 && <span>Join</span>}
        </button>
      )}
      {callStatus !== "idle" && (
        <button
          className="end-call-btn"
          onClick={() => {
            stopCall(false);
          }}
        >
          End call ({callStatus})
        </button>
      )}
      <button
        ref={deviceSettingsBtnRef}
        className="hdr-ic"
        onClick={() => {
          if (!showDeviceSettings) {
            void enumerateAudioDevices();
            setIsAutoAnswerModalOpen(false);
          }
          setShowDeviceSettings((prev) => !prev);
        }}
        title="Ovoz sozlamalari (Audio Settings)"
        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}
      >
        <Setting4 size="20" variant="Linear" color="currentColor" />
      </button>
      <button
        className="hdr-ic"
        data-auto-answer-trigger
        onClick={(e) => {
          // Open from the same corner as the audio panel (header top-right).
          const header = (e.currentTarget as HTMLElement).closest("header");
          if (header) {
            const r = header.getBoundingClientRect();
            // Keep the 400px panel fully on screen.
            const right = Math.min(
              window.innerWidth - r.right + 8,
              Math.max(8, window.innerWidth - 408),
            );
            setAutoAnswerAnchor({ top: r.top + 50, right });
          } else {
            setAutoAnswerAnchor(null);
          }
          setShowDeviceSettings(false);
          setIsAutoAnswerModalOpen((prev) => !prev);
        }}
        title={
          autoAnswerConfig.enabled
            ? `Avto-javobgich FAOL (${autoAnswerConfig.voice === "uz-UZ-SardorNeural"
              ? "Sardor"
              : "Madina"
            } ovozi)`
            : "Avto-javobgich (Kutish rejimi)"
        }
      >
        <Flash size="20" variant="Linear" color="currentColor" />
        {autoAnswerConfig.enabled && <span className="hdr-ic-dot" />}
      </button>
      {hasPanelTarget && !isMobileViewport && (
        <button
          className={`hdr-ic${rightOpen ? " on" : ""}`}
          onClick={() => setRightOpen(!rightOpen)}
          title="Profile"
          aria-label="Profile"
          aria-pressed={rightOpen}
        >
          <SidebarRight size="20" variant="Linear" color="currentColor" />
        </button>
      )}
    </div>
  );
}
