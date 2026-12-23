const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const dayWithYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** "23:09:10", in the reader's own time zone. */
export const formatClock = (ms: number) => clock.format(ms);

/** "Today", "Yesterday", "Tuesday 22 December" or, for another year, "22 December 2025". */
export function formatDay(ms: number, now: number) {
  const date = new Date(ms);
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() === today.getFullYear() ? day : dayWithYear).format(date).replace(",", "");
}

/** "Today at 23:09:10" */
export const formatMoment = (ms: number, now: number) => `${formatDay(ms, now)} at ${formatClock(ms)}`;

/** "42 seconds", "3 minutes", "2 hours", "5 days". */
export function formatDuration(ms: number) {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return plural(seconds, "second");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours < 24) return plural(hours, "hour");
  return plural(Math.round(hours / 24), "day");
}

/** An average as people say it: "none", "about 3 an hour", "about 12 a minute". */
export function formatRate(perMinute: number) {
  if (perMinute === 0) return "none";
  if (perMinute < 1) return `about ${Math.max(1, Math.round(perMinute * 60))} an hour`;
  return `about ${Math.round(perMinute).toLocaleString("en")} a minute`;
}

export const plural = (count: number, word: string) =>
  `${count.toLocaleString("en")} ${word}${count === 1 ? "" : "s"}`;
