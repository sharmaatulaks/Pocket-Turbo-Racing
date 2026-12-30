/* Pocket Turbo Racing — Behind-the-Car Pseudo-3D Chase Renderer (NFS / OutRun style) */
(function (root) {
  'use strict';

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSkyAndHorizon(ctx, vx, vy, vw, vh, horizonY, th, panAngle, animTime) {
    const skyH = Math.max(20, horizonY - vy + 6);
    const skyGrad = ctx.createLinearGradient(0, vy, 0, horizonY);
    if (th.id === 'coast') {
      skyGrad.addColorStop(0, '#0284c7');
      skyGrad.addColorStop(0.55, '#38bdf8');
      skyGrad.addColorStop(1, '#bae6fd');
    } else if (th.id === 'city') {
      skyGrad.addColorStop(0, '#050816');
      skyGrad.addColorStop(0.6, '#17153b');
      skyGrad.addColorStop(1, '#2e1065');
    } else {
      skyGrad.addColorStop(0, '#431407');
      skyGrad.addColorStop(0.5, '#c2410c');
      skyGrad.addColorStop(1, '#fbbf24');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(vx, vy, vw, skyH);

    // Parallax offset from track direction
    const para = ((panAngle / (Math.PI * 2)) % 1 + 1) % 1;

    if (th.id === 'coast') {
      // Glowing tropical sun
      const sunX = vx + ((0.72 - para * 0.4 + 1) % 1) * vw;
      const sunY = vy + skyH * 0.34;
      const sg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 92);
      sg.addColorStop(0, '#fef9c3');
      sg.addColorStop(0.35, 'rgba(253,224,71,0.55)');
      sg.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(sunX, sunY, 92, 0, Math.PI * 2); ctx.fill();

      // Fluffy clouds
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      for (let i = 0; i < 6; i++) {
        const cx = vx + (((i * 0.21 + animTime * 0.008 - para * 0.6) % 1.3 + 1.3) % 1.3 - 0.15) * vw;
        const cy = vy + skyH * (0.2 + (i % 3) * 0.15);
        const r = 18 + (i % 2) * 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy - 5, r * 0.85, 0, Math.PI * 2);
        ctx.arc(cx + r * 1.7, cy + 2, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant turquoise ocean strip
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(vx, horizonY - 14, vw, 18);
      // Distant green island silhouettes
      ctx.fillStyle = '#0f766e';
      for (let i = 0; i < 5; i++) {
        const ix = vx + (((i * 0.28 - para * 1.0) % 1.4 + 1.4) % 1.4 - 0.2) * vw;
        ctx.beginPath();
        ctx.moveTo(ix - 80, horizonY - 12);
        ctx.quadraticCurveTo(ix, horizonY - 38 - (i % 2) * 16, ix + 90, horizonY - 12);
        ctx.fill();
      }
    } else if (th.id === 'city') {
      // Stars
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 36; i++) {
        const sx = vx + (((i * 0.371 - para * 0.3) % 1 + 1) % 1) * vw;
        const sy = vy + ((i * 0.193) % 0.68) * skyH;
        const twinkle = 1 + (i % 2) * (Math.sin(animTime * 3 + i) * 0.5 + 0.5);
        ctx.fillRect(sx, sy, twinkle, twinkle);
      }
      // Moon glow
      const mx = vx + ((0.22 - para * 0.25 + 1) % 1) * vw;
      const my = vy + skyH * 0.26;
      const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 60);
      mg.addColorStop(0, '#f8fafc');
      mg.addColorStop(0.3, 'rgba(199,210,254,0.35)');
      mg.addColorStop(1, 'rgba(199,210,254,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, 60, 0, Math.PI * 2); ctx.fill();

      // Parallax Neon Skyline
      const bCount = 24;
      const stepW = (vw + 160) / bCount;
      for (let i = 0; i < bCount; i++) {
        const bx = vx - 80 + (((i / bCount - para * 1.2) % 1 + 1) % 1) * (vw + 160);
        const bh = 38 + ((i * 53) % 92);
        const bw = stepW * 0.88;
        ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#1e1b4b';
        ctx.fillRect(bx, horizonY - bh, bw, bh + 4);
        // Roof neon trim
        ctx.fillStyle = i % 3 === 0 ? '#38bdf8' : (i % 3 === 1 ? '#ec4899' : '#facc15');
        ctx.fillRect(bx, horizonY - bh, bw, 2.2);
        // Tiny lit windows
        ctx.fillStyle = 'rgba(254,240,138,0.55)';
        for (let wy = horizonY - bh + 9; wy < horizonY - 6; wy += 12) {
          for (let wx = bx + 5; wx < bx + bw - 6; wx += 9) {
            if (((Math.floor(wx) + Math.floor(wy) + i) % 3) === 0) ctx.fillRect(wx, wy, 3.5, 5);
          }
        }
      }
    } else {
      // Mountain Canyon sunset sun & red-rock mesas
      const sunX = vx + ((0.5 - para * 0.35 + 1) % 1) * vw;
      const sunY = horizonY - 16;
      const sg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 115);
      sg.addColorStop(0, '#fef08a');
      sg.addColorStop(0.4, 'rgba(251,146,60,0.55)');
      sg.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(sunX, sunY, 115, 0, Math.PI * 2); ctx.fill();

      // Back mountain range
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(vx, horizonY + 4);
      for (let i = 0; i <= 14; i++) {
        const mx = vx + (i / 14) * vw;
        const ridge = 36 + Math.abs(Math.sin((i + para * 10) * 1.15)) * 78;
        ctx.lineTo(mx, horizonY - ridge);
      }
      ctx.lineTo(vx + vw, horizonY + 4);
      ctx.closePath();
      ctx.fill();

      // Closer canyon mesa silhouettes
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.moveTo(vx, horizonY + 4);
      for (let i = 0; i <= 10; i++) {
        const mx = vx + (i / 10) * vw;
        const ridge = 14 + Math.abs(Math.cos((i + para * 16) * 0.9)) * 42;
        ctx.lineTo(mx, horizonY - ridge);
      }
      ctx.lineTo(vx + vw, horizonY + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Fill ground below horizon
    ctx.fillStyle = th.ground;
    ctx.fillRect(vx, horizonY, vw, vh - (horizonY - vy));
  }

  function drawQuad(ctx, x1, y1, w1, x2, y2, w2, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1 - w1, y1);
    ctx.lineTo(x1 + w1, y1);
    ctx.lineTo(x2 + w2, y2);
    ctx.lineTo(x2 - w2, y2);
    ctx.closePath();
    ctx.fill();
  }

  // Draws any car from REAR 3rd-person chase perspective!
  function drawCarRear3D(ctx, cx, bottomY, width, opts) {
    const body = opts.body || 'hatch';
    const color = opts.color || '#2563eb';
    const stripe = opts.stripe || '#ffffff';
    const glow = opts.glow || null;
    const braking = Boolean(opts.braking);
    const nitroOn = Boolean(opts.nitroOn);
    const ghost = Boolean(opts.ghost);
    const steer = opts.steer || 0; // -1 left, +1 right
    const label = opts.label || '';
    const isPlayer = Boolean(opts.isPlayer);

    const w = width;
    const h = w * (body === 'rally' ? 0.64 : (body === 'hyper' ? 0.44 : (body === 'muscle' ? 0.50 : 0.52)));
    const x = cx;
    const y = bottomY;

    ctx.save();
    ctx.translate(x, y);
    // Subtle cornering body lean!
    ctx.rotate(steer * (isPlayer ? 0.055 : 0.03));
    if (ghost) ctx.globalAlpha = 0.62;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.04, w * 0.58, h * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neon underglow reflection on road
    if (glow) {
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = w * 0.25;
      ctx.fillStyle = glow;
      ctx.globalAlpha = ghost ? 0.25 : 0.55;
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.06, w * 0.52, h * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Rear tires (wide arcade stance)
    const wheelW = w * 0.17;
    const wheelH = h * 0.34;
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, -w * 0.51, -wheelH * 0.85, wheelW, wheelH, w * 0.04);
    ctx.fill();
    roundRect(ctx, w * 0.51 - wheelW, -wheelH * 0.85, wheelW, wheelH, w * 0.04);
    ctx.fill();

    // Lower bumper & main rear body
    const bodyBot = -h * 0.12;
    const bodyH = h * 0.52;
    ctx.fillStyle = color;
    roundRect(ctx, -w * 0.48, bodyBot - bodyH, w * 0.96, bodyH, w * 0.09);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = Math.max(1, w * 0.015);
    ctx.stroke();

    // Rear dark diffuser
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, -w * 0.38, bodyBot - h * 0.17, w * 0.76, h * 0.17, w * 0.04);
    ctx.fill();

    // Exhaust pipes
    const exY = bodyBot - h * 0.09;
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.arc(-w * 0.24, exY, w * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.24, exY, w * 0.045, 0, Math.PI * 2); ctx.fill();

    // Big blue/orange Nitro flames shooting backward!
    if (nitroOn) {
      [-w * 0.24, w * 0.24].forEach(ex => {
        const fl = w * (0.24 + Math.random() * 0.18);
        const fg = ctx.createRadialGradient(ex, exY, 2, ex, exY, fl * 0.65);
        fg.addColorStop(0, '#ffffff');
        fg.addColorStop(0.32, '#38bdf8');
        fg.addColorStop(0.68, '#f97316');
        fg.addColorStop(1, 'rgba(249,115,22,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(ex, exY + fl * 0.14, fl * 0.56, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Cabin / greenhouse trapezoid
    const cabTopY = bodyBot - bodyH - h * (body === 'rally' ? 0.44 : (body === 'hyper' ? 0.28 : 0.36));
    const cabTopHalf = w * (body === 'rally' ? 0.38 : (body === 'hyper' ? 0.29 : 0.33));
    const cabBotHalf = w * 0.43;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-cabBotHalf, bodyBot - bodyH + 2);
    ctx.lineTo(-cabTopHalf, cabTopY);
    ctx.lineTo(cabTopHalf, cabTopY);
    ctx.lineTo(cabBotHalf, bodyBot - bodyH + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.stroke();

    // Dark rear windshield
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(-cabBotHalf * 0.82, bodyBot - bodyH - h * 0.04);
    ctx.lineTo(-cabTopHalf * 0.82, cabTopY + h * 0.06);
    ctx.lineTo(cabTopHalf * 0.82, cabTopY + h * 0.06);
    ctx.lineTo(cabBotHalf * 0.82, bodyBot - bodyH - h * 0.04);
    ctx.closePath();
    ctx.fill();
    // Subtle sky sheen on glass
    ctx.fillStyle = 'rgba(186,230,253,0.22)';
    ctx.beginPath();
    ctx.moveTo(-cabTopHalf * 0.65, cabTopY + h * 0.07);
    ctx.lineTo(cabTopHalf * 0.15, cabTopY + h * 0.07);
    ctx.lineTo(-cabBotHalf * 0.25, bodyBot - bodyH - h * 0.06);
    ctx.lineTo(-cabBotHalf * 0.65, bodyBot - bodyH - h * 0.06);
    ctx.closePath();
    ctx.fill();

    // Racing stripes on rear bumper & roof
    ctx.fillStyle = stripe;
    if (body === 'muscle') {
      ctx.fillRect(-w * 0.09, bodyBot - bodyH, w * 0.065, bodyH * 0.62);
      ctx.fillRect(w * 0.025, bodyBot - bodyH, w * 0.065, bodyH * 0.62);
    } else {
      ctx.fillRect(-w * 0.04, bodyBot - bodyH, w * 0.08, bodyH * 0.52);
    }

    // Rear license plate
    if (w >= 46) {
      ctx.fillStyle = '#fef08a';
      roundRect(ctx, -w * 0.12, bodyBot - h * 0.34, w * 0.24, h * 0.14, w * 0.02);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${Math.max(7, Math.round(w * 0.065))}px Segoe UI, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPlayer ? 'AKS' : 'AI', 0, bodyBot - h * 0.27);
    }

    // Taillights (glow bright when braking!)
    const tlY = bodyBot - h * 0.38;
    const tlW = w * 0.20;
    const tlH = h * 0.13;
    ctx.save();
    ctx.fillStyle = braking ? '#ff1744' : '#dc2626';
    if (braking) {
      ctx.shadowColor = '#ff1744';
      ctx.shadowBlur = w * 0.22;
    }
    roundRect(ctx, -w * 0.44, tlY, tlW, tlH, w * 0.03);
    ctx.fill();
    roundRect(ctx, w * 0.44 - tlW, tlY, tlW, tlH, w * 0.03);
    ctx.fill();
    ctx.fillStyle = braking ? '#fecdd3' : '#fca5a5';
    ctx.fillRect(-w * 0.41, tlY + tlH * 0.3, tlW * 0.6, tlH * 0.35);
    ctx.fillRect(w * 0.44 - tlW + tlW * 0.25, tlY + tlH * 0.3, tlW * 0.6, tlH * 0.35);
    ctx.restore();

    // Spoiler wing (Coupe / Hyper / Muscle)
    if (body === 'hyper' || body === 'coupe' || body === 'muscle') {
      const spY = bodyBot - bodyH - h * (body === 'hyper' ? 0.16 : 0.10);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-w * 0.28, spY, w * 0.06, h * 0.16);
      ctx.fillRect(w * 0.22, spY, w * 0.06, h * 0.16);
      roundRect(ctx, -w * 0.50, spY - h * 0.055, w * 1.0, h * 0.09, w * 0.03);
      ctx.fill();
      ctx.strokeStyle = glow || stripe;
      ctx.lineWidth = Math.max(1, w * 0.014);
      ctx.stroke();
    }

    // Rally roof rack & spare tire
    if (body === 'rally') {
      ctx.fillStyle = '#334155';
      roundRect(ctx, -w * 0.28, cabTopY - h * 0.11, w * 0.56, h * 0.11, w * 0.03);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(0, bodyBot - h * 0.29, w * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(0, bodyBot - h * 0.29, w * 0.055, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();

    // Rival / P2 floating name badge
    if (label && w >= 24) {
      ctx.save();
      ctx.font = `800 ${Math.max(9, Math.min(13, Math.round(w * 0.18)))}px Segoe UI, sans-serif`;
      const tw = ctx.measureText(label).width;
      const by = y - h - 18;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      roundRect(ctx, cx - tw / 2 - 5, by - 7, tw + 10, 15, 6);
      ctx.fill();
      ctx.fillStyle = opts.labelColor || '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, by + 0.5);
      ctx.restore();
    }
  }

  function drawRoadsideProp3D(ctx, px, py, roadHalfW, propType, tint, isLight) {
    const sz = Math.max(4, Math.min(220, roadHalfW * 0.62));
    if (sz < 5) return;
    ctx.save();
    ctx.translate(px, py);

    if (isLight) {
      // Glowing streetlamp
      const poleH = sz * 0.11 * 12;
      ctx.fillStyle = '#475569';
      ctx.fillRect(-sz * 0.025, -poleH, sz * 0.05, poleH);
      const gg = ctx.createRadialGradient(0, -poleH, 2, 0, -poleH, sz * 0.45);
      gg.addColorStop(0, '#fef08a');
      gg.addColorStop(0.35, 'rgba(254,240,138,0.42)');
      gg.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, -poleH, sz * 0.45, 0, Math.PI * 2); ctx.fill();
    } else if (propType === 'palm') {
      const trunkH = sz * 1.15;
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(2, sz * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(sz * 0.14, -trunkH * 0.5, sz * 0.05, -trunkH);
      ctx.stroke();
      const topX = sz * 0.05, topY = -trunkH;
      const leafCol = ['#15803d', '#16a34a', '#0f766e', '#22c55e'][tint % 4];
      ctx.fillStyle = leafCol;
      for (let k = -2; k <= 2; k++) {
        ctx.save();
        ctx.translate(topX, topY);
        ctx.rotate(k * 0.58 + (k === 0 ? 0.15 : 0));
        ctx.beginPath();
        ctx.ellipse(0, -sz * 0.28, sz * 0.11, sz * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (propType === 'pine') {
      ctx.fillStyle = '#5c2d0e';
      ctx.fillRect(-sz * 0.07, -sz * 0.32, sz * 0.14, sz * 0.32);
      const col = ['#14532d', '#166534', '#3f6212', '#15803d'][tint % 4];
      for (let tier = 0; tier < 3; tier++) {
        ctx.fillStyle = tier === 2 ? '#22c55e' : col;
        const tw = sz * (0.44 - tier * 0.1);
        const by = -sz * (0.28 + tier * 0.34);
        ctx.beginPath();
        ctx.moveTo(-tw, by);
        ctx.lineTo(0, by - sz * 0.45);
        ctx.lineTo(tw, by);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // City Neon skyscraper
      const bw = sz * (0.65 + (tint % 2) * 0.25);
      const bh = sz * (1.25 + (tint % 3) * 0.45);
      ctx.fillStyle = ['#0f172a', '#1e293b', '#1e1b4b', '#172554'][tint % 4];
      ctx.fillRect(-bw / 2, -bh, bw, bh);
      ctx.strokeStyle = ['#38bdf8', '#ec4899', '#a78bfa', '#facc15'][tint % 4];
      ctx.lineWidth = Math.max(1, sz * 0.025);
      ctx.strokeRect(-bw / 2, -bh, bw, bh);
      if (bw > 18) {
        ctx.fillStyle = 'rgba(254,240,138,0.65)';
        const step = Math.max(6, bw / 5);
        for (let wy = -bh + step; wy < -step; wy += step * 1.15) {
          for (let wx = -bw / 2 + step * 0.45; wx < bw / 2 - step * 0.55; wx += step) {
            if (((Math.floor(wx) + Math.floor(wy) + tint) % 2) === 0) {
              ctx.fillRect(wx, wy, step * 0.45, step * 0.5);
            }
          }
        }
      }
    }
    ctx.restore();
  }

  function renderChaseViewport(ctx, opts) {
    const {
      camCar, trackObj, racers, coinsLive, particles,
      vx, vy, vw, vh, animTime, isSplit, cheats, steerVisual, closestFn
    } = opts;

    const c = trackObj.circuit;
    const th = c.theme;
    const totalLen = trackObj.totalLength;
    const cl = closestFn(camCar.x, camCar.y, camCar.lastSampleIdx);
    const baseS = cl.sample.s;
    const roadHalf = Math.max(1, c.roadHalfWidth);
    const playerLatFrac = Math.max(-1.45, Math.min(1.45,
      ((camCar.x - cl.sample.x) * cl.sample.nx + (camCar.y - cl.sample.y) * cl.sample.ny) / roadHalf
    ));
    const headingErr = normalizeAngle(camCar.angle - cl.sample.angle);

    ctx.save();
    ctx.beginPath();
    ctx.rect(vx, vy, vw, vh);
    ctx.clip();

    // Normalized OutRun/NFS perspective camera:
    // At i = 0 (z = zNear), road lands EXACTLY at bottom of viewport (vy + vh)
    // with exact full width = 68% of screen (1P) or 82% of viewport (2P split).
    const horizonY = vy + vh * (isSplit ? 0.38 : 0.40);
    const groundH = (vy + vh) - horizonY;
    const rwBottom = vw * (isSplit ? 0.41 : 0.34);
    const zNear = 200;
    const segLen = 22;
    const drawCount = 92; // ~2024px lookahead ahead of camera
    const playerBottomY = vy + vh - (isSplit ? 24 : 30);
    const curSpeed = Math.hypot(camCar.vx, camCar.vy);
    const boostZoom = (camCar.nitroOn || camCar.boostPadTimer > 0) ? 0.94 : 1.0;

    drawSkyAndHorizon(ctx, vx, vy, vw, vh, horizonY, th, cl.sample.angle, animTime);

    // Build projected road slices (near -> far)
    const slices = [];
    let curveX = 0;
    let dx = 0;

    for (let i = 0; i <= drawCount; i++) {
      const z = zNear + i * segLen;
      const pRatio = (zNear / z) * boostZoom; // 1.0 at bottom of screen -> ~0.09 at horizon
      const sWorld = baseS + i * segLen;
      const sp0 = trackObj.sampleAtT(sWorld / totalLen);
      const sp1 = trackObj.sampleAtT((sWorld + segLen) / totalLen);
      const dTheta = normalizeAngle(sp1.angle - sp0.angle);
      const elev = th.id === 'canyon'
        ? Math.sin(sWorld * 0.0042) * 0.14
        : (th.id === 'coast' ? Math.sin(sWorld * 0.0028) * 0.05 : 0);

      const rw = rwBottom * pRatio;
      const sx = vx + vw / 2 - playerLatFrac * rw + curveX - headingErr * vw * 0.22 * Math.min(1, i / 18);
      const sy = horizonY + groundH * pRatio * (1 - elev);

      slices.push({
        i, z, pRatio, sWorld, sp: sp0, sx, sy, rw,
        t: sp0.t,
        stripeIdx: Math.floor(sWorld / 66) % 2
      });

      // Accumulate smooth highway curve into distance
      dx += dTheta * (vw * 0.0048);
      curveX += dx;
    }

    // Collect dynamic road objects (boost pads, coins, rival cars) keyed to slice index
    const itemsBySlice = new Map();
    const pushItem = (idx, item) => {
      const ci = Math.max(2, Math.min(drawCount, Math.round(idx)));
      if (!itemsBySlice.has(ci)) itemsBySlice.set(ci, []);
      itemsBySlice.get(ci).push(item);
    };

    const forwardDistOf = objT => {
      let ds = (objT * totalLen - baseS) % totalLen;
      if (ds < -totalLen / 2) ds += totalLen;
      if (ds > totalLen / 2) ds -= totalLen;
      return ds;
    };

    // Boost pads
    for (const bp of trackObj.boostPads) {
      const ds = forwardDistOf(bp.t);
      if (ds > 20 && ds < drawCount * segLen) {
        const idx = ds / segLen;
        const sp = trackObj.sampleAtT(bp.t);
        const latFrac = ((bp.x - sp.x) * sp.nx + (bp.y - sp.y) * sp.ny) / roadHalf;
        pushItem(idx, { kind: 'boost', latFrac });
      }
    }

    // Coins
    for (const co of coinsLive) {
      if (co.collected) continue;
      const ds = forwardDistOf(co.t);
      if (ds > 30 && ds < drawCount * segLen) {
        const idx = ds / segLen;
        const sp = trackObj.sampleAtT(co.t);
        const latFrac = ((co.x - sp.x) * sp.nx + (co.y - sp.y) * sp.ny) / roadHalf;
        pushItem(idx, { kind: 'coin', latFrac, t: co.t });
      }
    }

    // Other racers (AI + rival human in 2P) — strictly AHEAD of the player bumper!
    for (const rc of racers) {
      if (rc === camCar) continue;
      const ds = forwardDistOf(rc.trackT);
      if (ds > 55 && ds < drawCount * segLen) {
        const idx = ds / segLen;
        const sp = trackObj.sampleAtT(rc.trackT);
        const latFrac = ((rc.x - sp.x) * sp.nx + (rc.y - sp.y) * sp.ny) / roadHalf;
        pushItem(idx, { kind: 'car', latFrac, racer: rc });
      }
    }

    // Draw back-to-front (far -> near)
    for (let i = drawCount - 1; i >= 0; i--) {
      const a = slices[i];
      const b = slices[i + 1];
      if (b.sy < horizonY - 2 && a.sy < horizonY - 2) continue;

      const alt = a.stripeIdx === 0;
      const isBridge = th.bridgeRange && a.t >= th.bridgeRange[0] && a.t <= th.bridgeRange[1];

      // Full-width ground band
      ctx.fillStyle = isBridge ? '#0284c7' : (alt ? th.ground : th.groundAlt);
      ctx.fillRect(vx, Math.min(a.sy, b.sy) - 1, vw, Math.abs(a.sy - b.sy) + 2.5);

      // Shoulder rim
      drawQuad(ctx, a.sx, a.sy, a.rw * 1.24, b.sx, b.sy, b.rw * 1.24, isBridge ? '#451a03' : th.shoulder);
      // Curbs
      drawQuad(ctx, a.sx, a.sy, a.rw * 1.10, b.sx, b.sy, b.rw * 1.10, alt ? th.curbA : th.curbB);
      // Asphalt road (or wooden bridge planks!)
      const roadCol = isBridge
        ? (alt ? '#92400e' : '#78350f')
        : (alt ? th.road : (th.night ? '#263244' : '#434b5c'));
      drawQuad(ctx, a.sx, a.sy, a.rw, b.sx, b.sy, b.rw, roadCol);

      // Start/finish checkered line
      if (a.t < 0.012 || a.t > 0.992) {
        const sqCount = 10;
        for (let sq = 0; sq < sqCount; sq++) {
          const f0 = -1 + (sq / sqCount) * 2;
          const f1 = -1 + ((sq + 1) / sqCount) * 2;
          ctx.fillStyle = (sq + (alt ? 0 : 1)) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.beginPath();
          ctx.moveTo(a.sx + a.rw * f0, a.sy);
          ctx.lineTo(a.sx + a.rw * f1, a.sy);
          ctx.lineTo(b.sx + b.rw * f1, b.sy);
          ctx.lineTo(b.sx + b.rw * f0, b.sy);
          ctx.closePath();
          ctx.fill();
        }
      } else if (alt) {
        // Dashed center lane line
        drawQuad(ctx, a.sx, a.sy, Math.max(1.2, a.rw * 0.025), b.sx, b.sy, Math.max(1, b.rw * 0.025), th.laneDash);
      }

      // Bridge railings
      if (isBridge) {
        drawQuad(ctx, a.sx - a.rw * 1.07, a.sy - a.rw * 0.12, Math.max(2, a.rw * 0.045), b.sx - b.rw * 1.07, b.sy - b.rw * 0.12, Math.max(1.5, b.rw * 0.045), '#d97706');
        drawQuad(ctx, a.sx + a.rw * 1.07, a.sy - a.rw * 0.12, Math.max(2, a.rw * 0.045), b.sx + b.rw * 1.07, b.sy - b.rw * 0.12, Math.max(1.5, b.rw * 0.045), '#d97706');
      }

      // Repeating roadside scenery (synced to world sWorld so it scrolls cleanly!)
      const segWorld = Math.floor(a.sWorld / 160);
      const prevSegWorld = Math.floor(b.sWorld / 160);
      if (segWorld !== prevSegWorld && !isBridge) {
        const side = (segWorld % 2 === 0) ? -1 : 1;
        const propX = a.sx + side * a.rw * (th.propType === 'building' ? 1.72 : 1.50);
        drawRoadsideProp3D(ctx, propX, a.sy, a.rw, th.propType, Math.abs(segWorld), th.night && (segWorld % 3 === 0));
        if (segWorld % 2 === 0) {
          const oppX = a.sx - side * a.rw * 1.56;
          drawRoadsideProp3D(ctx, oppX, a.sy, a.rw, th.propType, Math.abs(segWorld + 2), th.night);
        }
      }

      // Draw objects sitting on this slice (strictly proportional to road half-width!)
      const list = itemsBySlice.get(i);
      if (list) {
        for (const it of list) {
          const ox = a.sx + it.latFrac * a.rw;
          if (it.kind === 'boost') {
            const bw = Math.max(5, a.rw * 0.22);
            const pulse = ((animTime * 5) % 1);
            ctx.fillStyle = pulse > 0.5 ? '#facc15' : '#38bdf8';
            ctx.beginPath();
            ctx.moveTo(ox - bw, a.sy);
            ctx.lineTo(ox, a.sy - bw * 0.58);
            ctx.lineTo(ox + bw, a.sy);
            ctx.lineTo(ox + bw * 0.45, a.sy);
            ctx.lineTo(ox, a.sy - bw * 0.25);
            ctx.lineTo(ox - bw * 0.45, a.sy);
            ctx.closePath();
            ctx.fill();
          } else if (it.kind === 'coin') {
            // Coin diameter = ~13% of half-road (~6.5% of full road width!)
            const cr = Math.max(2.5, Math.min(20, a.rw * 0.062));
            const bob = Math.sin(animTime * 5 + it.t * 25) * cr * 0.25;
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath(); ctx.arc(ox, a.sy - cr * 1.5 + bob, cr, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#fef08a';
            ctx.beginPath(); ctx.arc(ox - cr * 0.15, a.sy - cr * 1.65 + bob, cr * 0.62, 0, Math.PI * 2); ctx.fill();
            if (cr >= 7) {
              ctx.fillStyle = '#92400e';
              ctx.font = `900 ${Math.round(cr * 1.05)}px Segoe UI, sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('$', ox, a.sy - cr * 1.48 + bob);
            }
          } else if (it.kind === 'car') {
            // Rival car width = 46% of half-road = 23% of FULL road width (4 cars fit side-by-side!)
            const cw = Math.max(8, Math.min(rwBottom * 0.46, a.rw * 0.46));
            drawCarRear3D(ctx, ox, a.sy, cw, {
              body: it.racer.body,
              color: it.racer.color,
              stripe: it.racer.stripe,
              glow: it.racer.glow,
              braking: it.racer.braking,
              nitroOn: it.racer.nitroOn || it.racer.boostPadTimer > 0,
              ghost: it.racer.isHuman && cheats.ghost,
              label: it.racer.isHuman ? `P${it.racer.playerIdx + 1}` : it.racer.name,
              labelColor: it.racer.playerIdx === 0 ? '#60a5fa' : (it.racer.playerIdx === 1 ? '#f472b6' : '#fff')
            });
          }
        }
      }
    }

    // Subtle high-speed anime/NFS motion lines around screen edges when fast or boosting!
    const speedRatio = curSpeed / Math.max(1, camCar.stats.maxSpeed);
    if (speedRatio > 0.85 || camCar.nitroOn || camCar.boostPadTimer > 0) {
      ctx.save();
      const alpha = (camCar.nitroOn || camCar.boostPadTimer > 0) ? 0.36 : Math.min(0.22, (speedRatio - 0.85) * 0.7);
      ctx.strokeStyle = camCar.nitroOn ? `rgba(56,189,248,${alpha})` : `rgba(255,255,255,${alpha})`;
      ctx.lineWidth = 2.5;
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 + (animTime * 9 % 1) * 0.4;
        const r0 = Math.min(vw, vh) * 0.38;
        const r1 = Math.max(vw, vh) * 0.65;
        ctx.beginPath();
        ctx.moveTo(vx + vw / 2 + Math.cos(ang) * r0, vy + vh * 0.5 + Math.sin(ang) * r0);
        ctx.lineTo(vx + vw / 2 + Math.cos(ang) * r1, vy + vh * 0.5 + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Player Car in crisp Rear Chase View — matches exact same 46% half-road ratio!
    const playerW = Math.max(115, Math.min(205, rwBottom * 0.46));
    const bounce = (speedRatio > 0.2 ? Math.sin(animTime * 28) * 1.4 : 0) + (camCar.nitroOn ? (Math.random() - 0.5) * 2.4 : 0);
    const px = vx + vw / 2 + steerVisual * 10;
    const py = playerBottomY + bounce;

    // Live tire smoke when steering hard at speed
    if (Math.abs(steerVisual) > 0.4 && speedRatio > 0.55) {
      ctx.save();
      ctx.fillStyle = 'rgba(226,232,240,0.42)';
      [-playerW * 0.42, playerW * 0.42].forEach(ox => {
        ctx.beginPath();
        ctx.arc(px + ox, py - 6, 10 + Math.random() * 10, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    drawCarRear3D(ctx, px, py, playerW, {
      body: camCar.body,
      color: camCar.color,
      stripe: camCar.stripe,
      glow: camCar.glow,
      braking: camCar.braking,
      nitroOn: camCar.nitroOn || camCar.boostPadTimer > 0,
      ghost: cheats.ghost,
      steer: steerVisual,
      isPlayer: true
    });

    ctx.restore();
  }

  root.CHASE_3D = { renderChaseViewport, drawCarRear3D };
})(typeof window !== 'undefined' ? window : globalThis);
