import { Setting4, CloseCircle, Microphone2, VolumeHigh, MagicStar, TickCircle, StopCircle, Microphone } from "iconsax-react";
import { RefObject, Dispatch, SetStateAction, MutableRefObject } from "react";
import toast from "react-hot-toast";
import { MicFilters, saveMicFilters, micConstraints } from "../../lib/micFilters";
import { toMediaElementVolume } from "../../utils/formatters";
import { MicFilterList } from "../chat/MicFilterList";
import { MicLevelMeter } from "../media/MicLevelMeter";

type AudioSettingsPanelProps = {
  deviceSettingsRef: RefObject<HTMLDivElement>;
  setShowDeviceSettings: Dispatch<SetStateAction<boolean>>;
  micVolume: number;
  selectedAudioInput: string;
  setSelectedAudioInput: Dispatch<SetStateAction<string>>;
  audioInputDevices: MediaDeviceInfo[];
  micTestStreamRef: MutableRefObject<MediaStream | null>;
  localCallStreamRef: MutableRefObject<MediaStream | null>;
  setMicVolume: Dispatch<SetStateAction<number>>;
  micGainNodeRef: MutableRefObject<GainNode | null>;
  speakerVolume: number;
  selectedAudioOutput: string;
  setSelectedAudioOutput: Dispatch<SetStateAction<string>>;
  audioOutputDevices: MediaDeviceInfo[];
  setSpeakerVolume: Dispatch<SetStateAction<number>>;
  remoteAudioRef: MutableRefObject<HTMLAudioElement | null>;
  noiseReduction: boolean;
  setNoiseReduction: Dispatch<SetStateAction<boolean>>;
  micFilters: MicFilters;
  setMicFilters: Dispatch<SetStateAction<MicFilters>>;
  isMicTesting: boolean;
  micTestAudioCtxRef: MutableRefObject<AudioContext | null>;
  setIsMicTesting: Dispatch<SetStateAction<boolean>>;
  noiseReductionRef: MutableRefObject<boolean>;
  micFiltersRef: MutableRefObject<MicFilters>;
  applyRNNoiseFilter: (rawStream: MediaStream) => Promise<MediaStream>;
};

export function AudioSettingsPanel({
  deviceSettingsRef,
  setShowDeviceSettings,
  micVolume,
  selectedAudioInput,
  setSelectedAudioInput,
  audioInputDevices,
  micTestStreamRef,
  localCallStreamRef,
  setMicVolume,
  micGainNodeRef,
  speakerVolume,
  selectedAudioOutput,
  setSelectedAudioOutput,
  audioOutputDevices,
  setSpeakerVolume,
  remoteAudioRef,
  noiseReduction,
  setNoiseReduction,
  micFilters,
  setMicFilters,
  isMicTesting,
  micTestAudioCtxRef,
  setIsMicTesting,
  noiseReductionRef,
  micFiltersRef,
  applyRNNoiseFilter,
}: AudioSettingsPanelProps) {
  return (
    <div className="device-settings-dropdown aud-panel" ref={deviceSettingsRef}>
      <div className="device-settings-header">
        <div className="aud-title">
          <Setting4 size="18" variant="Linear" color="var(--accent)" />
          <span>Audio</span>
        </div>
        <button
          className="device-settings-close"
          onClick={() => setShowDeviceSettings(false)}
          title="Yopish"
        >
          <CloseCircle size="18" variant="Linear" color="currentColor" />
        </button>
      </div>

      <div className="aud-card">
        <div className="aud-card-head">
          <span className="aud-card-label">
            <Microphone2 size={15} color="currentColor" variant="Linear" />
            Mikrofon
          </span>
          <span className="aud-pct">{Math.round(micVolume * 100)}%</span>
        </div>
        <select
          className="aud-select"
          value={selectedAudioInput}
          onChange={(e) => {
            setSelectedAudioInput(e.target.value);
            localStorage.setItem("audio_input", e.target.value);
          }}
        >
          {audioInputDevices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Mikrofon ${d.deviceId.slice(0, 8)}`}
            </option>
          ))}
        </select>
        <MicLevelMeter
          getStream={() => micTestStreamRef.current ?? localCallStreamRef.current}
        />
        <input
          type="range"
          min="0"
          max="2"
          step="0.05"
          value={micVolume}
          title="Ikki marta bosing: 100%"
          onDoubleClick={() => {
            setMicVolume(1);
            if (micGainNodeRef.current) micGainNodeRef.current.gain.value = 1;
            localStorage.setItem("mic_volume", "1");
          }}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            setMicVolume(v);
            if (micGainNodeRef.current) micGainNodeRef.current.gain.value = v;
            localStorage.setItem("mic_volume", String(v));
          }}
          className="volume-slider aud-slider"
          style={{ ["--fill" as any]: `${(micVolume / 2) * 100}%` }}
        />
      </div>

      <div className="aud-card">
        <div className="aud-card-head">
          <span className="aud-card-label">
            <VolumeHigh size={15} color="currentColor" variant="Linear" />
            Karnay
          </span>
          <span className="aud-pct">{Math.round(speakerVolume * 100)}%</span>
        </div>
        <select
          className="aud-select"
          value={selectedAudioOutput}
          onChange={(e) => {
            setSelectedAudioOutput(e.target.value);
            localStorage.setItem("audio_output", e.target.value);
          }}
        >
          {audioOutputDevices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `Karnay ${d.deviceId.slice(0, 8)}`}
            </option>
          ))}
        </select>
        <input
          type="range"
          min="0"
          max="2"
          step="0.05"
          value={speakerVolume}
          title="Ikki marta bosing: 100%"
          onDoubleClick={() => {
            setSpeakerVolume(1);
            if (remoteAudioRef.current) remoteAudioRef.current.volume = toMediaElementVolume(1);
            localStorage.setItem("speaker_volume", "1");
          }}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            setSpeakerVolume(v);
            if (remoteAudioRef.current)
              remoteAudioRef.current.volume = toMediaElementVolume(v);
            localStorage.setItem("speaker_volume", String(v));
          }}
          className="volume-slider aud-slider"
          style={{ ["--fill" as any]: `${(speakerVolume / 2) * 100}%` }}
        />
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={noiseReduction}
        className={`aud-nr${noiseReduction ? " on" : ""}`}
        onClick={() => {
          const next = !noiseReduction;
          setNoiseReduction(next);
          localStorage.setItem("noise_reduction", next.toString());
        }}
      >
        <MagicStar size={18} variant="Linear" color="currentColor" />
        <span className="aud-nr-text">
          <span className="aud-nr-title">
            {noiseReduction ? "Shovqin filtri yoqilgan" : "Shovqin filtri o'chiq"}
          </span>
          <span className="aud-nr-sub">
            {noiseReduction
              ? "Pastda keraklisini tanlang"
              : "Yoqish uchun bosing"}
          </span>
        </span>
        {noiseReduction ? (
          <TickCircle size={18} variant="Linear" color="currentColor" />
        ) : (
          <span className="aud-nr-dot" />
        )}
      </button>
      <MicFilterList
        enabled={noiseReduction}
        filters={micFilters}
        onChange={(next) => {
          setMicFilters(next);
          saveMicFilters(next);
        }}
      />
      <button
        className={`btn-test-audio aud-test${isMicTesting ? " active" : ""}`}
        onClick={async () => {
          if (isMicTesting) {
            // Stop test
            const testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
            if (testAudio) {
              testAudio.pause();
              testAudio.srcObject = null;
            }
            micTestStreamRef.current
              ?.getTracks()
              .forEach((t) => t.stop());
            micTestStreamRef.current = null;
            micTestAudioCtxRef.current?.close().catch(() => { });
            micTestAudioCtxRef.current = null;
            setIsMicTesting(false);
            return;
          }
          try {
            const audioConstraints = micConstraints(
            noiseReductionRef.current,
            micFiltersRef.current,
            selectedAudioInput,
          );
            let stream = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
            });
            stream = await applyRNNoiseFilter(stream);
            micTestStreamRef.current = stream;

            let testAudio = document.getElementById("mic-test-audio") as HTMLAudioElement | null;
            if (!testAudio) {
              testAudio = document.createElement("audio");
              testAudio.id = "mic-test-audio";
              testAudio.autoplay = true;
              testAudio.style.display = "none";
              document.body.appendChild(testAudio);
            }
            testAudio.srcObject = stream;
            testAudio.volume = toMediaElementVolume(speakerVolume);
            if (selectedAudioOutput && typeof (testAudio as any).setSinkId === "function") {
              (testAudio as any).setSinkId(selectedAudioOutput).catch(() => { });
            }
            await testAudio.play().catch(() => { });
            setIsMicTesting(true);
            toast.success("🎤 Mikrofon test — gapiring yoki klaviaturani bosing!");
          } catch {
            toast.error("Mikrofon ruxsati yo'q!");
          }
        }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {isMicTesting ? (
            <>
              <StopCircle size={15} variant="Linear" /> Testni to'xtatish
            </>
          ) : (
            <>
              <Microphone size={15} variant="Linear" /> Mikrofonni tekshirish
            </>
          )}
        </span>
      </button>
    </div>
  );
}
