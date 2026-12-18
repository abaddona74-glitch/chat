import React, { useRef } from "react";
import { Call, CloseCircle, Refresh2, Copy, Edit2, Camera, Trash } from "iconsax-react";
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
  normalizeFileUrl,
} from "../../utils/formatters";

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
    users,
    brokenAvatarIds,
    setBrokenAvatarIds,
    setLightboxUrl,
    setProfileViewUser,
    canManageGroupMembers,
    canAssignGroupAdmins,
    myGroupRole,
    setShowEditGroup,
    setShowAddGroupMembers,
    setAddMemberIds,
    removeGroupAvatar,
    handleGroupAvatarChange,
    updateGroupMemberRole,
    kickGroupMember,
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

  const groupAvatarInputRef = useRef<HTMLInputElement>(null);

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

        {chatMode === "group" && activeGroup && (
          <>
            <div className="right-profile">
              {activeGroup.avatarUrl ? (
                <img
                  src={normalizeFileUrl(activeGroup.avatarUrl) ?? ""}
                  alt="Group avatar"
                  className="right-profile-avatar-img clickable"
                  onClick={() => {
                    const imageUrl = normalizeFileUrl(activeGroup.avatarUrl);
                    if (imageUrl) setLightboxUrl(imageUrl);
                  }}
                />
              ) : (
                <div className="right-profile-avatar group-avatar">
                  {activeGroup.name.charAt(0).toUpperCase()}
                </div>
              )}
              <h3>{activeGroup.name}</h3>
              <small>
                {activeGroup._count?.members ??
                  activeGroup.members?.length ??
                  0}{" "}
                members
              </small>
            </div>
            {canManageGroupMembers && (
              <div className="right-section">
                <h4>Group management</h4>
                <button
                  className="action-btn"
                  onClick={() => setShowEditGroup(true)}
                >
                  <Edit2 size={15} color="currentColor" variant="Linear" style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Edit group name
                </button>
                <button
                  className="action-btn"
                  onClick={() => groupAvatarInputRef.current?.click()}
                >
                  <Camera size={15} color="currentColor" variant="Linear" style={{ verticalAlign: "middle", marginRight: 6 }} />
                  Change group photo
                </button>
                {activeGroup.avatarUrl && (
                  <button
                    className="action-btn"
                    onClick={() => {
                      void removeGroupAvatar();
                    }}
                  >
                    <Trash size={15} color="currentColor" variant="Linear" style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Remove group photo
                  </button>
                )}
                <input
                  ref={groupAvatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      void handleGroupAvatarChange(file);
                    }
                    event.target.value = "";
                  }}
                />
              </div>
            )}
            <div className="right-section">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 8,
                }}
              >
                <h4 style={{ margin: 0 }}>Members</h4>
                <button
                  className="btn-primary"
                  style={{ padding: "4px 12px", fontSize: 12, borderRadius: 6 }}
                  onClick={() => {
                    setShowAddGroupMembers(true);
                    setAddMemberIds([]);
                  }}
                  disabled={!canManageGroupMembers}
                >
                  + Add
                </button>
              </div>
              {activeGroup.members?.map((m) => {
                const memberUser = m.user ?? users.find((u) => u.id === m.userId);
                const avatarUrl = memberUser?.avatarUrl;
                const displayName = memberUser?.displayName ?? m.userId;
                const isAvatarBroken =
                  brokenAvatarIds[m.userId] ||
                  (memberUser?.id ? brokenAvatarIds[memberUser.id] : false);

                return (
                  <div
                    key={m.id}
                    className="group-member-row clickable"
                    onClick={() => {
                      if (memberUser) setProfileViewUser(memberUser);
                    }}
                  >
                    {hasUsableAvatar(avatarUrl) && !isAvatarBroken ? (
                      <img
                        src={normalizeFileUrl(avatarUrl)}
                        alt=""
                        className="group-member-avatar-img"
                        onError={() =>
                          setBrokenAvatarIds((prev) => ({
                            ...prev,
                            [m.userId]: true,
                            ...(memberUser?.id ? { [memberUser.id]: true } : {}),
                          }))
                        }
                      />
                    ) : (
                      <div
                        className="user-avatar"
                        style={{
                          background: avatarTint(m.userId),
                          width: 32,
                          height: 32,
                          fontSize: 13,
                          flexShrink: 0,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {getInitialLetter(displayName)}
                      </div>
                    )}
                    <span>{displayName}</span>
                    {m.role === "OWNER" && (
                      <small className="badge-owner">Owner</small>
                    )}
                    {m.role === "ADMIN" && (
                      <small className="badge-on">Admin</small>
                    )}
                    {m.role === "MEMBER" && (
                      <small className="badge-member">Member</small>
                    )}
                    {(canAssignGroupAdmins || canManageGroupMembers) &&
                      currentUser?.id !== m.userId && (
                        <div
                          className="group-member-actions"
                          onClick={(event) => event.stopPropagation()}
                        >
                          {canAssignGroupAdmins && m.role !== "OWNER" && (
                            <button
                              className="member-action-btn"
                              onClick={() =>
                                void updateGroupMemberRole(
                                  m.userId,
                                  m.role === "ADMIN" ? "MEMBER" : "ADMIN",
                                )
                              }
                            >
                              {m.role === "ADMIN" ? "Revoke admin" : "Make admin"}
                            </button>
                          )}
                          {((myGroupRole === "OWNER" && m.role !== "OWNER") ||
                            (myGroupRole === "ADMIN" && m.role === "MEMBER")) && (
                            <button
                              className="member-action-btn danger"
                              onClick={() => void kickGroupMember(m.userId)}
                            >
                              Kick
                            </button>
                          )}
                        </div>
                      )}
                  </div>
                );
              })}
            </div>
          </>
        )}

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
