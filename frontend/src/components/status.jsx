import { elapsed } from "@backend/lib/settings";
import { duration, useSettings } from "@/lib/format";
import { Badge } from "./ui/kit";

export const STATUS = {
  completed: { label: "Completed", tone: "green" },
  done: { label: "In store", tone: "green" },
  progress: { label: "In progress", tone: "blue" },
  waiting: { label: "Waiting", tone: "amber" },
  held: { label: "Held", tone: "red" },
  none: { label: "Not reached", tone: "grey" },
};
export const StatusBadge = ({ status }) => <Badge tone={STATUS[status].tone} dot={status !== "none"}>{STATUS[status].label}</Badge>;

/** "Waiting 39 min", in amber once it is too long. */
export function Waiting({ instrument, now }) {
  const settings = useSettings();
  const time = elapsed(instrument.since, now, settings);
  const long = time > settings.waitLimitMinutes * 60_000;
  const text = `Waiting ${duration(time)}`;
  return long ? <Badge tone="amber">{text}</Badge> : <span className="text-sm text-grey">{text}</span>;
}
export const nowAt = (i) => (i.state === "done" ? "In store" : `Step ${i.step}`);
