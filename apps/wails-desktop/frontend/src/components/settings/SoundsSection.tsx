import { useEffect, useRef, useState } from "react";
import { Play } from "iconsax-react";
import toast from "react-hot-toast";
import {
  CUSTOM,
  DEFAULT,
  OFF,
  getSound,
  isLoop,
  presetsFor,
  previewSound,
  readEffectFile,
  resetSounds,
  setSound,
  stopPreview,
  type SoundChoice,
  type SoundId,
} from "../../lib/sounds";
import { isNativeMobileRuntime } from "../../platform/bridge";
import type { UploadResponse } from "../../types";
import { RangeBar } from "../media/MediaControls";
import { Group, Row } from "./SettingsParts";

const UPLOAD = "upload";

const CALL_SOUNDS: [SoundId, string][] = [
  ["incoming", "Kiruvchi qo'ng'iroq"],
  ["outgoing", "Chiquvchi qo'ng'iroq"],
  ["connect", "Qo'ng'iroq ulandi"],
  ["end", "Qo'ng'iroq tugadi"],
];
const MESSAGE_SOUNDS: [SoundId, string][] = [
  ["send", "Xabar yuborildi"],
  ["receive", "Yangi xabar keldi"],
];

type UploadFile = (file: File) => Promise<UploadResponse>;

/** One sound: how loud, which one, and a listen. Every choice is played at once. */
function SoundRow({ id, label, uploadFile }: { id: SoundId; label: string; uploadFile: UploadFile }) {
  const [choice, setChoice] = useState(() => getSound(id));
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const change = (next: Partial<SoundChoice>) => {
    setSound(id, next);
    setChoice(getSound(id));
  };

  const useFile = async (file: File) => {
    setBusy(true);
    try {
      if (!file.type.startsWith("audio/")) throw new Error("Audio fayl tanlang");
      // A ringtone can be a whole song, so it is kept on the server.
      const source = isLoop(id)
        ? await uploadFile(file).then(
            (uploaded) => uploaded.url,
            () => Promise.reject(new Error("Ovozni yuklab bo'lmadi")),
          )
        : await readEffectFile(file);
      change({ kind: CUSTOM, file: source, fileName: file.name });
      previewSound(id);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const off = choice.kind === OFF;
  return (
    <Row label={label}>
      <RangeBar
        className="st-volume"
        label={`${label}: balandligi`}
        value={choice.volume}
        disabled={off}
        onChange={(volume) => change({ volume })}
      />
      <select
        aria-label={label}
        value={choice.kind}
        disabled={busy}
        onChange={(e) => {
          if (e.target.value === UPLOAD) return fileRef.current?.click();
          stopPreview();
          change({ kind: e.target.value });
          previewSound(id);
        }}
      >
        <option value={DEFAULT}>Standart</option>
        {presetsFor(id).map((preset) => (
          <option key={preset.id} value={preset.id}>
            {preset.label}
          </option>
        ))}
        {choice.file && <option value={CUSTOM}>{choice.fileName}</option>}
        <option value={UPLOAD}>{busy ? "Yuklanmoqda..." : "Fayldan tanlash..."}</option>
        <option value={OFF}>Ovozsiz</option>
      </select>
      <button
        type="button"
        className="st-btn st-listen"
        disabled={off || busy}
        onClick={() => previewSound(id)}
        aria-label={`${label}: eshitish`}
        title="Eshitish"
      >
        <Play size={16} variant="Linear" color="currentColor" />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void useFile(file);
        }}
      />
    </Row>
  );
}

export function SoundsSection({ uploadFile }: { uploadFile: UploadFile }) {
  // Raised to draw every row anew after all of them were reset.
  const [resets, setResets] = useState(0);
  useEffect(() => stopPreview, []);

  const rows = (list: [SoundId, string][]) =>
    list.map(([id, label]) => (
      <SoundRow key={`${id}-${resets}`} id={id} label={label} uploadFile={uploadFile} />
    ));

  return (
    <div className="st-sounds">
      <Group title="Qo'ng'iroqlar">{rows(CALL_SOUNDS)}</Group>
      {/* On phones a new message is announced by the system, with the system's own sound. */}
      <Group title="Xabarlar">
        {rows(isNativeMobileRuntime ? MESSAGE_SOUNDS.slice(0, 1) : MESSAGE_SOUNDS)}
      </Group>
      <Group title="Effektlar" note="Menyu, bo'lim va yoqib-o'chirgichlar bosilganda eshitiladi.">
        {rows([["click", "Tugma bosildi"]])}
      </Group>
      <div className="st-actions">
        <button
          type="button"
          className="st-btn quiet"
          onClick={() => {
            stopPreview();
            resetSounds();
            setResets((n) => n + 1);
            toast.success("Hamma ovozlar asliga qaytdi");
          }}
        >
          Hammasini asliga qaytarish
        </button>
      </div>
    </div>
  );
}
