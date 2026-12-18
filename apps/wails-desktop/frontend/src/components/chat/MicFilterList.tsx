import { MicFilterKey, MicFilters } from "../../lib/micFilters";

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
const BROWSER: [MicFilterKey, string, string][] = [
  ["echo", "Aks-sado", "Karnaydagi ovoz qaytib ketmaydi"],
  ["autoGain", "Avtomatik balandlik", "Mikrofon kuchini o'zi sozlaydi"],
];

export function MicFilterList({ enabled, filters, onChange }: Props) {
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
        <span className="mf-hint">{hint}</span>
      </span>
      <span className="mf-switch" aria-hidden="true" />
    </button>
  );
  return (
    <div className="mf-list">
      {OWN.map((f) => row(f, !enabled))}
      <div className="mf-sep">Keyingi qo'ng'iroqdan ishlaydi</div>
      {BROWSER.map((f) => row(f, false))}
    </div>
  );
}
