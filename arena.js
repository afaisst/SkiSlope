/* ------------------------------ Arena ------------------------------
   Race atmosphere: sponsor boards and a cheering crowd at the start and in
   the finish (a curved banner wall with the stands behind it), spectator
   groups along the course, photographers in some curves who take action
   shots of the racer (shown after the run), and snow cannons at the sides.
   Spectators are baked low-detail bodies (Racer.bakePerson) drawn with one
   InstancedMesh per sex / pose / outfit; only groups near the camera are
   filled in each frame. All sponsor names are made up.
--------------------------------------------------------------------- */
const Arena = (() => {
// the game modules live in index.html's block scope; it hands them over with Arena.link()
let Course, CFG, RNG, World, Skier, Game, clamp;
return {
  link(d) { ({ Course, CFG, RNG, World, Skier, Game, clamp } = d); },
  SPONSORS: [['ALPENGLOW', '#0b3d91', '#ffffff'], ['FROSTLINE', '#ffd400', '#0b2a55'], ['NORDWAND BANK', '#ffffff', '#1a3d7a'], ['PEAKVISION', '#101820', '#ffd400'],
    ['GLACIER WATER', '#1e88e5', '#ffffff'], ['SNOWCREST', '#e53935', '#ffffff'], ['VELOX TIMING', '#ffffff', '#e53935'], ['EDELWEISS AIR', '#0b3d91', '#ffd400']],
  OUTFITS: [
    { suit: 0xc62828, accent: 0x1a1a1a, hat: 0xffffff }, { suit: 0x1565c0, accent: 0xffffff, hat: 0xc62828 }, { suit: 0x2e7d32, accent: 0x1b1b1b, hat: 0xffd54f },
    { suit: 0xffb300, accent: 0x263238, hat: 0x263238 }, { suit: 0x6a1b9a, accent: 0xffffff, hat: 0xff7043 }, { suit: 0x37474f, accent: 0xff7043, hat: 0x90caf9 },
    { suit: 0xf5f5f5, accent: 0x1565c0, hat: 0x1565c0 }, { suit: 0xd84315, accent: 0x212121, hat: 0x212121 }],
  POSES: ['stand', 'cheer', 'clap'],

  // decide where things go (called before the trees are planted so the forest leaves room)
  plan() {
    const C = Course, rnd = this.rnd = RNG.make('arena:' + C.seed + C.mode), L = C.L;
    const spots = [];
    for (let s = 120; s < L - 80; s += 4) { const ns = C.netAt(s); if (ns && !C.netAt(s - 4)) spots.push([s + 6, ns]); }
    const pick = (n) => { const out = []; while (spots.length && out.length < n) out.push(spots.splice(Math.floor(rnd() * spots.length), 1)[0]); return out; };
    this.photoSpots = pick(Math.min(4, Math.max(3, Math.floor(spots.length / 2))));
    this.crowdSpots = pick(6);
    this.cannonSpots = [];
    let sd = rnd() < .5 ? -1 : 1;
    for (let s = 90 + rnd() * 60; s < L - 60; s += 140 + rnd() * 110) {
      if (C.jumps.concat(C.rollers).some(J => Math.abs(s - J.s) < 30) || C.netAt(s) === sd) continue;
      this.cannonSpots.push([s, sd]); sd = -sd;
    }
  },
  // keep trees out of the start and finish areas, the spectator spots and the cannons
  clear(z, u) {
    const W = CFG.trailW, L = Course.L, a = Math.abs(u);
    if (z > -36 && z < 28 && a < W / 2 + 7) return false;
    if (z > L - 48 && a < W / 2 + 8) return false;
    for (const [s, sd] of this.photoSpots.concat(this.crowdSpots)) if (Math.sign(u) === sd && Math.abs(z - s - 3) < 9 && a < Course.netU + 4) return false;
    for (const [s, sd] of this.cannonSpots) if (Math.sign(u) === sd && Math.abs(z - s) < 4 && Math.abs(a - W / 2 - 3.2) < 3) return false;
    return true;
  },
  build(scene) {
    this.scene = scene; this.groups = []; this.photogs = []; this.shots = []; this.cannons = [];
    this.root = new THREE.Group(); scene.add(this.root);
    const C = Course, rnd = this.rnd, W = CFG.trailW;
    this.buildPeopleMeshes();
    this.boardMat = this.sponsorMaterial();
    // --- start: boards on both sides, crowd behind them
    const side = (z0, z1, u, rows, spacing, group) => {
      for (const sd of [-1, 1]) {
        this.boards(z0, z1, sd * u);
        for (let r = 0; r < rows; r++) for (let z = z0 + 1 + rnd() * spacing; z < z1 - 0.5; z += spacing * (0.8 + rnd() * 0.5))
          this.person(group, C.centerX(z) + sd * (u + 1 + r * 0.9 + rnd() * 0.3), z, 0.3 * r, sd);
      }
    };
    const start = this.group('start', -10);
    side(-32, 26, W / 2 + 1.2, 2, 1.4, start);
    // --- finish: banner wall round the run-out, stands behind it
    const L = C.L, zEnd = L + 140, fin = this.group('finish', L + 20);
    side(L - 45, zEnd, W / 2 + 1.2, 3, 1.25, fin);
    this.finishArc(zEnd, W / 2 + 1.2, fin);
    this.fence = { z0: L - 45, z1: zEnd, u: W / 2 + 0.7, zStop: zEnd + W / 2 - 1 };
    // --- spectators and photographers along the course (outside of curves, behind the nets)
    for (const [s, sd] of this.photoSpots) this.photographer(s + 4, sd);
    for (const [s, sd] of this.crowdSpots) {
      const g = this.group('course', s), n = 6 + Math.floor(rnd() * 8);
      for (let k = 0; k < n; k++) { const z = s - 4 + k * 1.1 + rnd() * 0.4; this.person(g, C.centerX(z) + sd * (C.netU + 1.6 + (k % 2) * 0.8 + rnd() * 0.3), z, 0, sd); }
    }
    // --- snow cannons on the trail sides
    for (const [s, sd] of this.cannonSpots) this.cannon(s, sd);
    this.flash = new THREE.PointLight(0xffffff, 0, 25); scene.add(this.flash);
    if (!this.rt) {
      const R = World.renderer, PW = 1280, PH = 800;
      this.rt = R.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget ? new THREE.WebGLMultisampleRenderTarget(PW, PH) : new THREE.WebGLRenderTarget(PW, PH);
      if (this.rt.samples !== undefined) this.rt.samples = 4;
      this.rt.texture.encoding = THREE.sRGBEncoding;
    }
    this.photoCam = new THREE.PerspectiveCamera(16, 1280 / 800, 0.5, 1500);
    this.t = 0;
  },

  /* --------- people --------- */
  buildPeopleMeshes() {
    // one InstancedMesh per (sex, pose, outfit); capacity grows with the people placed
    this.meshes = {}; if (!this.base) this.base = {};
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.peopleMat = mat;
    for (const sex of [0, 1]) for (const p of this.POSES) if (!this.base[sex + p]) this.base[sex + p] = Racer.bakePerson(!!sex, p);
  },
  meshFor(sex, pose, o) {
    const key = sex + pose + o;
    if (!this.meshes[key]) {
      const out = this.OUTFITS[o];
      const g = Racer.recolor(this.base[sex + pose], { suit: out.suit, accent: out.accent, hat: out.hat, skin: Racer.SKINS[(o + sex) % Racer.SKINS.length], glove: 0x222222, boot: 0x3e2723, buckle: 0x3e2723, sole: 0x111111 });
      const m = new THREE.InstancedMesh(g, this.peopleMat, 400);
      m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = true;
      this.root.add(m); this.meshes[key] = m;
    }
    return this.meshes[key];
  },
  group(kind, z) { const g = { kind, z, people: [], excite: 0 }; this.groups.push(g); return g; },
  person(g, x, z, lift, sd) {
    const C = Course, y = C.meshHeight(x, z) + lift;
    const face = Math.atan2(C.centerX(z) - x, 0.0001) + (this.rnd() - 0.5) * 0.5;   // towards the trail
    g.people.push({ x, y, z, rot: face, sex: this.rnd() < 0.45 ? 1 : 0, o: Math.floor(this.rnd() * this.OUTFITS.length), ph: this.rnd() * 6.28, rate: 5 + this.rnd() * 4, clap: this.rnd() < 0.35 });
  },
  finishArc(zEnd, r, g) {
    const C = Course, cx = C.centerX(zEnd), pts = [];
    for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; pts.push([cx - Math.cos(a) * r, zEnd + Math.sin(a) * r]); }
    this.boardLine(pts, [cx, zEnd]);
    for (let row = 0; row < 3; row++) {
      const rr = r + 1 + row * 0.9;
      for (let a = 0.05; a < Math.PI - 0.05; a += 1.2 / rr) {
        const x = cx - Math.cos(a) * rr, z = zEnd + Math.sin(a) * rr;
        g.people.push({ x, y: C.meshHeight(x, z) + 0.3 * row, z, rot: Math.atan2(cx - x, zEnd - 30 - z), sex: this.rnd() < 0.45 ? 1 : 0, o: Math.floor(this.rnd() * this.OUTFITS.length), ph: this.rnd() * 6.28, rate: 5 + this.rnd() * 4, clap: this.rnd() < 0.35 });
      }
    }
  },

  /* --------- sponsor boards --------- */
  sponsorMaterial() {
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 128;
    const g = cv.getContext('2d'), n = this.SPONSORS.length, w = 2048 / n;
    this.SPONSORS.forEach(([name, bg, fg], i) => {
      g.fillStyle = bg; g.fillRect(i * w, 0, w, 128);
      g.fillStyle = fg; g.font = '800 54px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(name, i * w + w / 2, 66, w - 24);
      g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(i * w + w - 3, 0, 3, 128);
    });
    g.fillStyle = '#ffd400'; g.fillRect(0, 0, 2048, 10);
    const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
    this.boardBack = new THREE.MeshLambertMaterial({ color: 0xc9d2dc, side: THREE.BackSide });
    return new THREE.MeshLambertMaterial({ map: t });
  },
  boards(z0, z1, u) {
    const C = Course, pts = [];
    for (let z = z0; z <= z1 + 1e-6; z += 2) pts.push([C.centerX(z) + u, z]);
    this.boardLine(pts, [C.centerX((z0 + z1) / 2), (z0 + z1) / 2]);
  },
  // a 1 m high banner wall along a polyline [x, z], texture running along it (one sponsor every 4 m)
  // the printed side faces the point 'toward' (the trail); the back is plain
  boardLine(pts, toward) {
    const C = Course, pos = [], uv = [], idx = [], H = 1.0;
    // front-face normal of a segment going along (dx, dz) is (-dz, dx): flip the line if it faces away
    const m0 = Math.floor((pts.length - 1) / 2), [ax, az] = pts[m0], [bx, bz] = pts[m0 + 1];
    if (-(bz - az) * (toward[0] - ax) + (bx - ax) * (toward[1] - az) < 0) pts = pts.slice().reverse();
    let d = 0;
    pts.forEach(([x, z], k) => {
      if (k) d += Math.hypot(x - pts[k - 1][0], z - pts[k - 1][1]);
      const y = C.meshHeight(x, z) - 0.1;
      pos.push(x, y, z, x, y + H, z); uv.push(d / 32, 0, d / 32, 1);
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.boardMat); m.castShadow = true; m.receiveShadow = true; this.root.add(m);
    const back = new THREE.Mesh(g, this.boardBack); back.receiveShadow = true; this.root.add(back);
  },

  /* --------- photographers --------- */
  photographer(s, sd) {
    // stands on a snow platform behind the net so the camera looks over it, a little below the curve
    const C = Course, x = C.centerX(s) + sd * (C.netU + 2.2), z = s, y = C.meshHeight(x, z), PH = 1.3;
    const g = Racer.recolor(Racer.bakePerson(this.rnd() < 0.4, 'photo', 0.6), { suit: 0xff6d00, accent: 0x212121, hat: 0x212121, skin: Racer.SKINS[1], glove: 0x222222, boot: 0x3e2723, sole: 0x111111 });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.5, PH + 1, 10).translate(0, (PH + 1) / 2 - 1, 0), new THREE.MeshLambertMaterial({ color: 0xf4f8ff }));
    plat.position.set(x, y, z); plat.castShadow = plat.receiveShadow = true; this.root.add(plat);
    const grp = new THREE.Group(); grp.position.set(x, y + PH, z);
    const body = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); body.castShadow = true; grp.add(body);
    const cam = new THREE.Group(); cam.position.set(0, 1.56, 0.26);
    const dark = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    cam.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.09), dark));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 10).rotateX(Math.PI / 2).translate(0, 0, 0.18), new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }));
    cam.add(lens); grp.add(cam);
    this.root.add(grp);
    this.photogs.push({ grp, x, y: y + PH + 1.56, z, sd, taken: false, prevD: 1e9 });
  },
  shoot(p) {
    const S = Skier, R = World.renderer, cam = this.photoCam;
    cam.position.set(p.x, p.y + 0.05, p.z);
    cam.lookAt(S.x, (S.fallen ? S.y + 0.3 : S.y + 0.8), S.z);
    const d = Math.hypot(S.x - p.x, S.z - p.z); cam.fov = clamp(14 * 25 / Math.max(8, d), 9, 30); cam.updateProjectionMatrix();
    const prevT = R.getRenderTarget();
    R.setRenderTarget(this.rt); R.render(World.scene, cam); R.setRenderTarget(prevT);
    const w = this.rt.width, h = this.rt.height, px = new Uint8Array(w * h * 4);
    R.readRenderTargetPixels(this.rt, 0, 0, w, h, px);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '600 30px "Barlow Condensed", sans-serif';
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6;
    g.fillText(`${Math.round(Math.hypot(S.vx, S.vz) * 3.6)} km/h · ${Game.time.toFixed(2)} s`, 22, h - 22);
    this.shots.push({ url: cv.toDataURL('image/jpeg', 0.92), when: Game.time, fallen: S.fallen });
    this.flash.position.set(p.x, p.y + 0.3, p.z); this.flash.intensity = 3; this.flashT = 0.08;
  },

  /* --------- snow cannons --------- */
  cannon(s, sd) {
    const C = Course, x = C.centerX(s) + sd * (CFG.trailW / 2 + 3.2), z = s, y = C.meshHeight(x, z);
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = sd > 0 ? -Math.PI / 2 - 0.5 : Math.PI / 2 + 0.5;
    const M = c => new THREE.MeshLambertMaterial({ color: c });
    const yellow = M(0xf2c200), grey = M(0x5b6670), dark = M(0x22272b), pad = M(0xd32f2f);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 8).translate(0, 1.6, 0), grey); grp.add(tower);
    const padM = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.6, 10).translate(0, 0.8, 0), pad); grp.add(padM);   // safety padding
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 1.2).translate(0, 0.12, 0), dark); grp.add(base);
    const head = new THREE.Group(); head.position.y = 3.3; head.rotation.x = -0.35; grp.add(head);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 1.3, 18, 1, true).rotateX(Math.PI / 2), yellow); barrel.material.side = THREE.DoubleSide; head.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 6, 20), dark); ring.position.z = 0.65; head.add(ring);
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.5, 18), dark); back.position.z = -0.62; back.rotation.y = Math.PI; head.add(back);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10).rotateX(Math.PI / 2), grey); head.add(hub);
    const fan = new THREE.Group(); head.add(fan); this.cannons.push({ fan });
    for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.02).translate(0, 0.25, 0), grey); b.rotation.z = k * Math.PI / 3; b.rotation.y = 0.4; fan.add(b); }
    grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.root.add(grp);
    // collide like a tree (padded pole)
    const t = { x, z, R: 2.2, H: 3.5, y, what: 'snow cannon' };
    const key = Math.floor(x / 10) + ',' + Math.floor(z / 10);
    if (!World.treeHash.has(key)) World.treeHash.set(key, []);
    World.treeHash.get(key).push(t);
  },

  /* --------- per frame --------- */
  reset() {
    this.shots = []; this.t = 0;
    for (const p of this.photogs || []) { p.taken = false; p.prevD = 1e9; }
  },
  update(dt, cam) {
    if (!this.groups) return;
    this.t += dt;
    const S = Skier, st = Game.state, t = this.t;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.intensity = 0; }
    for (const c of this.cannons) c.fan.rotation.z += dt * 2.5;
    // photographers: follow the racer with the camera, shoot at the closest point (or when they crash nearby)
    for (const p of this.photogs) {
      const d = Math.hypot(S.x - p.x, S.z - p.z);
      if (d < 120) p.grp.rotation.y = Math.atan2(S.x - p.x, S.z - p.z);
      if (!p.taken && st === 'running' && S.z > 0) {
        // the racer coming at the lens (12-24 m away), else the closest point, or a crash nearby
        const coming = S.z < p.z - 2 && d < 24 && d > 12;
        if (coming || (d > p.prevD + 0.05 && p.prevD < 40) || (S.fallen && d < 45 && S.fallT > 0.25)) { p.taken = true; this.shoot(p); }
        p.prevD = d;
      }
    }
    // crowds: excitement when the racer is near (finish: from 150 m before until well after the line)
    for (const g of this.groups) {
      let ex = 0;
      if (g.kind === 'start') ex = st === 'ready' ? 0.35 : Game.time < 6 && S.z < 60 ? 1 : 0.15;
      else if (g.kind === 'finish') ex = S.z > Course.L - 150 ? 1 : 0.2;
      else ex = Math.abs(S.z - g.z) < 70 ? 1 : 0.1;
      if (S.fallen && g.kind !== 'finish') ex *= 0.3;
      g.excite += (ex - g.excite) * Math.min(1, dt * 3);
    }
    // fill the instance lists with the groups near the camera
    for (const k in this.meshes) this.meshes[k].count = 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const cp = cam.position;
    for (const g of this.groups) {
      if (Math.abs(g.z - cp.z) > (g.kind === 'finish' ? 400 : 220)) continue;
      for (const p of g.people) {
        const beat = Math.sin(t * p.rate * 0.5 + p.ph), hot = g.excite > 0.5;
        const pose = hot ? (p.clap ? (beat > 0 ? 'clap' : 'stand') : (beat > -0.2 ? 'cheer' : 'stand')) : (g.excite > 0.25 && p.clap && beat > 0.6 ? 'clap' : 'stand');
        const hop = hot && !p.clap ? Math.max(0, Math.sin(t * p.rate + p.ph)) * 0.12 * g.excite : 0;
        const mesh = this.meshFor(p.sex, pose, p.o);
        if (mesh.count >= 400) continue;
        e.set(0, p.rot + (hot ? Math.sin(t * 0.8 + p.ph) * 0.15 : 0), 0); q.setFromEuler(e);
        m.compose(v.set(p.x, p.y + hop, p.z), q, one);
        mesh.setMatrixAt(mesh.count++, m);
      }
    }
    for (const k in this.meshes) this.meshes[k].instanceMatrix.needsUpdate = true;
  },
  // run-out fence: the banner wall stops you (no crash, the run is over anyway or you are still racing)
  fenceCheck(S) {
    const f = this.fence; if (!f || S.z < f.z0) return;
    const u = S.x - Course.centerX(S.z);
    if (Math.abs(u) > f.u && S.z < f.z1) { S.x = Course.centerX(S.z) + Math.sign(u) * f.u; if (Math.sign(S.vx) === Math.sign(u)) S.vx *= -0.2; S.vz *= 0.99; }   // slide along the boards
    if (S.z > f.zStop) { S.z = f.zStop; S.vz = Math.min(0, S.vz); S.vx *= 0.5; }
  },
  // results card: action shots gallery
  gallery(el) {
    el.textContent = '';
    if (!this.shots.length) return;
    const h = document.createElement('p'); h.className = 'shotsT'; h.textContent = `Action shots (${this.shots.length})`; el.append(h);
    const row = document.createElement('div'); row.className = 'shots';
    for (const s of this.shots) {
      const im = document.createElement('img'); im.src = s.url; im.alt = 'Action shot at ' + s.when.toFixed(2) + ' s';
      im.onclick = () => { const lb = document.getElementById('lightbox'); lb.querySelector('img').src = s.url; lb.hidden = false; };
      row.append(im);
    }
    el.append(row);
  },
};
})();
