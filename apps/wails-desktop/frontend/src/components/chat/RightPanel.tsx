import type React from "react";
import { Call, CloseCircle, Refresh2, Copy } from "iconsax-react";
import toast from "react-hot-toast";
import { API_URL } from "../../lib/api";
import {
  PublicUser,
  Group,
  GroupRole,
  CallStatus,
  ZeroTierNetwork,
  AutoAnswerConfig,
} from "../../types";
import {
  avatarTint,
  formatLastSeen,
  getInitialLetter,
  hasUsableAvatar,
} from "../../utils/formatters";
import { GroupPanel } from "./GroupPanel";

export interface RightPanelProps {
  isOpen: boolean;
  /** Sits in the layout beside the chat instead of sliding over it. */
  docked: boolean;
  onClose: () => void;
  chatMode: "user" | "group" | "saved";
  activeUser: PublicUser | null;
  activeGroup: Group | null;
  currentUser: PublicUser | null;
  users: PublicUser[];
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<
    React.SetStateAction<Record<string, true>>
  >;
  setLightboxUrl: (url: string | null) => void;
  setProfileViewUser: (user: PublicUser) => void;
  canManageGroupMembers: boolean;
  canAssignGroupAdmins: boolean;
  myGroupRole: GroupRole | null;
  setShowEditGroup: (val: boolean) => void;
  setShowAddGroupMembers: (val: boolean) => void;
  setAddMemberIds: React.Dispatch<React.SetStateAction<string[]>>;
  removeGroupAvatar: () => Promise<void>;
  handleGroupAvatarChange: (file: File) => Promise<void>;
  updateGroupMemberRole: (
    userId: string,
    role: "ADMIN" | "MEMBER",
  ) => Promise<void>;
  kickGroupMember: (userId: string) => Promise<void>;
  onCall: () => void;
  autoAnswerConfig: AutoAnswerConfig;
  onToggleAutoAnswer: (user: PublicUser) => void;
  callStatus: CallStatus;
  incomingCall: any;
  acceptCall: () => void;
  declineCall: () => void;
  myZeroTierNetworks?: ZeroTierNetwork[];
  onRefreshZeroTier?: () => void;
}

export function RightPanel(props: RightPanelProps) {
  const {
    isOpen,
    docked,
    onClose,
    chatMode,
    activeUser,
    activeGroup,
    currentUser,
    brokenAvatarIds,
    setBrokenAvatarIds,
    setLightboxUrl,
    onCall,
    autoAnswerConfig,
    onToggleAutoAnswer,
    callStatus,
    incomingCall,
    acceptCall,
    declineCall,
    myZeroTierNetworks,
    onRefreshZeroTier,
  } = props;

  const isFriendChat = chatMode === "user" && activeUser && activeUser.id !== currentUser?.id;
  const answersEveryone = autoAnswerConfig.enabled && autoAnswerConfig.mode === "all";
  const answersActive =
    answersEveryone ||
    (autoAnswerConfig.enabled &&
      Boolean(activeUser && autoAnswerConfig.selectedUserIds.includes(activeUser.id)));

  return (
    <>
      {isOpen && !docked && (
        <div
          className="sidebar-overlay right"
          onClick={onClose}
        />
      )}
      <aside className={`right-panel${isOpen ? " open" : ""}`} aria-label="Profile">
        {isOpen && !docked && (
          <button type="button" className="hdr-ic right-panel-close" onClick={onClose} aria-label="Close profile">
            <CloseCircle size={20} color="currentColor" variant="Linear" />
          </button>
        )}
        {chatMode === "user" && activeUser && (
          <div className="right-profile">
            {hasUsableAvatar(activeUser.avatarUrl) &&
            !brokenAvatarIds[activeUser.id] ? (
              <img
                src={`${API_URL}${activeUser.avatarUrl}`}
                alt="Avatar"
                className="right-profile-avatar-img clickable"
                onClick={() =>
                  setLightboxUrl(`${API_URL}${activeUser.avatarUrl}`)
                }
                onError={() =>
                  setBrokenAvatarIds((prev) => ({
                    ...prev,
                    [activeUser.id]: true,
                  }))
                }
              />
            ) : (
              <div className="right-profile-avatar" style={{ background: avatarTint(activeUser.id) }}>
                {getInitialLetter(activeUser.displayName)}
              </div>
            )}
            <h3>{activeUser.displayName}</h3>
            {activeUser.username && (
              <span className="right-profile-username">
                @{activeUser.username}
              </span>
            )}
            <small>
              {activeUser.isOnline ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#22c55e" }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: "#22c55e", display: "inline-block" }} />
                  Online
                </span>
              ) : (
                formatLastSeen(activeUser.lastSeenAt)
              )}
            </small>
            {activeUser.statusText && (
              <div
                style={{
                  fontSize: 12,
                  fontStyle: "italic",
                  marginTop: 6,
                  color: "var(--text)",
                  opacity: 0.85,
                }}
              >
                {activeUser.statusEmoji && `${activeUser.statusEmoji} `}
                "{activeUser.statusText}"
              </div>
            )}
          </div>
        )}

        {isFriendChat && (
          <button
            type="button"
            className="right-call-btn"
            onClick={onCall}
            disabled={callStatus !== "idle"}
          >
            <Call size={18} color="currentColor" variant="Linear" />
            Call
          </button>
        )}

        {/* ── ZEROTIER IP ── */}
        {isFriendChat && (
          <div className="right-section">
            <div className="right-section-head">
              <h4>ZeroTier IP</h4>
              {onRefreshZeroTier && (
                <button
                  type="button"
                  className="hdr-ic"
                  onClick={onRefreshZeroTier}
                  title="ZeroTier IP yangilash"
                  aria-label="ZeroTier IP yangilash"
                >
                  <Refresh2 size={16} color="currentColor" variant="Linear" />
                </button>
              )}
            </div>
            {activeUser.zerotierNetworks && activeUser.zerotierNetworks.length > 0 ? (
              activeUser.zerotierNetworks.map((net) => {
                const matchingMyNet = (myZeroTierNetworks || []).find(
                  (myNet) =>
                    (myNet.id &&
                      net.id &&
                      myNet.id.toLowerCase() === net.id.toLowerCase()) ||
                    (myNet.name &&
                      net.name &&
                      myNet.name.toLowerCase() === net.name.toLowerCase()),
                );
                const networkDisplayName =
                  net.name && net.name !== net.id
                    ? net.name
                    : matchingMyNet?.name && matchingMyNet.name !== matchingMyNet.id
                      ? matchingMyNet.name
                      : net.name || net.id || "ZeroTier";

                return (
                  <button
                    type="button"
                    key={net.id || net.ip}
                    className="zt-row"
                    disabled={!net.ip}
                    title={net.id ? `ID: ${net.id}` : undefined}
                    aria-label={net.ip ? `${net.ip} nusxalash` : undefined}
                    onClick={() => {
                      navigator.clipboard.writeText(net.ip ?? "");
                      toast.success(`${net.ip} nusxalandi!`);
                    }}
                  >
                    <span className="zt-text">
                      <code>{net.ip || "IP kutilmoqda..."}</code>
                      <small className={matchingMyNet ? "same" : undefined}>
                        {networkDisplayName}, {matchingMyNet ? "bir xil tarmoq" : "boshqa tarmoq"}
                      </small>
                    </span>
                    {net.ip && <Copy size={17} color="currentColor" variant="Linear" />}
                  </button>
                );
              })
            ) : (
              <p className="right-note">
                ZeroTier IP aniqlanmagan yoki do'stingiz hali ZeroTier tarmog'iga ulanmagan.
              </p>
            )}
          </div>
        )}

        {isFriendChat && (
          <div className="right-section">
            <button
              type="button"
              role="switch"
              aria-checked={answersActive}
              className="right-switch"
              data-auto-answer-trigger
              onClick={() => onToggleAutoAnswer(activeUser)}
            >
              <span>
                <strong>Avto-javob</strong>
                <small>
                  {answersEveryone
                    ? "Barcha qo'ng'iroqlarga yoqilgan"
                    : `${activeUser.displayName} qo'ng'iroq qilsa`}
                </small>
              </span>
              <i />
            </button>
          </div>
        )}

        {chatMode === "group" && activeGroup && <GroupPanel {...props} group={activeGroup} />}

        {callStatus === "ringing" && incomingCall && (
          <div className="right-section">
            <div className="incoming-call">
              <p style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Call size={16} color="#ffffff" variant="Linear" />
                Incoming call
              </p>
              <div className="call-buttons">
                <button className="accept-btn" onClick={acceptCall}>
                  Accept
                </button>
                <button className="decline-btn" onClick={declineCall}>
                  Decline
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
