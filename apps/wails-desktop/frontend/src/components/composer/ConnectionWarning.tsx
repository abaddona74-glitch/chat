import { Clock } from "iconsax-react";

type ConnectionWarningProps = {
  networkOnline: boolean;
};

export function ConnectionWarning({
  networkOnline,
}: ConnectionWarningProps) {
  return (
    <div
      className="composer-connection-warning"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        justifyContent: "center",
      }}
    >
      <Clock size="14" variant="Linear" />
      <span>
        {!networkOnline
          ? "Internet aloqasi yo'q. Yozgan xabarlaringiz internet tiklanganda avtomatik yuboriladi."
          : "Aloqa tiklanmoqda... Xabarlaringiz navbatga olindi."}
      </span>
    </div>
  );
}
