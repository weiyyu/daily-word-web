export function taipeiDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function dayStatus(day, checks) {
  const n = day.references.filter((_, i) =>
    checks.some((c) => c.date === day.date && c.part === i),
  ).length;
  return n === day.references.length ? "complete" : n ? "partial" : "empty";
}
export function weekDates(day) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const n = new Date(d);
    n.setUTCDate(d.getUTCDate() + i);
    return n.toISOString().slice(0, 10);
  });
}
