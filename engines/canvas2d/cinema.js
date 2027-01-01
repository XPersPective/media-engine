'use strict';
// ============================================================================
// Media Engine · Cinema 2D Library (engines/canvas2d/cinema.js)
// Load after core.js, studio.js, cels.js.
// Provides:
//   1. Biomechanical Biped & Quadruped Gait Kinematics (0.61 duty cycle,
//      heel-strike -> flat -> toe-off foot roll, world-locked stance, pelvis
//      bounce, spine lean, shoulder counter-twist, arm swing, cloth follow-through)
//   2. Painterly Gouache / Dry-Brush Rendering (colored variable-pressure ink,
//      multi-bristle dry-brush strokes, watercolor washes, organic foliage,
//      tapered articulated limbs, anatomically proportioned 3/4 & profile faces)
//   3. Frame-Accurate Audio Viseme Lip-Sync (rest, mbp, ah, ee, oh, oo, fv, l)
//   4. Cinematic Multi-Plane Camera & Atmospheric Color Grading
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

  // Monotone cubic Hermite curve (never overshoots keypoints — ported from biomechanical gait curves)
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

  // ==================== 1. BIOMECHANICAL GAIT ENGINE ====================
  // Foot pitch curves in degrees: negative = heel strike (toes up), 0 = flat, positive = toe push-off
  const STANCE_ANG = [[0, -19], [0.14, 0], [0.54, 0], [0.70, 8], [0.87, 27], [1, 48]];
  const SWING_ANG  = [[0, 48], [0.14, 52], [0.34, 24], [0.55, 2], [0.78, -14], [1, -19]];

  /**
   * Solve one foot's world-locked biomechanical stance/swing trajectory given continuous step cycle `s`
   * (where 1.0 unit of `s` = 1 full double-step stride of length `strideLen` px).
   * Returns { relX, liftY, footAngleRad, contact, phase }.
   */
  function bipedFootAt(cycle, opts) {
    const duty = opts.duty ?? 0.61;
    const stride = opts.stride ?? 108;
    const clearance = opts.clearance ?? 16; // low natural shoe clearance (NO karate high knees!)
    const heelLen = opts.heelLen ?? 8;
    const ballLen = opts.ballLen ?? 15;
    const s = ((cycle % 1) + 1) % 1;

    if (s < duty) {
      // STANCE: foot stays 100% locked to ground worldX while hips move forward by s * stride!
      const u = s / duty;
      const deg = pchip(STANCE_ANG, u);
      const rad = deg * DEG;
      // Foot rolls over heel (u < 0.14) and pivots up over toe ball (u > 0.54)
      let liftY = 0;
      let pivotDx = 0;
      if (deg < 0) {
        const a = -rad;
        liftY = heelLen * Math.sin(a) * 0.35;
        pivotDx = -heelLen * (1 - Math.cos(a));
      } else if (deg > 0) {
        const a = rad;
        liftY = ballLen * Math.sin(a) * 0.72;
        pivotDx = ballLen * (1 - Math.cos(a));
      }
      // Relative to hip (which moves smoothly at constant speed s * stride):
      const relX = (0.5 - u) * (stride * duty) * 0.96 + pivotDx;
      return { relX, liftY, footAngle: rad, contact: 1, stanceU: u };
    } else {
      // SWING: smooth S-curve forward recovery with gentle passing clearance
      const u = (s - duty) / (1 - duty);
      const easeU = u * u * (3 - 2 * u);
      const startX = -0.5 * (stride * duty) * 0.96;
      const endX = 0.5 * (stride * duty) * 0.96;
      const relX = mixN(startX, endX, easeU);
      const deg = pchip(SWING_ANG, u);
      // Peak clearance right around passing (u ~ 0.42), drops smoothly to heel-strike
      const liftY = clearance * Math.pow(Math.sin(PI * Math.pow(u, 0.78)), 1.6);
      const contact = u < 0.08 ? 1 - u / 0.08 : u > 0.92 ? (u - 0.92) / 0.08 : 0;
      return { relX, liftY, footAngle: deg * DEG, contact, stanceU: -1 };
    }
  }

  /**
   * World-anchored biped walk solver.
   * Pass `worldX` (current hip world X), `groundY(wx)` function (or constant Y),
   * and `scale` (character scale). Automatically computes cycle phase directly from
   * traveled distance `worldX / stride` so stance feet NEVER slide on the ground!
   *
   * Also supports optional `stones: [[x, y], ...]` mode where footsteps target exact
   * stepping-stone centers smoothly with natural heel-toe roll and zero sliding.
   */
  function gaitBiped(opts = {}) {
    const facing = opts.facing ?? 1;
    const scale = opts.scale ?? 1;
    const legLen = (opts.legLen ?? 84) * scale;
    const stride = (opts.stride ?? legLen * 1.48); // biomechanical stride ~ 1.45-1.60 * legLen
    const speedBlend = clamp01(opts.moving ?? 1); // 0 = natural relaxed stance, 1 = full stride
    const worldX = opts.worldX ?? 0;
    const originX = opts.originX ?? 0;
    const groundFn = typeof opts.groundY === 'function' ? opts.groundY : () => (opts.groundY ?? 0);

    // Phase strictly tied to world displacement => ZERO foot sliding!
    const dist = (worldX - originX) * facing;
    const cycle = opts.phase !== undefined ? opts.phase : (dist / Math.max(1, stride));
    const w = TAU * cycle;

    const nearF = bipedFootAt(cycle, { stride: stride * speedBlend, clearance: (opts.clearance ?? 15) * scale, duty: opts.duty ?? 0.61 });
    const farF  = bipedFootAt(cycle + 0.5, { stride: stride * speedBlend, clearance: (opts.clearance ?? 15) * scale, duty: opts.duty ?? 0.61 });

    // Rest stance offsets when speedBlend -> 0
    const restNearX = 9 * scale * facing;
    const restFarX  = -11 * scale * facing;

    const buildFoot = (f, restX) => {
      const wx = worldX + mixN(restX, f.relX * facing, speedBlend);
      const gy = groundFn(wx);
      const wy = gy - f.liftY * speedBlend;
      return {
        x: wx,
        y: wy,
        groundY: gy,
        angle: f.footAngle * facing * speedBlend,
        contact: mixN(1, f.contact, speedBlend),
        lift: f.liftY * speedBlend,
      };
    };

    const nearFoot = buildFoot(nearF, restNearX);
    const farFoot  = buildFoot(farF, restFarX);

    // Double-frequency pelvis bounce: drops on DOWN pose (cycle ~0.12 & 0.62), rises on PASSING/UP (0.37 & 0.87)
    const bounceAmp = (opts.bounce ?? 4.2) * scale * speedBlend;
    const pelvisBounce = -Math.cos(2 * (w - 0.30 * TAU)) * bounceAmp;
    // Slight hip sink if stride stretches near max reach
    const baseGround = Math.max(nearFoot.groundY, farFoot.groundY);
    const hipHeight = legLen * 0.945 - (opts.crouch ?? 0) * legLen;
    const hip = [worldX, baseGround - hipHeight + pelvisBounce];

    // Upper body biomechanics: subtle forward lean, chest counter-twist, head stabilization
    const spineLean = ((opts.lean ?? 0.055) * speedBlend + 0.015 * Math.cos(2 * w) * speedBlend) * facing;
    const headPitch = -spineLean * 0.55 + Math.cos(2 * w) * 0.018 * speedBlend;
    const chestTwist = -Math.cos(w - 0.14) * speedBlend; // -1..+1 counter-rotation to hips

    // Natural opposing arm swing (arms swing opposite to same-side leg, with forearm lag)
    const armAmp = (opts.armSwing ?? 0.38) * speedBlend;
    const nearArm = {
      shoulderAngle: (-Math.cos(w - 0.14) * armAmp + 0.06) * facing,
      elbowBend: (0.24 + 0.14 * Math.max(0, -Math.cos(w - 0.35))) * speedBlend + 0.12,
    };
    const farArm = {
      shoulderAngle: (Math.cos(w - 0.14) * armAmp + 0.06) * facing,
      elbowBend: (0.24 + 0.14 * Math.max(0, Math.cos(w - 0.35))) * speedBlend + 0.12,
    };

    // Secondary cloak/hair drag inertia (lags behind hip bounce & forward speed)
    const cloakDrag = speedBlend * (0.45 + 0.18 * Math.sin(2 * w - 0.9));

    return {
      hip,
      nearFoot,
      farFoot,
      pelvisBounce,
      spineLean,
      headPitch,
      chestTwist,
      nearArm,
      farArm,
      cloakDrag,
      cycle,
      facing,
      legLen,
    };
  }

  /**
   * Exact stone-to-stone walk planner using real heel-toe roll & torso biomechanics.
   * Each stone in `stones` is [worldX, worldY]. `progress` goes from 0 .. stones.length-1.
   */
  function gaitStones(stones, progress, opts = {}) {
    const facing = opts.facing ?? 1;
    const scale = opts.scale ?? 1;
    const legLen = (opts.legLen ?? 84) * scale;
    const maxP = Math.max(0, stones.length - 1);
    const p = clampN(progress, 0, maxP);
    const idx = Math.min(maxP, Math.floor(p));
    const u = p - idx;
    const arrived = p >= maxP - 0.02;

    // Gentle double-support overlap: 0..0.14 both planted, 0.14..0.86 smooth swing, 0.86..1.0 settle
    const swingU = smoothstep(0.10, 0.88, u);
    const getStone = (i) => stones[clampN(i, 0, maxP)];

    const clearance = (opts.clearance ?? 14) * scale; // modest step lift!
    let nearFoot, farFoot;
    const makePlanted = (pt, rollDeg = 0) => ({
      x: pt[0], y: pt[1], groundY: pt[1],
      angle: rollDeg * DEG * facing, contact: 1, lift: 0,
    });
    const makeSwing = (fromPt, toPt, su) => {
      const x = mixN(fromPt[0], toPt[0], su);
      const gy = mixN(fromPt[1], toPt[1], su);
      const lift = clearance * Math.pow(Math.sin(PI * Math.pow(su, 0.82)), 1.5);
      const ang = mixN(26, -15, su) * DEG * facing;
      return { x, y: gy - lift, groundY: gy, angle: ang, contact: su < 0.08 || su > 0.92 ? 0.8 : 0, lift };
    };

    if (arrived) {
      const last = getStone(maxP);
      nearFoot = makePlanted([last[0] + 8 * scale * facing, last[1]], 0);
      farFoot  = makePlanted([last[0] - 9 * scale * facing, last[1]], 0);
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
    const bounce = moving * (-Math.sin(swingU * PI) * 4.0 * scale);
    const hip = [hipX, groundY - legLen * 0.935 + bounce];
    const w = PI * p;
    return {
      hip,
      nearFoot,
      farFoot,
      pelvisBounce: bounce,
      spineLean: (0.06 * moving) * facing,
      headPitch: -0.03 * moving,
      chestTwist: Math.cos(w) * moving,
      nearArm: { shoulderAngle: Math.cos(w) * 0.30 * moving * facing, elbowBend: 0.28 },
      farArm:  { shoulderAngle: -Math.cos(w) * 0.30 * moving * facing, elbowBend: 0.28 },
      cloakDrag: 0.35 * moving,
      facing,
      legLen,
      arrived,
    };
  }

  /**
   * Quadruped (wolf / dog / fox / horse) natural stalking/trotting gait.
   * Returns 4 world-locked paws (frontNear, frontFar, backNear, backFar), shoulder & haunch heave.
   */
  function gaitQuadruped(opts = {}) {
    const facing = opts.facing ?? -1;
    const scale = opts.scale ?? 1;
    const worldX = opts.worldX ?? 0;
    const originX = opts.originX ?? 0;
    const bodyLen = (opts.bodyLen ?? 92) * scale;
    const legLen = (opts.legLen ?? 58) * scale;
    const stride = opts.stride ?? legLen * 1.45;
    const moving = clamp01(opts.moving ?? 1);
    const groundFn = typeof opts.groundY === 'function' ? opts.groundY : () => (opts.groundY ?? 0);
    const cycle = opts.phase !== undefined ? opts.phase : ((worldX - originX) * facing / Math.max(1, stride));

    // Lateral walking sequence: back-far (0.0) -> front-far (0.25) -> back-near (0.5) -> front-near (0.75)
    const paw = (anchorOffX, phaseShift) => {
      const f = bipedFootAt(cycle + phaseShift, { stride: stride * 0.78 * moving, clearance: 11 * scale, duty: 0.68 });
      const wx = worldX + anchorOffX * facing + f.relX * facing * moving;
      const gy = groundFn(wx);
      return { x: wx, y: gy - f.liftY * moving, groundY: gy, angle: f.footAngle * facing * moving, contact: mixN(1, f.contact, moving) };
    };

    const frontNear = paw( bodyLen * 0.44, 0.75);
    const frontFar  = paw( bodyLen * 0.40, 0.25);
    const backNear  = paw(-bodyLen * 0.44, 0.50);
    const backFar   = paw(-bodyLen * 0.48, 0.00);

    const w = TAU * cycle;
    const gy = groundFn(worldX);
    const shoulder = [worldX + bodyLen * 0.42 * facing, gy - legLen * 0.94 + Math.sin(2 * w) * 2.5 * scale * moving];
    const haunch   = [worldX - bodyLen * 0.44 * facing, gy - legLen * 0.92 + Math.sin(2 * w + 1.1) * 2.5 * scale * moving];
    return { shoulder, haunch, frontNear, frontFar, backNear, backFar, tailSway: Math.sin(w - 0.6) * 0.25, facing, legLen };
  }

  // ==================== 2. AUDIO VISEME EVALUATOR ====================
  const VISEME_SHAPES = {
    rest: { open: 0.0, wide: 0.0, round: 0.0, press: 0.0, fv: 0.0 },
    mbp:  { open: 0.0, wide: 0.05, round: 0.0, press: 1.0, fv: 0.0 },
    fv:   { open: 0.14, wide: 0.25, round: 0.0, press: 0.2, fv: 1.0 },
    l:    { open: 0.34, wide: 0.18, round: 0.05, press: 0.0, fv: 0.0 },
    ee:   { open: 0.32, wide: 0.85, round: 0.0, press: 0.0, fv: 0.0 },
    ah:   { open: 0.88, wide: 0.22, round: 0.12, press: 0.0, fv: 0.0 },
    oh:   { open: 0.68, wide: -0.25, round: 0.78, press: 0.0, fv: 0.0 },
    oo:   { open: 0.36, wide: -0.45, round: 1.0, press: 0.0, fv: 0.0 },
  };

  function visemeAt(cues, t) {
    if (!Array.isArray(cues) || !cues.length) return { ...VISEME_SHAPES.rest, speaking: false };
    let idx = 0;
    while (idx + 1 < cues.length && cues[idx + 1].t <= t) idx++;
    const cur = cues[idx];
    const next = cues[idx + 1];
    const A = VISEME_SHAPES[cur.v] || VISEME_SHAPES.rest;
    if (next && next.t - t < 0.048 && next.t > cur.t) {
      const u = smoothstep(0, 1, 1 - (next.t - t) / 0.048);
      const B = VISEME_SHAPES[next.v] || VISEME_SHAPES.rest;
      const out = {
        open: mixN(A.open, B.open, u),
        wide: mixN(A.wide, B.wide, u),
        round: mixN(A.round, B.round, u),
        press: mixN(A.press, B.press, u),
        fv: mixN(A.fv, B.fv, u),
      };
      return { ...out, speaking: cur.v !== 'rest' || (next.v !== 'rest' && u > 0.2) };
    }
    return { ...A, speaking: cur.v !== 'rest' };
  }

  // ==================== 3. PAINTERLY GOUACHE / DRY-BRUSH RENDERER ====================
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
    // Cold-press watercolor paper tooth (fine grain + gentle fiber variation)
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4;
        const g = (R() - 0.5) * 26 + Math.sin(x * 0.19 + y * 0.05) * 5;
        d[i]     = clampN(d[i] + g, 0, 255);
        d[i + 1] = clampN(d[i + 1] + g * 0.96, 0, 255);
        d[i + 2] = clampN(d[i + 2] + g * 0.9, 0, 255);
      }
    }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  /**
   * Painterly gouache mass: organic soft contour + directional form shading + optional hatching
   * + colored variable-pressure ink (never harsh flat black!).
   */
  function paintMass(ctx, pts, fillColor, opts = {}) {
    if (!pts || pts.length < 3) return;
    const {
      seed = 1,
      lightDir = [-0.7, -0.7], // normalized direction toward key light
      shadeColor = null,
      rimColor = null,
      inkColor = null,
      inkWidth = 1.6,
      inkAlpha = 0.72,
      hatchAlpha = 0.18,
      hatchGap = 7,
      hatchAngle = 1.15,
      corner = 0.85,
      wobAmp = 0.65,
    } = opts;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x; if (y < minY) minY = y;
      if (x > maxX) maxX = x; if (y > maxY) maxY = y;
    }
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const rw = Math.max(4, maxX - minX), rh = Math.max(4, maxY - minY);
    const p2d = typeof root.curvePath === 'function' ? root.curvePath(pts, true, corner) : new Path2D();
    if (typeof root.curvePath !== 'function') {
      pts.forEach((p, i) => (i ? p2d.lineTo(p[0], p[1]) : p2d.moveTo(p[0], p[1])));
      p2d.closePath();
    }

    ctx.save();
    // Base gouache wash with subtle warm-to-cool form gradient
    if (typeof fillColor === 'string' && fillColor[0] === '#') {
      const lit = colorMix(fillColor, '#fff6df', 0.18);
      const shd = shadeColor || colorMix(fillColor, '#1f1a24', 0.36);
      const g = ctx.createLinearGradient(
        cx + lightDir[0] * rw * 0.6, cy + lightDir[1] * rh * 0.6,
        cx - lightDir[0] * rw * 0.6, cy - lightDir[1] * rh * 0.6
      );
      g.addColorStop(0, lit);
      g.addColorStop(0.55, fillColor);
      g.addColorStop(1, shd);
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = fillColor;
    }
    ctx.fill(p2d);

    // Subtle internal dry-brush hatching on shadow side
    if (hatchAlpha > 0 && typeof root.hatch === 'function') {
      const hc = shadeColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1a1520', 0.58) : '#2a201c');
      root.hatch(ctx, p2d, [minX, minY, rw, rh], {
        angle: hatchAngle, gap: hatchGap, len: Math.min(18, Math.max(7, rw * 0.18)),
        color: hc, alpha: hatchAlpha, width: 1.0, seed: seed + 17,
      });
    }

    // Directional warm/cool rim light along lit silhouette edge
    if (rimColor) {
      ctx.save();
      ctx.clip(p2d);
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = Math.max(2, inkWidth * 1.8);
      ctx.globalAlpha = 0.42;
      ctx.translate(lightDir[0] * 1.8, lightDir[1] * 1.8);
      ctx.stroke(p2d);
      ctx.restore();
    }

    // Colored variable-pressure hand-inked contour (replaces flat black Flash lines)
    if (inkWidth > 0) {
      const ic = inkColor || (typeof fillColor === 'string' && fillColor[0] === '#' ? colorMix(fillColor, '#1c1518', 0.64) : '#2b201b');
      ctx.strokeStyle = ic;
      ctx.globalAlpha = inkAlpha;
      ctx.lineWidth = inkWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (typeof root.wob === 'function') {
        root.wob(ctx, pts, wobAmp, seed, true, { pressure: 0.45, corner });
      } else {
        ctx.stroke(p2d);
      }
    }
    ctx.restore();
  }

  /**
   * Multi-bristle dry-brush stroke (deterministic object-space scatter — zero flicker!)
   */
  function dryBrush(ctx, pts, color, width = 8, opts = {}) {
    if (!pts || pts.length < 2) return;
    const { seed = 7, alpha = 0.52, bristles = 5, spread = 0.65, close = false } = opts;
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
      ctx.globalAlpha = alpha * (1 - Math.abs(frac) * 0.48);
      ctx.lineWidth = Math.max(0.8, (width / bristles) * (1.35 - Math.abs(frac) * 0.4));
      if (typeof root.wob === 'function') {
        root.wob(ctx, shifted, 0.9 + Math.abs(frac), seed + b * 13, close, { pressure: 0.35 });
      } else {
        ctx.beginPath();
        shifted.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        if (close) ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Tapered organic limb segment (e.g. thigh, calf, upper arm, forearm) with soft form shading.
   */
  function paintLimb(ctx, a, b, r0, r1, fillColor, opts = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
    const rm = (r0 + r1) * 0.52;
    const pts = [
      [a[0] + nx * r0, a[1] + ny * r0],
      [mx + nx * rm, my + ny * rm],
      [b[0] + nx * r1, b[1] + ny * r1],
      [b[0] + (dx / len) * r1 * 0.55, b[1] + (dy / len) * r1 * 0.55],
      [b[0] - nx * r1, b[1] - ny * r1],
      [mx - nx * rm, my - ny * rm],
      [a[0] - nx * r0, a[1] - ny * r0],
      [a[0] - (dx / len) * r0 * 0.55, a[1] - (dy / len) * r0 * 0.55],
    ];
    paintMass(ctx, pts, fillColor, { inkWidth: 1.35, hatchAlpha: 0.14, ...opts });
  }

  /**
   * Grounded storybook boot/shoe rotating dynamically with biomechanical heel-strike / toe-off angle!
   */
  function paintBoot(ctx, foot, facing = 1, scale = 1, color = '#4c2d1f', opts = {}) {
    const { seed = 31 } = opts;
    // Contact shadow right on foot.groundY!
    const lift = Math.max(0, foot.groundY - foot.y);
    const contactAlpha = clampN(0.44 - lift * 0.018, 0.06, 0.44);
    ctx.save();
    ctx.fillStyle = `rgba(14,16,12,${contactAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(foot.x + facing * 4 * scale, foot.groundY + 1.5 * scale, (14 + lift * 0.3) * scale, 3.6 * scale, 0, 0, TAU);
    ctx.fill();

    // Rotate boot cleanly around ankle/ball pivot
    ctx.translate(foot.x, foot.y);
    ctx.rotate(foot.angle || 0);
    const s = scale;
    const f = facing;
    const bootPts = [
      [-6 * f * s, -12 * s],
      [ 5 * f * s, -12 * s],
      [ 8 * f * s, -6 * s],
      [17 * f * s, -4.5 * s],
      [18 * f * s, -0.5 * s],
      [ 9 * f * s,  0.2 * s],
      [-7 * f * s,  0.2 * s],
      [-8 * f * s, -4 * s],
    ];
    paintMass(ctx, bootPts, color, { seed, inkWidth: 1.4, hatchAlpha: 0.12, rimColor: '#c9a684' });
    // Sole line
    ctx.strokeStyle = '#24150e';
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(-7 * f * s, 0);
    ctx.lineTo(17 * f * s, 0);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Lush painterly foliage canopy cluster (4 layered gouache passes — ZERO flat circles or triangles!)
   */
  function paintCanopy(ctx, cx, cy, rx, ry, palette, seed = 10) {
    const R = typeof root.rng === 'function' ? root.rng(seed) : Math.random;
    const [deep, mid, lit, rim] = palette;
    const blobFn = typeof root.blob === 'function'
      ? root.blob
      : (x, y, a, b) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i / 16 * TAU) * a, y + Math.sin(i / 16 * TAU) * b]);

    // 1. Deep shadow base clusters
    for (let i = 0; i < 4; i++) {
      const ox = (R() - 0.5) * rx * 0.9, oy = (R() - 0.3) * ry * 0.65;
      const pts = blobFn(cx + ox, cy + oy + ry * 0.15, rx * (0.45 + R() * 0.25), ry * (0.45 + R() * 0.22), seed + i * 7, { amp: 0.18, n: 20 });
      paintMass(ctx, pts, deep, { seed: seed + i * 7, inkWidth: 0, hatchAlpha: 0.12, hatchGap: 9 });
    }
    // 2. Mid-tone leafy masses
    for (let i = 0; i < 5; i++) {
      const ox = (R() - 0.5) * rx * 1.1, oy = (R() - 0.55) * ry * 0.7;
      const pts = blobFn(cx + ox, cy + oy, rx * (0.34 + R() * 0.24), ry * (0.34 + R() * 0.22), seed + 40 + i * 9, { amp: 0.20, n: 18 });
      paintMass(ctx, pts, mid, { seed: seed + 40 + i * 9, inkWidth: 0.9, inkAlpha: 0.32, hatchAlpha: 0.10 });
    }
    // 3. Sun-dappled upper crown highlights
    for (let i = 0; i < 4; i++) {
      const ox = -rx * 0.18 + (R() - 0.5) * rx * 0.75;
      const oy = -ry * 0.28 + (R() - 0.5) * ry * 0.45;
      const pts = blobFn(cx + ox, cy + oy, rx * (0.22 + R() * 0.16), ry * (0.20 + R() * 0.14), seed + 90 + i * 11, { amp: 0.22, n: 14 });
      ctx.save();
      ctx.globalAlpha = 0.72;
      paintMass(ctx, pts, lit, { seed: seed + 90 + i * 11, inkWidth: 0, hatchAlpha: 0 });
      ctx.restore();
    }
    // 4. Dry-brush sunlight leaf flecks
    if (rim) {
      ctx.save();
      ctx.fillStyle = rim;
      for (let i = 0; i < 14; i++) {
        const lx = cx - rx * 0.35 + R() * rx * 0.85;
        const ly = cy - ry * 0.52 + R() * ry * 0.52;
        ctx.globalAlpha = 0.28 + R() * 0.35;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 3 + R() * 6, 2 + R() * 3.5, R() * PI, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /**
   * Articulated, non-cartoon storybook face with jaw-drop & 7-viseme audio lip-sync!
   */
  function paintFace(ctx, opts = {}) {
    const {
      x = 0, y = 0, scale = 1, facing = 1,
      skin = '#ecc2a0', blush = '#d97b6c', eyeColor = '#4a3222',
      viseme = null, smile = 0.25, blink = 0, browMood = 0, // -1 angry/determined, 0 calm, +1 worried
      gazeX = 0.25, gazeY = 0,
      seed = 55,
    } = opts;
    const v = viseme || VISEME_SHAPES.rest;
    const jawDrop = (v.open || 0) * 5.2;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing, scale);

    // Sculpted 3/4 oval skull + gently dropping chin/jaw during speech
    const headPts = [
      [-14, -18], [0, -22], [14, -17],
      [18, -4], [16, 7],
      [11, 16 + jawDrop * 0.55], [2, 20 + jawDrop * 0.75],
      [-9, 17 + jawDrop * 0.35], [-16, 7], [-17, -6],
    ];
    paintMass(ctx, headPts, skin, {
      seed, inkWidth: 1.4, inkAlpha: 0.68,
      shadeColor: colorMix(skin, '#6a382c', 0.36),
      rimColor: '#fff1d4', hatchAlpha: 0.08,
    });

    // Subtle painterly cheek warmth
    ctx.save();
    ctx.fillStyle = blush;
    ctx.globalAlpha = 0.24;
    ctx.beginPath(); ctx.ellipse(9, 4, 5.5, 3.6, -0.1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-5, 4.5, 4.2, 3.0, 0.1, 0, TAU); ctx.fill();
    ctx.restore();

    // Sculpted nose bridge + warm underside shadow
    ctx.strokeStyle = colorMix(skin, '#4a281d', 0.55);
    ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(7, -4); ctx.quadraticCurveTo(11, 1, 7.5, 3.2); ctx.stroke();

    // Expressive eyes (far & near) with upper lash line, iris, specular catchlight
    const drawEye = (ex, ey, rx, ry) => {
      ctx.save();
      ctx.translate(ex, ey);
      if (blink > 0.6) {
        ctx.strokeStyle = '#332018'; ctx.lineWidth = 1.8;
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
        // Upper lash lid
        ctx.strokeStyle = '#2d1c16'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-rx * 1.05, -ry * 0.15); ctx.quadraticCurveTo(0, -ry * 1.35, rx * 1.08, -ry * 0.1); ctx.stroke();
      }
      // Expressive brow
      ctx.strokeStyle = '#472c1e'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-rx * 1.1, -ry * 1.75 - browMood * 1.6);
      ctx.quadraticCurveTo(0, -ry * 2.25, rx * 1.05, -ry * 1.7 + browMood * 1.4);
      ctx.stroke();
      ctx.restore();
    };
    drawEye(10.5, -4.5, 3.4, 3.2);
    drawEye(-1.5, -4.2, 3.8, 3.4);

    // 7-Viseme Lip-Synced Mouth
    const mx = 6.2, my = 10.6;
    const open = v.open || 0;
    const wide = 1 + (v.wide || 0) * 0.34 - (v.round || 0) * 0.42;
    const mw = 6.2 * wide;
    ctx.save();
    ctx.translate(mx, my);
    if (open < 0.07) {
      // Closed / pressed ('rest' or 'mbp')
      ctx.strokeStyle = '#8b3e36';
      ctx.lineWidth = v.press > 0.5 ? 2.1 : 1.5;
      ctx.lineCap = 'round';
      const sm = v.press > 0.5 ? 0 : smile * 2.8;
      ctx.beginPath();
      ctx.moveTo(-mw, -sm * 0.4);
      ctx.quadraticCurveTo(0, sm, mw, -sm * 0.5);
      ctx.stroke();
    } else {
      const mh = 1.6 + open * 6.4;
      const mouthPath = () => {
        ctx.beginPath();
        ctx.moveTo(-mw, -mh * 0.12);
        ctx.quadraticCurveTo(0, -mh * 0.46, mw, -mh * 0.12);
        ctx.quadraticCurveTo(0, mh * 0.92, -mw, -mh * 0.12);
        ctx.closePath();
      };
      mouthPath();
      ctx.fillStyle = '#5c1f1b';
      ctx.fill();
      ctx.save();
      mouthPath();
      ctx.clip();
      // Upper teeth (prominent on 'fv' and 'ee')
      ctx.fillStyle = '#f6efe2';
      ctx.fillRect(-mw * 0.85, -mh * 0.52, mw * 1.7, mh * (v.fv > 0.5 ? 0.55 : 0.34));
      // Warm tongue
      ctx.fillStyle = '#bd5850';
      ctx.beginPath(); ctx.ellipse(0, mh * 0.65, mw * 0.62, mh * 0.35, 0, 0, TAU); ctx.fill();
      ctx.restore();
      mouthPath();
      ctx.strokeStyle = '#7c332d'; ctx.lineWidth = 1.25; ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }

  /**
   * Cinematic post-grade: paper tooth multiply glaze, subtle vignette, volumetric warmth, 2.35:1 scope bars.
   */
  let _cachedPaper = null;
  function gradeFrame(ctx, W, H, opts = {}) {
    const {
      paperAlpha = 0.13,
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
      if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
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
    paint: {
      paperTex: makePaperTexture,
      mass: paintMass,
      dryBrush,
      limb: paintLimb,
      boot: paintBoot,
      canopy: paintCanopy,
      face: paintFace,
      grade: gradeFrame,
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
