/* Pocket Turbo Racing — Game Data (Cars, Upgrades, Circuits, Cheats & Spline Builder) */
(function (root) {
  'use strict';

  const UPGRADE_COSTS = [120, 240, 400, 600]; // Lv 0->1, 1->2, 2->3, 3->4
  const MAX_UPGRADE_LEVEL = 4;

  const UPGRADE_META = [
    { key: 'engine',   label: 'Engine',          sub: 'Top Speed',          icon: '⚡', color: '#38bdf8' },
    { key: 'turbo',    label: 'Turbo (NOS)',     sub: 'Boost & Refill',     icon: '🔥', color: '#f97316' },
    { key: 'handling', label: 'Tires & Grip',    sub: 'Steering & Drift',   icon: '🛞', color: '#34d399' },
    { key: 'accel',    label: 'Gearbox',         sub: 'Launch & Recovery',  icon: '⚙️', color: '#a78bfa' }
  ];

  const PAINT_COLORS = [
    { id: 'red',    name: 'Turbo Red',      hex: '#ef4444', stripe: '#ffffff', glow: '#ff4d6d' },
    { id: 'blue',   name: 'Electric Blue',  hex: '#2563eb', stripe: '#38bdf8', glow: '#38bdf8' },
    { id: 'gold',   name: 'Sunset Gold',    hex: '#f59e0b', stripe: '#1e293b', glow: '#facc15' },
    { id: 'green',  name: 'Neon Lime',      hex: '#10b981', stripe: '#ecfeff', glow: '#34d399' },
    { id: 'purple', name: 'Royal Violet',   hex: '#8b5cf6', stripe: '#fde047', glow: '#c084fc' },
    { id: 'white',  name: 'Arctic White',   hex: '#f1f5f9', stripe: '#ef4444', glow: '#22d3ee' }
  ];

  const CARS = [
    {
      id: 'swift_gt',
      name: 'Swift GT',
      tag: 'Starter',
      cost: 0,
      body: 'hatch',
      defaultPaint: 'blue',
      desc: 'Balanced sporty hatchback. Easy to drive and great for learning drifts!',
      // Core physics stats (Lv 0 baseline)
      base: {
        maxSpeed: 490,
        accel: 430,
        handling: 3.15,
        grip: 7.4,
        nitroPower: 1.38,
        nitroCap: 100,
        nitroRegen: 9,
        offroadMult: 0.62,
        bumpRes: 0.85
      },
      // Friendly 0-100 display bars at Lv 0
      bars: { speed: 56, accel: 58, handling: 64, nitro: 54 }
    },
    {
      id: 'blaze_muscle',
      name: 'Blaze Muscle',
      tag: 'Power',
      cost: 500,
      body: 'muscle',
      defaultPaint: 'red',
      desc: 'Classic twin-stripe muscle car with booming launch speed and smoky drifts.',
      base: {
        maxSpeed: 535,
        accel: 490,
        handling: 2.95,
        grip: 6.5,
        nitroPower: 1.44,
        nitroCap: 112,
        nitroRegen: 10.5,
        offroadMult: 0.60,
        bumpRes: 0.96
      },
      bars: { speed: 68, accel: 74, handling: 56, nitro: 64 }
    },
    {
      id: 'viper_drift',
      name: 'Viper Drift',
      tag: 'Drift King',
      cost: 1000,
      body: 'coupe',
      defaultPaint: 'green',
      desc: 'Razor-sharp cornering grip that charges Nitro super fast around every turn!',
      base: {
        maxSpeed: 545,
        accel: 475,
        handling: 3.55,
        grip: 8.6,
        nitroPower: 1.46,
        nitroCap: 120,
        nitroRegen: 14.5,
        offroadMult: 0.65,
        bumpRes: 0.88
      },
      bars: { speed: 70, accel: 68, handling: 86, nitro: 78 }
    },
    {
      id: 'apex_hyper',
      name: 'Apex Hyper',
      tag: 'Speedster',
      cost: 1700,
      body: 'hyper',
      defaultPaint: 'gold',
      desc: 'Widebody supercar built for pure top speed on long highway straights.',
      base: {
        maxSpeed: 605,
        accel: 525,
        handling: 3.35,
        grip: 8.2,
        nitroPower: 1.52,
        nitroCap: 128,
        nitroRegen: 11.5,
        offroadMult: 0.58,
        bumpRes: 0.90
      },
      bars: { speed: 88, accel: 80, handling: 76, nitro: 76 }
    },
    {
      id: 'titan_rally',
      name: 'Titan Rally',
      tag: 'All-Terrain',
      cost: 2400,
      body: 'rally',
      defaultPaint: 'white',
      desc: 'Rugged rally SUV that barely slows on sand or grass and shrugs off bumps!',
      base: {
        maxSpeed: 565,
        accel: 530,
        handling: 3.45,
        grip: 8.9,
        nitroPower: 1.48,
        nitroCap: 130,
        nitroRegen: 13.0,
        offroadMult: 0.88,
        bumpRes: 1.08
      },
      bars: { speed: 76, accel: 82, handling: 84, nitro: 80 }
    }
  ];

  const DIFFICULTIES = {
    easy:   { label: 'Easy (Kid)',  aiSpeedMult: 0.78, aiAccelMult: 0.80, rubberBand: 0.06, coinMult: 1.0 },
    normal: { label: 'Normal',      aiSpeedMult: 0.92, aiAccelMult: 0.93, rubberBand: 0.09, coinMult: 1.15 },
    pro:    { label: 'Pro (Dad!)',  aiSpeedMult: 1.05, aiAccelMult: 1.04, rubberBand: 0.11, coinMult: 1.35 }
  };

  const AI_DRIVERS = [
    { name: 'Riya',  color: '#ec4899', stripe: '#fff',    carId: 'swift_gt' },
    { name: 'Aarav', color: '#06b6d4', stripe: '#0f172a', carId: 'blaze_muscle' },
    { name: 'Kabir', color: '#f97316', stripe: '#fff',    carId: 'viper_drift' }
  ];

  const REWARDS = {
    placeCoins: [350, 220, 140, 80], // 1st, 2nd, 3rd, 4th
    bestLapBonus: 50,
    coinValue: 10
  };

  const CHEAT_CODES = [
    { code: 'SUPERALL',    desc: 'Unlock all 5 cars + MAX all upgrades + 25,000 coins' },
    { code: 'RICHKID',     desc: '+10,000 coins instantly (repeatable!)' },
    { code: 'MONEY',       desc: '+10,000 coins instantly (alias)' },
    { code: 'UNLOCKALL',   desc: 'Unlock all 5 cars immediately' },
    { code: 'MAXOUT',      desc: 'Max all 4 upgrades (Lv 4) on current car' },
    { code: 'NITRO',       desc: 'Toggle Infinite Nitro flames ON/OFF' },
    { code: 'TURBO',       desc: 'Toggle Super Speed (1.35×) ON/OFF' },
    { code: 'GHOST',       desc: 'Toggle No-Bump Ghost Mode ON/OFF' },
    { code: 'RESETCHEATS', desc: 'Turn off fun toggles (keeps coins & cars)' }
  ];

  // Three distinct, guaranteed-non-self-intersecting closed circuits (clockwise)
  const CIRCUITS = [
    {
      id: 'sunny_coast',
      name: 'Sunny Coast Loop',
      difficulty: 'Easy',
      badgeColor: '#10b981',
      laps: 3,
      roadHalfWidth: 118,
      shoulderWidth: 32,
      desc: 'Wide sunny beach highway with palm trees, ocean waves & generous boost pads.',
      theme: {
        id: 'coast',
        bg: '#14b8a6',          // ocean turquoise edge
        ground: '#f3d9a4',      // golden beach sand
        groundAlt: '#ecd093',
        road: '#3b4252',
        roadEdge: '#e2e8f0',
        laneDash: '#fef08a',
        curbA: '#ef4444',
        curbB: '#ffffff',
        shoulder: '#d4b483',
        night: false,
        propType: 'palm',
        hasOcean: true,
        bridgeRange: null
      },
      // Clockwise loop — super wide, zero crossings
      points: [
        [520, 420],
        [1180, 320],
        [1920, 340],
        [2440, 560],
        [2580, 1020],
        [2320, 1460],
        [1820, 1580],
        [1420, 1340],
        [1020, 1520],
        [500, 1420],
        [320, 960]
      ],
      boostPads: [
        { t: 0.08, lane: 0 },
        { t: 0.25, lane: -0.25 },
        { t: 0.45, lane: 0.15 },
        { t: 0.68, lane: 0 },
        { t: 0.86, lane: 0.2 }
      ],
      coinLines: [
        { startT: 0.12, count: 4, step: 0.015, lane: 0.0 },
        { startT: 0.34, count: 4, step: 0.016, lane: -0.35 },
        { startT: 0.56, count: 4, step: 0.016, lane: 0.3 },
        { startT: 0.78, count: 4, step: 0.015, lane: -0.2 }
      ]
    },
    {
      id: 'city_neon',
      name: 'City Neon Circuit',
      difficulty: 'Medium',
      badgeColor: '#38bdf8',
      laps: 3,
      roadHalfWidth: 102,
      shoulderWidth: 26,
      desc: 'Nighttime street race with glowing streetlights, city rooftops & crisp hairpins.',
      theme: {
        id: 'city',
        bg: '#0b1021',
        ground: '#111827',
        groundAlt: '#1e293b',
        road: '#1f2937',
        roadEdge: '#38bdf8',
        laneDash: '#facc15',
        curbA: '#06b6d4',
        curbB: '#ec4899',
        shoulder: '#334155',
        night: true,
        propType: 'building',
        hasOcean: false,
        bridgeRange: null
      },
      points: [
        [540, 360],
        [1240, 330],
        [1960, 330],
        [2640, 420],
        [2820, 820],
        [2280, 940],
        [2280, 1300],
        [2780, 1460],
        [2520, 1840],
        [1700, 1820],
        [1140, 1540],
        [600, 1740],
        [320, 1340],
        [320, 760]
      ],
      boostPads: [
        { t: 0.06, lane: 0 },
        { t: 0.21, lane: 0.2 },
        { t: 0.56, lane: -0.15 },
        { t: 0.72, lane: 0.1 },
        { t: 0.90, lane: 0 }
      ],
      coinLines: [
        { startT: 0.11, count: 4, step: 0.013, lane: -0.25 },
        { startT: 0.31, count: 4, step: 0.013, lane: 0.25 },
        { startT: 0.60, count: 5, step: 0.013, lane: 0.0 },
        { startT: 0.82, count: 4, step: 0.013, lane: -0.3 }
      ]
    },
    {
      id: 'mountain_canyon',
      name: 'Mountain Canyon Run',
      difficulty: 'Hard',
      badgeColor: '#f97316',
      laps: 3,
      roadHalfWidth: 94,
      shoulderWidth: 26,
      desc: 'Twisting red-rock canyon S-bends, pine forests, a wooden bridge & turbo straight!',
      theme: {
        id: 'canyon',
        bg: '#7c2d12',
        ground: '#b45309',
        groundAlt: '#9a3412',
        road: '#374151',
        roadEdge: '#fde68a',
        laneDash: '#fb923c',
        curbA: '#f59e0b',
        curbB: '#1f2937',
        shoulder: '#78350f',
        night: false,
        propType: 'pine',
        hasOcean: false,
        bridgeRange: [0.46, 0.54]
      },
      points: [
        [520, 380],
        [1180, 280],
        [1840, 420],
        [2440, 300],
        [2820, 620],
        [2620, 1020],
        [2180, 940],
        [2040, 1280],
        [2560, 1520],
        [2360, 1860],
        [1680, 1880],
        [1240, 1620],
        [820, 1820],
        [400, 1560],
        [540, 1140],
        [300, 760]
      ],
      boostPads: [
        { t: 0.07, lane: 0 },
        { t: 0.19, lane: -0.2 },
        { t: 0.49, lane: 0 },     // Bridge boost!
        { t: 0.64, lane: 0.15 },
        { t: 0.69, lane: -0.15 }, // Chain boost on back straight!
        { t: 0.91, lane: 0 }
      ],
      coinLines: [
        { startT: 0.12, count: 4, step: 0.012, lane: 0.3 },
        { startT: 0.28, count: 4, step: 0.012, lane: -0.25 },
        { startT: 0.50, count: 4, step: 0.012, lane: 0.0 },
        { startT: 0.72, count: 5, step: 0.012, lane: 0.25 },
        { startT: 0.85, count: 4, step: 0.012, lane: -0.25 }
      ]
    }
  ];

  // Pure math helper: closed Catmull-Rom spline sampler + arc-length table
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  function buildTrackGeometry(circuit, samplesPerSeg = 26) {
    const pts = circuit.points;
    const n = pts.length;
    const raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < samplesPerSeg; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / samplesPerSeg));
      }
    }

    // Arc lengths & tangents/normals
    const count = raw.length;
    const cumLen = new Float64Array(count + 1);
    cumLen[0] = 0;
    for (let i = 0; i < count; i++) {
      const a = raw[i];
      const b = raw[(i + 1) % count];
      cumLen[i + 1] = cumLen[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const totalLength = cumLen[count];

    const samples = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const prev = raw[(i - 1 + count) % count];
      const cur = raw[i];
      const next = raw[(i + 1) % count];
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len;
      const ty = dy / len;
      const nx = -ty; // outward perpendicular
      const ny = tx;
      if (cur[0] < minX) minX = cur[0];
      if (cur[0] > maxX) maxX = cur[0];
      if (cur[1] < minY) minY = cur[1];
      if (cur[1] > maxY) maxY = cur[1];
      samples.push({
        x: cur[0],
        y: cur[1],
        tx,
        ty,
        nx,
        ny,
        angle: Math.atan2(ty, tx),
        s: cumLen[i],
        t: cumLen[i] / totalLength
      });
    }

    function sampleAtT(t) {
      const wt = ((t % 1) + 1) % 1;
      const targetS = wt * totalLength;
      // Binary search
      let lo = 0, hi = count - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (cumLen[mid] <= targetS) lo = mid;
        else hi = mid - 1;
      }
      const i = lo;
      const j = (i + 1) % count;
      const segLen = (cumLen[i + 1] - cumLen[i]) || 1;
      const f = (targetS - cumLen[i]) / segLen;
      const a = samples[i], b = samples[j];
      const tx = a.tx + (b.tx - a.tx) * f;
      const ty = a.ty + (b.ty - a.ty) * f;
      const tl = Math.hypot(tx, ty) || 1;
      const utx = tx / tl, uty = ty / tl;
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        tx: utx,
        ty: uty,
        nx: -uty,
        ny: utx,
        angle: Math.atan2(uty, utx),
        t: wt,
        s: targetS
      };
    }

    // Build deterministic decorative props outside the track road
    function distToRoad(px, py) {
      let best = Infinity;
      for (let i = 0; i < count; i += 2) {
        const d = Math.hypot(px - samples[i].x, py - samples[i].y);
        if (d < best) best = d;
      }
      return best;
    }

    const pad = 440;
    const bounds = { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };

    const props = [];
    let seed = circuit.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    const safeDist = circuit.roadHalfWidth + circuit.shoulderWidth + 58;
    const targetProps = circuit.theme.propType === 'building' ? 75 : 95;
    for (let attempt = 0; attempt < 900 && props.length < targetProps; attempt++) {
      const idx = Math.floor(rand() * count);
      const sp = samples[idx];
      const side = rand() < 0.5 ? -1 : 1;
      const offset = safeDist + 16 + rand() * 230;
      const px = sp.x + sp.nx * side * offset;
      const py = sp.y + sp.ny * side * offset;
      if (distToRoad(px, py) < safeDist) continue;
      if (props.some(pr => Math.hypot(pr.x - px, pr.y - py) < (circuit.theme.propType === 'building' ? 115 : 58))) continue;
      props.push({
        x: px,
        y: py,
        r: 22 + rand() * 18,
        w: 62 + rand() * 68,
        h: 62 + rand() * 68,
        rot: rand() * Math.PI * 2,
        tint: Math.floor(rand() * 4)
      });
    }

    // Streetlights lining the Night City circuit
    const lights = [];
    if (circuit.theme.night) {
      const lightStep = Math.floor(count / 26);
      for (let i = 0; i < count; i += lightStep) {
        const sp = samples[i];
        const side = (Math.floor(i / lightStep) % 2 === 0) ? 1 : -1;
        lights.push({
          x: sp.x + sp.nx * side * (circuit.roadHalfWidth + 18),
          y: sp.y + sp.ny * side * (circuit.roadHalfWidth + 18)
        });
      }
    }

    // Boost pads
    const boostPads = (circuit.boostPads || []).map(bp => {
      const sp = sampleAtT(bp.t);
      const off = bp.lane * (circuit.roadHalfWidth * 0.65);
      return {
        x: sp.x + sp.nx * off,
        y: sp.y + sp.ny * off,
        angle: sp.angle,
        radius: 38,
        t: bp.t
      };
    });

    // Coins
    const coins = [];
    (circuit.coinLines || []).forEach(line => {
      for (let k = 0; k < line.count; k++) {
        const t = (line.startT + k * line.step) % 1;
        const sp = sampleAtT(t);
        const off = line.lane * (circuit.roadHalfWidth * 0.62);
        coins.push({
          x: sp.x + sp.nx * off,
          y: sp.y + sp.ny * off,
          t
        });
      }
    });

    return {
      circuit,
      samples,
      cumLen,
      totalLength,
      sampleAtT,
      bounds,
      props,
      lights,
      boostPads,
      coins
    };
  }

  function computeCarStats(car, upgrades) {
    const u = upgrades || { engine: 0, turbo: 0, handling: 0, accel: 0 };
    const e = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, u.engine || 0));
    const tu = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, u.turbo || 0));
    const h = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, u.handling || 0));
    const a = Math.max(0, Math.min(MAX_UPGRADE_LEVEL, u.accel || 0));

    return {
      maxSpeed: car.base.maxSpeed + e * 32,
      accel: car.base.accel + a * 42,
      handling: car.base.handling + h * 0.24,
      grip: car.base.grip + h * 0.72,
      nitroPower: car.base.nitroPower + tu * 0.055,
      nitroCap: car.base.nitroCap + tu * 18,
      nitroRegen: car.base.nitroRegen + tu * 2.8,
      offroadMult: Math.min(0.95, car.base.offroadMult + h * 0.04),
      bumpRes: car.base.bumpRes,
      bars: {
        speed: Math.min(100, Math.round(car.bars.speed + e * 8)),
        accel: Math.min(100, Math.round(car.bars.accel + a * 8)),
        handling: Math.min(100, Math.round(car.bars.handling + h * 7)),
        nitro: Math.min(100, Math.round(car.bars.nitro + tu * 8))
      }
    };
  }

  function getPaint(paintId) {
    return PAINT_COLORS.find(p => p.id === paintId) || PAINT_COLORS[0];
  }

  const GAME_DATA = {
    UPGRADE_COSTS,
    MAX_UPGRADE_LEVEL,
    UPGRADE_META,
    PAINT_COLORS,
    CARS,
    DIFFICULTIES,
    AI_DRIVERS,
    REWARDS,
    CHEAT_CODES,
    CIRCUITS,
    buildTrackGeometry,
    computeCarStats,
    getPaint
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GAME_DATA;
  } else {
    root.GAME_DATA = GAME_DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);
