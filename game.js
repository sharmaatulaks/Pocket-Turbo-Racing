/* Pocket Turbo Racing — Core Engine, Renderer, AI, Garage, Cheats & 2P Split-Screen */
(function () {
  'use strict';

  const D = window.GAME_DATA;
  const sfx = new window.SoundEngine();
  const SAVE_KEY = 'pocket_turbo_racing_save_v1';

  // ─── DEFAULT SAVE & PERSISTENCE ───
  function makeDefaultSave() {
    const upgrades = {};
    const paints = {};
    D.CARS.forEach(c => {
      upgrades[c.id] = { engine: 0, turbo: 0, handling: 0, accel: 0 };
      paints[c.id] = c.defaultPaint;
    });
    return {
      coins: 250,
      unlockedCars: ['swift_gt'],
      selectedCars: ['swift_gt', 'blaze_muscle'],
      upgrades,
      paints,
      underglow: { swift_gt: true },
      selectedCircuit: 'sunny_coast',
      difficulty: 'easy',
      playerMode: '1p',
      cameraMode: 'chase', // 'chase' (Behind-the-Car 3D) | 'top' (Top-Down)
      bestTimes: {}, // circuitId -> { race: sec, lap: sec }
      cheats: { infNitro: false, superSpeed: false, ghost: false },
      muted: false
    };
  }

  function loadSave() {
    const def = makeDefaultSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return def;
      const merged = {
        ...def,
        ...p,
        upgrades: { ...def.upgrades, ...(p.upgrades || {}) },
        paints: { ...def.paints, ...(p.paints || {}) },
        underglow: { ...def.underglow, ...(p.underglow || {}) },
        bestTimes: { ...(p.bestTimes || {}) },
        cheats: { ...def.cheats, ...(p.cheats || {}) }
      };
      if (!Array.isArray(merged.unlockedCars) || !merged.unlockedCars.includes('swift_gt')) {
        merged.unlockedCars = ['swift_gt', ...(Array.isArray(merged.unlockedCars) ? merged.unlockedCars : [])];
      }
      if (!Array.isArray(merged.selectedCars) || merged.selectedCars.length < 2) {
        merged.selectedCars = ['swift_gt', 'blaze_muscle'];
      }
      merged.coins = Math.max(0, Math.round(Number(merged.coins) || 0));
      D.CARS.forEach(c => {
        if (!merged.upgrades[c.id]) merged.upgrades[c.id] = { engine: 0, turbo: 0, handling: 0, accel: 0 };
        if (!merged.paints[c.id]) merged.paints[c.id] = c.defaultPaint;
      });
      return merged;
    } catch (_) {
      return def;
    }
  }

  let save = loadSave();
  sfx.setMuted(Boolean(save.muted));

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
    updateTopBar();
  }

  // ─── PREBUILD ALL 3 TRACK GEOMETRIES ───
  const TRACKS = {};
  D.CIRCUITS.forEach(c => {
    TRACKS[c.id] = D.buildTrackGeometry(c, 24);
  });

  // ─── GLOBAL UI STATE ───
  let activeScreen = 'title';
  let garagePlayerIdx = 0; // 0 = P1, 1 = P2
  let garageViewCarId = save.selectedCars[0];
  let toastTimer = null;

  // ─── INPUT STATE ───
  const keys = new Set();
  const touchKeys = { up: false, down: false, left: false, right: false, nitro: false };

  window.addEventListener('keydown', e => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (activeScreen === 'race') e.preventDefault();
    }
    if (e.repeat && code === 'KeyP') return;
    sfx.unlock();
    keys.add(code);

    if (activeScreen === 'race') {
      if (code === 'KeyP' || code === 'Escape') {
        if (!document.getElementById('cheatModal').classList.contains('hidden')) closeCheatModal();
        else if (document.getElementById('resultsModal').classList.contains('hidden')) togglePause();
      } else if (code === 'KeyR' && !racePaused && document.getElementById('resultsModal').classList.contains('hidden')) {
        restartRace();
      } else if (code === 'KeyH') {
        sfx.horn();
      } else if (code === 'KeyV') {
        toggleCameraMode();
      }
    } else if (code === 'Escape') {
      closeCheatModal();
    }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function isTouchDevice() {
    return ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  }

  // Wire touch buttons
  document.querySelectorAll('.touch-btn').forEach(btn => {
    const k = btn.dataset.tkey;
    const on = ev => { ev.preventDefault(); sfx.unlock(); touchKeys[k] = true; };
    const off = ev => { ev.preventDefault(); touchKeys[k] = false; };
    btn.addEventListener('touchstart', on, { passive: false });
    btn.addEventListener('touchend', off, { passive: false });
    btn.addEventListener('touchcancel', off, { passive: false });
    btn.addEventListener('mousedown', on);
    btn.addEventListener('mouseup', off);
    btn.addEventListener('mouseleave', off);
  });

  // ─── HELPERS ───
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '--:--.-';
    const m = Math.floor(sec / 60);
    const s = sec - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }

  function ordinal(n) {
    return n === 1 ? '1st' : (n === 2 ? '2nd' : (n === 3 ? '3rd' : `${n}th`));
  }

  function showToast(msg, isErr = false, dur = 2600) {
    const el = document.getElementById('toastBanner');
    el.textContent = msg;
    el.classList.toggle('error', isErr);
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), dur);
  }

  function updateTopBar() {
    document.getElementById('topCoins').textContent = save.coins.toLocaleString('en-IN');
    const icon = save.muted ? '🔇' : '🔊';
    document.getElementById('btnMute').textContent = icon;
    const rm = document.getElementById('raceMuteBtn');
    if (rm) rm.textContent = icon;
    renderActiveCheatPills();
  }

  function renderActiveCheatPills() {
    const box = document.getElementById('activeCheatPills');
    const summary = document.getElementById('cheatToggleSummary');
    const pills = [];
    if (save.cheats.infNitro) pills.push('∞ NITRO');
    if (save.cheats.superSpeed) pills.push('⚡ SUPER SPEED');
    if (save.cheats.ghost) pills.push('👻 GHOST');
    const html = pills.map(p => `<span class="cheat-pill">${p}</span>`).join('');
    if (box) box.innerHTML = html;
    if (summary) summary.innerHTML = html;
  }

  function toggleMute() {
    save.muted = !save.muted;
    sfx.setMuted(save.muted);
    if (!save.muted) sfx.unlock();
    persist();
  }
  window.toggleMute = toggleMute;

  // ─── SCREEN NAVIGATION ───
  function showScreen(name) {
    sfx.unlock();
    activeScreen = name;
    document.getElementById('screenTitle').classList.toggle('hidden', name !== 'title');
    document.getElementById('screenGarage').classList.toggle('hidden', name !== 'garage');
    document.getElementById('screenTracks').classList.toggle('hidden', name !== 'tracks');
    document.getElementById('screenRace').classList.toggle('hidden', name !== 'race');
    document.getElementById('topBar').classList.toggle('hidden', name === 'race');
    document.getElementById('pauseModal').classList.add('hidden');
    document.getElementById('resultsModal').classList.add('hidden');

    if (name !== 'race') sfx.stopEngine();
    if (name === 'title') {
      syncModePills();
      startTitleDemo();
    } else {
      stopTitleDemo();
    }
    if (name === 'garage') {
      garageViewCarId = save.selectedCars[garagePlayerIdx] || save.selectedCars[0];
      renderGarage();
    }
    if (name === 'tracks') {
      renderTracks();
    }
    updateTopBar();
  }
  window.showScreen = showScreen;

  function toggleCameraMode() {
    save.cameraMode = save.cameraMode === 'chase' ? 'top' : 'chase';
    persist();
    syncModePills();
    updateCameraBtn();
    showToast(save.cameraMode === 'chase' ? '🚘 Behind-the-Car 3D View' : '🦅 Top-Down View', false, 1400);
  }
  window.toggleCameraMode = toggleCameraMode;

  function updateCameraBtn() {
    const btn = document.getElementById('raceCamBtn');
    if (btn) btn.textContent = save.cameraMode === 'chase' ? '🚘 3D' : '🦅 Top';
  }

  function syncModePills() {
    document.getElementById('btnMode1P').classList.toggle('active', save.playerMode === '1p');
    document.getElementById('btnMode2P').classList.toggle('active', save.playerMode === '2p');
    document.getElementById('btnCamChase').classList.toggle('active', save.cameraMode === 'chase');
    document.getElementById('btnCamTop').classList.toggle('active', save.cameraMode === 'top');
    document.querySelectorAll('.diff-pill').forEach(b => {
      b.classList.toggle('active', b.dataset.diff === save.difficulty);
    });
    updateCameraBtn();
  }

  // ─── CAR BODY RENDERER (Shared by Title, Garage & Race!) ───
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCar(ctx, x, y, angle, opts) {
    const body = opts.body || 'hatch';
    const color = opts.color || '#2563eb';
    const stripe = opts.stripe || '#fff';
    const glow = opts.glow || null;
    const scale = opts.scale || 1;
    const braking = Boolean(opts.braking);
    const nitroOn = Boolean(opts.nitroOn);
    const headlights = Boolean(opts.headlights);
    const ghost = Boolean(opts.ghost);
    const label = opts.label || '';

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    if (ghost) ctx.globalAlpha = 0.65;

    const L = body === 'hyper' ? 54 : (body === 'rally' ? 52 : (body === 'muscle' ? 53 : 48));
    const W = body === 'hyper' ? 28 : (body === 'rally' ? 29 : 26);

    // Night headlights cone
    if (headlights) {
      const grad = ctx.createLinearGradient(L / 2, 0, L / 2 + 125, 0);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(L / 2 - 2, -W * 0.36);
      ctx.lineTo(L / 2 + 125, -W * 1.45);
      ctx.lineTo(L / 2 + 125, W * 1.45);
      ctx.lineTo(L / 2 - 2, W * 0.36);
      ctx.closePath();
      ctx.fill();
    }

    // Underglow neon
    if (glow) {
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      ctx.fillStyle = glow;
      ctx.globalAlpha = ghost ? 0.25 : 0.42;
      roundRect(ctx, -L / 2 + 2, -W / 2 - 1, L - 4, W + 2, 9);
      ctx.fill();
      ctx.restore();
    }

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    roundRect(ctx, -L / 2 + 3, -W / 2 + 4, L, W, 7);
    ctx.fill();

    // Nitro exhaust flames!
    if (nitroOn) {
      const fl = 16 + Math.random() * 14;
      [-W * 0.22, W * 0.22].forEach(oy => {
        const fg = ctx.createLinearGradient(-L / 2, oy, -L / 2 - fl, oy);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.35, '#38bdf8');
        fg.addColorStop(0.75, '#f97316');
        fg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-L / 2, oy - 4.5);
        ctx.lineTo(-L / 2 - fl, oy);
        ctx.lineTo(-L / 2, oy + 4.5);
        ctx.closePath();
        ctx.fill();
      });
    }

    // 4 wheels
    ctx.fillStyle = '#0f172a';
    [[-L * 0.32, -W * 0.56], [-L * 0.32, W * 0.36], [L * 0.20, -W * 0.56], [L * 0.20, W * 0.36]].forEach(([wx, wy]) => {
      roundRect(ctx, wx, wy, 12, 5.5, 2);
      ctx.fill();
    });

    // Main chassis silhouette
    ctx.fillStyle = color;
    const radius = body === 'hyper' ? 10 : (body === 'rally' ? 6 : 8);
    roundRect(ctx, -L / 2, -W / 2, L, W, radius);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();

    // Racing stripes (vary by car body)
    ctx.fillStyle = stripe;
    if (body === 'muscle') {
      ctx.fillRect(-L / 2 + 2, -5.2, L - 4, 3.6);
      ctx.fillRect(-L / 2 + 2, 1.6, L - 4, 3.6);
    } else if (body === 'hyper') {
      ctx.beginPath();
      ctx.moveTo(L / 2 - 2, 0);
      ctx.lineTo(-L / 2 + 3, -5.5);
      ctx.lineTo(-L / 2 + 3, 5.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-L / 2 + 4, -2.5, L - 8, 5);
    }

    // Windshield & cabin roof
    ctx.fillStyle = '#0f172a';
    const cabX = body === 'rally' ? -L * 0.34 : -L * 0.22;
    const cabW = body === 'rally' ? L * 0.62 : L * 0.46;
    roundRect(ctx, cabX, -W * 0.37, cabW, W * 0.74, 5);
    ctx.fill();

    // Roof cap
    ctx.fillStyle = body === 'rally' ? '#1e293b' : color;
    roundRect(ctx, cabX + 4, -W * 0.28, cabW - 12, W * 0.56, 4);
    ctx.fill();

    // Body extras
    if (body === 'hyper' || body === 'coupe') {
      // Rear spoiler wing
      ctx.fillStyle = '#0f172a';
      roundRect(ctx, -L / 2 - 1, -W * 0.52, 6, W * 1.04, 2);
      ctx.fill();
    }
    if (body === 'rally') {
      // Roof rack spare wheel
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-L * 0.25, -W * 0.24, 14, W * 0.48);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-L * 0.25 + 7, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Headlight lenses
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(L / 2 - 3, -W * 0.38, 3.2, 5.5);
    ctx.fillRect(L / 2 - 3, W * 0.38 - 5.5, 3.2, 5.5);

    // Brake lights
    if (braking) {
      ctx.save();
      ctx.fillStyle = '#ff1e56';
      ctx.shadowColor = '#ff1e56';
      ctx.shadowBlur = 10;
      ctx.fillRect(-L / 2 - 1, -W * 0.38, 3.2, 6);
      ctx.fillRect(-L / 2 - 1, W * 0.38 - 6, 3.2, 6);
      ctx.restore();
    }

    ctx.restore();

    // Tiny floating driver tag
    if (label) {
      ctx.save();
      ctx.font = '800 11px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      const tw = ctx.measureText(label).width;
      roundRect(ctx, x - tw / 2 - 5, y - 38, tw + 10, 16, 6);
      ctx.fill();
      ctx.fillStyle = opts.labelColor || '#fff';
      ctx.fillText(label, x, y - 26.5);
      ctx.restore();
    }
  }

  // ─── GARAGE RENDERING ───
  function setGaragePlayer(idx) {
    garagePlayerIdx = idx;
    garageViewCarId = save.selectedCars[idx] || 'swift_gt';
    document.getElementById('gTabP1').classList.toggle('active', idx === 0);
    document.getElementById('gTabP2').classList.toggle('active', idx === 1);
    renderGarage();
  }
  window.setGaragePlayer = setGaragePlayer;

  function renderGarage() {
    document.getElementById('garageP2Banner').classList.toggle('hidden', save.playerMode !== '2p');
    document.getElementById('gTabP1').classList.toggle('active', garagePlayerIdx === 0);
    document.getElementById('gTabP2').classList.toggle('active', garagePlayerIdx === 1);

    const car = D.CARS.find(c => c.id === garageViewCarId) || D.CARS[0];
    const unlocked = save.unlockedCars.includes(car.id);
    const equipped = save.selectedCars[garagePlayerIdx] === car.id;
    const upg = save.upgrades[car.id];
    const stats = D.computeCarStats(car, upg);
    const paint = D.getPaint(save.paints[car.id]);
    const hasGlow = Boolean(save.underglow[car.id]);

    // Car showcase canvas
    const gc = document.getElementById('garageCarCanvas');
    const gctx = gc.getContext('2d');
    gctx.clearRect(0, 0, gc.width, gc.height);
    // Subtle showroom floor rings
    gctx.strokeStyle = 'rgba(56,189,248,0.18)';
    gctx.lineWidth = 2;
    for (const r of [90, 130, 170]) {
      gctx.beginPath(); gctx.ellipse(gc.width / 2, gc.height / 2 + 12, r, r * 0.42, 0, 0, Math.PI * 2); gctx.stroke();
    }
    drawCar(gctx, gc.width / 2, gc.height / 2 + 6, -0.32, {
      body: car.body,
      color: paint.hex,
      stripe: paint.stripe,
      glow: hasGlow ? paint.glow : null,
      scale: 3.35,
      headlights: false,
      nitroOn: upg.turbo >= 2
    });

    document.getElementById('garageCarName').textContent = car.name;
    document.getElementById('garageCarTag').textContent = unlocked ? car.tag : `🔒 ${car.cost.toLocaleString('en-IN')}`;
    document.getElementById('garageCarDesc').textContent = car.desc;
    document.getElementById('upgCarLabel').textContent = car.name;

    // Stat bars
    const statItems = [
      { l: 'Speed',    v: stats.bars.speed,    c: '#38bdf8' },
      { l: 'Accel',    v: stats.bars.accel,    c: '#a78bfa' },
      { l: 'Handling', v: stats.bars.handling, c: '#34d399' },
      { l: 'Nitro',    v: stats.bars.nitro,    c: '#f97316' }
    ];
    document.getElementById('garageStats').innerHTML = statItems.map(s => `
      <div class="stat-row">
        <span>${s.l}</span>
        <div class="stat-bar"><div class="stat-fill" style="width:${s.v}%; background:${s.c};"></div></div>
        <span style="text-align:right; color:${s.c};">${s.v}</span>
      </div>`).join('');

    // Paint swatches
    document.getElementById('paintSwatches').innerHTML = D.PAINT_COLORS.map(pc => `
      <button type="button" class="swatch ${pc.id === paint.id ? 'active' : ''}" style="background:${pc.hex};" title="${pc.name}" onclick="selectCarPaint('${car.id}','${pc.id}')"></button>`).join('');

    const chk = document.getElementById('chkUnderglow');
    chk.checked = hasGlow;
    chk.onchange = () => { save.underglow[car.id] = chk.checked; persist(); renderGarage(); };

    // Unlock / Equip action button
    const actRow = document.getElementById('garageActionRow');
    if (!unlocked) {
      const canBuy = save.coins >= car.cost;
      actRow.innerHTML = `<button type="button" class="btn ${canBuy ? 'btn-primary' : 'btn-outline'} btn-lg" onclick="buyCar('${car.id}')">🔓 Unlock for ${car.cost.toLocaleString('en-IN')} coins</button>`;
    } else if (equipped) {
      actRow.innerHTML = `<button type="button" class="btn btn-green btn-lg" disabled>✅ Equipped for P${garagePlayerIdx + 1}</button>`;
    } else {
      actRow.innerHTML = `<button type="button" class="btn btn-secondary btn-lg" onclick="equipCar('${car.id}')">Select for P${garagePlayerIdx + 1}</button>`;
    }

    // Upgrades grid
    document.getElementById('upgradeGrid').innerHTML = D.UPGRADE_META.map(m => {
      const lv = upg[m.key] || 0;
      const maxed = lv >= D.MAX_UPGRADE_LEVEL;
      const cost = maxed ? 0 : D.UPGRADE_COSTS[lv];
      const pips = [0, 1, 2, 3].map(i => `<div class="upg-pip ${i < lv ? 'on' : ''}" style="${i < lv ? `background:${m.color}; color:${m.color};` : ''}"></div>`).join('');
      const btnTxt = !unlocked ? 'Unlock car first' : (maxed ? 'MAXED ✓' : `Upgrade • ${cost} coins`);
      const dis = !unlocked || maxed ? 'disabled' : '';
      return `
        <div class="upg-card">
          <div class="upg-top">
            <div><div class="upg-title">${m.icon} ${m.label}</div><div class="upg-sub">${m.sub}</div></div>
            <span style="font-size:16px; font-weight:900; color:${m.color}; white-space:nowrap;">Lv ${lv}/${D.MAX_UPGRADE_LEVEL}</span>
          </div>
          <div class="upg-pips">${pips}</div>
          <button type="button" class="btn ${!maxed && unlocked && save.coins >= cost ? 'btn-primary' : 'btn-outline'} btn-sm" ${dis} onclick="buyUpgrade('${car.id}','${m.key}')">${btnTxt}</button>
        </div>`;
    }).join('');

    // 5-Car Picker Row
    document.getElementById('carPickerRow').innerHTML = D.CARS.map(c => {
      const un = save.unlockedCars.includes(c.id);
      const eq = save.selectedCars[garagePlayerIdx] === c.id;
      const sel = c.id === garageViewCarId;
      const cp = D.getPaint(save.paints[c.id]);
      const stTxt = !un ? `🔒 ${c.cost}` : (eq ? `P${garagePlayerIdx + 1} ✓` : 'Owned');
      const stCls = !un ? 'cost' : (eq ? 'equipped' : '');
      return `
        <button type="button" class="car-mini ${sel ? 'selected' : ''} ${un ? '' : 'locked'}" onclick="viewCar('${c.id}')">
          <span class="car-mini-dot" style="background:${cp.hex};"></span>
          <span class="car-mini-name">${c.name}</span>
          <span class="car-mini-state ${stCls}">${stTxt}</span>
        </button>`;
    }).join('');
  }

  window.viewCar = id => { garageViewCarId = id; renderGarage(); };
  window.selectCarPaint = (carId, paintId) => { save.paints[carId] = paintId; persist(); renderGarage(); };
  window.equipCar = id => {
    if (!save.unlockedCars.includes(id)) return;
    save.selectedCars[garagePlayerIdx] = id;
    sfx.buy();
    persist();
    renderGarage();
    showToast(`P${garagePlayerIdx + 1} equipped ${(D.CARS.find(c => c.id === id) || {}).name}!`);
  };
  window.buyCar = id => {
    const car = D.CARS.find(c => c.id === id);
    if (!car || save.unlockedCars.includes(id)) return;
    if (save.coins < car.cost) {
      sfx.error();
      showToast(`Need ${(car.cost - save.coins).toLocaleString('en-IN')} more coins! (Or try 🔑 Cheats!)`, true);
      return;
    }
    save.coins -= car.cost;
    save.unlockedCars.push(id);
    save.selectedCars[garagePlayerIdx] = id;
    sfx.cheat();
    persist();
    renderGarage();
    showToast(`Unlocked ${car.name}! 🚗`);
  };
  window.buyUpgrade = (carId, key) => {
    if (!save.unlockedCars.includes(carId)) return;
    const lv = save.upgrades[carId][key] || 0;
    if (lv >= D.MAX_UPGRADE_LEVEL) return;
    const cost = D.UPGRADE_COSTS[lv];
    if (save.coins < cost) {
      sfx.error();
      showToast(`Need ${cost - save.coins} more coins!`, true);
      return;
    }
    save.coins -= cost;
    save.upgrades[carId][key] = lv + 1;
    sfx.buy();
    persist();
    renderGarage();
  };

  // ─── CIRCUIT SELECT ───
  function drawTrackThumbnail(cvs, trackObj) {
    const c = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    const b = trackObj.bounds;
    const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
    const sc = Math.min((w - 28) / bw, (h - 24) / bh);
    const ox = w / 2 - ((b.minX + b.maxX) / 2) * sc;
    const oy = h / 2 - ((b.minY + b.maxY) / 2) * sc;

    c.fillStyle = trackObj.circuit.theme.ground;
    c.fillRect(0, 0, w, h);

    // Subtle ocean corner for coast
    if (trackObj.circuit.theme.hasOcean) {
      c.fillStyle = trackObj.circuit.theme.bg;
      c.fillRect(0, 0, w, 34);
    }

    const sp = trackObj.samples;
    const drawLoop = (stroke, lw) => {
      c.beginPath();
      sp.forEach((p, i) => {
        const px = p.x * sc + ox, py = p.y * sc + oy;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      });
      c.closePath();
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.lineJoin = 'round';
      c.stroke();
    };
    drawLoop(trackObj.circuit.theme.shoulder, 20);
    drawLoop(trackObj.circuit.theme.road, 14);
    c.save();
    c.setLineDash([5, 5]);
    drawLoop(trackObj.circuit.theme.laneDash, 2);
    c.restore();

    // Start marker
    const s0 = sp[0];
    c.fillStyle = '#facc15';
    c.beginPath();
    c.arc(s0.x * sc + ox, s0.y * sc + oy, 5, 0, Math.PI * 2);
    c.fill();
  }

  function renderTracks() {
    const grid = document.getElementById('trackGrid');
    grid.innerHTML = D.CIRCUITS.map(c => {
      const sel = c.id === save.selectedCircuit;
      const best = save.bestTimes[c.id];
      const bestTxt = best && best.race ? `Best Race: ${formatTime(best.race)}  •  Lap: ${formatTime(best.lap)}` : 'Best Race: Not set yet';
      return `
        <div class="track-card ${sel ? 'selected' : ''}" onclick="selectCircuit('${c.id}')">
          <canvas class="track-preview" id="tp_${c.id}" width="480" height="250"></canvas>
          <div class="track-head">
            <span class="track-name">${c.name}</span>
            <span class="track-diff" style="background:${c.badgeColor};">${c.difficulty}</span>
          </div>
          <p class="muted">${c.desc}</p>
          <div class="track-best">⏱ ${bestTxt}</div>
        </div>`;
    }).join('');
    D.CIRCUITS.forEach(c => {
      const el = document.getElementById(`tp_${c.id}`);
      if (el) drawTrackThumbnail(el, TRACKS[c.id]);
    });
  }
  window.selectCircuit = id => { save.selectedCircuit = id; persist(); renderTracks(); };

  // ─── CHEAT CODE SYSTEM ───
  function applyCheatCode(raw) {
    const code = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return { ok: false, msg: 'Type a cheat code first!' };

    switch (code) {
      case 'RICHKID':
      case 'MONEY':
        save.coins += 10000;
        break;
      case 'UNLOCKALL':
        save.unlockedCars = D.CARS.map(c => c.id);
        break;
      case 'MAXOUT': {
        const target = activeScreen === 'garage' ? garageViewCarId : save.selectedCars[0];
        if (!save.unlockedCars.includes(target)) save.unlockedCars.push(target);
        save.upgrades[target] = { engine: 4, turbo: 4, handling: 4, accel: 4 };
        break;
      }
      case 'SUPERALL':
        save.unlockedCars = D.CARS.map(c => c.id);
        D.CARS.forEach(c => { save.upgrades[c.id] = { engine: 4, turbo: 4, handling: 4, accel: 4 }; });
        save.coins += 25000;
        break;
      case 'NITRO':
        save.cheats.infNitro = !save.cheats.infNitro;
        break;
      case 'TURBO':
        save.cheats.superSpeed = !save.cheats.superSpeed;
        break;
      case 'GHOST':
        save.cheats.ghost = !save.cheats.ghost;
        break;
      case 'RESETCHEATS':
        save.cheats = { infNitro: false, superSpeed: false, ghost: false };
        break;
      default:
        sfx.error();
        return { ok: false, msg: `Unknown code: "${code}". Click "Show Code List" below!` };
    }

    const messages = {
      RICHKID:     '💰 +10,000 COINS ADDED!',
      MONEY:       '💰 +10,000 COINS ADDED!',
      UNLOCKALL:   '🚗 ALL 5 CARS UNLOCKED!',
      MAXOUT:      '🔧 CURRENT CAR MAXED TO LV 4!',
      SUPERALL:    '🌟 SUPERALL: 5 CARS + MAX UPGRADES + 25,000 COINS!',
      NITRO:       `🔥 INFINITE NITRO: ${save.cheats.infNitro ? 'ON!' : 'OFF'}`,
      TURBO:       `⚡ SUPER SPEED (1.35×): ${save.cheats.superSpeed ? 'ON!' : 'OFF'}`,
      GHOST:       `👻 GHOST MODE: ${save.cheats.ghost ? 'ON!' : 'OFF'}`,
      RESETCHEATS: 'All fun cheat toggles turned OFF.'
    };
    sfx.cheat();
    persist();
    if (activeScreen === 'garage') renderGarage();
    return { ok: true, msg: messages[code] };
  }

  function openCheatModal() {
    document.getElementById('cheatModal').classList.remove('hidden');
    document.getElementById('cheatFeedback').textContent = '';
    const sheet = document.getElementById('cheatSheet');
    sheet.innerHTML = D.CHEAT_CODES.map(ch => `
      <div class="cheat-row" onclick="document.getElementById('cheatInput').value='${ch.code}'">
        <code>${ch.code}</code>
        <span style="color:#cbd5e1; text-align:right;">${ch.desc}</span>
      </div>`).join('');
    renderActiveCheatPills();
    setTimeout(() => document.getElementById('cheatInput').focus(), 40);
  }
  window.closeCheatModal = () => document.getElementById('cheatModal').classList.add('hidden');
  window.toggleCheatSheet = () => {
    const sh = document.getElementById('cheatSheet');
    const hidden = sh.classList.toggle('hidden');
    document.getElementById('btnToggleCheatList').textContent = hidden ? 'Show Code List ▾' : 'Hide Code List ▴';
  };
  window.resetSaveConfirm = () => {
    save = makeDefaultSave();
    persist();
    if (activeScreen === 'garage') { garageViewCarId = 'swift_gt'; renderGarage(); }
    document.getElementById('cheatFeedback').textContent = 'Save reset to fresh starter state.';
    document.getElementById('cheatFeedback').classList.remove('err');
  };

  document.getElementById('cheatForm').addEventListener('submit', e => {
    e.preventDefault();
    const inp = document.getElementById('cheatInput');
    const res = applyCheatCode(inp.value);
    const fb = document.getElementById('cheatFeedback');
    fb.textContent = res.msg;
    fb.classList.toggle('err', !res.ok);
    if (res.ok) {
      inp.value = '';
      showToast(res.msg);
    }
  });

  // ─── TRACK RENDERER ───
  function renderTrackWorld(ctx, trackObj, animTime) {
    const c = trackObj.circuit;
    const th = c.theme;
    const sp = trackObj.samples;
    const n = sp.length;
    const b = trackObj.bounds;

    // Outer ground
    ctx.fillStyle = th.ground;
    ctx.fillRect(b.minX - 600, b.minY - 600, (b.maxX - b.minX) + 1200, (b.maxY - b.minY) + 1200);

    // Subtle decorative ground grid / ocean waves
    if (th.hasOcean) {
      const seaY = b.minY + 340;
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(b.minX - 600, b.minY - 600, (b.maxX - b.minX) + 1200, 940);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 5;
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        for (let x = b.minX - 400; x <= b.maxX + 400; x += 90) {
          const y = seaY - w * 46 + Math.sin(x * 0.015 + animTime * 2 + w) * 9;
          if (x === b.minX - 400) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Sandy shoreline foam
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(b.minX - 600, seaY + 10, (b.maxX - b.minX) + 1200, 26);
    } else if (th.id === 'canyon') {
      // River running beneath wooden bridge
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 110;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(1500, b.minY - 300);
      ctx.bezierCurveTo(1850, 900, 1450, 1300, 1950, b.maxY + 300);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(186,230,253,0.45)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(1500, b.minY - 300);
      ctx.bezierCurveTo(1850, 900, 1450, 1300, 1950, b.maxY + 300);
      ctx.stroke();
    } else if (th.id === 'city') {
      ctx.strokeStyle = 'rgba(56,189,248,0.06)';
      ctx.lineWidth = 2;
      for (let x = Math.floor(b.minX / 160) * 160; x < b.maxX; x += 160) {
        ctx.beginPath(); ctx.moveTo(x, b.minY); ctx.lineTo(x, b.maxY); ctx.stroke();
      }
      for (let y = Math.floor(b.minY / 160) * 160; y < b.maxY; y += 160) {
        ctx.beginPath(); ctx.moveTo(b.minX, y); ctx.lineTo(b.maxX, y); ctx.stroke();
      }
    }

    const strokeCenterline = (style, width, dash = null) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        if (i === 0) ctx.moveTo(sp[i].x, sp[i].y);
        else ctx.lineTo(sp[i].x, sp[i].y);
      }
      ctx.closePath();
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (dash) ctx.setLineDash(dash); else ctx.setLineDash([]);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    // Shoulder / barrier rim
    strokeCenterline(th.shoulder, (c.roadHalfWidth + c.shoulderWidth) * 2);
    // Asphalt base
    strokeCenterline(th.road, c.roadHalfWidth * 2);

    // Alternating red/white or neon curbs along edges
    const segLen = 2;
    for (let i = 0; i < n; i += segLen) {
      const a = sp[i];
      const bPt = sp[(i + segLen) % n];
      const col = (Math.floor(i / segLen) % 2 === 0) ? th.curbA : th.curbB;
      ctx.strokeStyle = col;
      ctx.lineWidth = 9;
      ctx.lineCap = 'butt';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * side * (c.roadHalfWidth + 2), a.y + a.ny * side * (c.roadHalfWidth + 2));
        ctx.lineTo(bPt.x + bPt.nx * side * (c.roadHalfWidth + 2), bPt.y + bPt.ny * side * (c.roadHalfWidth + 2));
        ctx.stroke();
      }
    }

    // Center dashed lane line
    strokeCenterline(th.laneDash, 4, [24, 24]);

    // Wooden bridge overlay on Mountain Canyon
    if (th.bridgeRange) {
      const [bt0, bt1] = th.bridgeRange;
      for (let i = 0; i < n; i++) {
        const p = sp[i];
        if (p.t >= bt0 && p.t <= bt1) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = (i % 2 === 0) ? '#92400e' : '#78350f';
          ctx.fillRect(-10, -c.roadHalfWidth - 4, 20, (c.roadHalfWidth + 4) * 2);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(-10, -c.roadHalfWidth - 8, 20, 7);
          ctx.fillRect(-10, c.roadHalfWidth + 1, 20, 7);
          ctx.restore();
        }
      }
    }

    // Checkered Start / Finish line
    const s0 = sp[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const sq = 16;
    const rows = Math.ceil((c.roadHalfWidth * 2) / sq);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < 2; col++) {
        ctx.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect((col - 1) * sq, -c.roadHalfWidth + r * sq, sq, sq);
      }
    }
    ctx.restore();

    // Boost pads
    trackObj.boostPads.forEach(bp => {
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bp.angle);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
      roundRect(ctx, -30, -24, 60, 48, 9);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      for (let k = -1; k <= 1; k++) {
        const pulse = ((animTime * 4 + k * 0.4) % 1 + 1) % 1;
        ctx.strokeStyle = pulse > 0.5 ? '#facc15' : '#38bdf8';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(k * 14 - 8, -13);
        ctx.lineTo(k * 14 + 6, 0);
        ctx.lineTo(k * 14 - 8, 13);
        ctx.stroke();
      }
      ctx.restore();
    });

    // Scenery props
    trackObj.props.forEach(pr => {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      if (th.propType === 'palm') {
        const sway = Math.sin(animTime * 1.6 + pr.x * 0.01) * 0.08;
        ctx.rotate(pr.rot + sway);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath(); ctx.arc(6, 7, pr.r * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ['#15803d', '#16a34a', '#0f766e', '#22c55e'][pr.tint];
        for (let k = 0; k < 6; k++) {
          ctx.rotate(Math.PI / 3);
          ctx.beginPath();
          ctx.ellipse(pr.r * 0.55, 0, pr.r * 0.65, pr.r * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#78350f';
        ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      } else if (th.propType === 'pine') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.arc(5, 6, pr.r * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ['#14532d', '#166534', '#3f6212', '#15803d'][pr.tint];
        ctx.beginPath(); ctx.arc(0, 0, pr.r * 0.85, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(-2, -2, pr.r * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        // City rooftop buildings
        ctx.fillStyle = ['#1e293b', '#0f172a', '#1e1b4b', '#172554'][pr.tint];
        roundRect(ctx, -pr.w / 2, -pr.h / 2, pr.w, pr.h, 8);
        ctx.fill();
        ctx.strokeStyle = ['#38bdf8', '#ec4899', '#a78bfa', '#facc15'][pr.tint];
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = '#fef08a';
        for (let wx = -pr.w / 2 + 12; wx < pr.w / 2 - 12; wx += 18) {
          for (let wy = -pr.h / 2 + 12; wy < pr.h / 2 - 12; wy += 18) {
            if (((wx + wy + pr.tint) & 1) === 0) ctx.fillRect(wx, wy, 5, 5);
          }
        }
      }
      ctx.restore();
    });

    // Night streetlights glow pools
    trackObj.lights.forEach(lt => {
      const g = ctx.createRadialGradient(lt.x, lt.y, 2, lt.x, lt.y, 72);
      g.addColorStop(0, 'rgba(254, 240, 138, 0.32)');
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lt.x, lt.y, 72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(lt.x, lt.y, 4, 0, Math.PI * 2); ctx.fill();
    });
  }

  // ─── LIVE TITLE BACKGROUND DEMO ───
  let titleRaf = null;
  let titleCars = [];
  function startTitleDemo() {
    if (titleRaf) return;
    const cvs = document.getElementById('titleBgCanvas');
    const tr = TRACKS.city_neon;
    titleCars = [
      { t: 0.0, lane: -0.3, speed: 0.075, color: '#ef4444', stripe: '#fff', glow: '#ff4d6d', body: 'hyper' },
      { t: 0.06, lane: 0.3, speed: 0.071, color: '#38bdf8', stripe: '#fff', glow: '#38bdf8', body: 'coupe' },
      { t: 0.14, lane: 0.0, speed: 0.068, color: '#facc15', stripe: '#0f172a', glow: '#facc15', body: 'muscle' },
      { t: 0.22, lane: -0.25, speed: 0.065, color: '#10b981', stripe: '#fff', glow: '#34d399', body: 'hatch' }
    ];
    let last = performance.now();
    const step = now => {
      if (activeScreen !== 'title') { titleRaf = null; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (cvs.width !== window.innerWidth || cvs.height !== window.innerHeight) {
        cvs.width = window.innerWidth;
        cvs.height = window.innerHeight;
      }
      const ctx = cvs.getContext('2d');
      titleCars.forEach(tc => { tc.t = (tc.t + tc.speed * dt) % 1; });
      const lead = titleCars[0];
      const sp = tr.sampleAtT(lead.t);
      if (save.cameraMode === 'chase' && window.CHASE_3D) {
        const demoRacers = titleCars.map((tc, idx) => {
          const p = tr.sampleAtT(tc.t);
          const off = tc.lane * tr.circuit.roadHalfWidth * 0.55;
          return {
            x: p.x + p.nx * off, y: p.y + p.ny * off, angle: p.angle,
            vx: p.tx * 420, vy: p.ty * 420, trackT: tc.t, lastSampleIdx: 0,
            body: tc.body, color: tc.color, stripe: tc.stripe, glow: tc.glow,
            nitroOn: idx === 0, braking: false, boostPadTimer: 0,
            isHuman: idx === 0, playerIdx: idx === 0 ? 0 : -1, name: '',
            stats: { maxSpeed: 500 }
          };
        });
        window.CHASE_3D.renderChaseViewport(ctx, {
          camCar: demoRacers[0],
          trackObj: tr,
          racers: demoRacers,
          coinsLive: tr.coins.map(co => ({ ...co, collected: false })),
          particles: [],
          vx: 0, vy: 0, vw: cvs.width, vh: cvs.height,
          animTime: now / 1000,
          isSplit: false,
          cheats: { ghost: false },
          steerVisual: Math.sin(now / 1200) * 0.25,
          closestFn: () => ({ idx: 0, sample: sp, dist: 0 })
        });
      } else {
        ctx.save();
        ctx.translate(cvs.width / 2, cvs.height / 2);
        ctx.scale(0.86, 0.86);
        ctx.translate(-sp.x, -sp.y);
        renderTrackWorld(ctx, tr, now / 1000);
        titleCars.forEach(tc => {
          const p = tr.sampleAtT(tc.t);
          const off = tc.lane * tr.circuit.roadHalfWidth * 0.55;
          drawCar(ctx, p.x + p.nx * off, p.y + p.ny * off, p.angle, {
            body: tc.body, color: tc.color, stripe: tc.stripe, glow: tc.glow,
            headlights: true, nitroOn: tc === lead
          });
        });
        ctx.restore();
      }
      titleRaf = requestAnimationFrame(step);
    };
    titleRaf = requestAnimationFrame(step);
  }
  function stopTitleDemo() {
    if (titleRaf) cancelAnimationFrame(titleRaf);
    titleRaf = null;
  }

  // ─── ACTIVE RACE STATE ───
  const gameCanvas = document.getElementById('gameCanvas');
  const gctx = gameCanvas.getContext('2d');
  let raceRaf = null;
  let racePaused = false;
  let raceTrack = null;
  let racers = [];
  let coinsLive = [];
  let particles = [];
  let skidMarks = [];
  let confetti = [];
  let racePhase = 'countdown'; // countdown | racing | finished
  let countdownTimer = 3.2;
  let lastCountInt = 4;
  let raceTime = 0;
  let raceEarnedCoins = 0;
  let bannerText = '';
  let bannerTimer = 0;
  let animClock = 0;

  function showCenterBanner(txt, dur = 1.2) {
    bannerText = txt;
    bannerTimer = dur;
    const el = document.getElementById('centerBanner');
    el.textContent = txt;
    el.classList.remove('hidden');
  }

  function makeRacer(opts) {
    const startSp = raceTrack.sampleAtT(0.992 - opts.gridIdx * 0.008);
    const laneOff = (opts.gridIdx % 2 === 0 ? -1 : 1) * 34;
    return {
      id: opts.id,
      name: opts.name,
      isHuman: opts.isHuman,
      playerIdx: opts.playerIdx, // 0, 1, or -1 for AI
      body: opts.body,
      color: opts.color,
      stripe: opts.stripe,
      glow: opts.glow,
      stats: opts.stats,
      x: startSp.x + startSp.nx * laneOff,
      y: startSp.y + startSp.ny * laneOff,
      angle: startSp.angle,
      vx: 0,
      vy: 0,
      nitro: opts.stats.nitroCap,
      nitroOn: false,
      braking: false,
      boostPadTimer: 0,
      lap: 1,
      checkpoint: 0, // 0 -> 1 -> 2 -> 3 -> cross finish
      trackT: 0.992 - opts.gridIdx * 0.008,
      progress: -0.008 * (opts.gridIdx + 1),
      lapStartTime: 0,
      bestLap: Infinity,
      finished: false,
      finishTime: 0,
      aiLane: (opts.gridIdx % 2 === 0 ? -0.25 : 0.25),
      aiNoiseOffset: Math.random() * 100,
      lastSampleIdx: 0,
      steerVisual: 0
    };
  }

  function startRace() {
    sfx.unlock();
    raceTrack = TRACKS[save.selectedCircuit] || TRACKS.sunny_coast;
    const is2P = save.playerMode === '2p';
    const diff = D.DIFFICULTIES[save.difficulty] || D.DIFFICULTIES.easy;

    racers = [];
    // Humans
    const hCount = is2P ? 2 : 1;
    for (let p = 0; p < hCount; p++) {
      const car = D.CARS.find(c => c.id === save.selectedCars[p]) || D.CARS[0];
      const stats = D.computeCarStats(car, save.upgrades[car.id]);
      const paint = D.getPaint(save.paints[car.id]);
      racers.push(makeRacer({
        id: `p${p + 1}`,
        name: is2P ? `Player ${p + 1}` : 'You',
        isHuman: true,
        playerIdx: p,
        gridIdx: p,
        body: car.body,
        color: paint.hex,
        stripe: paint.stripe,
        glow: save.underglow[car.id] ? paint.glow : null,
        stats
      }));
    }

    // AI opponents (3 in 1P, 2 in 2P)
    const aiCount = is2P ? 2 : 3;
    const refCar = D.CARS.find(c => c.id === save.selectedCars[0]) || D.CARS[0];
    const refStats = D.computeCarStats(refCar, save.upgrades[refCar.id]);
    for (let i = 0; i < aiCount; i++) {
      const ai = D.AI_DRIVERS[i % D.AI_DRIVERS.length];
      const carDef = D.CARS.find(c => c.id === ai.carId) || D.CARS[0];
      const baseMax = Math.min(refStats.maxSpeed * diff.aiSpeedMult, 690);
      racers.push(makeRacer({
        id: `ai${i}`,
        name: ai.name,
        isHuman: false,
        playerIdx: -1,
        gridIdx: hCount + i,
        body: carDef.body,
        color: ai.color,
        stripe: ai.stripe,
        glow: raceTrack.circuit.theme.night ? ai.color : null,
        stats: {
          maxSpeed: baseMax * (0.96 + i * 0.03),
          accel: refStats.accel * diff.aiAccelMult,
          handling: 3.6,
          grip: 8.6,
          nitroPower: 1.32,
          nitroCap: 100,
          nitroRegen: 8,
          offroadMult: 0.78,
          bumpRes: 0.9
        }
      }));
    }

    coinsLive = raceTrack.coins.map(co => ({ ...co, collected: false, respawnAt: 0 }));
    particles = [];
    skidMarks = [];
    confetti = [];
    racePhase = 'countdown';
    countdownTimer = 3.2;
    lastCountInt = 4;
    raceTime = 0;
    raceEarnedCoins = 0;
    racePaused = false;

    const useTouch = !is2P && isTouchDevice();
    showScreen('race');
    document.getElementById('hud1P').classList.toggle('hidden', is2P);
    document.getElementById('hud2P').classList.toggle('hidden', !is2P);
    document.getElementById('touchControls').classList.toggle('hidden', !useTouch);
    document.getElementById('screenRace').classList.toggle('touch-active', useTouch);
    renderActiveCheatPills();
    resizeGameCanvas();
    sfx.startEngine();
    lastRaceTs = performance.now();
    if (raceRaf) cancelAnimationFrame(raceRaf);
    raceRaf = requestAnimationFrame(raceLoop);
  }
  window.restartRace = startRace;

  function exitRaceTo(screen) {
    if (raceRaf) { cancelAnimationFrame(raceRaf); raceRaf = null; }
    sfx.stopEngine();
    showScreen(screen);
  }
  window.exitRaceTo = exitRaceTo;

  function togglePause() {
    if (racePhase === 'finished') return;
    racePaused = !racePaused;
    document.getElementById('pauseModal').classList.toggle('hidden', !racePaused);
    if (racePaused) sfx.stopEngine();
    else { sfx.startEngine(); lastRaceTs = performance.now(); }
  }
  window.togglePause = togglePause;

  function resizeGameCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    gameCanvas.width = Math.floor(window.innerWidth * dpr);
    gameCanvas.height = Math.floor(window.innerHeight * dpr);
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', () => { if (activeScreen === 'race') resizeGameCanvas(); });

  function closestTrackSample(x, y, hintIdx = -1) {
    const sp = raceTrack.samples;
    const n = sp.length;
    let bestIdx = 0, bestD2 = Infinity;
    if (hintIdx >= 0) {
      for (let off = -22; off <= 22; off++) {
        const idx = (hintIdx + off + n) % n;
        const dx = x - sp[idx].x, dy = y - sp[idx].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; bestIdx = idx; }
      }
      if (bestD2 < 260 * 260) return { idx: bestIdx, sample: sp[bestIdx], dist: Math.sqrt(bestD2) };
    }
    for (let i = 0; i < n; i++) {
      const dx = x - sp[i].x, dy = y - sp[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestIdx = i; }
    }
    return { idx: bestIdx, sample: sp[bestIdx], dist: Math.sqrt(bestD2) };
  }

  function readHumanInput(playerIdx) {
    if (save.playerMode === '1p') {
      return {
        up: keys.has('ArrowUp') || keys.has('KeyW') || touchKeys.up,
        down: keys.has('ArrowDown') || keys.has('KeyS') || touchKeys.down,
        left: keys.has('ArrowLeft') || keys.has('KeyA') || touchKeys.left,
        right: keys.has('ArrowRight') || keys.has('KeyD') || touchKeys.right,
        nitro: keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight') || touchKeys.nitro
      };
    }
    if (playerIdx === 0) {
      return {
        up: keys.has('KeyW'),
        down: keys.has('KeyS'),
        left: keys.has('KeyA'),
        right: keys.has('KeyD'),
        nitro: keys.has('ShiftLeft') || keys.has('Space')
      };
    }
    return {
      up: keys.has('ArrowUp'),
      down: keys.has('ArrowDown'),
      left: keys.has('ArrowLeft'),
      right: keys.has('ArrowRight'),
      nitro: keys.has('Enter') || keys.has('ShiftRight')
    };
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function spawnParticle(x, y, vx, vy, r, color, life) {
    if (particles.length > 260) return;
    particles.push({ x, y, vx, vy, r, color, life, maxLife: life });
  }

  function updateRacer(r, dt) {
    const c = raceTrack.circuit;
    const isRacing = racePhase === 'racing' && !r.finished;
    let inp = { up: false, down: false, left: false, right: false, nitro: false };

    if (isRacing) {
      if (r.isHuman) {
        inp = readHumanInput(r.playerIdx);
      } else {
        // AI lookahead steering with gentle rubber-banding
        const diff = D.DIFFICULTIES[save.difficulty] || D.DIFFICULTIES.easy;
        const aheadT = (r.trackT + 0.036) % 1;
        const targetSp = raceTrack.sampleAtT(aheadT);
        const wobble = Math.sin(animClock * 0.7 + r.aiNoiseOffset) * 14;
        const tx = targetSp.x + targetSp.nx * (r.aiLane * c.roadHalfWidth * 0.6 + wobble);
        const ty = targetSp.y + targetSp.ny * (r.aiLane * c.roadHalfWidth * 0.6 + wobble);
        const angErr = normalizeAngle(Math.atan2(ty - r.y, tx - r.x) - r.angle);
        inp.up = true;
        inp.left = angErr < -0.07;
        inp.right = angErr > 0.07;
        inp.down = Math.abs(angErr) > 1.0;
        const leadHuman = racers.find(x => x.isHuman);
        if (leadHuman && leadHuman.progress - r.progress > 0.25 && r.nitro > 40) inp.nitro = true;
        // Adjust subtle rubber band speed multiplier on AI
        r._rbMult = 1;
        if (leadHuman) {
          const gap = leadHuman.progress - r.progress;
          if (gap > 0.12) r._rbMult = 1 + Math.min(diff.rubberBand, gap * 0.25);
          else if (gap < -0.22) r._rbMult = 1 - Math.min(diff.rubberBand * 0.85, -gap * 0.22);
        }
      }
    }

    // Closest track info
    const cl = closestTrackSample(r.x, r.y, r.lastSampleIdx);
    r.lastSampleIdx = cl.idx;
    const offRoad = cl.dist > c.roadHalfWidth + 6;
    const wallDist = c.roadHalfWidth + c.shoulderWidth + 34;

    // Velocity in car-local frame
    const cos = Math.cos(r.angle), sin = Math.sin(r.angle);
    let vFwd = r.vx * cos + r.vy * sin;
    let vLat = -r.vx * sin + r.vy * cos;

    // Cheat multipliers (humans only!)
    const superMult = (r.isHuman && save.cheats.superSpeed) ? 1.35 : 1.0;
    const infNitro = r.isHuman && save.cheats.infNitro;

    // Nitro logic
    const wantsNitro = inp.nitro && (infNitro || r.nitro > 2) && inp.up;
    if (wantsNitro) {
      r.nitroOn = true;
      if (!infNitro) r.nitro = Math.max(0, r.nitro - 28 * dt);
    } else {
      r.nitroOn = false;
      r.nitro = Math.min(r.stats.nitroCap, r.nitro + r.stats.nitroRegen * 0.45 * dt);
    }
    if (r.boostPadTimer > 0) r.boostPadTimer = Math.max(0, r.boostPadTimer - dt);

    const padMult = r.boostPadTimer > 0 ? 1.30 : 1.0;
    const nitroMult = r.nitroOn ? r.stats.nitroPower : 1.0;
    const roadMult = offRoad ? r.stats.offroadMult : 1.0;
    const rbMult = r.isHuman ? 1.0 : (r._rbMult || 1.0);
    const maxSpd = r.stats.maxSpeed * superMult * nitroMult * padMult * roadMult * rbMult;

    // Accelerate / Brake / Reverse
    r.braking = false;
    if (inp.up) {
      vFwd += r.stats.accel * nitroMult * padMult * superMult * dt;
    } else if (inp.down) {
      if (vFwd > 30) {
        vFwd -= r.stats.accel * 1.45 * dt;
        r.braking = true;
      } else {
        vFwd -= r.stats.accel * 0.65 * dt;
      }
    } else {
      vFwd *= Math.pow(0.28, dt);
    }
    if (vFwd > maxSpd) vFwd += (maxSpd - vFwd) * Math.min(1, 5.5 * dt);
    if (vFwd < -180) vFwd = -180;

    // Steering scales smoothly with speed
    const steerDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    r.steerVisual += (steerDir - (r.steerVisual || 0)) * Math.min(1, 10 * dt);
    const speedFactor = Math.min(1, Math.abs(vFwd) / 140);
    const revSign = vFwd >= -5 ? 1 : -1;
    if (steerDir !== 0 && speedFactor > 0.05) {
      r.angle += steerDir * r.stats.handling * speedFactor * revSign * dt;
    }

    // Lateral grip (drift feel!)
    const gripDecay = Math.exp(-r.stats.grip * dt);
    const isDrifting = Math.abs(vLat) > 65 && Math.abs(vFwd) > 180;
    vLat *= gripDecay;

    // Drift refills Nitro & spawns tire smoke/sparks
    if (isDrifting && isRacing) {
      r.nitro = Math.min(r.stats.nitroCap, r.nitro + r.stats.nitroRegen * 1.45 * dt);
      const backX = r.x - Math.cos(r.angle) * 20;
      const backY = r.y - Math.sin(r.angle) * 20;
      skidMarks.push({ x: backX, y: backY, alpha: 0.45 });
      if (skidMarks.length > 420) skidMarks.shift();
      if (Math.random() < 0.6) {
        spawnParticle(backX, backY, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 6 + Math.random() * 5, 'rgba(226,232,240,0.65)', 0.35);
      }
      if (Math.random() < 0.45) {
        spawnParticle(backX, backY, -Math.cos(r.angle) * 70 + (Math.random() - 0.5) * 60, -Math.sin(r.angle) * 70 + (Math.random() - 0.5) * 60, 3, '#facc15', 0.2);
      }
    }

    // Reconstruct world velocity
    const nc = Math.cos(r.angle), ns = Math.sin(r.angle);
    r.vx = vFwd * nc - vLat * ns;
    r.vy = vFwd * ns + vLat * nc;

    r.x += r.vx * dt;
    r.y += r.vy * dt;

    // Forgiving bouncy barrier slide (never gets stuck!)
    const cl2 = closestTrackSample(r.x, r.y, r.lastSampleIdx);
    r.lastSampleIdx = cl2.idx;
    if (cl2.dist > wallDist) {
      const dx = r.x - cl2.sample.x;
      const dy = r.y - cl2.sample.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      r.x = cl2.sample.x + nx * wallDist;
      r.y = cl2.sample.y + ny * wallDist;
      const vn = r.vx * nx + r.vy * ny;
      if (vn > 0) {
        r.vx -= 1.35 * vn * nx;
        r.vy -= 1.35 * vn * ny;
        r.vx *= 0.88;
        r.vy *= 0.88;
        if (r.isHuman && vn > 90) sfx.bump();
      }
    }

    // Boost pads
    for (const bp of raceTrack.boostPads) {
      if (Math.hypot(r.x - bp.x, r.y - bp.y) < bp.radius + 14) {
        if (r.boostPadTimer < 0.25 && r.isHuman) sfx.boost();
        r.boostPadTimer = 0.72;
        r.nitro = Math.min(r.stats.nitroCap, r.nitro + 12);
      }
    }

    // Collect floating coins
    if (r.isHuman && isRacing) {
      for (const co of coinsLive) {
        if (co.collected) continue;
        if (Math.hypot(r.x - co.x, r.y - co.y) < 34) {
          co.collected = true;
          co.respawnAt = raceTime + 11;
          raceEarnedCoins += D.REWARDS.coinValue;
          sfx.coin();
          for (let k = 0; k < 5; k++) {
            spawnParticle(co.x, co.y, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 4, '#facc15', 0.3);
          }
        }
      }
    }

    // Checkpoints & Lap counting
    const prevT = r.trackT;
    const newT = cl2.sample.t;
    r.trackT = newT;

    if (newT > 0.20 && newT < 0.45 && r.checkpoint === 0) r.checkpoint = 1;
    else if (newT > 0.45 && newT < 0.72 && r.checkpoint === 1) r.checkpoint = 2;
    else if (newT > 0.72 && newT < 0.94 && r.checkpoint === 2) r.checkpoint = 3;

    // Crossed start/finish line forward (0.9 -> 0.05) with all checkpoints hit
    if (prevT > 0.85 && newT < 0.15 && r.checkpoint === 3 && isRacing) {
      const lapTime = raceTime - r.lapStartTime;
      r.lapStartTime = raceTime;
      if (lapTime > 4 && lapTime < r.bestLap) r.bestLap = lapTime;
      r.checkpoint = 0;
      if (r.lap >= c.laps) {
        r.finished = true;
        r.finishTime = raceTime;
        if (r.isHuman) onHumanFinished(r);
      } else {
        r.lap += 1;
        if (r.isHuman) {
          sfx.lap(r.lap === c.laps);
          showCenterBanner(r.lap === c.laps ? 'FINAL LAP!' : `LAP ${r.lap}/${c.laps}`, 1.25);
        }
      }
    }

    // Accurate continuous race progress (handles starting grid behind line t ~ 0.99)
    let effT = newT;
    if (r.lap === 1 && r.checkpoint === 0 && newT > 0.75) effT = newT - 1;
    r.progress = r.finished ? (c.laps + 10 - r.finishTime * 0.001) : ((r.lap - 1) + effT);
  }

  function resolveCarCollisions() {
    const ghostOn = save.cheats.ghost;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i], b = racers[j];
        if (ghostOn && (a.isHuman || b.isHuman)) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minDist = 36;
        if (d > 0 && d < minDist) {
          const nx = dx / d, ny = dy / d;
          const overlap = (minDist - d) * 0.5;
          a.x -= nx * overlap; a.y -= ny * overlap;
          b.x += nx * overlap; b.y += ny * overlap;
          const dvx = b.vx - a.vx, dvy = b.vy - a.vy;
          const rel = dvx * nx + dvy * ny;
          if (rel < 0) {
            const imp = -rel * 0.65;
            a.vx -= imp * nx * (1 / a.stats.bumpRes);
            a.vy -= imp * ny * (1 / a.stats.bumpRes);
            b.vx += imp * nx * (1 / b.stats.bumpRes);
            b.vy += imp * ny * (1 / b.stats.bumpRes);
            if ((a.isHuman || b.isHuman) && imp > 40) sfx.bump();
          }
        }
      }
    }
  }

  function onHumanFinished(r) {
    // End race immediately in 1P, or once all humans finish (or first finishes in 2P show banner & wait slightly)
    const humans = racers.filter(x => x.isHuman);
    if (humans.length === 1 || humans.every(h => h.finished)) {
      finishRace();
    } else {
      showCenterBanner(`${r.name.toUpperCase()} FINISHED!`, 1.4);
    }
  }

  function finishRace() {
    if (racePhase === 'finished') return;
    racePhase = 'finished';
    sfx.stopEngine();
    sfx.win();

    // Confetti burst!
    for (let i = 0; i < 110; i++) {
      confetti.push({
        x: Math.random() * window.innerWidth,
        y: -20 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 180,
        vy: 140 + Math.random() * 200,
        color: ['#facc15', '#ef4444', '#38bdf8', '#10b981', '#ec4899', '#a78bfa'][i % 6],
        r: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI
      });
    }

    const sorted = [...racers].sort((a, b) => b.progress - a.progress);
    const p1 = racers.find(x => x.playerIdx === 0);
    const p1Pos = sorted.indexOf(p1) + 1;
    const diff = D.DIFFICULTIES[save.difficulty] || D.DIFFICULTIES.easy;
    const placeBonus = Math.round((D.REWARDS.placeCoins[p1Pos - 1] || 80) * diff.coinMult);

    let lapBonus = 0;
    const prevBest = save.bestTimes[raceTrack.circuit.id] || {};
    if (p1.finishTime > 0 && (!prevBest.race || p1.finishTime < prevBest.race)) {
      prevBest.race = p1.finishTime;
      lapBonus += D.REWARDS.bestLapBonus;
    }
    if (Number.isFinite(p1.bestLap) && (!prevBest.lap || p1.bestLap < prevBest.lap)) {
      prevBest.lap = p1.bestLap;
    }
    save.bestTimes[raceTrack.circuit.id] = prevBest;

    const totalEarned = placeBonus + raceEarnedCoins + lapBonus;
    save.coins += totalEarned;
    persist();

    // Populate Results Modal
    document.getElementById('resTrophy').textContent = p1Pos === 1 ? '🏆' : (p1Pos === 2 ? '🥈' : (p1Pos === 3 ? '🥉' : '🏁'));
    document.getElementById('resHeading').textContent = save.playerMode === '2p'
      ? `${sorted[0].name.toUpperCase()} WINS!`
      : `${ordinal(p1Pos).toUpperCase()} PLACE!`;
    document.getElementById('resSub').textContent = `${raceTrack.circuit.name} • Total Time: ${formatTime(p1.finishTime || raceTime)}`;
    document.getElementById('resStandings').innerHTML = sorted.map((rc, i) => `
      <div class="standing-row ${rc.isHuman ? 'me' : ''}">
        <span>${ordinal(i + 1)} &nbsp; ${rc.name}</span>
        <span style="color:#7dd3fc;">${rc.finished ? formatTime(rc.finishTime) : `Lap ${rc.lap}/${raceTrack.circuit.laps}`}</span>
      </div>`).join('');
    document.getElementById('resRewards').innerHTML = `
      <div class="reward-box"><div class="rv">+${placeBonus}</div><div class="rl">Finish Bonus</div></div>
      <div class="reward-box"><div class="rv">+${raceEarnedCoins}</div><div class="rl">Track Coins</div></div>
      <div class="reward-box"><div class="rv">+${lapBonus}</div><div class="rl">Record Bonus</div></div>`;
    setTimeout(() => document.getElementById('resultsModal').classList.remove('hidden'), 650);
  }

  // ─── VIEWPORT RENDERER ───
  function renderViewport(camCar, vx, vy, vw, vh) {
    gctx.save();
    gctx.beginPath();
    gctx.rect(vx, vy, vw, vh);
    gctx.clip();

    const speed = Math.hypot(camCar.vx, camCar.vy);
    const zoom = Math.max(0.68, Math.min(0.95, 0.92 - (speed / 2400))) * (save.playerMode === '2p' ? 0.84 : 1.0);
    const lookX = camCar.x + camCar.vx * 0.16;
    const lookY = camCar.y + camCar.vy * 0.16;

    gctx.translate(vx + vw / 2, vy + vh / 2);
    gctx.scale(zoom, zoom);
    gctx.translate(-lookX, -lookY);

    renderTrackWorld(gctx, raceTrack, animClock);

    // Skid marks
    gctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    for (const sm of skidMarks) {
      gctx.globalAlpha = sm.alpha;
      gctx.beginPath();
      gctx.arc(sm.x, sm.y, 4.2, 0, Math.PI * 2);
      gctx.fill();
    }
    gctx.globalAlpha = 1;

    // Floating spinning coins
    for (const co of coinsLive) {
      if (co.collected) continue;
      const bob = Math.sin(animClock * 4 + co.t * 25) * 3;
      gctx.fillStyle = '#f59e0b';
      gctx.beginPath(); gctx.arc(co.x, co.y + bob, 12, 0, Math.PI * 2); gctx.fill();
      gctx.fillStyle = '#fef08a';
      gctx.beginPath(); gctx.arc(co.x - 2, co.y + bob - 2, 7.5, 0, Math.PI * 2); gctx.fill();
      gctx.fillStyle = '#92400e';
      gctx.font = '900 11px Segoe UI';
      gctx.textAlign = 'center';
      gctx.fillText('$', co.x, co.y + bob + 4);
    }

    // Particles
    for (const pt of particles) {
      gctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      gctx.fillStyle = pt.color;
      gctx.beginPath(); gctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); gctx.fill();
    }
    gctx.globalAlpha = 1;

    // Draw all cars
    for (const rc of racers) {
      drawCar(gctx, rc.x, rc.y, rc.angle, {
        body: rc.body,
        color: rc.color,
        stripe: rc.stripe,
        glow: rc.glow,
        braking: rc.braking,
        nitroOn: rc.nitroOn || rc.boostPadTimer > 0,
        headlights: raceTrack.circuit.theme.night,
        ghost: rc.isHuman && save.cheats.ghost,
        label: rc.isHuman ? (save.playerMode === '2p' ? `P${rc.playerIdx + 1}` : '') : rc.name,
        labelColor: rc.playerIdx === 0 ? '#60a5fa' : (rc.playerIdx === 1 ? '#f472b6' : '#f8fafc')
      });
    }

    gctx.restore();
  }

  function renderMiniMap(W, H) {
    const touchOn = save.playerMode !== '2p' && isTouchDevice();
    const size = save.playerMode === '2p' ? 124 : (touchOn ? 104 : 148);
    const mx = save.playerMode === '2p' ? (W - size) / 2 : 14;
    const my = touchOn ? (H - size - 104) : (H - size - 16);
    const b = raceTrack.bounds;
    const sc = Math.min((size - 22) / (b.maxX - b.minX), (size - 22) / (b.maxY - b.minY));
    const ox = mx + size / 2 - ((b.minX + b.maxX) / 2) * sc;
    const oy = my + size / 2 - ((b.minY + b.maxY) / 2) * sc;

    gctx.save();
    gctx.fillStyle = 'rgba(7, 11, 24, 0.78)';
    gctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    gctx.lineWidth = 1.8;
    roundRect(gctx, mx, my, size, size, 16);
    gctx.fill();
    gctx.stroke();

    gctx.beginPath();
    raceTrack.samples.forEach((p, i) => {
      const px = p.x * sc + ox, py = p.y * sc + oy;
      if (i === 0) gctx.moveTo(px, py); else gctx.lineTo(px, py);
    });
    gctx.closePath();
    gctx.strokeStyle = 'rgba(203,213,225,0.75)';
    gctx.lineWidth = 5;
    gctx.stroke();

    racers.forEach(rc => {
      gctx.fillStyle = rc.isHuman ? (rc.playerIdx === 0 ? '#facc15' : '#ec4899') : rc.color;
      gctx.beginPath();
      gctx.arc(rc.x * sc + ox, rc.y * sc + oy, rc.isHuman ? 5 : 3.5, 0, Math.PI * 2);
      gctx.fill();
    });
    gctx.restore();
  }

  let lastRaceTs = 0;
  function raceLoop(now) {
    if (activeScreen !== 'race') { raceRaf = null; return; }
    const dt = Math.min(0.05, (now - lastRaceTs) / 1000);
    lastRaceTs = now;
    animClock += dt;

    if (!racePaused) {
      if (racePhase === 'countdown') {
        countdownTimer -= dt;
        const ci = Math.ceil(countdownTimer);
        if (ci < lastCountInt && ci >= 1) {
          lastCountInt = ci;
          sfx.countdown(false);
          showCenterBanner(String(ci), 0.85);
        }
        if (countdownTimer <= 0) {
          racePhase = 'racing';
          sfx.countdown(true);
          showCenterBanner('GO!', 0.8);
        }
      } else if (racePhase === 'racing') {
        raceTime += dt;
        // Respawn collected coins
        for (const co of coinsLive) {
          if (co.collected && raceTime >= co.respawnAt) co.collected = false;
        }
      }

      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) document.getElementById('centerBanner').classList.add('hidden');
      }

      // Physics updates
      racers.forEach(r => updateRacer(r, dt));
      if (racePhase === 'racing') resolveCarCollisions();

      // Particles & confetti
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
        if (pt.life <= 0) particles.splice(i, 1);
      }
      for (const cf of confetti) {
        cf.x += cf.vx * dt; cf.y += cf.vy * dt; cf.rot += 5 * dt;
      }

      // Engine audio
      const leadP1 = racers.find(x => x.playerIdx === 0);
      if (leadP1 && racePhase === 'racing') {
        const spdRatio = Math.hypot(leadP1.vx, leadP1.vy) / leadP1.stats.maxSpeed;
        sfx.updateEngine(spdRatio, leadP1.nitroOn || leadP1.boostPadTimer > 0);
      } else {
        sfx.updateEngine(0.08, false);
      }
    }

    // Render frame
    const W = window.innerWidth, H = window.innerHeight;
    gctx.clearRect(0, 0, W, H);
    const useChase = save.cameraMode === 'chase' && window.CHASE_3D;
    const drawOneView = (camCar, vx, vy, vw, vh, isSplit) => {
      if (useChase) {
        window.CHASE_3D.renderChaseViewport(gctx, {
          camCar, trackObj: raceTrack, racers, coinsLive, particles,
          vx, vy, vw, vh, animTime: animClock, isSplit,
          cheats: save.cheats, steerVisual: camCar.steerVisual || 0,
          closestFn: closestTrackSample
        });
      } else {
        renderViewport(camCar, vx, vy, vw, vh);
      }
    };
    if (save.playerMode === '2p') {
      const p1 = racers.find(x => x.playerIdx === 0);
      const p2 = racers.find(x => x.playerIdx === 1);
      drawOneView(p1, 0, 0, W / 2, H, true);
      drawOneView(p2, W / 2, 0, W / 2, H, true);
      gctx.fillStyle = '#0f172a';
      gctx.fillRect(W / 2 - 2, 0, 4, H);
      gctx.fillStyle = '#38bdf8';
      gctx.fillRect(W / 2 - 1, 0, 2, H);
    } else {
      drawOneView(racers[0], 0, 0, W, H, false);
    }
    renderMiniMap(W, H);

    // Confetti overlay
    if (confetti.length) {
      gctx.save();
      for (const cf of confetti) {
        gctx.save();
        gctx.translate(cf.x, cf.y);
        gctx.rotate(cf.rot);
        gctx.fillStyle = cf.color;
        gctx.fillRect(-cf.r, -cf.r * 0.5, cf.r * 2, cf.r);
        gctx.restore();
      }
      gctx.restore();
    }

    // Update HUD numbers
    const sorted = [...racers].sort((a, b) => b.progress - a.progress);
    const p1 = racers.find(x => x.playerIdx === 0);
    if (p1) {
      const p1Pos = sorted.indexOf(p1) + 1;
      const kmh = Math.round(Math.hypot(p1.vx, p1.vy) * 0.36);
      const nPct = save.cheats.infNitro ? 100 : Math.round((p1.nitro / p1.stats.nitroCap) * 100);
      if (save.playerMode === '1p') {
        document.getElementById('h1Pos').textContent = ordinal(p1Pos);
        document.getElementById('h1Lap').textContent = `${p1.lap}/${raceTrack.circuit.laps}`;
        document.getElementById('h1Time').textContent = formatTime(raceTime);
        document.getElementById('h1Coins').textContent = `+${raceEarnedCoins}`;
        document.getElementById('h1Speed').textContent = kmh;
        document.getElementById('h1NitroTxt').textContent = save.cheats.infNitro ? '∞' : `${nPct}%`;
        document.getElementById('h1NitroFill').style.width = `${nPct}%`;
      } else {
        const p2 = racers.find(x => x.playerIdx === 1);
        const p2Pos = sorted.indexOf(p2) + 1;
        const kmh2 = Math.round(Math.hypot(p2.vx, p2.vy) * 0.36);
        const nPct2 = save.cheats.infNitro ? 100 : Math.round((p2.nitro / p2.stats.nitroCap) * 100);
        document.getElementById('h2P1Pos').textContent = ordinal(p1Pos);
        document.getElementById('h2P1Lap').textContent = `L${p1.lap}/${raceTrack.circuit.laps}`;
        document.getElementById('h2P1Spd').textContent = `${kmh} km/h`;
        document.getElementById('h2P1Nitro').style.width = `${nPct}%`;
        document.getElementById('h2P2Pos').textContent = ordinal(p2Pos);
        document.getElementById('h2P2Lap').textContent = `L${p2.lap}/${raceTrack.circuit.laps}`;
        document.getElementById('h2P2Spd').textContent = `${kmh2} km/h`;
        document.getElementById('h2P2Nitro').style.width = `${nPct2}%`;
      }
    }

    raceRaf = requestAnimationFrame(raceLoop);
  }

  // ─── WIRE TITLE & NAV BUTTONS ───
  document.getElementById('btnMode1P').addEventListener('click', () => { save.playerMode = '1p'; persist(); syncModePills(); });
  document.getElementById('btnMode2P').addEventListener('click', () => { save.playerMode = '2p'; persist(); syncModePills(); });
  document.getElementById('btnCamChase').addEventListener('click', () => { save.cameraMode = 'chase'; persist(); syncModePills(); });
  document.getElementById('btnCamTop').addEventListener('click', () => { save.cameraMode = 'top'; persist(); syncModePills(); });
  document.querySelectorAll('.diff-pill').forEach(btn => {
    btn.addEventListener('click', () => { save.difficulty = btn.dataset.diff; persist(); syncModePills(); });
  });
  document.getElementById('btnQuickRace').addEventListener('click', startRace);
  document.getElementById('btnOpenGarage').addEventListener('click', () => showScreen('garage'));
  document.getElementById('btnOpenTracks').addEventListener('click', () => showScreen('tracks'));
  document.getElementById('btnStartSelectedRace').addEventListener('click', startRace);
  document.getElementById('btnCheats').addEventListener('click', openCheatModal);
  document.getElementById('btnMute').addEventListener('click', toggleMute);

  // PWA Install Prompt & Offline Service Worker
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredInstall = e;
    const b = document.getElementById('btnInstallApp');
    if (b) b.classList.remove('hidden');
  });
  const installBtn = document.getElementById('btnInstallApp');
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      await deferredInstall.userChoice.catch(() => {});
      deferredInstall = null;
      installBtn.classList.add('hidden');
    });
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  // Boot!
  showScreen('title');
})();
