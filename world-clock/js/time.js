/** Timezone helpers using the browser Intl API (DST-correct). */

const offsetCache = new Map();

export function formatCityTime(date, timeZone, hour12 = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12,
  }).format(date);
}

export function formatCityDate(date, timeZone) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function getUtcOffsetMinutes(date, timeZone) {
  const key = `${timeZone}|${Math.floor(date.getTime() / 60000)}`;
  if (offsetCache.has(key)) return offsetCache.get(key);

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const tz = parts.find((p) => p.type === "timeZoneName")?.value || "GMT";
  const match = tz.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  let minutes = 0;
  if (match) {
    const sign = match[1] === "-" ? -1 : 1;
    minutes = sign * (Number(match[2]) * 60 + Number(match[3] || 0));
  }

  offsetCache.set(key, minutes);
  return minutes;
}

export function formatUtcOffset(minutes) {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, "0");
  const m = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${h}:${m}`;
}

export function formatHourMinute(date, timeZone, hour12 = false) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12,
  }).format(date);
}

/** Convert a wall-clock time in a timezone to a UTC Date for "now"'s date. */
export function wallTimeToUtcDate(baseDate, timeZone, hours, minutes) {
  const probe = new Date(baseDate);
  // Binary-search a UTC instant whose local wall clock matches hh:mm in zone.
  const targetMin = hours * 60 + minutes;
  let lo = Date.UTC(
    probe.getUTCFullYear(),
    probe.getUTCMonth(),
    probe.getUTCDate() - 1,
    0,
    0,
    0
  );
  let hi = lo + 3 * 24 * 60 * 60 * 1000;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const d = new Date(mid);
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      day: "2-digit",
    }).formatToParts(d);
    const get = (type) => Number(parts.find((p) => p.type === type)?.value || 0);
    const localMin = get("hour") * 60 + get("minute");
    const day = get("day");
    const baseDay = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone,
        day: "2-digit",
      }).format(baseDate)
    );

    if (day < baseDay || (day === baseDay && localMin < targetMin)) {
      lo = mid + 60000;
    } else if (day > baseDay || (day === baseDay && localMin > targetMin)) {
      hi = mid - 60000;
    } else {
      return new Date(mid);
    }
  }
  return new Date(lo);
}
