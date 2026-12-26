import { Clock, VolumeCross } from "iconsax-react";
import { Dispatch, SetStateAction } from "react";
import toast from "react-hot-toast";

type SendMenuProps = {
  sendMenuPos: { x: number; y: number; };
  setShowSendMenu: Dispatch<SetStateAction<boolean>>;
  setShowScheduleModal: Dispatch<SetStateAction<boolean>>;
  sendMessage: (options?: { silent?: boolean | undefined; } | undefined) => Promise<void>;
};

export function SendMenu({
  sendMenuPos,
  setShowSendMenu,
  setShowScheduleModal,
  sendMessage,
}: SendMenuProps) {
  return (
    <div
      className="send-context-menu"
      style={{
        left: sendMenuPos.x,
        top: sendMenuPos.y,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="send-context-menu-item"
        onClick={() => {
          setShowSendMenu(false);
          setShowScheduleModal(true);
        }}
      >
        <Clock size={18} variant="Linear" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ fontSize: 13 }}>Vaqtini belgilab yuborish</strong>
          <span style={{ fontSize: 11, opacity: 0.7 }}>
            Belgilangan vaqtda jo'natish
          </span>
        </div>
      </button>
      <button
        type="button"
        className="send-context-menu-item"
        onClick={() => {
          setShowSendMenu(false);
          void sendMessage({ silent: true });
          toast("Ovozsiz yuborildi");
        }}
      >
        <VolumeCross size={18} variant="Linear" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <strong style={{ fontSize: 13 }}>Ovozsiz yuborish</strong>
          <span style={{ fontSize: 11, opacity: 0.7 }}>
            Bildirishnoma ovozisiz boradi
          </span>
        </div>
      </button>
    </div>
  );
}
