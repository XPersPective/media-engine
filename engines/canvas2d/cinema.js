'use strict';
// ============================================================================
// Media Engine · Cinema 2D Library v2 (engines/canvas2d/cinema.js)
// Load after core.js, studio.js, cels.js.
// Provides:
//   1. 0-Sliding Biomechanical Biped, Stepping-Stone & Quadruped Gait Kinematics
//      (0.61 duty cycle, heel-strike -> flat -> toe-off foot roll, world-locked
//      stance, double-frequency pelvis bounce, forward lean, counter-rotating
//      arms with elbow lag, head stabilization, spring cloth/hair drag)
//   2. Pixel-Locked Painterly Gouache & Dry-Brush Renderer (NO floating outlines,
//      NO harsh uniform black Flash lines, warm/cool form shading & rim light)
//   3. Complete Reusable Articulated Storybook Rigs:
//      - Cinema.drawHuman(ctx, gait, spec)  (hood, flowing cloak, pleated skirt,
//        apron, shawl, wicker basket / lantern, natural alive idle & 7-viseme face)
//      - Cinema.drawWolf(ctx, gait, spec)   (organic curved S-spine, 4 bent-hock
//        legs, swaying tail, breathing ribs, curved hinged speaking muzzle)
//   4. Frame-Accurate 7-Viseme Lip-Sync (Cinema.visemeAt)
//   5. Cohesive Multi-Plane Painterly World Builders & Virtual Camera
// ============================================================================
(function (root) {
  const PI = Math.PI;
  const TAU = PI * 2;
  const DEG = PI / 180;
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const mixN = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const u = clamp01((x - a) / (b - a || 1));
    return u * u * (3 - 2 * u);
  };

  function pchip(keys, u) {
    const n = keys.length;
    if (u <= keys[0][0]) return keys[0][1];
    if (u >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (i + 1 < n - 1 && u > keys[i + 1][0]) i++;
    const sl = (j) => (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
    const slope = (j) => {
      if (j === 0) return sl(0);
      if (j === n - 1) return sl(n - 2);
      const a = sl(j - 1), b = sl(j);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const h = keys[i + 1][0] - keys[i][0];
    const s = (u - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * keys[i][1] +
      (s3 - 2 * s2 + s) * h * slope(i) +
      (3 * s2 - 2 * s3) * keys[i + 1][1] +
      (s3 - s2) * h * slope(i + 1)
    );
  }

  // ==================== 1. 0-SLIDING BIOMECHANICAL GAIT ====================
  const STANCE_ANG = [[0, -19], [0.14, 0], [0.54, 0], [0.70, 9], [0.87, 28], [1, 46]];
  const SWING_ANG  = [[0, 46], [0.14, 50], [0.35, 22], [0.56, 2], [0.79, -14], [1, -19]];

  /**
   * Exact 0-sliding world-locked foot trajectory.
   * During stance (s in [0, duty]), hip advances by s * stride, so foot relX MUST
   * move backward by EXACTLY u * duty * stride -> 0.000px ground sliding!
   */
  function bipedFootAt(cycle, opts) {
    const duty = opts.duty ?? 0.61;
    const stride = opts.stride ?? 108;
    const clearance = opts.clearance ?? 14;
    const heelLen = opts.heelLen ?? 8;
    const ballLen = opts.ballLen ?? 14;
    const s = ((cycle % 1) + 1) % 1;
    const stanceSpan = stride * duty;

    if (s < duty) {
      const u = s / duty;
      const deg = pchip(STANCE_ANG, u);
      const rad = deg * DEG;
      let liftY = 0;
      if (deg < 0) liftY = heelLen * Math.sin(-rad) * 0.28;
      else if (deg > 0) liftY = ballLen * Math.sin(rad) * 0.65;
      // EXACT world lock: d(relX)/ds = -stride, canceling hip velocity +stride!
      const relX = (0.5 - u) * stanceSpan;
      return { relX, liftY, footAngle: rad, contact: 1, stanceU: u };
    } else {
      const u = (s - duty) / (1 - duty);
      const easeU = u * u * (3 - 2 * u);
      const relX = mixN(-0.5 * stanceSpan, 0.5 * stanceSpan, easeU);
      const deg = pchip(SWING_ANG, u);
      const sinV = Math.max(0, Math.sin(PI * Math.pow(clamp01(u), 0.80)));
      const liftY = clearance * Math.pow(sinV, 1.55);
      const contact = u < 0.08 ? 1 - u / 0.08 : u > 0.92 ? (u - 0.92) / 0.08 : 0;
      return { relX, liftY, footAngle: deg * DEG, contact, stanceU: -1 };
    }
  }

  function gaitBiped(opts = {}) {
    const facing = opts.facing ?? 1;
    const scale = opts.scale ?? 1;
    const legLen = (opts.legLen ?? 84) * scale;
    const stride = opts.stride ?? legLen * 1.48;
    const speedBlend = clamp01(opts.moving ?? 1);
    const worldX = opts.worldX ?? 0;
    const originX = opts.originX ?? 0;
    const groundFn = typeof opts.groundY === 'function' ? opts.groundY : () => (opts.groundY ?? 0);

    const dist = (worldX - originX) * facing;
    const cycle = opts.phase !== undefined ? opts.phase : (dist / Math.max(1, stride));
    const w = TAU * cycle;

    const nearF = bipedFootAt(cycle, { stride, clearance: (opts.clearance ?? 14) * scale, duty: opts.duty ?? 0.61 });
    const farF  = bipedFootAt(cycle + 0.5, { stride, clearance: (opts.clearance ?? 14) * scale, duty: opts.duty ?? 0.61 });

    const restNearX = 8 * scale * facing;
    const restFarX  = -10 * scale * facing;

    const buildFoot = (f, restX) => {
      // Scale stride offset smoothly via mixN ONLY; never double-scale stride inside bipedFootAt
      // so planted stance feet stay locked to worldX during deceleration.
      const wx = worldX + mixN(restX, f.relX * facing, speedBlend);
      const gy = groundFn(wx);
      const wy = gy - f.liftY * speedBlend;
      return {
        x: wx, y: wy, groundY: gy,
        angle: f.footAngle * facing * speedBlend,
        contact: mixN(1, f.contact, speedBlend),
        lift: f.liftY * speedBlend,
      };
    };

    const nearFoot = buildFoot(nearF, restNearX);
    const farFoot  = buildFoot(farF, restFarX);

    const bounceAmp = (opts.bounce ?? 4.5) * scale * speedBlend;
    const pelvisBounce = -Math.cos(2 * (w - 0.30 * TAU)) * bounceAmp;
    const baseGround = Math.max(nearFoot.groundY, farFoot.groundY);
    const standRatio = mixN(0.992, 0.945, speedBlend);
    const hipHeight = legLen * standRatio - (opts.crouch ?? 0) * legLen;
    const hip = [worldX, baseGround - hipHeight + pelvisBounce];

    // Slope pitch when walking uphill/downhill
    const slope = (groundFn(worldX + 20 * facing) - groundFn(worldX - 20 * facing)) / 40;
    const slopeLean = clampN(-slope * 0.35, -0.14, 0.14);

    const spineLean = ((opts.lean ?? 0.065) * speedBlend + slopeLean * speedBlend + 0.016 * Math.cos(2 * w) * speedBlend) * facing;
    const headPitch = -spineLean * 0.58 + Math.cos(2 * w) * 0.018 * speedBlend;
    const chestTwist = -Math.cos(w - 0.14) * speedBlend;

    const armAmp = (opts.armSwing ?? 0.42) * speedBlend;
    const nearArm = {
      shoulderAngle: (-Math.cos(w - 0.14) * armAmp + 0.05) * facing,
      elbowBend: (0.24 + 0.16 * Math.max(0, -Math.cos(w - 0.35))) * speedBlend + 0.12,
    };
    const farArm = {
      shoulderAngle: (Math.cos(w - 0.14) * armAmp + 0.05) * facing,
      elbowBend: (0.24 + 0.16 * Math.max(0, Math.cos(w - 0.35))) * speedBlend + 0.12,
    };

    const cloakDrag = speedBlend * (0.52 + 0.20 * Math.sin(2 * w - 0.9));

    return {
      hip, nearFoot, farFoot, pelvisBounce, spineLean, headPitch, chestTwist,
      nearArm, farArm, cloakDrag, cycle, facing, legLen, scale, moving: speedBlend,
    };
  }

  function gaitStones(stones, progress, opts = {}) {
    const facing = opts.facing ?? 1;
    const scale = opts.scale ?? 1;
    const legLen = (opts.legLen ?? 84) * scale;
    const maxP = Math.max(0, stones.length - 1);
    const p = clampN(progress, 0, maxP);
    const idx = Math.min(maxP, Math.floor(p));
    const u = p - idx;
    const arrived = p >= maxP - 0.02;
    const swingU = smoothstep(0.10, 0.88, u);
    const getStone = (i) => stones[clampN(i, 0, maxP)];
    const clearance = (opts.clearance ?? 13) * scale;

    const makePlanted = (pt, rollDeg = 0) => ({
      x: pt[0], y: pt[1], groundY: pt[1],
      angle: rollDeg * DEG * facing, contact: 1, lift: 0,
    });
    const makeSwing = (fromPt, toPt, su) => {
      const x = mixN(fromPt[0], toPt[0], su);
      const gy = mixN(fromPt[1], toPt[1], su);
      const sinV = Math.max(0, Math.sin(PI * Math.pow(clamp01(su), 0.82)));
      const lift = clearance * Math.pow(sinV, 1.5);
      const ang = mixN(24, -14, su) * DEG * facing;
      return { x, y: gy - lift, groundY: gy, angle: ang, contact: su < 0.08 || su > 0.92 ? 0.8 : 0, lift };
    };

    let nearFoot, farFoot;
    if (arrived) {
      const last = getStone(maxP);
      nearFoot = makePlanted([last[0] + 7 * scale * facing, last[1]], 0);
      farFoot  = makePlanted([last[0] - 8 * scale * facing, last[1]], 0);
    } else if (idx % 2 === 0) {
      farFoot  = makePlanted(getStone(idx), smoothstep(0.55, 1.0, u) * 18);
      nearFoot = makeSwing(getStone(Math.max(0, idx - 1)), getStone(Math.min(maxP, idx + 1)), swingU);
    } else {
      nearFoot = makePlanted(getStone(idx), smoothstep(0.55, 1.0, u) * 18);
      farFoot  = makeSwing(getStone(Math.max(0, idx - 1)), getStone(Math.min(maxP, idx + 1)), swingU);
    }

    const moving = arrived ? 0 : 1;
    const hipX = (nearFoot.x + farFoot.x) * 0.5;
    const groundY = Math.max(nearFoot.groundY, farFoot.groundY);
    const bounce = moving * (-Math.sin(swingU * PI) * 4.2 * scale);
    const hip = [hipX, groundY - legLen * 0.935 + bounce];
    const w = PI * p;
    // Slight forward lean when stepping uphill along stones
    const nextSt = getStone(Math.min(maxP, idx + 1));
    const curSt = getStone(idx);
    const upTilt = nextSt[1] < curSt[1] ? 0.08 : 0.04;
    return {
      hip, nearFoot, farFoot, pelvisBounce: bounce,
      spineLean: (upTilt * moving) * facing,
      headPitch: -0.03 * moving,
      chestTwist: Math.cos(w) * moving,
      nearArm: { shoulderAngle: Math.cos(w) * 0.30 * moving * facing, elbowBend: 0.28 },
      farArm:  { shoulderAngle: -Math.cos(w) * 0.30 * moving * facing, elbowBend: 0.28 },
      cloakDrag: 0.42 * moving,
      facing, legLen, scale, moving, arrived,
    };
  }

  function gaitQuadruped(opts = {}) {
    const facing = opts.facing ?? -1;
    const scale = opts.scale ?? 1;
    const worldX = opts.worldX ?? 0;
    const originX = opts.originX ?? 0;
    const bodyLen = (opts.bodyLen ?? 92) * scale;
    const legLen = (opts.legLen ?? 56) * scale;
    const stride = opts.stride ?? legLen * 1.48;
    const moving = clamp01(opts.moving ?? 1);
    const groundFn = typeof opts.groundY === 'function' ? opts.groundY : () => (opts.groundY ?? 0);
    const cycle = opts.phase !== undefined ? opts.phase : ((worldX - originX) * facing / Math.max(1, stride));

    const paw = (anchorOffX, phaseShift) => {
      // Keep stride unscaled inside bipedFootAt so decelerating paws never slide.
      const f = bipedFootAt(cycle + phaseShift, { stride, clearance: 11 * scale, duty: 0.66 });
      const wx = worldX + anchorOffX * facing + f.relX * facing * moving;
      const gy = groundFn(wx);
      return { x: wx, y: gy - f.liftY * moving, groundY: gy, angle: f.footAngle * facing * moving, contact: mixN(1, f.contact, moving) };
    };

    const frontNear = paw( bodyLen * 0.45, 0.75);
    const frontFar  = paw( bodyLen * 0.28, 0.25);
    const backNear  = paw(-bodyLen * 0.45, 0.50);
    const backFar   = paw(-bodyLen * 0.29, 0.00);

    const w = TAU * cycle;
    const gy = groundFn(worldX);
    const shoulder = [worldX + bodyLen * 0.42 * facing, gy - legLen * 0.94 + Math.sin(2 * w) * 3.0 * scale * moving];
    const haunch   = [worldX - bodyLen * 0.44 * facing, gy - legLen * 0.92 + Math.sin(2 * w + 1.1) * 3.0 * scale * moving];
    return {
      shoulder, haunch, frontNear, frontFar, backNear, backFar,
      spineArch: Math.sin(2 * w + 0.4) * 3.2 * scale * moving,
      tailSway: Math.sin(w - 0.6) * 0.30,
      facing, legLen, scale, moving, worldX, groundY: gy,
    };
  }

  // ==================== 2. AUDIO VISEME EVALUATOR ====================
  const VISEME_SHAPES = {
    rest: { open: 0.0, wide: 0.0, round: 0.0, press: 0.0, fv: 0.0 },
    mbp:  { open: 0.0, wide: 0.05, round: 0.0, press: 1.0, fv: 0.0 },
    fv:   { open: 0.16, wide: 0.28, round: 0.0, press: 0.2, fv: 1.0 },
    l:    { open: 0.38, wide: 0.18, round: 0.05, press: 0.0, fv: 0.0 },
    ee:   { open: 0.36, wide: 0.88, round: 0.0, press: 0.0, fv: 0.0 },
    ah:   { open: 0.92, wide: 0.24, round: 0.10, press: 0.0, fv: 0.0 },
    oh:   { open: 0.72, wide: -0.25, round: 0.82, press: 0.0, fv: 0.0 },
    oo:   { open: 0.40, wide: -0.45, round: 1.0, press: 0.0, fv: 0.0 },
  };

  function visemeAt(cues, t) {
    if (!Array.isArray(cues) || !cues.length || t < -0.02) return { ...VISEME_SHAPES.rest, speaking: false };
    let idx = 0;
    while (idx + 1 < cues.length && cues[idx + 1].t <= t) idx++;
    const cur = cues[idx];
    const next = cues[idx + 1];
    const A = VISEME_SHAPES[cur.v] || VISEME_SHAPES.rest;
    if (next && next.t - t < 0.042 && next.t > cur.t) {
      const u = smoothstep(0, 1, 1 - (next.t - t) / 0.042);
      const B = VISEME_SHAPES[next.v] || VISEME_SHAPES.rest;
      return {
        open: mixN(A.open, B.open, u),
        wide: mixN(A.wide, B.wide, u),
        round: mixN(A.round, B.round, u),
        press: mixN(A.press, B.press, u),
        fv: mixN(A.fv, B.fv, u),
        speaking: cur.v !== 'rest' || (next.v !== 'rest' && u > 0.25),
      };
    }
    return { ...A, speaking: cur.v !== 'rest' };
  }

  // ==================== 3. PIXEL-LOCKED PAINTERLY RENDERER ====================
  function colorMix(hexA, hexB, t) {
    if (typeof root.mix === 'function' && hexA && hexA[0] === '#') return root.mix(hexA, hexB, t);
    return hexA;
  }

  function makePaperTexture(seed = 404, warm = '#f5ecd8') {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, 256, 256);
    const im = ctx.getImageData(0, 0, 256, 256);
    const d = im.data;
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const g = (R() - 0.5) * 24 + Math.sin(x * 0.19 + y * 0.05) * 5;
        d[i]     = clampN(d[i] + g, 0, 255);
        d[i + 1] = clampN(d[i + 1] + g * 0.96, 0, 255);
        d[i + 2] = clampN(d[i + 2] + g * 0.90, 0, 255);
      }
    }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  /**
   * PIXEL-LOCKED painterly gouache mass: computes ONE canonical smoothed polygon
   * so the colored variable-pressure ink contour NEVER floats/balloons off the fill!
   */
  function paintMass(ctx, pts, fillColor, opts = {}) {
    if (!pts || pts.length < 3) return;
    const {
      seed = 1,
      lightDir = [-0.7, -0.7],
      shadeColor = null,
      rimColor = null,
      inkColor = null,
      inkWidth = 1.4,
      inkAlpha = 0.62,
      hatchAlpha = 0.16,
      hatchGap = 7,
      hatchAngle = 1.15,
      corner = 0.85,
      wobAmp = 0.45,
    } = opts;

    // Guard finite points
    for (const p of pts) {
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
    }

    // ONE single canonical smoothed point list used by BOTH fill and stroke!
    const smooth = typeof root.smoothPts === 'function' ? root.smoothPts(pts, true, 3.5, corner) : pts;
    const p2d = new Path2D();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < smooth.length; i++) {
      const [x, y] = smooth[i];
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
      if (i) p2d.lineTo(x, y); else p2d.moveTo(x, y);
    }
    p2d.closePath();

    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const rw = Math.max(4, maxX - minX), rh = Math.max(4, maxY - minY);
    // Brush marks must scale with the shape they describe: a fixed pixel wobble
    // makes a big close-up wolf read as flat low-poly clipart.
    const sizeScale = clampN(Math.max(rw, rh) / 70, 0.55, 3.2);

    ctx.save();
    if (typeof fillColor === 'string' && fillColor[0] === '#') {
      const lit = colorMix(fillColor, '#fff6df', 0.18);
      const shd = shadeColor || colorMix(fillColor, '#1f1a24', 0.36);
      const g = ctx.createLinearGradient(
        cx + lightDir[0] * rw * 0.58, cy + lightDir[1] * rh * 0.58,
        cx - lightDir[0] * rw * 0.58, cy - lightDir[1] * rh * 0.58
      );
      g.addColorStop(0, lit);
      g.addColorStop(0.55, fillColor);
      g.addColorStop(1, shd);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = fillColor;
    }
    ctx.fill(p2d);

    if (hatchAlpha > 0 && typeof root.hatch === 'function') {
      const hc = shadeColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1a1520', 0.58) : '#2a201c');
      root.hatch(ctx, p2d, [minX, minY, rw, rh], {
        angle: hatchAngle, gap: hatchGap * sizeScale, len: Math.min(18, Math.max(7, rw * 0.18)),
        color: hc, alpha: hatchAlpha, width: 1.0, seed: seed + 17,
      });
    }

    if (rimColor) {
      ctx.save();
      ctx.clip(p2d);
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = Math.max(1.8, inkWidth * 1.9);
      // MULTIPLY, never assign: an absolute alpha here erased the caller's
      // fade (a creature fading out became an unfilled wireframe).
      ctx.globalAlpha *= 0.44;
      ctx.translate(lightDir[0] * 1.6, lightDir[1] * 1.6);
      ctx.stroke(p2d);
      ctx.restore();
    }

    if (inkWidth > 0) {
      const ic = inkColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1c1518', 0.62) : '#2b201b');
      ctx.strokeStyle = ic;
      ctx.globalAlpha *= inkAlpha;
      ctx.lineWidth = inkWidth * sizeScale;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (typeof root.wob === 'function' && wobAmp > 0) {
        // smooth: false guarantees wob traces the EXACT same curve as p2d!
        root.wob(ctx, smooth, wobAmp * sizeScale, seed, true, { smooth: false, pressure: 0.42 });
      } else {
        ctx.stroke(p2d);
      }
    }
    ctx.restore();
  }

  function dryBrush(ctx, pts, color, width = 8, opts = {}) {
    if (!pts || pts.length < 2) return;
    const { seed = 7, alpha = 0.50, bristles = 5, spread = 0.65, close = false } = opts;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let b = 0; b < bristles; b++) {
      const frac = bristles > 1 ? (b / (bristles - 1) - 0.5) * 2 : 0;
      const off = frac * width * spread;
      const shifted = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)];
        const dx = q[0] - a[0], dy = q[1] - a[1], l = Math.hypot(dx, dy) || 1;
        return [p[0] - (dy / l) * off, p[1] + (dx / l) * off];
      });
      ctx.globalAlpha *= alpha * (1 - Math.abs(frac) * 0.48);
      ctx.lineWidth = Math.max(0.8, (width / bristles) * (1.35 - Math.abs(frac) * 0.4));
      if (typeof root.wob === 'function') {
        root.wob(ctx, shifted, 0.7 + Math.abs(frac) * 0.6, seed + b * 13, close, { pressure: 0.35 });
      } else {
        ctx.beginPath();
        shifted.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        if (close) ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function paintLimb(ctx, a, b, r0, r1, fillColor, opts = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
    const rm = (r0 + r1) * 0.54;
    const pts = [
      [a[0] - ux * r0 * 0.42, a[1] - uy * r0 * 0.42],
      [a[0] - ux * r0 * 0.22 + nx * r0 * 0.86, a[1] - uy * r0 * 0.22 + ny * r0 * 0.86],
      [a[0] + nx * r0, a[1] + ny * r0],
      [mx + nx * rm, my + ny * rm],
      [b[0] + nx * r1, b[1] + ny * r1],
      [b[0] + ux * r1 * 0.42 + nx * r1 * 0.72, b[1] + uy * r1 * 0.42 + ny * r1 * 0.72],
      [b[0] + ux * r1 * 0.62, b[1] + uy * r1 * 0.62],
      [b[0] + ux * r1 * 0.42 - nx * r1 * 0.72, b[1] + uy * r1 * 0.42 - ny * r1 * 0.72],
      [b[0] - nx * r1, b[1] - ny * r1],
      [mx - nx * rm, my - ny * rm],
      [a[0] - nx * r0, a[1] - ny * r0],
      [a[0] - ux * r0 * 0.22 - nx * r0 * 0.86, a[1] - uy * r0 * 0.22 - ny * r0 * 0.86],
    ];
    paintMass(ctx, pts, fillColor, { inkWidth: 1.15, hatchAlpha: 0.14, wobAmp: 0.30, corner: 1.4, ...opts });
  }

  /**
   * Contact shadow under a planted foot (or prop): a squashed radial gradient
   * whose alpha and size shrink as the foot lifts. A foot that does not touch
   * the ground therefore loses its shadow — that is what stops actors from
   * looking like they float above the path.
   */
  function paintContact(ctx, x, groundY, opts = {}) {
    const {
      lift = 0,
      scale = 1,
      alpha = 0.36,
      color = '12,16,13',
      spread = 1.0,
    } = opts;
    const a = clampN(alpha - lift * 0.022, 0.03, alpha);
    const rx = (15 + lift * 0.85) * scale * spread;
    if (rx <= 0.5) return;
    const ry = Math.max(1.2, rx * 0.3);
    ctx.save();
    ctx.translate(x, groundY + 1.5 * scale);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.16, 0, 0, rx);
    g.addColorStop(0, `rgba(${color},${a.toFixed(3)})`);
    g.addColorStop(0.52, `rgba(${color},${(a * 0.52).toFixed(3)})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function paintBoot(ctx, foot, facing = 1, scale = 1, color = '#4c2d1f', opts = {}) {
    const { seed = 31 } = opts;
    const lift = Math.max(0, foot.groundY - foot.y);
    const contactAlpha = clampN(0.42 - lift * 0.018, 0.06, 0.42);
    ctx.save();
    ctx.fillStyle = `rgba(14,16,12,${contactAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(foot.x + facing * 4 * scale, foot.groundY + 1.5 * scale, (14 + lift * 0.3) * scale, 3.6 * scale, 0, 0, TAU);
    ctx.fill();

    ctx.translate(foot.x, foot.y);
    ctx.rotate(foot.angle || 0);
    const s = scale, f = facing;
    const bootPts = [
      [-6 * f * s, -12 * s], [5 * f * s, -12 * s], [8 * f * s, -6 * s],
      [17 * f * s, -4.5 * s], [18 * f * s, -0.5 * s], [9 * f * s, 0.2 * s],
      [-7 * f * s, 0.2 * s], [-8 * f * s, -4 * s],
    ];
    paintMass(ctx, bootPts, color, { seed, inkWidth: 1.3, hatchAlpha: 0.12, rimColor: '#c9a684', wobAmp: 0.3 });
    ctx.strokeStyle = '#24150e';
    ctx.lineWidth = 1.8 * s;
    ctx.beginPath(); ctx.moveTo(-7 * f * s, 0); ctx.lineTo(17 * f * s, 0); ctx.stroke();
    ctx.restore();
  }

  function paintCanopy(ctx, cx, cy, rx, ry, palette, seed = 10) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const [deep, mid, lit, rim] = palette;
    const blobFn = typeof root.blob === 'function'
      ? root.blob
      : (x, y, a, b) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i / 16 * TAU) * a, y + Math.sin(i / 16 * TAU) * b]);

    for (let i = 0; i < 4; i++) {
      const ox = (R() - 0.5) * rx * 0.9, oy = (R() - 0.3) * ry * 0.65;
      const pts = blobFn(cx + ox, cy + oy + ry * 0.15, rx * (0.45 + R() * 0.25), ry * (0.45 + R() * 0.22), seed + i * 7, { amp: 0.18, n: 20 });
      paintMass(ctx, pts, deep, { seed: seed + i * 7, inkWidth: 0, hatchAlpha: 0.12, hatchGap: 9 });
    }
    for (let i = 0; i < 5; i++) {
      const ox = (R() - 0.5) * rx * 1.1, oy = (R() - 0.55) * ry * 0.7;
      const pts = blobFn(cx + ox, cy + oy, rx * (0.34 + R() * 0.24), ry * (0.34 + R() * 0.22), seed + 40 + i * 9, { amp: 0.20, n: 18 });
      paintMass(ctx, pts, mid, { seed: seed + 40 + i * 9, inkWidth: 0.8, inkAlpha: 0.28, hatchAlpha: 0.10, wobAmp: 0.3 });
    }
    for (let i = 0; i < 4; i++) {
      const ox = -rx * 0.18 + (R() - 0.5) * rx * 0.75;
      const oy = -ry * 0.28 + (R() - 0.5) * ry * 0.45;
      const pts = blobFn(cx + ox, cy + oy, rx * (0.22 + R() * 0.16), ry * (0.20 + R() * 0.14), seed + 90 + i * 11, { amp: 0.22, n: 14 });
      ctx.save(); ctx.globalAlpha *= 0.72;
      paintMass(ctx, pts, lit, { seed: seed + 90 + i * 11, inkWidth: 0, hatchAlpha: 0 });
      ctx.restore();
    }
    if (rim) {
      ctx.save(); ctx.fillStyle = rim;
      for (let i = 0; i < 14; i++) {
        const lx = cx - rx * 0.35 + R() * rx * 0.85;
        const ly = cy - ry * 0.52 + R() * ry * 0.52;
        ctx.globalAlpha *= 0.26 + R() * 0.34;
        ctx.beginPath(); ctx.ellipse(lx, ly, 3 + R() * 6, 2 + R() * 3.5, R() * PI, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function paintFace(ctx, opts = {}) {
    const {
      x = 0, y = 0, scale = 1, facing = 1,
      skin = '#ecc2a0', blush = '#d97b6c', eyeColor = '#4a3222',
      viseme = null, smile = 0.25, blink = 0, browMood = 0,
      gazeX = 0.25, gazeY = 0, seed = 55, lines = 0,
    } = opts;
    const v = viseme || VISEME_SHAPES.rest;
    const jawDrop = (v.open || 0) * 5.5;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing, scale);

    const headPts = [
      [-14, -18], [0, -22], [14, -17],
      [18, -4], [16, 7],
      [11, 16 + jawDrop * 0.55], [2, 20 + jawDrop * 0.78],
      [-9, 17 + jawDrop * 0.35], [-16, 7], [-17, -6],
    ];
    paintMass(ctx, headPts, skin, {
      seed, inkWidth: 1.3, inkAlpha: 0.62, wobAmp: 0.28,
      shadeColor: colorMix(skin, '#6a382c', 0.36),
      rimColor: '#fff1d4', hatchAlpha: 0.07,
    });

    ctx.save();
    ctx.fillStyle = blush; ctx.globalAlpha *= 0.24;
    ctx.beginPath(); ctx.ellipse(9, 4, 5.5, 3.6, -0.1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-5, 4.5, 4.2, 3.0, 0.1, 0, TAU); ctx.fill();
    // Soft warm bridge/cheekbone light glaze for close-up dimensionality
    ctx.fillStyle = '#fff3db'; ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.ellipse(7.5, -1.5, 3.2, 5.0, 0.18, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-3.5, 1.5, 3.8, 2.2, -0.15, 0, TAU); ctx.fill();
    ctx.restore();

    if (lines > 0.2) {
      ctx.save();
      ctx.strokeStyle = colorMix(skin, '#593629', 0.45);
      ctx.lineWidth = 1.0; ctx.globalAlpha *= lines * 0.55;
      ctx.beginPath(); ctx.moveTo(-9, 1); ctx.quadraticCurveTo(-5, 7, -2, 11); ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = colorMix(skin, '#4a281d', 0.55);
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, -4); ctx.quadraticCurveTo(11, 1, 7.5, 3.2); ctx.stroke();

    const drawEye = (ex, ey, rx, ry) => {
      ctx.save(); ctx.translate(ex, ey);
      if (blink > 0.6) {
        ctx.strokeStyle = '#332018'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(-rx, 0); ctx.quadraticCurveTo(0, 2.2, rx, 0); ctx.stroke();
      } else {
        ctx.fillStyle = '#fbf7ef';
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry * (1 - blink * 0.7), 0, 0, TAU); ctx.fill();
        ctx.fillStyle = eyeColor;
        ctx.beginPath(); ctx.arc(gazeX * 1.6, gazeY * 1.2, ry * 0.76, 0, TAU); ctx.fill();
        ctx.fillStyle = '#18110e';
        ctx.beginPath(); ctx.arc(gazeX * 1.8, gazeY * 1.3, ry * 0.44, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(gazeX * 1.2 - 1.1, gazeY - 1.1, 1.0, 0, TAU); ctx.fill();
        // Subtle warm lower-lid crease
        ctx.strokeStyle = colorMix(skin, '#5c3326', 0.42); ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.moveTo(-rx * 0.75, ry * 0.75); ctx.quadraticCurveTo(0, ry * 1.15, rx * 0.75, ry * 0.7); ctx.stroke();
        // Upper lash line
        ctx.strokeStyle = '#2d1c16'; ctx.lineWidth = 1.7;
        ctx.beginPath(); ctx.moveTo(-rx * 1.05, -ry * 0.15); ctx.quadraticCurveTo(0, -ry * 1.35, rx * 1.08, -ry * 0.1); ctx.stroke();
      }
      // Soft tapered eyebrow silhouette (not a stiff bar)
      ctx.fillStyle = '#472c1e';
      ctx.beginPath();
      ctx.moveTo(-rx * 1.15, -ry * 1.65 - browMood * 1.6);
      ctx.quadraticCurveTo(0, -ry * 2.42, rx * 1.12, -ry * 1.68 + browMood * 1.4);
      ctx.quadraticCurveTo(0, -ry * 1.98, -rx * 1.15, -ry * 1.65 - browMood * 1.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawEye(10.5, -4.5, 3.4, 3.2);
    drawEye(-1.5, -4.2, 3.8, 3.4);

    const mx = 6.2, my = 10.6;
    const open = v.open || 0;
    const wide = 1 + (v.wide || 0) * 0.32 - (v.round || 0) * 0.42;
    const mw = (open < 0.06 ? 6.0 : 5.2) * wide;
    ctx.save(); ctx.translate(mx, my);
    if (open < 0.06) {
      const sm = v.press > 0.5 ? 0 : smile * 2.8;
      // Soft rosy lip body (subtle cupid's bow)
      ctx.fillStyle = 'rgba(182, 90, 82, 0.36)';
      ctx.beginPath();
      ctx.moveTo(-mw * 0.92, -sm * 0.35);
      ctx.quadraticCurveTo(-mw * 0.32, -1.25 - sm * 0.1, 0, -0.55 - sm * 0.1);
      ctx.quadraticCurveTo(mw * 0.32, -1.25 - sm * 0.1, mw * 0.92, -sm * 0.42);
      ctx.quadraticCurveTo(0, 1.9 + sm * 0.85, -mw * 0.92, -sm * 0.35);
      ctx.closePath();
      ctx.fill();
      // Delicate parting line
      ctx.strokeStyle = '#7d3630';
      ctx.lineWidth = v.press > 0.5 ? 1.9 : 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-mw * 0.92, -sm * 0.35);
      ctx.quadraticCurveTo(0, 0.35 + sm * 0.9, mw * 0.92, -sm * 0.42);
      ctx.stroke();
      // Faint lower-lip shadow for gentle sculptural volume
      ctx.strokeStyle = colorMix(skin, '#6e372a', 0.40);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-mw * 0.42, 2.35 + sm * 0.55);
      ctx.quadraticCurveTo(0, 3.05 + sm * 0.65, mw * 0.42, 2.3 + sm * 0.55);
      ctx.stroke();
    } else {
      const mh = 1.6 + open * 6.0;
      const mouthPath = () => {
        ctx.beginPath();
        ctx.moveTo(-mw, -mh * 0.10);
        ctx.quadraticCurveTo(0, -mh * 0.44, mw, -mh * 0.10);
        ctx.quadraticCurveTo(0, mh * 0.90, -mw, -mh * 0.10);
        ctx.closePath();
      };
      mouthPath(); ctx.fillStyle = '#6d2624'; ctx.fill();
      ctx.save(); mouthPath(); ctx.clip();
      ctx.fillStyle = '#f6efe2';
      ctx.fillRect(-mw * 0.85, -mh * 0.52, mw * 1.7, mh * (v.fv > 0.5 ? 0.55 : 0.34));
      ctx.fillStyle = '#bd5850';
      ctx.beginPath(); ctx.ellipse(0, mh * 0.65, mw * 0.62, mh * 0.35, 0, 0, TAU); ctx.fill();
      ctx.restore();
      mouthPath(); ctx.strokeStyle = '#7c332d'; ctx.lineWidth = 1.25; ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  // ==================== 4. COMPLETE REUSABLE STORYBOOK RIGS ====================

  /**
   * High-craft storybook articulated human rig (child, teen, adult, elder).
   * Driven directly by `Cinema.gaitBiped` or `Cinema.gaitStones` + `Cinema.visemeAt`.
   * Features: heel-to-toe boots, solveLimb IK knees/elbows, pleated flowing skirt/trousers,
   * fitted fairytale hood + billowing cloak with drag inertia, wicker basket / lantern prop,
   * natural alive breathing + blinks + arm gestures!
   */
  function drawHuman(ctx, gait, spec = {}) {
    const {
      t = 0,
      skin = '#f0c8a8',
      hair = '#5a3520',
      hairStyle = 'braid', // 'braid' | 'bun' | 'short'
      eyeColor = '#4c3222',
      shirt = '#f2eadc',
      skirt = '#354f3d',
      apron = null,
      cloak = null,
      hood = null,
      shawl = null,
      boots = '#4b2d1f',
      socks = '#ede4d2',
      basket = false,
      lantern = false,
      viseme = null,
      smile = 0.28,
      browMood = 0,
      gazeX = 0.25,
      gazeY = 0,
      gesture = 'none', // 'none' | 'welcome' | 'wave' | 'point'
      gestureAmt = 0,
      lightDir = [-0.7, -0.7],
      rimColor = '#ffe9b8',
      ageLines = 0,
      seed = 100,
    } = spec;

    const f = gait.facing ?? 1;
    const sc = gait.scale ?? 1;
    const hip = gait.hip;
    const legLen = gait.legLen ?? 84 * sc;
    // Account for hip offset (+5*sc) and ankle height (-9*sc) so standing legs
    // stay naturally straight instead of forcing a permanent crouch.
    const effLeg = Math.max(24 * sc, legLen - 13 * sc);
    const thigh = effLeg * 0.51, shin = effLeg * 0.49;
    const breath = Math.sin(t * 2.2 + seed) * 1.6 * sc;
    const blinkCycle = (t + (seed % 7) * 0.41) % 3.7;
    const blink = blinkCycle > 3.55 ? Math.sin(((blinkCycle - 3.55) / 0.15) * PI) : 0;

    // Ground cast shadow
    const baseY = Math.max(gait.nearFoot.groundY, gait.farFoot.groundY);
    ctx.save();
    ctx.fillStyle = 'rgba(14,18,14,0.24)';
    ctx.beginPath();
    ctx.ellipse(hip[0] - lightDir[0] * 26 * sc, baseY + 2 * sc, 36 * sc, 7.5 * sc, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Spine & shoulder coordinates driven by biomechanical lean + breath
    const torsoH = 54 * sc;
    const lean = gait.spineLean || 0;
    const shoulder = [
      hip[0] + Math.sin(lean) * torsoH,
      hip[1] - Math.cos(lean) * torsoH + breath * 0.6,
    ];
    const headPos = [
      shoulder[0] + Math.sin(lean * 0.5) * 26 * sc + f * 2 * sc,
      shoulder[1] - 26 * sc + breath * 0.4,
    ];

    const solve = typeof root.solveLimb === 'function'
      ? root.solveLimb
      : (r, tgt, a, b, bend) => {
          const dx = tgt[0] - r[0], dy = tgt[1] - r[1], d = Math.min(a + b - 0.1, Math.hypot(dx, dy) || 1);
          const ang = Math.atan2(dy, dx), cosA = clampN((a * a + d * d - b * b) / (2 * a * d), -1, 1);
          const kAng = ang + Math.acos(cosA) * (bend < 0 ? -1 : 1);
          return { root: r, joint: [r[0] + Math.cos(kAng) * a, r[1] + Math.sin(kAng) * a], end: tgt };
        };

    // Helper: draw one IK leg + rolling boot
    const drawLeg = (foot, hipOffX, sockCol, bootCol, sd) => {
      const rootPt = [hip[0] + hipOffX * sc * f, hip[1] + 5 * sc];
      const ankle = [foot.x, foot.y - 9 * sc];
      const ik = solve(rootPt, ankle, thigh, shin, -f);
      paintLimb(ctx, ik.root, ik.joint, 7.6 * sc, 5.6 * sc, sockCol, { seed: sd, lightDir });
      paintLimb(ctx, ik.joint, ik.end, 5.4 * sc, 4.0 * sc, sockCol, { seed: sd + 1, lightDir });
      paintContact(ctx, foot.x, foot.groundY, {
        lift: Math.max(0, foot.groundY - foot.y),
        scale: sc,
      });
      paintBoot(ctx, foot, f, sc, bootCol, { seed: sd + 2 });
    };

    // Helper: draw articulated arm (+ optional held basket or welcoming open hand)
    const drawArm = (armPose, isNear, sd) => {
      const sh = [shoulder[0] + (isNear ? -3 : 5) * f * sc, shoulder[1] + 6 * sc];
      const upperL = 24 * sc, foreL = 22 * sc;
      let a1 = PI * 0.5 - (armPose?.shoulderAngle || 0);
      let bend = (armPose?.elbowBend || 0.25) * f;

      if (gesture === 'welcome' && gestureAmt > 0.02) {
        a1 = mixN(a1, PI * 0.5 - (isNear ? 0.85 : 0.65) * f, gestureAmt);
        bend = mixN(bend, 0.35 * f, gestureAmt);
      } else if (gesture === 'wave' && isNear && gestureAmt > 0.02) {
        a1 = mixN(a1, PI * 0.5 - (1.85 + Math.sin(t * 7.5) * 0.22) * f, gestureAmt);
        bend = mixN(bend, 0.85 * f, gestureAmt);
      } else if (basket && isNear) {
        a1 = PI * 0.5 - 0.14 * f;
        bend = 0.95 * f;
      }

      const elbow = [sh[0] + Math.cos(a1) * upperL, sh[1] + Math.sin(a1) * upperL];
      const a2 = a1 - bend;
      const wrist = [elbow[0] + Math.cos(a2) * foreL, elbow[1] + Math.sin(a2) * foreL];

      const sleeveCol = isNear ? shirt : colorMix(shirt, '#2b2422', 0.20);
      paintLimb(ctx, sh, elbow, 5.8 * sc, 4.6 * sc, sleeveCol, { seed: sd, lightDir, rimColor: isNear ? rimColor : null });
      paintLimb(ctx, elbow, wrist, 4.5 * sc, 3.6 * sc, sleeveCol, { seed: sd + 1, lightDir });
      // Hand
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.ellipse(wrist[0] + 2 * f * sc, wrist[1] + 1 * sc, 4.5 * sc, 3.6 * sc, a2, 0, TAU); ctx.fill();

      // Wicker basket hanging naturally from near wrist with pendulum swing
      if (basket && isNear) {
        const swing = Math.sin(t * 3.8) * 0.07 * (gait.moving ?? 0) + (gait.cloakDrag || 0) * 0.08 * -f;
        ctx.save();
        ctx.translate(wrist[0], wrist[1] + 2 * sc);
        ctx.rotate(swing);
        // Handle
        ctx.strokeStyle = '#6f4624'; ctx.lineWidth = 2.6 * sc;
        ctx.beginPath(); ctx.arc(0, 8 * sc, 11 * sc, PI, TAU); ctx.stroke();
        // Warm bread loaf peeking out
        paintMass(ctx, [[-11 * sc, 10 * sc], [-5 * sc, 3 * sc], [6 * sc, 3 * sc], [11 * sc, 10 * sc]], '#e3a858', { seed: sd + 6, inkWidth: 1.1 });
        // Woven wicker basket body
        paintMass(ctx, [[-14 * sc, 9 * sc], [14 * sc, 9 * sc], [11 * sc, 26 * sc], [-11 * sc, 26 * sc]], '#9e6b3b', { seed: sd + 7, lightDir, hatchAlpha: 0.28, hatchGap: 4.5, inkWidth: 1.3 });
        ctx.restore();
      }
      if (lantern && isNear) {
        ctx.save();
        ctx.translate(wrist[0], wrist[1] + 4 * sc);
        const lg = ctx.createRadialGradient(0, 12 * sc, 2, 0, 12 * sc, 44 * sc);
        lg.addColorStop(0, 'rgba(255,228,140,0.85)'); lg.addColorStop(1, 'rgba(255,180,70,0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(0, 12 * sc, 44 * sc, 0, TAU); ctx.fill();
        paintMass(ctx, [[-6 * sc, 4 * sc], [6 * sc, 4 * sc], [7 * sc, 19 * sc], [-7 * sc, 19 * sc]], '#ffe28c', { seed: sd + 9, inkWidth: 1.4, inkColor: '#3a2a1d' });
        ctx.restore();
      }
    };

    // 1. Back layer of flowing cloak (if wearing cloak)
    const drag = (gait.cloakDrag || 0) * 18 * sc * -f;
    if (cloak) {
      const backCloak = [
        [shoulder[0] - 8 * f * sc, shoulder[1] - 4 * sc],
        [shoulder[0] + 4 * f * sc, shoulder[1] - 2 * sc],
        [hip[0] + 8 * f * sc, hip[1] + 38 * sc],
        [hip[0] - 22 * f * sc + drag, hip[1] + 44 * sc],
        [hip[0] - 28 * f * sc + drag * 1.15, hip[1] + 10 * sc],
      ];
      paintMass(ctx, backCloak, colorMix(cloak, '#1a0a0c', 0.32), { seed: seed + 2, lightDir, inkWidth: 1.3 });
    }

    // 2. Far arm & far leg
    drawArm(gait.farArm, false, seed + 5);
    drawLeg(gait.farFoot, -4, colorMix(socks, '#302824', 0.16), colorMix(boots, '#18100d', 0.25), seed + 10);

    // 3. Near leg
    drawLeg(gait.nearFoot, 4, socks, boots, seed + 15);

    // 4. Flowing pleated skirt covering pelvis/thighs cleanly while exposing natural knee bend!
    const strideSpread = (gait.nearFoot.x - gait.farFoot.x) * 0.24;
    const skirtHemY = hip[1] + mixN(48, 40, gait.moving ?? 0) * sc;
    const skirtPts = [
      [hip[0] - 13 * sc, hip[1] - 8 * sc],
      [hip[0] + 13 * sc, hip[1] - 8 * sc],
      [hip[0] + 24 * sc + Math.max(0, strideSpread * f) * f, skirtHemY],
      [hip[0], skirtHemY + 5 * sc],
      [hip[0] - 25 * sc + Math.min(0, strideSpread * f) * f + drag * 0.25, skirtHemY + 1 * sc],
    ];
    paintMass(ctx, skirtPts, skirt, { seed: seed + 20, lightDir, rimColor, hatchAlpha: 0.22 });
    if (apron) {
      const apronPts = [
        [hip[0] - 6 * f * sc, hip[1] - 4 * sc],
        [hip[0] + 13 * f * sc, hip[1] - 4 * sc],
        [hip[0] + 18 * f * sc + strideSpread * 0.2, skirtHemY - 8 * sc],
        [hip[0] - 5 * f * sc, skirtHemY - 6 * sc],
      ];
      paintMass(ctx, apronPts, apron, { seed: seed + 22, lightDir, inkWidth: 1.1, hatchAlpha: 0.10 });
    }

    // 5. Torso / bodice
    const torsoPts = [
      [shoulder[0] - 12 * sc, shoulder[1] - 2 * sc],
      [shoulder[0] + 12 * sc, shoulder[1] - 2 * sc],
      [hip[0] + 12 * sc, hip[1] - 4 * sc],
      [hip[0] - 12 * sc, hip[1] - 4 * sc],
    ];
    paintMass(ctx, torsoPts, shirt, { seed: seed + 25, lightDir, rimColor, hatchAlpha: 0.12 });

    // 6. Hair back (braid or bun) + sculpted neck + 7-viseme expressive head
    if (hairStyle === 'bun') {
      const bunPts = typeof root.blob === 'function'
        ? root.blob(headPos[0] - 18 * f * sc, headPos[1] - 4 * sc, 11 * sc, 10 * sc, seed + 30, { amp: 0.08, n: 16 })
        : [[headPos[0] - 26 * f * sc, headPos[1] - 10 * sc], [headPos[0] - 12 * f * sc, headPos[1] - 10 * sc], [headPos[0] - 12 * f * sc, headPos[1] + 4 * sc]];
      paintMass(ctx, bunPts, hair, { seed: seed + 30, lightDir, inkWidth: 1.2 });
    } else if (hairStyle === 'braid') {
      const bDrag = drag * 0.45;
      const braidPts = [
        [headPos[0] - 8 * f * sc, headPos[1] + 6 * sc],
        [headPos[0] - 14 * f * sc + bDrag * 0.5, headPos[1] + 24 * sc],
        [headPos[0] - 10 * f * sc + bDrag, headPos[1] + 42 * sc],
        [headPos[0] - 2 * f * sc + bDrag * 0.7, headPos[1] + 34 * sc],
        [headPos[0] - 2 * f * sc, headPos[1] + 10 * sc],
      ];
      paintMass(ctx, braidPts, hair, { seed: seed + 31, lightDir, inkWidth: 1.2 });
    }

    // Neck
    paintLimb(ctx, [shoulder[0], shoulder[1] - 2 * sc], [headPos[0], headPos[1] + 12 * sc], 5.2 * sc, 4.8 * sc, colorMix(skin, '#784836', 0.14), { seed: seed + 33, inkWidth: 1.0 });

    // Expressive Head & Viseme Lip-Sync Face
    ctx.save();
    ctx.translate(headPos[0], headPos[1]);
    ctx.rotate(gait.headPitch || 0);
    paintFace(ctx, { x: 0, y: 0, scale: sc * 0.96, facing: f, skin, eyeColor, viseme, smile, blink, browMood, gazeX, gazeY, lines: ageLines, seed: seed + 35 });
    // Front hair fringe
    const hairTop = [
      [-17 * f * sc, -4 * sc], [-15 * f * sc, -21 * sc], [2 * f * sc, -24 * sc],
      [16 * f * sc, -16 * sc], [12 * f * sc, -10 * sc], [-3 * f * sc, -12 * sc], [-12 * f * sc, 2 * sc],
    ];
    paintMass(ctx, hairTop, hair, { seed: seed + 36, lightDir, inkWidth: 1.2, hatchAlpha: 0.18 });

    // Fitted fairytale hood over head!
    if (hood) {
      const hoodPts = [
        [-22 * f * sc, 12 * sc], [-25 * f * sc, -12 * sc], [-10 * f * sc, -29 * sc],
        [10 * f * sc, -27 * sc], [19 * f * sc, -14 * sc], [10 * f * sc, -18 * sc],
        [-7 * f * sc, -15 * sc], [-13 * f * sc, 6 * sc], [-2 * f * sc, 17 * sc], [-15 * f * sc, 20 * sc],
      ];
      paintMass(ctx, hoodPts, hood, { seed: seed + 38, lightDir, rimColor, hatchAlpha: 0.22, inkWidth: 1.5 });
    }
    ctx.restore();

    // 7. Front cloak cape or warm shawl draping over shoulders
    if (cloak) {
      const frontCloak = [
        [shoulder[0] - 12 * f * sc, shoulder[1] - 6 * sc],
        [shoulder[0] + 10 * f * sc, shoulder[1] - 4 * sc],
        [hip[0] + 4 * f * sc, hip[1] + 24 * sc],
        [hip[0] - 24 * f * sc + drag * 0.9, hip[1] + 36 * sc],
        [shoulder[0] - 18 * f * sc + drag * 0.4, shoulder[1] + 22 * sc],
      ];
      paintMass(ctx, frontCloak, cloak, { seed: seed + 40, lightDir, rimColor, hatchAlpha: 0.24, inkWidth: 1.5 });
      // Brass clasp at collar
      ctx.fillStyle = '#e8c166';
      ctx.beginPath(); ctx.arc(shoulder[0] + 6 * f * sc, shoulder[1] - 2 * sc, 3.2 * sc, 0, TAU); ctx.fill();
    } else if (shawl) {
      const shawlPts = [
        [shoulder[0] - 15 * sc, shoulder[1] - 4 * sc],
        [shoulder[0] + 15 * sc, shoulder[1] - 4 * sc],
        [shoulder[0] + 18 * sc, shoulder[1] + 24 * sc],
        [shoulder[0], shoulder[1] + 32 * sc],
        [shoulder[0] - 18 * sc, shoulder[1] + 24 * sc],
      ];
      paintMass(ctx, shawlPts, shawl, { seed: seed + 42, lightDir, rimColor, hatchAlpha: 0.24 });
    }

    // 8. Near arm (drawn over cloak/shawl so basket & gestures read clearly!)
    drawArm(gait.nearArm, true, seed + 45);
  }

  /**
   * Organic painterly timber wolf rig (NO blocky rectangles!).
   * Driven by `Cinema.gaitQuadruped` + `Cinema.visemeAt` speaking jaw.
   */
  function drawWolf(ctx, gait, spec = {}) {
    const {
      t = 0,
      color = '#3b424d',
      ruffColor = '#9aa3ae',
      eyeColor = '#f4b538',
      viseme = null,
      alpha = 1,
      lightDir = [-0.7, -0.7],
      rimColor = '#a8b7c8',
      seed = 200,
    } = spec;
    if (alpha <= 0.01) return;

    const sc = gait.scale ?? 1;
    const f = gait.facing ?? -1;
    const jawOpen = viseme?.open || 0;
    const darkCoat = colorMix(color, '#12161c', 0.42);
    const breath = Math.sin(t * 2.5) * 1.5 * sc;
    const earTwitch = Math.sin(t * 3.1) > 0.92 ? 0.14 : 0;

    ctx.save();
    ctx.globalAlpha *= alpha;

    // Ground cast shadow
    ctx.fillStyle = 'rgba(12,16,14,0.30)';
    ctx.beginPath();
    ctx.ellipse(gait.worldX, gait.groundY + 2 * sc, 56 * sc, 8 * sc, 0, 0, TAU);
    ctx.fill();

    const drawLeg = (hipPt, pawPt, col, isFront, sd, isNear = false) => {
      // Single continuous organic canine leg silhouette.
      // Near legs omit the top ink border so shoulder/haunch melt seamlessly into the torso.
      const mid = [
        (hipPt[0] + pawPt.x) * 0.5 + (isFront ? -7 : 10) * f * sc,
        (hipPt[1] + pawPt.y) * 0.5 - 1 * sc,
      ];
      ctx.fillStyle = `rgba(10,14,12,${(0.36 * pawPt.contact).toFixed(3)})`;
      ctx.beginPath(); ctx.ellipse(pawPt.x, pawPt.groundY + 1, 9 * sc, 3 * sc, 0, 0, TAU); ctx.fill();
      paintContact(ctx, pawPt.x, pawPt.groundY, {
        lift: Math.max(0, pawPt.groundY - pawPt.y),
        scale: sc,
        alpha: 0.30,
      });
      const rTop = (isFront ? 9.5 : 11.2) * sc;
      const rMid = 5.4 * sc;
      const rAnk = 3.8 * sc;
      const legPts = [
        [hipPt[0] - rTop * 0.85 * f, hipPt[1] - 3 * sc],
        [hipPt[0] + rTop * 0.85 * f, hipPt[1] - 2 * sc],
        [mid[0] + rMid * f, mid[1]],
        [pawPt.x + (rAnk + 1.2 * sc) * f, pawPt.y - 5.5 * sc],
        [pawPt.x + 10.5 * f * sc, pawPt.y - 2.5 * sc],
        [pawPt.x + 11.0 * f * sc, pawPt.y],
        [pawPt.x - 5.5 * f * sc, pawPt.y],
        [pawPt.x - rAnk * f, pawPt.y - 5.5 * sc],
        [mid[0] - rMid * f, mid[1] + 1 * sc],
      ];
      paintMass(ctx, legPts, col, {
        seed: sd, lightDir, inkWidth: isNear ? 0 : 0.75,
        hatchAlpha: 0.14, wobAmp: 0.28, corner: 1.6,
      });
      if (isNear) {
        // Ink only the lower outer leg & paw (below torso belly) — never a horizontal cut across shoulder/hip!
        const lowerOutline = [
          [hipPt[0] + rTop * 0.72 * f, hipPt[1] + 10 * sc],
          [mid[0] + rMid * f, mid[1]],
          [pawPt.x + (rAnk + 1.2 * sc) * f, pawPt.y - 5.5 * sc],
          [pawPt.x + 10.5 * f * sc, pawPt.y - 2.5 * sc],
          [pawPt.x + 11.0 * f * sc, pawPt.y],
          [pawPt.x - 5.5 * f * sc, pawPt.y],
          [pawPt.x - rAnk * f, pawPt.y - 5.5 * sc],
          [mid[0] - rMid * f, mid[1] + 1 * sc],
          [hipPt[0] - rTop * 0.70 * f, hipPt[1] + 10 * sc],
        ];
        ctx.save();
        ctx.strokeStyle = colorMix(col, '#101214', 0.66);
        ctx.lineWidth = 1.05;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha *= 0.78;
        ctx.beginPath();
        lowerOutline.forEach((pt, idx) => (idx ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.restore();
      }
    };

    const farHaunch = [gait.haunch[0] + 6 * f * sc, gait.haunch[1] + 2 * sc];
    const farShoulder = [gait.shoulder[0] - 8 * f * sc, gait.shoulder[1] + 2 * sc];
    drawLeg(farHaunch, gait.backFar, darkCoat, false, seed + 1, false);
    drawLeg(farShoulder, gait.frontFar, darkCoat, true, seed + 5, false);

    // Bushy organic swaying tail with soft pale tip
    const hx = gait.haunch[0], hy = gait.haunch[1] + breath * 0.4;
    const sw = (gait.tailSway || 0) * 18 * sc;
    const tailPts = [
      [hx - 4 * f * sc, hy - 9 * sc],
      [hx - 24 * f * sc, hy - 3 * sc + sw * 0.35],
      [hx - 48 * f * sc, hy + 8 * sc + sw * 0.72],
      [hx - 66 * f * sc, hy + 21 * sc + sw],
      [hx - 54 * f * sc, hy + 33 * sc + sw],
      [hx - 30 * f * sc, hy + 21 * sc + sw * 0.6],
      [hx - 14 * f * sc, hy + 10 * sc + sw * 0.25],
    ];
    paintMass(ctx, tailPts, darkCoat, { seed: seed + 10, lightDir, hatchAlpha: 0.24, corner: 1.8 });
    paintMass(ctx, [
      [hx - 48 * f * sc, hy + 14 * sc + sw * 0.8],
      [hx - 64 * f * sc, hy + 22 * sc + sw],
      [hx - 54 * f * sc, hy + 30 * sc + sw],
      [hx - 40 * f * sc, hy + 22 * sc + sw * 0.75],
    ], ruffColor, { seed: seed + 11, inkWidth: 0, hatchAlpha: 0, corner: 1.6 });

    // Organic S-curved wolf torso (deep chest, tucked waist, muscular haunch)
    const sx = gait.shoulder[0], sy = gait.shoulder[1] + breath;
    const arch = gait.spineArch || 0;
    const torsoPts = [
      [hx - 14 * f * sc, hy - 10 * sc],
      [hx + (sx - hx) * 0.30, Math.min(hy, sy) - 15 * sc - arch * 0.65],
      [(hx + sx) * 0.5, Math.min(hy, sy) - 19 * sc - arch],
      [sx - 6 * f * sc, sy - 25 * sc],
      [sx + 8 * f * sc, sy - 23 * sc],
      [sx + 16 * f * sc, sy - 16 * sc],
      [sx + 20 * f * sc, sy - 6 * sc],
      [sx + 18 * f * sc, sy + 6 * sc],
      [sx + 14 * f * sc, sy + 16 * sc],
      [(hx + sx) * 0.5, hy + 7 * sc],
      [hx - 2 * f * sc, hy + 11 * sc],
      [hx - 10 * f * sc, hy + 14 * sc],
    ];
    paintMass(ctx, torsoPts, color, { seed: seed + 12, lightDir, rimColor, hatchAlpha: 0.24, corner: 1.8 });

    // Fur: dry-brush streaks along the spine and flank, so the coat is a
    // painted surface instead of one flat polygon of colour.
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 8 * sc;
      const furPts = [
        [hx + 4 * f * sc, hy - 6 * sc + off],
        [hx + (sx - hx) * 0.25, (hy + sy) * 0.5 - 14 * sc + off],
        [(hx + sx) * 0.5, (hy + sy) * 0.5 - 10 * sc + off],
        [sx - (sx - hx) * 0.25, (hy + sy) * 0.5 - 6 * sc + off],
        [sx - 6 * f * sc, sy - 4 * sc + off],
      ];
      dryBrush(ctx, furPts, colorMix(color, '#e8eef6', 0.26), 6 * sc, {
        seed: seed + 41 + i * 5, alpha: 0.13, bristles: 4, spread: 0.5,
      });
    }

    // Soft silver chest ruff blended seamlessly into chest/neck/shoulder (no hard cutout border)
    const ruffPts = [
      [sx - 4 * f * sc, sy - 18 * sc],
      [sx + 10 * f * sc, sy - 20 * sc],
      [sx + 22 * f * sc, sy - 8 * sc],
      [sx + 20 * f * sc, sy + 6 * sc],
      [sx + 11 * f * sc, sy + 18 * sc],
      [sx - 3 * f * sc, sy + 14 * sc],
      [sx - 8 * f * sc, sy - 2 * sc],
    ];
    paintMass(ctx, ruffPts, ruffColor, { seed: seed + 15, lightDir, inkWidth: 0, hatchAlpha: 0.10, corner: 1.8 });

    drawLeg(gait.haunch, gait.backNear, color, false, seed + 20, true);
    drawLeg(gait.shoulder, gait.frontNear, color, true, seed + 25, true);

    // Subtle dry-brush fur strokes bridging shoulder & haunch into the torso
    // (no solid oval patch that creates a dark shading ring)
    dryBrush(ctx, [
      [hx - 6 * f * sc, hy - 8 * sc],
      [hx + 2 * f * sc, hy],
      [hx + 6 * f * sc, hy + 10 * sc],
    ], colorMix(color, '#d8e0ea', 0.18), 7 * sc, { seed: seed + 27, alpha: 0.22, bristles: 4, spread: 0.5 });
    dryBrush(ctx, [
      [sx - 4 * f * sc, sy - 9 * sc],
      [sx + 2 * f * sc, sy],
      [sx + 5 * f * sc, sy + 9 * sc],
    ], colorMix(color, '#d8e0ea', 0.18), 7 * sc, { seed: seed + 28, alpha: 0.22, bristles: 4, spread: 0.5 });

    // Sculpted Wolf Head + Organic Curved Articulated Jaw
    ctx.save();
    ctx.translate(sx + 18 * f * sc, sy - 18 * sc);
    ctx.scale(f * sc, sc);
    ctx.rotate(-0.07 + Math.sin(t * 1.8) * 0.03 + jawOpen * 0.05);

    // Back ear (organic curved silhouette)
    ctx.save(); ctx.rotate(-earTwitch);
    paintMass(ctx, [[-6, -16], [-2, -31], [4, -44], [9, -36], [13, -24], [15, -14]], darkCoat, { seed: seed + 30, inkWidth: 1.2, corner: 1.5 });
    ctx.restore();

    // Organic tapered lower jaw (curved chin, NOT a blocky gray box!)
    ctx.save();
    ctx.translate(0, 3);
    ctx.rotate(jawOpen * 0.42);
    if (jawOpen > 0.08) {
      ctx.fillStyle = '#4c1b1a';
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(31, -1); ctx.lineTo(24, -10 * jawOpen); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c45b55';
      ctx.beginPath(); ctx.ellipse(15, -1, 9, 2.5 + jawOpen * 2.5, -0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f6efe0';
      ctx.beginPath(); ctx.moveTo(24, -1); ctx.lineTo(26, -6.5); ctx.lineTo(28, -1); ctx.fill();
    }
    paintMass(ctx, [[-6, -1], [14, -2], [33, -1], [31, 4], [21, 8], [7, 9], [-5, 6]], '#78828e', { seed: seed + 32, inkWidth: 1.2, wobAmp: 0.25, corner: 1.6 });
    ctx.restore();

    // Sculpted upper skull & tapered snout
    const skullPts = [
      [-20, 6], [-21, -6], [-16, -16], [-6, -22], [4, -23], [14, -18], [22, -11],
      [31, -8], [41, -6], [45, -2], [42, 3], [30, 5], [14, 5], [2, 8], [-8, 9],
    ];
    paintMass(ctx, skullPts, color, { seed: seed + 35, lightDir, rimColor, hatchAlpha: 0.22, corner: 1.6 });
    // Subtle blended cheek fur sweep (mid-tone so it integrates naturally into the jaw)
    paintMass(ctx, [[-17, 1], [-8, -1], [0, 4], [-5, 10], [-14, 9]], colorMix(color, ruffColor, 0.42), { seed: seed + 36, inkWidth: 0, hatchAlpha: 0, corner: 1.6 });
    if (jawOpen > 0.10) {
      ctx.fillStyle = '#f6f0e2';
      ctx.beginPath(); ctx.moveTo(27, 4); ctx.lineTo(29, 10); ctx.lineTo(31, 4); ctx.fill();
    }
    // Wet black nose
    ctx.fillStyle = '#15181c';
    ctx.beginPath(); ctx.ellipse(43, -2, 4.5, 3.5, 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(42, -3.1, 1.2, 0, TAU); ctx.fill();

    // Front ear (organic curved silhouette + soft inner tuft)
    ctx.save(); ctx.rotate(earTwitch);
    paintMass(ctx, [[-15, -12], [-13, -29], [-8, -45], [-2, -35], [4, -23], [6, -14]], color, { seed: seed + 38, lightDir, inkWidth: 1.3, corner: 1.5 });
    paintMass(ctx, [[-10, -18], [-8, -32], [-5, -35], [-1, -24], [0, -18]], '#6e6a6e', { seed: seed + 39, inkWidth: 0, corner: 1.5 });
    ctx.restore();

    // Glowing amber eye + sculpted dark brow ridge
    ctx.save();
    ctx.fillStyle = 'rgba(255,190,64,0.32)';
    ctx.beginPath(); ctx.arc(13, -9, 9, 0, TAU); ctx.fill();
    paintMass(ctx, [[6, -10], [13, -15], [21, -8], [13, -4]], eyeColor, { seed: seed + 40, inkWidth: 1.1, hatchAlpha: 0, corner: 1.2 });
    ctx.fillStyle = '#140e09';
    ctx.beginPath(); ctx.ellipse(14, -9.5, 1.7, 3.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath(); ctx.arc(12.2, -11, 1.1, 0, TAU); ctx.fill();
    // Expressive hooded brow ridge
    ctx.strokeStyle = darkCoat; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(4, -12.5); ctx.quadraticCurveTo(13, -17.5, 22.5, -10.5); ctx.stroke();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  // ==================== 5. CINEMATIC POST-GRADE ====================
  let _cachedPaper = null;
  function gradeFrame(ctx, W, H, opts = {}) {
    const {
      paperAlpha = 0.13,
      frame = 0,
      vignette = 0.34,
      scopeBar = 28,
      tintColor = null,
      tintAlpha = 0.08,
    } = opts;
    if (!_cachedPaper) _cachedPaper = makePaperTexture(404);
    ctx.save();
    if (tintColor) {
      ctx.fillStyle = tintColor;
      ctx.globalAlpha = tintAlpha;
      ctx.fillRect(0, 0, W, H);
    }
    if (paperAlpha > 0) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = paperAlpha;
      const pat = ctx.createPattern(_cachedPaper, 'repeat');
      if (pat) {
        // Animate the grain so it reads as film grain, not as a printed page.
        // Deterministic in the frame index, so re-rendering a frame is stable.
        const f = Math.floor(frame);
        const ox = (f * 37) % 97, oy = (f * 61) % 89;
        if ((ox || oy) && typeof pat.setTransform === 'function' && typeof DOMMatrix !== 'undefined')
          pat.setTransform(new DOMMatrix([1, 0, 0, 1, ox, oy]));
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    if (vignette > 0) {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.42, W * 0.5, H * 0.5, W * 0.66);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(8,10,12,${vignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    if (scopeBar > 0) {
      ctx.fillStyle = '#07090b';
      ctx.fillRect(0, 0, W, scopeBar);
      ctx.fillRect(0, H - scopeBar, W, scopeBar);
    }
    ctx.restore();
  }

  root.Cinema = {
    pchip,
    gaitBiped,
    gaitStones,
    gaitQuadruped,
    visemeAt,
    VISEME_SHAPES,
    drawHuman,
    drawWolf,
    paint: {
      paperTex: makePaperTexture,
      mass: paintMass,
      dryBrush,
      limb: paintLimb,
      boot: paintBoot,
      contact: paintContact,
      canopy: paintCanopy,
      face: paintFace,
      grade: gradeFrame,
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
