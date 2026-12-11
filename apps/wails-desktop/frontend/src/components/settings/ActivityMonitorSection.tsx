import React, { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Activity, Clock, Cpu, Refresh, ShieldTick, CloseCircle, Export } from "iconsax-react";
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

function stateColor(status: ActivityMonitorStatus) {
  if (status.running) return "#22c55e";
  if (status.installed) return "#f59e0b";
  return "#94a3b8";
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
    <div style={{ marginTop: 18 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "12px 14px",
          borderRadius: 12,
          border: "1px solid rgba(148,163,184,0.22)",
          background: "rgba(148,163,184,0.06)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <Activity size="18" variant="Bulk" color="#6366f1" />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>Activity monitoring</div>
            <div style={{ fontSize: 12, opacity: 0.7 }}>
              Tracks active app, window title and idle time every 15s, even when the app is closed.
            </div>
          </div>
        </div>

        <label className="toggle-switch" style={{ flexShrink: 0 }}>
          <input
            type="checkbox"
            checked={enabled}
            disabled={busy}
            onChange={() => {
              if (busy) return;
              void (enabled ? handleDisable() : handleEnable());
            }}
          />
          <span className="toggle-slider" />
        </label>
      </div>

      {loaded && (
        <div
          style={{
            marginTop: 8,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 10,
            fontSize: 12,
            opacity: 0.85,
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: stateColor(status),
                display: "inline-block",
              }}
            />
            {stateLabel(status)}
          </span>

          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Clock size="13" variant="Linear" />
            {status.queued} queued
          </span>

          {!status.hasAuth && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#f59e0b" }}>
              <CloseCircle size="13" variant="Linear" />
              Sign in to sync
            </span>
          )}

          {status.hasAuth && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#22c55e" }}>
              <ShieldTick size="13" variant="Linear" />
              Authorized
            </span>
          )}

          {status.installed && (
            <button
              type="button"
              onClick={() => void handleRestart()}
              disabled={busy}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                background: "transparent",
                border: "1px solid rgba(148,163,184,0.35)",
                borderRadius: 8,
                padding: "3px 8px",
                color: "inherit",
                cursor: busy ? "default" : "pointer",
              }}
            >
              <Refresh size="13" variant="Linear" />
              Restart
            </button>
          )}

          <button
            type="button"
            onClick={() => BrowserOpenURL(`${API_URL}/monitor`)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              background: "transparent",
              border: "1px solid rgba(148,163,184,0.35)",
              borderRadius: 8,
              padding: "3px 8px",
              color: "inherit",
              cursor: "pointer",
            }}
          >
            <Export size="13" variant="Linear" />
            View history
          </button>
        </div>
      )}

      {status.error && (
        <div style={{ marginTop: 6, fontSize: 12, color: "#ef4444" }}>{status.error}</div>
      )}

      {loaded && status.lastLog && (
        <div
          style={{
            marginTop: 6,
            fontSize: 11,
            opacity: 0.55,
            fontFamily: "monospace",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={status.lastLog}
        >
          <Cpu size="11" variant="Linear" style={{ marginRight: 5, verticalAlign: "-1px" }} />
          {status.lastLog}
        </div>
      )}
    </div>
  );
}
