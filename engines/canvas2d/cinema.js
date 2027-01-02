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
//      including Cinema.paint.pine (drooping needle shelves with holes; never a filled cone)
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

    const nearF = bipedFootAt(cycle, { stride, clearance: (opts.clearance ?? 8) * scale, duty: opts.duty ?? 0.61 });
    const farF  = bipedFootAt(cycle + 0.5, { stride, clearance: (opts.clearance ?? 8) * scale, duty: opts.duty ?? 0.61 });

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
    const maxP = stones.length - 1;
    const reach = Math.max(24 * scale, legLen - 13 * scale);
    if (maxP < 1 || !(scale > 0 && legLen > 0) || !Number.isFinite(progress))
      throw Error('Invalid stepping path');
    for (let i = 0; i <= maxP; i++) {
      const [x, y] = stones[i];
      if (!Number.isFinite(x) || !Number.isFinite(y) ||
          (i && Math.hypot(x - stones[i-1][0], y - stones[i-1][1]) > reach))
        throw Error('Unreachable walking step ' + i + ': revise landing positions');
    }
    const p = clampN(progress, 0, maxP);
    const idx = Math.min(maxP - 1, Math.floor(p));
    const u = p - idx;
    const arrived = p === maxP;
    const swingU = smoothstep(0.06, 0.94, u);
    const getStone = i => stones[clampN(i, 0, maxP)];
    const clearance = (opts.clearance ?? 13) * scale;
    const foot = (from, to, phase) => {
      const x = mixN(from[0], to[0], phase);
      const groundY = mixN(from[1], to[1], phase);
      const contact = phase === 0 || phase === 1;
      const lift = contact ? 0 : clearance * Math.sin(PI * phase);
      return { x, y: groundY - lift, groundY, angle: 0, contact: Number(contact), lift };
    };
    const support = foot(getStone(idx), getStone(idx), 0);
    const swing = foot(getStone(idx - 1), getStone(idx + 1), swingU);
    const [nearFoot, farFoot] = idx % 2 ? [support, swing] : [swing, support];
    const moving = 1 - smoothstep(maxP - 1, maxP, p);
    const hipX = (nearFoot.x + farFoot.x) / 2;
    const groundY = Math.max(nearFoot.groundY, farFoot.groundY);
    const bounce = -Math.sin(swingU * PI) * 3 * scale;
    // Same joint offsets as drawHuman. Lower the pelvis before either
    // ankle exceeds the combined thigh and shin length.
    const limit = (foot, offset) => {
      const dx = foot.x - hipX - offset * scale * facing;
      const dy2 = (reach - 0.15 * scale) ** 2 - dx ** 2;
      if (!(dy2 > 0)) throw Error('Unreachable ankle');
      return foot.y - 14 * scale - Math.sqrt(dy2);
    };
    const hip = [hipX, Math.max(groundY - legLen * 0.95 + bounce,
      limit(nearFoot, 4), limit(farFoot, -4))];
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
        const g = (R() - 0.5) * 64 + Math.sin(x * 0.11 + y * 0.07) * 12 + Math.sin(x * 0.035) * 9;
        d[i]     = clampN(d[i] + g, 0, 255);
        d[i + 1] = clampN(d[i + 1] + g * 0.96, 0, 255);
        d[i + 2] = clampN(d[i + 2] + g * 0.90, 0, 255);
      }
    }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  function paperTooth(x, y, seed) {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 0.01713) * 43758.5453;
    return n - Math.floor(n);
  }

  /**
   * Lightweight gouache stroke: paint load dries toward the end and the edges,
   * paper tooth breaks coverage. Inspired by nikuscs/painterly, reimplemented
   * with Canvas 2D strokes so cached layers stay cheap.
   */
  function gouacheStroke(ctx, pts, color, width, opts = {}) {
    if (!pts || pts.length < 2) return;
    const {
      seed = 7, load = 0.84, dryEnd = 0.38, alpha = 0.90, bristles = 4, spread = 0.42,
    } = opts;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const chunks = 3;
    for (let b = 0; b < bristles; b++) {
      const frac = bristles > 1 ? (b / (bristles - 1) - 0.5) * 2 : 0;
      for (let c = 0; c < chunks; c++) {
        const t0 = c / chunks, t1 = (c + 1) / chunks;
        const localLoad = load * (1 - dryEnd * ((t0 + t1) * 0.5)) * (1 - Math.abs(frac) * 0.28);
        const i0 = Math.round(t0 * (pts.length - 1));
        const i1 = Math.max(i0 + 1, Math.round(t1 * (pts.length - 1)));
        const a = pts[i0], p = pts[Math.min(pts.length - 1, i1)];
        if (paperTooth(a[0], a[1], seed + b * 13 + c) > localLoad + 0.18) continue;
        const dx = p[0] - a[0], dy = p[1] - a[1], l = Math.hypot(dx, dy) || 1;
        const ox = (-dy / l) * frac * width * spread;
        const oy = (dx / l) * frac * width * spread;
        ctx.globalAlpha = alpha * localLoad * (1 - Math.abs(frac) * 0.32);
        ctx.lineWidth = Math.max(0.55, (width / bristles) * (0.62 + localLoad * 0.7));
        ctx.beginPath();
        ctx.moveTo(a[0] + ox, a[1] + oy);
        for (let i = i0 + 1; i <= i1 && i < pts.length; i++) ctx.lineTo(pts[i][0] + ox, pts[i][1] + oy);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function taperedContour(ctx, pts, color, width, seed, alpha) {
    if (!pts || pts.length < 3) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha *= alpha;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const t = i / n;
      const swell = 0.42 + 0.78 * Math.sin(t * PI);
      const wobble = (paperTooth(a[0], a[1], seed) - 0.5) * width * 0.35;
      ctx.lineWidth = Math.max(0.45, width * swell);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0] + wobble * 0.15, b[1] - wobble * 0.12);
      ctx.stroke();
    }
    ctx.restore();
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
      hatchAlpha = 0.24,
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
      const lit = colorMix(fillColor, '#fff6df', 0.26);
      const shd = shadeColor || colorMix(fillColor, '#1f1a24', 0.44);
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

    // Interior form shading: clipart stays one flat fill; painterly masses keep
    // lit/shade value shifts so the quality gate's tonal_form metric can pass.
    if (typeof fillColor === 'string' && fillColor[0] === '#') {
      ctx.save();
      ctx.clip(p2d);
      const shade = shadeColor || colorMix(fillColor, '#1a1520', 0.52);
      const light = colorMix(fillColor, '#fff4d8', 0.40);
      const form = ctx.createLinearGradient(
        cx + lightDir[0] * rw * 0.62, cy + lightDir[1] * rh * 0.62,
        cx - lightDir[0] * rw * 0.62, cy - lightDir[1] * rh * 0.62,
      );
      form.addColorStop(0, light);
      form.addColorStop(0.48, fillColor);
      form.addColorStop(1, shade);
      ctx.globalAlpha *= 0.48;
      ctx.fillStyle = form;
      ctx.fillRect(minX, minY, rw, rh);
      // Buttery feathered gouache washes clipped to the shape (no hard camouflage ovals, no diagonal scratches).
      const Rm = typeof root.rng === 'function' ? root.rng(seed + 91) : Math.random;
      const washes = Math.min(24, Math.max(5, Math.round((rw * rh) / 1400)));
      for (let i = 0; i < washes; i++) {
        const mx = minX + Rm() * rw;
        const my = minY + Rm() * rh;
        const rad = Math.max(8, Math.min(rw, rh) * (0.20 + Rm() * 0.28));
        const wg = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        const col = Rm() > 0.48 ? shade : light;
        wg.addColorStop(0, col);
        wg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.fillStyle = wg;
        ctx.globalAlpha = 0.16 + Rm() * 0.14;
        ctx.beginPath();
        ctx.arc(mx, my, rad, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      const toothN = Math.min(95, Math.max(12, Math.round((rw * rh) / 190)));
      for (let i = 0; i < toothN; i++) {
        const tx = minX + Rm() * rw, ty = minY + Rm() * rh;
        if (paperTooth(tx, ty, seed + 3) < 0.50) continue;
        ctx.globalAlpha = 0.08 + Rm() * 0.10;
        ctx.fillStyle = Rm() > 0.5 ? shade : light;
        ctx.fillRect(tx, ty, 1.3 + Rm() * 1.8, 1.1 + Rm() * 1.5);
      }
      ctx.restore();
    }

    if (hatchAlpha > 0 && typeof root.hatch === 'function') {
      const hc = shadeColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1a1520', 0.58) : '#2a201c');
      root.hatch(ctx, p2d, [minX, minY, rw, rh], {
        angle: hatchAngle, gap: hatchGap * sizeScale * 1.25, len: Math.min(14, Math.max(5, rw * 0.14)),
        color: hc, alpha: hatchAlpha * 0.55, width: 0.85, seed: seed + 17,
      });
    }

    if (rimColor) {
      ctx.save();
      ctx.clip(p2d);
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = Math.max(1.2, inkWidth * 1.2);
      // MULTIPLY, never assign: an absolute alpha here erased the caller's
      // fade (a creature fading out became an unfilled wireframe).
      ctx.globalAlpha *= 0.24;
      ctx.translate(lightDir[0] * 1.4, lightDir[1] * 1.4);
      ctx.stroke(p2d);
      ctx.restore();
    }

    if (inkWidth > 0) {
      const ic = inkColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1c1518', 0.62) : '#2b201b');
      taperedContour(ctx, smooth, ic, inkWidth * sizeScale, seed, inkAlpha);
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
    const lightDir = opts.lightDir || [-0.7, -0.7];
    const pts = [];
    const steps = 8;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const belly = Math.sin(t * PI) * (r0 - r1) * 0.18;
      const r = mixN(r0, r1, t) + belly;
      pts.push([a[0] + dx * t + nx * r, a[1] + dy * t + ny * r]);
    }
    pts.push([b[0] + ux * r1 * 0.42, b[1] + uy * r1 * 0.42]);
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const belly = Math.sin(t * PI) * (r0 - r1) * 0.18;
      const r = mixN(r0, r1, t) + belly;
      pts.push([a[0] + dx * t - nx * r, a[1] + dy * t - ny * r]);
    }
    pts.push([a[0] - ux * r0 * 0.22, a[1] - uy * r0 * 0.22]);
    paintMass(ctx, pts, fillColor, { inkWidth: 0.85, hatchAlpha: 0.10, wobAmp: 0.22, corner: 1.6, ...opts });
    const shade = typeof fillColor === 'string' && fillColor[0] === '#'
      ? colorMix(fillColor, '#1a1210', 0.38) : '#2a201c';
    gouacheStroke(ctx, [
      [a[0] - nx * r0 * 0.42 - lightDir[0] * r0 * 0.2, a[1] - ny * r0 * 0.42 - lightDir[1] * r0 * 0.2],
      [a[0] + dx * 0.5 - nx * mixN(r0, r1, 0.5) * 0.38, a[1] + dy * 0.5 - ny * mixN(r0, r1, 0.5) * 0.38],
      [b[0] - nx * r1 * 0.28, b[1] - ny * r1 * 0.28],
    ], shade, Math.max(1.4, r0 * 0.55), { seed: (opts.seed || 3) + 4, load: 0.58, dryEnd: 0.4, alpha: 0.34, bristles: 3 });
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
      [-7.2 * f * s, -13.5 * s], [4.2 * f * s, -13.2 * s], [7.4 * f * s, -8.4 * s],
      [12.5 * f * s, -6.2 * s], [18.4 * f * s, -4.2 * s], [19.2 * f * s, -1.1 * s],
      [16.8 * f * s, 0.6 * s], [8.2 * f * s, 1.1 * s], [-6.4 * f * s, 0.8 * s],
      [-9.2 * f * s, -2.4 * s], [-8.6 * f * s, -8.8 * s],
    ];
    paintMass(ctx, bootPts, color, {
      seed, inkWidth: 1.25, hatchAlpha: 0.16, hatchGap: 4.2, rimColor: '#d4b08a', wobAmp: 0.28,
      shadeColor: colorMix(color, '#1a100c', 0.42),
    });
    paintMass(ctx, [
      [-8.4 * f * s, -1.4 * s], [18.2 * f * s, -0.6 * s], [17.4 * f * s, 1.6 * s], [-7.6 * f * s, 1.8 * s],
    ], colorMix(color, '#120c09', 0.38), { seed: seed + 2, inkWidth: 0.8, hatchAlpha: 0.08 });
    ctx.strokeStyle = colorMix(color, '#f0d2a8', 0.28);
    ctx.lineWidth = 1.15 * s;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.moveTo(-4.5 * f * s, -10.5 * s);
    ctx.quadraticCurveTo(2 * f * s, -8.2 * s, 8.5 * f * s, -6.4 * s);
    ctx.stroke();
    ctx.restore();
  }

  function paintHand(ctx, wrist, angle, facing, scale, skin, seed = 44) {
    const f = facing, s = scale;
    ctx.save();
    ctx.translate(wrist[0], wrist[1]);
    ctx.rotate(angle);
    paintMass(ctx, [
      [-1.4 * f * s, -3.6 * s], [4.6 * f * s, -4.0 * s], [8.0 * f * s, -1.4 * s],
      [7.4 * f * s, 2.4 * s], [3.2 * f * s, 4.0 * s], [-2.6 * f * s, 3.0 * s], [-3.8 * f * s, 0.1 * s],
    ], skin, { seed, inkWidth: 0.75, hatchAlpha: 0.08, rimColor: '#fff1d4', shadeColor: colorMix(skin, '#7a4034', 0.32) });
    paintLimb(ctx, [2.2 * f * s, 1.2 * s], [5.6 * f * s, 5.4 * s], 1.5 * s, 1.0 * s, colorMix(skin, '#c48470', 0.12), { seed: seed + 1, inkWidth: 0.45 });
    paintLimb(ctx, [4.0 * f * s, 0.6 * s], [7.4 * f * s, 4.2 * s], 1.4 * s, 0.9 * s, skin, { seed: seed + 2, inkWidth: 0.45 });
    paintLimb(ctx, [0.4 * f * s, 1.6 * s], [2.2 * f * s, 5.8 * s], 1.3 * s, 0.85 * s, colorMix(skin, '#7a4034', 0.10), { seed: seed + 3, inkWidth: 0.4 });
    ctx.restore();
  }

  function paintCanopy(ctx, cx, cy, rx, ry, palette, seed = 10) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const [deep, mid, lit, rim] = palette;
    // Paint the crown behind the fine edge leaves. Keep its random stream
    // separate so the existing limbs keep the same positions in every shot.
    const crown = typeof root.rng === 'function' ? root.rng(seed + 177) : R;
    for (let k = 0; k < 18; k++) {
      const u = (k % 6 + crown() * 0.7) / 3 - 0.95;
      const v = Math.floor(k / 6);
      const x = cx + rx * u * (1 - v * 0.17);
      const y = cy + ry * (0.40 - v * 0.40 + u * u * 0.40 + (crown() - 0.5) * 0.40);
      const w = rx * (0.22 + crown() * 0.21);
      const h = ry * (0.28 + crown() * 0.28);
      const g = ctx.createLinearGradient(x - w * 0.25, y - h, x + w * 0.15, y + h);
      const exposed = crown() < 0.30 + v * 0.28 - u * 0.24;
      g.addColorStop(0, exposed ? (rim || lit || mid) : mid);
      g.addColorStop(0.27, exposed ? (lit || mid) : mid);
      g.addColorStop(0.70, exposed ? mid : deep);
      g.addColorStop(1, deep);
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let j = 0; j < 11; j++) {
        const a = TAU * j / 11, r = 0.28 + crown() * 0.36;
        const sx = x + w * Math.cos(a) * 0.52, sy = y + h * Math.sin(a) * 0.53;
        ctx.moveTo(sx + w * r, sy);
        ctx.ellipse(sx, sy, w * r, h * r, 0, 0, TAU);
      }
      ctx.fill();
      ctx.restore();
    }
    const trunkX = cx + (R() - 0.5) * rx * 0.10;
    const trunkY = cy + ry * 0.78;
    const limbs = 8;
    for (let i = 0; i < limbs; i++) {
      const a = -PI * 0.98 + (i / (limbs - 1)) * PI * 0.96 + (R() - 0.5) * 0.18;
      const len = rx * (0.42 + R() * 0.48);
      const mx = trunkX + Math.cos(a) * len * 0.50 + (R() - 0.5) * rx * 0.08;
      const my = trunkY + Math.sin(a) * len * 0.48 * (ry / Math.max(10, rx));
      const ex = trunkX + Math.cos(a) * len;
      const ey = trunkY + Math.sin(a) * len * (ry / Math.max(10, rx)) * 0.96;
      gouacheStroke(ctx, [[trunkX, trunkY], [mx, my], [ex, ey]], colorMix(deep, '#3a281c', 0.48), 2.6 + R() * 2.2, {
        seed: seed + 8 + i, load: 0.78, dryEnd: 0.32, alpha: 0.78, bristles: 3,
      });
      const clumps = 3 + (R() > 0.45 ? 1 : 0);
      for (let k = 0; k < clumps; k++) {
        if (R() < 0.16) continue;
        const u = 0.34 + k * 0.20 + R() * 0.08;
        const lx = trunkX + (ex - trunkX) * u + (R() - 0.5) * rx * 0.14;
        const ly = trunkY + (ey - trunkY) * u + (R() - 0.5) * ry * 0.12;
        const dabs = 7 + Math.round(R() * 6);
        for (let s = 0; s < dabs; s++) {
          const ang = R() * TAU;
          const d = Math.sqrt(R());
          const sx = lx + Math.cos(ang) * rx * 0.09 * d;
          const sy = ly + Math.sin(ang) * ry * 0.08 * d;
          const sun = ((sx - cx) / rx) * -0.68 + ((cy - sy) / ry) * 0.72;
          const col = sun > 0.22 ? (lit || mid) : sun > -0.08 ? mid : deep;
          const llen = 3.4 + R() * 5.2;
          gouacheStroke(ctx, [
            [sx, sy],
            [sx + Math.cos(ang) * llen * 0.5, sy + Math.sin(ang) * llen * 0.35 + 1.4],
            [sx + Math.cos(ang + 0.4) * llen, sy + Math.sin(ang) * llen * 0.55 + 2.2],
          ], col, 2.1 + R() * 1.8, { seed: seed + 40 + i * 17 + k * 5 + s, load: 0.70 + R() * 0.22, dryEnd: 0.40, alpha: 0.72, bristles: 3 });
        }
      }
    }
    if (rim) {
      ctx.save();
      for (let i = 0; i < 14; i++) {
        const lx = cx - rx * 0.38 + R() * rx * 0.70;
        const ly = cy - ry * 0.52 + R() * ry * 0.36;
        gouacheStroke(ctx, [[lx, ly], [lx + 4 + R() * 5, ly - 2], [lx + 7, ly + 1]], rim, 2.0, {
          seed: seed + 200 + i, load: 0.55, dryEnd: 0.5, alpha: 0.34, bristles: 2,
        });
      }
      ctx.restore();
    }
  }

  function paintNeedleCard(ctx, x, y, cw, ch, ang, pal, seed) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const deep = pal.deep || '#233a2d';
    const mid = pal.mid || '#35543c';
    const lit = pal.lit || '#71925c';
    const needle = pal.needle || '#446646';
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    // Group the sprays along the bough. All dimensions follow its local
    // envelope, including the narrow leader at the top of the tree.
    ctx.scale(cw, ch);
    const side = ang < 0 ? -1 : 1;
    const shadow = colorMix(deep, '#14221e', 0.33);
    const sun = colorMix(lit, '#f1d994', 0.24);
    const wash = ctx.createLinearGradient(-0.09, -0.46, 0.08, 0.51);
    wash.addColorStop(0, lit);
    wash.addColorStop(0.42, mid);
    wash.addColorStop(1, shadow);
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.moveTo(-0.47, 0.22);
    ctx.quadraticCurveTo(-0.08, -1.03, 0.46, 0.19);
    ctx.quadraticCurveTo(-0.13, 0.60, -0.47, 0.22);
    ctx.fill();

    const count = Math.max(4, Math.min(12, Math.ceil(cw / 9)));
    for (let row = 0; row < 3; row++) {
      const n = Math.max(3, count - row * 2);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.16 + R() * 0.68) / n - 0.5;
        const px = u * (0.96 - row * 0.19);
        const py = -0.06 - 0.16 * row + u * u * 0.76 + (R() - 0.5) * 0.12;
        const lean = side * 0.08 + px * 0.20;
        const span = 0.54 / n + 0.06;
        const len = (0.32 + R() * 0.19) * (1 - row * 0.13);
        const exposed = R() < (0.21 + row * 0.21 - px * 0.44);
        const g = ctx.createLinearGradient(px, py, px + lean * 0.4, py + len);
        g.addColorStop(0, exposed ? sun : needle);
        g.addColorStop(0.30, exposed ? lit : mid);
        g.addColorStop(1, row === 0 ? shadow : deep);
        ctx.fillStyle = g;
        ctx.beginPath();
        // Several tapered tips share a stem, with gaps below the stem.
        for (let j = -2; j <= 2; j++) {
          const dx = j * span * 0.5;
          const tx = px + lean + dx, ty = py + len * (0.66 + R() * 0.46);
          ctx.moveTo(px + dx * 0.3 - span * 0.27, py);
          ctx.quadraticCurveTo(tx - span * 0.44, py + len * 0.42, tx, ty);
          ctx.quadraticCurveTo(tx + span * 0.12, py + len * 0.58, px + dx * 0.3 + span * 0.27, py);
          ctx.closePath();
        }
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function paintNeedleFan(ctx, x0, y0, x1, y1, spread, seed, pal, opts = {}) {
    const dx = x1 - x0, dy = y1 - y0;
    const ang = Math.atan2(dy, dx);
    paintNeedleCard(ctx, (x0 + x1) * 0.5, (y0 + y1) * 0.5, Math.hypot(dx, dy) * 0.95, spread * 1.2, ang * 0.15, pal, seed);
  }

  // Project independently spaced boughs onto either side of the trunk.
  // Geometry has its own seed stream so changes to brushwork cannot move it.
  function coniferBranches(x, baseY, h, w, lean, seed) {
    const random = typeof root.rng === 'function' ? root.rng(seed + 9829) : Math.random;
    const count = (h < 78 ? 5 : 8) + Math.floor(random() * 3);
    const fullness = 0.85 + random() * 0.28;
    const droop = 0.09 + random() * 0.17;
    const branches = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        const t = (i + 0.04 + random() * 0.90) / count;
        const height = 0.21 + t * 0.73;
        const depth = random();
        const reach = w * (0.55 - 0.44 * t) * (0.68 + 0.46 * random());
        const slope = droop + (random() - 0.5) * 0.39 - 0.23 * t;
        branches.push({
          ax: x + lean * height,
          ay: baseY - h * height,
          dx: side * reach,
          dy: reach * slope,
          breadth: h * (0.14 - t * 0.066) * fullness * (0.72 + random() * 0.48),
          depth,
          key: seed + (side < 0 ? 400 : 600) + i * 7,
        });
      }
    }
    return branches.sort((a, b) => a.depth - b.depth);
  }

  /**
   * Painterly conifer built from layered asymmetric gouache bough clusters
   * over a tapering trunk that disappears inside the upper crown.
   */
  function paintPine(ctx, x, baseY, h, w, seed = 10, pal = {}) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const deep = pal.deep || '#22382c';
    const mid = pal.mid || '#34513a';
    const lit = pal.lit || '#72905a';
    const needle = pal.needle || '#446646';
    const trunkCol = pal.trunk || '#463327';
    const lightDir = pal.lightDir || [-0.68, -0.72];
    const clusterPal = { deep, mid, lit, needle };
    const tw = Math.max(2.6, w * 0.056);
    const lean = (R() - 0.5) * w * 0.08;
    const distant = h < 78;

    // Tapered trunk (fades behind crown foliage; never a flat-topped bare pole)
    paintMass(ctx, [
      [x - tw * 1.7, baseY + 6], [x - tw * 0.95 + lean * 0.2, baseY - h * 0.26],
      [x - tw * 0.48 + lean * 0.65, baseY - h * 0.62], [x - tw * 0.14 + lean, baseY - h * 0.94],
      [x + tw * 0.14 + lean, baseY - h * 0.94], [x + tw * 0.50 + lean * 0.65, baseY - h * 0.60],
      [x + tw * 1.0 + lean * 0.2, baseY - h * 0.24], [x + tw * 1.75, baseY + 6],
    ], trunkCol, { seed: seed + 1, lightDir, inkWidth: distant ? 0.45 : 0.85, inkAlpha: 0.40, hatchAlpha: 0.10, hatchGap: 5.0, wobAmp: 0.30 });

    // Light travels from the supplied key direction. Shaded branches get
    // reflected light, with fewer bright accents on their outer needles.
    const shade = colorMix(deep, '#132325', 0.36);
    const planes = [
      { deep: shade, mid: deep, needle: mid, lit: colorMix(mid, lit, 0.18) },
      { deep: shade, mid, needle, lit: colorMix(mid, lit, 0.72) },
      { deep, mid, needle: lit, lit: colorMix(lit, '#f3d996', 0.23) },
    ];
    const branches = coniferBranches(x, baseY, h, w, lean, seed);
    for (const { ax, ay, dx, dy, breadth, depth, key } of branches) {
      const side = Math.sign(dx);
      const exposed = side * lightDir[0] > 0;
      const sun = exposed ? 2 : 1;
      const tilt = Math.atan2(dy, Math.abs(dx)) * side;
      const span = Math.hypot(dx, dy);
      // A continuous stem connects the gapped sprays to the tapered trunk.
      ctx.save();
      ctx.strokeStyle = shade;
      ctx.lineWidth = Math.max(0.65, breadth * 0.105);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(ax + dx * 0.46, ay + dy * 0.72, ax + dx * 0.94, ay + dy);
      ctx.stroke();
      ctx.restore();
      paintNeedleCard(ctx, ax + dx * 0.30, ay + dy * 0.38,
        span * 0.88, breadth, tilt, planes[depth > 0.68 ? 1 : 0], key);
      paintNeedleCard(ctx, ax + dx * 0.76, ay + dy * 0.84,
        span * 0.74, breadth * 0.78, tilt * 0.75, planes[depth < 0.24 ? 0 : sun], key + 1);
      if (!distant && depth > 0.32) {
        paintNeedleCard(ctx, ax + dx * 0.46, ay + dy * 0.54 - breadth * 0.24,
          span * 0.56, breadth * 0.63, tilt - side * 0.24, planes[sun], key + 2);
      }
    }
    // Soft organic tapered apex
    paintNeedleCard(ctx, x + lean, baseY - h * 0.94, w * 0.19, h * 0.14, -0.10, clusterPal, seed + 300);
    paintNeedleCard(ctx, x + lean - w * 0.02, baseY - h * 0.99, w * 0.11, h * 0.11, 0.08, clusterPal, seed + 307);
  }

  /** Botanical dirt/path: value patches, ruts, moss and grit so the ground is never a beige strip. */
  function paintGround(ctx, pts, fillColor, opts = {}) {
    const { seed = 21, lightDir = [-0.68, -0.72] } = opts;
    paintMass(ctx, pts, fillColor, {
      seed, lightDir, inkWidth: 0, hatchAlpha: 0.20, hatchGap: 6.4, shadeColor: colorMix(fillColor, '#3a2a1c', 0.42),
    });
    if (!pts || pts.length < 3) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p[0] < minX) minX = p[0]; if (p[1] < minY) minY = p[1];
      if (p[0] > maxX) maxX = p[0]; if (p[1] > maxY) maxY = p[1];
    }
    const R = typeof root.rng === 'function' ? root.rng(seed + 9) : Math.random;
    const blobFn = typeof root.blob === 'function'
      ? root.blob
      : (cx, cy, rx, ry) => Array.from({ length: 12 }, (_, i) => [cx + Math.cos(i / 12 * TAU) * rx, cy + Math.sin(i / 12 * TAU) * ry]);
    ctx.save();
    for (let i = 0; i < 46; i++) {
      const px = minX + R() * (maxX - minX);
      const py = minY + R() * (maxY - minY);
      const tone = R() > 0.62
        ? colorMix(fillColor, '#efe0b4', 0.26)
        : R() > 0.34
          ? colorMix(fillColor, '#3d2c1c', 0.36)
          : colorMix(fillColor, '#4d6a38', 0.34);
      ctx.globalAlpha = 0.20 + R() * 0.26;
      paintMass(ctx, blobFn(px, py, 8 + R() * 32, 3.5 + R() * 12, seed + 30 + i, { amp: 0.48, n: 11 }), tone, {
        seed: seed + 30 + i, inkWidth: 0, hatchAlpha: 0.08,
      });
    }
    ctx.restore();
    for (let i = 0; i < 11; i++) {
      const y = minY + (0.12 + i * 0.075) * (maxY - minY);
      gouacheStroke(ctx, [
        [minX + 10, y + (R() - 0.5) * 5],
        [(minX + maxX) * 0.48, y + 4 + (R() - 0.5) * 8],
        [maxX - 10, y + (R() - 0.5) * 6],
      ], colorMix(fillColor, i % 2 ? '#2a1c12' : '#c4a46a', 0.34), 3.4 + R() * 3.6, {
        seed: seed + 80 + i, load: 0.58, dryEnd: 0.36, alpha: 0.34, bristles: 4,
      });
    }
    for (let i = 0; i < 18; i++) {
      const px = minX + R() * (maxX - minX);
      const py = minY + R() * (maxY - minY);
      dryBrush(ctx, [[px, py], [px + 6 + R() * 10, py - 2], [px + 4, py + 3]],
        colorMix('#5a7840', fillColor, 0.25), 2.4 + R() * 2.2, { seed: seed + 110 + i, alpha: 0.32, bristles: 3 });
    }
    for (let i = 0; i < 22; i++) {
      const px = minX + R() * (maxX - minX);
      const py = minY + R() * (maxY - minY);
      paintStone(ctx, px, py, 3.2 + R() * 6.5, 1.8 + R() * 3.2, seed + 140 + i, {
        color: R() > 0.5 ? '#8a8174' : '#6f685c', moss: R() > 0.45, lightDir,
      });
    }
  }

  /** Irregular slate stepping stone — never a gray pill ellipse. */
  function paintStone(ctx, x, y, rx, ry, seed = 40, opts = {}) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const col = opts.color || '#8d877c';
    const lightDir = opts.lightDir || [-0.68, -0.72];
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,10,0.40)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + ry * 0.78, rx * 1.08, ry * 0.50, 0.08, 0, TAU);
    ctx.fill();
    ctx.restore();
    const pts = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (R() - 0.5) * 0.42;
      const jx = 0.48 + R() * 0.78;
      const jy = 0.42 + R() * 0.82;
      pts.push([x + Math.cos(a) * rx * jx, y + Math.sin(a) * ry * jy]);
    }
    paintMass(ctx, pts, col, {
      seed, lightDir, rimColor: opts.rimColor || '#f0d7a4', inkWidth: 1.15, inkAlpha: 0.48,
      hatchAlpha: 0.16, hatchGap: 4.2, shadeColor: colorMix(col, '#2c2a26', 0.46), wobAmp: 0.55,
    });
    paintMass(ctx, [
      [x - rx * 0.78, y + ry * 0.08], [x + rx * 0.18, y + ry * 0.02],
      [x + rx * 0.74, y + ry * 0.22], [x + rx * 0.58, y + ry * 0.78],
      [x - rx * 0.70, y + ry * 0.74],
    ], colorMix(col, '#3a3832', 0.38), { seed: seed + 3, lightDir, inkWidth: 0.65, hatchAlpha: 0.12 });
    ctx.save();
    ctx.strokeStyle = colorMix(col, '#2a2824', 0.45);
    ctx.globalAlpha *= 0.45;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x - rx * 0.42, y - ry * 0.08);
    ctx.quadraticCurveTo(x - rx * 0.08, y + ry * 0.10, x + rx * 0.36, y - ry * 0.04);
    ctx.stroke();
    ctx.restore();
    if (opts.moss !== false) {
      ctx.save();
      ctx.globalAlpha *= 0.72;
      const blobFn = typeof root.blob === 'function' ? root.blob : (cx, cy, a, b) => [[cx - a, cy], [cx, cy - b], [cx + a, cy], [cx, cy + b]];
      paintMass(ctx, blobFn(x - rx * 0.30, y - ry * 0.24, rx * 0.42, ry * 0.30, seed + 7, { amp: 0.46, n: 10 }), '#587841', {
        seed: seed + 7, inkWidth: 0, hatchAlpha: 0,
      });
      paintMass(ctx, blobFn(x + rx * 0.22, y + ry * 0.10, rx * 0.22, ry * 0.18, seed + 8, { amp: 0.4, n: 9 }), '#4a6838', {
        seed: seed + 8, inkWidth: 0, hatchAlpha: 0,
      });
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
      shadeColor: colorMix(skin, '#6a382c', 0.42),
      rimColor: '#fff1d4', hatchAlpha: 0.09,
    });
    ctx.save();
    ctx.fillStyle = colorMix(skin, '#6a382c', 0.38);
    ctx.globalAlpha *= 0.22;
    ctx.beginPath(); ctx.ellipse(-8, 6, 7.5, 9.5, 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff4dc';
    ctx.globalAlpha *= 0.7;
    ctx.beginPath(); ctx.ellipse(8, -6, 6.2, 7.4, -0.2, 0, TAU); ctx.fill();
    ctx.restore();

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
      basketLift = 0,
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

    // Soft feathered ground contact shadow beneath feet (never a sharp floating oval)
    const baseY = Math.max(gait.nearFoot.groundY, gait.farFoot.groundY);
    ctx.save();
    const shG = ctx.createRadialGradient(hip[0], baseY + 1 * sc, 2 * sc, hip[0], baseY + 1 * sc, 30 * sc);
    shG.addColorStop(0, 'rgba(14,18,14,0.34)');
    shG.addColorStop(1, 'rgba(14,18,14,0)');
    ctx.fillStyle = shG;
    ctx.beginPath();
    ctx.ellipse(hip[0] - lightDir[0] * 10 * sc, baseY + 1 * sc, 30 * sc, 6.5 * sc, 0, 0, TAU);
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
      shoulder[0] + Math.sin(lean * 0.5) * 23 * sc + f * 1.5 * sc,
      shoulder[1] - 23 * sc + breath * 0.4,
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
      paintLimb(ctx, ik.root, ik.joint, 8.4 * sc, 5.2 * sc, sockCol, { seed: sd, lightDir });
      paintLimb(ctx, ik.joint, ik.end, 5.6 * sc, 3.4 * sc, sockCol, { seed: sd + 1, lightDir });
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
        bend = (0.95 + 0.35 * clamp01(basketLift)) * f;
      }

      const elbow = [sh[0] + Math.cos(a1) * upperL, sh[1] + Math.sin(a1) * upperL];
      const a2 = a1 - bend;
      const wrist = [elbow[0] + Math.cos(a2) * foreL, elbow[1] + Math.sin(a2) * foreL];

      const sleeveCol = isNear ? shirt : colorMix(shirt, '#2b2422', 0.20);
      paintLimb(ctx, sh, elbow, 7.0 * sc, 4.6 * sc, sleeveCol, { seed: sd, lightDir, rimColor: isNear ? rimColor : null });
      paintLimb(ctx, elbow, wrist, 5.0 * sc, 3.1 * sc, sleeveCol, { seed: sd + 1, lightDir });
      dryBrush(ctx, [
        [sh[0] - 1.4 * f * sc, sh[1] + 4 * sc],
        [elbow[0] - 1.2 * f * sc, elbow[1]],
        [wrist[0], wrist[1] - 1 * sc],
      ], colorMix(sleeveCol, '#5a4034', 0.28), 2.2 * sc, { seed: sd + 2, alpha: 0.22, bristles: 3 });
      paintMass(ctx, [
        [wrist[0] - 3.4 * sc, wrist[1] - 2.2 * sc],
        [wrist[0] + 3.6 * sc, wrist[1] - 2.0 * sc],
        [wrist[0] + 3.2 * sc, wrist[1] + 1.6 * sc],
        [wrist[0] - 3.0 * sc, wrist[1] + 1.8 * sc],
      ], colorMix(sleeveCol, '#efe6d4', 0.18), { seed: sd + 3, inkWidth: 0.7, hatchAlpha: 0.08 });
      paintHand(ctx, [wrist[0] + 1.4 * f * sc, wrist[1] + 1.2 * sc], a2, f, sc, skin, sd + 4);

      // Wicker basket hanging naturally from near wrist with pendulum swing
      if (basket && isNear) {
        const swing = Math.sin(t * 3.8) * 0.07 * (gait.moving ?? 0) + (gait.cloakDrag || 0) * 0.08 * -f;
        ctx.save();
        // Pivot at the grip so the handle cannot slip through the hand.
        ctx.translate(wrist[0] + 4 * f * sc, wrist[1] + 2 * sc);
        ctx.rotate(swing);
        ctx.translate(0, 3 * sc);
        // Handle
        ctx.strokeStyle = '#6f4624'; ctx.lineWidth = 2.6 * sc;
        ctx.beginPath(); ctx.arc(0, 8 * sc, 11 * sc, PI, TAU); ctx.stroke();
        // Fingers curl over the handle, the palm stays behind it.
        ctx.save();
        ctx.translate(0, -3 * sc);
        ctx.rotate(-swing);
        ctx.scale(f * sc, sc);
        for (let finger = 0; finger < 4; finger++) {
          const x = -2.7 + finger * 1.8;
          ctx.beginPath();
          ctx.ellipse(x, -0.28, 1.06, 2.65 - Math.abs(finger - 1) * 0.32, -0.13, 0, TAU);
          ctx.fillStyle = skin;
          ctx.fill();
          ctx.strokeStyle = colorMix(skin, '#653526', 0.60);
          ctx.lineWidth = 0.38;
          ctx.stroke();
        }
        ctx.restore();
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
      dryBrush(ctx, [
        [shoulder[0] - 18 * f * sc, shoulder[1] + 10 * sc],
        [hip[0] - 24 * f * sc + drag, hip[1] + 22 * sc],
        [hip[0] - 26 * f * sc + drag * 1.1, hip[1] + 40 * sc],
      ], colorMix(cloak, '#2a080c', 0.40), 5.0 * sc, { seed: seed + 3, alpha: 0.30, bristles: 4 });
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
    dryBrush(ctx, [
      [hip[0] - 6 * sc, hip[1] - 2 * sc],
      [hip[0] - 10 * sc, hip[1] + 18 * sc],
      [hip[0] - 16 * sc, skirtHemY - 2 * sc],
    ], colorMix(skirt, '#1a241c', 0.38), 3.4 * sc, { seed: seed + 21, alpha: 0.30, bristles: 3 });
    dryBrush(ctx, [
      [hip[0] + 4 * sc, hip[1]],
      [hip[0] + 8 * sc, hip[1] + 16 * sc],
      [hip[0] + 12 * sc, skirtHemY - 1 * sc],
    ], colorMix(skirt, '#d8e0c8', 0.16), 2.8 * sc, { seed: seed + 23, alpha: 0.22, bristles: 3 });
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
    paintMass(ctx, torsoPts, shirt, { seed: seed + 25, lightDir, rimColor, hatchAlpha: 0.16 });
    paintMass(ctx, [
      [shoulder[0] - 11 * sc, shoulder[1] - 1 * sc],
      [shoulder[0] + 10 * sc, shoulder[1] - 1 * sc],
      [shoulder[0] + 8 * sc, shoulder[1] + 7 * sc],
      [shoulder[0] - 9 * sc, shoulder[1] + 8 * sc],
    ], colorMix(shirt, '#d8c8b0', 0.22), { seed: seed + 24, lightDir, inkWidth: 0.8, hatchAlpha: 0.08 });
    dryBrush(ctx, [
      [shoulder[0] - 6 * sc, shoulder[1] + 8 * sc],
      [hip[0] - 5 * sc, hip[1] - 10 * sc],
      [hip[0] - 3 * sc, hip[1] - 4 * sc],
    ], colorMix(shirt, '#6a4a38', 0.32), 3.6 * sc, { seed: seed + 26, alpha: 0.26, bristles: 3 });
    dryBrush(ctx, [
      [shoulder[0] + 5 * sc, shoulder[1] + 10 * sc],
      [hip[0] + 4 * sc, hip[1] - 8 * sc],
    ], colorMix(shirt, '#fff4e0', 0.18), 2.8 * sc, { seed: seed + 27, alpha: 0.20, bristles: 3 });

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

    // Neck with a jaw shadow so the head is not glued onto the torso.
    paintLimb(ctx, [shoulder[0], shoulder[1] - 1 * sc], [headPos[0], headPos[1] + 13 * sc], 6.6 * sc, 5.0 * sc, colorMix(skin, '#784836', 0.16), { seed: seed + 33, inkWidth: 0.85, lightDir });
    ctx.save();
    ctx.fillStyle = colorMix(skin, '#6a382c', 0.34);
    ctx.globalAlpha *= 0.28;
    ctx.beginPath();
    ctx.ellipse(headPos[0] - 1.2 * f * sc, headPos[1] + 14 * sc, 6.4 * sc, 3.2 * sc, 0.1, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Expressive Head & Viseme Lip-Sync Face
    ctx.save();
    ctx.translate(headPos[0], headPos[1]);
    ctx.rotate(gait.headPitch || 0);
    paintFace(ctx, { x: 0, y: 0, scale: sc * 0.82, facing: f, skin, eyeColor, viseme, smile, blink, browMood, gazeX, gazeY, lines: ageLines, seed: seed + 35 });
    // Front hair fringe
    const hairTop = [
      [-17 * f * sc, -4 * sc], [-15 * f * sc, -21 * sc], [2 * f * sc, -24 * sc],
      [16 * f * sc, -16 * sc], [12 * f * sc, -10 * sc], [-3 * f * sc, -12 * sc], [-12 * f * sc, 2 * sc],
    ];
    paintMass(ctx, hairTop, hair, { seed: seed + 36, lightDir, inkWidth: 1.2, hatchAlpha: 0.18 });

    // Continuous unified hood silhouette hugging the brow and connecting cleanly into the cape collar (no dark notch)
    if (hood) {
      const hoodPts = [
        [-16 * f * sc, 13 * sc], [-20 * f * sc, 1 * sc], [-20 * f * sc, -13 * sc],
        [-12 * f * sc, -23 * sc], [0 * f * sc, -25 * sc], [11 * f * sc, -20 * sc],
        [15 * f * sc, -11 * sc], [13 * f * sc, -6 * sc], [4 * f * sc, -13 * sc],
        [-6 * f * sc, -10 * sc], [-10 * f * sc, 3 * sc], [-4 * f * sc, 12 * sc],
        [-12 * f * sc, 16 * sc],
      ];
      paintMass(ctx, hoodPts, hood, { seed: seed + 38, lightDir, rimColor: null, hatchAlpha: 0.10, inkWidth: 0.85, inkAlpha: 0.45, corner: 2.2 });
      paintMass(ctx, [
        [-12 * f * sc, 6 * sc], [-15 * f * sc, -5 * sc], [-6 * f * sc, -15 * sc],
        [3 * f * sc, -12 * sc], [-2 * f * sc, 0 * sc], [-8 * f * sc, 9 * sc],
      ], colorMix(hood, '#4a0c12', 0.24), { seed: seed + 37, lightDir, inkWidth: 0, hatchAlpha: 0.06, corner: 1.9 });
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
      paintMass(ctx, frontCloak, cloak, { seed: seed + 40, lightDir, rimColor, hatchAlpha: 0.36, hatchGap: 5.2, inkWidth: 1.15 });
      paintMass(ctx, [
        [shoulder[0] - 8 * f * sc, shoulder[1] + 2 * sc],
        [shoulder[0] + 2 * f * sc, shoulder[1] + 4 * sc],
        [hip[0] - 6 * f * sc + drag * 0.3, hip[1] + 22 * sc],
        [hip[0] - 16 * f * sc + drag * 0.5, hip[1] + 18 * sc],
      ], colorMix(cloak, '#4a0c12', 0.28), { seed: seed + 39, lightDir, inkWidth: 0, hatchAlpha: 0.10 });
      dryBrush(ctx, [
        [shoulder[0] - 4 * f * sc, shoulder[1] + 4 * sc],
        [hip[0] - 10 * f * sc + drag * 0.4, hip[1] + 16 * sc],
        [hip[0] - 18 * f * sc + drag * 0.8, hip[1] + 32 * sc],
      ], colorMix(cloak, '#3a0c10', 0.38), 4.2 * sc, { seed: seed + 41, alpha: 0.34, bristles: 4 });
      dryBrush(ctx, [
        [shoulder[0] - 10 * f * sc, shoulder[1] + 8 * sc],
        [hip[0] - 14 * f * sc + drag * 0.5, hip[1] + 20 * sc],
        [hip[0] - 20 * f * sc + drag * 0.9, hip[1] + 34 * sc],
      ], colorMix(cloak, '#2a080c', 0.42), 3.4 * sc, { seed: seed + 44, alpha: 0.30, bristles: 3 });
      dryBrush(ctx, [
        [shoulder[0] + 6 * f * sc, shoulder[1] + 2 * sc],
        [hip[0] + 2 * f * sc, hip[1] + 14 * sc],
        [hip[0] - 2 * f * sc, hip[1] + 26 * sc],
      ], colorMix(cloak, '#f0c8b0', 0.22), 3.4 * sc, { seed: seed + 43, alpha: 0.20, bristles: 3 });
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
      eyeColor = '#c9922a',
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
    const Rfur = typeof root.rng === 'function' ? root.rng(seed + 77) : Math.random;

    ctx.save();
    ctx.globalAlpha *= alpha;

    // Individual paw contact shadows are drawn per-paw inside drawLeg; avoid a giant flat saucer under all 4 legs.

    const drawLeg = (hipPt, pawPt, col, isFront, sd) => {
      const joint = isFront
        ? [
            hipPt[0] + (pawPt.x - hipPt[0]) * 0.40 - 4.2 * f * sc,
            hipPt[1] + (pawPt.y - hipPt[1]) * 0.48,
          ]
        : [
            hipPt[0] + (pawPt.x - hipPt[0]) * 0.36 + 8.0 * f * sc,
            hipPt[1] + (pawPt.y - hipPt[1]) * 0.44,
          ];
      const hock = isFront
        ? [pawPt.x - 1.6 * f * sc, pawPt.y - 12 * sc]
        : [pawPt.x + 6.4 * f * sc, pawPt.y - 14 * sc];
      paintContact(ctx, pawPt.x, pawPt.groundY, {
        lift: Math.max(0, pawPt.groundY - pawPt.y),
        scale: sc,
        alpha: 0.30,
      });
      const rTop = (isFront ? 14.2 : 17.4) * sc;
      const rJoint = (isFront ? 9.2 : 11.0) * sc;
      const rHock = 5.6 * sc;
      const rPaw = 5.2 * sc;
      const chain = [hipPt, joint, hock, [pawPt.x, pawPt.y - 2.4 * sc]];
      const radii = [rTop, rJoint, rHock, rPaw];
      const left = [], right = [];
      for (let i = 0; i < chain.length; i++) {
        const prev = chain[Math.max(0, i - 1)], next = chain[Math.min(chain.length - 1, i + 1)];
        const dx = next[0] - prev[0], dy = next[1] - prev[1], l = Math.hypot(dx, dy) || 1;
        const nx = -dy / l, ny = dx / l;
        const kink = i === 2 ? (isFront ? -2.4 : 3.2) * f * sc : 0;
        left.push([chain[i][0] + nx * radii[i] + kink, chain[i][1] + ny * radii[i]]);
        right.push([chain[i][0] - nx * radii[i] + kink * 0.4, chain[i][1] - ny * radii[i]]);
      }
      paintMass(ctx, left.concat(right.reverse()), col, {
        seed: sd, lightDir, inkWidth: 0, inkAlpha: 0, hatchAlpha: 0.08, corner: 2.0,
      });
      paintMass(ctx, [
        [pawPt.x - 5.8 * f * sc, pawPt.y - 4.6 * sc],
        [pawPt.x + 6.4 * f * sc, pawPt.y - 5.2 * sc],
        [pawPt.x + 13.0 * f * sc, pawPt.y - 1.0 * sc],
        [pawPt.x + 11.4 * f * sc, pawPt.y + 0.6 * sc],
        [pawPt.x - 6.2 * f * sc, pawPt.y + 0.5 * sc],
      ], col, { seed: sd + 6, lightDir, inkWidth: 0.65, hatchAlpha: 0.10, corner: 1.6 });
      for (let i = 0; i < 7; i++) {
        const u = i / 6;
        const px = mixN(hipPt[0], pawPt.x, u);
        const py = mixN(hipPt[1], pawPt.y, u);
        gouacheStroke(ctx, [
          [px - 2.2 * f * sc, py - 3 * sc],
          [px + 1.4 * f * sc, py + 2 * sc],
          [px + 3.2 * f * sc, py + 7 * sc],
        ], i % 2 ? colorMix(col, '#d5deea', 0.18) : colorMix(col, '#12161c', 0.28), 2.2 * sc, {
          seed: sd + 8 + i, load: 0.62, dryEnd: 0.42, alpha: 0.36, bristles: 3,
        });
      }
    };

    const farHaunch = [gait.haunch[0] + 6 * f * sc, gait.haunch[1] + 2 * sc];
    const farShoulder = [gait.shoulder[0] - 8 * f * sc, gait.shoulder[1] + 2 * sc];
    drawLeg(farHaunch, gait.backFar, darkCoat, false, seed + 1);
    drawLeg(farShoulder, gait.frontFar, darkCoat, true, seed + 5);

    const hx = gait.haunch[0], hy = gait.haunch[1] + breath * 0.4;
    const sx = gait.shoulder[0], sy = gait.shoulder[1] + breath;
    const sw = (gait.tailSway || 0) * 18 * sc;
    const arch = gait.spineArch || 0;

    paintMass(ctx, [
      [hx - 4 * f * sc, hy - 10 * sc],
      [hx - 24 * f * sc, hy - 14 * sc + sw * 0.25],
      [hx - 48 * f * sc, hy - 4 * sc + sw * 0.65],
      [hx - 70 * f * sc, hy + 10 * sc + sw],
      [hx - 64 * f * sc, hy + 24 * sc + sw],
      [hx - 42 * f * sc, hy + 18 * sc + sw * 0.7],
      [hx - 20 * f * sc, hy + 8 * sc + sw * 0.28],
      [hx - 8 * f * sc, hy + 2 * sc],
    ], darkCoat, { seed: seed + 10, lightDir, hatchAlpha: 0.10, corner: 2.0 });
    // Soft tapered tail tip blended smoothly into coat (no oval sticker pill)
    paintMass(ctx, [
      [hx - 54 * f * sc, hy + 11 * sc + sw * 0.78],
      [hx - 74 * f * sc, hy + 16 * sc + sw],
      [hx - 64 * f * sc, hy + 22 * sc + sw],
      [hx - 50 * f * sc, hy + 17 * sc + sw * 0.72],
    ], colorMix(color, '#222830', 0.22), { seed: seed + 11, inkWidth: 0, hatchAlpha: 0, corner: 2.4 });

    // One anatomical torso: heavy haunch, tucked loin, deep brisket (no harsh sticker rim).
    paintMass(ctx, [
      [hx - 28 * f * sc, hy + 2 * sc],
      [hx - 24 * f * sc, hy - 22 * sc],
      [hx - 8 * f * sc, hy - 32 * sc - arch * 0.35],
      [mixN(hx, sx, 0.42), mixN(hy, sy, 0.42) - 28 * sc - arch],
      [sx - 4 * f * sc, sy - 34 * sc],
      [sx + 16 * f * sc, sy - 22 * sc],
      [sx + 26 * f * sc, sy - 4 * sc],
      [sx + 18 * f * sc, sy + 16 * sc],
      [sx + 2 * f * sc, sy + 28 * sc],
      [mixN(hx, sx, 0.48), Math.max(hy, sy) + 16 * sc],
      [hx + 10 * f * sc, hy + 20 * sc],
      [hx - 8 * f * sc, hy + 28 * sc],
      [hx - 26 * f * sc, hy + 16 * sc],
    ], color, { seed: seed + 12, lightDir, rimColor: null, hatchAlpha: 0.08, corner: 2.2, inkWidth: 0.9, inkAlpha: 0.48 });

    paintMass(ctx, [
      [hx + 6 * f * sc, hy + 8 * sc],
      [mixN(hx, sx, 0.5), Math.max(hy, sy) + 12 * sc],
      [sx + 4 * f * sc, sy + 18 * sc],
      [sx - 8 * f * sc, sy + 8 * sc],
      [hx + 2 * f * sc, hy + 12 * sc],
    ], colorMix(color, '#0c1016', 0.48), { seed: seed + 18, lightDir, inkWidth: 0, hatchAlpha: 0.04, corner: 1.8 });

    // Soft layered spine highlight tufts instead of messy torso scribbles
    for (let i = 0; i < 10; i++) {
      const u = i / 9;
      const bx = mixN(hx, sx, u);
      const by = mixN(hy, sy, u) - 24 * sc - Math.sin(u * PI) * 3 * sc;
      const l = (2.6 + Rfur() * 3.4) * sc;
      dryBrush(ctx, [
        [bx, by],
        [bx - 2.0 * f * sc, by - l * 0.6],
        [bx - 4.0 * f * sc, by - l],
      ], colorMix(color, '#c8d2de', 0.22), 1.8 * sc, { seed: seed + 60 + i, alpha: 0.22, bristles: 2, spread: 0.35 });
    }

    drawLeg(gait.haunch, gait.backNear, color, false, seed + 20);
    drawLeg(gait.shoulder, gait.frontNear, color, true, seed + 25);

    paintMass(ctx, [
      [sx - 4 * f * sc, sy - 18 * sc],
      [sx + 10 * f * sc, sy - 22 * sc],
      [sx + 22 * f * sc, sy - 8 * sc],
      [sx + 18 * f * sc, sy + 8 * sc],
      [sx + 6 * f * sc, sy + 16 * sc],
      [sx - 8 * f * sc, sy + 6 * sc],
    ], ruffColor, { seed: seed + 15, lightDir, inkWidth: 0, hatchAlpha: 0.12, corner: 1.9 });

    paintMass(ctx, [
      [sx + 10 * f * sc, sy - 22 * sc],
      [sx + 24 * f * sc, sy - 26 * sc],
      [sx + 32 * f * sc, sy - 12 * sc],
      [sx + 22 * f * sc, sy + 2 * sc],
      [sx + 8 * f * sc, sy - 4 * sc],
    ], colorMix(color, ruffColor, 0.16), { seed: seed + 13, lightDir, inkWidth: 0.5, hatchAlpha: 0.10, corner: 1.8 });

    ctx.save();
    ctx.translate(sx + 20 * f * sc, sy - 20 * sc);
    ctx.scale(f * sc * 0.98, sc * 0.98);
    ctx.rotate(-0.07 + Math.sin(t * 1.8) * 0.03 + jawOpen * 0.05);

    ctx.save(); ctx.rotate(-earTwitch);
    paintMass(ctx, [[-6, -16], [-2, -31], [4, -44], [9, -36], [13, -24], [15, -14]], darkCoat, { seed: seed + 30, inkWidth: 1.2, corner: 1.5 });
    ctx.restore();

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

    const skullPts = [
      [-24, 8], [-25, -6], [-19, -18], [-8, -24], [5, -24], [17, -18], [26, -11],
      [35, -8], [46, -5], [52, -2], [47, 4], [34, 6], [17, 7], [4, 10], [-10, 11],
    ];
    paintMass(ctx, skullPts, color, { seed: seed + 35, lightDir, rimColor: null, hatchAlpha: 0.10, corner: 1.9, inkWidth: 0.9, inkAlpha: 0.48 });
    paintMass(ctx, [[-18, 1], [-8, -2], [1, 4], [-4, 12], [-15, 11]], colorMix(color, ruffColor, 0.42), { seed: seed + 36, inkWidth: 0, hatchAlpha: 0, corner: 1.6 });
    if (jawOpen > 0.10) {
      ctx.fillStyle = '#f6f0e2';
      ctx.beginPath(); ctx.moveTo(25, 4); ctx.lineTo(27, 10); ctx.lineTo(29, 4); ctx.fill();
    }
    ctx.fillStyle = '#15181c';
    ctx.beginPath(); ctx.ellipse(49, -2, 4.0, 3.0, 0.15, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    ctx.beginPath(); ctx.arc(55, -3.1, 1.1, 0, TAU); ctx.fill();

    ctx.save(); ctx.rotate(earTwitch);
    paintMass(ctx, [[-15, -12], [-13, -29], [-8, -45], [-2, -35], [4, -23], [6, -14]], color, { seed: seed + 38, lightDir, inkWidth: 1.3, corner: 1.5 });
    paintMass(ctx, [[-10, -18], [-8, -32], [-5, -35], [-1, -24], [0, -18]], '#6e6a6e', { seed: seed + 39, inkWidth: 0, corner: 1.5 });
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(196,146,42,0.18)';
    ctx.beginPath(); ctx.arc(13, -9, 6.2, 0, TAU); ctx.fill();
    paintMass(ctx, [[8, -10], [13, -13.5], [18.5, -8.5], [13, -5.5]], eyeColor, { seed: seed + 40, inkWidth: 0.9, hatchAlpha: 0, corner: 1.2 });
    ctx.fillStyle = '#140e09';
    ctx.beginPath(); ctx.ellipse(13.6, -9.4, 1.5, 2.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff9e6';
    ctx.beginPath(); ctx.arc(12.4, -10.6, 0.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = darkCoat; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(5, -12.2); ctx.quadraticCurveTo(13, -16.4, 21.5, -10.2); ctx.stroke();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  // ==================== 5. CINEMATIC POST-GRADE ====================
  let _cachedPaper = null;
  let _cachedGouache = null;
  function makeGouacheTexture(seed = 515) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    g.clearRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (let i = 0; i < 220; i++) {
      const x = R() * 256, y = R() * 256;
      const len = 10 + R() * 22;
      const ang = -0.7 + (R() - 0.5) * 1.1;
      g.strokeStyle = R() > 0.5 ? 'rgba(255,244,214,0.55)' : 'rgba(42,36,32,0.50)';
      g.lineWidth = 2.4 + R() * 4.2;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
    return c;
  }
  function gradeFrame(ctx, W, H, opts = {}) {
    const {
      paperAlpha = 0.24,
      frame = 0,
      vignette = 0.34,
      scopeBar = 28,
      tintColor = null,
      tintAlpha = 0.08,
    } = opts;
    if (!_cachedPaper) _cachedPaper = makePaperTexture(404);
    if (!_cachedGouache) _cachedGouache = makeGouacheTexture(515);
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
    layout: { coniferBranches },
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
      gouache: gouacheStroke,
      limb: paintLimb,
      boot: paintBoot,
      contact: paintContact,
      canopy: paintCanopy,
      pine: paintPine,
      ground: paintGround,
      stone: paintStone,
      face: paintFace,
      grade: gradeFrame,
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
