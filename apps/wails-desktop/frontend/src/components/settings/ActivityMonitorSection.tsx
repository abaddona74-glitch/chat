import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { API_URL } from "../../lib/api";
import {
  ActivityMonitorStatus,
  GetActivityMonitorStatus,
  InstallActivityMonitor,
  UninstallActivityMonitor,
  RestartActivityMonitor,
  BrowserOpenURL,
  isWailsRuntime,
} from "../../platform/bridge";
import { Group, Row, SwitchRow } from "./SettingsParts";

const EMPTY: ActivityMonitorStatus = {
  installed: false,
  running: false,
  state: "unknown",
  exePath: "",
  dataDir: "",
  hasAuth: false,
  queued: 0,
  lastLog: "",
};

function stateLabel(status: ActivityMonitorStatus) {
  if (status.running) return "Ishlayapti";
  if (status.installed) return "O'rnatilgan, to'xtagan";
  if (status.state === "not_installed") return "O'rnatilmagan";
  if (status.state === "unsupported") return "Bu kompyuterda ishlamaydi";
  return status.state || "Noma'lum";
}

export function ActivityMonitorSection() {
  const [status, setStatus] = useState<ActivityMonitorStatus>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const pollRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const next = await GetActivityMonitorStatus();
    setStatus(next);
    setLoaded(true);
    return next;
  }, []);

  useEffect(() => {
    if (!isWailsRuntime) return;
    void refresh();
    pollRef.current = window.setInterval(() => {
      if (busy) return;
      void GetActivityMonitorStatus().then(setStatus);
    }, 5000);
    return () => {
      if (pollRef.current !== null) window.clearInterval(pollRef.current);
    };
  }, [refresh, busy]);

  if (!isWailsRuntime) return null;

  const handleEnable = async () => {
    setBusy(true);
    const t = toast.loading("Fon kuzatuvchisi o'rnatilmoqda…");
    try {
      const result = await InstallActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Fon kuzatuvchisi o'rnatildi", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    const t = toast.loading("Fon kuzatuvchisi o'chirilmoqda…");
    try {
      const result = await UninstallActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Fon kuzatuvchisi o'chirildi", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestart = async () => {
    setBusy(true);
    const t = toast.loading("Kuzatuvchi qayta ishga tushmoqda…");
    try {
      const result = await RestartActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Kuzatuvchi qayta ishga tushdi", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const enabled = status.installed;

  return (
    <Group title="Faollik kuzatuvi">
      <SwitchRow
        label="Faollikni kuzatish"
        hint="Har 15 soniyada faol dastur, oyna nomi va bo'sh turgan vaqtni yozib boradi, ilova yopiq bo'lsa ham"
        checked={enabled}
        disabled={busy}
        onChange={() => {
          if (!busy) void (enabled ? handleDisable() : handleEnable());
        }}
      />
      {loaded && (
        <Row
          label={
            <span className={`st-status${status.running ? " ok" : enabled ? " warn" : ""}`}>
              {stateLabel(status)}
            </span>
          }
          hint={
            status.error ||
            `${status.hasAuth ? "Ulangan" : "Sinxronlash uchun hisobga kiring"}, navbatda ${status.queued} ta`
          }
        >
          {enabled && (
            <button
              type="button"
              className="st-btn"
              onClick={() => void handleRestart()}
              disabled={busy}
              title={status.lastLog || undefined}
            >
              Qayta ishga tushirish
            </button>
          )}
          <button
            type="button"
            className="st-btn"
            onClick={() => BrowserOpenURL(`${API_URL}/monitor`)}
          >
            Tarixni ko'rish
          </button>
        </Row>
      )}
    </Group>
  );
}
