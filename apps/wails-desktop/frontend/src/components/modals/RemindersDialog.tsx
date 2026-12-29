import { Add, Call, MessageText1, Microphone2, Trash } from "iconsax-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import type { Socket } from "socket.io-client";
import { clock, dateField, DAY_NAMES, deleteReminder, describeTime, EVERY_DAY, loadReminders, type Reminder, type ReminderWay, saveReminder, timeLeft, WORKDAYS } from "../../lib/reminders";
import { errorText } from "../../lib/myBots";
import { DateField } from "../pickers/DateField";
import { TimeField } from "../pickers/TimeField";
import { Dialog } from "../window/Dialog";

const WAYS: { id: ReminderWay; label: string; Icon: typeof Call }[] = [
  { id: "CALL", label: "Menga qo'ng'iroq qil", Icon: Call },
  { id: "VOICE", label: "Ovozli xabar", Icon: Microphone2 },
  { id: "TEXT", label: "Matn", Icon: MessageText1 },
];

type Repeat = "once" | "daily" | "workdays" | "days";
const REPEATS: { id: Repeat; label: string }[] = [
  { id: "once", label: "Bir marta" },
  { id: "daily", label: "Har kuni" },
  { id: "workdays", label: "Ish kunlari" },
  { id: "days", label: "Kunlarni tanlash" },
];
const repeatOf = (days: number[]): Repeat =>
  days.length === 0 ? "once" : days.length === 7 ? "daily" : days.join() === WORKDAYS.join() ? "workdays" : "days";

type RemindersDialogProps = { socket: Socket | null; onClose: () => void };

/** The planner: what the reminder bot will tell, and when. */
export function RemindersDialog({ socket, onClose }: RemindersDialogProps) {
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** The one being changed, or "new". */
  const [open, setOpen] = useState<Reminder | "new" | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const load = () =>
      loadReminders().then(
        (list) => {
          setReminders(list);
          setFailed(false);
        },
        () => setFailed(true),
      );
    void load();
    socket?.on("reminders:changed", load);
    return () => {
      socket?.off("reminders:changed", load);
    };
  }, [socket]);

  const remove = async (id: number) => {
    try {
      await deleteReminder(id);
      setReminders((list) => list?.filter((r) => r.id !== id) ?? null);
    } catch (error) {
      toast.error(errorText(error, "O'chirilmadi"));
    }
  };

  if (open) {
    return (
      <Dialog label="Eslatma" className="create-group-dialog reminders-dialog" onClose={onClose}>
        <ReminderForm
          key={open === "new" ? "new" : open.id}
          reminder={open === "new" ? null : open}
          onBack={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            loadReminders().then(setReminders, () => undefined);
          }}
        />
      </Dialog>
    );
  }

  return (
    <Dialog label="Eslatmalar" className="create-group-dialog reminders-dialog" onClose={onClose}>
      <h3>Eslatmalar</h3>
      {failed && !reminders && <p className="reminders-empty">Yuklanmadi. Internetni tekshirib, qayta oching.</p>}
      {reminders?.length === 0 && <p className="reminders-empty">Vaqtni belgilang, bot o'sha paytda yozadi yoki qo'ng'iroq qiladi.</p>}
      {reminders && reminders.length > 0 && (
        <div className="pick-list">
          {reminders.map((r) => {
            const { Icon, label } = WAYS.find((way) => way.id === r.way)!;
            return (
              <div key={r.id} className="reminder-row">
                <button type="button" className="pick-row" onClick={() => setOpen(r)}>
                  <span className="pick-avatar game-avatar" title={label}>
                    <Icon size={20} variant="Linear" color="currentColor" />
                  </span>
                  <span className="pick-name">
                    <span>{r.text}</span>
                    <small className="reminder-time">
                      <span>{describeTime(r, now)}</span>
                      <span>{timeLeft(r, now)}</span>
                    </small>
                  </span>
                </button>
                <button type="button" className="reminder-delete" aria-label={`O'chirish: ${r.text}`} title="O'chirish" onClick={() => void remove(r.id)}>
                  <Trash size={18} variant="Linear" color="currentColor" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <div className="confirm-actions">
        <button type="button" onClick={onClose}>
          Yopish
        </button>
        <button type="button" className="primary reminder-add" onClick={() => setOpen("new")}>
          <Add size={18} variant="Linear" color="currentColor" />
          Yangi eslatma
        </button>
      </div>
    </Dialog>
  );
}

/** In half an hour, on a round five minutes. */
function soon() {
  const step = 5 * 60_000;
  return new Date(Math.ceil((Date.now() + 30 * 60_000) / step) * step);
}

function ReminderForm({ reminder, onBack, onSaved }: { reminder: Reminder | null; onBack: () => void; onSaved: () => void }) {
  const [text, setText] = useState(reminder?.text ?? "");
  const [way, setWay] = useState<ReminderWay>(reminder?.way ?? "CALL");
  const [repeat, setRepeat] = useState<Repeat>(repeatOf(reminder?.days ?? []));
  const [days, setDays] = useState<number[]>(reminder?.days ?? []);
  const [first] = useState(() => (reminder && reminder.days.length === 0 ? new Date((reminder.againAt ?? reminder.nextAt)!) : soon()));
  const [date, setDate] = useState(() => dateField(first));
  const [time, setTime] = useState(() => clock(reminder?.days.length ? reminder.minuteOfDay : first.getHours() * 60 + first.getMinutes()));
  const [busy, setBusy] = useState(false);

  const chosen = { once: [], daily: EVERY_DAY, workdays: WORKDAYS, days }[repeat];
  const canSave = text.trim() && time && (repeat === "once" ? date : chosen.length > 0);

  const save = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    try {
      await saveReminder({ text: text.trim(), way, time, days: chosen, ...(repeat === "once" && { date }) }, reminder?.id);
      onSaved();
    } catch (error) {
      toast.error(errorText(error, "Saqlanmadi. Internetni tekshiring."));
      setBusy(false);
    }
  };

  return (
    <>
      <h3>{reminder ? "Eslatmani o'zgartirish" : "Yangi eslatma"}</h3>
      <form
        id="reminder-form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input type="text" placeholder="Nima qilish kerak" aria-label="Nima qilish kerak" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        <Choice label="Takrorlash" options={REPEATS} value={repeat} onChange={setRepeat} />
        {repeat === "days" && (
          <div className="team-size reminder-days" role="group" aria-label="Hafta kunlari">
            <div>
              {EVERY_DAY.map((day) => (
                <button
                  key={day}
                  type="button"
                  role="checkbox"
                  aria-checked={days.includes(day)}
                  onClick={() => setDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()))}
                >
                  {DAY_NAMES[day - 1]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="reminder-when">
          {repeat === "once" && <DateField label="Sana" min={dateField(new Date())} value={date} onChange={setDate} />}
          <TimeField label="Vaqt" value={time} onChange={setTime} />
        </div>
        <Choice label="Qanday eslatay" options={WAYS} value={way} onChange={setWay} />
      </form>
      <div className="confirm-actions">
        <button type="button" onClick={onBack}>
          Orqaga
        </button>
        <button type="submit" form="reminder-form" className="primary" disabled={!canSave || busy}>
          Saqlash
        </button>
      </div>
    </>
  );
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div className="team-size" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map((option) => (
          <button key={option.id} type="button" role="radio" aria-checked={value === option.id} onClick={() => onChange(option.id)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
