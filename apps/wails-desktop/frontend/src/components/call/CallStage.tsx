import { useEffect, useRef, useState } from "react";
import { PublicUser } from "../../types";
import { getInitialLetter, normalizeFileUrl } from "../../utils/formatters";

const TINTS = ["#5b5bd6", "#3b82f6", "#d9467b", "#0f766e", "#d97706", "#7c3aed", "#0891b2"];

function tintFor(id?: string): string {
  if (!id) return TINTS[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return TINTS[Math.abs(h) % TINTS.length];
}

/** Polls a MediaStream's level and reports whether someone is talking on it. */
function useStreamSpeaking(getStream?: () => MediaStream | null): boolean {
  const [speaking, setSpeaking] = useState(false);
  const getRef = useRef(getStream);
  getRef.current = getStream;

  useEffect(() => {
    if (!getStream) return;
    let ctx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let attached: MediaStream | null = null;
    let buf: Float32Array<ArrayBuffer> | null = null;
    let lastLoud = 0;
    let current = false;

    const detach = () => {
      try { source?.disconnect(); } catch { }
      source = null;
      attached = null;
    };

    const tick = () => {
      const stream = getRef.current?.() ?? null;
      if (stream !== attached) {
        detach();
        if (stream && stream.getAudioTracks().length > 0) {
          try {
            if (!ctx) {
              ctx = new AudioContext();
              analyser = ctx.createAnalyser();
              analyser.fftSize = 512;
              buf = new Float32Array(analyser.fftSize);
            }
            if (ctx.state === "suspended") ctx.resume().catch(() => { });
            source = ctx.createMediaStreamSource(stream);
            source.connect(analyser!);
            attached = stream;
          } catch {
            attached = null;
          }
        }
      }
      let loud = false;
      if (attached && analyser && buf) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const db = 20 * Math.log10(Math.sqrt(sum / buf.length) + 1e-9);
        loud = db > -48;
      }
      const now = performance.now();
      if (loud) lastLoud = now;
      const next = now - lastLoud < 350;
      if (next !== current) {
        current = next;
        setSpeaking(next);
      }
    };

    const id = window.setInterval(tick, 80);
    return () => {
      window.clearInterval(id);
      detach();
      ctx?.close().catch(() => { });
    };
  }, [Boolean(getStream)]);

  return speaking;
}

function StageAvatar({
  user,
  size,
  broken,
  onError,
  className,
}: {
  user?: PublicUser;
  size: number;
  broken: boolean;
  onError: () => void;
  className?: string;
}) {
  const src = normalizeFileUrl(user?.avatarUrl);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.32) };
  if (src && !broken) {
    return <img className={`call-stage-avatar ${className ?? ""}`} src={src} alt="" style={style} onError={onError} />;
  }
  return (
    <div className={`call-stage-avatar ${className ?? ""}`} style={{ ...style, background: tintFor(user?.id) }}>
      {getInitialLetter(user?.displayName)}
    </div>
  );
}

interface CallStageProps {
  /** Person shown big in the middle. */
  focusUser?: PublicUser;
  /** Speaking state from the server (group calls). Ignored when getFocusStream is set. */
  focusSpeaking?: boolean;
  /** Remote audio of a 1:1 call, analysed locally to detect speech. */
  getFocusStream?: () => MediaStream | null;
  others: PublicUser[];
  statusText?: string;
  statusTone?: "ok" | "warn" | "err";
  brokenAvatarIds: Record<string, true>;
  onAvatarError: (userId: string) => void;
}

const MAX_OTHERS = 4;

export function CallStage({
  focusUser,
  focusSpeaking = false,
  getFocusStream,
  others,
  statusText,
  statusTone = "ok",
  brokenAvatarIds,
  onAvatarError,
}: CallStageProps) {
  const streamSpeaking = useStreamSpeaking(getFocusStream);
  const speaking = getFocusStream ? streamSpeaking : focusSpeaking;
  const shown = others.slice(0, MAX_OTHERS);
  const extra = others.length - shown.length;
  const label = statusText ?? (speaking ? "Gapiryapti" : "Jim");

  return (
    <div className={`call-stage ${speaking ? "speaking" : ""}`}>
      <div className="call-stage-focus">
        <StageAvatar
          user={focusUser}
          size={84}
          broken={Boolean(focusUser?.id && brokenAvatarIds[focusUser.id])}
          onError={() => focusUser?.id && onAvatarError(focusUser.id)}
          className="call-stage-focus-avatar"
        />
      </div>
      <div className="call-stage-name" title={focusUser?.displayName}>
        {focusUser?.displayName ?? "Suhbatdosh"}
      </div>
      <div className="call-stage-wave" aria-hidden="true">
        <span /><span /><span /><span /><span />
      </div>
      <div className={`call-stage-status tone-${statusText ? statusTone : speaking ? "ok" : "idle"}`}>
        {label}
      </div>
      {shown.length > 0 && (
        <div className="call-stage-others">
          {shown.map((u) => (
            <span key={u.id} title={u.displayName}>
              <StageAvatar
                user={u}
                size={28}
                broken={Boolean(brokenAvatarIds[u.id])}
                onError={() => onAvatarError(u.id)}
              />
            </span>
          ))}
          {extra > 0 && <div className="call-stage-avatar call-stage-more">+{extra}</div>}
        </div>
      )}
    </div>
  );
}
