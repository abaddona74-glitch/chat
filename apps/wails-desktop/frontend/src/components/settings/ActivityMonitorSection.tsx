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
  if (status.running) return "Running";
  if (status.installed) return "Installed · stopped";
  if (status.state === "not_installed") return "Not installed";
  return status.state || "Unknown";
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
    const t = toast.loading("Installing background monitor…");
    try {
      const result = await InstallActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Background monitor installed", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    const t = toast.loading("Removing background monitor…");
    try {
      const result = await UninstallActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Background monitor removed", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRestart = async () => {
    setBusy(true);
    const t = toast.loading("Restarting monitor…");
    try {
      const result = await RestartActivityMonitor();
      setStatus(result.status);
      if (result.error) {
        toast.error(result.error, { id: t });
      } else {
        toast.success("Monitor restarted", { id: t });
      }
    } finally {
      setBusy(false);
    }
  };

  const enabled = status.installed;

  return (
    <Group title="Activity monitoring">
      <SwitchRow
        label="Track activity"
        hint="Records the active app, window title and idle time every 15 seconds, even when the app is closed"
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
            `${status.hasAuth ? "Authorized" : "Sign in to sync"}, ${status.queued} queued`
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
              Restart
            </button>
          )}
          <button
            type="button"
            className="st-btn"
            onClick={() => BrowserOpenURL(`${API_URL}/monitor`)}
          >
            View history
          </button>
        </Row>
      )}
    </Group>
  );
}
