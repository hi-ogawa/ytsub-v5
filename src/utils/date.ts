/** The same local time `days` calendar days later, even across a daylight saving change */
export function addCalendarDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}
