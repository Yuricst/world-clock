import { CITIES, DEFAULT_CITY_ID } from "./cities.js";
import {
  formatCityTime,
  formatCityDate,
  formatUtcOffset,
  getUtcOffsetMinutes,
  formatHourMinute,
} from "./time.js";
import { nightPolygon, subsolarPoint } from "./terminator.js";

const WIDTH = 960;
const HEIGHT = 480;

const state = {
  now: new Date(),
  offsetMinutes: 0,
  selectedId: DEFAULT_CITY_ID,
  hour12: false,
  query: "",
  world: null,
  mapBuilt: false,
};

const el = {
  map: document.getElementById("map"),
  search: document.getElementById("city-search"),
  slider: document.getElementById("time-slider"),
  resetBtn: document.getElementById("reset-now"),
  toggle12: document.getElementById("toggle-12h"),
  selectedName: document.getElementById("selected-name"),
  headerCity: document.getElementById("header-city"),
  selectedMeta: document.getElementById("selected-meta"),
  selectedTime: document.getElementById("selected-time"),
  selectedDate: document.getElementById("selected-date"),
  selectedOffset: document.getElementById("selected-offset"),
  cityList: document.getElementById("city-list"),
  scrubLabel: document.getElementById("scrub-label"),
  utcRibbon: document.getElementById("utc-ribbon"),
  brandClock: document.getElementById("brand-clock"),
};

const svgRefs = {
  night: null,
  sun: null,
  sunCore: null,
  markers: new Map(),
};

function effectiveDate() {
  return new Date(state.now.getTime() + state.offsetMinutes * 60_000);
}

function project(lng, lat) {
  const x = ((lng + 180) / 360) * WIDTH;
  const y = ((90 - lat) / 180) * HEIGHT;
  return [x, y];
}

function pathFromRing(ring) {
  return (
    ring
      .map((p, i) => {
        const [x, y] = project(p[0], p[1]);
        return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ") + "Z"
  );
}

function featurePath(feature) {
  const geom = feature.geometry;
  const polys =
    geom.type === "Polygon"
      ? [geom.coordinates]
      : geom.type === "MultiPolygon"
        ? geom.coordinates
        : [];

  return polys
    .map((polygon) =>
      polygon
        .map((ring) =>
          ring
            .map((coord, i) => {
              const [x, y] = project(coord[0], coord[1]);
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ") + "Z"
        )
        .join("")
    )
    .join("");
}

function selectedCity() {
  return CITIES.find((c) => c.id === state.selectedId) || CITIES[0];
}

function buildMap() {
  const landPaths = (state.world?.features || [])
    .map((f) => `<path class="land" d="${featurePath(f)}"></path>`)
    .join("");

  const markers = CITIES.map((city) => {
    const [x, y] = project(city.lng, city.lat);
    const labelW = Math.max(56, city.name.length * 6.2 + 52);
    return `
      <g class="city-marker" data-id="${city.id}" transform="translate(${x},${y})">
        <circle class="city-pulse" r="10"></circle>
        <circle class="city-dot" r="3.5"></circle>
        <g class="city-label">
          <rect class="label-bg" x="8" y="-14" width="${labelW}" height="20" rx="3"></rect>
          <text class="label-name" x="12" y="0">${city.name}</text>
          <text class="label-time" x="${12 + city.name.length * 6.2 + 6}" y="0">--:--</text>
        </g>
      </g>`;
  }).join("");

  el.map.innerHTML = `
    <svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="World map with day and night">
      <defs>
        <linearGradient id="ocean" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--ocean-hi)"/>
          <stop offset="100%" stop-color="var(--ocean-lo)"/>
        </linearGradient>
        <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="rgba(255,210,120,0.55)"/>
          <stop offset="100%" stop-color="rgba(255,210,120,0)"/>
        </radialGradient>
      </defs>
      <rect class="ocean" width="${WIDTH}" height="${HEIGHT}" fill="url(#ocean)"/>
      <g class="graticule">
        ${Array.from({ length: 12 }, (_, i) => {
          const x = ((i + 1) * WIDTH) / 12;
          return `<line x1="${x}" y1="0" x2="${x}" y2="${HEIGHT}"/>`;
        }).join("")}
        ${Array.from({ length: 5 }, (_, i) => {
          const y = ((i + 1) * HEIGHT) / 6;
          return `<line x1="0" y1="${y}" x2="${WIDTH}" y2="${y}"/>`;
        }).join("")}
      </g>
      <g class="lands">${landPaths}</g>
      <path class="night" d=""></path>
      <circle class="sun" cx="0" cy="0" r="28" fill="url(#sun-glow)"></circle>
      <circle class="sun-core" cx="0" cy="0" r="4"></circle>
      <g class="cities">${markers}</g>
    </svg>
  `;

  svgRefs.night = el.map.querySelector(".night");
  svgRefs.sun = el.map.querySelector(".sun");
  svgRefs.sunCore = el.map.querySelector(".sun-core");
  svgRefs.markers.clear();
  el.map.querySelectorAll(".city-marker").forEach((node) => {
    const id = node.getAttribute("data-id");
    svgRefs.markers.set(id, {
      node,
      time: node.querySelector(".label-time"),
    });
    node.addEventListener("click", () => {
      state.selectedId = id;
      renderChrome();
      updateMapDynamic();
    });
  });

  state.mapBuilt = true;
}

function updateMapDynamic() {
  if (!state.mapBuilt) return;
  const date = effectiveDate();
  const night = nightPolygon(date, 2);
  svgRefs.night.setAttribute("d", pathFromRing(night));

  const sun = subsolarPoint(date);
  const [sunX, sunY] = project(sun.lng, sun.lat);
  svgRefs.sun.setAttribute("cx", sunX);
  svgRefs.sun.setAttribute("cy", sunY);
  svgRefs.sunCore.setAttribute("cx", sunX);
  svgRefs.sunCore.setAttribute("cy", sunY);

  for (const city of CITIES) {
    const ref = svgRefs.markers.get(city.id);
    if (!ref) continue;
    ref.node.classList.toggle("is-active", city.id === state.selectedId);
    ref.time.textContent = formatHourMinute(date, city.timezone, state.hour12);
  }
}

function renderSelected() {
  const city = selectedCity();
  const date = effectiveDate();
  el.selectedName.textContent = city.name;
  el.headerCity.textContent = city.name;
  el.selectedMeta.textContent = `${city.country} · ${city.timezone.replace(/_/g, " ")}`;
  el.selectedTime.textContent = formatCityTime(date, city.timezone, state.hour12);
  el.selectedDate.textContent = formatCityDate(date, city.timezone);
  el.selectedOffset.textContent = formatUtcOffset(
    getUtcOffsetMinutes(date, city.timezone)
  );
  el.brandClock.textContent = formatCityTime(date, city.timezone, state.hour12);
}

function renderCityList() {
  const date = effectiveDate();
  const q = state.query.trim().toLowerCase();
  const list = CITIES.filter(
    (c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      c.timezone.toLowerCase().includes(q)
  );

  el.cityList.innerHTML = list
    .map((city) => {
      const active = city.id === state.selectedId ? "is-active" : "";
      return `
        <button type="button" class="city-row ${active}" data-id="${city.id}">
          <span class="city-row-name">
            <strong>${city.name}</strong>
            <small>${city.country}</small>
          </span>
          <span class="city-row-time">
            <strong>${formatHourMinute(date, city.timezone, state.hour12)}</strong>
            <small>${formatUtcOffset(getUtcOffsetMinutes(date, city.timezone))}</small>
          </span>
        </button>`;
    })
    .join("");

  el.cityList.querySelectorAll(".city-row").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedId = btn.getAttribute("data-id");
      state.query = "";
      el.search.value = "";
      renderChrome();
      updateMapDynamic();
    });
  });
}

function renderScrub() {
  const date = effectiveDate();
  const city = selectedCity();
  const live = state.offsetMinutes === 0;
  el.scrubLabel.textContent = live
    ? "Live · now"
    : `Exploring · ${formatHourMinute(date, city.timezone, state.hour12)} ${city.name}`;
  el.resetBtn.hidden = live;
  el.slider.value = String(state.offsetMinutes);
}

function renderRibbon() {
  const date = effectiveDate();
  const city = selectedCity();
  const selectedOffset = getUtcOffsetMinutes(date, city.timezone);
  const bands = [];
  for (let h = -12; h <= 14; h++) {
    const minutes = h * 60;
    const active = selectedOffset === minutes ? "is-active" : "";
    bands.push(`
      <div class="ribbon-band ${active}" style="flex:1" title="UTC${h >= 0 ? "+" : ""}${h}">
        <span>${h >= 0 ? "+" : ""}${h}</span>
      </div>`);
  }
  el.utcRibbon.innerHTML = bands.join("");
}

function renderChrome() {
  renderSelected();
  renderCityList();
  renderScrub();
  renderRibbon();
}

function renderAll() {
  if (!state.mapBuilt) buildMap();
  updateMapDynamic();
  renderChrome();
}

function tick() {
  state.now = new Date();
  updateMapDynamic();
  renderSelected();
  renderScrub();
  // Refresh list times without rebuilding if not searching heavily
  renderCityList();
  renderRibbon();
}

async function loadWorld() {
  const topoUrl = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
  const topo = await fetch(topoUrl).then((r) => r.json());
  const client = await import("https://cdn.jsdelivr.net/npm/topojson-client@3/+esm");
  state.world = client.feature(topo, topo.objects.countries);
}

function bindEvents() {
  el.search.addEventListener("input", (e) => {
    state.query = e.target.value;
    renderCityList();
  });

  el.slider.addEventListener("input", (e) => {
    state.offsetMinutes = Number(e.target.value);
    updateMapDynamic();
    renderChrome();
  });

  el.resetBtn.addEventListener("click", () => {
    state.offsetMinutes = 0;
    el.slider.value = "0";
    updateMapDynamic();
    renderChrome();
  });

  el.toggle12.addEventListener("click", () => {
    state.hour12 = !state.hour12;
    el.toggle12.setAttribute("aria-pressed", String(state.hour12));
    el.toggle12.textContent = state.hour12 ? "12h" : "24h";
    updateMapDynamic();
    renderChrome();
  });

  let dragging = false;
  let startX = 0;
  let startOffset = 0;

  el.map.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".city-marker")) return;
    dragging = true;
    startX = e.clientX;
    startOffset = state.offsetMinutes;
    el.map.setPointerCapture(e.pointerId);
    el.map.classList.add("is-dragging");
  });

  el.map.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const rect = el.map.getBoundingClientRect();
    const dx = e.clientX - startX;
    const minutes = Math.round((dx / rect.width) * 24 * 60);
    state.offsetMinutes = Math.max(
      -12 * 60,
      Math.min(12 * 60, startOffset + minutes)
    );
    updateMapDynamic();
    renderChrome();
  });

  el.map.addEventListener("pointerup", () => {
    dragging = false;
    el.map.classList.remove("is-dragging");
  });
}

async function init() {
  bindEvents();
  el.slider.min = String(-12 * 60);
  el.slider.max = String(12 * 60);
  el.slider.value = "0";

  try {
    await loadWorld();
  } catch (err) {
    console.warn("Map land data failed to load; continuing with ocean + cities.", err);
  }

  renderAll();
  const delay = 1000 - (Date.now() % 1000);
  setTimeout(() => {
    tick();
    setInterval(tick, 1000);
  }, delay);
}

init();
