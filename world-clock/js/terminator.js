/**
 * Solar terminator helpers.
 * Subsolar point + night-side polygon for equirectangular maps.
 */

function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

function normalizeDegrees(deg) {
  let x = deg % 360;
  if (x > 180) x -= 360;
  if (x < -180) x += 360;
  return x;
}

/** Subsolar latitude/longitude for a UTC instant. */
export function subsolarPoint(date) {
  const jd = julianDay(date);
  const n = jd - 2451545.0;

  // Mean longitude and anomaly (degrees)
  let L = (280.460 + 0.9856474 * n) % 360;
  if (L < 0) L += 360;
  let g = (357.528 + 0.9856003 * n) % 360;
  if (g < 0) g += 360;
  const gRad = (g * Math.PI) / 180;

  // Ecliptic longitude (degrees → radians)
  const lambdaDeg = L + 1.915 * Math.sin(gRad) + 0.02 * Math.sin(2 * gRad);
  const lambda = (lambdaDeg * Math.PI) / 180;
  const epsilon = ((23.439 - 0.0000004 * n) * Math.PI) / 180;

  // Declination
  const decl = Math.asin(Math.sin(epsilon) * Math.sin(lambda));

  // Right ascension (quadrant-correct) and equation of time in minutes
  const alpha = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  let eqTime = ((L * Math.PI) / 180 - alpha) * (720 / Math.PI);
  // Keep eqTime in a sensible range (±0.5 day)
  eqTime = ((eqTime + 720) % 1440) - 720;

  const minutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;

  // Subsolar longitude: 0° at UTC 12:00 (ignoring eqTime), corrected by eqTime
  const lng = normalizeDegrees(-15 * ((minutes + eqTime) / 60 - 12));
  const lat = (decl * 180) / Math.PI;
  return { lat, lng };
}

/**
 * Night polygon ring in [lng, lat].
 * Samples the terminator and closes through the pole on the night side.
 */
export function nightPolygon(date, step = 2) {
  const { lat: sunLat, lng: sunLng } = subsolarPoint(date);
  const sunLatRad = (sunLat * Math.PI) / 180;
  const points = [];

  for (let lon = -180; lon <= 180; lon += step) {
    const lonRad = ((lon - sunLng) * Math.PI) / 180;
    let termLat;
    if (Math.abs(sunLat) < 0.01) {
      // Equinox: terminator is the meridian ±90° from the sun (vertical band).
      // Represent as a flat equator line; night closed via poles below.
      termLat = 0;
    } else {
      termLat = Math.atan(-Math.cos(lonRad) / Math.tan(sunLatRad));
      if (!Number.isFinite(termLat)) {
        termLat = sunLat >= 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    }
    points.push([lon, (termLat * 180) / Math.PI]);
  }

  // Near equinox, build an east/west night band instead of N/S fill.
  if (Math.abs(sunLat) < 0.01) {
    const ring = [];
    const start = normalizeDegrees(sunLng + 90);
    for (let i = 0; i <= 180; i += step) {
      ring.push([normalizeDegrees(start + i), 90]);
    }
    for (let i = 180; i >= 0; i -= step) {
      ring.push([normalizeDegrees(start + i), -90]);
    }
    return ring;
  }

  // If sun is in northern hemisphere, night lies south of the terminator curve.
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
