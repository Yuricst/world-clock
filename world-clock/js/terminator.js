/**
 * Solar terminator helpers (USNO-style approximate subsolar point).
 * Returns night-side polygon rings in [lng, lat] for SVG overlay.
 */

function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

/** Subsolar latitude/longitude for a UTC instant. */
export function subsolarPoint(date) {
  const jd = julianDay(date);
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * (Math.PI / 180);
  const lambda =
    (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * (Math.PI / 180);
  const epsilon =
    (23.439 - 0.0000004 * n) * (Math.PI / 180);
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const eqTime =
    (L * (Math.PI / 180) -
      0.0057183 -
      Math.atan2(Math.tan(lambda), Math.cos(epsilon))) *
    (1440 / (2 * Math.PI));
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  let lng = -15 * ((minutes + eqTime) / 60 - 12);
  while (lng < -180) lng += 360;
  while (lng > 180) lng -= 360;
  return { lat: (decl * 180) / Math.PI, lng };
}

/**
 * Build a night polygon that wraps the globe for equirectangular maps.
 * Samples the terminator every `step` degrees of longitude.
 */
export function nightPolygon(date, step = 2) {
  const { lat: sunLat, lng: sunLng } = subsolarPoint(date);
  const sunLatRad = (sunLat * Math.PI) / 180;
  const points = [];

  for (let lon = -180; lon <= 180; lon += step) {
    const lonRad = ((lon - sunLng) * Math.PI) / 180;
    // Terminator latitude where solar elevation = 0
    let termLat = Math.atan(-Math.cos(lonRad) / Math.tan(sunLatRad));
    if (!Number.isFinite(termLat)) {
      termLat = sunLat >= 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    points.push([lon, (termLat * 180) / Math.PI]);
  }

  // Close night side: if sun is in northern hemisphere, night is south of terminator
  const nightIsSouth = sunLat >= 0;
  const ring = [];

  if (nightIsSouth) {
    for (const p of points) ring.push(p);
    ring.push([180, -90], [-180, -90]);
  } else {
    for (const p of points) ring.push(p);
    ring.push([180, 90], [-180, 90]);
  }

  return ring;
}

/** Soft twilight band points near the terminator for a gradient feel. */
export function twilightBand(date, widthDeg = 12, step = 3) {
  const base = nightPolygon(date, step);
  // Return terminator path only (first half before poles)
  const terminator = [];
  for (let lon = -180; lon <= 180; lon += step) {
    const { lat: sunLat, lng: sunLng } = subsolarPoint(date);
    const sunLatRad = (sunLat * Math.PI) / 180;
    const lonRad = ((lon - sunLng) * Math.PI) / 180;
    let termLat = Math.atan(-Math.cos(lonRad) / Math.tan(sunLatRad));
    if (!Number.isFinite(termLat)) {
      termLat = sunLat >= 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    terminator.push([lon, (termLat * 180) / Math.PI]);
  }
  return { terminator, widthDeg };
}
