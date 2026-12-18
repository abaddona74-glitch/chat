import type { ReactNode } from "react";

/** A titled card of setting rows. */
export function Group({
  title,
  note,
  children,
}: {
  title?: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="st-group">
      {title && <h4>{title}</h4>}
      <div className="st-card">{children}</div>
      {note && <p className="st-note">{note}</p>}
    </section>
  );
}

/** One setting: label on the left, control on the right. */
export function Row({
  label,
  hint,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="st-row">
      <div className="st-row-text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      {children && <div className="st-row-control">{children}</div>}
    </div>
  );
}

/** A setting that is on or off; the whole row can be clicked. */
export function SwitchRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <label className={`st-row st-switch-row${disabled ? " disabled" : ""}`}>
      <span className="st-row-text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
      <span className="toggle-switch">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={onChange}
        />
        <span className="toggle-slider" />
      </span>
    </label>
  );
}
