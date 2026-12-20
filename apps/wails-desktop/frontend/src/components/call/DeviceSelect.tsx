const VIRTUAL = /voicemeeter|vb-audio|virtual|audiorelay|cable (in|out)put/i;

/** Devices that programs such as Voicemeeter create are listed apart from the real ones. */
export function DeviceSelect({
  label,
  devices,
  value,
  onChange,
}: {
  label: string;
  devices: MediaDeviceInfo[];
  value: string;
  onChange: (deviceId: string) => void;
}) {
  // The system lists its device for calls a second time.
  const shown = devices.filter((d) => d.deviceId !== "communications" || value === d.deviceId);
  const isVirtual = (d: MediaDeviceInfo) => d.deviceId !== "default" && VIRTUAL.test(d.label);
  const real = shown.filter((d) => !isVirtual(d));
  const virtual = shown.filter(isVirtual);
  const option = (d: MediaDeviceInfo) => (
    <option key={d.deviceId} value={d.deviceId}>
      {d.label.replace(/^Default - /, "Standart: ") || `${label} ${d.deviceId.slice(0, 8)}`}
    </option>
  );
  return (
    <select
      className="aud-select"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {virtual.length === 0 ? (
        real.map(option)
      ) : (
        <>
          {real.length > 0 && <optgroup label={label}>{real.map(option)}</optgroup>}
          <optgroup label="Dasturlar yaratgan (virtual)">{virtual.map(option)}</optgroup>
        </>
      )}
    </select>
  );
}
