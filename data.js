// =============================================================================
// 庄 · 版图 —— 全球矢量地理数据、双核大本营航线、差旅配置、招财签库与酒局默认项
// =============================================================================

// 统一墨卡托世界坐标系：
// 保留原东亚/东南亚（lon 89..129, lat -8..42）10.5px/deg 高精度比例（420×571），
// 平滑向西、向东、向南北扩展至全地球（lon -170..182, lat -56..72）。
const WORLD_LON_MIN = -170.0;
const WORLD_LON_MAX = 182.0;
const WORLD_LAT_MAX = 72.0;
const WORLD_LAT_MIN = -56.0;
const LON_PX_PER_DEG = 10.5;

function mercatorY(lat) {
  const clamped = Math.max(-80, Math.min(82, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

const WORLD_MERC_Y_MAX = mercatorY(WORLD_LAT_MAX);
const WORLD_MERC_Y_MIN = mercatorY(WORLD_LAT_MIN);

// 保持原东亚 420×571 框的精确 Y 比例因子（~597.53px/rad）
const EAST_ASIA_MERC_SPAN = mercatorY(42.0) - mercatorY(-8.0);
const MERC_PX_PER_RAD = 571.0 / EAST_ASIA_MERC_SPAN;

const WORLD_WIDTH = Math.round((WORLD_LON_MAX - WORLD_LON_MIN) * LON_PX_PER_DEG * 10) / 10; // 3696
const WORLD_HEIGHT = Math.round((WORLD_MERC_Y_MAX - WORLD_MERC_Y_MIN) * MERC_PX_PER_RAD * 10) / 10; // ~1801.4

export function projectGeo(lat, lon) {
  const x = (lon - WORLD_LON_MIN) * LON_PX_PER_DEG;
  const y = (WORLD_MERC_Y_MAX - mercatorY(lat)) * MERC_PX_PER_RAD;
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10
  };
}

const EAST_ASIA_ORIGIN = projectGeo(42.0, 89.0);
const EAST_ASIA_BR = projectGeo(-8.0, 129.0);

export const MAP_CONFIG = {
  lonMin: WORLD_LON_MIN,
  lonMax: WORLD_LON_MAX,
  latMin: WORLD_LAT_MIN,
  latMax: WORLD_LAT_MAX,
  width: WORLD_WIDTH,
  height: WORLD_HEIGHT,
  eastAsiaOrigin: EAST_ASIA_ORIGIN,
  eastAsiaWidth: Math.round((EAST_ASIA_BR.x - EAST_ASIA_ORIGIN.x) * 10) / 10, // 420
  eastAsiaHeight: Math.round((EAST_ASIA_BR.y - EAST_ASIA_ORIGIN.y) * 10) / 10, // 571
  gridLats: [0, 10, 20, 30, 40],
  gridLons: [95, 105, 115, 125],
  globalGridLats: [-30, 0, 23.5, 45, 60],
  globalGridLons: [-120, -60, 0, 40, 80, 120, 160]
};

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// -----------------------------------------------------------------------------
// 矢量海陆轮廓（东亚/东南亚保持高精度，补全南亚、中东、非洲+马达加斯加、欧洲、大洋洲、北美、南美）
// -----------------------------------------------------------------------------
export const MAP_LANDMASSES = [
  {
    id: 'eurasia',
    points: [
      // —— 东亚与东南亚高精度海岸线（保留原有全部关键岸线点）——
      [40.1, 124.4], [39.5, 123.0], [38.8, 121.2], [39.6, 121.5], [40.7, 122.0],
      [40.9, 121.0], [40.0, 119.9], [39.1, 117.7], [38.1, 118.9], [37.6, 120.5],
      [37.4, 122.6], [36.8, 122.4], [36.0, 120.3], [34.6, 119.3], [33.3, 120.7],
      [31.8, 121.9], [31.2, 121.9], [30.7, 121.6], [30.3, 120.4], [30.0, 121.8],
      [28.7, 121.7], [27.8, 120.9], [26.6, 120.1], [25.5, 119.8], [24.5, 118.2],
      [23.6, 117.3], [23.3, 116.7], [22.7, 115.4], [22.5, 114.6], [22.2, 114.2],
      [22.6, 113.7], [22.8, 113.5], [22.1, 113.5], [21.6, 111.8], [21.1, 110.4],
      [20.2, 110.0], [21.4, 109.1], [21.5, 108.0], [20.9, 107.0], [20.4, 106.6],
      [18.7, 105.8], [16.6, 107.6], [15.9, 108.4], [13.8, 109.3], [12.2, 109.2],
      [10.4, 107.2], [9.6, 106.5], [8.6, 104.8], [10.3, 104.4], [11.4, 103.0],
      [12.6, 101.5], [13.4, 100.6], [12.5, 100.0], [10.5, 99.2], [9.1, 99.9],
      [7.2, 100.6], [6.2, 102.3], [5.3, 103.2], [3.8, 103.4], [2.4, 103.9],
      [1.35, 104.2], [1.25, 103.5], [2.15, 102.2], [3.0, 101.3], [4.2, 100.6],
      [5.4, 100.3], [6.4, 100.1], [7.9, 98.4], [9.9, 98.6], [12.4, 98.5],
      [16.4, 97.6], [16.0, 94.3], [19.0, 93.7], [21.5, 92.0], [22.3, 90.0],

      // —— 南亚（印度次大陆与巴基斯坦）——
      [21.6, 87.6], [19.8, 86.0], [16.6, 82.3], [13.1, 80.3], [9.3, 79.3],
      [8.1, 77.5], [9.9, 76.2], [15.4, 73.8], [19.1, 72.8], [21.6, 72.2],
      [20.9, 70.4], [22.8, 68.9], [24.8, 67.0], [25.1, 62.3],

      // —— 中东（波斯湾、阿拉伯半岛与红海东岸）——
      [25.5, 59.0], [27.1, 56.3], [29.9, 48.6], [29.3, 47.9], [26.2, 50.2],
      [25.3, 51.5], [24.4, 54.4], [25.4, 55.4], [26.2, 56.3], [23.6, 58.6],
      [22.5, 59.8], [20.2, 57.8], [17.0, 54.1], [12.8, 45.0], [12.6, 43.4],
      [16.9, 42.5], [21.5, 39.2], [28.0, 34.8], [29.5, 35.0], [27.9, 34.3],
      [30.0, 32.6],

      // —— 地中海东岸、安纳托利亚、黑海与南欧 ——
      [31.3, 32.4], [31.5, 34.4], [33.9, 35.5], [36.6, 36.1], [36.8, 30.7],
      [38.4, 27.1], [41.0, 29.8], [41.5, 36.0], [41.6, 41.6], [45.5, 38.5],
      [45.2, 34.0], [46.5, 30.7], [42.2, 27.8], [40.5, 26.2], [38.0, 23.7],
      [36.8, 22.5], [39.5, 20.1], [44.5, 14.5], [45.6, 13.8], [42.5, 14.2],
      [40.3, 18.4], [38.0, 15.7], [40.8, 14.2], [44.4, 8.9], [43.3, 5.4],
      [41.4, 2.2], [38.3, -0.5], [36.1, -5.4],

      // —— 西欧、北欧与斯堪的纳维亚 ——
      [37.0, -9.0], [38.7, -9.2], [43.5, -8.3], [43.5, -1.8], [48.4, -4.7],
      [49.7, -1.8], [51.0, 1.8], [52.5, 4.6], [53.9, 8.7], [57.1, 8.6],
      [54.6, 10.4], [54.4, 18.7], [57.0, 24.1], [59.4, 24.7], [60.2, 25.0],
      [65.8, 24.1], [59.3, 18.1], [56.0, 13.0], [59.9, 10.7], [58.1, 8.0],
      [60.4, 5.3], [63.4, 10.4], [68.0, 15.5], [69.6, 18.9], [71.0, 25.8],

      // —— 北亚、西伯利亚与远东闭合 ——
      [69.0, 33.1], [65.5, 38.0], [68.5, 44.0], [69.5, 60.0], [71.2, 68.0],
      [69.0, 74.0], [72.0, 104.0], [71.8, 127.0], [70.2, 155.0], [67.8, 177.0],
      [64.8, 175.0], [59.8, 164.5], [51.0, 156.7], [59.4, 146.0], [53.5, 141.0],
      [45.0, 136.5], [43.1, 131.9], [42.0, 129.6]
    ]
  },
  {
    id: 'africa',
    points: [
      [35.8, -5.8], [36.8, 3.0], [37.2, 10.2], [32.9, 13.2], [32.1, 20.1],
      [31.2, 29.9], [30.3, 32.3], [29.7, 32.5], [24.0, 35.5], [19.6, 37.2],
      [15.6, 39.5], [11.6, 43.1], [11.8, 51.3], [2.0, 45.3], [-4.0, 39.7],
      [-6.8, 39.3], [-15.0, 40.7], [-19.8, 34.9], [-25.9, 32.6], [-29.9, 31.0],
      [-34.0, 25.6], [-34.8, 20.0], [-33.9, 18.4], [-22.9, 14.5], [-8.8, 13.2],
      [0.4, 9.4], [4.0, 9.7], [6.4, 3.4], [5.5, -0.2], [5.3, -4.0],
      [6.3, -10.8], [9.5, -13.7], [14.7, -17.5], [18.1, -16.0], [23.7, -15.9],
      [33.6, -7.6]
    ]
  },
  {
    id: 'madagascar',
    points: [
      [-12.0, 49.3], [-15.5, 50.4], [-25.0, 47.0], [-25.2, 44.1], [-20.3, 44.3], [-15.7, 46.3]
    ]
  },
  {
    id: 'hainan',
    points: [
      [20.05, 110.3], [19.65, 111.0], [18.3, 109.55], [18.5, 108.68], [19.7, 109.15]
    ]
  },
  {
    id: 'taiwan',
    points: [
      [25.28, 121.55], [24.45, 121.85], [22.75, 121.18], [21.92, 120.8],
      [23.05, 120.08], [24.45, 120.62]
    ]
  },
  {
    id: 'singapore',
    points: [
      [1.46, 103.8], [1.37, 104.03], [1.24, 103.84], [1.31, 103.62]
    ]
  },
  {
    id: 'sumatra',
    points: [
      [5.55, 95.32], [3.6, 98.8], [1.5, 102.1], [-0.9, 104.5],
      [-5.85, 105.85], [-5.0, 103.7], [-0.2, 99.6], [3.9, 96.1]
    ]
  },
  {
    id: 'java',
    points: [
      [-6.05, 105.85], [-6.0, 107.05], [-6.8, 110.5], [-7.75, 114.4],
      [-8.55, 114.2], [-7.7, 108.0], [-6.9, 105.45]
    ]
  },
  {
    id: 'borneo',
    points: [
      [6.9, 116.8], [5.5, 118.8], [1.2, 118.5], [-2.8, 116.4],
      [-3.5, 114.4], [-2.6, 110.1], [1.6, 110.3], [3.2, 113.0]
    ]
  },
  {
    id: 'korea',
    points: [
      [40.1, 124.4], [42.0, 129.6], [35.1, 129.1], [34.6, 126.2],
      [37.4, 126.5], [39.5, 125.4]
    ]
  },
  {
    id: 'sri-lanka',
    points: [
      [9.7, 80.1], [7.8, 81.8], [6.0, 80.5], [7.4, 79.8]
    ]
  },
  {
    id: 'japan-honshu',
    points: [
      [41.4, 141.3], [38.3, 141.5], [35.6, 140.8], [34.2, 136.8],
      [33.5, 132.5], [31.3, 130.7], [33.6, 130.1], [35.5, 135.2],
      [37.9, 138.9], [40.8, 140.2]
    ]
  },
  {
    id: 'japan-hokkaido',
    points: [
      [45.4, 141.9], [43.4, 145.6], [42.0, 143.2], [41.5, 140.1], [43.3, 140.4]
    ]
  },
  {
    id: 'philippines-luzon',
    points: [
      [18.5, 122.1], [16.0, 122.2], [13.2, 124.1], [13.7, 120.7], [16.5, 120.3]
    ]
  },
  {
    id: 'philippines-mindanao',
    points: [
      [9.7, 125.6], [6.2, 126.2], [6.6, 122.0], [8.5, 123.3]
    ]
  },
  {
    id: 'sulawesi',
    points: [
      [1.6, 125.1], [0.5, 123.5], [-4.5, 122.8], [-5.5, 119.5], [-1.2, 119.3], [1.2, 121.0]
    ]
  },
  {
    id: 'new-guinea',
    points: [
      [-1.3, 131.0], [-2.5, 140.7], [-6.6, 147.8], [-10.5, 150.6],
      [-8.5, 143.2], [-4.5, 136.0], [-2.4, 132.5]
    ]
  },
  {
    id: 'australia',
    points: [
      [-10.8, 142.5], [-19.3, 146.8], [-27.5, 153.4], [-33.9, 151.3],
      [-38.4, 144.9], [-35.0, 138.5], [-33.9, 121.9], [-32.0, 115.7],
      [-21.9, 114.1], [-17.9, 122.2], [-12.4, 130.8], [-12.2, 136.8]
    ]
  },
  {
    id: 'nz-north',
    points: [
      [-34.5, 172.8], [-37.7, 178.5], [-41.4, 175.3], [-39.0, 173.8], [-36.8, 174.5]
    ]
  },
  {
    id: 'nz-south',
    points: [
      [-40.6, 172.7], [-43.6, 172.9], [-46.6, 168.4], [-45.5, 166.7], [-42.2, 171.2]
    ]
  },
  {
    id: 'great-britain',
    points: [
      [58.6, -3.1], [57.5, -1.8], [55.9, -2.1], [52.9, 1.3], [51.3, 1.4],
      [50.1, -5.7], [51.5, -3.5], [53.4, -3.1], [55.8, -5.0], [58.4, -5.2]
    ]
  },
  {
    id: 'ireland',
    points: [
      [55.3, -7.3], [53.3, -6.1], [51.5, -9.5], [53.3, -9.8]
    ]
  },
  {
    id: 'iceland',
    points: [
      [66.2, -15.5], [64.3, -14.0], [63.8, -22.7], [66.0, -23.5]
    ]
  },
  {
    id: 'north-america',
    points: [
      [71.1, -156.8], [69.5, -133.0], [65.0, -90.0], [52.0, -79.5], [58.0, -63.0],
      [46.0, -60.5], [44.6, -63.6], [42.3, -71.0], [40.7, -74.0], [35.2, -75.5],
      [25.2, -80.3], [29.8, -85.0], [29.2, -89.4], [19.2, -96.1], [21.5, -87.1],
      [15.8, -84.0], [9.0, -79.5], [8.5, -83.0], [16.8, -99.9], [23.0, -110.0],
      [32.6, -117.1], [34.0, -118.5], [37.8, -122.5], [48.4, -124.7], [59.5, -140.0],
      [60.5, -149.5], [55.2, -162.8], [64.5, -165.4], [66.0, -167.8]
    ]
  },
  {
    id: 'greenland',
    points: [
      [71.8, -56.0], [71.8, -22.0], [65.5, -37.0], [60.0, -44.0], [64.2, -52.0]
    ]
  },
  {
    id: 'cuba',
    points: [
      [23.1, -82.4], [20.1, -74.2], [19.9, -77.5], [21.9, -84.9]
    ]
  },
  {
    id: 'south-america',
    points: [
      [8.9, -79.5], [10.8, -75.0], [10.6, -66.9], [6.8, -58.2], [-1.4, -48.5],
      [-5.8, -35.2], [-13.0, -38.5], [-22.9, -43.2], [-34.9, -56.2], [-38.8, -62.2],
      [-54.8, -67.3], [-47.0, -75.0], [-33.0, -71.6], [-18.5, -70.3], [-12.0, -77.1],
      [-2.2, -80.9], [3.9, -77.1]
    ]
  }
];

// 虚线国界与水系轮廓增强地图细节
export const MAP_BORDERS = [
  // 中越 / 中老 / 中缅边境示意线
  [
    [21.5, 108.0], [22.8, 106.7], [22.5, 103.9], [22.4, 101.8],
    [21.5, 100.0], [24.0, 97.6], [28.2, 97.4]
  ],
  // 泰马边境线
  [
    [6.45, 100.1], [5.8, 101.1], [6.2, 102.3]
  ],
  // 泰国与老挝/柬埔寨边界示意
  [
    [20.3, 100.1], [18.0, 101.8], [17.8, 104.2], [14.4, 105.2], [11.6, 102.9]
  ],
  // 长江水系示意（柔金微线）
  [
    [30.5, 104.0], [30.6, 114.3], [32.0, 118.8], [31.4, 121.8]
  ],
  // 尼罗河示意（非洲商路地理纹样）
  [
    [31.2, 31.2], [25.7, 32.6], [15.6, 32.5], [4.8, 31.6]
  ],
  // 撒哈拉商道与东非裂谷带示意线
  [
    [13.5, -12.0], [16.0, 4.0], [14.0, 22.0], [9.0, 38.7], [-1.3, 36.8], [-6.8, 39.2]
  ]
];

// -----------------------------------------------------------------------------
// 城市数据库：双核心大本营（潮州制造 + 广州营销）+ 核心保障版图 + 全球可扩展城市
// -----------------------------------------------------------------------------
export const CORE_CITIES = [
  {
    id: 'chaozhou',
    name: '潮州',
    en: 'Chaozhou',
    lat: 23.657,
    lon: 116.623,
    country: '中国',
    shortCountry: '中',
    isHQ: true,
    isPrimaryHQ: true,
    hqRole: '制造大本营',
    hqShort: '制造',
    mapLabel: '潮州·制造',
    region: '大本营 · 制造基地 / 工厂',
    note: '潮州制造大本营与核心工厂，全球商途由此起航',
    core: true,
    label: { dx: 11, dy: 4, anchor: 'start' }
  },
  {
    id: 'guangzhou',
    name: '广州',
    en: 'Guangzhou',
    lat: 23.129,
    lon: 113.264,
    country: '中国',
    shortCountry: '中',
    isHQ: true,
    isMarketingHQ: true,
    hqRole: '营销中心',
    hqShort: '营销',
    mapLabel: '广州·营销',
    region: '大本营 · 广州营销中心',
    note: '营销大本营与国际商贸前哨，链接国内与全球客商',
    core: true,
    label: { dx: -9, dy: -5, anchor: 'end' }
  },
  {
    id: 'shenzhen',
    name: '深圳',
    en: 'Shenzhen',
    lat: 22.543,
    lon: 114.058,
    country: '中国',
    shortCountry: '中',
    region: '华南 · 科创都会',
    note: '效率与机遇并存的跨境前哨',
    core: true,
    label: { dx: -6, dy: 12, anchor: 'end' }
  },
  {
    id: 'dongguan',
    name: '东莞',
    en: 'Dongguan',
    lat: 23.021,
    lon: 113.752,
    country: '中国',
    shortCountry: '中',
    region: '华南 · 制造名城',
    note: '供应链与产业带核心腹地',
    core: true,
    label: { dx: 1, dy: -11, anchor: 'middle' }
  },
  {
    id: 'hangzhou',
    name: '杭州',
    en: 'Hangzhou',
    lat: 30.274,
    lon: 120.155,
    country: '中国',
    shortCountry: '中',
    region: '长三角 · 数字商埠',
    note: '新商业与品牌势能高地',
    core: true,
    label: { dx: 9, dy: 8, anchor: 'start' }
  },
  {
    id: 'shanghai',
    name: '上海',
    en: 'Shanghai',
    lat: 31.230,
    lon: 121.474,
    country: '中国',
    shortCountry: '中',
    region: '长三角 · 国际金融港',
    note: '十里洋场与全球商务枢纽',
    core: true,
    label: { dx: 9, dy: -2, anchor: 'start' }
  },
  {
    id: 'nanjing',
    name: '南京',
    en: 'Nanjing',
    lat: 32.060,
    lon: 118.797,
    country: '中国',
    shortCountry: '中',
    region: '长三角 · 江南重镇',
    note: '虎踞龙盘，苏皖商贸要冲',
    core: true,
    label: { dx: -9, dy: -2, anchor: 'end' }
  },
  {
    id: 'kuala-lumpur',
    name: '吉隆坡',
    en: 'Kuala Lumpur',
    lat: 3.139,
    lon: 101.687,
    country: '马来西亚',
    shortCountry: '马',
    region: '东南亚 · 马来枢纽',
    note: '南洋核心金融与商业桥头堡',
    core: true,
    label: { dx: -9, dy: 4, anchor: 'end' }
  },
  {
    id: 'penang',
    name: '槟城',
    en: 'Penang',
    lat: 5.416,
    lon: 100.333,
    country: '马来西亚',
    shortCountry: '马',
    region: '东南亚 · 海峡明珠',
    note: '潮商渊源深厚的南洋重埠',
    core: true,
    label: { dx: -9, dy: 2, anchor: 'end' }
  },
  {
    id: 'bangkok',
    name: '曼谷',
    en: 'Bangkok',
    lat: 13.756,
    lon: 100.502,
    country: '泰国',
    shortCountry: '泰',
    region: '东南亚 · 泰南核心',
    note: '湄南河畔的旺气与商机',
    core: true,
    label: { dx: 9, dy: 3, anchor: 'start' }
  }
];

export const EXPANDABLE_CITIES = [
  // —— 亚太商旅枢纽 ——
  {
    id: 'singapore',
    name: '新加坡',
    en: 'Singapore',
    lat: 1.352,
    lon: 103.820,
    country: '新加坡',
    shortCountry: '新',
    group: 'asia',
    region: '东南亚 · 狮城金融中心',
    note: '马六甲咽喉，全球资产与贸易支点',
    label: { dx: 9, dy: 10, anchor: 'start' }
  },
  {
    id: 'ho-chi-minh',
    name: '胡志明市',
    en: 'Ho Chi Minh',
    lat: 10.823,
    lon: 106.630,
    country: '越南',
    shortCountry: '越',
    group: 'asia',
    region: '东南亚 · 越南部落核心',
    note: '中南半岛最具活力的经济引擎',
    label: { dx: 9, dy: 3, anchor: 'start' }
  },
  {
    id: 'jakarta',
    name: '雅加达',
    en: 'Jakarta',
    lat: -6.209,
    lon: 106.846,
    country: '印度尼西亚',
    shortCountry: '印',
    group: 'asia',
    region: '东南亚 · 千岛之国',
    note: '东盟最大消费与基建市场前沿',
    label: { dx: 9, dy: 2, anchor: 'start' }
  },
  {
    id: 'beijing',
    name: '北京',
    en: 'Beijing',
    lat: 39.904,
    lon: 116.407,
    country: '中国',
    shortCountry: '中',
    group: 'asia',
    region: '华北 · 帝都枢要',
    note: '定鼎大局，政商资源核心站',
    label: { dx: 9, dy: 4, anchor: 'start' }
  },
  {
    id: 'chengdu',
    name: '成都',
    en: 'Chengdu',
    lat: 30.573,
    lon: 104.067,
    country: '中国',
    shortCountry: '中',
    group: 'asia',
    region: '西南 · 天府枢纽',
    note: '西南消费腹地与慢调实力派',
    label: { dx: -9, dy: 3, anchor: 'end' }
  },
  {
    id: 'xiamen',
    name: '厦门',
    en: 'Xiamen',
    lat: 24.480,
    lon: 118.089,
    country: '中国',
    shortCountry: '中',
    group: 'asia',
    region: '东南 · 鹭岛海港',
    note: '闽南金三角与海洋贸易门户',
    label: { dx: 9, dy: 1, anchor: 'start' }
  },
  {
    id: 'hong-kong',
    name: '香港',
    en: 'Hong Kong',
    lat: 22.319,
    lon: 114.169,
    country: '中国香港',
    shortCountry: '港',
    group: 'asia',
    region: '粤港澳 · 国际自由港',
    note: '跨境资金与全球化品牌窗口',
    label: { dx: 8, dy: 12, anchor: 'start' }
  },
  {
    id: 'chiang-mai',
    name: '清迈',
    en: 'Chiang Mai',
    lat: 18.788,
    lon: 98.985,
    country: '泰国',
    shortCountry: '泰',
    group: 'asia',
    region: '东南亚 · 泰北玫瑰',
    note: '商旅途中的松弛感与兰纳风情',
    label: { dx: -9, dy: 3, anchor: 'end' }
  },
  {
    id: 'johor-bahru',
    name: '新山',
    en: 'Johor Bahru',
    lat: 1.493,
    lon: 103.741,
    country: '马来西亚',
    shortCountry: '马',
    group: 'asia',
    region: '东南亚 · 柔佛南门',
    note: '紧邻狮城的柔新经济特区走廊',
    label: { dx: 8, dy: -8, anchor: 'start' }
  },
  {
    id: 'suzhou',
    name: '苏州',
    en: 'Suzhou',
    lat: 31.299,
    lon: 120.585,
    country: '中国',
    shortCountry: '中',
    group: 'asia',
    region: '长三角 · 工业重镇',
    note: '高端制造与江南雅韵交汇点',
    label: { dx: -8, dy: 10, anchor: 'end' }
  },
  {
    id: 'wuhan',
    name: '武汉',
    en: 'Wuhan',
    lat: 30.593,
    lon: 114.305,
    country: '中国',
    shortCountry: '中',
    group: 'asia',
    region: '华中 · 九省通衢',
    note: '贯通南北中部的内陆商贸枢纽',
    label: { dx: -9, dy: 3, anchor: 'end' }
  },
  {
    id: 'phuket',
    name: '普吉岛',
    en: 'Phuket',
    lat: 7.880,
    lon: 98.392,
    country: '泰国',
    shortCountry: '泰',
    group: 'asia',
    region: '东南亚 · 安达曼明珠',
    note: '忙碌谈判后的海风奖赏',
    label: { dx: -9, dy: 3, anchor: 'end' }
  },
  {
    id: 'malacca',
    name: '马六甲',
    en: 'Malacca',
    lat: 2.189,
    lon: 102.250,
    country: '马来西亚',
    shortCountry: '马',
    group: 'asia',
    region: '东南亚 · 海峡古埠',
    note: '海上丝绸之路历史名城',
    label: { dx: -9, dy: 3, anchor: 'end' }
  },

  // —— 非洲热门商贸枢纽 ——
  {
    id: 'nairobi',
    name: '内罗毕',
    en: 'Nairobi',
    lat: -1.292,
    lon: 36.822,
    country: '肯尼亚',
    shortCountry: '肯',
    group: 'africa',
    region: '东非 · 肯尼亚商贸首都',
    note: '东非制造分销与跨境门户重镇',
    label: { dx: 8, dy: -3, anchor: 'start' }
  },
  {
    id: 'cairo',
    name: '开罗',
    en: 'Cairo',
    lat: 30.044,
    lon: 31.236,
    country: '埃及',
    shortCountry: '埃',
    group: 'africa',
    region: '北非 · 尼罗河都会',
    note: '横跨亚非欧的苏伊士商贸桥头堡',
    label: { dx: 0, dy: -9, anchor: 'middle' }
  },
  {
    id: 'lagos',
    name: '拉各斯',
    en: 'Lagos',
    lat: 6.524,
    lon: 3.379,
    country: '尼日利亚',
    shortCountry: '尼',
    group: 'africa',
    region: '西非 · 大西洋海港',
    note: '西非人口与消费贸易第一引擎',
    label: { dx: -8, dy: 4, anchor: 'end' }
  },
  {
    id: 'johannesburg',
    name: '约翰内斯堡',
    en: 'Johannesburg',
    lat: -26.204,
    lon: 28.047,
    country: '南非',
    shortCountry: '南非',
    group: 'africa',
    region: '南部非洲 · 金城金融中心',
    note: '南部非洲供应链与大宗商贸枢纽',
    label: { dx: 9, dy: 4, anchor: 'start' }
  },
  {
    id: 'accra',
    name: '阿克拉',
    en: 'Accra',
    lat: 5.604,
    lon: -0.187,
    country: '加纳',
    shortCountry: '加',
    group: 'africa',
    region: '西非 · 黄金海岸商埠',
    note: '西非稳定开放的贸易自由港',
    label: { dx: -8, dy: -6, anchor: 'end' }
  },
  {
    id: 'casablanca',
    name: '卡萨布兰卡',
    en: 'Casablanca',
    lat: 33.573,
    lon: -7.590,
    country: '摩洛哥',
    shortCountry: '摩',
    group: 'africa',
    region: '北非 · 大西洋门户',
    note: '连接地中海与西非的高端商港',
    label: { dx: -9, dy: -4, anchor: 'end' }
  },
  {
    id: 'dar-es-salaam',
    name: '达累斯萨拉姆',
    en: 'Dar es Salaam',
    lat: -6.792,
    lon: 39.208,
    country: '坦桑尼亚',
    shortCountry: '坦',
    group: 'africa',
    region: '东非 · 印度洋深水港',
    note: '中非海运直达东非内陆的黄金口岸',
    label: { dx: 9, dy: 7, anchor: 'start' }
  },
  {
    id: 'addis-ababa',
    name: '亚的斯亚贝巴',
    en: 'Addis Ababa',
    lat: 9.032,
    lon: 38.747,
    country: '埃塞俄比亚',
    shortCountry: '埃塞',
    group: 'africa',
    region: '非洲之角 · 航空枢纽',
    note: '非盟总部所在地与非洲航线心脏',
    label: { dx: 9, dy: -5, anchor: 'start' }
  },

  // —— 中东 · 欧美 · 日韩澳全球商埠 ——
  {
    id: 'dubai',
    name: '迪拜',
    en: 'Dubai',
    lat: 25.205,
    lon: 55.271,
    country: '阿联酋',
    shortCountry: '阿',
    group: 'global',
    region: '中东 · 全球转口中心',
    note: '中东非货物集散与奢华商贸港',
    label: { dx: 9, dy: 4, anchor: 'start' }
  },
  {
    id: 'riyadh',
    name: '利雅得',
    en: 'Riyadh',
    lat: 24.714,
    lon: 46.675,
    country: '沙特阿拉伯',
    shortCountry: '沙',
    group: 'global',
    region: '中东 · 沙特首都',
    note: '海湾基建与高增消费核心战场',
    label: { dx: -9, dy: 6, anchor: 'end' }
  },
  {
    id: 'istanbul',
    name: '伊斯坦布尔',
    en: 'Istanbul',
    lat: 41.008,
    lon: 28.978,
    country: '土耳其',
    shortCountry: '土',
    group: 'global',
    region: '欧亚 · 博斯普鲁斯枢纽',
    note: '横跨欧亚大陆的千年贸易走廊',
    label: { dx: 9, dy: -4, anchor: 'start' }
  },
  {
    id: 'london',
    name: '伦敦',
    en: 'London',
    lat: 51.507,
    lon: -0.128,
    country: '英国',
    shortCountry: '英',
    group: 'global',
    region: '西欧 · 国际金融城',
    note: '欧洲与英联邦商业定价中心',
    label: { dx: -9, dy: -5, anchor: 'end' }
  },
  {
    id: 'paris',
    name: '巴黎',
    en: 'Paris',
    lat: 48.857,
    lon: 2.352,
    country: '法国',
    shortCountry: '法',
    group: 'global',
    region: '西欧 · 时尚与品牌之都',
    note: '欧洲高端消费品与设计风向标',
    label: { dx: -9, dy: 7, anchor: 'end' }
  },
  {
    id: 'frankfurt',
    name: '法兰克福',
    en: 'Frankfurt',
    lat: 50.111,
    lon: 8.682,
    country: '德国',
    shortCountry: '德',
    group: 'global',
    region: '中欧 · 德国工业展馆',
    note: '欧洲制造业采购与展会大本营',
    label: { dx: 9, dy: -4, anchor: 'start' }
  },
  {
    id: 'new-york',
    name: '纽约',
    en: 'New York',
    lat: 40.713,
    lon: -74.006,
    country: '美国',
    shortCountry: '美',
    group: 'global',
    region: '北美 · 东岸金融港',
    note: '跨大西洋商贸与资本高地',
    label: { dx: 9, dy: 2, anchor: 'start' }
  },
  {
    id: 'los-angeles',
    name: '洛杉矶',
    en: 'Los Angeles',
    lat: 34.052,
    lon: -118.244,
    country: '美国',
    shortCountry: '美',
    group: 'global',
    region: '北美 · 太平洋西岸港',
    note: '中美跨境海运与品牌出海主门户',
    label: { dx: -9, dy: 4, anchor: 'end' }
  },
  {
    id: 'sydney',
    name: '悉尼',
    en: 'Sydney',
    lat: -33.869,
    lon: 151.209,
    country: '澳大利亚',
    shortCountry: '澳',
    group: 'global',
    region: '大洋洲 · 南半球枢纽',
    note: '澳新区域商业与品质生活港湾',
    label: { dx: 9, dy: 4, anchor: 'start' }
  },
  {
    id: 'tokyo',
    name: '东京',
    en: 'Tokyo',
    lat: 35.676,
    lon: 139.650,
    country: '日本',
    shortCountry: '日',
    group: 'global',
    region: '东亚 · 东京湾都会',
    note: '亚太精密供应链与品牌标杆市场',
    label: { dx: 9, dy: 3, anchor: 'start' }
  },
  {
    id: 'seoul',
    name: '首尔',
    en: 'Seoul',
    lat: 37.566,
    lon: 126.978,
    country: '韩国',
    shortCountry: '韩',
    group: 'global',
    region: '东亚 · 汉江经济圈',
    note: '潮流制造与东亚快运重要支点',
    label: { dx: 8, dy: -5, anchor: 'start' }
  }
];

// 手动输入城市/国家名时的全球内置经纬词典
export const CITY_GAZETTEER = {
  // —— 中国主要城市 ——
  '汕头': { lat: 23.354, lon: 116.682, country: '中国', shortCountry: '中' },
  '揭阳': { lat: 23.549, lon: 116.373, country: '中国', shortCountry: '中' },
  '佛山': { lat: 23.021, lon: 113.121, country: '中国', shortCountry: '中' },
  '珠海': { lat: 22.271, lon: 113.577, country: '中国', shortCountry: '中' },
  '中山': { lat: 22.517, lon: 113.392, country: '中国', shortCountry: '中' },
  '惠州': { lat: 23.112, lon: 114.416, country: '中国', shortCountry: '中' },
  '澳门': { lat: 22.199, lon: 113.544, country: '中国澳门', shortCountry: '澳' },
  '福州': { lat: 26.074, lon: 119.296, country: '中国', shortCountry: '中' },
  '泉州': { lat: 24.874, lon: 118.675, country: '中国', shortCountry: '中' },
  '温州': { lat: 27.994, lon: 120.699, country: '中国', shortCountry: '中' },
  '宁波': { lat: 29.868, lon: 121.544, country: '中国', shortCountry: '中' },
  '义乌': { lat: 29.307, lon: 120.075, country: '中国', shortCountry: '中' },
  '无锡': { lat: 31.491, lon: 120.312, country: '中国', shortCountry: '中' },
  '合肥': { lat: 31.821, lon: 117.227, country: '中国', shortCountry: '中' },
  '长沙': { lat: 28.228, lon: 112.939, country: '中国', shortCountry: '中' },
  '重庆': { lat: 29.563, lon: 106.552, country: '中国', shortCountry: '中' },
  '西安': { lat: 34.341, lon: 108.940, country: '中国', shortCountry: '中' },
  '郑州': { lat: 34.747, lon: 113.625, country: '中国', shortCountry: '中' },
  '青岛': { lat: 36.067, lon: 120.383, country: '中国', shortCountry: '中' },
  '天津': { lat: 39.084, lon: 117.201, country: '中国', shortCountry: '中' },
  '南宁': { lat: 22.817, lon: 108.367, country: '中国', shortCountry: '中' },
  '昆明': { lat: 24.880, lon: 102.833, country: '中国', shortCountry: '中' },
  '海口': { lat: 20.044, lon: 110.199, country: '中国', shortCountry: '中' },
  '三亚': { lat: 18.253, lon: 109.512, country: '中国', shortCountry: '中' },
  '台北': { lat: 25.033, lon: 121.565, country: '中国台湾', shortCountry: '台' },

  // —— 东南亚 & 日韩印 ——
  '河内': { lat: 21.028, lon: 105.834, country: '越南', shortCountry: '越' },
  '岘港': { lat: 16.054, lon: 108.202, country: '越南', shortCountry: '越' },
  '金边': { lat: 11.556, lon: 104.928, country: '柬埔寨', shortCountry: '柬' },
  '万象': { lat: 17.976, lon: 102.633, country: '老挝', shortCountry: '老' },
  '仰光': { lat: 16.841, lon: 96.173, country: '缅甸', shortCountry: '缅' },
  '芭提雅': { lat: 12.924, lon: 100.882, country: '泰国', shortCountry: '泰' },
  '怡保': { lat: 4.598, lon: 101.090, country: '马来西亚', shortCountry: '马' },
  '亚庇': { lat: 5.980, lon: 116.073, country: '马来西亚', shortCountry: '马' },
  '古晋': { lat: 1.553, lon: 110.359, country: '马来西亚', shortCountry: '马' },
  '巴厘岛': { lat: -8.340, lon: 115.092, country: '印度尼西亚', shortCountry: '印' },
  '泗水': { lat: -7.257, lon: 112.752, country: '印度尼西亚', shortCountry: '印' },
  '马尼拉': { lat: 14.599, lon: 120.984, country: '菲律宾', shortCountry: '菲' },
  '大阪': { lat: 34.694, lon: 135.502, country: '日本', shortCountry: '日' },
  '名古屋': { lat: 35.181, lon: 136.906, country: '日本', shortCountry: '日' },
  '釜山': { lat: 35.180, lon: 129.076, country: '韩国', shortCountry: '韩' },
  '孟买': { lat: 19.076, lon: 72.878, country: '印度', shortCountry: '印' },
  '新德里': { lat: 28.614, lon: 77.209, country: '印度', shortCountry: '印' },
  '科伦坡': { lat: 6.927, lon: 79.861, country: '斯里兰卡', shortCountry: '斯' },
  '达卡': { lat: 23.810, lon: 90.413, country: '孟加拉国', shortCountry: '孟' },

  // —— 非洲城市 & 国家别名 ——
  '非洲': { lat: 1.500, lon: 21.000, country: '非洲大陆', shortCountry: '非' },
  '肯尼亚': { lat: -1.292, lon: 36.822, country: '肯尼亚', shortCountry: '肯' },
  '蒙巴萨': { lat: -4.043, lon: 39.668, country: '肯尼亚', shortCountry: '肯' },
  '埃及': { lat: 30.044, lon: 31.236, country: '埃及', shortCountry: '埃' },
  '亚历山大': { lat: 31.200, lon: 29.919, country: '埃及', shortCountry: '埃' },
  '尼日利亚': { lat: 6.524, lon: 3.379, country: '尼日利亚', shortCountry: '尼' },
  '阿布贾': { lat: 9.076, lon: 7.399, country: '尼日利亚', shortCountry: '尼' },
  '南非': { lat: -26.204, lon: 28.047, country: '南非', shortCountry: '南非' },
  '开普敦': { lat: -33.925, lon: 18.424, country: '南非', shortCountry: '南非' },
  '德班': { lat: -29.859, lon: 31.022, country: '南非', shortCountry: '南非' },
  '加纳': { lat: 5.604, lon: -0.187, country: '加纳', shortCountry: '加' },
  '摩洛哥': { lat: 33.573, lon: -7.590, country: '摩洛哥', shortCountry: '摩' },
  '坦桑尼亚': { lat: -6.792, lon: 39.208, country: '坦桑尼亚', shortCountry: '坦' },
  '埃塞俄比亚': { lat: 9.032, lon: 38.747, country: '埃塞俄比亚', shortCountry: '埃塞' },
  '坎帕拉': { lat: 0.348, lon: 32.583, country: '乌干达', shortCountry: '乌' },
  '基加利': { lat: -1.944, lon: 30.062, country: '卢旺达', shortCountry: '卢' },
  '卢萨卡': { lat: -15.388, lon: 28.323, country: '赞比亚', shortCountry: '赞' },
  '罗安达': { lat: -8.839, lon: 13.289, country: '安哥拉', shortCountry: '安' },
  '安哥拉': { lat: -8.839, lon: 13.289, country: '安哥拉', shortCountry: '安' },
  '阿比让': { lat: 5.360, lon: -4.008, country: '科特迪瓦', shortCountry: '科' },
  '达喀尔': { lat: 14.717, lon: -17.468, country: '塞内加尔', shortCountry: '塞' },
  '阿尔及尔': { lat: 36.754, lon: 3.059, country: '阿尔及利亚', shortCountry: '阿及' },
  '突尼斯': { lat: 36.807, lon: 10.182, country: '突尼斯', shortCountry: '突' },
  '哈拉雷': { lat: -17.825, lon: 31.034, country: '津巴布韦', shortCountry: '津' },
  '马普托': { lat: -25.969, lon: 32.573, country: '莫桑比克', shortCountry: '莫' },
  '喀土穆': { lat: 15.501, lon: 32.560, country: '苏丹', shortCountry: '苏' },
  '吉布提': { lat: 11.572, lon: 43.146, country: '吉布提', shortCountry: '吉' },
  '金沙萨': { lat: -4.442, lon: 15.266, country: '刚果(金)', shortCountry: '刚' },
  '毛里求斯': { lat: -20.160, lon: 57.501, country: '毛里求斯', shortCountry: '毛' },

  // —— 中东 ——
  '阿布扎比': { lat: 24.454, lon: 54.377, country: '阿联酋', shortCountry: '阿' },
  '阿联酋': { lat: 25.205, lon: 55.271, country: '阿联酋', shortCountry: '阿' },
  '多哈': { lat: 25.285, lon: 51.531, country: '卡塔尔', shortCountry: '卡' },
  '卡塔尔': { lat: 25.285, lon: 51.531, country: '卡塔尔', shortCountry: '卡' },
  '沙特': { lat: 24.714, lon: 46.675, country: '沙特阿拉伯', shortCountry: '沙' },
  '吉达': { lat: 21.486, lon: 39.193, country: '沙特阿拉伯', shortCountry: '沙' },
  '马斯喀特': { lat: 23.588, lon: 58.383, country: '阿曼', shortCountry: '阿曼' },
  '科威特': { lat: 29.376, lon: 47.977, country: '科威特', shortCountry: '科' },
  '麦纳麦': { lat: 26.229, lon: 50.586, country: '巴林', shortCountry: '巴' },
  '德黑兰': { lat: 35.689, lon: 51.389, country: '伊朗', shortCountry: '伊' },
  '土耳其': { lat: 41.008, lon: 28.978, country: '土耳其', shortCountry: '土' },
  '安卡拉': { lat: 39.933, lon: 32.860, country: '土耳其', shortCountry: '土' },

  // —— 欧洲 / 美洲 / 大洋洲 ——
  '英国': { lat: 51.507, lon: -0.128, country: '英国', shortCountry: '英' },
  '曼彻斯特': { lat: 53.481, lon: -2.243, country: '英国', shortCountry: '英' },
  '法国': { lat: 48.857, lon: 2.352, country: '法国', shortCountry: '法' },
  '里昂': { lat: 45.764, lon: 4.836, country: '法国', shortCountry: '法' },
  '德国': { lat: 50.111, lon: 8.682, country: '德国', shortCountry: '德' },
  '柏林': { lat: 52.520, lon: 13.405, country: '德国', shortCountry: '德' },
  '慕尼黑': { lat: 48.135, lon: 11.582, country: '德国', shortCountry: '德' },
  '汉堡': { lat: 53.551, lon: 9.994, country: '德国', shortCountry: '德' },
  '米兰': { lat: 45.464, lon: 9.190, country: '意大利', shortCountry: '意' },
  '罗马': { lat: 41.903, lon: 12.496, country: '意大利', shortCountry: '意' },
  '马德里': { lat: 40.417, lon: -3.704, country: '西班牙', shortCountry: '西' },
  '巴塞罗那': { lat: 41.387, lon: 2.169, country: '西班牙', shortCountry: '西' },
  '阿姆斯特丹': { lat: 52.368, lon: 4.904, country: '荷兰', shortCountry: '荷' },
  '鹿特丹': { lat: 51.924, lon: 4.478, country: '荷兰', shortCountry: '荷' },
  '苏黎世': { lat: 47.377, lon: 8.542, country: '瑞士', shortCountry: '瑞' },
  '莫斯科': { lat: 55.756, lon: 37.617, country: '俄罗斯', shortCountry: '俄' },
  '美国': { lat: 40.713, lon: -74.006, country: '美国', shortCountry: '美' },
  '旧金山': { lat: 37.775, lon: -122.419, country: '美国', shortCountry: '美' },
  '芝加哥': { lat: 41.878, lon: -87.630, country: '美国', shortCountry: '美' },
  '迈阿密': { lat: 25.762, lon: -80.192, country: '美国', shortCountry: '美' },
  '休斯顿': { lat: 29.760, lon: -95.370, country: '美国', shortCountry: '美' },
  '多伦多': { lat: 43.653, lon: -79.383, country: '加拿大', shortCountry: '加' },
  '温哥华': { lat: 49.283, lon: -123.121, country: '加拿大', shortCountry: '加' },
  '墨西哥城': { lat: 19.433, lon: -99.133, country: '墨西哥', shortCountry: '墨' },
  '圣保罗': { lat: -23.551, lon: -46.633, country: '巴西', shortCountry: '巴' },
  '布宜诺斯艾利斯': { lat: -34.604, lon: -58.382, country: '阿根廷', shortCountry: '阿' },
  '澳大利亚': { lat: -33.869, lon: 151.209, country: '澳大利亚', shortCountry: '澳' },
  '墨尔本': { lat: -37.814, lon: 144.963, country: '澳大利亚', shortCountry: '澳' },
  '布里斯班': { lat: -27.470, lon: 153.025, country: '澳大利亚', shortCountry: '澳' },
  '奥克兰': { lat: -36.849, lon: 174.763, country: '新西兰', shortCountry: '新西' },

  // —— 常用英文名直查 ——
  nairobi: { lat: -1.292, lon: 36.822, country: '肯尼亚', shortCountry: '肯' },
  cairo: { lat: 30.044, lon: 31.236, country: '埃及', shortCountry: '埃' },
  lagos: { lat: 6.524, lon: 3.379, country: '尼日利亚', shortCountry: '尼' },
  johannesburg: { lat: -26.204, lon: 28.047, country: '南非', shortCountry: '南非' },
  accra: { lat: 5.604, lon: -0.187, country: '加纳', shortCountry: '加' },
  casablanca: { lat: 33.573, lon: -7.590, country: '摩洛哥', shortCountry: '摩' },
  'dar es salaam': { lat: -6.792, lon: 39.208, country: '坦桑尼亚', shortCountry: '坦' },
  'addis ababa': { lat: 9.032, lon: 38.747, country: '埃塞俄比亚', shortCountry: '埃塞' },
  dubai: { lat: 25.205, lon: 55.271, country: '阿联酋', shortCountry: '阿' },
  'abu dhabi': { lat: 24.454, lon: 54.377, country: '阿联酋', shortCountry: '阿' },
  riyadh: { lat: 24.714, lon: 46.675, country: '沙特阿拉伯', shortCountry: '沙' },
  istanbul: { lat: 41.008, lon: 28.978, country: '土耳其', shortCountry: '土' },
  london: { lat: 51.507, lon: -0.128, country: '英国', shortCountry: '英' },
  paris: { lat: 48.857, lon: 2.352, country: '法国', shortCountry: '法' },
  frankfurt: { lat: 50.111, lon: 8.682, country: '德国', shortCountry: '德' },
  'new york': { lat: 40.713, lon: -74.006, country: '美国', shortCountry: '美' },
  'los angeles': { lat: 34.052, lon: -118.244, country: '美国', shortCountry: '美' },
  sydney: { lat: -33.869, lon: 151.209, country: '澳大利亚', shortCountry: '澳' },
  tokyo: { lat: 35.676, lon: 139.650, country: '日本', shortCountry: '日' },
  seoul: { lat: 37.566, lon: 126.978, country: '韩国', shortCountry: '韩' },
  africa: { lat: 1.500, lon: 21.000, country: '非洲大陆', shortCountry: '非' },
  kenya: { lat: -1.292, lon: 36.822, country: '肯尼亚', shortCountry: '肯' }
};

// 离线或检索未命中时的所属区域精准落点配置
export const REGION_FALLBACKS = {
  africa: {
    key: 'africa',
    label: '非洲',
    country: '非洲版图',
    shortCountry: '非',
    anchors: [
      [-1.3, 36.8], [6.5, 3.4], [30.0, 31.2], [-26.2, 28.0],
      [9.0, 38.7], [33.5, -7.6], [-6.8, 39.2], [-15.4, 28.3]
    ]
  },
  middle_east: {
    key: 'middle_east',
    label: '中东',
    country: '中东版图',
    shortCountry: '中东',
    anchors: [
      [25.2, 55.3], [24.7, 46.7], [25.3, 51.5], [23.6, 58.4], [29.4, 48.0], [31.9, 35.9]
    ]
  },
  sea: {
    key: 'sea',
    label: '东南亚',
    country: '东南亚版图',
    shortCountry: '南洋',
    anchors: [
      [10.8, 106.6], [1.35, 103.8], [14.6, 121.0], [-6.2, 106.8], [11.6, 104.9], [16.8, 96.2]
    ]
  },
  china: {
    key: 'china',
    label: '中国',
    country: '中国',
    shortCountry: '中',
    anchors: [
      [29.6, 106.5], [34.3, 108.9], [28.2, 112.9], [36.1, 120.4], [24.9, 102.8], [31.8, 117.2]
    ]
  },
  europe: {
    key: 'europe',
    label: '欧洲',
    country: '欧洲版图',
    shortCountry: '欧',
    anchors: [
      [51.5, -0.1], [48.8, 2.3], [50.1, 8.7], [45.5, 9.2], [40.4, -3.7], [52.4, 4.9]
    ]
  },
  americas: {
    key: 'americas',
    label: '美洲',
    country: '美洲版图',
    shortCountry: '美',
    anchors: [
      [40.7, -74.0], [34.0, -118.2], [43.7, -79.4], [19.4, -99.1], [-23.5, -46.6], [29.8, -95.4]
    ]
  },
  oceania: {
    key: 'oceania',
    label: '大洋洲',
    country: '大洋洲版图',
    shortCountry: '澳',
    anchors: [
      [-33.9, 151.2], [-37.8, 145.0], [-27.5, 153.0], [-36.8, 174.8], [-31.9, 115.9]
    ]
  }
};

// -----------------------------------------------------------------------------
// 汇率默认值（相对 1 CNY 的离线参考汇率，联网后静默自动校准）
// -----------------------------------------------------------------------------
export const DEFAULT_FX_RATES = {
  CNY: 1,
  MYR: 0.615,
  THB: 4.78,
  USD: 0.138
};

export const CURRENCY_META = [
  { code: 'CNY', name: '人民币', symbol: '¥', flag: 'CN', decimals: 2 },
  { code: 'MYR', name: '马来西亚林吉特', symbol: 'RM', flag: 'MY', decimals: 2 },
  { code: 'THB', name: '泰铢', symbol: '฿', flag: 'TH', decimals: 2 },
  { code: 'USD', name: '美元', symbol: '$', flag: 'US', decimals: 2 }
];

// -----------------------------------------------------------------------------
// 起飞前物资检查清单默认分组
// -----------------------------------------------------------------------------
export const PACKING_DEFAULTS = [
  { id: 'passport', label: '护照与签证', group: 'business', checked: false },
  { id: 'id-bank', label: '身份证与银行卡', group: 'business', checked: false },
  { id: 'samples-cards', label: '业务样品 / 名片', group: 'business', checked: false },
  { id: 'power-adapter', label: '移动电源与转换插头', group: 'business', checked: false },
  { id: 'cooler', label: '散热背夹', group: 'tactical', checked: false },
  { id: 'finger-sleeves', label: '电竞指套', group: 'tactical', checked: false },
  { id: 'gaming-headset', label: '游戏耳机', group: 'tactical', checked: false },
  { id: 'fast-cable', label: '快充数据线', group: 'tactical', checked: false }
];

// -----------------------------------------------------------------------------
// 酒局 · 流沙金命运转盘默认 8 项高定酒桌指令
// -----------------------------------------------------------------------------
export const WHEEL_DEFAULT_OPTIONS = [
  '全场干一杯',
  '指定一位碰杯',
  '自罚半杯',
  '免喝金牌',
  '夸小庄哥一句',
  '左邻右舍齐饮',
  '大单祝福干杯',
  '再来一轮'
];

// -----------------------------------------------------------------------------
// 招财签库（14 支潮汕商战好意头吉签：全部为上上签 / 大吉 / 中上吉）
// -----------------------------------------------------------------------------
export const FORTUNE_LOTS = [
  {
    id: 1,
    numText: '第〇一签',
    level: '上上签',
    title: '紫气东来 · 大单必成',
    poem: [
      '晨钟初响出韩江，万里鹏程锦绣张。',
      '紫气迎风开盛局，一诺千金入库仓。'
    ],
    meaning: '今日气场极旺，洽谈关键客户如顺水行舟，越是沉着笃定，越容易一锤定音。',
    yi: '谈大单、签约落定、主动出击',
    ji: '犹豫内耗、晚间过度应酬'
  },
  {
    id: 2,
    numText: '第〇二签',
    level: '上上签',
    title: '顺风顺水 · 贵人相助',
    poem: [
      '潮声远送片帆轻，千里逢君意气平。',
      '自有高人扶玉步，前途无处不晴明。'
    ],
    meaning: '出差路上自带贵人缘，老友或合作方的一句牵线，就能替你省去半月奔波。',
    yi: '拜访老客户、资源对接、早点休息',
    ji: '凡事亲力硬扛、熬夜赶路'
  },
  {
    id: 3,
    numText: '第〇三签',
    level: '大吉',
    title: '马泰通途 · 财源广进',
    poem: [
      '南洋风暖荔枝香，跨越重洋拓四方。',
      '莫道山海千重远，归来衣袖满金光。'
    ],
    meaning: '海外拓线正值顺运期，跨国对接沟通顺畅，越跑越旺，稳稳把好生意装进口袋。',
    yi: '跨境报价、海外拓客、拓展新版图',
    ji: '酒桌硬扛、暴晒忘补水'
  },
  {
    id: 4,
    numText: '第〇四签',
    level: '上上签',
    title: '鸿运当头 · 满载而归',
    poem: [
      '金鳞岂是池中物，一遇风云化九霄。',
      '策马扬鞭新岁里，功成何惜路迢迢。'
    ],
    meaning: '先前用心铺垫的项目今日迎来看得见的回报，这一趟绝不虚行，稳稳满载而归。',
    yi: '复盘收官、敲定回款、犒赏自己',
    ji: '通宵吃鸡、错过正点晚餐'
  },
  {
    id: 5,
    numText: '第〇五签',
    level: '大吉',
    title: '潮商逐浪 · 步步高升',
    poem: [
      '敢向涛头立暮潮，潮平岸阔任逍遥。',
      '诚信由来千古重，声名早越万重桥。'
    ],
    meaning: '潮汕人骨子里的灵气与魄力今天格外加分，谈格局、论诚意，对方打心底服气。',
    yi: '展示核心实力、商务饭局稳场',
    ji: '替人挡酒、深夜看手机太久'
  },
  {
    id: 6,
    numText: '第〇六签',
    level: '上上签',
    title: '金石为开 · 旗开得胜',
    poem: [
      '精诚所至破坚冰，百炼真金自发光。',
      '今日门前多喜雀，开局便见彩云翔。'
    ],
    meaning: '此前卡壳的细节今日出现转机，你的专业与耐性会直接把难题谈成新契机。',
    yi: '重启搁置合作、细抠方案、准点起飞',
    ji: '心急上火、空腹喝浓茶咖啡'
  },
  {
    id: 7,
    numText: '第〇七签',
    level: '大吉',
    title: '南洋起风 · 声名远播',
    poem: [
      '椰风海韵入杯茶，一笑逢迎万里家。',
      '好誉随舟传四海，财星高照映朝霞。'
    ],
    meaning: '口碑正在悄悄为你开路，今天哪怕只是轻松一聊，也能种下长期大合作的种子。',
    yi: '品牌亮相、社交破冰、记录灵感',
    ji: '行程塞太满、忘记报平安'
  },
  {
    id: 8,
    numText: '第〇八签',
    level: '中上吉',
    title: '稳中求进 · 静待花开',
    poem: [
      '松风煮茗听蝉鸣，慢火工夫玉自成。',
      '莫问春花何日发，根深叶茂自然荣。'
    ],
    meaning: '急事不妨缓半拍，把条款与利润算清吃透，越稳健的节奏越能守住最大收益。',
    yi: '核算利润、合同审阅、养生早睡',
    ji: '冲动让步、凌晨还在开排位'
  },
  {
    id: 9,
    numText: '第〇九签',
    level: '上上签',
    title: '和气生财 · 客似云来',
    poem: [
      '春风拂面笑语温，四海宾朋聚一门。',
      '莫道商途多算计，以心换得万年春。'
    ],
    meaning: '今日你的亲和力与排面感刚刚好，既让对方觉得体面，又把主动权稳握在手里。',
    yi: '老友聚叙、团队鼓舞、发朋友圈战报',
    ji: '过度操劳、独自咽下疲惫'
  },
  {
    id: 10,
    numText: '第拾签',
    level: '大吉',
    title: '青云直上 · 格局全开',
    poem: [
      '登楼望尽九州烟，眼底山河入画屏。',
      '胸有雄风千万里，何愁明日不天晴。'
    ],
    meaning: '适合站在更高维度看这一季的布局，果断取舍小纠葛，大局自然豁然开朗。',
    yi: '长三角扩线、全球布局、升级装备',
    ji: '在小事上耗神、熬夜不睡'
  },
  {
    id: 11,
    numText: '第拾壹签',
    level: '上上签',
    title: '老爷保号 · 平安顺遂',
    poem: [
      '香烟袅袅护征途，水陆风平百事舒。',
      '但得身心常安泰，人间富贵任君图。'
    ],
    meaning: '潮汕老爷一路保号，航班准点、天气晴好、胃口安稳，平安顺利就是最大的发财。',
    yi: '平安出行、清淡饮食、随时想我',
    ji: '忘记添衣、喝酒超过三巡'
  },
  {
    id: 12,
    numText: '第拾贰签',
    level: '大吉',
    title: '八方来财 · 天道酬勤',
    poem: [
      '星辰不负赶路人，风雨兼程自有春。',
      '几度奔波终成锦，八方财帛入芳邻。'
    ],
    meaning: '每一公里飞行和每一场拜访都不会白费，天地自会记住最认真努力的小庄哥。',
    yi: '推进重点单、给家里报个喜',
    ji: '硬撑疲惫、通宵吃鸡不闭眼'
  },
  {
    id: 13,
    numText: '第拾叁签',
    level: '上上签',
    title: '长三角旺 · 一锤定音',
    poem: [
      '江南烟雨润千山，沪杭金陵尽欢颜。',
      '谈笑之间定乾坤，胜算早已入囊间。'
    ],
    meaning: '沪杭宁线运势极强，直切主题最有力量，对方痛快拍板的概率远超预期。',
    yi: '直奔重点、推进签约、咖啡提神不过晚',
    ji: '顾虑太多、错过好时机'
  },
  {
    id: 14,
    numText: '第拾肆签',
    level: '中上吉',
    title: '韬光养晦 · 蓄势登峰',
    poem: [
      '收翼潜飞待晓风，静中藏锋气如虹。',
      '今朝养足精神力，明日一鸣惊九重。'
    ],
    meaning: '今天最聪明的招数是先蓄满体力与状态，养足精神，明天一出场就是全场焦点。',
    yi: '早回酒店泡茶、睡个好觉、吃鸡一把即收',
    ji: '连轴熬夜、冷饮配烈酒'
  }
];

// -----------------------------------------------------------------------------
// 战报金句库
// -----------------------------------------------------------------------------
export const REPORT_QUOTES = [
  '山海无界，步履不停 · 2026',
  '潮州制造，广州营销，星驰万里',
  '征途所向，皆为版图',
  '心有丘壑，行稳致远',
  '从韩江到五大洲，每一步皆是排面'
];

// -----------------------------------------------------------------------------
// 隐藏崇拜暗门 · 「满眼崇拜夸夸卡」语录库（真诚不油腻）
// -----------------------------------------------------------------------------
export const ADMIRATION_CARDS = [
  {
    tag: '酒桌排面',
    text: '应酬的时候少喝点酒呀，你坐在那里就已经很有排面啦，注意休息！'
  },
  {
    tag: '初遇心动',
    text: '第一次遇到你的时候挺可爱的，我在骑马追空投，你在后面老远追着我。'
  },
  {
    tag: '朝夕都是你',
    text: '每天睡前脑子里面最后停留的是你，醒来第一个跑来的也是你。'
  },
  {
    tag: '懂你的野心',
    text: '知道你有野心，在追求目标的路上不要太累着自己，我会心疼。'
  },
  {
    tag: '直球告白',
    text: '我爱你，很爱！'
  },
  {
    tag: '互相惦记',
    text: '吵架归吵架，不影响我们互相惦记呀！'
  },
  {
    tag: '想抱抱你',
    text: '挺想你能好好抱抱我！'
  },
  {
    tag: '小声吐槽',
    text: '你老气人了，天天气我还说不得。'
  },
  {
    tag: '你已经很棒了',
    text: '你总是把压力自己吞下去，你已经做的很好了，不要对自己太苛刻了！'
  },
  {
    tag: '偏爱你的笑',
    text: '最喜欢看你笑了，我的心情都会跟着不自觉的好起来！'
  },
  {
    tag: '平安报备',
    text: '每次应酬完要给我发信息呀，让我知道你很安全，让我知道你有惦记着我！'
  },
  {
    tag: '想听你声音',
    text: '发信息的时候多发发语音嘛，我喜欢听你的声音！'
  }
];
