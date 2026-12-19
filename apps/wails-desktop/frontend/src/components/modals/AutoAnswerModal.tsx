import React, { useState, useRef } from "react";
import toast from "react-hot-toast";
import {
  CallCalling,
  CloseCircle,
  SearchNormal1,
  Play,
  Stop,
  Microphone2,
  ArrowDown2,
  ArrowUp2,
} from "iconsax-react";
import { AutoAnswerConfig, AutoAnswerVoice, PublicUser } from "../../types";
import { API_URL } from "../../lib/api";
import { loadGreeting, saveGreeting, type GreetingRecording } from "../../lib/greetingRecording";
import { GreetingRecorder } from "./GreetingRecorder";

export interface VoiceOption {
  id: AutoAnswerVoice;
  name: string;
  title: string;
  badge: string;
  badgeColor: string;
  desc: string;
  gender: "Erkak" | "Ayol";
  tag: string;
}

export const AVAILABLE_VOICES: VoiceOption[] = [
  {
    id: "en-US-BrianMultilingualNeural",
    name: "Brian",
    gender: "Erkak",
    tag: "Tabiiy",
    title: "1. Brian (Multilingual AI - Erkak)",
    badge: "Tabiiy va jonli",
    badgeColor: "#10b981",
    desc: "Yangi avlod Multilingual inson ovozi, tabiiy nafas va jonli urg'u",
  },
  {
    id: "en-US-AvaMultilingualNeural",
    name: "Ava",
    gender: "Ayol",
    tag: "Samimiy",
    title: "2. Ava (Multilingual AI - Ayol)",
    badge: "Mayin va samimiy",
    badgeColor: "#ec4899",
    desc: "Yangi avlod Multilingual ayol ovozi, juda samimiy va muloyim",
  },
  {
    id: "uz-UZ-SardorNeural",
    name: "Sardor",
    gender: "Erkak",
    tag: "O'zbekcha",
    title: "3. Sardor (Standart O'zbekcha)",
    badge: "O'zbekcha (Erkak)",
    badgeColor: "#0284c7",
    desc: "Microsoft standart o'zbek tili diktori",
  },
  {
    id: "uz-UZ-MadinaNeural",
    name: "Madina",
    gender: "Ayol",
    tag: "O'zbekcha",
    title: "4. Madina (Standart O'zbekcha)",
    badge: "O'zbekcha (Ayol)",
    badgeColor: "#8b5cf6",
    desc: "Microsoft standart o'zbek tili ayol diktori",
  },
  {
    id: "en-US-AndrewMultilingualNeural",
    name: "Andrew",
    gender: "Erkak",
    tag: "Radio",
    title: "5. Andrew (Radio / Podkast)",
    badge: "Radio va diktor",
    badgeColor: "#f59e0b",
    desc: "Vazmin, radio va podkast uslubidagi erkak ovozi",
  },
  {
    id: "en-US-EmmaMultilingualNeural",
    name: "Emma",
    gender: "Ayol",
    tag: "Quvnoq",
    title: "6. Emma (Samimiy Ayol)",
    badge: "Quvnoq ayol",
    badgeColor: "#14b8a6",
    desc: "Yengil, quvnoq va samimiy ayol ovozi",
  },
];

export const DEFAULT_AUTO_ANSWER_CONFIG: AutoAnswerConfig = {
  enabled: false,
  mode: "selected",
  selectedUserIds: [],
  delaySeconds: 2,
  source: "tts",
  voice: "en-US-BrianMultilingualNeural",
  greetingText:
    "Assalomu alaykum! Men hozir joyimda emasman, zarur ish bilan birozga chiqib ketgandim. Iltimos, birozdan so'ng qayta bog'laning yoki chatga xabar yozib qoldiring.",
  sendChatMessage: true,
  hangupAfterGreeting: true,
};

interface AutoAnswerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: AutoAnswerConfig;
  onSaveConfig: (nextConfig: AutoAnswerConfig) => void;
  users: PublicUser[];
  micDeviceId?: string;
  /** Viewport position of the panel's top-right corner (same spot as the audio panel). */
  anchor?: { top: number; right: number } | null;
}

const DEFAULT_ANCHOR = { top: 58, right: 8 };

export function AutoAnswerModal({
  isOpen,
  onClose,
  config,
  onSaveConfig,
  users,
  micDeviceId,
  anchor,
}: AutoAnswerModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [form, setForm] = useState<AutoAnswerConfig>({ ...config });
  const [searchQuery, setSearchQuery] = useState("");
  const [voiceListOpen, setVoiceListOpen] = useState(false);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);
  const [recording, setRecording] = useState<GreetingRecording | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    let current = true;
    setIsRecording(false);
    loadGreeting()
      .then((saved) => current && setRecording(saved))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [isOpen]);

  // Sync state whenever modal opens
  React.useEffect(() => {
    if (isOpen) {
      setForm({ ...config });
    } else {
      if (audioPreviewRef.current) {
        audioPreviewRef.current.pause();
        audioPreviewRef.current = null;
        setIsPlayingPreview(false);
        setPreviewingVoiceId(null);
      }
    }
  }, [isOpen, config]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || panelRef.current?.contains(target)) return;
      // The trigger button toggles the panel itself.
      if (target.closest?.("[data-auto-answer-trigger]")) return;
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutside, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutside, true);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleToggleUser = (userId: string) => {
    setForm((prev) => {
      const exists = prev.selectedUserIds.includes(userId);
      const nextUserIds = exists
        ? prev.selectedUserIds.filter((id) => id !== userId)
        : [...prev.selectedUserIds, userId];
      return { ...prev, selectedUserIds: nextUserIds };
    });
  };

  const handleApplyTemplate = (text: string) => {
    setForm((prev) => ({ ...prev, greetingText: text }));
  };

  const handlePlayVoicePreview = async (voiceId: string) => {
    if (isPlayingPreview && previewingVoiceId === voiceId && audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
      setIsPlayingPreview(false);
      setPreviewingVoiceId(null);
      return;
    }

    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current = null;
    }

    const textToPlay =
      form.greetingText.trim() ||
      "Assalomu alaykum! Hozir qo'ng'iroqqa javob bera olmayman, iltimos xabaringizni qoldiring.";

    try {
      setIsPlayingPreview(true);
      setPreviewingVoiceId(voiceId);

      const audioUrl = `${API_URL}/tts/synthesize?voice=${encodeURIComponent(
        voiceId,
      )}&text=${encodeURIComponent(textToPlay)}&rate=-5%`;

      const audio = new Audio(audioUrl);
      audioPreviewRef.current = audio;

      audio.onended = () => {
        setIsPlayingPreview(false);
        setPreviewingVoiceId(null);
      };

      audio.onerror = () => {
        setIsPlayingPreview(false);
        setPreviewingVoiceId(null);
        toast.error("Ovozni yuklashda xatolik yuz berdi");
      };

      await audio.play();
    } catch (err) {
      setIsPlayingPreview(false);
      setPreviewingVoiceId(null);
      console.error(err);
      toast.error("Ovozni ijro etishda xatolik yuz berdi");
    }
  };

  const ownVoice = form.source === "recording";

  const handleSave = async () => {
    if (form.enabled && ownVoice && !recording) {
      toast.error("Avval ovozingizni yozib oling");
      return;
    }
    try {
      await saveGreeting(recording);
    } catch {
      toast.error("Yozuvni saqlab bo'lmadi");
      return;
    }
    onSaveConfig(form);
    const selectedVoiceObj = AVAILABLE_VOICES.find((v) => v.id === form.voice);
    const voiceName = selectedVoiceObj ? selectedVoiceObj.name : form.voice;
    if (form.enabled) {
      toast.success(`Avto-javobgich yoqildi (${ownVoice ? "o'z ovozingiz" : `${voiceName} ovozi`})`);
    } else {
      toast("Avto-javobgich o'chirildi.", { icon: "ℹ️" });
    }
    onClose();
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      u.displayName.toLowerCase().includes(q) ||
      (u.username && u.username.toLowerCase().includes(q))
    );
  });

  const selectedVoice =
    AVAILABLE_VOICES.find((v) => v.id === form.voice) ?? AVAILABLE_VOICES[0];
  const isPlayingSelected = isPlayingPreview && previewingVoiceId === selectedVoice.id;
  const selectedCount = form.selectedUserIds.length;

  const statusText = !form.enabled
    ? "O'chirilgan"
    : form.mode === "all"
      ? "Yoqilgan · barcha qo'ng'iroqlar"
      : `Yoqilgan · ${selectedCount} kishi`;

  return (
    <div
      ref={panelRef}
      className="aa-dialog aa-popover"
      style={{
        top: (anchor ?? DEFAULT_ANCHOR).top,
        right: (anchor ?? DEFAULT_ANCHOR).right,
        maxHeight: `calc(100vh - ${(anchor ?? DEFAULT_ANCHOR).top + 12}px)`,
      }}
    >
      {/* Header */}
      <div className="aa-header">
        <div className={`aa-header-icon${form.enabled ? " on" : ""}`}>
          <CallCalling size="20" variant="Linear" color="currentColor" />
        </div>
        <div className="aa-header-text">
          <div className="aa-title">Avto-javobgich</div>
          <div className={`aa-subtitle${form.enabled ? " on" : ""}`}>{statusText}</div>
        </div>
        <Switch
          checked={form.enabled}
          onChange={(v) => setForm((prev) => ({ ...prev, enabled: v }))}
          label="Avto-javobgichni yoqish"
        />
        <button type="button" className="aa-icon-btn" onClick={onClose} title="Yopish (Esc)">
          <CloseCircle size="20" variant="Linear" color="currentColor" />
        </button>
      </div>

      <div className="aa-body">
        {/* Mode */}
        <div className="aa-label">Kimga javob beradi</div>
        <div className="aa-seg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={form.mode === "selected"}
            className={form.mode === "selected" ? "active" : ""}
            onClick={() => setForm((prev) => ({ ...prev, mode: "selected" }))}
          >
            Tanlangan do'stlar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={form.mode === "all"}
            className={form.mode === "all" ? "active" : ""}
            onClick={() => setForm((prev) => ({ ...prev, mode: "all" }))}
          >
            Hammaga
          </button>
        </div>

        {form.mode === "selected" && (
          <div className="aa-list">
            <div className="aa-search">
              <SearchNormal1 size="15" variant="Linear" color="currentColor" />
              <input
                type="text"
                placeholder="Qidirish…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <span className="aa-count">
                {selectedCount} / {users.length}
              </span>
              {selectedCount > 0 && (
                <button
                  type="button"
                  className="aa-clear"
                  onClick={() => setForm((prev) => ({ ...prev, selectedUserIds: [] }))}
                >
                  Tozalash
                </button>
              )}
            </div>
            <div className="aa-list-rows">
              {filteredUsers.length === 0 ? (
                <div className="aa-empty">Foydalanuvchilar topilmadi</div>
              ) : (
                filteredUsers.map((user) => {
                  const isSelected = form.selectedUserIds.includes(user.id);
                  return (
                    <div
                      key={user.id}
                      className={`aa-row${isSelected ? " selected" : ""}`}
                      onClick={() => handleToggleUser(user.id)}
                    >
                      <UserAvatar user={user} />
                      <div className="aa-row-name">
                        <span className="aa-row-title">{user.displayName}</span>
                        {user.username && (
                          <span className="aa-row-sub">@{user.username}</span>
                        )}
                      </div>
                      <Switch
                        checked={isSelected}
                        onChange={() => handleToggleUser(user.id)}
                        label={`${user.displayName} uchun avto-javob`}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Voice */}
        <div className="aa-label">Ovoz</div>
        <div className="aa-seg aa-source">
          <button
            type="button"
            aria-pressed={!ownVoice}
            className={ownVoice ? "" : "active"}
            disabled={isRecording}
            onClick={() => setForm((prev) => ({ ...prev, source: "tts" }))}
          >
            Tayyor ovoz
          </button>
          <button
            type="button"
            aria-pressed={ownVoice}
            className={ownVoice ? "active" : ""}
            onClick={() => setForm((prev) => ({ ...prev, source: "recording" }))}
          >
            O'z ovozim
          </button>
        </div>
        {ownVoice ? (
          <>
            <GreetingRecorder
              recording={recording}
              onChange={setRecording}
              onBusy={setIsRecording}
              micDeviceId={micDeviceId}
            />
            <p className="aa-note">
              Qo'ng'iroq qiluvchi go'shakni qo'ymaguncha qayta-qayta eshittiriladi.
            </p>
          </>
        ) : (
        <div className={`aa-voice${voiceListOpen ? " open" : ""}`}>
          <div
            className="aa-voice-current"
            onClick={() => setVoiceListOpen((v) => !v)}
            role="button"
            aria-expanded={voiceListOpen}
          >
            <Microphone2 size="16" variant="Linear" color="currentColor" />
            <span className="aa-voice-name">
              {selectedVoice.name} · {selectedVoice.gender} · {selectedVoice.tag}
            </span>
            <button
              type="button"
              className={`aa-play${isPlayingSelected ? " playing" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                void handlePlayVoicePreview(selectedVoice.id);
              }}
            >
              {isPlayingSelected ? (
                <Stop size="14" variant="Linear" color="currentColor" />
              ) : (
                <Play size="14" variant="Linear" color="currentColor" />
              )}
              <span>{isPlayingSelected ? "To'xtatish" : "Eshitish"}</span>
            </button>
            {voiceListOpen ? (
              <ArrowUp2 size="14" variant="Linear" color="currentColor" className="aa-chevron" />
            ) : (
              <ArrowDown2 size="14" variant="Linear" color="currentColor" className="aa-chevron" />
            )}
          </div>
          {voiceListOpen && (
            <div className="aa-voice-list">
              {AVAILABLE_VOICES.map((v) => {
                const isSelected = form.voice === v.id;
                const isPlayingThis = isPlayingPreview && previewingVoiceId === v.id;
                return (
                  <div
                    key={v.id}
                    className={`aa-row${isSelected ? " selected" : ""}`}
                    onClick={() => setForm((prev) => ({ ...prev, voice: v.id }))}
                  >
                    <span className={`aa-radio${isSelected ? " on" : ""}`} />
                    <div className="aa-row-name">
                      <span className="aa-row-title">{v.name}</span>
                      <span className="aa-row-sub">
                        {v.gender} · {v.desc}
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`aa-icon-btn small${isPlayingThis ? " playing" : ""}`}
                      title={`${v.name} ovozini eshitish`}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handlePlayVoicePreview(v.id);
                      }}
                    >
                      {isPlayingThis ? (
                        <Stop size="15" variant="Linear" color="currentColor" />
                      ) : (
                        <Play size="15" variant="Linear" color="currentColor" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        )}

        {/* Greeting */}
        {(!ownVoice || form.sendChatMessage) && (
          <>
        <div className="aa-label">{ownVoice ? "Chatga yoziladigan matn" : "Aytiladigan matn"}</div>
        <textarea
          className="aa-textarea"
          rows={3}
          value={form.greetingText}
          onChange={(e) => setForm((prev) => ({ ...prev, greetingText: e.target.value }))}
          placeholder="Hozir javob bera olmayman, chatga yozib qoldiring."
        />
        <div className="aa-chips">
          {GREETING_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              className={`aa-chip${form.greetingText === tpl.text ? " active" : ""}`}
              onClick={() => handleApplyTemplate(tpl.text)}
            >
              {tpl.label}
            </button>
          ))}
        </div>
          </>
        )}

        {/* Options */}
        <div className="aa-label">Qo'shimcha</div>
        <div className="aa-list">
          <div className="aa-row static">
            <div className="aa-row-name">
              <span className="aa-row-title">Ko'tarish kechikishi</span>
            </div>
            <select
              className="aa-select"
              value={form.delaySeconds}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  delaySeconds: parseInt(e.target.value, 10) || 2,
                }))
              }
            >
              <option value={1}>1 soniya</option>
              <option value={2}>2 soniya</option>
              <option value={4}>4 soniya</option>
              <option value={6}>6 soniya</option>
            </select>
          </div>
          <div
            className="aa-row"
            onClick={() =>
              setForm((prev) => ({ ...prev, sendChatMessage: !prev.sendChatMessage }))
            }
          >
            <div className="aa-row-name">
              <span className="aa-row-title">Chatga ham matn yozish</span>
            </div>
            <Switch
              checked={form.sendChatMessage}
              onChange={(v) => setForm((prev) => ({ ...prev, sendChatMessage: v }))}
              label="Chatga ham matn yozish"
            />
          </div>
          {!ownVoice && (
          <div
            className="aa-row"
            onClick={() =>
              setForm((prev) => ({ ...prev, hangupAfterGreeting: !prev.hangupAfterGreeting }))
            }
          >
            <div className="aa-row-name">
              <span className="aa-row-title">Matndan keyin go'shakni qo'yish</span>
            </div>
            <Switch
              checked={form.hangupAfterGreeting}
              onChange={(v) => setForm((prev) => ({ ...prev, hangupAfterGreeting: v }))}
              label="Matndan keyin go'shakni qo'yish"
            />
          </div>
          )}
        </div>
      </div>

      <div className="aa-footer">
        <button type="button" className="aa-btn" onClick={onClose}>
          Bekor
        </button>
        <button type="button" className="aa-btn primary" disabled={isRecording} onClick={() => void handleSave()}>
          Saqlash
        </button>
      </div>
    </div>
  );
}

const GREETING_TEMPLATES = [
  {
    label: "Chiqib ketdim (5 daqiqa)",
    text: "Assalomu alaykum! Men hozir birozga chiqib ketgandim, 5 daqiqadan so'ng qaytaman. Iltimos kuting yoki chatga yozib qoldiring.",
  },
  {
    label: "Mashinadaman",
    text: "Assalomu alaykum! Hozir rulda yoki yo'ldaman, ko'tarolmayman. Tez orada qayta qo'ng'iroq qilaman.",
  },
  {
    label: "Majlisdaman",
    text: "Assalomu alaykum! Men hozir muhim yig'ilishdaman, gaplasholmayman. Iltimos chatga yozing.",
  },
  {
    label: "10 daqiqada qaytaman",
    text: "Assalomu alaykum! Zarur ish bilan 10 daqiqaga joyimdan jildim. Iltimos, birozdan keyin qayta qiling.",
  },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`aa-switch${checked ? " on" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
    />
  );
}

const AVATAR_TINTS = [
  ["rgba(56,139,253,0.22)", "#7cc4ff"],
  ["rgba(163,113,247,0.22)", "#c9a8ff"],
  ["rgba(46,160,120,0.22)", "#8ee0bf"],
  ["rgba(240,136,62,0.22)", "#f5b07a"],
  ["rgba(219,97,162,0.22)", "#f2a6cf"],
];

function UserAvatar({ user }: { user: PublicUser }) {
  const [failed, setFailed] = useState(false);
  let hash = 0;
  for (let i = 0; i < user.id.length; i++) hash = (hash * 31 + user.id.charCodeAt(i)) | 0;
  const [bg, fg] = AVATAR_TINTS[Math.abs(hash) % AVATAR_TINTS.length];
  const src = user.avatarUrl
    ? /^https?:\/\//.test(user.avatarUrl)
      ? user.avatarUrl
      : `${API_URL}${user.avatarUrl}`
    : null;
  if (src && !failed) {
    return <img className="aa-avatar" src={src} alt="" onError={() => setFailed(true)} />;
  }
  return (
    <span className="aa-avatar" style={{ background: bg, color: fg }}>
      {(user.displayName || user.username || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}
