import React, {
  MutableRefObject,
  RefObject,
  useState,
  useEffect,
  useRef,
} from "react";
import {
  Call,
  CallSlash,
  CloseCircle,
  Microphone,
  MicrophoneSlash, Screenmirroring,
  Warning2,
  Maximize4,
  DocumentText,
  VolumeHigh,
  RecordCircle,
  Subtitle
} from "iconsax-react";
import { MicSendIndicator } from "./MicSendIndicator";
import { isWailsRuntime } from "../../platform/bridge";
import { CallStage } from "./CallStage";
import { ScreenRatePicker } from "./ScreenRatePicker";
import type { ScreenRate } from "../../lib/screenShare";
import { CallStatus, PublicUser } from "../../types";
import {
  formatCallDuration,
  getInitialLetter,
  normalizeFileUrl,
} from "../../utils/formatters";

export interface CallCaptionItem {
  speakerId: string;
  speakerName: string;
  text: string;
  isFinal: boolean;
  timestamp: number;
}

export interface CallStatsInfo {
  upKbps: number;
  downKbps: number;
  rttMs: number | null;
  lossPct: number | null;
  durationSec: number;
  jitterMs: number | null;
  codec: string | null;
  iceState: string;
  connState: string;
  bytesSentTotal: number;
  bytesRecvTotal: number;
  isReconnecting: boolean;
  reconnectCountdown?: number | null;
  peerReconnecting?: boolean;
}

export interface CallEventLog {
  t: number;
  msg: string;
  level: "info" | "warn" | "ok" | "err";
}

/** Keeps the draggable call window below the desktop title bar (34px). */
const MIN_WIDGET_Y = isWailsRuntime ? 44 : 10;

function formatCountdown(sec: number | null | undefined): string {
  if (sec == null) return "";
  if (sec >= 60) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `(${m}m ${s < 10 ? "0" : ""}${s}s)`;
  }
  return `(${sec}s)`;
}

function StreamVideo({
  stream,
  muted,
  style,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  style: React.CSSProperties;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream && el.paused) {
      el.play().catch(() => {});
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      style={style}
    />
  );
}

interface CallOverlayProps {
  callStatus: CallStatus;
  callMinimized: boolean;
  setCallMinimized: (v: boolean) => void;
  isMobileViewport: boolean;
  sidebarWidth: number;
  rightPanelOpen?: boolean;
  callStats: CallStatsInfo;
  isSocketConnected: boolean;
  networkOnline: boolean;
  callGroupId: string | null;
  groupCallParticipants: { userId: string; speaking: boolean }[];
  callMicMuted: boolean;
  toggleCallMicMute: () => void;
  stopCall: (keepRemoteState?: boolean) => void;
  callEvents: CallEventLog[];
  currentUser: PublicUser | null;
  users: PublicUser[];
  micVolume: number;
  setMicVolume: (v: number) => void;
  participantVolumes: Record<string, number>;
  setParticipantVolumes: React.Dispatch<
    React.SetStateAction<Record<string, number>>
  >;
  participantLatencyMs: Record<string, number>;
  brokenAvatarIds: Record<string, true>;
  setBrokenAvatarIds: React.Dispatch<
    React.SetStateAction<Record<string, true>>
  >;
  micGainNodeRef: MutableRefObject<GainNode | null>;
  groupAudioNodesRef: MutableRefObject<
    Map<
      string,
      {
        source: MediaStreamAudioSourceNode;
        gain: GainNode;
        stream: MediaStream;
        track: MediaStreamTrack;
      }
    >
  >;
  groupAudioContextRef: MutableRefObject<AudioContext | null>;
  remoteVideoRef: RefObject<HTMLVideoElement>;
  localVideoRef: RefObject<HTMLVideoElement>;
  localScreenStreamRef: MutableRefObject<MediaStream | null>;
  isScreenSharing: boolean;
  isRemoteScreenSharing: boolean;
  toggleScreenShare: () => void;
  screenRate: ScreenRate;
  onScreenRateChange: (rate: ScreenRate) => void;
  readScreenFps: () => Promise<number | null>;
  screenFullscreen: boolean;
  setScreenFullscreen: (v: boolean) => void;
  localScreenFullscreen: boolean;
  setLocalScreenFullscreen: (v: boolean) => void;
  forceReconnect?: () => void;
  isRecordingCall?: boolean;
  callRecordDurationSec?: number;
  toggleCallRecording?: () => void;
  captionsEnabled?: boolean;
  setCaptionsEnabled?: (v: boolean) => void;
  captionLang?: "uz-UZ" | "ru-RU" | "en-US";
  setCaptionLang?: (lang: "uz-UZ" | "ru-RU" | "en-US") => void;
  activeCaptions?: CallCaptionItem[];
  /** Outgoing (post-filter) mic stream, for the "your voice is going out" wave. */
  micStreamRef?: MutableRefObject<MediaStream | null>;
  micDeviceLabel?: string;
  /** Other side of a 1:1 call. */
  callPeerId?: string | null;
  /** Remote audio of a 1:1 call, used to show when the other side is talking. */
  getRemoteStream?: () => MediaStream | null;
}

export function CallOverlay({
  micStreamRef,
  micDeviceLabel = "Standart mikrofon",
  callPeerId = null,
  getRemoteStream,
  callStatus,
  callMinimized,
  setCallMinimized,
  isMobileViewport,
  sidebarWidth,
  rightPanelOpen = false,
  callStats,
  isSocketConnected,
  networkOnline,
  callGroupId,
  groupCallParticipants,
  callMicMuted,
  toggleCallMicMute,
  stopCall,
  isRecordingCall,
  callRecordDurationSec,
  toggleCallRecording,
  captionsEnabled = false,
  setCaptionsEnabled,
  captionLang = "uz-UZ",
  setCaptionLang,
  activeCaptions = [],
  callEvents,
  currentUser,
  users,
  micVolume,
  setMicVolume,
  participantVolumes,
  setParticipantVolumes,
  participantLatencyMs,
  brokenAvatarIds,
  setBrokenAvatarIds,
  micGainNodeRef,
  groupAudioNodesRef,
  groupAudioContextRef,
  remoteVideoRef,
  localVideoRef,
  localScreenStreamRef,
  isScreenSharing,
  isRemoteScreenSharing,
  toggleScreenShare,
  screenRate,
  onScreenRateChange,
  readScreenFps,
  screenFullscreen,
  setScreenFullscreen,
  localScreenFullscreen,
  setLocalScreenFullscreen,
  forceReconnect,
}: CallOverlayProps) {
  // ── CALL WIDGET DRAG & POSITION (Remembers last position) ──
  const [widgetPos, setWidgetPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem("call_widget_position");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          const maxX = Math.max(10, window.innerWidth - 360);
          const maxY = Math.max(10, window.innerHeight - 200);
          return {
            x: Math.max(10, Math.min(maxX, parsed.x)),
            y: Math.max(MIN_WIDGET_Y, Math.min(maxY, parsed.y)),
          };
        }
      }
    } catch { }
    return null;
  });

  const overlayRef = useRef<HTMLDivElement>(null);
  /** Last group participant who spoke, so the stage doesn't jump back when they pause. */
  const lastSpeakerRef = useRef<string | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0, widgetX: 0, widgetY: 0 });

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;

    const overlay = overlayRef.current;
    if (!overlay) return;
    const rect = overlay.getBoundingClientRect();

    isDraggingRef.current = true;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      widgetX: rect.left,
      widgetY: rect.top,
    };

    const handleMouseMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = ev.clientX - dragStartRef.current.x;
      const dy = ev.clientY - dragStartRef.current.y;
      const overlayEl = overlayRef.current;
      const currentWidth = overlayEl?.offsetWidth || 340;
      const currentHeight = overlayEl?.offsetHeight || 250;

      const maxX = Math.max(10, window.innerWidth - currentWidth - 10);
      const maxY = Math.max(10, window.innerHeight - currentHeight - 10);

      const nextX = Math.max(10, Math.min(maxX, dragStartRef.current.widgetX + dx));
      const nextY = Math.max(MIN_WIDGET_Y, Math.min(maxY, dragStartRef.current.widgetY + dy));

      setWidgetPos({ x: nextX, y: nextY });
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  useEffect(() => {
    if (widgetPos) {
      try {
        localStorage.setItem("call_widget_position", JSON.stringify(widgetPos));
      } catch { }
    }
  }, [widgetPos]);

  useEffect(() => {
    const handleResize = () => {
      setWidgetPos((prev) => {
        if (!prev) return null;
        const maxX = Math.max(10, window.innerWidth - 360);
        const maxY = Math.max(10, window.innerHeight - 200);
        return {
          x: Math.max(10, Math.min(maxX, prev.x)),
          y: Math.max(MIN_WIDGET_Y, Math.min(maxY, prev.y)),
        };
      });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (callStatus !== "in-call") {
    return null;
  }

  const hasVideo = isScreenSharing || isRemoteScreenSharing;

  const isCallFailed =
    callStats.iceState === "failed" || callStats.connState === "failed";
  const isCallDegraded =
    !isCallFailed &&
    (callStats.isReconnecting ||
      callStats.iceState === "disconnected" ||
      callStats.connState === "disconnected" ||
      !isSocketConnected ||
      !networkOnline);
  const statusColor = isCallFailed
    ? "#f44336"
    : isCallDegraded
      ? "#ff9800"
      : "#4caf50";

  // ── STAGE: who is shown big in the middle ──
  const findUser = (id: string | null | undefined) =>
    id ? (id === currentUser?.id ? currentUser ?? undefined : users.find((u) => u.id === id)) : undefined;
  const isGroupStage = Boolean(callGroupId) && groupCallParticipants.length > 0;
  let stageFocusId: string | null = null;
  let stageFocusSpeaking = false;
  let stageOthers: PublicUser[] = [];
  if (isGroupStage) {
    const remote = groupCallParticipants.filter((p) => p.userId !== currentUser?.id);
    const talking = remote.find((p) => p.speaking);
    if (talking) lastSpeakerRef.current = talking.userId;
    const remembered = remote.find((p) => p.userId === lastSpeakerRef.current);
    const focus = talking ?? remembered ?? remote[0];
    stageFocusId = focus?.userId ?? null;
    stageFocusSpeaking = Boolean(focus?.speaking);
    stageOthers = groupCallParticipants
      .filter((p) => p.userId !== stageFocusId)
      .map((p) => findUser(p.userId))
      .filter((u): u is PublicUser => Boolean(u));
  } else {
    stageFocusId = callPeerId;
  }
  const stageStatus = isCallFailed
    ? { text: "Aloqa uzildi", tone: "err" as const }
    : callStats.peerReconnecting
      ? { text: "Suhbatdosh qayta ulanmoqda…", tone: "warn" as const }
      : isCallDegraded
        ? { text: "Qayta ulanmoqda…", tone: "warn" as const }
        : null;

  const isWideForRightClearance =
    typeof window !== "undefined" ? window.innerWidth >= 700 : true;
  const defaultRightOffset =
    !isMobileViewport && rightPanelOpen && isWideForRightClearance ? 320 : 20;

  return (
    <>
      {/* Minimized call strip: centred over the chat, drops details when the chat is narrow */}
      {callMinimized && (
        <div
          className="call-strip-area"
          style={{ left: isMobileViewport ? 8 : sidebarWidth + 12 }}
        >
        <div className="call-strip">
          <Call size={16} color="var(--primary, #38bdf8)" variant="Linear" />
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: statusColor,
              animation: "pulse 1.5s infinite",
            }}
          />
          <span
            style={{
              fontSize: 12,
              color: "var(--text)",
              fontFamily: "monospace",
              fontWeight: 600,
            }}
          >
            {formatCallDuration(callStats.durationSec)}
          </span>
          {isCallFailed ? (
            <span
              className="call-strip-status"
              style={{
                fontSize: 11,
                color: "#f44336",
                fontWeight: 600,
              }}
            >
              Aloqa uzildi
            </span>
          ) : isCallDegraded ? (
            <span
              className="call-strip-status"
              style={{
                fontSize: 11,
                color: "#ff9800",
                fontWeight: 600,
              }}
            >
              {callStats.peerReconnecting ? "Suhbatdosh qayta ulanmoqda" : "Qayta ulanmoqda"}
              {callStats.reconnectCountdown != null ? ` ${formatCountdown(callStats.reconnectCountdown)}` : "..."}
            </span>
          ) : (
            <span
              className="call-strip-net"
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                fontFamily: "monospace",
              }}
            >
              ⬆{callStats.upKbps.toFixed(0)}/⬇{callStats.downKbps.toFixed(0)}{" "}
              kbps{callStats.rttMs != null ? ` · ${callStats.rttMs}ms` : ""}
            </span>
          )}
          {micStreamRef && (
            <MicSendIndicator
              getStream={() => micStreamRef.current}
              muted={callMicMuted}
              deviceLabel={micDeviceLabel}
              compact
            />
          )}
          {callGroupId && groupCallParticipants.length > 0 && (
            <span className="call-strip-count" style={{ fontSize: 11, color: "var(--text-muted)" }}>
              {groupCallParticipants.length} kishi
              {groupCallParticipants.some((p) => p.speaking) && " • 🎤"}
            </span>
          )}
          <button
            style={{
              padding: "4px 10px",
              background: "var(--primary)",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
            onClick={() => setCallMinimized(false)}
          >
            Open
          </button>
          <button
            style={{
              padding: "4px 10px",
              background: callMicMuted
                ? "var(--danger)"
                : "var(--panel-hover)",
              color: callMicMuted ? "#fff" : "var(--text)",
              border: "1px solid var(--line)",
              borderRadius: 6,
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
            onClick={toggleCallMicMute}
            title={callMicMuted ? "Mikrofonni yoqish (Unmute mic)" : "Mikrofonni o'chirish (Mute mic)"}
          >
            {callMicMuted ? (
              <MicrophoneSlash size="14" variant="Bold" color="#fff" />
            ) : (
              <Microphone size="14" variant="Linear" color="currentColor" />
            )}
            <span className="call-strip-label">{callMicMuted ? "Unmute" : "Mute"}</span>
          </button>
          {toggleCallRecording && (
            <button
              style={{
                padding: "4px 10px",
                background: isRecordingCall
                  ? "rgba(239, 68, 68, 0.25)"
                  : "var(--panel-hover)",
                color: isRecordingCall ? "#ef4444" : "var(--text)",
                border: isRecordingCall
                  ? "1px solid #ef4444"
                  : "1px solid var(--line)",
                borderRadius: 6,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 12,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
              onClick={(e) => {
                e.stopPropagation();
                toggleCallRecording();
              }}
              title={
                isRecordingCall
                  ? "Yozuvni to'xtatish va saqlash"
                  : "Suhbatni yozib olish (Record call)"
              }
            >
              <RecordCircle
                size="14"
                variant={isRecordingCall ? "Bold" : "Linear"}
                color={isRecordingCall ? "#ef4444" : "currentColor"}
              />
              {isRecordingCall
                ? formatCallDuration(callRecordDurationSec || 0)
                : <span className="call-strip-label">REC</span>}
            </button>
          )}
          {setCaptionsEnabled && (
            <button
              style={{
                padding: "4px 8px",
                background: captionsEnabled
                  ? "rgba(59, 130, 246, 0.25)"
                  : "var(--panel-hover)",
                color: captionsEnabled ? "#60a5fa" : "var(--text)",
                border: captionsEnabled
                  ? "1px solid #3b82f6"
                  : "1px solid var(--line)",
                borderRadius: 6,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 12,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
              onClick={(e) => {
                e.stopPropagation();
                setCaptionsEnabled(!captionsEnabled);
              }}
              title={captionsEnabled ? "Subtitrlarni o'chirish" : "Jonli subtitr (CC)"}
            >
              <Subtitle
                size="14"
                variant={captionsEnabled ? "Bold" : "Linear"}
                color={captionsEnabled ? "#60a5fa" : "currentColor"}
              />
              <span className="call-strip-label">CC</span>
            </button>
          )}
          <button
            style={{
              padding: "4px 10px",
              background: "var(--danger)",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
            }}
            onClick={(e) => {
              e.stopPropagation();
              stopCall(false);
            }}
          >
            <CallSlash size="14" variant="Bold" color="#fff" />
            End
          </button>
        </div>
        </div>
      )}

      {/* Full call overlay - moveable & remembers position */}
      <div
        ref={overlayRef}
        className="in-call-overlay"
        style={{
          position: "fixed",
          left: widgetPos ? `${widgetPos.x}px` : undefined,
          top: widgetPos ? `${widgetPos.y}px` : undefined,
          bottom: widgetPos ? undefined : 20,
          right: widgetPos ? undefined : defaultRightOffset,
          width: "min(350px, calc(100vw - 24px))",
          maxWidth: "calc(100vw - 24px)",
          maxHeight: "calc(100vh - 32px)",
          overflowY: "auto",
          background: "var(--bg-card, var(--panel, #1b2636))",
          isolation: "isolate",
          borderRadius: 16,
          padding: 16,
          border: "1px solid var(--border, var(--line, rgba(255,255,255,0.14)))",
          zIndex: 9999,
          display: callMinimized ? "none" : "flex",
          flexDirection: "column",
          gap: 12,
          boxShadow: "0 16px 44px rgba(0,0,0,0.58), 0 0 0 1px rgba(255,255,255,0.08)",
        }}
      >
        <div
          onMouseDown={handleHeaderMouseDown}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            cursor: "grab",
            padding: "2px 0",
            userSelect: "none",
          }}
          title="Ushlab surish mumkin (Drag to move)"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span style={{ opacity: 0.45, cursor: "grab", fontSize: 13, userSelect: "none", flexShrink: 0 }}>⠿</span>
            <strong
              style={{
                color: "var(--text)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              Call in progress
            </strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <span style={{ color: "var(--primary)", fontSize: 13 }}>
              {formatCallDuration(callStats.durationSec)}
            </span>
            {isRecordingCall && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "2px 8px",
                  borderRadius: 12,
                  background: "rgba(239, 68, 68, 0.2)",
                  color: "#ef4444",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.5px",
                }}
                title="Suhbat yozilmoqda"
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#ef4444",
                    boxShadow: "0 0 6px #ef4444",
                  }}
                />
                REC {formatCallDuration(callRecordDurationSec || 0)}
              </span>
            )}
            <button
              onClick={() => setCallMinimized(true)}
              style={{
                background: "none",
                border: "none",
                color: "var(--text-muted)",
                cursor: "pointer",
                padding: "2px",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Close"
            >
              <CloseCircle size="18" variant="Linear" color="currentColor" />
            </button>
          </div>
        </div>

        <CallStage
          focusUser={findUser(stageFocusId)}
          focusSpeaking={stageFocusSpeaking}
          getFocusStream={isGroupStage ? undefined : getRemoteStream}
          others={stageOthers}
          statusText={stageStatus?.text}
          statusTone={stageStatus?.tone}
          brokenAvatarIds={brokenAvatarIds}
          onAvatarError={(id) => setBrokenAvatarIds((prev) => ({ ...prev, [id]: true }))}
        />

        {/* ── CALL STATS BAR ── */}
        <details className="call-stats-details">
          <summary>
            <span>Tarmoq</span>
            <span className="call-stats-summary-dot" style={{ background: statusColor }} />
            <span>
              ⬆ {callStats.upKbps.toFixed(0)} · ⬇ {callStats.downKbps.toFixed(0)} kbps
              {callStats.rttMs != null ? ` · ${callStats.rttMs} ms` : ""}
            </span>
          </summary>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 4,
            padding: "6px 8px",
            background: "rgba(0,0,0,0.15)",
            borderRadius: 6,
            fontSize: 11,
            color: "var(--text-muted)",
            fontFamily: "monospace",
          }}
        >
          <span>⬆ {callStats.upKbps.toFixed(1)} kbps</span>
          <span>⬇ {callStats.downKbps.toFixed(1)} kbps</span>
          <span>
            RTT: {callStats.rttMs != null ? `${callStats.rttMs} ms` : "--"}
          </span>
          <span>
            Loss:{" "}
            {callStats.lossPct != null
              ? `${callStats.lossPct.toFixed(2)}%`
              : "--"}
          </span>
          <span>
            Jitter:{" "}
            {callStats.jitterMs != null ? `${callStats.jitterMs} ms` : "--"}
          </span>
          <span>Codec: {callStats.codec ?? "--"}</span>
          <span
            style={{
              color:
                callStats.iceState === "connected" ||
                  callStats.iceState === "completed"
                  ? "#4caf50"
                  : callStats.iceState === "failed"
                    ? "#f44336"
                    : "#ff9800",
            }}
          >
            ICE: {callStats.iceState}
          </span>
          <span
            style={{
              color:
                callStats.connState === "connected"
                  ? "#4caf50"
                  : callStats.connState === "failed"
                    ? "#f44336"
                    : "#ff9800",
            }}
          >
            Conn: {callStats.connState}
          </span>
        </div>
        </details>
        {callStats.bytesSentTotal === 0 && callStats.durationSec > 5 && (
          <div
            style={{
              padding: "6px 8px",
              background: "rgba(244,67,54,0.12)",
              border: "1px solid rgba(244,67,54,0.3)",
              borderRadius: 6,
              fontSize: 11,
              color: "#f44336",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Warning2 size="14" variant="Linear" color="#f44336" />
            <span>Hech qanday audio jo'natilmayapti (mikrofon yoki tarmoq muammosi)</span>
          </div>
        )}
        {(callStats.iceState === "failed" ||
          callStats.connState === "failed") && (
            <div
              style={{
                padding: "6px 8px",
                background: "rgba(244,67,54,0.12)",
                border: "1px solid rgba(244,67,54,0.3)",
                borderRadius: 6,
                fontSize: 11,
                color: "#f44336",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Warning2 size="14" variant="Linear" color="#f44336" />
              <span>Tarmoq uzildi (ICE/Conn failed — TURN yoki tarmoq muammosi)</span>
              {forceReconnect && (
                <button
                  type="button"
                  onClick={forceReconnect}
                  style={{
                    background: "rgba(244,67,54,0.25)",
                    border: "1px solid rgba(244,67,54,0.6)",
                    borderRadius: 4,
                    color: "#fff",
                    padding: "2px 8px",
                    fontSize: 11,
                    cursor: "pointer",
                    marginLeft: 6,
                    fontWeight: 600,
                  }}
                >
                  Qayta ulanish
                </button>
              )}
            </div>
          )}
        {!callGroupId &&
          callStats.isReconnecting &&
          callStats.iceState !== "failed" &&
          callStats.connState !== "failed" && (
            <div
              style={{
                padding: "6px 8px",
                background: "rgba(255,152,0,0.15)",
                border: "1px solid rgba(255,152,0,0.4)",
                borderRadius: 6,
                fontSize: 11,
                color: "#ff9800",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <Warning2 size="14" variant="Linear" color="#ff9800" />
              <span>
                {callStats.peerReconnecting
                  ? `Suhbatdosh interneti uzildi. Qayta ulanish kutilmoqda... ${formatCountdown(callStats.reconnectCountdown)}`
                  : `Aloqa vaqtincha uzildi. Qayta ulanmoqda... ${formatCountdown(callStats.reconnectCountdown)}`}
              </span>
              {forceReconnect && (
                <button
                  type="button"
                  onClick={forceReconnect}
                  style={{
                    background: "rgba(255,152,0,0.3)",
                    border: "1px solid rgba(255,152,0,0.6)",
                    borderRadius: 4,
                    color: "#fff",
                    padding: "2px 8px",
                    fontSize: 11,
                    cursor: "pointer",
                    marginLeft: 6,
                    fontWeight: 600,
                  }}
                >
                  Hoziroq qayta ulanish
                </button>
              )}
            </div>
          )}
        {callGroupId && (!isSocketConnected || !networkOnline) && (
          <div
            style={{
              padding: "6px 8px",
              background: "rgba(255,152,0,0.15)",
              border: "1px solid rgba(255,152,0,0.4)",
              borderRadius: 6,
              fontSize: 11,
              color: "#ff9800",
            }}
          >
            ⏳ Internet yoki server bilan aloqa uzildi...
          </div>
        )}

        {/* ── LIVE EVENT LOG ── */}
        {callEvents.length > 0 && (
          <details
            style={{
              background: "rgba(0,0,0,0.35)",
              border: "1px solid var(--border)",
              borderRadius: 6,
              padding: "4px 6px",
            }}
          >
            <summary
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                cursor: "pointer",
                userSelect: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <DocumentText size="13" variant="Linear" /> Event log ({callEvents.length})
            </summary>
            <div
              style={{
                marginTop: 6,
                maxHeight: 140,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 2,
                fontFamily: "monospace",
                fontSize: 10,
              }}
            >
              {callEvents
                .slice()
                .reverse()
                .map((ev, i) => {
                  const color =
                    ev.level === "ok"
                      ? "#4caf50"
                      : ev.level === "warn"
                        ? "#ff9800"
                        : ev.level === "err"
                          ? "#f44336"
                          : "var(--text-muted)";
                  const time = new Date(ev.t).toLocaleTimeString("en-GB", {
                    hour12: false,
                  });
                  return (
                    <div
                      key={`${ev.t}-${i}`}
                      style={{ color, lineHeight: 1.3 }}
                    >
                      <span style={{ opacity: 0.6 }}>{time.slice(3)}</span>{" "}
                      {ev.msg}
                    </div>
                  );
                })}
            </div>
          </details>
        )}

        {/* ── GROUP CALL PARTICIPANTS LIST ── */}
        {callGroupId && groupCallParticipants.length > 0 && (
          <details className="call-stats-details">
          <summary>
            <span>Ishtirokchilar ({groupCallParticipants.length})</span>
            <span>ovoz balandligi</span>
          </summary>
          <div
            style={{
              maxHeight: 200,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 6,
              marginTop: 6,
            }}
          >
            {groupCallParticipants.map((p) => {
              const isMe = p.userId === currentUser?.id;
              const u = isMe
                ? currentUser
                : users.find((x) => x.id === p.userId);
              const vol = isMe
                ? Math.round(micVolume * 100)
                : (participantVolumes[p.userId] ?? 100);
              const latencyMs = participantLatencyMs[p.userId];
              const latencyLabel = isMe
                ? "local"
                : typeof latencyMs === "number"
                  ? `${latencyMs}ms`
                  : "--";

              return (
                <div
                  key={p.userId}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "4px 6px",
                    borderRadius: 8,
                    background: p.speaking
                      ? "rgba(76,175,80,0.12)"
                      : "transparent",
                    border: p.speaking
                      ? "1px solid rgba(76,175,80,0.3)"
                      : "1px solid transparent",
                    transition: "all 0.2s",
                  }}
                >
                  <div style={{ position: "relative", flexShrink: 0 }}>
                    {(() => {
                      const avatarSrc = normalizeFileUrl(u?.avatarUrl);
                      const isBroken =
                        !avatarSrc ||
                        Boolean(u?.id && brokenAvatarIds[u.id]);
                      if (avatarSrc && !isBroken) {
                        return (
                          <img
                            src={avatarSrc}
                            alt=""
                            onError={() => {
                              if (u?.id) {
                                setBrokenAvatarIds((prev) => ({
                                  ...prev,
                                  [u.id]: true,
                                }));
                              }
                            }}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: "50%",
                              objectFit: "cover",
                              border: p.speaking
                                ? "2px solid #4caf50"
                                : "2px solid transparent",
                              transition: "border 0.2s",
                            }}
                          />
                        );
                      }
                      return (
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: "50%",
                            background: "var(--primary)",
                            color: "#fff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 12,
                            fontWeight: 700,
                            border: p.speaking
                              ? "2px solid #4caf50"
                              : "2px solid transparent",
                            transition: "border 0.2s",
                          }}
                        >
                          {getInitialLetter(u?.displayName)}
                        </div>
                      );
                    })()}
                    {p.speaking && (
                      <span
                        style={{
                          position: "absolute",
                          bottom: -2,
                          right: -2,
                          width: 10,
                          height: 10,
                          borderRadius: "50%",
                          background: "#4caf50",
                          border: "2px solid var(--bg-card)",
                          animation: "pulse 1s infinite",
                        }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      minWidth: 0,
                      flex: 1,
                      display: "flex",
                      flexDirection: "column",
                      gap: 3,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: "var(--text)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {u?.displayName ?? "Unknown"}
                        {isMe ? " (me)" : ""}
                      </span>
                      <span
                        style={{
                          fontSize: 10,
                          color: "var(--text-muted)",
                          fontFamily: "monospace",
                          flexShrink: 0,
                        }}
                      >
                        {latencyLabel}
                      </span>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 1,
                      }}
                    >
                      <span
                        title={
                          isMe
                            ? "Mikrofoningiz balandligi"
                            : "Ishtirokchi ovozi balandligi"
                        }
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          userSelect: "none",
                          lineHeight: 1,
                          flexShrink: 0,
                        }}
                      >
                        {isMe ? (
                          <Microphone size="13" variant="Linear" color="currentColor" />
                        ) : (
                          <VolumeHigh size="13" variant="Linear" color="currentColor" />
                        )}
                      </span>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        step="1"
                        value={vol}
                        onDoubleClick={() => {
                          if (isMe) {
                            setMicVolume(1.0);
                            if (micGainNodeRef.current) {
                              micGainNodeRef.current.gain.value = 1.0;
                            }
                            localStorage.setItem("mic_volume", "1.0");
                          } else {
                            setParticipantVolumes((prev) => {
                              const next = { ...prev, [p.userId]: 100 };
                              localStorage.setItem(
                                "participant_volumes",
                                JSON.stringify(next),
                              );
                              return next;
                            });
                            const node = groupAudioNodesRef.current.get(
                              p.userId,
                            );
                            if (node) {
                              node.gain.gain.value = 1.0;
                            }
                          }
                        }}
                        onChange={(e) => {
                          const nextVolume = Number(e.target.value);
                          if (isMe) {
                            const nextGain = nextVolume / 100;
                            setMicVolume(nextGain);
                            if (micGainNodeRef.current) {
                              micGainNodeRef.current.gain.value = nextGain;
                            }
                            localStorage.setItem(
                              "mic_volume",
                              String(nextGain),
                            );
                          } else {
                            setParticipantVolumes((prev) => {
                              const next = {
                                ...prev,
                                [p.userId]: nextVolume,
                              };
                              localStorage.setItem(
                                "participant_volumes",
                                JSON.stringify(next),
                              );
                              return next;
                            });
                            const node = groupAudioNodesRef.current.get(
                              p.userId,
                            );
                            if (node) {
                              node.gain.gain.value = Math.max(
                                0,
                                nextVolume / 100,
                              );
                            }
                            if (
                              groupAudioContextRef.current &&
                              groupAudioContextRef.current.state ===
                              "suspended"
                            ) {
                              groupAudioContextRef.current
                                .resume()
                                .catch(() => { });
                            }
                          }
                        }}
                        style={{
                          flex: 1,
                          minWidth: 90,
                          height: 14,
                          accentColor: "var(--primary)",
                          cursor: "pointer",
                        }}
                      />
                      <span
                        onClick={() => {
                          if (isMe) {
                            setMicVolume(1.0);
                            if (micGainNodeRef.current) {
                              micGainNodeRef.current.gain.value = 1.0;
                            }
                            localStorage.setItem("mic_volume", "1.0");
                          } else {
                            setParticipantVolumes((prev) => {
                              const next = { ...prev, [p.userId]: 100 };
                              localStorage.setItem(
                                "participant_volumes",
                                JSON.stringify(next),
                              );
                              return next;
                            });
                            const node = groupAudioNodesRef.current.get(
                              p.userId,
                            );
                            if (node) {
                              node.gain.gain.value = 1.0;
                            }
                          }
                        }}
                        title="Bosilsa 100% ga qaytaradi"
                        style={{
                          fontSize: 10,
                          color:
                            vol === 100
                              ? "var(--text-muted)"
                              : "var(--primary)",
                          fontWeight: vol === 100 ? 500 : 700,
                          fontFamily: "monospace",
                          minWidth: 36,
                          textAlign: "right",
                          cursor: "pointer",
                          userSelect: "none",
                          flexShrink: 0,
                        }}
                      >
                        {vol}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          </details>
        )}

        {/* ── VIDEO / SCREEN SHARE BOX (only visible when screen sharing is active) ── */}
        <div
          style={{
            position: "relative",
            width: "100%",
            borderRadius: 8,
            overflow: "hidden",
            background: "#000",
            minHeight: hasVideo ? 180 : 0,
            height: hasVideo ? "auto" : 0,
            display: hasVideo ? "block" : "none",
            cursor: hasVideo ? "pointer" : "default",
          }}
          onClick={() => {
            if (isRemoteScreenSharing) {
              setScreenFullscreen(true);
            } else if (isScreenSharing) {
              setLocalScreenFullscreen(true);
            }
          }}
          title={isRemoteScreenSharing || isScreenSharing ? "Katta qilish" : ""}
        >
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: isRemoteScreenSharing ? "block" : "none",
            }}
          />
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            onClick={(e) => {
              if (isScreenSharing) {
                e.stopPropagation();
                setLocalScreenFullscreen(true);
              }
            }}
            style={
              isRemoteScreenSharing
                ? {
                    width: 100,
                    position: "absolute",
                    bottom: 10,
                    right: 10,
                    borderRadius: 6,
                    border: "2px solid var(--primary)",
                    background: "#000",
                    objectFit: "cover",
                    display: isScreenSharing ? "block" : "none",
                    cursor: isScreenSharing ? "pointer" : "default",
                  }
                : {
                    width: "100%",
                    height: "100%",
                    background: "#000",
                    objectFit: "cover",
                    display: isScreenSharing ? "block" : "none",
                    cursor: isScreenSharing ? "pointer" : "default",
                  }
            }
          />
          {isScreenSharing && (
            <div
              style={{
                position: "absolute",
                bottom: 6,
                right: 6,
                background: "rgba(0,0,0,0.6)",
                color: "#fff",
                padding: "2px 8px",
                borderRadius: 4,
                fontSize: 11,
                pointerEvents: "none",
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Maximize4 size="12" variant="Linear" /> Katta qilish
            </div>
          )}
          {isRemoteScreenSharing && (
            <div
              style={{
                position: "absolute",
                top: 6,
                right: 6,
                background: "rgba(0,0,0,0.6)",
                color: "#fff",
                padding: "2px 8px",
                borderRadius: 4,
                fontSize: 11,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <Maximize4 size="12" variant="Linear" /> Katta qilish
            </div>
          )}
        </div>

        {/* ── LIVE SUBTITLES (CAPTIONS) DISPLAY ── */}
        {captionsEnabled && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: activeCaptions.length > 0 ? 6 : 8,
              padding: "0 2px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#94a3b8" }}>
              <span
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  background: "#4ade80",
                  display: "inline-block",
                  boxShadow: "0 0 6px #4ade80",
                }}
              />
              Jonli subtitr (Live Captions)
            </div>
            {setCaptionLang && (
              <div style={{ display: "flex", gap: 4 }}>
                {(["uz-UZ", "ru-RU", "en-US"] as const).map((lang) => {
                  const label = lang === "uz-UZ" ? "UZ" : lang === "ru-RU" ? "RU" : "EN";
                  const isSel = captionLang === lang;
                  return (
                    <button
                      key={lang}
                      onClick={() => setCaptionLang(lang)}
                      style={{
                        padding: "2px 6px",
                        fontSize: 10,
                        fontWeight: isSel ? 700 : 500,
                        borderRadius: 4,
                        border: isSel ? "1px solid var(--primary)" : "1px solid rgba(255,255,255,0.1)",
                        background: isSel ? "var(--primary)" : "rgba(255,255,255,0.05)",
                        color: isSel ? "#fff" : "var(--text-muted)",
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {captionsEnabled && activeCaptions.length > 0 && (
          <div
            style={{
              marginBottom: 10,
              padding: "8px 12px",
              borderRadius: 8,
              background: "#0f172a",
              border: "1px solid rgba(255, 255, 255, 0.14)",
              boxShadow: "0 4px 16px rgba(0, 0, 0, 0.35)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
              maxHeight: 110,
              overflowY: "auto",
            }}
          >
            {activeCaptions.map((cap, idx) => (
              <div key={idx} style={{ fontSize: 12, lineHeight: "1.4", wordBreak: "break-word" }}>
                <span
                  style={{
                    fontWeight: 700,
                    color: cap.speakerId === currentUser?.id ? "#38bdf8" : "#4ade80",
                    marginRight: 6,
                  }}
                >
                  {cap.speakerName}:
                </span>
                <span style={{ color: cap.isFinal ? "#f8fafc" : "#94a3b8", fontStyle: cap.isFinal ? "normal" : "italic" }}>
                  {cap.text}
                </span>
              </div>
            ))}
          </div>
        )}

        {micStreamRef && (
          <div className="mic-send-row">
            <MicSendIndicator
              getStream={() => micStreamRef.current}
              muted={callMicMuted}
              deviceLabel={micDeviceLabel}
            />
          </div>
        )}

        <div className="call-overlay-action-bar">
          <button
            type="button"
            className={`call-ctrl-btn ${callMicMuted ? "muted" : "default"}`}
            onClick={toggleCallMicMute}
            title={callMicMuted ? "Mikrofonni yoqish (Unmute)" : "Mikrofonni o'chirish (Mute)"}
          >
            <div className="call-ctrl-icon-wrap">
              {callMicMuted ? (
                <MicrophoneSlash size="20" variant="Bold" color="#ef4444" />
              ) : (
                <Microphone size="20" variant="Linear" color="currentColor" />
              )}
            </div>
            <span className="call-ctrl-label">{callMicMuted ? "Unmute" : "Mute"}</span>
          </button>

          {toggleCallRecording && (
            <button
              type="button"
              className={`call-ctrl-btn ${isRecordingCall ? "recording" : "default"}`}
              onClick={toggleCallRecording}
              title={
                isRecordingCall
                  ? "Yozib olishni to'xtatish va saqlash"
                  : "Suhbatni yozib olish (Record call)"
              }
            >
              <div className="call-ctrl-icon-wrap">
                <RecordCircle
                  size="20"
                  variant={isRecordingCall ? "Bold" : "Linear"}
                  color={isRecordingCall ? "#ef4444" : "currentColor"}
                />
              </div>
              <span className="call-ctrl-label">
                {isRecordingCall
                  ? (callRecordDurationSec ? formatCallDuration(callRecordDurationSec) : "REC")
                  : "Record"}
              </span>
            </button>
          )}

          {setCaptionsEnabled && (
            <button
              type="button"
              className={`call-ctrl-btn ${captionsEnabled ? "active-blue" : "default"}`}
              onClick={() => setCaptionsEnabled(!captionsEnabled)}
              title={captionsEnabled ? "Subtitrlarni o'chirish" : "Jonli subtitr (CC)"}
            >
              <div className="call-ctrl-icon-wrap">
                <Subtitle
                  size="20"
                  variant={captionsEnabled ? "Bold" : "Linear"}
                  color={captionsEnabled ? "#38bdf8" : "currentColor"}
                />
              </div>
              <span className="call-ctrl-label">CC</span>
            </button>
          )}

          <div className="sr-slot">
            <button
              type="button"
              className={`call-ctrl-btn ${isScreenSharing ? "active-green" : "default"}`}
              onClick={toggleScreenShare}
              title={isScreenSharing ? "Ekran ulashishni to'xtatish" : "Ekranni ulashish (Share screen)"}
            >
              <div className="call-ctrl-icon-wrap">
                <Screenmirroring
                  size="20"
                  variant={isScreenSharing ? "Bold" : "Linear"}
                  color={isScreenSharing ? "#10b981" : "currentColor"}
                />
              </div>
              <span className="call-ctrl-label">{isScreenSharing ? "Stop" : "Share"}</span>
            </button>
            {!isMobileViewport && !isScreenSharing && (
              <ScreenRatePicker rate={screenRate} onChange={onScreenRateChange} className="sr-badge" />
            )}
          </div>

          <button
            type="button"
            className="call-ctrl-btn end-call"
            onClick={() => stopCall(false)}
            title="Qo'ng'iroqni tugatish (End call)"
          >
            <div className="call-ctrl-icon-wrap">
              <CallSlash size="20" variant="Bold" color="#ffffff" />
            </div>
            <span className="call-ctrl-label">End</span>
          </button>
        </div>
      </div>

      {/* Dark notification bar when local user is sharing screen */}
      {isScreenSharing && (
        <div
          style={{
            position: "fixed",
            top: "var(--titlebar-h)",
            left: 0,
            right: 0,
            zIndex: 100000,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              background: "rgba(15,23,42,0.92)",
              color: "#fff",
              padding: "8px 20px",
              borderRadius: "0 0 12px 12px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              pointerEvents: "auto",
              boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
            }}
          >
            <Screenmirroring size="18" variant="Linear" color="#38bdf8" />
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              Ekran ulashilmoqda
            </span>
            <ScreenRatePicker
              rate={screenRate}
              onChange={onScreenRateChange}
              className="sr-chip"
              readFps={readScreenFps}
            />
            <button
              onClick={toggleScreenShare}
              style={{
                padding: "4px 14px",
                background: "var(--danger)",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 12,
              }}
            >
              To'xtatish
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen local screenshare overlay */}
      {localScreenFullscreen && isScreenSharing && (
        <div
          style={{
            position: "fixed",
            inset: "var(--titlebar-h) 0 0",
            zIndex: 99999,
            background: "#000",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <StreamVideo
            stream={localScreenStreamRef.current}
            muted
            style={{
              flex: 1,
              width: "100%",
              height: "100%",
              objectFit: "contain",
              background: "#000",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              display: "flex",
              gap: 8,
            }}
          >
            <button
              onClick={() => setLocalScreenFullscreen(false)}
              style={{
                padding: "8px 16px",
                background: "rgba(15,23,42,0.78)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.3)",
                borderRadius: 8,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 14,
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <CloseCircle size="16" variant="Linear" /> Yopish
            </button>
            <button
              onClick={toggleScreenShare}
              style={{
                padding: "8px 16px",
                background: "var(--danger)",
                color: "#fff",
                border: "none",
                borderRadius: 8,
                cursor: "pointer",
                fontWeight: 600,
                fontSize: 14,
              }}
            >
              To'xtatish
            </button>
          </div>
        </div>
      )}

      {/* Fullscreen screenshare overlay */}
      {screenFullscreen &&
        ((remoteVideoRef.current?.srcObject as MediaStream | null)
          ?.getVideoTracks()
          .some((track) => track.readyState === "live") ||
          isRemoteScreenSharing) && (
          <div
            style={{
              position: "fixed",
              inset: "var(--titlebar-h) 0 0",
              zIndex: 99999,
              background: "#000",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <StreamVideo
              stream={(remoteVideoRef.current?.srcObject as MediaStream | null) ?? null}
              style={{
                flex: 1,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                background: "#000",
              }}
            />
            <div
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                display: "flex",
                gap: 8,
              }}
            >
              <button
                onClick={() => setScreenFullscreen(false)}
                style={{
                  padding: "8px 16px",
                  background: "rgba(15,23,42,0.78)",
                  color: "#fff",
                  border: "1px solid rgba(255,255,255,0.3)",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: 14,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <CloseCircle size="16" variant="Linear" /> Yopish
              </button>
              <button
                onClick={() => stopCall(false)}
                style={{
                  padding: "8px 16px",
                  background: "var(--danger)",
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  cursor: "pointer",
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                End call
              </button>
            </div>
          </div>
        )}
    </>
  );
}
