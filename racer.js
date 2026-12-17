/* ------------------------------ Racer -------------------------------
   Realistic ski racer: a lofted, skinned human body (19 bones) posed with
   two-bone IK every frame from the skier's state (stance, tuck, snowplow,
   skid stop, pole push, air, fall).
   Body shapes, skeleton, skin weights and IK are adapted from the SwissGolf
   golfer figures, which port Mr.doob's "slop-newyork" pedestrians
   (MIT License, Copyright (c) 2026 Mr.doob). Here: one-piece race suit,
   gloves, ski boots, helmet with goggles, skis and poles.
   Racer.build({ sex: 'f' | 'm', suit, accent }) -> figure; Racer.pose(fig, state)
--------------------------------------------------------------------- */
const Racer = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  /* ---------------- skeleton (metres, facing +Z, +X = the figure's left) ---------------- */
  const BONE = { PELVIS: 0, CHEST: 1, HEAD: 2, UPPER_ARM_L: 3, FOREARM_L: 4, UPPER_ARM_R: 5, FOREARM_R: 6,
    THIGH_L: 7, SHIN_L: 8, FOOT_L: 9, TOE_L: 10, THIGH_R: 11, SHIN_R: 12, FOOT_R: 13, TOE_R: 14, HAND_L: 15, HAND_R: 16, FINGERS_L: 17, FINGERS_R: 18 };
  const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 9, 0, 11, 12, 13, 4, 6, 15, 16];   // + wrists and fingers (not in slop-newyork)
  const NB = PARENT.length;
  const THIGH = 0.42, SHIN = 0.42, ANKLE_H = 0.08, HIP_X = 0.09, UPPER_ARM = 0.3, FOREARM = 0.255;
  const ARM_ABD = 0.14, PELVIS_Y = 0.96, HIP_Y = ANKLE_H + SHIN + THIGH;
  const GRIP = 0.62, KNUCKLE = 0.655;                       // palm centre, measured along the arm from the shoulder
  const SIDES = [1, -1];
  const LIMB = { upperArm: [3, 5], forearm: [4, 6], hand: [15, 16], fingers: [17, 18], thigh: [7, 11], shin: [8, 12], foot: [9, 13], toe: [10, 14] };
  const shoulderJoint = f => f ? [0.165, 1.415, -0.015] : [0.185, 1.43, -0.015];
  function bindJoints(female) {
    const sh = shoulderJoint(female), ax = Math.sin(ARM_ABD) * UPPER_ARM, ay = -Math.cos(ARM_ABD) * UPPER_ARM, j = [];
    j[0] = V(0, PELVIS_Y, 0); j[1] = V(0, 1.12, -0.01); j[2] = V(0, 1.52, -0.012);
    SIDES.forEach((s, k) => {
      j[LIMB.upperArm[k]] = V(s * sh[0], sh[1], sh[2]);
      j[LIMB.forearm[k]] = V(s * (sh[0] + ax), sh[1] + ay, sh[2]);
      j[LIMB.fingers[k]] = V(s * (sh[0] + Math.sin(ARM_ABD) * KNUCKLE), sh[1] - Math.cos(ARM_ABD) * KNUCKLE, sh[2]);
      j[LIMB.hand[k]] = V(s * (sh[0] + Math.sin(ARM_ABD) * (UPPER_ARM + FOREARM)), sh[1] - Math.cos(ARM_ABD) * (UPPER_ARM + FOREARM), sh[2]);
      j[LIMB.thigh[k]] = V(s * HIP_X, HIP_Y, 0);
      j[LIMB.shin[k]] = V(s * HIP_X, ANKLE_H + SHIN, 0);
      j[LIMB.foot[k]] = V(s * HIP_X, ANKLE_H, 0);
      j[LIMB.toe[k]] = V(s * HIP_X, 0.02, 0.135);
    });
    return j;
  }
  const BIND = [bindJoints(false), bindJoints(true)];

  /* ---------------- lofted body ---------------- */
  function ringY(y, rx, rzF, rzB, cz, n, ex = 2, bump = null, cx = 0) {
    const e = 2 / ex, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      let x = Math.sign(c) * Math.abs(c) ** e * rx, z = Math.sign(s) * Math.abs(s) ** e * (s >= 0 ? rzF : rzB);
      const b = bump ? bump(a) : 0;
      if (b) { const r = Math.hypot(x, z) || 1; x += (x / r) * b; z += (z / r) * b; }
      out.push(V(cx + x, y, cz + z));
    }
    return out;
  }
  const _down = V(0, -1, 0), _yAxis = V(0, 1, 0);
  function limbRing(center, dir, rx, rz, n, ex = 2, twist = 0) {
    const q = new THREE.Quaternion().setFromUnitVectors(_down, dir);
    return ringY(0, rx, rz, rz, 0, n, ex).map(p => p.applyAxisAngle(_yAxis, twist).applyQuaternion(q).add(center));
  }
  function lobe(a, a0, w) { let d = a - a0; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; return Math.exp(-(d * d) / (w * w)); }

  // closed loft through equal rings, optional centroid caps; per-row colour (or colFn(point)) and two-bone skin
  function loft(rows, { capStart = false, capEnd = false, colFn = null } = {}) {
    const R = rows.length, C = rows[0].pts.length, per = C + 1;
    const pos = [], col = [], si = [], sw = [], idx = [];
    const push = (p, row) => {
      pos.push(p.x, p.y, p.z);
      const c = colFn ? colFn(p, row) : row.col; col.push(c.r, c.g, c.b);
      const sk = row.skinFn ? row.skinFn(p) : row.skin;
      si.push(sk[0], sk[1], 0, 0); sw.push(1 - sk[2], sk[2], 0, 0);
    };
    for (let i = 0; i < R; i++) for (let j = 0; j < per; j++) push(rows[i].pts[j % C], rows[i]);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < C; j++) {
      const a = i * per + j, b = a + 1, c = a + per + 1, d = a + per; idx.push(a, b, d, b, c, d);
    }
    const cap = (r, flip) => {
      const start = pos.length / 3, ctr = V();
      for (let j = 0; j < C; j++) { ctr.add(rows[r].pts[j]); push(rows[r].pts[j], rows[r]); }
      push(ctr.divideScalar(C), rows[r]);
      const c = start + C;
      for (let j = 0; j < C; j++) { const a = start + j, b = start + ((j + 1) % C); if (flip) idx.push(c, b, a); else idx.push(c, a, b); }
    };
    if (capStart) cap(0, true);
    if (capEnd) cap(R - 1, false);
    const g = new THREE.BufferGeometry();
    g.setIndex(idx);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const nrm = g.attributes.normal, t = V();       // weld the normals along each ring's seam
    for (let i = 0; i < R; i++) {
      const a = i * per, b = a + per - 1;
      t.set(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b)).normalize();
      nrm.setXYZ(a, t.x, t.y, t.z); nrm.setXYZ(b, t.x, t.y, t.z);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return g;
  }
  function merge(geos) {
    const out = new THREE.BufferGeometry(), names = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];
    const arrs = {}, idx = [];
    for (const n of names) arrs[n] = [];
    let off = 0;
    for (const g of geos) {
      for (const n of names) { const a = g.attributes[n].array; for (let i = 0; i < a.length; i++) arrs[n].push(a[i]); }
      const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx.push(ix[i] + off);
      off += g.attributes.position.count; g.dispose();
    }
    out.setIndex(idx);
    out.setAttribute('position', new THREE.Float32BufferAttribute(arrs.position, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(arrs.normal, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(arrs.color, 3));
    out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(arrs.skinIndex, 4));
    out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(arrs.skinWeight, 4));
    out.computeBoundingSphere();
    return out;
  }
  // rows of a profile table plus doubled rows at the colour splits (crisp hems, collars and waistbands)
  function splitTable(tab, splits) {
    const dir = Math.sign(tab[tab.length - 1][0] - tab[0][0]), out = [];
    const sp = splits.slice().sort((a, b) => (a - b) * dir);
    for (let i = 0; i < tab.length; i++) {
      out.push({ row: tab[i], at: tab[i][0] });
      if (i === tab.length - 1) break;
      const a = tab[i][0], b = tab[i + 1][0];
      for (const s of sp) if ((s - a) * dir > 0 && (b - s) * dir > 0) {
        const t = (s - a) / (b - a), r = tab[i].map((v, k) => v + ((tab[i + 1][k] ?? v) - v) * t);
        out.push({ row: r, at: s - dir * 1e-4 }, { row: r, at: s + dir * 1e-4 });
      }
    }
    return out;
  }
  function interp(tab, y) {
    if (y >= tab[0][0]) return tab[0];
    for (let i = 0; i < tab.length - 1; i++) {
      const a = tab[i], b = tab[i + 1];
      if (y <= a[0] && y >= b[0]) { const t = (a[0] - y) / (a[0] - b[0]); return a.map((v, k) => v + (b[k] - v) * t); }
    }
    return tab[tab.length - 1];
  }

  // profiles [y, rx, rzFront, rzBack, centreZ] – male / female
  const TORSO = {
    m: [[1.615, .046, .044, .048, -.004], [1.575, .051, .049, .053, -.008], [1.53, .058, .053, .057, -.013], [1.5, .1, .064, .07, -.018],
      [1.47, .163, .08, .082, -.02], [1.44, .188, .095, .089, -.018], [1.4, .186, .108, .093, -.014], [1.34, .177, .118, .096, -.01],
      [1.27, .167, .117, .093, -.006], [1.2, .157, .11, .089, -.002], [1.13, .15, .104, .086, 0], [1.06, .154, .101, .089, 0],
      [.99, .163, .099, .099, 0], [.935, .166, .095, .106, 0], [.885, .152, .078, .1, 0], [.845, .1, .055, .075, 0]],
    f: [[1.615, .042, .04, .044, -.004], [1.575, .045, .043, .047, -.008], [1.53, .051, .047, .051, -.012], [1.5, .086, .056, .062, -.016],
      [1.47, .142, .072, .074, -.018], [1.44, .164, .085, .081, -.016], [1.4, .163, .1, .084, -.012], [1.34, .157, .122, .087, -.006],
      [1.27, .148, .118, .084, -.002], [1.2, .136, .097, .08, 0], [1.13, .127, .09, .078, 0], [1.06, .144, .094, .086, 0],
      [.99, .165, .098, .103, 0], [.935, .174, .096, .112, 0], [.885, .16, .08, .106, 0], [.845, .104, .056, .078, 0]]
  };
  const torsoEx = y => y > 1.5 ? 2 : y > 1.0 ? 2.35 : 2.15;
  const bust = a => 0.011 * (lobe(a, Math.PI / 2 - 0.5, 0.38) + lobe(a, Math.PI / 2 + 0.5, 0.38));
  function torsoSkin(y) {
    if (y > 1.6) return [1, 2, 1]; if (y > 1.56) return [1, 2, 0.65]; if (y > 1.52) return [1, 2, 0.2];
    if (y > 1.15) return [1, 1, 0]; if (y > 1.1) return [0, 1, 0.5]; if (y > 1.03) return [0, 1, 0.15];
    return [0, 0, 0];
  }
  const LEG = {
    m: [[.975, .054, .054, .054, 0], [.925, .062, .072, .075, 0], [.865, .083, .088, .091, .003], [.77, .078, .083, .083, .006],
      [.67, .071, .075, .073, .008], [.59, .064, .067, .064, .008], [.535, .058, .062, .058, .008], [.5, .056, .061, .056, .008],
      [.465, .054, .058, .056, .004], [.415, .054, .056, .06, 0], [.335, .053, .054, .061, -.004], [.245, .051, .052, .054, -.003],
      [.17, .051, .053, .053, 0], [.13, .052, .055, .053, .004], [.1, .044, .046, .044, .004]],
    f: [[.975, .056, .056, .056, 0], [.925, .066, .074, .08, 0], [.865, .087, .087, .094, .003], [.77, .078, .079, .08, .006],
      [.67, .067, .069, .067, .008], [.59, .057, .059, .057, .008], [.535, .051, .055, .051, .008], [.5, .049, .053, .049, .008],
      [.465, .047, .051, .049, .004], [.415, .047, .049, .054, 0], [.335, .046, .047, .056, -.004], [.245, .04, .042, .045, -.003],
      [.17, .035, .037, .037, 0], [.13, .034, .036, .035, .003], [.1, .031, .033, .032, .003]]
  };
  function legSkin(y, k) {
    const th = LIMB.thigh[k], sh = LIMB.shin[k], ft = LIMB.foot[k];
    if (y > 0.95) return [0, th, 0.05]; if (y > 0.9) return [0, th, 0.3]; if (y > 0.84) return [0, th, 0.72];
    if (y > 0.74) return [0, th, 0.93]; if (y > 0.55) return [th, th, 0]; if (y > 0.52) return [th, sh, 0.12];
    if (y > 0.48) return [th, sh, 0.5]; if (y > 0.44) return [th, sh, 0.88]; if (y > 0.15) return [sh, sh, 0];
    if (y > 0.115) return [sh, ft, 0.25]; return [sh, ft, 0.5];
  }
  // [distance from the shoulder, rx, rz, offset to the side, offset forward]
  const ARMT = [[-.022, .026, .032, -.024, 0], [-.008, .042, .05, -.014, 0], [.012, .052, .057, -.006, 0], [.05, .055, .057, .001, 0],
    [.1, .052, .052, .003, 0], [.16, .048, .049, .001, .003], [.23, .044, .046, 0, 0], [.272, .042, .043, 0, -.003], [.3, .041, .042, 0, -.005],
    [.328, .042, .043, 0, -.003], [.39, .043, .042, 0, 0], [.465, .038, .035, 0, 0], [.525, .034, .031, 0, 0], [.542, .036, .033, 0, 0], [.55, .028, .026, 0, 0]];
  const HAND = [[.525, .023, .026, 0], [.555, .021, .03, .002], [.595, .023, .04, .004], [.64, .021, .042, .004], [.68, .017, .037, .002], [.712, .013, .028, 0], [.728, .008, .015, 0]];
  function handSkin(d, k) {
    const fa = LIMB.forearm[k], hd = LIMB.hand[k], fg = LIMB.fingers[k];
    if (d < 0.54) return [fa, hd, 0.5]; if (d < 0.62) return [hd, hd, 0]; if (d < 0.66) return [hd, fg, 0.5]; return [fg, fg, 0];
  }
  function armSkin(d, k) {
    const ua = LIMB.upperArm[k], fa = LIMB.forearm[k];
    if (d < -0.03) return [1, ua, 0.32]; if (d < 0) return [1, ua, 0.6]; if (d < 0.06) return [1, ua, 0.88];
    if (d < 0.26) return [ua, ua, 0]; if (d < 0.29) return [ua, fa, 0.15]; if (d < 0.315) return [ua, fa, 0.5];
    if (d < 0.36) return [ua, fa, 0.85]; if (d < 0.52) return [fa, fa, 0];
    const hd = LIMB.hand[k]; return d < 0.535 ? [fa, hd, 0.25] : d < 0.545 ? [fa, hd, 0.55] : [fa, hd, 0.8];
  }
  const HEAD = {
    m: [[1.752, .0162, .018, .02, -.012], [1.738, .0504, .058, .064, -.013], [1.712, .0702, .082, .092, -.013], [1.682, .0783, .09, .102, -.011],
      [1.652, .0792, .093, .103, -.009], [1.622, .0756, .094, .098, -.007], [1.592, .0702, .095, .09, -.005], [1.562, .0639, .091, .078, -.002],
      [1.537, .0567, .085, .066, .002], [1.514, .0468, .074, .054, .008], [1.497, .027, .048, .032, .016]],
    f: [[1.748, .0153, .017, .019, -.012], [1.734, .0477, .055, .061, -.013], [1.709, .0666, .078, .088, -.013], [1.68, .0747, .086, .097, -.011],
      [1.651, .0747, .089, .098, -.009], [1.622, .0711, .09, .093, -.007], [1.594, .0657, .09, .085, -.005], [1.566, .0594, .086, .073, -.002],
      [1.543, .0522, .08, .061, .002], [1.522, .0414, .068, .049, .008], [1.507, .0234, .042, .028, .014]]
  };
  function headBump(y) {
    const fr = Math.PI / 2;
    return a => {
      let b = 0;
      if (Math.abs(y - 1.592) < 0.02) b += 0.017 * lobe(a, fr, 0.16) + 0.004 * (lobe(a, fr - 0.62, 0.25) + lobe(a, fr + 0.62, 0.25));
      if (Math.abs(y - 1.622) < 0.02) b += 0.007 * lobe(a, fr, 0.14) - 0.005 * (lobe(a, fr - 0.4, 0.22) + lobe(a, fr + 0.4, 0.22));
      if (Math.abs(y - 1.652) < 0.02) b += 0.004 * lobe(a, fr, 0.6);
      if (Math.abs(y - 1.562) < 0.02) b += 0.004 * lobe(a, fr, 0.2) + 0.004 * (lobe(a, fr - 0.75, 0.3) + lobe(a, fr + 0.75, 0.3));
      if (Math.abs(y - 1.514) < 0.012) b += 0.006 * lobe(a, fr, 0.35);
      if (y < 1.64 && y > 1.575) b += 0.011 * (lobe(a, -0.12, 0.22) + lobe(a, Math.PI + 0.12, 0.22));
      return b;
    };
  }
  const hairlineY = a => 1.62 + 0.055 * Math.sin(a) - 0.005 * Math.cos(2 * a);
  function hairShellRing(tab, f, t, n) {
    const crown = tab[0][0], out = [], c = V(0, 1.635, -0.012);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, y = crown + (hairlineY(a) - crown) * f;
      const [, rx, rzF, rzB, cz] = interp(tab, y);
      const p = V(Math.cos(a) * rx, y, cz + Math.sin(a) * (Math.sin(a) >= 0 ? rzF : rzB));
      const k = t * (1 - 0.75 * f * f);
      out.push(p.sub(c).multiplyScalar(1 + k / Math.max(0.05, p.length())).add(c));
    }
    return out;
  }
  // golf shoes: [z from the ankle, half width, top, sole]
  const SHOE = [[-.088, .02, -.02, -.066], [-.078, .034, .016, -.08], [-.05, .042, .036, -.08], [-.01, .045, .032, -.08], [.04, .048, .006, -.08],
    [.09, .05, -.022, -.08], [.13, .051, -.035, -.08], [.165, .048, -.044, -.08], [.192, .039, -.05, -.079], [.208, .022, -.056, -.075]];
  function shoeRing(cx, z, hw, top, sole, n) {
    const out = [], mid = sole + (top - sole) * 0.38;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** 0.6 * hw;
      const y = s >= 0 ? mid + (top - mid) * s ** 0.85 : mid - (mid - sole) * Math.abs(s) ** 0.35;
      out.push(V(cx + x, ANKLE_H + y, z));
    }
    return out;
  }
  function shoeSkin(z, k) {
    const f = LIMB.foot[k], t = LIMB.toe[k];
    if (z < 0.07) return [f, f, 0]; if (z < 0.11) return [f, t, 0.12]; if (z < 0.15) return [f, t, 0.55]; return [t, t, 0];
  }

  // front of the face at height y and across-position x (with nose, brow, cheekbones and eye sockets)
  function faceZ(female, y, x) {
    const r = interp(female ? HEAD.f : HEAD.m, y);
    const ring = ringY(y, r[1], r[2], r[3], r[4], 360, 2, headBump(y));
    let best = null, bd = 1e9;
    for (const p of ring) if (p.z > r[4]) { const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = p; } }
    return best.z;
  }
  function torsoSurfaceZ(female, y, x, front) {
    const r = interp(female ? TORSO.f : TORSO.m, y);
    const ring = ringY(y, r[1], r[2], r[3], r[4], 180, torsoEx(y), female && y < 1.37 && y > 1.25 ? bust : null);
    let best = null, bd = 1e9;
    for (const p of ring) if ((p.z > r[4]) === front) { const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = p; } }
    return best ? best.z : 0;
  }

  // the cap: an ellipsoid sized to the head plus the hair, tipped down at the back (figure space)
  function capParams(female) {
    const HT = female ? HEAD.f : HEAD.m, hw = HT[4], ht = (female ? 0.011 : 0.007) + 0.004, capY = 1.664;
    const capZ = hw[4] + (hw[2] - hw[3]) / 2, capD = (hw[2] + hw[3]) / 2 + ht;
    return { c: V(0, capY, capZ), rot: -0.13, s: V(hw[1] + ht, HT[0][0] - capY + ht, capD) };
  }

  /* ---------------- posing ---------------- */
  const _m = new THREE.Matrix4(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
  const AXX = V(1, 0, 0), AXY = V(0, 1, 0);
  const qx = a => new THREE.Quaternion().setFromAxisAngle(AXX, a);
  const qy = a => new THREE.Quaternion().setFromAxisAngle(AXY, a);
  const qyx = (y, x) => qy(y).multiply(qx(x));
  // rotation taking the bind frame (primary d0, secondary s0) to (d, s)
  function basis(d, s, out) {
    const sp = s.clone().addScaledVector(d, -s.dot(d)); if (sp.lengthSq() < 1e-8) sp.set(0, 0, 1).addScaledVector(d, -d.z); sp.normalize();
    const z = new THREE.Vector3().crossVectors(sp, d);
    _m.makeBasis(sp, d, z); return out.setFromRotationMatrix(_m);
  }
  const BIND_INV = { leg: basis(V(0, -1, 0), V(0, 0, 1), new THREE.Quaternion()).invert(), arm: [] };
  SIDES.forEach((s, k) => { BIND_INV.arm[k] = basis(V(s * Math.sin(ARM_ABD), -Math.cos(ARM_ABD), 0), V(0, 0, -1), new THREE.Quaternion()).invert(); });
  const PALM = GRIP - UPPER_ARM - FOREARM;      // wrist to palm centre
  // fingers curl towards the palm (the hand mesh is turned by HAND_TWIST about the arm)
  const CURL_AXIS = SIDES.map(s => {
    const d0 = V(s * Math.sin(ARM_ABD), -Math.cos(ARM_ABD), 0), n = V(-s, 0, 0).applyAxisAngle(d0, -s * 0.45);
    return d0.clone().cross(n).normalize();
  });
  function curl(g, k, a) {
    const fg = LIMB.fingers[k]; fk(g, fg);
    g.Q[fg].copy(g.Q[LIMB.hand[k]]).multiply(new THREE.Quaternion().setFromAxisAngle(CURL_AXIS[k], a));
  }

  function fk(g, b) { // joint position of b from its parent's joint and rotation
    const p = PARENT[b], J = BIND[g.fi];
    g.P[b].copy(J[b]).sub(J[p]).applyQuaternion(g.Q[p]).add(g.P[p]);
  }
  // two-bone chain: upper bone u, lower bone l, reaching T (ankle / palm), bending towards `pole`
  function chain(g, u, l, T, l1, l2, pole, inv) {
    const A = g.P[u], AT = T.clone().sub(A), D0 = AT.length(), dir = AT.divideScalar(D0 || 1);
    const D = clamp(D0, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
    const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const K = A.clone().addScaledVector(dir, a).addScaledVector(perp, h);
    const E = A.clone().addScaledVector(dir, D);
    basis(K.clone().sub(A).normalize(), perp, g.Q[u]).multiply(inv);
    basis(E.clone().sub(K).normalize(), perp, g.Q[l]).multiply(inv);
    g.P[l].copy(K);
    return E;
  }
  function legs(g, feet, poles) {
    for (let k = 0; k < 2; k++) {
      const th = LIMB.thigh[k], sh = LIMB.shin[k], ft = LIMB.foot[k], to = LIMB.toe[k], f = feet[k];
      fk(g, th);
      const E = chain(g, th, sh, f.pos, THIGH, SHIN, poles[k], BIND_INV.leg);
      g.P[ft].copy(E);
      g.Q[ft].copy(qyx(f.yaw || 0, f.pitch || 0));
      g.Q[to].copy(qy(f.yaw || 0)); if (f.toe) g.Q[to].multiply(qx(f.toe));
      fk(g, to);
    }
  }
  function torso(g, pelvisPos, qPelvis, qChest, qHead) {
    g.P[0].copy(pelvisPos); g.Q[0].copy(qPelvis);
    fk(g, 1); g.Q[1].copy(qChest);
    fk(g, 2); g.Q[2].copy(qHead);
  }
  const _sh = [V(), V()];
  // arm to a palm target (shoulders roll forward up to 6 cm when the target is just out of reach).
  // Without `shaft` the wrist stays straight; with the club's direction the wrist hinges so the hand sits halfway
  // between the forearm and the shaft, the palm on the grip (cocking the club bends the wrist, not the forearm).
  const _bk = V(0, 0, -1);
  function armIK(g, k, T, pole, shaft = null, hinge = 0.5) {
    const ua = LIMB.upperArm[k], fa = LIMB.forearm[k], hd = LIMB.hand[k], inv = BIND_INV.arm[k];
    fk(g, ua);
    const reach = (UPPER_ARM + FOREARM + PALM) * 0.985, d = g.P[ua].distanceTo(T);
    _sh[k].set(0, 0, 0);
    if (d > reach) { _sh[k].copy(T).sub(g.P[ua]).setLength(Math.min(0.06, d - reach)); g.P[ua].add(_sh[k]); }
    if (!shaft) {
      chain(g, ua, fa, T, UPPER_ARM, FOREARM + PALM, pole, inv);
      fk(g, hd); g.Q[hd].copy(g.Q[fa]); curl(g, k, 1.3);
      return T;
    }
    let f = T.clone().sub(g.P[ua]).normalize(), h = V();
    for (let it = 0; it < 3; it++) {
      h.copy(f).multiplyScalar(1 - hinge).addScaledVector(shaft, hinge).normalize();
      chain(g, ua, fa, T.clone().addScaledVector(h, -PALM), UPPER_ARM, FOREARM, pole, inv);
      fk(g, hd);
      f.copy(g.P[hd]).sub(g.P[fa]).normalize();
    }
    h.copy(f).multiplyScalar(1 - hinge).addScaledVector(shaft, hinge).normalize();
    basis(h, _bk.clone().applyQuaternion(g.Q[fa]), g.Q[hd]).multiply(inv);
    curl(g, k, 1.75);                 // fingers wrapped round the grip
    return palmOf(g, k);
  }
  function palmOf(g, k) {
    const s = SIDES[k];
    return V(s * Math.sin(ARM_ABD), -Math.cos(ARM_ABD), 0).multiplyScalar(PALM).applyQuaternion(g.Q[LIMB.hand[k]]).add(g.P[LIMB.hand[k]]);
  }
  function apply(g) {
    const B = g.bones, J = BIND[g.fi];
    B[0].position.copy(g.P[0]); B[0].quaternion.copy(g.Q[0]);
    for (let b = 1; b < NB; b++) {
      B[b].quaternion.copy(_qa.copy(g.Q[PARENT[b]]).invert().multiply(g.Q[b]));
      B[b].position.copy(J[b]).sub(J[PARENT[b]]);
    }
    for (let k = 0; k < 2; k++) if (_sh[k].lengthSq() > 0) {   // shoulder roll, in the chest's frame
      const ua = LIMB.upperArm[k];
      B[ua].position.add(_sh[k].clone().applyQuaternion(_qb.copy(g.Q[1]).invert()));
    }
  }


  /* ---------------- racer geometry ---------------- */
  const SKINS = [0xe0ae88, 0xd9a07a, 0xeab995, 0xc98e66, 0x9c6b4a];
  // ski boot shell: rings up the lower leg (cuff) - [y, rx, rzFront, rzBack, centreZ]
  const CUFF = [[.335, .062, .07, .068, .004], [.3, .066, .078, .072, .006], [.22, .067, .082, .074, .01], [.15, .066, .088, .075, .012], [.105, .064, .09, .076, .012]];
  // boot foot: [z from the ankle, half width, top, sole]
  const BOOT = [[-.11, .03, .03, -.08], [-.1, .05, .06, -.08], [-.06, .058, .075, -.08], [-.01, .06, .07, -.08], [.05, .06, .045, -.08],
    [.1, .058, .02, -.08], [.15, .055, .0, -.08], [.19, .05, -.015, -.078], [.215, .036, -.025, -.074], [.225, .02, -.03, -.068]];

  function buildGeometry(female, cols, q = 1) {
    const R = n => Math.max(5, Math.round(n * q));
    const T = female ? TORSO.f : TORSO.m, L = female ? LEG.f : LEG.m, H = female ? HEAD.f : HEAD.m;
    const geos = [];
    // one-piece race suit with a high collar; accent panels down the sides and a chest band
    const pants = cols.pants || cols.suit, accP = cols.accentP || cols.accent;
    const suitCol = p => {
      const ax = Math.abs(p.x);
      if (p.y > 1.53) return cols.skin;
      if (p.y < 0.99) return p.y > 0.955 ? accP : pants;                        // pants up to the waist, a waistband
      if (p.y > 1.3 && p.y < 1.36) return cols.accent;                       // chest band
      if (p.y > 0.86 && ax > 0.12 && p.z < 0.03 && p.z > -0.07) return cols.accent;   // side panels
      return cols.suit;
    };
    geos.push(loft(splitTable(T, [1.53]).map(({ row: r, at }) => ({
      pts: ringY(r[0], r[1], r[2], r[3], r[4], R(18), torsoEx(r[0]), female && r[0] < 1.37 && r[0] > 1.25 ? bust : null),
      skin: torsoSkin(at), col: cols.suit
    })), { capEnd: true, colFn: suitCol }));
    // legs: suit all the way into the boots, an accent stripe down the outside of each leg
    SIDES.forEach((s, k) => {
      geos.push(loft(L.map(r => ({ pts: ringY(r[0], r[1], r[2], r[3], r[4], R(14), 2, null, s * HIP_X), skin: legSkin(r[0], k), col: pants })),
        { capStart: true, capEnd: true, colFn: p => (p.x - s * HIP_X) * s > 0.045 && p.y > 0.35 && Math.abs(p.z) < 0.03 ? accP : pants }));
      // boot cuff (on the shin) and shell (on the foot), buckles in a darker shade
      geos.push(loft(CUFF.map(r => ({ pts: ringY(r[0], r[1], r[2], r[3], r[4], R(16), 2.4, null, s * HIP_X), skin: legSkin(r[0], k), col: cols.boot })),
        { capStart: true, capEnd: true, colFn: p => [0.3, 0.22, 0.15].some(y => Math.abs(p.y - y) < 0.008) && p.z > 0.02 ? cols.buckle : cols.boot }));
      geos.push(loft(BOOT.map(([z, hw, top, sole]) => ({ pts: shoeRing(s * HIP_X, z, hw * (female ? 0.94 : 1), top, sole, R(14)), skin: shoeSkin(z, k) })),
        { capStart: true, capEnd: true, colFn: p => p.y < ANKLE_H - 0.06 ? cols.sole : cols.boot }));
    });
    // arms: suit sleeves to the wrist, gloves
    SIDES.forEach((s, k) => {
      const dir = V(s * Math.sin(ARM_ABD), -Math.cos(ARM_ABD), 0), sh = V(...shoulderJoint(female)); sh.x *= s;
      const at = (d, ox, oz) => sh.clone().addScaledVector(dir, d).add(V(s * ox, 0, oz));
      const sc = female ? 0.88 : 1;
      geos.push(loft(ARMT.map(r => ({ pts: limbRing(at(r[0], r[3], r[4]), dir, r[1] * sc * 1.06, r[2] * sc * 1.06, R(12)), skin: armSkin(r[0], k),
        col: r[0] > 0.5 ? cols.glove : cols.suit })), { capStart: true, capEnd: true,
        colFn: p => { const d = (p.clone().sub(sh)).dot(dir); return d > 0.5 ? cols.glove : d > 0.04 && d < 0.46 && (p.x - sh.x - dir.x * d) * s > 0.035 ? cols.accent : cols.suit; } }));
      const twist = -s * 0.45, gs = 1.15;
      geos.push(loft(HAND.map(([d, rx, rz, oz]) => ({ pts: limbRing(at(d, 0, oz), dir, rx * gs, rz * gs, R(8), 2, twist), skin: handSkin(d, k), col: cols.glove })), { capStart: true, capEnd: true }));
      if (q >= 0.8) geos.push(loft([[0.565, 0.028, 0.013], [0.605, 0.04, 0.0125], [0.64, 0.046, 0.01]].map(([d, oz, r]) => {
        const off = V(s * -0.006, 0, oz).applyAxisAngle(_yAxis, twist);
        return { pts: limbRing(sh.clone().addScaledVector(dir, d).add(off), dir, r, r, 6), skin: [LIMB.hand[k], LIMB.hand[k], 0], col: cols.glove };
      }), { capStart: true, capEnd: true }));
    });
    // head (helmet and goggles are separate meshes on the head bone)
    geos.push(loft(H.map(r => ({ pts: ringY(r[0], r[1], r[2], r[3], r[4], R(22), 2, headBump(r[0])), skin: [2, 2, 0], col: cols.skin })), { capStart: true, capEnd: true, colFn: cols.hat ? p => p.y > 1.64 || (p.y > 1.6 && p.z < -0.03) ? cols.hat : cols.skin : null }));
    return merge(geos);
  }

  /* ---------------- figure ---------------- */
  function build(opt = {}) {
    const female = opt.sex === 'f', fi = female ? 1 : 0;
    const C = c => new THREE.Color(c);
    // stripes: black on light colours, white on dark ones (unless given)
    const stripe = c => { const k = C(c); return C(0.299 * k.r + 0.587 * k.g + 0.114 * k.b > 0.5 ? 0x15171b : 0xf4f4f4); };
    const jacket = opt.jacket ?? opt.suit ?? 0xd8262e, pantsC = opt.pants ?? jacket;
    const cols = { suit: C(jacket), accent: opt.accent !== undefined && opt.jacket === undefined ? C(opt.accent) : stripe(jacket),
      pants: C(pantsC), accentP: opt.accent !== undefined && opt.pants === undefined ? C(opt.accent) : stripe(pantsC),
      skin: C(SKINS[(opt.skinTone ?? 0) % SKINS.length]),
      glove: C(0x1d1f24), boot: C(opt.boot ?? 0xf2f2f2), buckle: C(0x3c4048), sole: C(0x2a2a2a) };
    const geo = buildGeometry(female, cols);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, skinning: true });   // r128 needs the skinning flag
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    const J = BIND[fi], bones = [];
    for (let b = 0; b < NB; b++) {
      const bone = new THREE.Bone();
      bone.position.copy(PARENT[b] < 0 ? J[b] : J[b].clone().sub(J[PARENT[b]]));
      bones.push(bone);
      if (PARENT[b] < 0) mesh.add(bone); else bones[PARENT[b]].add(bone);
    }
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(bones));
    const root = new THREE.Group(); root.add(mesh);
    const head = bones[2], hj = J[2], HT = female ? HEAD.f : HEAD.m;
    const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.4 }, o));
    // helmet: glossy shell over the skull, a little lower at the back, with a vent ridge
    const hw = HT[4], helmC = V(0, 1.648, hw[4] + (hw[2] - hw[3]) / 2 - 0.004);
    const hs = V(hw[1] + 0.03, HT[0][0] - 1.648 + 0.03, (hw[2] + hw[3]) / 2 + 0.03);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), M(opt.helmet ?? 0xf4f4f4, { roughness: 0.25, metalness: 0.1 }));
    helmet.scale.copy(hs); helmet.position.copy(helmC).sub(hj); helmet.rotation.x = -0.22;
    const ridge = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(jacket, { roughness: 0.3 }));
    ridge.scale.set(0.18, 1.02, 0.85); helmet.add(ridge);
    head.add(helmet);
    // goggles: wide mirrored lens wrapping the front of the face, frame and strap round the helmet
    const ey = female ? 1.625 : 1.623, ez = faceZ(female, ey, 0) - 0.015;
    // race goggles: a big curved lens (mirrored orange to violet) in a black frame, over the top of the face,
    // sitting against the helmet rim; the strap runs round the helmet
    const seg = (rx, ry, rz, phiL, thL) => new THREE.SphereGeometry(1, 40, 10, Math.PI / 2 - phiL / 2, phiL, Math.PI / 2 - thL / 2, thL).scale(rx, ry, rz);
    const gz = hw[4] - hj.z, gy = ey + 0.008 - hj.y, grx = hw[1] + 0.038, grz = hw[2] + 0.05;   // in front of the helmet shell
    const lensGeo = seg(grx, 0.088, grz + 0.004, 2.4, 0.9), lp = lensGeo.attributes.position, lc = [];
    const cTop = new THREE.Color(0xff7a12), cMid = new THREE.Color(0xe0306a), cBot = new THREE.Color(0x5a2bc8), tmpC = new THREE.Color();
    for (let i = 0; i < lp.count; i++) {
      const t = clamp(0.5 - lp.getY(i) / 0.088 / 0.9, 0, 1);
      tmpC.copy(t < 0.5 ? cTop : cMid).lerp(t < 0.5 ? cMid : cBot, t < 0.5 ? t * 2 : t * 2 - 1);
      lc.push(tmpC.r, tmpC.g, tmpC.b);
    }
    lensGeo.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
    const lens = new THREE.Mesh(lensGeo, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: 0xffffff, reflectivity: 1 }));
    lens.position.set(0, gy, gz); head.add(lens);
    const gFrame = new THREE.Mesh(seg(grx + 0.005, 0.088, grz - 0.003, 2.6, 1.12), M(0x111316, { roughness: 0.6 }));
    gFrame.position.set(0, gy, gz); head.add(gFrame);
    const frame = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), M(0x15171b, { roughness: 0.7, side: THREE.DoubleSide }));
    frame.scale.set(hw[1] + 0.034, 0.03, (hw[2] + hw[3]) / 2 + 0.032); frame.position.set(0, gy, hw[4] - 0.004 - hj.z);
    head.add(frame);
    // nose below the goggles
    const ny = female ? 1.58 : 1.577;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), M(SKINS[(opt.skinTone ?? 0) % SKINS.length], { roughness: 0.6 }));
    nose.scale.set(0.012, 0.019, 0.013); nose.rotation.x = 0.35; nose.position.set(0, ny - hj.y, faceZ(female, ny, 0) - 0.002 - hj.z); head.add(nose);
    // mouth: lips below the goggles
    const lipM = M(female ? 0xb4545a : 0xa86a5c, { roughness: 0.55 }), sp = new THREE.SphereGeometry(1, 12, 8), ly0 = female ? 1.559 : 1.555;
    for (const [dy, sx, sy] of [[0.0028, 0.016, 0.0028], [-0.0028, 0.015, 0.003]]) {
      const m = new THREE.Mesh(sp, lipM); m.position.set(0, ly0 + dy - hj.y, faceZ(female, ly0 + dy, 0) + 0.0005 - hj.z); m.scale.set(sx, sy, 0.0045); head.add(m);
    }
    if (female) {   // ponytail out of the back of the helmet
      const prof = [[0.001, 0.012], [0.018, 0.006], [0.026, -0.02], [0.03, -0.06], [0.028, -0.1], [0.022, -0.14], [0.013, -0.17], [0.002, -0.18]];
      const tail = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 10), M(opt.hair ?? 0x6b4226, { roughness: 0.9 }));
      tail.position.set(0, 1.6 - hj.y, -0.115 - hj.z); tail.rotation.x = 0.5; tail.scale.set(1, 1, 0.8); head.add(tail);
    }
    // poles: carbon shaft, grip, basket; placed every frame from the palm to the tip
    const poles = SIDES.map(() => {
      const grp = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 1, 6).translate(0, 0.5, 0), M(0x2b2f36, { roughness: 0.35, metalness: 0.4 }));
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.16, 8).translate(0, 0.08, 0), M(0x111111, { roughness: 0.8 }));
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 10), M(0x111111, { roughness: 0.8 }));
      grp.add(shaft, grip, basket); root.add(grp);
      return { grp, shaft, grip, basket };
    });
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    if (female) root.scale.setScalar(0.96);
    return { root, mesh, bones, female, fi, P: J.map(v => v.clone()), Q: bones.map(() => new THREE.Quaternion()), poles, t: 0 };
  }
  const POLE_L = 1.22, _up = V(0, 1, 0);
  function placePole(pl, grip, tip) {
    const d = tip.clone().sub(grip), len = d.length(); d.normalize();
    pl.grp.position.copy(grip).addScaledVector(d, -0.05);
    pl.grp.quaternion.setFromUnitVectors(_up, d.clone().negate());   // +Y of the group points from the tip up to the grip
    pl.grp.position.copy(grip).addScaledVector(d, len);              // group origin at the tip
    pl.shaft.scale.y = len + 0.05; pl.grip.position.y = len - 0.07; pl.basket.position.y = 0.08;
  }

  /* ---------------- ski poses ----------------
     s: { tuck 0..1, plow 0..1, stop 0..1, stopSide, push 0..1 (pole push, with s.t for the rhythm),
          air, fallen, lean (body inclination, rad), feet: [{x, yaw}] in figure space } */
  const qz = a => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a);
  function pose(g, s) {
    const tk = s.tuck, st = s.stop, flex = s.air ? 0.35 : 0;
    // pole push / skating cycle (phase 0 = plant): the torso crunches down over the poles during the push,
    // rises again in the recovery; when skating the hips and shoulders also rock over the gliding ski
    const pk = s.push || 0, sk = s.skate || 0, pph = s.pushPh ?? (s.t * 1.6) % 1, gl = s.glide || 0;
    const crunch = pk * (Math.exp(-((pph - 0.38) ** 2) / 0.03) - 0.25);
    // tricks: crouch before a jump (deep in the knees), flip (knees pulled up), spin (stretched tall)
    const cr = s.crouch || 0, fl = s.flip || 0, sp = s.spin || 0;
    const sink = (0.1 + 0.36 * tk + 0.1 * st + 0.12 * flex + 0.04 * s.plow + 0.08 * pk + 0.12 * sk + 0.08 * crunch) * (1 - 0.8 * sp) + 0.3 * cr + 0.3 * fl;
    // deep inclination (fast turns): hips drop toward the snow on the inside, the inside hand reaches down to it
    const inc = clamp((Math.abs(s.lean) - 0.35) / 0.45, 0, 1), inSide = -Math.sign(s.lean || 1);
    const dyF = s.feet ? Math.abs((s.feet[0].y || 0) - (s.feet[1].y || 0)) : 0;
    const pelvis = V((s.shift || 0) + inSide * 0.12 * inc, PELVIS_Y - sink - 0.3 * dyF + 0.04 * inc, -0.05 - 0.15 * tk - 0.04 * st);
    // angulation: hips go with the inclination, the upper body stays more upright (counter-lean)
    const ang = -0.45 * s.lean * (1 - 0.6 * tk);
    const qP = qy(st * 0.35 * (s.stopSide || 1) - gl * 0.12 * sk).multiply(qx((0.28 + 0.62 * tk + 0.2 * pk + 0.25 * crunch) * (1 - 0.7 * sp) + 0.3 * cr + 0.35 * fl)).multiply(qz(ang * 0.3 - gl * 0.1 * sk));
    const qC = qy(gl * 0.18 * sk).multiply(qx((0.34 + 0.82 * tk + 0.1 * st + 0.3 * pk + 0.55 * crunch) * (1 - 0.7 * sp) + 0.25 * cr + 0.15 * fl)).multiply(qz(ang + gl * 0.16 * sk));
    const qH = qx(0.12 + 0.2 * tk - 0.1 * pk + 0.15 * crunch).multiply(qz(ang * 1.2 + gl * 0.1 * sk));
    if (s.fallen) {
      // sliding on the back, feet first: body stretched out, legs straight, head lifted, arms out to the sides
      torso(g, V(0, PELVIS_Y, -0.02), qx(0.04), qx(0.22), qx(0.3));
      legs(g, [{ pos: V(HIP_X + 0.07, ANKLE_H - 0.02, 0.06), pitch: 0.35 }, { pos: V(-HIP_X - 0.05, ANKLE_H - 0.01, -0.02), pitch: 0.3 }], [V(0.1, 0, 1), V(-0.1, 0, 1)]);
      armIK(g, 0, V(0.62, 1.22, -0.05), V(0.6, -1, -0.4)); armIK(g, 1, V(-0.6, 1.1, 0.05), V(-0.6, -1, -0.4));
      apply(g); polesFrom(g, [V(0.9, 0.6, -0.4), V(-0.9, 0.5, -0.5)]); return;
    }
    torso(g, pelvis, qP, qC, qH);
    legs(g, s.feet.map((f, k) => ({ pos: V(f.x, ANKLE_H + (f.y || 0), f.z || 0), yaw: f.yaw, pitch: 0 })),
      s.feet.map((f, k) => V(SIDES[k] * 0.12 + Math.sin(f.yaw) * 0.6, 0, 1)));
    // arms: racing stance hands forward and wide; tuck hands together in front of the face
    const hy = pelvis.y + 0.18 + 0.05 * tk, tips = [];
    for (let k = 0; k < 2; k++) {
      const sd = SIDES[k];
      let hand = V(sd * lerp(0.33, 0.12, tk), lerp(hy + 0.05, pelvis.y + 0.2, tk), lerp(0.38, 0.52, tk) + 0.05 * st);
      let tip = V(sd * lerp(0.42, 0.3, tk), 0.02, lerp(-0.45, -1.0, tk));
      if (tk > 0.4) tip.y = lerp(0.02, hand.y - 0.12, (tk - 0.4) / 0.6);       // poles tucked under the arms, pointing back
      if (pk > 0) {                        // double pole push, keyframed from real race starts
        // [phase, hand (out, up from pelvis, forward), tip (out, up, forward)]: plant -> push -> release -> swing up -> plant
        const K = [[0, [0.27, 0.5, 0.48], [0.34, 0.0, 0.3]], [0.35, [0.3, 0.02, 0.02], [0.36, 0.0, -0.4]], [0.55, [0.32, -0.12, -0.42], [0.4, 0.08, -1.15]],
          [0.78, [0.3, 0.12, 0.05], [0.38, 1.25, -0.55]], [1, [0.27, 0.5, 0.48], [0.34, 0.0, 0.3]]];
        let j = 0; while (pph > K[j + 1][0]) j++;
        const u0 = (pph - K[j][0]) / (K[j + 1][0] - K[j][0]), u = u0 * u0 * (3 - 2 * u0);
        const mix = (a, b) => V(sd * lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u));
        const h = mix(K[j][1], K[j + 1][1]).add(V(0, pelvis.y, 0)), tp = mix(K[j][2], K[j + 1][2]);
        h.x += gl * 0.06 * sk;
        hand.lerp(h, pk); tip.lerp(tp.add(V(0, 0, 0)), pk);
      }
      if (inc > 0 && sd === inSide && !s.air) {   // inside hand almost touching the snow (ground plane in figure space: y = -x tan(lean))
        const gx = sd * 0.48, gy = -gx * Math.tan(s.lean) + 0.1;
        hand.lerp(V(gx, Math.max(gy, 0.15), 0.25), inc);
        tip.lerp(V(sd * 0.45, hand.y + 0.05, -1.0), inc);
      }
      if (s.air) { hand.add(V(sd * 0.1, 0.12, 0.05)); tip.y = Math.max(tip.y, 0.3); }
      // flip: arms stuck out to the sides, poles trailing; spin: arms in on the body, poles straight down along the legs
      if (fl > 0) { hand.lerp(V(sd * 0.72, pelvis.y + 0.42, 0.12), fl); tip.lerp(V(sd * 1.15, pelvis.y + 0.1, -0.75), fl); }
      if (sp > 0) { hand.lerp(V(sd * 0.24, pelvis.y + 0.12, 0.16), sp); tip.lerp(V(sd * 0.26, -0.15, -0.35), sp); }
      armIK(g, k, hand, V(sd * 0.7, -0.6, -0.3));
      tips.push(tip);
    }
    apply(g);
    polesFrom(g, tips);
  }
  function polesFrom(g, tips) {
    for (let k = 0; k < 2; k++) {
      const palm = palmOf(g, k), d = tips[k].clone().sub(palm).setLength(POLE_L);
      placePole(g.poles[k], palm.clone().add(V(0, 0.06, 0)), palm.clone().add(d));
    }
  }
  const lerp = (a, b, t) => a + (b - a) * t;


  /* ---------------- static people (spectators, photographers) ----------------
     A low-detail body posed once and baked to a plain mesh. Colours are written as key colours
     so one baked shape can be recoloured for many outfits (Racer.recolor). */
  const KEYS = { suit: 0xff0000, accent: 0x00ff00, skin: 0x0000ff, glove: 0xffff00, boot: 0xff00ff, buckle: 0x00ffff, sole: 0x808080, hat: 0xffffff };
  const POSES = {
    stand: { hands: [[0.2, 0.86, 0.06], [-0.2, 0.86, 0.06]], chest: 0.04 },
    cheer: { hands: [[0.3, 1.98, 0.12], [-0.3, 1.98, 0.12]], chest: -0.08 },
    clap: { hands: [[0.03, 1.3, 0.3], [-0.03, 1.3, 0.3]], chest: 0.06 },
    photo: { hands: [[0.08, 1.56, 0.24], [-0.08, 1.56, 0.24]], chest: 0.12 },
  };
  function bakePerson(female, pose, q = 0.45) {
    const fi = female ? 1 : 0, C = {};
    for (const k in KEYS) C[k] = new THREE.Color(KEYS[k]);
    const geo = buildGeometry(female, C, q);
    const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ skinning: true }));
    const J = BIND[fi], bones = [];
    for (let b = 0; b < NB; b++) {
      const bone = new THREE.Bone(); bone.position.copy(PARENT[b] < 0 ? J[b] : J[b].clone().sub(J[PARENT[b]])); bones.push(bone);
      if (PARENT[b] < 0) mesh.add(bone); else bones[PARENT[b]].add(bone);
    }
    mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones));
    const g = { bones, fi, P: J.map(v => v.clone()), Q: bones.map(() => new THREE.Quaternion()) };
    const ps = POSES[pose] || POSES.stand;
    torso(g, V(0, PELVIS_Y - 0.01, 0), qx(0.02), qx(ps.chest), qx(pose === 'photo' ? 0.05 : -0.05));
    legs(g, [{ pos: V(0.12, ANKLE_H, 0.02), yaw: 0.15 }, { pos: V(-0.12, ANKLE_H, -0.02), yaw: -0.15 }], [V(0.1, 0, 1), V(-0.1, 0, 1)]);
    for (let k = 0; k < 2; k++) armIK(g, k, V(...ps.hands[k]), V(SIDES[k] * 0.7, -0.6, -0.4));
    apply(g); mesh.updateMatrixWorld(true);
    const pos = geo.attributes.position, out = new Float32Array(pos.count * 3), t = new THREE.Vector3(), sc = female ? 0.96 : 1;
    for (let i = 0; i < pos.count; i++) { mesh.boneTransform(i, t); out[i * 3] = t.x * sc; out[i * 3 + 1] = t.y * sc; out[i * 3 + 2] = t.z * sc; }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(out, 3));
    bg.setAttribute('color', geo.attributes.color.clone());
    bg.setIndex(geo.index.clone()); bg.computeVertexNormals(); bg.computeBoundingSphere();
    geo.dispose();
    return bg;
  }
  // copy of a baked person with an outfit: { suit, accent, skin, glove, boot, hat } colours
  function recolor(bg, outfit) {
    const g = bg.clone(), c = g.attributes.color, map = [];
    for (const k in KEYS) map.push([new THREE.Color(KEYS[k]), new THREE.Color(outfit[k] ?? outfit.suit)]);
    const tmp = new THREE.Color();
    for (let i = 0; i < c.count; i++) {
      tmp.setRGB(c.getX(i), c.getY(i), c.getZ(i));
      let best = map[0], bd = 9; for (const m of map) { const d = Math.abs(m[0].r - tmp.r) + Math.abs(m[0].g - tmp.g) + Math.abs(m[0].b - tmp.b); if (d < bd) { bd = d; best = m; } }
      c.setXYZ(i, best[1].r, best[1].g, best[1].b);
    }
    c.needsUpdate = true; return g;
  }

  return { build, pose, ANKLE_H, bakePerson, recolor, SKINS };
})();
