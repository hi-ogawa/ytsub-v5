/** The same local time `days` calendar days later, even across a daylight saving change */
export function addCalendarDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

/** `days` steps of exactly 24 hours later, unlike `addCalendarDays` */
export function add24HourDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

/** Whole 24-hour steps from `from` to `to`, rounded down */
export function count24HourDays({ from, to }: { from: Date; to: Date }) {
  return Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
}
