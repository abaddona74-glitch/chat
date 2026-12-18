import { Clock, Send2 } from "iconsax-react";

type VoiceRecorderBarProps = {
  cancelVoiceRecording: () => void;
  formatDuration: (sec: number) => string;
  recordingDurationSec: number;
  recordingWaveform: number[];
  stopVoiceRecording: (shouldSend?: boolean) => void;
  isSending: boolean;
};

export function VoiceRecorderBar({
  cancelVoiceRecording,
  formatDuration,
  recordingDurationSec,
  recordingWaveform,
  stopVoiceRecording,
  isSending,
}: VoiceRecorderBarProps) {
  return (
    <div className="voice-composer-active">
      <button
        type="button"
        className="voice-cancel-circle"
        onClick={cancelVoiceRecording}
        title="Bekor qilish (Esc)"
      >
        ✕
      </button>
      <div className="voice-live-indicator">
        <span className="voice-rec-dot" />
        <span className="rec-timer">
          {formatDuration(recordingDurationSec)}
        </span>
      </div>
      <div className="waveform-live">
        {recordingWaveform.length > 0 ? (
          recordingWaveform.map((v, i) => (
            <div
              key={i}
              className="waveform-bar"
              style={{ height: `${Math.max(4, Math.round(v * 28))}px` }}
            />
          ))
        ) : (
          <div style={{ color: "var(--muted, #94a3b8)", fontSize: 13, fontStyle: "italic" }}>
            Gapiring...
          </div>
        )}
      </div>
      <button
        type="button"
        className="send-btn-round voice-send-btn"
        onClick={() => stopVoiceRecording(true)}
        disabled={isSending}
        title="Yuborish (Enter yoki qo'yib yuboring)"
      >
        {isSending ? (
          <Clock size="18" variant="Linear" />
        ) : (
          <Send2 size="18" variant="Bold" />
        )}
      </button>
    </div>
  );
}
