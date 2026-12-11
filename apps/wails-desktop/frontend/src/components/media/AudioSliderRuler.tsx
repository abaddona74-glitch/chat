export function AudioSliderRuler({
  onSelect,
}: {
  onSelect: (val: number) => void;
}) {
  const marks = [];
  for (let pct = 0; pct <= 200; pct += 5) {
    const isMajor = pct % 50 === 0;
    const isMedium = pct % 10 === 0 && !isMajor;
    const isCenter = pct === 100;
    const pos = (pct / 200) * 100;
    marks.push(
      <div
        key={pct}
        className={`ruler-mark ${isMajor ? "mark-major" : isMedium ? "mark-medium" : "mark-minor"} ${isCenter ? "mark-center" : ""}`}
        style={{ left: `${pos}%` }}
        title={`${pct}%`}
        onClick={() => onSelect(pct / 100)}
      />,
    );
  }

  return (
    <div className="audio-ruler-wrap">
      <div className="audio-ruler-track">{marks}</div>
      <div className="audio-ruler-numbers">
        <span onClick={() => onSelect(0)} title="0%">
          0%
        </span>
        <span onClick={() => onSelect(0.5)} title="50%">
          50%
        </span>
        <span
          className="center-badge"
          onClick={() => onSelect(1.0)}
          title="100% (Standart)"
        >
          100% (Standart)
        </span>
        <span onClick={() => onSelect(1.5)} title="150%">
          150%
        </span>
        <span onClick={() => onSelect(2.0)} title="200%">
          200%
        </span>
      </div>
    </div>
  );
}
