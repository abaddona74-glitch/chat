import { SelectField } from "../pickers/SelectField";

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
  const option = (d: MediaDeviceInfo) => ({
    value: d.deviceId,
    label: d.label.replace(/^Default - /, "Standart: ") || `${label} ${d.deviceId.slice(0, 8)}`,
  });
  return (
    <SelectField
      label={label}
      className="wide"
      value={value}
      onChange={onChange}
      options={
        virtual.length === 0
          ? real.map(option)
          : [
              ...(real.length > 0 ? [{ title: label, options: real.map(option) }] : []),
              { title: "Dasturlar yaratgan (virtual)", options: virtual.map(option) },
            ]
      }
    />
  );
}
