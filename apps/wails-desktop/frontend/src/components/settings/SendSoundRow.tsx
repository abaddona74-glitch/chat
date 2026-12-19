import { useRef, useState } from "react";
import { Play } from "iconsax-react";
import toast from "react-hot-toast";
import {
  CUSTOM_SEND_SOUND,
  SEND_SOUNDS,
  getSendSoundFileName,
  getSendSoundKind,
  playMessageSentSound,
  saveSendSoundFile,
  setSendSoundKind,
} from "../../lib/sendSound";
import { Row } from "./SettingsParts";

const UPLOAD = "upload";

/** Picks the "message sent" sound; every choice is played at once. */
export function SendSoundRow() {
  const [kind, setKind] = useState(getSendSoundKind);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileName = getSendSoundFileName();

  const choose = (next: string) => {
    if (next === UPLOAD) {
      fileRef.current?.click();
      return;
    }
    setSendSoundKind(next);
    setKind(next);
    playMessageSentSound();
  };

  return (
    <Row label="Yuborish ovozi">
      <select
        aria-label="Yuborish ovozi"
        value={kind}
        onChange={(e) => choose(e.target.value)}
        style={{ maxWidth: 190 }}
      >
        {SEND_SOUNDS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
        {fileName && <option value={CUSTOM_SEND_SOUND}>{fileName}</option>}
        <option value={UPLOAD}>Fayldan tanlash...</option>
      </select>
      <button type="button" className="st-btn" onClick={playMessageSentSound}>
        <Play size={15} variant="Linear" color="currentColor" /> Eshitish
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            await saveSendSoundFile(file);
            setKind(CUSTOM_SEND_SOUND);
            playMessageSentSound();
          } catch (err) {
            toast.error((err as Error).message);
          }
        }}
      />
    </Row>
  );
}
