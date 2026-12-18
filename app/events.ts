type EventDate = {
  date: string;
  starts_at?: string | null;
  ends_at?: string | null;
};
const day = 86400000;
export function istInput(instant?: string | null) {
  return instant
    ? new Date(Date.parse(instant) + 19800000).toISOString().slice(0, 16)
    : "";
}
export function schedule(date: string, start: string, end: string) {
  if (!start && !end) return { starts_at: null, ends_at: null };
  const a = Date.parse(date + "T" + start + "+05:30"),
    b = Date.parse(end + "+05:30");
  if (!start || !end || !Number.isFinite(a) || !Number.isFinite(b) || a >= b)
    throw Error("Enter both times in IST, with the end after the start.");
  return {
    starts_at: new Date(a).toISOString(),
    ends_at: new Date(b).toISOString(),
  };
}
export function eventEnd(event: EventDate) {
  return event.ends_at
    ? Date.parse(event.ends_at)
    : Date.parse(event.date + "T00:00:00+05:30") + day;
}
export function eventLabel(event: EventDate) {
  const a = istInput(event.starts_at),
    b = istInput(event.ends_at);
  return a && b
    ? a.replace("T", " ") +
        " – " +
        (b.startsWith(event.date) ? b.slice(11) : b.replace("T", " ")) +
        " IST"
    : event.date;
}
function utc(date: string) {
  return new Date(date).toISOString().slice(0, 19).replace(/[-:]/g, "") + "Z";
}
export function calendar(event: EventDate & { name: string; path: string }) {
  const when =
    event.starts_at && event.ends_at
      ? ["DTSTART:" + utc(event.starts_at), "DTEND:" + utc(event.ends_at)]
      : [
          "DTSTART;VALUE=DATE:" + event.date.replaceAll("-", ""),
          "DTEND;VALUE=DATE:" +
            new Date(Date.parse(event.date) + day)
              .toISOString()
              .slice(0, 10)
              .replaceAll("-", ""),
        ];
  const summary = event.name
    .replaceAll("\\", "\\\\")
    .replace(/[,;]/g, "\\$&")
    .replace(/[\r\n]+/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Prayagraj Tech Community//EN",
    "BEGIN:VEVENT",
    "UID:" + event.path + "@ptc",
    "DTSTAMP:" + utc(event.starts_at || event.date),
    ...when,
    "SUMMARY:" + summary,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
