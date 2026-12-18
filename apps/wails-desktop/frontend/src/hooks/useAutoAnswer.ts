import { Dispatch, SetStateAction, useState, useRef, useCallback } from "react";
import { DEFAULT_AUTO_ANSWER_CONFIG } from "../components/modals/AutoAnswerModal";
import { AutoAnswerConfig, PublicUser } from "../types";

type AutoAnswerOptions = {
  setShowDeviceSettings: Dispatch<SetStateAction<boolean>>;
};

/** Auto-answer settings and their dialog. */
export function useAutoAnswer({
  setShowDeviceSettings,
}: AutoAnswerOptions) {
  // ── AUTO-ANSWER (AVTO-JAVOBGICH) STATE ──
  const [autoAnswerConfig, setAutoAnswerConfig] = useState<AutoAnswerConfig>(() => {
    try {
      const raw = localStorage.getItem("chat_auto_answer_config");
      if (raw) return { ...DEFAULT_AUTO_ANSWER_CONFIG, ...JSON.parse(raw) };
    } catch { }
    return DEFAULT_AUTO_ANSWER_CONFIG;
  });
  const autoAnswerConfigRef = useRef<AutoAnswerConfig>(autoAnswerConfig);
  autoAnswerConfigRef.current = autoAnswerConfig;
  const [isAutoAnswerModalOpen, setIsAutoAnswerModalOpen] = useState(false);
  const [autoAnswerAnchor, setAutoAnswerAnchor] = useState<{ top: number; right: number } | null>(null);

  const updateAutoAnswerConfig = useCallback((next: AutoAnswerConfig) => {
    setAutoAnswerConfig(next);
    autoAnswerConfigRef.current = next;
    try {
      localStorage.setItem("chat_auto_answer_config", JSON.stringify(next));
    } catch { }
  }, []);

  // Per-person auto-answer switch in the profile panel.
  const toggleAutoAnswerFor = (user: PublicUser) => {
    const cfg = autoAnswerConfig;
    if (cfg.enabled && cfg.mode === "all") {
      // Everyone is covered; one person can only be changed in the full settings.
      setAutoAnswerAnchor(null);
      setShowDeviceSettings(false);
      setIsAutoAnswerModalOpen(true);
      return;
    }
    if (cfg.enabled && cfg.selectedUserIds.includes(user.id)) {
      const rest = cfg.selectedUserIds.filter((id) => id !== user.id);
      updateAutoAnswerConfig({ ...cfg, selectedUserIds: rest, enabled: rest.length > 0 });
      return;
    }
    // Turning it on from "off" must not switch on people picked earlier: it opens the mic.
    updateAutoAnswerConfig({
      ...cfg,
      enabled: true,
      mode: "selected",
      selectedUserIds: cfg.enabled ? [...cfg.selectedUserIds, user.id] : [user.id],
    });
  };

  return {
    autoAnswerConfig,
    autoAnswerConfigRef,
    updateAutoAnswerConfig,
    isAutoAnswerModalOpen,
    setIsAutoAnswerModalOpen,
    autoAnswerAnchor,
    setAutoAnswerAnchor,
    toggleAutoAnswerFor,
  };
}
