/** Whether the runtime knows an IANA time zone name, such as `Asia/Tokyo` */
export function isTimeZone(name: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/**
 * The day that contains `now` in `timeZone`, for days that start at `hour`
 * o'clock local time rather than at midnight.
 */
export function getDayRange({
  now,
  timeZone,
  hour,
}: {
  now: Date;
  timeZone: string;
  hour: number;
}): { start: Date; end: Date } {
  const { year, month, day, hour: localHour } = getLocalTime(now, timeZone);
  // Before the start hour, the day began on the previous date
  const startDay = localHour < hour ? day - 1 : day;
  return {
    start: getInstant({ year, month, day: startDay, hour }, timeZone),
    end: getInstant({ year, month, day: startDay + 1, hour }, timeZone),
  };
}

interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
}

function getLocalTime(
  instant: Date,
  timeZone: string,
): WallTime & { minute: number; second: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)!.value);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/** The instant a wall clock in `timeZone` shows `wallTime`, with out-of-range days rolling over */
function getInstant(wallTime: WallTime, timeZone: string): Date {
  const asUtc = Date.UTC(
    wallTime.year,
    wallTime.month - 1,
    wallTime.day,
    wallTime.hour,
  );
  // The offset at the guess can differ from the offset at the answer across a
  // daylight saving change, so it is measured again at the first result.
  let instant = asUtc - getOffset(new Date(asUtc), timeZone);
  instant = asUtc - getOffset(new Date(instant), timeZone);
  return new Date(instant);
}

/** Milliseconds the zone's wall clock is ahead of UTC at `instant` */
function getOffset(instant: Date, timeZone: string): number {
  const local = getLocalTime(instant, timeZone);
  const wallAsUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
    instant.getUTCMilliseconds(),
  );
  return wallAsUtc - instant.getTime();
}
