import { useEffect, useState } from "react";
import { Call, InfoCircle } from "iconsax-react";
import { fetchCallLink, joinCallLink } from "../../lib/callLinks";
import { readAxiosMessage } from "../../utils/formatters";
import { Dialog } from "../window/Dialog";
import { DialogStep } from "../window/DialogStep";

type CallLinkDialogProps = {
  token: string;
  onClose: () => void;
  /** Rings the one who sent the link. */
  onJoined: (ownerId: string) => void;
};

/** Asks before calling: any web page can open a call link, and the microphone goes on with it. */
export function CallLinkDialog({ token, onClose, onJoined }: CallLinkDialogProps) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    let stale = false;
    setName("");
    setProblem("");
    fetchCallLink(token).then(
      (owner) => !stale && setName(owner.displayName),
      (error) => !stale && setProblem(readAxiosMessage(error, "Linkni tekshirib bo'lmadi. Internetni tekshiring.")),
    );
    return () => {
      stale = true;
    };
  }, [token]);

  const join = async () => {
    setIsJoining(true);
    try {
      const owner = await joinCallLink(token);
      onClose();
      onJoined(owner.id);
    } catch (error) {
      setProblem(readAxiosMessage(error, "Qo'shilib bo'lmadi. Qaytadan urinib ko'ring."));
      setIsJoining(false);
    }
  };

  return (
    <Dialog label="Qo'ng'iroqqa taklif" className="create-group-dialog dialog-step" onClose={onClose}>
      {problem ? (
        <DialogStep icon={InfoCircle} isProblem title="Link ishlamadi" text={problem} />
      ) : (
        <DialogStep
          icon={Call}
          title={name ? `${name} sizni qo'ng'iroqqa chaqirdi` : "Qo'ng'iroqqa taklif"}
          text={name ? "Qo'shilsangiz, unga qo'ng'iroq ketadi va u do'stlaringizga qo'shiladi." : "Yuklanmoqda..."}
        />
      )}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          {problem ? "Yopish" : "Keyinroq"}
        </button>
        {!problem && (
          <button type="button" className="primary" disabled={!name || isJoining} onClick={() => void join()}>
            {isJoining ? "Ulanmoqda..." : "Qo'shilish"}
          </button>
        )}
      </div>
    </Dialog>
  );
}
