import { useEffect, useRef } from "react";
import { CloseCircle, Mouse, Warning2 } from "iconsax-react";
import type { RemoteControl } from "../../hooks/useRemoteControl";
import { useRemoteInput } from "../../hooks/useRemoteInput";
import { isNativeMobileRuntime } from "../../platform/bridge";
import { FadeOut } from "../window/FadeOut";

type Props = { remote: RemoteControl; peerName: string };

/** The request on the sharer's side. No button has the focus, so typing on cannot accept it. */
export function ControlRequest({ remote, peerName }: Props) {
  if (remote.control.sharer !== "asked") return null;
  return (
    <FadeOut className="rc-request" role="alertdialog" aria-labelledby="rc-title" aria-describedby="rc-text">
      <h3 id="rc-title">{peerName} kompyuteringizni boshqarmoqchi</h3>
      <p id="rc-text">
        Sichqoncha va klaviaturangizdan foydalana oladi. Istalgan payt qaytarib olasiz. Administrator dasturlari va
        Windows ruxsat (UAC) oynasi boshqarilmaydi.
      </p>
      <div className="rc-actions">
        <button type="button" className="rc-btn" onClick={remote.declineControl}>
          Rad etish
        </button>
        <button type="button" className="rc-btn primary" onClick={remote.acceptControl}>
          Ruxsat berish
        </button>
      </div>
    </FadeOut>
  );
}

/** In the bar over the sharer's window: gives control, or shows who has it and takes it back. */
export function SharerControl({ remote, peerName }: Props) {
  const { sharer, hotkey, peerCanControl } = remote.control;
  if (sharer === "granted") {
    return (
      <>
        <span className="rc-who">
          <Mouse size="15" variant="Bold" color="currentColor" />
          {peerName} boshqarmoqda
        </span>
        <button type="button" className="rc-btn primary" onClick={remote.takeBackControl} title={hotkey}>
          Qaytarib olish
        </button>
      </>
    );
  }
  if (!peerCanControl) return null;
  return (
    <button
      type="button"
      className="rc-btn"
      onClick={remote.giveControl}
      disabled={sharer === "starting"}
      title={`${peerName} sichqoncha va klaviaturangizdan foydalana oladi`}
    >
      <Mouse size="15" variant="Linear" color="currentColor" />
      Boshqaruvni berish
    </button>
  );
}

/** On the viewer's side: asks for control, calls the request off, or gives control up. */
export function ViewerControl({ remote }: { remote: RemoteControl }) {
  const { viewer, remoteControllable } = remote.control;
  if (isNativeMobileRuntime) return null; // needs a real mouse and keyboard
  if (viewer === "controlling") {
    return (
      <button type="button" className="rc-btn" onClick={remote.releaseControl}>
        <Mouse size="15" variant="Bold" color="currentColor" />
        Boshqarishni tugatish
      </button>
    );
  }
  if (viewer === "asking") {
    return (
      <button type="button" className="rc-btn" onClick={remote.cancelAskControl} title="So'rovni bekor qilish">
        <CloseCircle size="15" variant="Linear" color="currentColor" />
        Javob kutilmoqda…
      </button>
    );
  }
  if (remoteControllable === null) return null;
  return (
    <button
      type="button"
      className="rc-btn"
      onClick={remote.askControl}
      disabled={!remoteControllable}
      title={remoteControllable ? undefined : "Suhbatdosh butun ekranini kompyuterdan ulashganda ishlaydi"}
    >
      <Mouse size="15" variant="Linear" color="currentColor" />
      Boshqarishni so'rash
    </button>
  );
}

type RemoteScreenProps = Props & {
  stream: MediaStream | null;
  onClose: () => void;
  onEndCall: () => void;
};

/** The other side's screen over the whole window. With control given, mouse and keyboard work on it. */
export function RemoteScreen({ stream, remote, peerName, onClose, onEndCall }: RemoteScreenProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlling = remote.control.viewer === "controlling";
  useRemoteInput(videoRef, controlling, remote.sendControlInput);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) video.srcObject = stream;
    if (stream && video.paused) video.play().catch(() => {});
  }, [stream]);

  return (
    <div className={`rc-screen${controlling ? " controlling" : ""}`}>
      {/* While controlling, the bar stands above the picture: nothing of the other screen may be covered. */}
      <div className="rc-bar">
        {controlling && (
          <span className="rc-who">
            {peerName} kompyuterini boshqaryapsiz
            {remote.control.blocked && (
              <span className="rc-blocked">
                <Warning2 size="15" variant="Linear" color="currentColor" />
                Administrator oynasi: Windows boshqartirmaydi
              </span>
            )}
          </span>
        )}
        <ViewerControl remote={remote} />
        <button type="button" className="rc-btn" onClick={onClose}>
          <CloseCircle size="15" variant="Linear" color="currentColor" />
          Yopish
        </button>
        <button type="button" className="rc-btn danger" onClick={onEndCall}>
          Qo'ng'iroqni tugatish
        </button>
      </div>
      {/* The sound of the shared computer has an <audio> of its own. */}
      <video ref={videoRef} autoPlay playsInline muted />
    </div>
  );
}
