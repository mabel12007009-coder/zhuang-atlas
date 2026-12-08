import {
  MAP_CONFIG,
  MAP_LANDMASSES,
  MAP_BORDERS,
  CORE_CITIES,
  EXPANDABLE_CITIES,
  CITY_GAZETTEER,
  REGION_FALLBACKS,
  DEFAULT_FX_RATES,
  CURRENCY_META,
  PACKING_DEFAULTS,
  WHEEL_DEFAULT_OPTIONS,
  FORTUNE_LOTS,
  REPORT_QUOTES,
  ADMIRATION_CARDS,
  projectGeo,
  haversineKm
} from './data.js';

// =============================================================================
// 存储键值与工具函数
// =============================================================================
const STORAGE = {
  EXPANDED_CITIES: 'zhuang_atlas_expanded_v1',
  CUSTOM_CITIES: 'zhuang_atlas_custom_v1',
  PACKING: 'zhuang_atlas_packing_v1',
  FX_CACHE: 'zhuang_atlas_fx_v1',
  FORTUNE: 'zhuang_atlas_fortune_v1',
  PREVIEW_LATE: 'zhuang_atlas_preview_late_v1',
  LATE_DISMISSED_AT: 'zhuang_atlas_late_dismissed_at_v1',
  WHEEL_OPTIONS: 'zhuang_atlas_wheel_v1',
  BANQUET_MUTED: 'zhuang_atlas_banquet_muted_v1'
};

const LATE_WINDOW_START_MIN = 90; // 01:30
const LATE_WINDOW_END_MIN = 330; // 05:30
const LATE_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000; // 72 小时冷却

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 忽略隐私模式配额限制
  }
}

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function smoothPolygonPath(points, close = true) {
  if (!points.length) return '';
  if (points.length < 3) {
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  }
  let d = '';
  if (close) {
    const firstMidX = ((points[points.length - 1].x + points[0].x) / 2).toFixed(1);
    const firstMidY = ((points[points.length - 1].y + points[0].y) / 2).toFixed(1);
    d = `M ${firstMidX} ${firstMidY}`;
    for (let i = 0; i < points.length; i++) {
      const curr = points[i];
      const next = points[(i + 1) % points.length];
      const midX = ((curr.x + next.x) / 2).toFixed(1);
      const midY = ((curr.y + next.y) / 2).toFixed(1);
      d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}, ${midX} ${midY}`;
    }
    d += ' Z';
  } else {
    d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      const midX = ((curr.x + next.x) / 2).toFixed(1);
      const midY = ((curr.y + next.y) / 2).toFixed(1);
      d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}, ${midX} ${midY}`;
    }
    const last = points[points.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  }
  return d;
}

function randomDieFace() {
  if (window.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

// =============================================================================
// 应用状态
// =============================================================================
const PRIMARY_HQ = CORE_CITIES[0]; // 潮州（制造大本营）
const MARKETING_HQ = CORE_CITIES[1]; // 广州（营销中心）

const EA_O = MAP_CONFIG.eastAsiaOrigin;
const MAP_PRESETS = {
  all: { x: EA_O.x, y: EA_O.y, w: MAP_CONFIG.eastAsiaWidth, h: MAP_CONFIG.eastAsiaHeight },
  china: { x: EA_O.x + 185, y: EA_O.y + 92, w: 205, h: 250 },
  sea: { x: EA_O.x + 60, y: EA_O.y + 270, w: 200, h: 292 },
  global: { x: 0, y: 0, w: MAP_CONFIG.width, h: MAP_CONFIG.height }
};

function loadInitialPacking() {
  const saved = readJSON(STORAGE.PACKING, null);
  if (Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  return PACKING_DEFAULTS.map((item) => ({ ...item, custom: false }));
}

function loadInitialWheelOptions() {
  const saved = readJSON(STORAGE.WHEEL_OPTIONS, null);
  if (Array.isArray(saved) && saved.length >= 2) {
    const cleaned = saved.map((s) => String(s).trim()).filter(Boolean);
    if (cleaned.length >= 2) return cleaned;
  }
  return [...WHEEL_DEFAULT_OPTIONS];
}

const state = {
  activeTab: 'atlas',
  expandedCityIds: new Set(readJSON(STORAGE.EXPANDED_CITIES, [])),
  customCities: readJSON(STORAGE.CUSTOM_CITIES, []),
  selectedCityId: null,
  viewBox: { ...MAP_PRESETS.all },
  activePreset: 'all',
  pendingFallbackCityName: '',
  isLookingUpCity: false,

  fxRates: { ...DEFAULT_FX_RATES },
  fxIsLive: false,
  fxUpdatedLabel: '参考汇率 · 离线可用',
  fxActiveCurrency: 'CNY',
  fxAmountCNY: 1000,

  packingItems: loadInitialPacking(),

  currentFortune: null,
  isShaking: false,

  banquetMode: 'dice',
  banquetMuted: Boolean(readJSON(STORAGE.BANQUET_MUTED, false)),
  diceValues: Array.from({ length: 5 }, () => randomDieFace()),
  dicePhase: 'covered', // 'covered' | 'shaking' | 'peeking' | 'revealed'
  motionEnabled: false,
  lastShakeAt: 0,

  wheelOptions: loadInitialWheelOptions(),
  wheelAngle: 0,
  wheelSpinning: false,

  quoteIndex: 0,
  praiseIndex: 0,
  sealTapCount: 0,
  sealTapTimer: null,
  previewLateMode: Boolean(readJSON(STORAGE.PREVIEW_LATE, false)),
  lateBannerDismissed: false,

  toastTimer: null
};

// =============================================================================
// Toast 轻提示
// =============================================================================
const toastEl = document.getElementById('toast');

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2400);
}

// =============================================================================
// 1. 底部 4 Tab 切换
// =============================================================================
const navButtons = document.querySelectorAll('.nav-tab');
const tabPanels = {
  atlas: document.getElementById('view-atlas'),
  travel: document.getElementById('view-travel'),
  fortune: document.getElementById('view-fortune'),
  banquet: document.getElementById('view-banquet')
};
const tabViewport = document.getElementById('tab-viewport');

function switchTab(tabKey) {
  if (!tabPanels[tabKey]) return;
  state.activeTab = tabKey;

  navButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.tab === tabKey);
  });

  Object.entries(tabPanels).forEach(([key, panel]) => {
    panel.hidden = key !== tabKey;
    panel.classList.toggle('is-active', key === tabKey);
  });

  if (tabKey === 'banquet' && state.banquetMode === 'wheel') {
    requestAnimationFrame(() => drawWheel());
  }

  tabViewport.scrollTop = 0;
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// =============================================================================
// 2. 版图模块：双核大本营 + 全球矢量地图 + 双视角联动 + 城市点亮
// =============================================================================
const atlasStage = document.getElementById('atlas-stage');
const atlasSvg = document.getElementById('atlas-svg');
const gridLayer = document.getElementById('atlas-grid-layer');
const landLayer = document.getElementById('atlas-land-layer');
const borderLayer = document.getElementById('atlas-border-layer');
const arcLayer = document.getElementById('atlas-arc-layer');
const cityLayer = document.getElementById('atlas-city-layer');
const goldGlowBlur = document.getElementById('gold-glow-blur');
const mapCardTitle = document.getElementById('map-card-title');
const mapCardSub = document.getElementById('map-card-sub');

const cityHud = document.getElementById('city-hud');
const cityHudName = document.getElementById('city-hud-name');
const cityHudTag = document.getElementById('city-hud-tag');
const cityHudMeta = document.getElementById('city-hud-meta');
const cityHudClose = document.getElementById('city-hud-close');

function getAllLitCities() {
  const expandableLit = EXPANDABLE_CITIES.filter((c) => state.expandedCityIds.has(c.id));
  return [...CORE_CITIES, ...expandableLit, ...state.customCities];
}

function isOutsideEastAsiaBounds(city) {
  return city.lon < 89.0 || city.lon > 129.0 || city.lat < -8.0 || city.lat > 42.0;
}

function isGlobalScopeView(vb = state.viewBox) {
  return vb.w > 880;
}

function getArcControlPoint(startPt, endPt, city) {
  const dx = endPt.x - startPt.x;
  const dy = endPt.y - startPt.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const side = city.lat >= MARKETING_HQ.lat ? 1 : -1;
  const curveAmt = Math.min(280, Math.max(14, dist * 0.21)) * side;
  return {
    cx: (startPt.x + endPt.x) / 2 + nx * curveAmt,
    cy: (startPt.y + endPt.y) / 2 + ny * curveAmt
  };
}

function getMapRenderScale() {
  const ratio = state.viewBox.w / MAP_CONFIG.eastAsiaWidth; // 1.0 in East Asia, 8.8 in Global
  const isGlobal = ratio > 2.0;
  const strokeScale = ratio > 1 ? ratio : Math.max(0.55, ratio);
  const labelScale = ratio > 1 ? ratio * 0.96 : Math.max(0.45, Math.pow(ratio, 0.72));
  return { ratio, isGlobal, strokeScale, labelScale };
}

function renderBaseGeography() {
  landLayer.innerHTML = '';
  borderLayer.innerHTML = '';

  MAP_LANDMASSES.forEach((mass) => {
    const pts = mass.points.map(([lat, lon]) => projectGeo(lat, lon));
    const path = createSvgEl('path', {
      d: smoothPolygonPath(pts, true),
      class: 'land-shape'
    });
    landLayer.appendChild(path);
  });

  MAP_BORDERS.forEach((linePts) => {
    const pts = linePts.map(([lat, lon]) => projectGeo(lat, lon));
    const path = createSvgEl('path', {
      d: smoothPolygonPath(pts, false),
      class: 'border-line'
    });
    borderLayer.appendChild(path);
  });
}

function renderGridAndScaleStyles() {
  gridLayer.innerHTML = '';
  const { isGlobal, strokeScale, labelScale } = getMapRenderScale();

  // 根据当前缩放比例自适应线宽、发光高斯模糊与流金虚线步距
  if (goldGlowBlur) {
    goldGlowBlur.setAttribute('stdDeviation', (2.6 * strokeScale).toFixed(2));
  }
  atlasSvg.style.setProperty('--arc-dash-shift', `${(-120 * strokeScale).toFixed(1)}`);

  landLayer.querySelectorAll('.land-shape').forEach((el) => {
    el.style.strokeWidth = `${(0.85 * strokeScale).toFixed(2)}px`;
  });
  borderLayer.querySelectorAll('.border-line').forEach((el) => {
    el.style.strokeWidth = `${(0.65 * strokeScale).toFixed(2)}px`;
    el.style.strokeDasharray = `${(2.5 * strokeScale).toFixed(1)} ${(2.5 * strokeScale).toFixed(1)}`;
  });

  const lats = isGlobal ? MAP_CONFIG.globalGridLats : MAP_CONFIG.gridLats;
  const lons = isGlobal ? MAP_CONFIG.globalGridLons : MAP_CONFIG.gridLons;
  const vb = state.viewBox;

  lats.forEach((lat) => {
    const p = projectGeo(lat, MAP_CONFIG.lonMin);
    const line = createSvgEl('line', {
      x1: 0,
      y1: p.y,
      x2: MAP_CONFIG.width,
      y2: p.y,
      class: 'grid-line',
      style: `stroke-width: ${(0.6 * strokeScale).toFixed(2)}px; stroke-dasharray: ${(2.5 * strokeScale).toFixed(1)} ${(3.5 * strokeScale).toFixed(1)}`
    });
    gridLayer.appendChild(line);

    const txt = createSvgEl('text', {
      x: (vb.x + 6 * labelScale).toFixed(1),
      y: (p.y - 3 * labelScale).toFixed(1),
      class: 'grid-label',
      style: `font-size: ${(6.5 * labelScale).toFixed(1)}px`
    });
    if (lat === 0) {
      txt.textContent = '0° EQ';
    } else if (lat === 23.5) {
      txt.textContent = '23.5°N';
    } else if (lat > 0) {
      txt.textContent = `${lat}°N`;
    } else {
      txt.textContent = `${Math.abs(lat)}°S`;
    }
    gridLayer.appendChild(txt);
  });

  lons.forEach((lon) => {
    const p = projectGeo(MAP_CONFIG.latMax, lon);
    const line = createSvgEl('line', {
      x1: p.x,
      y1: 0,
      x2: p.x,
      y2: MAP_CONFIG.height,
      class: 'grid-line',
      style: `stroke-width: ${(0.6 * strokeScale).toFixed(2)}px; stroke-dasharray: ${(2.5 * strokeScale).toFixed(1)} ${(3.5 * strokeScale).toFixed(1)}`
    });
    gridLayer.appendChild(line);

    const txt = createSvgEl('text', {
      x: (p.x + 3 * labelScale).toFixed(1),
      y: (vb.y + vb.h - 6 * labelScale).toFixed(1),
      class: 'grid-label',
      style: `font-size: ${(6.5 * labelScale).toFixed(1)}px`
    });
    txt.textContent = lon === 0 ? '0°' : lon > 0 ? `${lon}°E` : `${Math.abs(lon)}°W`;
    gridLayer.appendChild(txt);
  });
}

function getLabelPriority(city) {
  if (city.id === state.selectedCityId) return 100;
  if (city.isPrimaryHQ || city.isMarketingHQ) return 90;
  if (isOutsideEastAsiaBounds(city)) return 75;
  if (!city.core) return 65;
  if (city.id === 'shanghai' || city.id === 'bangkok' || city.id === 'kuala-lumpur') return 50;
  return 20;
}

function renderDynamicRoutesAndCities() {
  arcLayer.innerHTML = '';
  cityLayer.innerHTML = '';

  const litCities = getAllLitCities();
  const hqPt = projectGeo(PRIMARY_HQ.lat, PRIMARY_HQ.lon);
  const mktPt = projectGeo(MARKETING_HQ.lat, MARKETING_HQ.lon);
  const { isGlobal, strokeScale, labelScale } = getMapRenderScale();

  // 1. 双核大本营金桥（潮州制造 ↔ 广州营销）
  const bridgeCtrl = getArcControlPoint(hqPt, mktPt, MARKETING_HQ);
  const bridgeD = `M ${hqPt.x} ${hqPt.y} Q ${bridgeCtrl.cx.toFixed(1)} ${bridgeCtrl.cy.toFixed(1)} ${mktPt.x} ${mktPt.y}`;
  arcLayer.appendChild(
    createSvgEl('path', {
      d: bridgeD,
      class: 'hq-bridge-glow',
      filter: 'url(#goldGlow)',
      style: `stroke-width: ${(3.2 * strokeScale).toFixed(2)}px`
    })
  );
  arcLayer.appendChild(
    createSvgEl('path', {
      d: bridgeD,
      class: 'hq-bridge-line',
      style: `stroke-width: ${(1.6 * strokeScale).toFixed(2)}px`
    })
  );

  // 2. 从广州营销中心（商旅主出发枢纽）辐射的发光贝塞尔航线（覆盖东亚、东南亚、非洲及全球）
  let arcIdx = 0;
  litCities.forEach((city) => {
    if (city.id === PRIMARY_HQ.id || city.id === MARKETING_HQ.id) return;
    const targetPt = projectGeo(city.lat, city.lon);
    const ctrl = getArcControlPoint(mktPt, targetPt, city);
    const d = `M ${mktPt.x} ${mktPt.y} Q ${ctrl.cx.toFixed(1)} ${ctrl.cy.toFixed(1)} ${targetPt.x} ${targetPt.y}`;

    const glowArc = createSvgEl('path', {
      d,
      class: 'flight-arc-glow',
      filter: 'url(#goldGlow)',
      style: `stroke-width: ${(2.4 * strokeScale).toFixed(2)}px`
    });
    const crispArc = createSvgEl('path', {
      d,
      class: 'flight-arc-line',
      style: `stroke-width: ${(1.15 * strokeScale).toFixed(2)}px; stroke-dasharray: ${(4 * strokeScale).toFixed(1)} ${(3 * strokeScale).toFixed(1)}`
    });

    arcLayer.appendChild(glowArc);
    arcLayer.appendChild(crispArc);

    const spark = createSvgEl('circle', {
      r: (1.5 * strokeScale).toFixed(2),
      fill: '#FFF6D8',
      opacity: '0.92',
      filter: 'url(#goldGlow)'
    });
    const motion = createSvgEl('animateMotion', {
      dur: `${(3.2 + (arcIdx % 5) * 0.65).toFixed(2)}s`,
      begin: `${((arcIdx * 0.45) % 2.5).toFixed(2)}s`,
      repeatCount: 'indefinite',
      path: d
    });
    spark.appendChild(motion);
    arcLayer.appendChild(spark);
    arcIdx += 1;
  });

  // 3. 全球视野智能标签碰撞规避（同时避开其他城市光点）
  const placedBoxes = [];
  const labelVisibleSet = new Set();

  if (isGlobal) {
    const dotBoxes = litCities.map((c) => {
      const p = projectGeo(c.lat, c.lon);
      const pad = 4.5 * strokeScale;
      return { id: c.id, x1: p.x - pad, x2: p.x + pad, y1: p.y - pad, y2: p.y + pad };
    });

    const sorted = [...litCities].sort((a, b) => getLabelPriority(b) - getLabelPriority(a));
    sorted.forEach((city) => {
      const pt = projectGeo(city.lat, city.lon);
      const lblCfg = city.label || { dx: 8, dy: 3, anchor: 'start' };
      const text = city.mapLabel || city.name;
      const fontPx = (city.isHQ ? 9.8 : 8.6) * labelScale;
      const offsetFactor = labelScale * 0.65;
      const lx = pt.x + lblCfg.dx * offsetFactor;
      const ly = pt.y + lblCfg.dy * offsetFactor;
      const estW = Math.max(2.2, text.length) * fontPx * 0.96;
      const estH = fontPx * 1.3;

      let x1 = lx;
      if (lblCfg.anchor === 'end') x1 = lx - estW;
      else if (lblCfg.anchor === 'middle') x1 = lx - estW / 2;
      const x2 = x1 + estW;
      const y1 = ly - estH * 0.65;
      const y2 = ly + estH * 0.45;

      const overlapsLabel = placedBoxes.some(
        (b) => x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1
      );
      const overlapsOtherDot = dotBoxes.some(
        (d) => d.id !== city.id && x1 < d.x2 && x2 > d.x1 && y1 < d.y2 && y2 > d.y1
      );

      if (!overlapsLabel && (!overlapsOtherDot || city.isHQ || city.id === state.selectedCityId)) {
        placedBoxes.push({ x1, x2, y1, y2 });
        labelVisibleSet.add(city.id);
      }
    });
  } else {
    litCities.forEach((c) => labelVisibleSet.add(c.id));
  }

  // 4. 绘制城市呼吸光点、双核心星标与标签
  litCities.forEach((city) => {
    const pt = projectGeo(city.lat, city.lon);
    const g = createSvgEl('g', {
      class: 'city-node',
      'data-city-id': city.id
    });

    const hitArea = createSvgEl('circle', {
      cx: pt.x,
      cy: pt.y,
      r: (11 * labelScale).toFixed(1),
      fill: 'transparent'
    });
    g.appendChild(hitArea);

    const ring = createSvgEl('circle', {
      cx: pt.x,
      cy: pt.y,
      r: ((city.isHQ ? 6.2 : 4.2) * labelScale).toFixed(1),
      class: city.isHQ ? 'city-beacon-ring city-beacon-ring--hq' : 'city-beacon-ring',
      style: `animation-delay: ${((pt.x + pt.y) % 24) / 12}s; stroke-width: ${((city.isHQ ? 1.3 : 1) * strokeScale).toFixed(2)}px`
    });
    g.appendChild(ring);

    if (city.isHQ) {
      const starOuter = createSvgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: (4.6 * labelScale).toFixed(1),
        fill: city.isPrimaryHQ ? '#F3DC9B' : '#FFE8AE',
        stroke: '#070D19',
        'stroke-width': (1.1 * strokeScale).toFixed(2),
        filter: 'url(#goldGlow)'
      });
      g.appendChild(starOuter);

      const starText = createSvgEl('text', {
        x: pt.x,
        y: pt.y + 2.4 * labelScale,
        'text-anchor': 'middle',
        fill: '#141008',
        'font-size': (6.5 * labelScale).toFixed(1),
        'font-weight': '900'
      });
      starText.textContent = '★';
      g.appendChild(starText);
    } else {
      const dot = createSvgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: (2.8 * labelScale).toFixed(1),
        class: city.isCustom ? 'city-core-dot city-core-dot--custom' : 'city-core-dot',
        style: `stroke-width: ${(1 * strokeScale).toFixed(2)}px`,
        filter: 'url(#goldGlow)'
      });
      g.appendChild(dot);
    }

    if (labelVisibleSet.has(city.id)) {
      const lblCfg = city.label || { dx: 8, dy: 3, anchor: 'start' };
      const offsetFactor = isGlobal ? labelScale * 0.65 : labelScale;
      const lx = pt.x + lblCfg.dx * offsetFactor;
      const ly = pt.y + lblCfg.dy * offsetFactor;
      const fontSize = isGlobal
        ? (city.isHQ ? 9.8 : 8.6) * labelScale
        : (city.isHQ ? 10.6 : 9.2) * labelScale;

      if (city.id === 'dongguan' && !isGlobal) {
        const leader = createSvgEl('line', {
          x1: pt.x,
          y1: pt.y,
          x2: lx,
          y2: ly + 2.5 * labelScale,
          class: 'city-leader',
          style: `stroke-width: ${(0.6 * strokeScale).toFixed(2)}px`
        });
        g.appendChild(leader);
      }

      const label = createSvgEl('text', {
        x: lx.toFixed(1),
        y: ly.toFixed(1),
        'text-anchor': lblCfg.anchor,
        class: city.isHQ ? 'city-label city-label--hq' : 'city-label',
        style: `font-size: ${fontSize.toFixed(1)}px; stroke-width: ${(2.5 * labelScale).toFixed(1)}px`
      });
      label.textContent = city.mapLabel || city.name;
      g.appendChild(label);
    }

    g.addEventListener('click', (e) => {
      e.stopPropagation();
      selectCity(city);
    });

    cityLayer.appendChild(g);
  });
}

function isCityInViewBox(city, vb = state.viewBox) {
  const pt = projectGeo(city.lat, city.lon);
  const padX = vb.w * 0.06;
  const padY = vb.h * 0.06;
  return (
    pt.x >= vb.x + padX &&
    pt.x <= vb.x + vb.w - padX &&
    pt.y >= vb.y + padY &&
    pt.y <= vb.y + vb.h - padY
  );
}

function selectCity(city) {
  state.selectedCityId = city.id;

  // 远途城市（非洲 / 中东 / 欧美 / 日韩澳）自动切换全球视野；区域城市如在当前框外自动切回东亚全景
  if (isOutsideEastAsiaBounds(city)) {
    if (!isGlobalScopeView()) {
      setPresetView('global');
    } else {
      renderDynamicRoutesAndCities();
    }
  } else if (!isCityInViewBox(city)) {
    setPresetView('all');
  }

  const dist = city.isMarketingHQ ? 0 : haversineKm(MARKETING_HQ.lat, MARKETING_HQ.lon, city.lat, city.lon);

  cityHudName.textContent = city.name;
  cityHudTag.textContent = city.isHQ
    ? city.hqRole
    : city.core
      ? '核心版图'
      : city.isCustom
        ? '自定义点亮'
        : '已拓版图';

  if (city.isMarketingHQ) {
    cityHudMeta.textContent = `${city.region} · 营销中心 · 主出发枢纽`;
  } else if (city.isPrimaryHQ) {
    cityHudMeta.textContent = `${city.region} · 制造工厂 · 距广州 ${dist.toLocaleString()} km`;
  } else {
    cityHudMeta.textContent = `${city.country} · 距广州 ${dist.toLocaleString()} km`;
  }
  cityHud.hidden = false;
}

cityHudClose.addEventListener('click', () => {
  cityHud.hidden = true;
  state.selectedCityId = null;
  if (isGlobalScopeView()) renderDynamicRoutesAndCities();
});

function syncMapStageAspect() {
  const isGlobal = isGlobalScopeView();
  atlasStage.classList.toggle('is-global', isGlobal);
  if (mapCardTitle && mapCardSub) {
    mapCardTitle.textContent = isGlobal ? '全球商业航线网' : '亚太商业航线网';
    mapCardSub.textContent = isGlobal
      ? '潮州制造 · 广州营销 · 跨洋辐射非洲与全球'
      : '潮州制造 · 广州营销 · 双核辐射长三角与南洋';
  }
}

function applyViewBox() {
  const vb = state.viewBox;
  atlasSvg.setAttribute(
    'viewBox',
    `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`
  );
  syncMapStageAspect();
  renderGridAndScaleStyles();
  renderDynamicRoutesAndCities();
}

function setPresetView(presetKey) {
  const target = MAP_PRESETS[presetKey];
  if (!target) return;
  state.activePreset = presetKey;
  state.viewBox = { ...target };

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.preset === presetKey);
  });

  applyViewBox();
}

document.querySelectorAll('.preset-btn').forEach((btn) => {
  btn.addEventListener('click', () => setPresetView(btn.dataset.preset));
});

function zoomMap(factor) {
  const vb = state.viewBox;
  const minW = 105;
  const maxW = MAP_CONFIG.width;
  const nextW = Math.max(minW, Math.min(maxW, vb.w * factor));
  const nextH = Math.min(MAP_CONFIG.height, nextW * (vb.h / vb.w));
  const cx = vb.x + vb.w / 2;
  const cy = vb.y + vb.h / 2;

  let nextX = cx - nextW / 2;
  let nextY = cy - nextH / 2;
  nextX = Math.max(0, Math.min(MAP_CONFIG.width - nextW, nextX));
  nextY = Math.max(0, Math.min(MAP_CONFIG.height - nextH, nextY));

  state.viewBox = { x: nextX, y: nextY, w: nextW, h: nextH };
  state.activePreset = '';
  document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('is-active'));
  applyViewBox();
}

document.getElementById('map-zoom-in').addEventListener('click', () => zoomMap(0.76));
document.getElementById('map-zoom-out').addEventListener('click', () => zoomMap(1.3));
document.getElementById('map-zoom-reset').addEventListener('click', () => setPresetView('all'));

// 指针拖拽平移地图
let dragState = null;

atlasSvg.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.city-node')) return;
  dragState = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    origX: state.viewBox.x,
    origY: state.viewBox.y
  };
  atlasSvg.setPointerCapture(e.pointerId);
});

atlasSvg.addEventListener('pointermove', (e) => {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  const rect = atlasSvg.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const scaleX = state.viewBox.w / rect.width;
  const scaleY = state.viewBox.h / rect.height;
  const dx = (e.clientX - dragState.startX) * scaleX;
  const dy = (e.clientY - dragState.startY) * scaleY;

  state.viewBox.x = Math.max(0, Math.min(MAP_CONFIG.width - state.viewBox.w, dragState.origX - dx));
  state.viewBox.y = Math.max(0, Math.min(MAP_CONFIG.height - state.viewBox.h, dragState.origY - dy));
  atlasSvg.setAttribute(
    'viewBox',
    `${state.viewBox.x.toFixed(1)} ${state.viewBox.y.toFixed(1)} ${state.viewBox.w.toFixed(1)} ${state.viewBox.h.toFixed(1)}`
  );
});

const endDrag = (e) => {
  if (dragState && e.pointerId === dragState.pointerId) {
    dragState = null;
  }
};
atlasSvg.addEventListener('pointerup', endDrag);
atlasSvg.addEventListener('pointercancel', endDrag);

atlasSvg.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoomMap(e.deltaY < 0 ? 0.88 : 1.14);
  },
  { passive: false }
);

// -----------------------------------------------------------------------------
// 城市数据看板、分组点亮矩阵 & 自定义全球解析（词典 -> Nominatim 3s超时 -> 区域兜底）
// -----------------------------------------------------------------------------
const kpiCityCount = document.getElementById('kpi-city-count');
const kpiCountries = document.getElementById('kpi-countries');
const kpiDistance = document.getElementById('kpi-distance');
const expandLitBadge = document.getElementById('expand-lit-badge');

const expandableAfricaChipsEl = document.getElementById('expandable-africa-chips');
const expandableGlobalChipsEl = document.getElementById('expandable-global-chips');
const expandableAsiaChipsEl = document.getElementById('expandable-asia-chips');
const customGroupEl = document.getElementById('custom-city-group');
const customChipsEl = document.getElementById('custom-city-chips');
const coreChipsEl = document.getElementById('core-city-chips');

const customCityForm = document.getElementById('custom-city-form');
const customCityInput = document.getElementById('custom-city-input');
const customCityRegion = document.getElementById('custom-city-region');
const customCitySubmit = document.getElementById('custom-city-submit');
const customRegionFallback = document.getElementById('custom-region-fallback');
const regionFallbackTip = document.getElementById('region-fallback-tip');
const regionFallbackPills = document.getElementById('region-fallback-pills');

function computeAtlasMetrics() {
  const litCities = getAllLitCities();
  const countries = [];
  const seen = new Set();
  let singleWayKm = 0;

  litCities.forEach((c) => {
    if (!seen.has(c.shortCountry)) {
      seen.add(c.shortCountry);
      countries.push(c.shortCountry);
    }
    if (c.id !== MARKETING_HQ.id) {
      singleWayKm += haversineKm(MARKETING_HQ.lat, MARKETING_HQ.lon, c.lat, c.lon);
    }
  });

  const hasGlobalCities = litCities.some((c) => isOutsideEastAsiaBounds(c));
  const roundTripKm = singleWayKm * 2;
  const countriesText =
    countries.length <= 4
      ? countries.join(' · ')
      : `${countries.length} 国 · ${countries.slice(0, 3).join('·')}…`;

  return {
    litCities,
    count: litCities.length,
    countryCount: countries.length,
    countriesList: countries,
    countriesText,
    roundTripKm,
    hasGlobalCities
  };
}

function renderExpandableGroup(containerEl, list) {
  containerEl.innerHTML = '';
  list.forEach((city) => {
    const isLit = state.expandedCityIds.has(city.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `city-chip ${isLit ? 'is-lit' : ''}`;

    const dot = document.createElement('span');
    dot.className = 'city-chip-dot';
    const label = document.createElement('span');
    label.textContent = city.name;
    btn.appendChild(dot);
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      if (state.expandedCityIds.has(city.id)) {
        state.expandedCityIds.delete(city.id);
        showToast(`已暂时收起「${city.name}」`);
      } else {
        state.expandedCityIds.add(city.id);
        selectCity(city);
        showToast(`✦ 已点亮「${city.name}」`);
      }
      writeJSON(STORAGE.EXPANDED_CITIES, [...state.expandedCityIds]);
      renderAtlasUI();
    });
    containerEl.appendChild(btn);
  });
}

function renderAtlasUI() {
  const metrics = computeAtlasMetrics();
  kpiCityCount.textContent = `${metrics.count} 城`;
  kpiCountries.textContent = metrics.countriesText;
  kpiDistance.textContent = `${metrics.roundTripKm.toLocaleString()} km`;
  if (expandLitBadge) {
    expandLitBadge.textContent =
      metrics.count > 10 ? `已点亮 ${metrics.count} 城` : '双核 10 城已守护';
  }

  renderExpandableGroup(
    expandableAfricaChipsEl,
    EXPANDABLE_CITIES.filter((c) => c.group === 'africa')
  );
  renderExpandableGroup(
    expandableGlobalChipsEl,
    EXPANDABLE_CITIES.filter((c) => c.group === 'global')
  );
  renderExpandableGroup(
    expandableAsiaChipsEl,
    EXPANDABLE_CITIES.filter((c) => c.group === 'asia')
  );

  // 自定义城市芯片
  customChipsEl.innerHTML = '';
  customGroupEl.hidden = state.customCities.length === 0;
  state.customCities.forEach((city) => {
    const chip = document.createElement('div');
    chip.className = 'city-chip is-lit';

    const focusBtn = document.createElement('button');
    focusBtn.type = 'button';
    focusBtn.style.display = 'inline-flex';
    focusBtn.style.alignItems = 'center';
    focusBtn.style.gap = '5px';

    const dot = document.createElement('span');
    dot.className = 'city-chip-dot';
    const txt = document.createElement('span');
    txt.textContent = city.name;
    focusBtn.appendChild(dot);
    focusBtn.appendChild(txt);
    focusBtn.addEventListener('click', () => selectCity(city));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'city-chip-remove';
    delBtn.setAttribute('aria-label', `移除 ${city.name}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      state.customCities = state.customCities.filter((item) => item.id !== city.id);
      writeJSON(STORAGE.CUSTOM_CITIES, state.customCities);
      if (state.selectedCityId === city.id) cityHud.hidden = true;
      renderAtlasUI();
      showToast(`已移除自定义城市「${city.name}」`);
    });

    chip.appendChild(focusBtn);
    chip.appendChild(delBtn);
    customChipsEl.appendChild(chip);
  });

  // 双核大本营与核心保障 10 城芯片
  coreChipsEl.innerHTML = '';
  CORE_CITIES.forEach((city) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `city-chip city-chip--core ${city.isHQ ? 'city-chip--hq' : ''}`;

    const dot = document.createElement('span');
    dot.className = 'city-chip-dot';
    const span = document.createElement('span');
    span.textContent = city.isHQ ? `${city.name} ★ ${city.hqShort}` : city.name;
    btn.appendChild(dot);
    btn.appendChild(span);

    btn.addEventListener('click', () => selectCity(city));
    coreChipsEl.appendChild(btn);
  });

  renderDynamicRoutesAndCities();
}

function lookupGazetteer(rawName) {
  const clean = rawName.trim();
  const withoutShi = clean.replace(/市$/, '');
  const lower = clean.toLowerCase();
  return CITY_GAZETTEER[clean] || CITY_GAZETTEER[withoutShi] || CITY_GAZETTEER[lower] || null;
}

function inferShortCountryFromName(countryName) {
  if (!countryName) return '拓';
  const cleaned = countryName.replace(/^(中国|The |Republic of )/i, '').trim() || countryName;
  return cleaned.slice(0, 2);
}

async function queryNominatimGeo(query) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&accept-language=zh-CN,en&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) return null;
    const item = list[0];
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const country = item.address?.country || '全球版图';
    const shortCountry = item.address?.country === '中国' ? '中' : inferShortCountryFromName(country);
    return { lat, lon, country, shortCountry };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

function buildRegionPlacement(regionKey) {
  const reg = REGION_FALLBACKS[regionKey] || REGION_FALLBACKS.africa;
  const idx = state.customCities.length;
  const [baseLat, baseLon] = reg.anchors[idx % reg.anchors.length];
  // 轻微散开同区域自定义城市的点位，避免重合堆叠
  const jitterLat = ((idx % 3) - 1) * 1.1;
  const jitterLon = (Math.floor(idx / 3) % 3 - 1) * 1.4;
  return {
    lat: Number((baseLat + jitterLat).toFixed(3)),
    lon: Number((baseLon + jitterLon).toFixed(3)),
    country: reg.country,
    shortCountry: reg.shortCountry,
    regionLabel: reg.label
  };
}

function commitCustomCity(rawName, geo) {
  const idx = state.customCities.length;
  const newCity = {
    id: `custom-${Date.now()}`,
    name: rawName,
    lat: geo.lat,
    lon: geo.lon,
    country: geo.country || '拓展版图',
    shortCountry: geo.shortCountry || '拓',
    region: geo.regionLabel ? `${geo.regionLabel} · 商途新章` : `${geo.country || '全球'} · 商途新章`,
    isCustom: true,
    label: { dx: 8, dy: idx % 2 === 0 ? -4 : 8, anchor: 'start' }
  };

  state.customCities.push(newCity);
  writeJSON(STORAGE.CUSTOM_CITIES, state.customCities);
  customCityInput.value = '';
  customRegionFallback.hidden = true;
  state.pendingFallbackCityName = '';
  renderAtlasUI();
  selectCity(newCity);
  showToast(`✦ 新版图「${newCity.name}」已点亮`);
}

function showRegionFallbackPrompt(cityName) {
  state.pendingFallbackCityName = cityName;
  regionFallbackTip.textContent = `未在线检索到「${cityName}」，请选择所属区域精准落点：`;
  regionFallbackPills.innerHTML = '';

  Object.values(REGION_FALLBACKS).forEach((reg) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'region-fallback-pill';
    btn.textContent = reg.label;
    btn.addEventListener('click', () => {
      const placement = buildRegionPlacement(reg.key);
      commitCustomCity(cityName, placement);
    });
    regionFallbackPills.appendChild(btn);
  });

  customRegionFallback.hidden = false;
}

customCityForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.isLookingUpCity) return;

  const rawName = customCityInput.value.trim();
  if (!rawName) return;

  customRegionFallback.hidden = true;
  const lower = rawName.toLowerCase();

  // 1. 检查是否已是核心 10 城
  const coreHit = CORE_CITIES.find(
    (c) => c.name === rawName || `${c.name}市` === rawName || c.en?.toLowerCase() === lower
  );
  if (coreHit) {
    selectCity(coreHit);
    customCityInput.value = '';
    showToast(`「${coreHit.name}」已为核心保障版图常驻点亮`);
    return;
  }

  // 2. 检查是否在可扩展库中
  const expHit = EXPANDABLE_CITIES.find(
    (c) => c.name === rawName || `${c.name}市` === rawName || c.en?.toLowerCase() === lower
  );
  if (expHit) {
    state.expandedCityIds.add(expHit.id);
    writeJSON(STORAGE.EXPANDED_CITIES, [...state.expandedCityIds]);
    customCityInput.value = '';
    renderAtlasUI();
    selectCity(expHit);
    showToast(`✦ 已点亮「${expHit.name}」`);
    return;
  }

  // 3. 检查是否已在自定义列表中
  const dup = state.customCities.find((c) => c.name === rawName);
  if (dup) {
    selectCity(dup);
    customCityInput.value = '';
    showToast(`「${dup.name}」已在版图中亮起`);
    return;
  }

  // 4. 优先查全球内置词典
  const dictHit = lookupGazetteer(rawName);
  if (dictHit) {
    commitCustomCity(rawName, dictHit);
    return;
  }

  // 5. 如果用户已指定「所属区域」，直接按所选区域精准落点
  const chosenRegion = customCityRegion.value;
  if (chosenRegion && chosenRegion !== 'auto') {
    const placement = buildRegionPlacement(chosenRegion);
    commitCustomCity(rawName, placement);
    return;
  }

  // 6. 自动模式未命中词典时，静默请求 OpenStreetMap Nominatim（3秒超时兜底）
  state.isLookingUpCity = true;
  customCitySubmit.disabled = true;
  customCitySubmit.textContent = '定位中';

  const onlineGeo = await queryNominatimGeo(rawName);

  state.isLookingUpCity = false;
  customCitySubmit.disabled = false;
  customCitySubmit.textContent = '点亮';

  if (onlineGeo) {
    commitCustomCity(rawName, onlineGeo);
  } else {
    showRegionFallbackPrompt(rawName);
  }
});

// =============================================================================
// 3. 一键生成 9:16 高清出差战报图（自适应东亚 / 全球跨洲格局 + 双核大本营）
// =============================================================================
const reportModal = document.getElementById('report-modal');
const reportCanvas = document.getElementById('report-canvas');
const openReportBtn = document.getElementById('open-report-btn');
const closeReportBtn = document.getElementById('close-report-btn');
const cycleQuoteBtn = document.getElementById('cycle-quote-btn');
const downloadReportBtn = document.getElementById('download-report-btn');

function loadImageOptional(src, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = src;
  });
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function computePosterGeoFrame(litCities, hasGlobalCities) {
  if (!hasGlobalCities) {
    return {
      minX: MAP_CONFIG.eastAsiaOrigin.x,
      minY: MAP_CONFIG.eastAsiaOrigin.y,
      w: MAP_CONFIG.eastAsiaWidth,
      h: MAP_CONFIG.eastAsiaHeight,
      gridLats: MAP_CONFIG.gridLats,
      gridLons: MAP_CONFIG.gridLons
    };
  }

  let minLat = 90;
  let maxLat = -90;
  let minLon = 180;
  let maxLon = -180;
  litCities.forEach((c) => {
    minLat = Math.min(minLat, c.lat);
    maxLat = Math.max(maxLat, c.lat);
    minLon = Math.min(minLon, c.lon);
    maxLon = Math.max(maxLon, c.lon);
  });

  // 适度扩展以展现大洲完整轮廓（非洲、亚欧等）
  if (minLon < 55) minLon = Math.min(minLon, -20);
  if (maxLon > 110) maxLon = Math.max(maxLon, 134);
  if (minLat < 0) minLat = Math.min(minLat, -36);
  if (maxLat > 35) maxLat = Math.max(maxLat, 56);

  const padLon = 14;
  const padLat = 12;
  const topLeft = projectGeo(
    Math.min(MAP_CONFIG.latMax, maxLat + padLat),
    Math.max(MAP_CONFIG.lonMin, minLon - padLon)
  );
  const botRight = projectGeo(
    Math.max(MAP_CONFIG.latMin, minLat - padLat),
    Math.min(MAP_CONFIG.lonMax, maxLon + padLon)
  );

  return {
    minX: topLeft.x,
    minY: topLeft.y,
    w: Math.max(220, botRight.x - topLeft.x),
    h: Math.max(220, botRight.y - topLeft.y),
    gridLats: MAP_CONFIG.globalGridLats,
    gridLons: MAP_CONFIG.globalGridLons
  };
}

async function renderReportPoster() {
  const ctx = reportCanvas.getContext('2d');
  const W = reportCanvas.width; // 1080
  const H = reportCanvas.height; // 1920

  const [sealImg, avatarImg] = await Promise.all([
    loadImageOptional('./assets/icon-zhuang.svg'),
    loadImageOptional('./assets/avatar-zhuang.jpg')
  ]);

  const metrics = computeAtlasMetrics();
  const hasGlobal = metrics.hasGlobalCities;

  // 1. 午夜深蓝背景渐变
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#050A14');
  bgGrad.addColorStop(0.45, '#0B162C');
  bgGrad.addColorStop(1, '#060C18');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const spot = ctx.createRadialGradient(W * 0.5, H * 0.42, 40, W * 0.5, H * 0.42, 620);
  spot.addColorStop(0, 'rgba(216, 179, 106, 0.14)');
  spot.addColorStop(0.55, 'rgba(22, 42, 82, 0.18)');
  spot.addColorStop(1, 'rgba(5, 10, 20, 0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 65; i++) {
    const sx = ((i * 173 + 47) % (W - 80)) + 40;
    const sy = ((i * 317 + 89) % (H - 80)) + 40;
    const r = i % 3 === 0 ? 2 : 1.1;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(243, 220, 155, 0.45)' : 'rgba(244, 241, 234, 0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 双层流沙香槟金外框
  ctx.strokeStyle = 'rgba(216, 179, 106, 0.28)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 36, 36, W - 72, H - 72, 30);
  ctx.stroke();

  const goldBorderGrad = ctx.createLinearGradient(0, 48, W, H - 48);
  goldBorderGrad.addColorStop(0, '#F3DC9B');
  goldBorderGrad.addColorStop(0.5, '#D8B36A');
  goldBorderGrad.addColorStop(1, '#A8823A');
  ctx.strokeStyle = goldBorderGrad;
  ctx.lineWidth = 3;
  drawRoundedRectPath(ctx, 50, 50, W - 100, H - 100, 24);
  ctx.stroke();

  // 3. 顶部繁体「庄」字金印
  const sealSize = 94;
  const sealX = W / 2 - sealSize / 2;
  const sealY = 92;

  if (sealImg) {
    ctx.save();
    drawRoundedRectPath(ctx, sealX, sealY, sealSize, sealSize, 20);
    ctx.clip();
    ctx.drawImage(sealImg, sealX, sealY, sealSize, sealSize);
    ctx.restore();
    ctx.strokeStyle = '#F3DC9B';
    ctx.lineWidth = 2.5;
    drawRoundedRectPath(ctx, sealX, sealY, sealSize, sealSize, 20);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#0D1A33';
    drawRoundedRectPath(ctx, sealX, sealY, sealSize, sealSize, 20);
    ctx.fill();
    ctx.strokeStyle = goldBorderGrad;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(243, 220, 155, 0.35)';
    ctx.lineWidth = 1.5;
    drawRoundedRectPath(ctx, sealX + 8, sealY + 8, sealSize - 16, sealSize - 16, 14);
    ctx.stroke();

    ctx.fillStyle = '#F3DC9B';
    ctx.font = '700 54px "Noto Serif SC", "Songti SC", "STSong", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('庄', W / 2, sealY + sealSize / 2 + 2);
  }

  // 标题与日期
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(216, 179, 106, 0.85)';
  ctx.font = '600 20px "Inter", sans-serif';
  ctx.fillText(
    hasGlobal ? 'ZHUANG  ·  GLOBAL BUSINESS ATLAS' : 'ZHUANG  ·  BUSINESS ATLAS',
    W / 2,
    224
  );

  const titleGrad = ctx.createLinearGradient(240, 250, 840, 300);
  titleGrad.addColorStop(0, '#FFF1C9');
  titleGrad.addColorStop(0.5, '#D8B36A');
  titleGrad.addColorStop(1, '#F3DC9B');
  ctx.fillStyle = titleGrad;
  ctx.font = '700 58px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.fillText(hasGlobal ? '小庄哥 · 全球商途战报' : '小庄哥 · 商途战报', W / 2, 294);

  const now = new Date();
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
  const dateLabel = hasGlobal
    ? `${dateStr} · 潮州制造 × 广州营销 · 辐射全球`
    : `${dateStr} · 潮州制造 × 广州营销 · 双核起航`;
  ctx.fillStyle = '#8E9BB5';
  ctx.font = '500 23px "Inter", "PingFang SC", sans-serif';
  ctx.fillText(dateLabel, W / 2, 340);

  // 4. 中央发光航线地图框
  const boxX = 90;
  const boxY = 382;
  const boxW = W - 180; // 900
  const boxH = 820;

  ctx.save();
  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 26);
  ctx.fillStyle = 'rgba(8, 15, 30, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(216, 179, 106, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();

  const frame = computePosterGeoFrame(metrics.litCities, hasGlobal);
  const mapPad = 34;
  const scale = Math.min((boxW - mapPad * 2) / frame.w, (boxH - mapPad * 2) / frame.h);
  const offsetX = boxX + (boxW - frame.w * scale) / 2;
  const offsetY = boxY + (boxH - frame.h * scale) / 2;

  const toPosterPt = (lat, lon) => {
    const p = projectGeo(lat, lon);
    return {
      x: offsetX + (p.x - frame.minX) * scale,
      y: offsetY + (p.y - frame.minY) * scale
    };
  };
  const rawToPosterPt = (raw) => ({
    x: offsetX + (raw.x - frame.minX) * scale,
    y: offsetY + (raw.y - frame.minY) * scale
  });

  // 网格线
  ctx.strokeStyle = 'rgba(216, 179, 106, 0.08)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 6]);
  frame.gridLats.forEach((lat) => {
    const py = toPosterPt(lat, MAP_CONFIG.lonMin).y;
    if (py >= boxY && py <= boxY + boxH) {
      ctx.beginPath();
      ctx.moveTo(boxX, py);
      ctx.lineTo(boxX + boxW, py);
      ctx.stroke();
    }
  });
  frame.gridLons.forEach((lon) => {
    const px = toPosterPt(MAP_CONFIG.latMax, lon).x;
    if (px >= boxX && px <= boxX + boxW) {
      ctx.beginPath();
      ctx.moveTo(px, boxY);
      ctx.lineTo(px, boxY + boxH);
      ctx.stroke();
    }
  });
  ctx.setLineDash([]);

  // 大陆与岛屿轮廓
  MAP_LANDMASSES.forEach((mass) => {
    const pts = mass.points.map(([lat, lon]) => toPosterPt(lat, lon));
    ctx.beginPath();
    if (pts.length >= 3) {
      const startMidX = (pts[pts.length - 1].x + pts[0].x) / 2;
      const startMidY = (pts[pts.length - 1].y + pts[0].y) / 2;
      ctx.moveTo(startMidX, startMidY);
      for (let i = 0; i < pts.length; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % pts.length];
        ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
      }
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(21, 39, 73, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(216, 179, 106, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });

  // 双核金桥与发光航线
  const hqRaw = projectGeo(PRIMARY_HQ.lat, PRIMARY_HQ.lon);
  const hqPoster = rawToPosterPt(hqRaw);
  const mktRaw = projectGeo(MARKETING_HQ.lat, MARKETING_HQ.lon);
  const mktPoster = rawToPosterPt(mktRaw);
  const bridgeCtrl = rawToPosterPt(getArcControlPoint(hqRaw, mktRaw, MARKETING_HQ));

  ctx.beginPath();
  ctx.moveTo(hqPoster.x, hqPoster.y);
  ctx.quadraticCurveTo(bridgeCtrl.x, bridgeCtrl.y, mktPoster.x, mktPoster.y);
  ctx.strokeStyle = 'rgba(255, 242, 201, 0.5)';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#FFF2C9';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  metrics.litCities.forEach((city) => {
    if (city.id === PRIMARY_HQ.id || city.id === MARKETING_HQ.id) return;
    const raw = projectGeo(city.lat, city.lon);
    const ctrlPoster = rawToPosterPt(getArcControlPoint(mktRaw, raw, city));
    const targetPoster = rawToPosterPt(raw);

    ctx.beginPath();
    ctx.moveTo(mktPoster.x, mktPoster.y);
    ctx.quadraticCurveTo(ctrlPoster.x, ctrlPoster.y, targetPoster.x, targetPoster.y);
    ctx.strokeStyle = 'rgba(243, 220, 155, 0.24)';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mktPoster.x, mktPoster.y);
    ctx.quadraticCurveTo(ctrlPoster.x, ctrlPoster.y, targetPoster.x, targetPoster.y);
    ctx.strokeStyle = 'rgba(243, 220, 155, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  });

  // 城市节点与防重叠文字
  const posterBoxes = [];
  const sortedCities = [...metrics.litCities].sort((a, b) => getLabelPriority(b) - getLabelPriority(a));
  const posterLabelSet = new Set();
  const labelShiftScale = hasGlobal ? Math.max(1.2, Math.min(2.2, scale * 1.4)) : scale;

  sortedCities.forEach((city) => {
    if (!hasGlobal) {
      posterLabelSet.add(city.id);
      return;
    }
    const p = toPosterPt(city.lat, city.lon);
    const lblCfg = city.label || { dx: 8, dy: 3, anchor: 'start' };
    const text = city.mapLabel || city.name;
    const fontSize = city.isHQ ? 21 : 17;
    const lx = p.x + lblCfg.dx * labelShiftScale;
    const ly = p.y + lblCfg.dy * labelShiftScale;
    const estW = text.length * fontSize * 1.05;
    let x1 = lx;
    if (lblCfg.anchor === 'end') x1 = lx - estW;
    else if (lblCfg.anchor === 'middle') x1 = lx - estW / 2;
    const x2 = x1 + estW;
    const y1 = ly - fontSize * 0.7;
    const y2 = ly + fontSize * 0.55;
    const overlaps = posterBoxes.some((b) => x1 < b.x2 && x2 > b.x1 && y1 < b.y2 && y2 > b.y1);
    if (!overlaps) {
      posterBoxes.push({ x1, x2, y1, y2 });
      posterLabelSet.add(city.id);
    }
  });

  metrics.litCities.forEach((city) => {
    const p = toPosterPt(city.lat, city.lon);
    ctx.beginPath();
    ctx.arc(p.x, p.y, city.isHQ ? 16 : 9.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(243, 220, 155, 0.24)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, city.isHQ ? 8 : 4.8, 0, Math.PI * 2);
    ctx.fillStyle = city.isHQ ? '#FFF0C2' : '#F3DC9B';
    ctx.fill();

    if (posterLabelSet.has(city.id)) {
      const lblCfg = city.label || { dx: 8, dy: 3, anchor: 'start' };
      const lx = p.x + lblCfg.dx * labelShiftScale;
      const ly = p.y + lblCfg.dy * labelShiftScale;
      const labelText = city.mapLabel || city.name;

      ctx.font = city.isHQ
        ? '700 21px "Noto Serif SC", "Songti SC", serif'
        : '600 17px "PingFang SC", "Inter", sans-serif';
      ctx.textAlign = lblCfg.anchor === 'end' ? 'right' : lblCfg.anchor === 'middle' ? 'center' : 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#070D19';
      ctx.strokeText(labelText, lx, ly);
      ctx.fillStyle = city.isHQ ? '#F3DC9B' : '#F4F1EA';
      ctx.fillText(labelText, lx, ly);
    }
  });

  // 海报地图左上角格局角标
  const scopeBadgeText = hasGlobal ? 'GLOBAL NETWORK · 全球跨洲格局' : 'ASIA-PACIFIC · 双核大本营';
  ctx.font = '600 17px "Inter", "PingFang SC", sans-serif';
  const badgeW = ctx.measureText(scopeBadgeText).width + 32;
  drawRoundedRectPath(ctx, boxX + 20, boxY + 20, badgeW, 38, 19);
  ctx.fillStyle = 'rgba(7, 13, 25, 0.84)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(243, 220, 155, 0.44)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#F3DC9B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(scopeBadgeText, boxX + 20 + badgeW / 2, boxY + 39);

  ctx.restore();

  // 5. 核心战绩三栏看板
  const statY = 1255;
  const cols = [
    { label: '已点亮城市', val: `${metrics.count} 城`, x: 230 },
    { label: '跨国商业版图', val: metrics.countriesText, x: 540 },
    { label: '估算商旅里程', val: `${metrics.roundTripKm.toLocaleString()} km`, x: 850 }
  ];

  cols.forEach((col, i) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#8E9BB5';
    ctx.font = '500 22px "PingFang SC", sans-serif';
    ctx.fillText(col.label, col.x, statY);

    let fontSize = 34;
    ctx.font = `700 ${fontSize}px "Inter", "PingFang SC", sans-serif`;
    while (ctx.measureText(col.val).width > 276 && fontSize > 20) {
      fontSize -= 2;
      ctx.font = `700 ${fontSize}px "Inter", "PingFang SC", sans-serif`;
    }
    ctx.fillStyle = '#F3DC9B';
    ctx.fillText(col.val, col.x, statY + 48);

    if (i < 2) {
      const divX = col.x + 155;
      ctx.strokeStyle = 'rgba(216, 179, 106, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(divX, statY - 12);
      ctx.lineTo(divX, statY + 56);
      ctx.stroke();
    }
  });

  // 6. 已点亮城市清单胶囊排版
  let pillX = 96;
  let pillY = 1365;
  const maxRight = W - 96;
  ctx.font = '600 21px "PingFang SC", sans-serif';

  for (let i = 0; i < metrics.litCities.length; i++) {
    const city = metrics.litCities[i];
    const label = city.isHQ ? `${city.name} · ${city.hqRole}` : city.name;
    const textW = ctx.measureText(label).width;
    const pillW = textW + 32;
    const pillH = 42;

    if (pillX + pillW > maxRight) {
      pillX = 96;
      pillY += 54;
    }
    if (pillY > 1595) {
      const restCount = metrics.litCities.length - i;
      if (restCount > 0) {
        const moreText = `+${restCount} 城`;
        const mw = ctx.measureText(moreText).width + 30;
        drawRoundedRectPath(ctx, pillX, pillY - 54, mw, pillH, 21);
      }
      break;
    }

    drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 21);
    ctx.fillStyle = city.isHQ ? 'rgba(216, 179, 106, 0.24)' : 'rgba(16, 28, 52, 0.85)';
    ctx.fill();
    ctx.strokeStyle = city.isHQ ? 'rgba(243, 220, 155, 0.78)' : 'rgba(216, 179, 106, 0.34)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = city.isHQ ? '#F3DC9B' : '#F4F1EA';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + pillW / 2, pillY + pillH / 2 + 1);

    pillX += pillW + 10;
  }

  // 7. 底部金句与小庄哥迷你形象角标
  ctx.strokeStyle = 'rgba(216, 179, 106, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 1656);
  ctx.lineTo(W - 96, 1656);
  ctx.stroke();

  const quote = REPORT_QUOTES[state.quoteIndex % REPORT_QUOTES.length];
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#F3DC9B';
  ctx.font = '700 34px "Noto Serif SC", "Songti SC", "STSong", serif';
  ctx.fillText(`“${quote}”`, 96, 1736);

  ctx.fillStyle = '#8E9BB5';
  ctx.font = '500 21px "Inter", "PingFang SC", sans-serif';
  ctx.fillText(
    hasGlobal
      ? '庄 · 版图  |  潮州制造 · 广州营销 · 跨越山海连接全球'
      : '庄 · 版图  |  潮州制造 · 广州营销 · 高定商途行记',
    96,
    1786
  );

  // 右下角小庄哥圆形香槟金光环角标
  const avCx = W - 156;
  const avCy = 1752;
  const avR = 54;

  const halo = ctx.createRadialGradient(avCx, avCy, avR - 6, avCx, avCy, avR + 20);
  halo.addColorStop(0, 'rgba(243, 220, 155, 0.42)');
  halo.addColorStop(1, 'rgba(216, 179, 106, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(avCx, avCy, avR + 20, 0, Math.PI * 2);
  ctx.fill();

  if (avatarImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.clip();
    const minSide = Math.min(avatarImg.width, avatarImg.height);
    const sx = (avatarImg.width - minSide) / 2;
    const sy = (avatarImg.height - minSide) / 2;
    ctx.drawImage(avatarImg, sx, sy, minSide, minSide, avCx - avR, avCy - avR, avR * 2, avR * 2);
    ctx.restore();
  } else {
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.fillStyle = '#0D1A33';
    ctx.fill();

    ctx.fillStyle = '#F3DC9B';
    ctx.font = '700 36px "Noto Serif SC", "Songti SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('庄', avCx, avCy - 6);

    ctx.fillStyle = '#8E9BB5';
    ctx.font = '600 13px "Inter", sans-serif';
    ctx.fillText('VIP', avCx, avCy + 26);
  }

  ctx.beginPath();
  ctx.arc(avCx, avCy, avR + 2, 0, Math.PI * 2);
  ctx.strokeStyle = goldBorderGrad;
  ctx.lineWidth = 4;
  ctx.stroke();
}

openReportBtn.addEventListener('click', async () => {
  reportModal.hidden = false;
  await renderReportPoster();
});

closeReportBtn.addEventListener('click', () => {
  reportModal.hidden = true;
});

cycleQuoteBtn.addEventListener('click', async () => {
  state.quoteIndex = (state.quoteIndex + 1) % REPORT_QUOTES.length;
  await renderReportPoster();
});

downloadReportBtn.addEventListener('click', () => {
  const filename = `小庄哥商途战报-${getTodayKey().replace(/-/g, '')}.png`;
  const triggerDownload = (url) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('高清商途战报已保存');
  };

  if (reportCanvas.toBlob) {
    reportCanvas.toBlob((blob) => {
      if (!blob) {
        triggerDownload(reportCanvas.toDataURL('image/png'));
        return;
      }
      const url = URL.createObjectURL(blob);
      triggerDownload(url);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  } else {
    triggerDownload(reportCanvas.toDataURL('image/png'));
  }
});

// =============================================================================
// 4. 差旅模块：三地时钟（广州 + 曼谷 + 可切换国际时区）、四币种极速汇率、跳伞前物资检查
// =============================================================================
const INTL_CLOCK_KEY = 'zhuang_atlas_intl_clock_idx_v1';
const INTL_CLOCK_PRESETS = [
  { city: '迪拜', gmt: 'GMT+4', tz: 'Asia/Dubai' },
  { city: '内罗毕', gmt: 'GMT+3', tz: 'Africa/Nairobi' },
  { city: '开罗', gmt: 'GMT+2', tz: 'Africa/Cairo' },
  { city: '伦敦', gmt: 'GMT+0', tz: 'Europe/London' },
  { city: '纽约', gmt: 'GMT-5', tz: 'America/New_York' },
  { city: '东京', gmt: 'GMT+9', tz: 'Asia/Tokyo' }
];

let intlClockIdx = (() => {
  try {
    const saved = Number(localStorage.getItem(INTL_CLOCK_KEY));
    return Number.isInteger(saved) && saved >= 0 && saved < INTL_CLOCK_PRESETS.length ? saved : 0;
  } catch {
    return 0;
  }
})();

function syncIntlClockLabel() {
  const preset = INTL_CLOCK_PRESETS[intlClockIdx] || INTL_CLOCK_PRESETS[0];
  const cityEl = document.getElementById('clock-city-intl');
  const gmtEl = document.getElementById('clock-gmt-intl');
  if (cityEl) cityEl.textContent = `${preset.city} ⇄`;
  if (gmtEl) gmtEl.textContent = preset.gmt;
}

const intlClockTile = document.getElementById('clock-tile-intl');
if (intlClockTile) {
  const cycleIntlClock = () => {
    intlClockIdx = (intlClockIdx + 1) % INTL_CLOCK_PRESETS.length;
    try {
      localStorage.setItem(INTL_CLOCK_KEY, String(intlClockIdx));
    } catch {
      // 忽略存储异常
    }
    syncIntlClockLabel();
    updateClocks();
    const preset = INTL_CLOCK_PRESETS[intlClockIdx];
    if (typeof showToast === 'function') showToast(`已切换国际时区：${preset.city}（${preset.gmt}）`);
  };
  intlClockTile.addEventListener('click', cycleIntlClock);
  intlClockTile.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cycleIntlClock();
    }
  });
}

function updateClocks() {
  const now = new Date();
  const intlPreset = INTL_CLOCK_PRESETS[intlClockIdx] || INTL_CLOCK_PRESETS[0];
  syncIntlClockLabel();

  const zones = [
    { timeEl: 'clock-time-cn', dateEl: 'clock-date-cn', tz: 'Asia/Shanghai' },
    { timeEl: 'clock-time-th', dateEl: 'clock-date-th', tz: 'Asia/Bangkok' },
    { timeEl: 'clock-time-intl', dateEl: 'clock-date-intl', tz: intlPreset.tz }
  ];

  zones.forEach((z) => {
    const timeNode = document.getElementById(z.timeEl);
    const dateNode = document.getElementById(z.dateEl);
    if (!timeNode || !dateNode) return;

    const timeStr = new Intl.DateTimeFormat('zh-CN', {
      timeZone: z.tz,
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(now);

    const dateParts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: z.tz,
      month: 'numeric',
      day: 'numeric',
      weekday: 'short'
    }).formatToParts(now);

    const m = dateParts.find((p) => p.type === 'month')?.value || '';
    const d = dateParts.find((p) => p.type === 'day')?.value || '';
    const w = dateParts.find((p) => p.type === 'weekday')?.value || '';

    timeNode.textContent = timeStr;
    dateNode.textContent = `${m}月${d}日 · ${w}`;
  });
}

// 汇率换算器
const fxListEl = document.getElementById('fx-list');
const fxStatusText = document.getElementById('fx-status-text');
const fxCrossLine = document.getElementById('fx-cross-line');
const fxRefreshBtn = document.getElementById('fx-refresh-btn');

function formatCurrencyVal(num) {
  if (!Number.isFinite(num)) return '';
  if (num === 0) return '0';
  return Number(num.toFixed(2)).toString();
}

function buildFxRows() {
  fxListEl.innerHTML = '';
  CURRENCY_META.forEach((meta) => {
    const row = document.createElement('div');
    row.className = `fx-row ${state.fxActiveCurrency === meta.code ? 'is-active' : ''}`;
    row.dataset.code = meta.code;

    row.innerHTML = `
      <div class="fx-meta">
        <span class="fx-code-badge">${meta.flag}</span>
        <div class="fx-name-wrap">
          <span class="fx-code">${meta.code}</span>
          <span class="fx-cname">${meta.name}</span>
        </div>
      </div>
      <div class="fx-input-wrap">
        <span class="fx-symbol">${meta.symbol}</span>
        <input
          type="text"
          inputmode="decimal"
          class="fx-input"
          id="fx-input-${meta.code}"
          data-code="${meta.code}"
          aria-label="${meta.name}金额"
        />
      </div>
    `;

    const input = row.querySelector('input');
    input.addEventListener('focus', () => setActiveFxCurrency(meta.code));
    input.addEventListener('input', (e) => {
      const raw = e.target.value.replace(/[^\d.]/g, '');
      const parts = raw.split('.');
      const cleaned = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : raw;
      if (cleaned !== e.target.value) {
        e.target.value = cleaned;
      }
      const val = parseFloat(cleaned);
      state.fxActiveCurrency = meta.code;
      highlightActiveFxRow();

      if (Number.isFinite(val)) {
        const rate = state.fxRates[meta.code] || 1;
        state.fxAmountCNY = val / rate;
        syncFxInputs(meta.code);
      } else if (cleaned === '') {
        state.fxAmountCNY = 0;
        syncFxInputs(meta.code, true);
      }
    });

    fxListEl.appendChild(row);
  });

  syncFxInputs();
}

function highlightActiveFxRow() {
  document.querySelectorAll('.fx-row').forEach((row) => {
    row.classList.toggle('is-active', row.dataset.code === state.fxActiveCurrency);
  });
}

function setActiveFxCurrency(code) {
  state.fxActiveCurrency = code;
  highlightActiveFxRow();
}

function syncFxInputs(skipCode = null, isBlank = false) {
  CURRENCY_META.forEach((meta) => {
    if (meta.code === skipCode) return;
    const input = document.getElementById(`fx-input-${meta.code}`);
    if (!input) return;
    if (isBlank) {
      input.value = '';
    } else {
      const converted = state.fxAmountCNY * (state.fxRates[meta.code] || 1);
      input.value = formatCurrencyVal(converted);
    }
  });

  fxCrossLine.textContent = `1 CNY ≈ ${state.fxRates.MYR.toFixed(3)} MYR · ${state.fxRates.THB.toFixed(2)} THB · ${state.fxRates.USD.toFixed(3)} USD`;
}

document.querySelectorAll('.quick-amt-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const amt = Number(btn.dataset.amt);
    const activeCode = state.fxActiveCurrency || 'CNY';
    const rate = state.fxRates[activeCode] || 1;
    state.fxAmountCNY = amt / rate;
    syncFxInputs();
  });
});

async function fetchLiveRates(manual = false) {
  const cached = readJSON(STORAGE.FX_CACHE, null);
  if (cached?.rates && !manual) {
    state.fxRates = { ...DEFAULT_FX_RATES, ...cached.rates };
    state.fxIsLive = Boolean(cached.isLive);
    state.fxUpdatedLabel = cached.label || '参考汇率 · 离线可用';
    fxStatusText.textContent = state.fxUpdatedLabel;
    syncFxInputs();
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch('https://open.er-api.com/v6/latest/CNY', {
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error('FX_HTTP_ERR');

    const data = await res.json();
    const r = data?.rates;
    if (r && r.MYR && r.THB && r.USD) {
      state.fxRates = {
        CNY: 1,
        MYR: Number(r.MYR),
        THB: Number(r.THB),
        USD: Number(r.USD)
      };
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      state.fxIsLive = true;
      state.fxUpdatedLabel = `实时汇率 · 校准于 ${hhmm}`;
      fxStatusText.textContent = state.fxUpdatedLabel;

      writeJSON(STORAGE.FX_CACHE, {
        rates: state.fxRates,
        isLive: true,
        label: state.fxUpdatedLabel
      });

      syncFxInputs();
      if (manual) showToast('已同步最新实时汇率');
    }
  } catch {
    clearTimeout(timer);
    if (!state.fxIsLive) {
      state.fxUpdatedLabel = '参考汇率 · 离线可用';
      fxStatusText.textContent = state.fxUpdatedLabel;
    }
    if (manual) showToast('当前离线，已启用内置参考汇率');
  }
}

fxRefreshBtn.addEventListener('click', () => fetchLiveRates(true));

// 跳伞前物资检查清单
const packingGroupsEl = document.getElementById('packing-groups');
const packingProgressText = document.getElementById('packing-progress-text');
const packingProgressBar = document.getElementById('packing-progress-bar');
const fullGearBanner = document.getElementById('full-gear-banner');
const packingResetBtn = document.getElementById('packing-reset-btn');
const addPackingForm = document.getElementById('add-packing-form');
const newPackingInput = document.getElementById('new-packing-input');
const newPackingGroup = document.getElementById('new-packing-group');

function renderPackingList() {
  packingGroupsEl.innerHTML = '';

  const groups = [
    { key: 'business', title: '商务差旅', tag: '' },
    { key: 'tactical', title: '战术外设', tag: '和平精英彩蛋' }
  ];

  groups.forEach((grp) => {
    const items = state.packingItems.filter((item) => item.group === grp.key);
    const wrap = document.createElement('div');

    const head = document.createElement('div');
    head.className = 'packing-group-head';
    head.innerHTML = `<span class="packing-group-title">${grp.title}</span>${
      grp.tag ? `<span class="tactical-tag">${grp.tag}</span>` : ''
    }`;
    wrap.appendChild(head);

    const list = document.createElement('div');
    list.className = 'packing-items';

    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = `packing-item ${item.checked ? 'is-checked' : ''}`;

      const checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'packing-check-btn';

      const boxSpan = document.createElement('span');
      boxSpan.className = 'check-box';
      boxSpan.setAttribute('aria-hidden', 'true');
      boxSpan.innerHTML = `
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4">
          <path d="M3.2 8.2 6.6 11.6 12.8 4.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      `;
      const labelSpan = document.createElement('span');
      labelSpan.className = 'packing-label';
      labelSpan.textContent = item.label;
      checkBtn.appendChild(boxSpan);
      checkBtn.appendChild(labelSpan);

      checkBtn.addEventListener('click', () => {
        item.checked = !item.checked;
        writeJSON(STORAGE.PACKING, state.packingItems);
        renderPackingList();
      });
      row.appendChild(checkBtn);

      if (item.custom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'packing-del-btn';
        delBtn.setAttribute('aria-label', `删除 ${item.label}`);
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => {
          state.packingItems = state.packingItems.filter((i) => i.id !== item.id);
          writeJSON(STORAGE.PACKING, state.packingItems);
          renderPackingList();
        });
        row.appendChild(delBtn);
      }

      list.appendChild(row);
    });

    wrap.appendChild(list);
    packingGroupsEl.appendChild(wrap);
  });

  const total = state.packingItems.length;
  const done = state.packingItems.filter((i) => i.checked).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  packingProgressText.textContent = `${done} / ${total}`;
  packingProgressBar.style.width = `${pct}%`;
  fullGearBanner.hidden = !(total > 0 && done === total);
}

packingResetBtn.addEventListener('click', () => {
  state.packingItems = state.packingItems.map((i) => ({ ...i, checked: false }));
  writeJSON(STORAGE.PACKING, state.packingItems);
  renderPackingList();
  showToast('物资清单已重置，准备下一趟出征');
});

addPackingForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const label = newPackingInput.value.trim();
  if (!label) return;
  state.packingItems.push({
    id: `pack-${Date.now()}`,
    label,
    group: newPackingGroup.value,
    checked: false,
    custom: true
  });
  writeJSON(STORAGE.PACKING, state.packingItems);
  newPackingInput.value = '';
  renderPackingList();
  showToast(`已添入物资：「${label}」`);
});

// =============================================================================
// 5. 招财签模块：摇签动效、签文呈现与分享
// =============================================================================
const fortuneCylinder = document.getElementById('fortune-cylinder');
const drawFortuneBtn = document.getElementById('draw-fortune-btn');
const drawFortuneLabel = document.getElementById('draw-fortune-label');
const shareFortuneBtn = document.getElementById('share-fortune-btn');
const fortuneSlipCard = document.getElementById('fortune-slip-card');
const slipNumber = document.getElementById('slip-number');
const slipLevel = document.getElementById('slip-level');
const slipTitle = document.getElementById('slip-title');
const slipPoem = document.getElementById('slip-poem');
const slipMeaning = document.getElementById('slip-meaning');
const slipYi = document.getElementById('slip-yi');
const slipJi = document.getElementById('slip-ji');

function displayFortuneLot(lot) {
  state.currentFortune = lot;
  slipNumber.textContent = lot.numText;
  slipLevel.textContent = lot.level;
  slipTitle.textContent = lot.title;
  slipPoem.innerHTML = lot.poem.map((line) => `<p>${line}</p>`).join('');
  slipMeaning.textContent = lot.meaning;
  slipYi.textContent = lot.yi;
  slipJi.textContent = lot.ji;

  fortuneSlipCard.hidden = false;
  shareFortuneBtn.hidden = false;
  drawFortuneLabel.textContent = '重抽一支';
}

function restoreTodayFortune() {
  const saved = readJSON(STORAGE.FORTUNE, null);
  if (saved && saved.dateStr === getTodayKey()) {
    const lot = FORTUNE_LOTS.find((l) => l.id === saved.lotId);
    if (lot) displayFortuneLot(lot);
  }
}

drawFortuneBtn.addEventListener('click', () => {
  if (state.isShaking) return;
  state.isShaking = true;
  drawFortuneBtn.disabled = true;
  drawFortuneLabel.textContent = '诚心祈运中...';

  fortuneCylinder.classList.remove('is-shaking');
  void fortuneCylinder.offsetWidth;
  fortuneCylinder.classList.add('is-shaking');

  setTimeout(() => {
    const pool = FORTUNE_LOTS.filter((l) => l.id !== state.currentFortune?.id);
    const chosen = pool[Math.floor(Math.random() * pool.length)];

    fortuneCylinder.classList.remove('is-shaking');
    displayFortuneLot(chosen);
    writeJSON(STORAGE.FORTUNE, { dateStr: getTodayKey(), lotId: chosen.id });

    state.isShaking = false;
    drawFortuneBtn.disabled = false;
  }, 1200);
});

shareFortuneBtn.addEventListener('click', async () => {
  const lot = state.currentFortune;
  if (!lot) return;
  const text = [
    `【庄 · 版图 | 老爷保号每日商战签】`,
    `${lot.numText} · ${lot.level}「${lot.title}」`,
    ...lot.poem,
    `宜：${lot.yi}`,
    `忌：${lot.ji}`,
    `祝小庄哥出差大吉、大单必成！`
  ].join('\n');

  if (navigator.share) {
    try {
      await navigator.share({ title: '庄 · 版图 招财吉签', text });
      return;
    } catch {
      // 用户取消或环境不支持时自动降级到剪贴板复制
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    showToast('好意头签文已复制，快去接财运');
  } catch {
    showToast(`今日上吉签：${lot.title}`);
  }
});

// =============================================================================
// 6. 酒局模块：Web Audio 合成音效 + 黑金大话骰盅 + 流沙金命运转盘
// =============================================================================
const banquetSoundBtn = document.getElementById('banquet-sound-btn');
const banquetSoundLabel = document.getElementById('banquet-sound-label');
const banquetModeBtns = document.querySelectorAll('.banquet-mode-btn');
const banquetDicePanel = document.getElementById('banquet-dice-panel');
const banquetWheelPanel = document.getElementById('banquet-wheel-panel');

const AudioEngine = (() => {
  let ctx = null;

  function ensureCtx() {
    if (state.banquetMuted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!ctx) ctx = new Ctx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function playNoiseClick(audioCtx, when, centerFreq, q, gainPeak, dur) {
    const sampleLen = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
    const buffer = audioCtx.createBuffer(1, sampleLen, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp((-i / sampleLen) * 5);
    }

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, when);
    filter.Q.setValueAtTime(q, when);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(gainPeak, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    src.start(when);
    src.stop(when + dur + 0.01);
  }

  function playDiceRoll() {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const tapOffsets = [0.02, 0.09, 0.16, 0.23, 0.31, 0.39, 0.48, 0.57, 0.67, 0.77];
      tapOffsets.forEach((offset, idx) => {
        const when = now + offset;
        const decay = 1 - idx * 0.065;
        // 清脆象牙骰碰撞声
        playNoiseClick(audioCtx, when, 2100 + (idx % 4) * 320, 4.2, 0.24 * decay, 0.045);

        // 骰盅内壁木/皮质共鸣短音
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(310 + (idx % 3) * 55, when);
        osc.frequency.exponentialRampToValueAtTime(140, when + 0.036);
        g.gain.setValueAtTime(0.09 * decay, when);
        g.gain.exponentialRampToValueAtTime(0.0008, when + 0.04);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(when);
        osc.stop(when + 0.045);
      });
    } catch {
      // 静默兜底
    }
  }

  function playCupLift() {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      playNoiseClick(audioCtx, now, 1100, 1.8, 0.09, 0.07);
    } catch {
      // 静默兜底
    }
  }

  function playWheelTick() {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.024);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.026);
      osc.connect(g);
      g.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // 静默兜底
    }
  }

  function playResultChime() {
    const audioCtx = ensureCtx();
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        g.gain.setValueAtTime(0.001, now + i * 0.06);
        g.gain.linearRampToValueAtTime(0.09, now + i * 0.06 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.06 + 0.48);
        osc.connect(g);
        g.connect(audioCtx.destination);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.5);
      });
    } catch {
      // 静默兜底
    }
  }

  return { playDiceRoll, playCupLift, playWheelTick, playResultChime };
})();

function syncSoundToggleUI() {
  banquetSoundBtn.classList.toggle('is-muted', state.banquetMuted);
  banquetSoundBtn.setAttribute('aria-pressed', String(state.banquetMuted));
  banquetSoundLabel.textContent = state.banquetMuted ? '已静音' : '音效开';
}

banquetSoundBtn.addEventListener('click', () => {
  state.banquetMuted = !state.banquetMuted;
  writeJSON(STORAGE.BANQUET_MUTED, state.banquetMuted);
  syncSoundToggleUI();
  showToast(state.banquetMuted ? '酒局音效已静音' : '酒局音效已开启');
});

banquetModeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.banquetMode;
    state.banquetMode = mode;
    banquetModeBtns.forEach((b) => {
      const active = b.dataset.banquetMode === mode;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    banquetDicePanel.hidden = mode !== 'dice';
    banquetWheelPanel.hidden = mode !== 'wheel';
    if (mode === 'wheel') {
      requestAnimationFrame(() => drawWheel());
    }
  });
});

// ---- 玩法 A：黑金大话骰盅 ----
const diceTrayEl = document.getElementById('dice-tray');
const diceCupLid = document.getElementById('dice-cup-lid');
const diceStateBadge = document.getElementById('dice-state-badge');
const diceSummaryBar = document.getElementById('dice-summary-bar');
const dicePeekBtn = document.getElementById('dice-peek-btn');
const diceRevealBtn = document.getElementById('dice-reveal-btn');
const diceRollBtn = document.getElementById('dice-roll-btn');
const diceRollLabel = document.getElementById('dice-roll-label');
const diceMotionBtn = document.getElementById('dice-motion-btn');

const PIP_LAYOUTS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

function renderDiceTray() {
  diceTrayEl.innerHTML = '';
  state.diceValues.forEach((val, idx) => {
    const die = document.createElement('div');
    die.className = 'die-cube';
    die.setAttribute('aria-label', `第 ${idx + 1} 颗骰子 ${val} 点`);

    const activeIndices = PIP_LAYOUTS[val] || [4];
    const isCrimson = val === 1 || val === 4;

    for (let cell = 0; cell < 9; cell++) {
      const cellEl = document.createElement('span');
      cellEl.className = 'die-cell';
      if (activeIndices.includes(cell)) {
        const pip = document.createElement('span');
        pip.className = `die-pip ${isCrimson ? 'die-pip--crimson' : ''} ${val === 1 ? 'die-pip--one' : ''}`;
        cellEl.appendChild(pip);
      }
      die.appendChild(cellEl);
    }

    diceTrayEl.appendChild(die);
  });
}

function detectDiceCombo(counts) {
  const vals = Object.values(counts);
  if (vals.includes(5)) return '五同豹子';
  if (vals.includes(4)) return '四条炸裂';
  const sortedKey = Object.keys(counts)
    .map(Number)
    .sort((a, b) => a - b)
    .join('');
  if (sortedKey === '12345' || sortedKey === '23456') return '天顺';
  return '';
}

function renderDiceSummary() {
  diceSummaryBar.innerHTML = '';
  const visible = state.dicePhase === 'peeking' || state.dicePhase === 'revealed';

  if (!visible) {
    const locked = document.createElement('span');
    locked.className = 'dice-summary-locked';
    locked.textContent =
      state.dicePhase === 'shaking'
        ? '🎲 骰盅急摇中...'
        : '🔒 点数已封存，按住「按住偷看」查验底牌';
    diceSummaryBar.appendChild(locked);
    return;
  }

  const counts = {};
  state.diceValues.forEach((v) => {
    counts[v] = (counts[v] || 0) + 1;
  });

  const combo = detectDiceCombo(counts);
  if (combo) {
    const badge = document.createElement('span');
    badge.className = 'dice-summary-combo';
    badge.textContent = combo;
    diceSummaryBar.appendChild(badge);
  }

  [6, 5, 4, 3, 2, 1].forEach((face) => {
    const n = counts[face];
    if (!n) return;
    const chip = document.createElement('span');
    chip.className = `dice-summary-chip ${face === 1 || face === 4 ? 'dice-summary-chip--crimson' : ''}`;
    chip.textContent = `${face}点×${n}`;
    diceSummaryBar.appendChild(chip);
  });
}

function syncDiceUI() {
  const phase = state.dicePhase;
  diceCupLid.classList.remove('is-covered', 'is-shaking', 'is-peeking', 'is-revealed');

  if (phase === 'covered') {
    diceCupLid.classList.add('is-covered');
    diceStateBadge.textContent = '已摇妥 · 盖盅保密中';
    diceRevealBtn.textContent = '一键亮底';
    diceRevealBtn.classList.remove('is-revealed');
  } else if (phase === 'shaking') {
    diceCupLid.classList.add('is-covered', 'is-shaking');
    diceStateBadge.textContent = '摇盅洗点中...';
  } else if (phase === 'peeking') {
    diceCupLid.classList.add('is-peeking');
    diceStateBadge.textContent = '偷看中 · 松手立即盖回';
  } else if (phase === 'revealed') {
    diceCupLid.classList.add('is-revealed');
    diceStateBadge.textContent = '全场已亮底 · 验点就绪';
    diceRevealBtn.textContent = '重新盖盅';
    diceRevealBtn.classList.add('is-revealed');
  }

  dicePeekBtn.classList.toggle('is-holding', phase === 'peeking');
  renderDiceSummary();
}

function rollDice() {
  if (state.dicePhase === 'shaking') return;

  state.dicePhase = 'shaking';
  diceRollBtn.disabled = true;
  diceRollLabel.textContent = '摇盅中...';
  syncDiceUI();

  AudioEngine.playDiceRoll();
  if (navigator.vibrate) {
    try {
      navigator.vibrate([30, 25, 40]);
    } catch {
      // 忽略不支持震动的设备
    }
  }

  setTimeout(() => {
    state.diceValues = Array.from({ length: 5 }, () => randomDieFace());
    renderDiceTray();
    state.dicePhase = 'covered';
    diceRollBtn.disabled = false;
    diceRollLabel.textContent = '摇动骰盅';
    syncDiceUI();
  }, 820);
}

function startPeek(e) {
  if (e?.cancelable) e.preventDefault();
  if (state.dicePhase === 'shaking' || state.dicePhase === 'revealed') return;
  if (state.dicePhase !== 'peeking') {
    state.dicePhase = 'peeking';
    AudioEngine.playCupLift();
    syncDiceUI();
  }
}

function endPeek() {
  if (state.dicePhase === 'peeking') {
    state.dicePhase = 'covered';
    syncDiceUI();
  }
}

dicePeekBtn.addEventListener('pointerdown', startPeek);
dicePeekBtn.addEventListener('pointerup', endPeek);
dicePeekBtn.addEventListener('pointercancel', endPeek);
dicePeekBtn.addEventListener('pointerleave', endPeek);
dicePeekBtn.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', endPeek);

diceRevealBtn.addEventListener('click', () => {
  if (state.dicePhase === 'shaking') return;
  if (state.dicePhase === 'revealed') {
    state.dicePhase = 'covered';
  } else {
    state.dicePhase = 'revealed';
    AudioEngine.playCupLift();
  }
  syncDiceUI();
});

diceRollBtn.addEventListener('click', rollDice);

// 手机摇一摇（DeviceMotion）可选支持
function handleDeviceMotion(event) {
  if (!state.motionEnabled || state.activeTab !== 'banquet' || state.banquetMode !== 'dice') return;
  const acc = event.accelerationIncludingGravity || event.acceleration;
  if (!acc) return;
  const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
  const now = Date.now();
  if (mag > 22 && now - state.lastShakeAt > 1400) {
    state.lastShakeAt = now;
    rollDice();
  }
}

function enableDeviceMotion() {
  if (!state.motionListenerAttached) {
    window.addEventListener('devicemotion', handleDeviceMotion);
    state.motionListenerAttached = true;
  }
  state.motionEnabled = true;
  diceMotionBtn.classList.add('is-active');
  diceMotionBtn.setAttribute('aria-pressed', 'true');
  diceMotionBtn.textContent = '摇一摇已开启';
}

diceMotionBtn.addEventListener('click', async () => {
  if (state.motionEnabled) {
    state.motionEnabled = false;
    diceMotionBtn.classList.remove('is-active');
    diceMotionBtn.setAttribute('aria-pressed', 'false');
    diceMotionBtn.textContent = '摇一摇感应';
    showToast('已关闭摇一摇感应');
    return;
  }

  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    try {
      const perm = await DeviceMotionEvent.requestPermission();
      if (perm === 'granted') {
        enableDeviceMotion();
        showToast('手机摇一摇开局已开启');
      } else {
        showToast('未获得运动传感器权限，可点击按钮摇盅');
      }
    } catch {
      showToast('当前环境不支持传感器授权，请点击按钮摇盅');
    }
  } else if (typeof window.DeviceMotionEvent !== 'undefined') {
    enableDeviceMotion();
    showToast('手机摇一摇开局已开启');
  } else {
    showToast('当前设备不支持晃动感应，请使用摇动骰盅按钮');
  }
});

// ---- 玩法 B：流沙金命运转盘 ----
const wheelCanvas = document.getElementById('wheel-canvas');
const wheelPointer = document.getElementById('wheel-pointer');
const wheelSpinBtn = document.getElementById('wheel-spin-btn');
const wheelResultCard = document.getElementById('wheel-result-card');
const wheelResultText = document.getElementById('wheel-result-text');
const wheelAgainBtn = document.getElementById('wheel-again-btn');
const wheelCountBadge = document.getElementById('wheel-count-badge');
const wheelOptionsList = document.getElementById('wheel-options-list');
const wheelAddForm = document.getElementById('wheel-add-form');
const wheelNewInput = document.getElementById('wheel-new-input');
const wheelResetBtn = document.getElementById('wheel-reset-btn');

let pointerTickTimer = null;

function pulseWheelPointer() {
  wheelPointer.classList.add('is-ticking');
  clearTimeout(pointerTickTimer);
  pointerTickTimer = setTimeout(() => {
    wheelPointer.classList.remove('is-ticking');
  }, 68);
}

function getCurrentSectorIndex(angle, count) {
  const slice = (Math.PI * 2) / count;
  const rel = ((-angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return Math.floor(rel / slice) % count;
}

function drawWheel(highlightIdx = -1) {
  const ctx = wheelCanvas.getContext('2d');
  const size = wheelCanvas.width; // 640
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - 10;
  const rimR = outerR - 14;

  const opts = state.wheelOptions;
  const n = opts.length;
  const slice = (Math.PI * 2) / n;

  ctx.clearRect(0, 0, size, size);

  // 1. 外圈流沙金刻度环底盘
  const rimGrad = ctx.createLinearGradient(0, 0, size, size);
  rimGrad.addColorStop(0, '#F3DC9B');
  rimGrad.addColorStop(0.5, '#A8823A');
  rimGrad.addColorStop(1, '#F3DC9B');
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = '#091224';
  ctx.fill();
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  // 2. 扇区绘制（顶部 12 点为 -PI/2）
  for (let i = 0; i < n; i++) {
    const startAngle = -Math.PI / 2 + state.wheelAngle + i * slice;
    const endAngle = startAngle + slice;
    const isAlt = i % 2 === 1;
    const isHit = i === highlightIdx;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rimR, startAngle, endAngle);
    ctx.closePath();

    if (isHit) {
      const hitGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, rimR);
      hitGrad.addColorStop(0, '#463616');
      hitGrad.addColorStop(1, '#7B5E27');
      ctx.fillStyle = hitGrad;
    } else {
      const secGrad = ctx.createRadialGradient(cx, cy, 32, cx, cy, rimR);
      if (isAlt) {
        secGrad.addColorStop(0, '#132446');
        secGrad.addColorStop(1, '#1B315C');
      } else {
        secGrad.addColorStop(0, '#091326');
        secGrad.addColorStop(1, '#0E1C38');
      }
      ctx.fillStyle = secGrad;
    }
    ctx.fill();

    // 扇区流沙金分隔线
    ctx.strokeStyle = 'rgba(216, 179, 106, 0.52)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 扇区文字（沿半径居中排布，支持多字自动缩字号）
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(startAngle + slice / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const label = opts[i];
    const fontSize = label.length >= 8 ? 20 : label.length >= 6 ? 22 : 25;
    ctx.font = `700 ${fontSize}px "Noto Serif SC", "PingFang SC", sans-serif`;
    ctx.fillStyle = isHit ? '#FFF5D6' : isAlt ? '#F3DC9B' : '#F4F1EA';
    ctx.fillText(label, rimR - 26, 0, rimR - 92);
    ctx.restore();

    // 外圈金色铆钉珠
    const pegX = cx + Math.cos(startAngle) * (outerR - 6);
    const pegY = cy + Math.sin(startAngle) * (outerR - 6);
    ctx.beginPath();
    ctx.arc(pegX, pegY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#F3DC9B';
    ctx.fill();
  }

  // 3. 内装饰细金圈
  ctx.beginPath();
  ctx.arc(cx, cy, rimR - 10, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(243, 220, 155, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#070D19';
  ctx.fill();
  ctx.strokeStyle = 'rgba(243, 220, 155, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function spinWheel() {
  if (state.wheelSpinning || state.wheelOptions.length < 2) return;

  state.wheelSpinning = true;
  wheelSpinBtn.disabled = true;
  wheelResultCard.hidden = true;

  const startAngle = state.wheelAngle;
  const fullTurns = (6 + Math.floor(Math.random() * 3)) * Math.PI * 2;
  const randomOffset = Math.random() * Math.PI * 2;
  const deltaAngle = fullTurns + randomOffset;
  const duration = 4200;
  const startTime = performance.now();

  let lastSector = getCurrentSectorIndex(startAngle, state.wheelOptions.length);

  function frame(now) {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / duration);
    // 先快后慢真实物理阻尼曲线
    const eased = 1 - Math.pow(1 - t, 3.6);
    state.wheelAngle = startAngle + deltaAngle * eased;

    const currSector = getCurrentSectorIndex(state.wheelAngle, state.wheelOptions.length);
    if (currSector !== lastSector) {
      lastSector = currSector;
      AudioEngine.playWheelTick();
      pulseWheelPointer();
    }

    drawWheel();

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      state.wheelAngle = state.wheelAngle % (Math.PI * 2);
      const winnerIdx = getCurrentSectorIndex(state.wheelAngle, state.wheelOptions.length);
      const winnerLabel = state.wheelOptions[winnerIdx];
      drawWheel(winnerIdx);

      state.wheelSpinning = false;
      wheelSpinBtn.disabled = false;
      wheelResultText.textContent = winnerLabel;
      wheelResultCard.hidden = false;
      AudioEngine.playResultChime();
    }
  }

  requestAnimationFrame(frame);
}

function renderWheelOptionsEditor() {
  wheelOptionsList.innerHTML = '';
  wheelCountBadge.textContent = `${state.wheelOptions.length} 项指令`;

  state.wheelOptions.forEach((optText, idx) => {
    const row = document.createElement('div');
    row.className = 'wheel-option-item';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'wheel-option-input';
    input.value = optText;
    input.maxLength = 12;
    input.setAttribute('aria-label', `转盘选项 ${idx + 1}`);

    const commitEdit = () => {
      const next = input.value.trim();
      if (!next) {
        input.value = state.wheelOptions[idx];
        return;
      }
      if (next !== state.wheelOptions[idx]) {
        state.wheelOptions[idx] = next;
        writeJSON(STORAGE.WHEEL_OPTIONS, state.wheelOptions);
        drawWheel();
      }
    };

    input.addEventListener('change', commitEdit);
    input.addEventListener('blur', commitEdit);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'wheel-option-del';
    delBtn.setAttribute('aria-label', `删除选项 ${optText}`);
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      if (state.wheelSpinning) return;
      if (state.wheelOptions.length <= 2) {
        showToast('转盘至少保留 2 个酒桌指令');
        return;
      }
      state.wheelOptions.splice(idx, 1);
      writeJSON(STORAGE.WHEEL_OPTIONS, state.wheelOptions);
      renderWheelOptionsEditor();
      drawWheel();
    });

    row.appendChild(input);
    row.appendChild(delBtn);
    wheelOptionsList.appendChild(row);
  });
}

wheelSpinBtn.addEventListener('click', spinWheel);
wheelAgainBtn.addEventListener('click', spinWheel);

wheelAddForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.wheelSpinning) return;
  const text = wheelNewInput.value.trim();
  if (!text) return;
  if (state.wheelOptions.length >= 14) {
    showToast('转盘最多支持 14 项，精简几项更清晰');
    return;
  }
  state.wheelOptions.push(text);
  writeJSON(STORAGE.WHEEL_OPTIONS, state.wheelOptions);
  wheelNewInput.value = '';
  renderWheelOptionsEditor();
  drawWheel();
  showToast(`已添加酒桌指令「${text}」`);
});

wheelResetBtn.addEventListener('click', () => {
  if (state.wheelSpinning) return;
  state.wheelOptions = [...WHEEL_DEFAULT_OPTIONS];
  writeJSON(STORAGE.WHEEL_OPTIONS, state.wheelOptions);
  wheelResultCard.hidden = true;
  renderWheelOptionsEditor();
  drawWheel();
  showToast('已恢复默认 8 项酒桌指令');
});

// =============================================================================
// 7. 隐藏崇拜暗门（连点「庄」印章 3 次） & 深夜信号区彩蛋（01:30–05:30 + 72h 冷却）
// =============================================================================
const zhuangSealBtn = document.getElementById('zhuang-seal-btn');
const secretModal = document.getElementById('secret-modal');
const closeSecretBtn = document.getElementById('close-secret-btn');
const secretStardust = document.getElementById('secret-stardust');
const praiseCard = document.getElementById('praise-card');
const praiseTag = document.getElementById('praise-tag');
const praiseText = document.getElementById('praise-text');
const nextPraiseBtn = document.getElementById('next-praise-btn');

const signalBanner = document.getElementById('signal-zone-banner');
const signalDismissBtn = document.getElementById('signal-dismiss-btn');
const previewLateToggle = document.getElementById('preview-late-toggle');

function spawnStardust(count = 16) {
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'dust-particle';
    const size = 4 + Math.random() * 6;
    dot.style.width = `${size}px`;
    dot.style.height = `${size}px`;
    dot.style.left = `${10 + Math.random() * 80}%`;
    dot.style.top = `${22 + Math.random() * 56}%`;
    dot.style.setProperty('--dur', `${1.6 + Math.random() * 1.4}s`);
    secretStardust.appendChild(dot);
    setTimeout(() => dot.remove(), 3100);
  }
}

function renderPraiseCard() {
  const item = ADMIRATION_CARDS[state.praiseIndex % ADMIRATION_CARDS.length];
  praiseTag.textContent = item.tag;
  praiseText.textContent = item.text;
}

function openSecretSupplyStation() {
  state.praiseIndex = Math.floor(Math.random() * ADMIRATION_CARDS.length);
  renderPraiseCard();
  secretModal.hidden = false;
  spawnStardust(20);
}

zhuangSealBtn.addEventListener('click', () => {
  state.sealTapCount += 1;
  clearTimeout(state.sealTapTimer);

  if (state.sealTapCount >= 3) {
    state.sealTapCount = 0;
    openSecretSupplyStation();
    return;
  }

  state.sealTapTimer = setTimeout(() => {
    state.sealTapCount = 0;
  }, 1800);
});

closeSecretBtn.addEventListener('click', () => {
  secretModal.hidden = true;
});

nextPraiseBtn.addEventListener('click', () => {
  praiseCard.classList.add('is-switching');
  spawnStardust(12);
  setTimeout(() => {
    let nextIdx = Math.floor(Math.random() * ADMIRATION_CARDS.length);
    if (nextIdx === state.praiseIndex) {
      nextIdx = (nextIdx + 1) % ADMIRATION_CARDS.length;
    }
    state.praiseIndex = nextIdx;
    renderPraiseCard();
    praiseCard.classList.remove('is-switching');
  }, 160);
});

// 深夜信号区检测（01:30 - 05:30，且受 72 小时防打扰冷却控制；预览开关不受冷却限制）
function isLateNightWindow(date = new Date()) {
  const mins = date.getHours() * 60 + date.getMinutes();
  return mins >= LATE_WINDOW_START_MIN && mins <= LATE_WINDOW_END_MIN;
}

function isWithinLateCooldown(nowMs = Date.now()) {
  const dismissedAt = Number(readJSON(STORAGE.LATE_DISMISSED_AT, 0)) || 0;
  return dismissedAt > 0 && nowMs - dismissedAt < LATE_COOLDOWN_MS;
}

function syncSignalZoneBanner() {
  if (state.previewLateMode && !state.lateBannerDismissed) {
    signalBanner.hidden = false;
    return;
  }

  const realLateActive =
    isLateNightWindow() && !state.lateBannerDismissed && !isWithinLateCooldown();
  signalBanner.hidden = !realLateActive;
}

previewLateToggle.checked = state.previewLateMode;
previewLateToggle.addEventListener('change', () => {
  state.previewLateMode = previewLateToggle.checked;
  if (state.previewLateMode) {
    state.lateBannerDismissed = false;
  }
  writeJSON(STORAGE.PREVIEW_LATE, state.previewLateMode);
  syncSignalZoneBanner();
});

signalDismissBtn.addEventListener('click', () => {
  state.lateBannerDismissed = true;
  // 真实深夜提醒被主动关闭时，记录时间戳进入 3 天（72 小时）防打扰冷却
  if (!state.previewLateMode && isLateNightWindow()) {
    writeJSON(STORAGE.LATE_DISMISSED_AT, Date.now());
  }
  syncSignalZoneBanner();
});

// 模态框点击遮罩关闭
[reportModal, secretModal].forEach((modal) => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.hidden = true;
  });
});

// =============================================================================
// 7.5 差旅页：行程随手记（轻量本机临时便签）
// =============================================================================
const TRIP_NOTES_KEY = 'zhuang_atlas_trip_notes_v1';
const DEFAULT_TRIP_NOTES = [
  { id: 'n-default-1', text: '应酬结束记得发消息报个平安', done: false, time: '常驻提醒' },
  { id: 'n-default-2', text: '返程给最可爱的人带份当地小礼物', done: false, time: '贴心备忘' }
];

let tripNotes = [];

function loadTripNotes() {
  try {
    const raw = localStorage.getItem(TRIP_NOTES_KEY);
    if (!raw) return DEFAULT_TRIP_NOTES.map((item) => ({ ...item }));
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_TRIP_NOTES.map((item) => ({ ...item }));
  } catch {
    return DEFAULT_TRIP_NOTES.map((item) => ({ ...item }));
  }
}

function saveTripNotes() {
  try {
    localStorage.setItem(TRIP_NOTES_KEY, JSON.stringify(tripNotes));
  } catch {
    // 忽略存储配额异常
  }
}

function formatNoteTime() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

function renderTripNotes() {
  const listEl = document.getElementById('trip-notes-list');
  const countEl = document.getElementById('trip-notes-count');
  if (!listEl || !countEl) return;

  const activeCount = tripNotes.filter((n) => !n.done).length;
  countEl.textContent = activeCount > 0 ? `${activeCount} 条待办` : `${tripNotes.length} 条`;

  listEl.innerHTML = '';
  if (tripNotes.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'trip-notes-empty';
    empty.textContent = '暂无临时便签 · 酒店房号、约见时间可随时记一笔';
    listEl.appendChild(empty);
    return;
  }

  tripNotes.forEach((note) => {
    const li = document.createElement('li');
    li.className = `trip-note-item${note.done ? ' is-done' : ''}`;

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'trip-note-check';
    checkBtn.setAttribute('aria-label', note.done ? '取消完成' : '标记完成');
    checkBtn.textContent = note.done ? '✓' : '';

    const body = document.createElement('div');
    body.className = 'trip-note-body';

    const textEl = document.createElement('span');
    textEl.className = 'trip-note-text';
    textEl.textContent = note.text;

    const timeEl = document.createElement('span');
    timeEl.className = 'trip-note-time';
    timeEl.textContent = note.time || '';

    body.appendChild(textEl);
    body.appendChild(timeEl);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'trip-note-del';
    delBtn.setAttribute('aria-label', '删除便签');
    delBtn.textContent = '×';

    const toggleDone = () => {
      note.done = !note.done;
      saveTripNotes();
      renderTripNotes();
    };

    checkBtn.addEventListener('click', toggleDone);
    body.addEventListener('click', toggleDone);
    delBtn.addEventListener('click', () => {
      tripNotes = tripNotes.filter((item) => item.id !== note.id);
      saveTripNotes();
      renderTripNotes();
    });

    li.appendChild(checkBtn);
    li.appendChild(body);
    li.appendChild(delBtn);
    listEl.appendChild(li);
  });
}

function initTripNotes() {
  tripNotes = loadTripNotes();
  renderTripNotes();

  const form = document.getElementById('trip-note-form');
  const input = document.getElementById('trip-note-input');
  const clearDoneBtn = document.getElementById('trip-notes-clear-done');

  if (form && input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      tripNotes.unshift({
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: val,
        done: false,
        time: formatNoteTime()
      });
      input.value = '';
      saveTripNotes();
      renderTripNotes();
      if (typeof showToast === 'function') showToast('已记下一笔行程便签');
    });
  }

  if (clearDoneBtn) {
    clearDoneBtn.addEventListener('click', () => {
      const before = tripNotes.length;
      tripNotes = tripNotes.filter((n) => !n.done);
      if (tripNotes.length !== before) {
        saveTripNotes();
        renderTripNotes();
        if (typeof showToast === 'function') showToast('已清理完成的便签');
      } else if (typeof showToast === 'function') {
        showToast('当前没有已完成的便签');
      }
    });
  }
}

// =============================================================================
// 8. PWA Service Worker 注册 & 初始化启动
// =============================================================================
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // 忽略本地非安全上下文报错
      });
    });
  }
}

function initTopAvatarPill() {
  const pill = document.getElementById('top-avatar-pill');
  if (!pill) return;
  const greetings = [
    '小庄哥今日气场全开 ✦',
    '潮州制造 × 广州营销 · 一路长虹',
    '商途顺遂，大单必成 ✦',
    '山海无界，步履不停 ✦'
  ];
  let idx = 0;
  pill.addEventListener('click', () => {
    const msg = greetings[idx % greetings.length];
    idx += 1;
    if (typeof showToast === 'function') showToast(msg);
  });
}

function init() {
  initTopAvatarPill();
  renderBaseGeography();
  applyViewBox();
  renderAtlasUI();

  updateClocks();
  setInterval(updateClocks, 1000);

  buildFxRows();
  fetchLiveRates(false);
  renderPackingList();
  initTripNotes();
  restoreTodayFortune();

  // 酒局初始化
  syncSoundToggleUI();
  renderDiceTray();
  syncDiceUI();
  renderWheelOptionsEditor();
  drawWheel();

  syncSignalZoneBanner();
  setInterval(syncSignalZoneBanner, 30000);

  registerServiceWorker();
}

init();
