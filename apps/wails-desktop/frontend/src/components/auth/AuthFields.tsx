import { useEffect, useState } from "react";
import { Eye, EyeSlash } from "iconsax-react";

type FieldProps = {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
};

export function EmailField({ label = "Email manzil", ...props }: FieldProps & { label?: string }) {
  return (
    <input
      type="email"
      placeholder={label}
      aria-label={label}
      autoComplete="email"
      autoCapitalize="none"
      spellCheck={false}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value)}
      autoFocus={props.autoFocus}
      required
    />
  );
}

export function PasswordField({
  label = "Parol",
  isNew = false,
  ...props
}: FieldProps & { label?: string; isNew?: boolean }) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeSlash : Eye;
  return (
    <div className="password-field">
      <input
        type={shown ? "text" : "password"}
        placeholder={label}
        aria-label={label}
        autoComplete={isNew ? "new-password" : "current-password"}
        minLength={isNew ? 6 : undefined}
        maxLength={isNew ? 64 : undefined}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        autoFocus={props.autoFocus}
        required
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Parolni yashirish" : "Parolni ko'rsatish"}
        title={shown ? "Parolni yashirish" : "Parolni ko'rsatish"}
      >
        <Icon size={18} variant="Linear" color="currentColor" />
      </button>
    </div>
  );
}

/** Six digits from a letter or an authenticator. Spaces copied along with them are dropped. */
export function CodeField({ label, ...props }: FieldProps & { label: string }) {
  return (
    <input
      type="text"
      className="code-field"
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder={label}
      aria-label={label}
      pattern="[0-9]{6}"
      title="6 ta raqam"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      autoFocus={props.autoFocus}
      required
    />
  );
}

const WAIT_SEC = 60;

/** Asks for another code, not more often than once a minute. */
export function ResendButton({ onResend }: { onResend: () => Promise<boolean> }) {
  const [left, setLeft] = useState(WAIT_SEC);
  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft(left - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);
  return (
    <button
      type="button"
      className="btn-link"
      disabled={left > 0}
      onClick={async () => {
        setLeft(WAIT_SEC);
        if (!(await onResend())) setLeft(0);
      }}
    >
      {left > 0 ? `Kodni qayta yuborish (${left} s)` : "Kodni qayta yuborish"}
    </button>
  );
}
