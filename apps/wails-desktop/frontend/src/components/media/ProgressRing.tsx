type ProgressRingProps = {
  percent: number;
  size: number;
  /** Writes the number in the middle. */
  label?: boolean;
};

const R = 16;
const LENGTH = 2 * Math.PI * R;

/** A turning circle that fills up, as in Telegram. */
export function ProgressRing({ percent, size, label }: ProgressRingProps) {
  return (
    <div
      className="progress-ring"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle className="track" cx="18" cy="18" r={R} />
        {/* Never empty, so the turning shows from the start. */}
        <circle
          className="fill"
          cx="18"
          cy="18"
          r={R}
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - Math.max(5, percent) / 100)}
        />
      </svg>
      {label && <b>{Math.round(percent)}%</b>}
    </div>
  );
}
