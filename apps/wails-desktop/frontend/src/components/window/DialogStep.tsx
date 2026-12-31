import type { ReactNode } from "react";
import type { Send2 } from "iconsax-react";

type DialogStepProps = {
  icon: typeof Send2;
  title: string;
  text: string;
  isProblem?: boolean;
  children?: ReactNode;
};

/** The top of a window that asks one thing: an icon, a heading and a sentence. Goes in a `dialog-step` window. */
export function DialogStep({ icon: Icon, title, text, isProblem, children }: DialogStepProps) {
  return (
    <>
      <span className={`dialog-step-icon${isProblem ? " problem" : ""}`}>
        <Icon size={26} variant="Linear" color="currentColor" />
      </span>
      <div className="dialog-step-text">
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
      {children}
    </>
  );
}
