import { Fragment } from "react";
import { hasStrongFilter, MicFilterKey, MicFilters } from "../../lib/micFilters";
import { useStrongModelDownload } from "../../lib/strongNoiseModel";
import { ProgressRing } from "../media/ProgressRing";

interface Props {
  enabled: boolean;
  filters: MicFilters;
  onChange: (filters: MicFilters) => void;
}

const OWN: [MicFilterKey, string, string][] = [
  ["noise", "Fon shovqini", "Ventilyator, ko'cha, shitirlash"],
  ["keys", "Klaviatura va sichqoncha", "Tugma bosilgan ovozlar"],
  ["gate", "Jim turganda yopish", "Gapirmasangiz, hech narsa ketmaydi"],
  ["level", "Ovozni tekislash", "Past va baland gap bir xil eshitiladi"],
];
const STRONG: [MicFilterKey, string, string] = [
  "strong",
  "Kuchli rejim",
  "Gapirganda ham klaviatura past eshitiladi, ovoz biroz o'zgaradi",
];
const BROWSER: [MicFilterKey, string, string][] = [
  ["echo", "Aks-sado", "Karnaydagi ovoz qaytib ketmaydi"],
  ["autoGain", "Avtomatik balandlik", "Mikrofon kuchini o'zi sozlaydi"],
];

export function MicFilterList({ enabled, filters, onChange }: Props) {
  const percent = useStrongModelDownload();
  const row = ([key, title, hint]: [MicFilterKey, string, string], disabled: boolean) => (
    <button
      key={key}
      type="button"
      role="switch"
      aria-checked={filters[key] && !disabled}
      disabled={disabled}
      className="mf-row"
      onClick={() => onChange({ ...filters, [key]: !filters[key] })}
    >
      <span className="mf-text">
        <span className="mf-title">{title}</span>
        <span className="mf-hint">
          {key === "strong" && percent !== null ? `Yuklanmoqda: ${percent}%, 12 MB, bir marta` : hint}
        </span>
      </span>
      {key === "strong" && percent !== null && <ProgressRing percent={percent} size={18} />}
      <span className="mf-switch" aria-hidden="true" />
    </button>
  );
  return (
    <div className="mf-list">
      {OWN.map((f) => (
        <Fragment key={f[0]}>
          {row(f, !enabled)}
          {f[0] === "noise" && hasStrongFilter && row(STRONG, !enabled || !filters.noise)}
        </Fragment>
      ))}
      <div className="mf-sep">Keyingi qo'ng'iroqdan ishlaydi</div>
      {BROWSER.map((f) => row(f, false))}
    </div>
  );
}
