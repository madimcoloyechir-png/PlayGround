'use strict';
/* ============================================================
   LAST DROP 3D — données, personnages, armes, décor
   ============================================================ */

const TAU = Math.PI * 2;
const WORLD_LIMIT = 132;
const CELL = 4;
const LEVEL_H = 3.0;

const RARITIES = [
  { name: 'COMMUN', css: '#b8c6bb', hex: 0xb8c6bb, mult: 1.00, weight: 44 },
  { name: 'RARE', css: '#3da5ff', hex: 0x3da5ff, mult: 1.18, weight: 28 },
  { name: 'ÉPIQUE', css: '#b266ff', hex: 0xb266ff, mult: 1.40, weight: 16 },
  { name: 'MYTHIQUE', css: '#ff5b8f', hex: 0xff5b8f, mult: 1.65, weight: 8 },
  { name: 'LÉGENDE', css: '#ffb22e', hex: 0xffb22e, mult: 2.00, weight: 4 }
];

const SKINS = {
  bonbi: { name: 'BONBI', tag: 'Lapin pastel', letter: 'B', css: '#ffb7d0', icon: '🐰', scale: 0.86, mount: [0.5, 1.22, 0.3], viewY: 1.15 },
  bob: { name: "BOB L'ÉPONGE", tag: 'Éponge des mers', letter: 'B', css: '#ffe45c', icon: '🧽', scale: 1.0, mount: [0.58, 1.32, 0.28], viewY: 1.2 },
  sonic: { name: 'SONIC', tag: 'Hérisson supersonique', letter: 'S', css: '#5b9bff', icon: '🦔', scale: 0.98, mount: [0.42, 1.24, 0.28], viewY: 1.15 },
  elite: { name: 'ÉLITE', tag: 'Agent tactique doré', letter: 'É', css: '#ffd36a', icon: '🛡️', scale: 1.0, mount: [0.5, 1.26, 0.3], viewY: 1.2 }
};
const SKIN_IDS = ['bonbi', 'bob', 'sonic', 'elite'];

const WEAPON_DEFS = {
  assault: { name: 'FUSIL D’ASSAUT', short: 'ASSAUT', dmg: 17, rate: 0.115, pellets: 1, spread: 0.022, range: 150, speed: 0 },
  shotgun: { name: 'FUSIL À POMPE', short: 'POMPE', dmg: 10, rate: 0.82, pellets: 8, spread: 0.075, range: 34, speed: 0 },
  carbine: { name: 'CARABINE', short: 'CARABINE', dmg: 44, rate: 0.58, pellets: 1, spread: 0.006, range: 220, speed: 0 },
  repulsor: { name: 'GRENADE RÉPULSIVE', short: 'RÉPULSIVE', dmg: 26, rate: 2.2, pellets: 1, spread: 0.01, range: 55, speed: 26, radius: 7.2 }
};
const WEAPON_IDS = ['assault', 'shotgun', 'carbine', 'repulsor'];

const BUILD_DEFS = {
  wall: { name: 'MUR', cost: 10, hp: 160 },
  ramp: { name: 'RAMPE', cost: 10, hp: 140 },
  floor: { name: 'SOL', cost: 10, hp: 140 },
  roof: { name: 'TOIT', cost: 10, hp: 150 }
};
const BUILD_IDS = ['wall', 'ramp', 'floor', 'roof'];
const RAMP_DIRS = [[0, -1], [-1, 0], [0, 1], [1, 0]]; // index = rotation Y * PI/2

const BOT_NAMES = ['VORTEX', 'LUNA', 'KAI', 'NYX', 'ORBIT', 'ZED', 'ECHO', 'PIXEL', 'TITAN', 'MIRA', 'FURY', 'ONYX', 'JADE', 'REX', 'KIRA', 'BOLT', 'SABLE', 'NOVA', 'VEX'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function rr(rng, a, b) { return a + rng() * (b - a); }

/* ---------- matériaux & primitives ---------- */
function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial({
    color: color,
    roughness: o.rough !== undefined ? o.rough : 0.78,
    metalness: o.metal !== undefined ? o.metal : 0.04,
    emissive: o.emissive !== undefined ? o.emissive : 0x000000,
    emissiveIntensity: o.ei !== undefined ? o.ei : 1,
    transparent: !!o.transparent,
    opacity: o.opacity !== undefined ? o.opacity : 1,
    flatShading: !!o.flat
  });
}
function baseMat(color, o = {}) {
  return new THREE.MeshBasicMaterial({
    color: color,
    transparent: !!o.transparent,
    opacity: o.opacity !== undefined ? o.opacity : 1,
    side: o.side !== undefined ? o.side : THREE.FrontSide,
    depthWrite: o.depthWrite !== undefined ? o.depthWrite : true
  });
}
function addBox(parent, material, w, h, d, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.shadow !== false;
  parent.add(m);
  return m;
}
function addSphere(parent, material, rx, ry, rz, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, o.seg || 16, Math.max(6, Math.round((o.seg || 16) * 0.66))), material);
  m.scale.set(rx, ry, rz);
  m.position.set(x, y, z);
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.shadow !== false;
  parent.add(m);
  return m;
}
function addCapsule(parent, material, radius, length, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, o.seg || 12), material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.shadow !== false;
  parent.add(m);
  return m;
}
function addCyl(parent, material, rt, rb, h, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg || 12), material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  if (o.ry) m.rotation.y = o.ry;
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.shadow !== false;
  parent.add(m);
  return m;
}
function addCone(parent, material, r, h, x, y, z, o = {}) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, o.seg || 8), material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  m.castShadow = o.shadow !== false;
  m.receiveShadow = o.shadow !== false;
  parent.add(m);
  return m;
}
function addDisc(parent, material, r, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), material);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  parent.add(m);
  return m;
}

/* ============================================================
   PERSONNAGES 3D
   ============================================================ */
function buildBonbi() {
  const g = new THREE.Group();
  const pink = mat(0xffa3c4), cream = mat(0xfff1e6, { rough: 0.82 }), lilac = mat(0x7a5cff, { rough: 0.68 }),
    lilacD = mat(0x5940d6, { rough: 0.7 }), dark = mat(0x241a2e, { rough: 0.25 }), white = mat(0xffffff, { rough: 0.32 }),
    rose = mat(0xff5d8f, { rough: 0.5 }), mint = mat(0x8df5dc, { emissive: 0x1a8f7e, ei: 0.45 });

  // torse hoodie
  addSphere(g, lilac, 0.41, 0.38, 0.31, 0, 1.08, 0, { seg: 20 });
  addSphere(g, lilacD, 0.37, 0.13, 0.29, 0, 0.8, 0);
  addSphere(g, cream, 0.23, 0.23, 0.09, 0, 1.06, 0.265);
  addBox(g, white, 0.035, 0.2, 0.03, -0.09, 1.2, 0.315, { shadow: false });
  addBox(g, white, 0.035, 0.2, 0.03, 0.09, 1.2, 0.315, { shadow: false });
  addSphere(g, mint, 0.055, 0.055, 0.03, 0, 1.03, 0.345, { shadow: false, seg: 10 });
  addSphere(g, white, 0.12, 0.12, 0.12, 0, 0.87, -0.33, { seg: 10 });

  // tête
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.61, 0); g.add(head);
  addSphere(head, cream, 0.37, 0.345, 0.33, 0, 0, 0, { seg: 20 });
  addSphere(head, pink, 0.085, 0.055, 0.03, -0.24, -0.07, 0.27, { shadow: false, seg: 10 });
  addSphere(head, pink, 0.085, 0.055, 0.03, 0.24, -0.07, 0.27, { shadow: false, seg: 10 });
  addSphere(head, rose, 0.048, 0.034, 0.035, 0, -0.05, 0.332, { shadow: false, seg: 10 });
  addSphere(head, dark, 0.03, 0.018, 0.02, 0, -0.105, 0.305, { shadow: false, seg: 8 });
  for (const s of [-1, 1]) {
    addSphere(head, dark, 0.066, 0.092, 0.04, s * 0.13, 0.035, 0.3, { shadow: false, seg: 12 });
    addSphere(head, white, 0.023, 0.028, 0.015, s * 0.13 + 0.02, 0.072, 0.337, { shadow: false, seg: 8 });
    addSphere(head, white, 0.01, 0.012, 0.008, s * 0.13 - 0.018, 0.01, 0.339, { shadow: false, seg: 6 });
    // oreilles
    const ear = new THREE.Group(); ear.position.set(s * 0.165, 0.27, -0.02); ear.rotation.z = s * -0.14; ear.rotation.x = -0.08; head.add(ear);
    addCapsule(ear, cream, 0.088, 0.3, 0, 0.27, 0, { seg: 12 });
    addCapsule(ear, pink, 0.05, 0.24, 0, 0.275, 0.055, { shadow: false, seg: 10 });
  }

  // bras
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(s * 0.43, 1.3, 0); g.add(arm);
    addCapsule(arm, lilac, 0.095, 0.28, 0, -0.16, 0, { seg: 12 });
    addSphere(arm, cream, 0.105, 0.105, 0.105, 0, -0.37, 0, { seg: 12 });
    arm.rotation.x = -1.08;
    arm.rotation.z = s * -0.1;
  }
  // jambes
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(s * 0.19, 0.68, 0); g.add(leg);
    addCapsule(leg, lilacD, 0.115, 0.3, 0, -0.2, 0, { seg: 12 });
    addSphere(leg, cream, 0.14, 0.105, 0.2, 0, -0.56, 0.06, { seg: 12 });
  }
  return g;
}

function buildBob() {
  const g = new THREE.Group();
  const yellow = mat(0xf7df45, { rough: 0.72 }), holes = mat(0xc9a91f, { rough: 0.85 }), white = mat(0xffffff, { rough: 0.55 }),
    dark = mat(0x1b1a14, { rough: 0.3 }), blue = mat(0x3f8deb, { rough: 0.25 }), red = mat(0xe23b32, { rough: 0.55 }),
    brown = mat(0x8a5a2b, { rough: 0.8 }), blackMat = mat(0x141414, { rough: 0.4 });

  // corps éponge
  const body = new THREE.Group(); body.name = 'body'; body.position.set(0, 1.62, 0); g.add(body);
  addBox(body, yellow, 0.98, 0.98, 0.46, 0, 0, 0);
  // trous d'éponge
  const spotDefs = [
    [-0.36, 0.34, 0.07, 0.105], [0.36, 0.38, 0.06, 0.08], [-0.38, -0.26, 0.075, 0.09], [0.32, -0.33, 0.07, 0.11],
    [-0.42, 0.05, 0.055, 0.06], [0.43, -0.06, 0.05, 0.07], [-0.08, -0.4, 0.045, 0.07], [0.1, 0.42, 0.035, 0.05]
  ];
  for (const [sx, sy, sr, sz] of spotDefs) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(sr, 16), holes);
    d.position.set(sx, sy, 0.232); d.scale.y = sz / sr; body.add(d);
  }
  // côtés
  for (const side of [-1, 1]) {
    for (const [sz2, sy2, r] of [[-0.14, 0.24, 0.075], [0.12, -0.18, 0.06], [-0.06, -0.3, 0.05], [0.15, 0.32, 0.045]]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(r, 14), holes);
      d.position.set(side * 0.492, sy2, sz2); d.rotation.y = side * Math.PI / 2; body.add(d);
    }
  }
  // visage (sur +Z)
  for (const s of [-1, 1]) {
    addSphere(body, white, 0.135, 0.14, 0.09, s * 0.155, 0.16, 0.215, { seg: 16 });
    addSphere(body, blue, 0.062, 0.07, 0.035, s * 0.15, 0.155, 0.3, { shadow: false, seg: 12 });
    addSphere(body, dark, 0.03, 0.038, 0.02, s * 0.148, 0.152, 0.328, { shadow: false, seg: 10 });
    addSphere(body, white, 0.013, 0.016, 0.01, s * 0.148 - 0.022, 0.19, 0.343, { shadow: false, seg: 6 });
    addBox(body, dark, 0.09, 0.022, 0.02, s * 0.16, 0.33, 0.236, { rz: s * 0.16, shadow: false });
    addSphere(body, red, 0.06, 0.045, 0.02, s * 0.33, -0.02, 0.232, { shadow: false, seg: 10 });
    for (const fx of [0.29, 0.37]) addSphere(body, holes, 0.014, 0.014, 0.01, s * fx, 0.0, 0.242, { shadow: false, seg: 6 });
  }
  addCyl(body, yellow, 0.042, 0.05, 0.28, 0, 0.03, 0.37, { rx: Math.PI / 2, shadow: false, seg: 10 });
  addSphere(body, yellow, 0.055, 0.055, 0.055, 0, 0.03, 0.515, { seg: 10 });
  addSphere(body, dark, 0.185, 0.048, 0.025, 0, -0.19, 0.236, { shadow: false, seg: 14 });
  addBox(body, white, 0.075, 0.115, 0.035, -0.045, -0.255, 0.24, { shadow: false });
  addBox(body, white, 0.075, 0.115, 0.035, 0.045, -0.255, 0.24, { shadow: false });

  // chemise, cravate, pantalon
  addBox(g, white, 0.93, 0.24, 0.45, 0, 1.02, 0);
  addBox(g, brown, 0.9, 0.34, 0.44, 0, 0.77, 0);
  addBox(g, dark, 0.92, 0.055, 0.45, 0, 0.92, 0, { shadow: false });
  // cravate
  addBox(g, red, 0.095, 0.24, 0.035, 0, 1.03, 0.232);
  addCone(g, red, 0.07, 0.11, 0, 1.16, 0.232, { rx: Math.PI, shadow: false, seg: 4 });
  // col
  addBox(g, white, 0.12, 0.09, 0.04, -0.085, 1.15, 0.226, { rz: 0.55, shadow: false });
  addBox(g, white, 0.12, 0.09, 0.04, 0.085, 1.15, 0.226, { rz: -0.55, shadow: false });

  // bras
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(s * 0.54, 1.4, 0); g.add(arm);
    addCapsule(arm, yellow, 0.045, 0.34, 0, -0.2, 0, { seg: 10 });
    addSphere(arm, white, 0.098, 0.098, 0.098, 0, -0.42, 0, { seg: 12 });
    arm.rotation.x = -1.1;
    arm.rotation.z = s * -0.08;
  }
  // jambes
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(s * 0.19, 0.62, 0); g.add(leg);
    addCapsule(leg, yellow, 0.045, 0.38, 0, -0.26, 0, { seg: 10 });
    addSphere(leg, blackMat, 0.115, 0.07, 0.19, 0, -0.55, 0.07, { seg: 12 });
    addBox(leg, white, 0.06, 0.025, 0.02, 0, -0.53, 0.255, { shadow: false });
  }
  return g;
}

function buildSonic() {
  const g = new THREE.Group();
  const blue = mat(0x2166f0, { rough: 0.45 }), blueD = mat(0x1749b8, { rough: 0.5 }), tan = mat(0xf2c38b, { rough: 0.75 }),
    white = mat(0xffffff, { rough: 0.32 }), dark = mat(0x14161c, { rough: 0.25 }), red = mat(0xff2d3f, { rough: 0.42 }),
    green = mat(0x2bd67b, { rough: 0.25, emissive: 0x0d6b3a, ei: 0.35 }), gold = mat(0xf7c948, { rough: 0.35, metal: 0.4 });

  // torse
  addSphere(g, blue, 0.3, 0.37, 0.25, 0, 1.1, 0, { seg: 18 });
  addSphere(g, tan, 0.19, 0.26, 0.09, 0, 1.05, 0.185, { seg: 14 });
  // tête
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.62, 0); g.add(head);
  addSphere(head, blue, 0.37, 0.35, 0.36, 0, 0, 0, { seg: 20 });
  // museau
  addSphere(head, tan, 0.23, 0.16, 0.19, 0, -0.09, 0.28, { seg: 16 });
  addSphere(head, dark, 0.062, 0.05, 0.055, 0, -0.02, 0.45, { shadow: false, seg: 10 });
  // yeux joints
  for (const s of [-1, 1]) {
    const eye = addSphere(head, white, 0.115, 0.185, 0.075, s * 0.105, 0.115, 0.28, { shadow: false, seg: 16 });
    eye.rotation.z = s * -0.16;
    addSphere(head, green, 0.055, 0.08, 0.03, s * 0.085, 0.1, 0.345, { shadow: false, seg: 12 });
    addSphere(head, dark, 0.03, 0.048, 0.02, s * 0.083, 0.1, 0.373, { shadow: false, seg: 10 });
    addSphere(head, white, 0.012, 0.018, 0.01, s * 0.083 - 0.015, 0.13, 0.39, { shadow: false, seg: 6 });
    addBox(head, blueD, 0.14, 0.035, 0.05, s * 0.115, 0.285, 0.275, { rz: s * -0.42, shadow: false });
    // oreilles
    addCone(head, blue, 0.115, 0.28, s * 0.235, 0.38, -0.02, { rz: s * -0.28, seg: 7 });
    addCone(head, tan, 0.06, 0.16, s * 0.225, 0.36, 0.035, { rz: s * -0.28, seg: 6, shadow: false });
  }
  // pointes (quills)
  const quills = [
    [0, 0.3, -0.22, -1.05, 0.16, 0.46, 0],
    [0, 0.13, -0.34, -1.5, 0.17, 0.52, 0],
    [0, -0.1, -0.36, -1.9, 0.165, 0.5, 0],
    [0, -0.3, -0.26, -2.25, 0.14, 0.42, 0],
    [-0.27, 0.05, -0.2, -1.45, 0.13, 0.4, 0.58],
    [0.27, 0.05, -0.2, -1.45, 0.13, 0.4, -0.58]
  ];
  for (const [x, y, z, rx, r, h, rz] of quills) addCone(head, blue, r, h, x, y, z, { rx: rx, rz: rz || 0, seg: 7 });

  // bras
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(s * 0.32, 1.33, 0); g.add(arm);
    addCapsule(arm, tan, 0.055, 0.26, 0, -0.15, 0, { seg: 10 });
    addCyl(arm, white, 0.085, 0.085, 0.07, 0, -0.31, 0, { seg: 10, rx: Math.PI / 2 });
    addSphere(arm, white, 0.115, 0.115, 0.115, 0, -0.42, 0, { seg: 12 });
    arm.rotation.x = -1.1; arm.rotation.z = s * -0.12;
  }
  // jambes + chaussures rouges
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(s * 0.15, 0.65, 0); g.add(leg);
    addCapsule(leg, blue, 0.07, 0.3, 0, -0.2, 0, { seg: 10 });
    addCyl(leg, white, 0.105, 0.1, 0.11, 0, -0.35, 0, { seg: 12 });
    addCyl(leg, white, 0.11, 0.11, 0.045, 0, -0.42, 0, { seg: 12 });
    addSphere(leg, red, 0.155, 0.115, 0.27, 0, -0.535, 0.095, { seg: 14 });
    addBox(leg, white, 0.3, 0.06, 0.06, 0, -0.52, 0.15, { shadow: false });
    addBox(leg, gold, 0.07, 0.05, 0.04, 0, -0.47, 0.185, { shadow: false });
  }
  return g;
}

function buildElite() {
  const g = new THREE.Group();
  const armor = mat(0x1d2228, { rough: 0.42, metal: 0.55 }), armor2 = mat(0x333a42, { rough: 0.45, metal: 0.5 }),
    suit = mat(0x11151a, { rough: 0.8 }), gold = mat(0xf5b93b, { rough: 0.28, metal: 0.75, emissive: 0x6b4300, ei: 0.25 }),
    visor = mat(0x6ffcff, { rough: 0.15, metal: 0.2, emissive: 0x35d7e8, ei: 2.2 }), black = mat(0x0a0c0f, { rough: 0.35 });

  // torse
  addBox(g, suit, 0.5, 0.42, 0.28, 0, 0.97, 0);
  addCapsule(g, armor, 0.29, 0.28, 0, 1.3, 0, { seg: 14 });
  g.children[g.children.length - 1].scale.set(1.12, 1, 0.78);
  addBox(g, armor2, 0.58, 0.32, 0.08, 0, 1.34, 0.235);
  addBox(g, gold, 0.4, 0.05, 0.035, 0, 1.46, 0.282, { shadow: false });
  addBox(g, gold, 0.05, 0.22, 0.035, 0, 1.34, 0.282, { shadow: false });
  addBox(g, gold, 0.18, 0.045, 0.035, -0.15, 1.24, 0.282, { rz: 0.55, shadow: false });
  addBox(g, gold, 0.18, 0.045, 0.035, 0.15, 1.24, 0.282, { rz: -0.55, shadow: false });
  // ceinture & pochettes
  addBox(g, black, 0.54, 0.1, 0.33, 0, 0.86, 0);
  addBox(g, gold, 0.1, 0.11, 0.05, 0, 0.86, 0.175);
  for (const s of [-1, 1]) addBox(g, armor2, 0.12, 0.16, 0.12, s * 0.25, 0.81, 0.16);
  // sac dorsal
  addBox(g, armor2, 0.42, 0.5, 0.2, 0, 1.28, -0.29);
  addBox(g, black, 0.32, 0.22, 0.08, 0, 1.34, -0.41);
  addBox(g, gold, 0.2, 0.035, 0.02, 0, 1.4, -0.445, { shadow: false });
  addBox(g, visor, 0.06, 0.06, 0.02, 0.12, 1.27, -0.445, { shadow: false }).material = visor;
  addCyl(g, armor2, 0.025, 0.025, 0.6, -0.17, 1.72, -0.3, { seg: 8 });

  // tête casquée
  const head = new THREE.Group(); head.name = 'head'; head.position.set(0, 1.76, 0); g.add(head);
  addSphere(head, armor, 0.27, 0.29, 0.28, 0, 0, 0, { seg: 18 });
  addBox(head, armor2, 0.46, 0.16, 0.12, 0, 0.04, 0.22);
  addBox(head, visor, 0.38, 0.085, 0.05, 0, 0.055, 0.275, { shadow: false });
  addBox(head, gold, 0.085, 0.06, 0.4, 0, 0.25, -0.01);
  addBox(head, black, 0.24, 0.14, 0.14, 0, -0.13, 0.22);
  for (const s of [-1, 1]) {
    addCyl(head, armor2, 0.075, 0.085, 0.13, s * 0.25, -0.03, 0.02, { rz: Math.PI / 2, seg: 10 });
    addCyl(head, gold, 0.035, 0.035, 0.02, s * 0.275, 0.03, 0.1, { rx: Math.PI / 2, seg: 8, shadow: false });
  }
  addCyl(head, armor2, 0.012, 0.012, 0.34, 0.2, 0.33, -0.08, { seg: 6 });
  addSphere(head, visor, 0.03, 0.03, 0.03, 0.2, 0.51, -0.08, { shadow: false, seg: 8 });

  // bras
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.name = s < 0 ? 'armL' : 'armR'; arm.position.set(s * 0.41, 1.47, 0); g.add(arm);
    addSphere(arm, armor2, 0.15, 0.13, 0.16, 0, 0.0, 0, { seg: 12 });
    addBox(arm, gold, 0.19, 0.03, 0.2, 0, 0.06, 0, { shadow: false });
    addCapsule(arm, suit, 0.085, 0.26, 0, -0.2, 0, { seg: 10 });
    addCapsule(arm, armor2, 0.095, 0.1, 0, -0.28, 0, { seg: 10 });
    addSphere(arm, black, 0.095, 0.095, 0.095, 0, -0.44, 0, { seg: 10 });
    arm.rotation.x = -1.05; arm.rotation.z = s * -0.08;
  }
  // jambes
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR'; leg.position.set(s * 0.17, 0.72, 0); g.add(leg);
    addCapsule(leg, suit, 0.115, 0.32, 0, -0.22, 0, { seg: 12 });
    addBox(leg, armor2, 0.2, 0.2, 0.14, 0, -0.17, 0.075);
    addBox(leg, gold, 0.12, 0.03, 0.03, 0, -0.13, 0.155, { shadow: false });
    addBox(leg, armor, 0.18, 0.26, 0.2, 0, -0.43, 0.02);
    addBox(leg, armor2, 0.2, 0.12, 0.34, 0, -0.62, 0.08);
    addBox(leg, gold, 0.14, 0.03, 0.02, 0, -0.6, 0.255, { shadow: false });
  }
  return g;
}

const CHAR_TEMPLATES = {};
const CHAR_BUILDERS = { bonbi: buildBonbi, bob: buildBob, sonic: buildSonic, elite: buildElite };

function getCharTemplate(skinId) {
  if (!CHAR_TEMPLATES[skinId]) CHAR_TEMPLATES[skinId] = CHAR_BUILDERS[skinId]();
  return CHAR_TEMPLATES[skinId];
}

function instantiateCharacter(skinId) {
  const info = SKINS[skinId] || SKINS.bonbi;
  const g = getCharTemplate(skinId).clone(true);
  g.scale.setScalar(info.scale || 1);
  const parts = {};
  for (const n of ['legL', 'legR', 'armL', 'armR', 'head', 'body']) parts[n] = g.getObjectByName(n) || null;
  const gunMount = new THREE.Group();
  gunMount.position.fromArray(info.mount);
  g.add(gunMount);
  g.userData = { skinId: skinId, parts: parts, gunMount: gunMount };
  return g;
}

function animateCharacter(g, t, moveFactor, aimTilt) {
  const p = g.userData && g.userData.parts; if (!p) return;
  const w = moveFactor;
  if (p.legL) p.legL.rotation.x = Math.sin(t) * 0.72 * w;
  if (p.legR) p.legR.rotation.x = -Math.sin(t) * 0.72 * w;
  if (p.armL) { p.armL.rotation.x = -1.06 + Math.sin(t) * 0.08 * w; p.armL.rotation.z = 0.1; }
  if (p.armR) { p.armR.rotation.x = -1.06 - Math.sin(t) * 0.08 * w; p.armR.rotation.z = -0.1; }
  if (p.head) p.head.rotation.x = (aimTilt || 0) * 0.25;
  if (p.body) p.body.position.y = 1.62 + Math.abs(Math.sin(t)) * 0.035 * w;
}

/* ============================================================
   ARMES 3D
   ============================================================ */
function makeGun(kind, accentHex) {
  const g = new THREE.Group();
  const dark = mat(0x22282b, { rough: 0.4, metal: 0.6 }), mid = mat(0x4a5554, { rough: 0.45, metal: 0.45 }),
    grip = mat(0x151a1b, { rough: 0.75, metal: 0.1 }), wood = mat(0x8c5a34, { rough: 0.7 }),
    accent = mat(accentHex, { rough: 0.3, metal: 0.5, emissive: accentHex, ei: 0.55 }),
    glow = mat(accentHex, { rough: 0.15, metal: 0.2, emissive: accentHex, ei: 2.0 });
  const S = { shadow: false };
  if (kind === 'assault') {
    addBox(g, mid, 0.11, 0.18, 0.62, 0, 0, 0.3, S);
    addBox(g, dark, 0.09, 0.12, 0.4, 0, 0.005, 0.8, S);
    addBox(g, accent, 0.1, 0.035, 0.22, 0, 0.07, 0.78, S);
    addBox(g, dark, 0.09, 0.15, 0.34, 0, -0.02, -0.19, S);
    addBox(g, grip, 0.075, 0.2, 0.11, 0, -0.16, 0.02, Object.assign({ rx: 0.28 }, S));
    addBox(g, grip, 0.085, 0.26, 0.15, 0, -0.2, 0.36, Object.assign({ rx: -0.18 }, S));
    addBox(g, accent, 0.09, 0.045, 0.15, 0, -0.325, 0.395, Object.assign({ rx: -0.18 }, S));
    addBox(g, dark, 0.05, 0.055, 0.4, 0, 0.12, 0.5, S);
    addBox(g, mid, 0.07, 0.09, 0.16, 0, 0.165, 0.28, S);
    addBox(g, accent, 0.03, 0.03, 0.03, 0, 0.215, 0.28, S);
    addCyl(g, dark, 0.026, 0.03, 0.32, 0, 0.005, 1.05, Object.assign({ rx: Math.PI / 2, seg: 8 }, S));
  } else if (kind === 'shotgun') {
    addBox(g, wood, 0.12, 0.17, 0.42, 0, -0.04, -0.22, S);
    addBox(g, mid, 0.13, 0.17, 0.5, 0, 0, 0.24, S);
    addBox(g, accent, 0.135, 0.04, 0.3, 0, 0.09, 0.24, S);
    addBox(g, wood, 0.15, 0.12, 0.26, 0, -0.08, 0.66, S);
    addCyl(g, accent, 0.03, 0.03, 0.18, 0, -0.08, 0.66, Object.assign({ rx: Math.PI / 2, seg: 10 }, S));
    for (const sx of [-0.045, 0.045]) addCyl(g, dark, 0.04, 0.04, 0.78, sx, 0.035, 0.86, Object.assign({ rx: Math.PI / 2, seg: 10 }, S));
    addBox(g, glow, 0.14, 0.025, 0.04, 0, 0.085, 1.2, S);
    addBox(g, grip, 0.08, 0.18, 0.1, 0, -0.15, 0.02, Object.assign({ rx: 0.3 }, S));
  } else if (kind === 'carbine') {
    addBox(g, mid, 0.09, 0.17, 0.52, 0, 0, 0.3, S);
    addBox(g, dark, 0.085, 0.15, 0.36, 0, -0.02, -0.17, S);
    addBox(g, accent, 0.09, 0.045, 0.26, 0, 0.07, 0.3, S);
    addCyl(g, dark, 0.025, 0.028, 0.62, 0, 0.005, 0.86, Object.assign({ rx: Math.PI / 2, seg: 8 }, S));
    addBox(g, accent, 0.05, 0.05, 0.09, 0, 0.005, 1.16, S);
    addCyl(g, mid, 0.055, 0.055, 0.34, 0, 0.16, 0.34, Object.assign({ rx: Math.PI / 2, seg: 12 }, S));
    addCyl(g, dark, 0.068, 0.068, 0.05, 0, 0.16, 0.18, Object.assign({ rx: Math.PI / 2, seg: 12 }, S));
    addCyl(g, glow, 0.05, 0.05, 0.02, 0, 0.16, 0.52, Object.assign({ rx: Math.PI / 2, seg: 12 }, S));
    addBox(g, grip, 0.08, 0.26, 0.13, 0, -0.19, 0.37, Object.assign({ rx: -0.12 }, S));
    addBox(g, grip, 0.075, 0.2, 0.11, 0, -0.16, 0.02, Object.assign({ rx: 0.28 }, S));
    addBox(g, accent, 0.03, 0.12, 0.06, 0.055, 0.02, 0.24, Object.assign({ rz: -0.25 }, S));
  } else {
    addCyl(g, mid, 0.085, 0.095, 0.58, 0, 0, 0.28, Object.assign({ rx: Math.PI / 2, seg: 12 }, S));
    addCyl(g, dark, 0.12, 0.1, 0.3, 0, 0, 0.7, Object.assign({ rx: Math.PI / 2, seg: 12 }, S));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.028, 8, 22), glow);
    ring.position.set(0, 0, 0.86); g.add(ring);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), glow);
    orb.position.set(0, 0, 0.9); g.add(orb);
    addCyl(g, accent, 0.135, 0.135, 0.05, 0, 0, 0.56, Object.assign({ rx: Math.PI / 2, seg: 14 }, S));
    addBox(g, dark, 0.1, 0.16, 0.32, 0, -0.03, -0.2, S);
    addBox(g, grip, 0.08, 0.2, 0.1, 0, -0.16, 0.03, Object.assign({ rx: 0.28 }, S));
    addBox(g, mid, 0.18, 0.05, 0.14, 0, 0.11, 0.26, S);
  }
  return g;
}

/* ============================================================
   BUTIN 3D
   ============================================================ */
function makeLootMesh(type, rarity) {
  const g = new THREE.Group();
  const isMats = type === 'mats';
  const r = RARITIES[isMats ? 0 : rarity];
  const col = isMats ? 0xe4b25a : r.hex;
  const boxMat = mat(0x18221f, { rough: 0.45, metal: 0.55 });
  const glow = mat(col, { rough: 0.25, metal: 0.4, emissive: col, ei: 1.1 });
  const beamCol = isMats ? 0xffd27a : r.hex;
  addBox(g, boxMat, 0.82, 0.52, 0.62, 0, 0.42, 0, { shadow: false });
  addBox(g, glow, 0.88, 0.1, 0.68, 0, 0.72, 0, { shadow: false });
  addBox(g, glow, 0.52, 0.15, 0.045, 0, 0.43, 0.33, { shadow: false });
  addBox(g, boxMat, 0.58, 0.08, 0.07, 0, 0.43, 0.345, { shadow: false });
  for (const s of [-1, 1]) {
    addBox(g, glow, 0.06, 0.56, 0.66, s * 0.39, 0.43, 0, { shadow: false });
    addBox(g, mat(0x0d1412, { rough: 0.5, metal: 0.5 }), 0.07, 0.2, 0.08, s * 0.39, 0.12, 0.34, { shadow: false });
  }
  // faisceau
  const beamH = isMats ? 3.6 : 5 + rarity * 1.0;
  const beamMat = baseMat(beamCol, { transparent: true, opacity: isMats ? 0.16 : 0.26 + rarity * 0.025, side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.26, beamH, 10, 1, true), beamMat);
  beam.position.y = 0.75 + beamH / 2; g.add(beam);
  const beam2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.06, beamH * 0.9, 6, 1, true), baseMat(beamCol, { transparent: true, opacity: 0.55, depthWrite: false }));
  beam2.position.y = 0.75 + beamH * 0.45; g.add(beam2);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 26), baseMat(beamCol, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; g.add(ring);
  g.userData = { type: type, rarity: rarity, beam: beam, beamMat: beamMat, ring: ring, isMats: isMats };
  return g;
}

/* ============================================================
   CONSTRUCTIONS 3D (origine au sol, rampe montante vers -Z)
   ============================================================ */
const BUILD_MATS = {
  wood: mat(0xc9945c, { rough: 0.82 }),
  woodD: mat(0x9a6b3e, { rough: 0.86 }),
  woodL: mat(0xdfb27c, { rough: 0.8 }),
  metal: mat(0x4a5453, { rough: 0.4, metal: 0.6 }),
  roof: mat(0x8e5a3c, { rough: 0.84 }),
  glow: mat(0xe8ff8a, { rough: 0.3, emissive: 0xd5fa4f, ei: 1.2 })
};

function makeBuildMesh(type) {
  const g = new THREE.Group();
  const S = { shadow: true };
  if (type === 'wall') {
    addBox(g, BUILD_MATS.wood, 4, 2.96, 0.2, 0, 1.5, 0, S);
    for (const x of [-1.86, -0.62, 0.62, 1.86]) addBox(g, BUILD_MATS.woodL, 0.22, 2.9, 0.11, x, 1.5, 0.14, { shadow: false });
    for (const y of [0.16, 1.5, 2.84]) addBox(g, BUILD_MATS.woodD, 4.0, 0.2, 0.32, 0, y, 0, S);
    addBox(g, BUILD_MATS.woodD, 0.14, 4.15, 0.12, 0, 1.55, 0.2, { rz: 0.64, shadow: false });
    addBox(g, BUILD_MATS.woodD, 0.14, 4.15, 0.12, 0, 1.55, -0.2, { rz: -0.64, shadow: false });
    for (const x of [-1.86, 1.86]) for (const y of [0.16, 2.84]) addBox(g, BUILD_MATS.glow, 0.12, 0.12, 0.36, x, y, 0, { shadow: false });
  } else if (type === 'ramp') {
    const angle = Math.atan2(3, 4);
    const slab = addBox(g, BUILD_MATS.wood, 4, 0.22, 5, 0, 1.5, 0, { rx: angle });
    for (const z of [-1.55, -0.55, 0.45, 1.45]) {
      addBox(g, BUILD_MATS.woodL, 3.86, 0.08, 0.24, 0, 1.5 - z * 0.75 + 0.15, z, { rx: angle, shadow: false });
    }
    for (const x of [-1.88, 1.88]) {
      addBox(g, BUILD_MATS.woodD, 0.2, 4.1, 0.24, x, 1.52, 0, { rx: angle });
      addBox(g, BUILD_MATS.metal, 0.12, 0.45, 0.12, x, 0.24, -1.92);
      addBox(g, BUILD_MATS.metal, 0.12, 0.45, 0.12, x, 2.76, 1.92);
    }
    addBox(g, BUILD_MATS.woodD, 4, 0.16, 0.24, 0, 0.09, -2.0, S);
    addBox(g, BUILD_MATS.glow, 3.2, 0.06, 0.1, 0, 0.22, 1.95, { shadow: false });
  } else if (type === 'floor') {
    addBox(g, BUILD_MATS.wood, 4, 0.18, 4, 0, 0.1, 0, S);
    for (const z of [-1, 0, 1]) addBox(g, BUILD_MATS.woodD, 4, 0.06, 0.12, 0, 0.21, z, { shadow: false });
    for (const x of [-1.9, 1.9]) addBox(g, BUILD_MATS.woodD, 0.2, 0.3, 4.05, x, 0.15, 0, S);
    for (const z of [-1.9, 1.9]) addBox(g, BUILD_MATS.woodD, 4.05, 0.3, 0.2, 0, 0.15, z, S);
    for (const x of [-1.7, 0, 1.7]) for (const z of [-1.7, 1.7]) addBox(g, BUILD_MATS.metal, 0.1, 0.08, 0.1, x, 0.22, z, { shadow: false });
  } else {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.9, 2.7, 4, 1), BUILD_MATS.roof);
    cone.position.y = 1.35; cone.rotation.y = Math.PI / 4; cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      addBox(g, BUILD_MATS.woodD, 4.0, 0.24, 0.26, Math.cos(a) * 1.48, 0.13, Math.sin(a) * 1.48, { ry: -a + Math.PI / 2, shadow: false });
    }
    addBox(g, BUILD_MATS.woodL, 0.18, 0.18, 4.1, 0, 1.42, 0, { rx: 0.6, shadow: false });
    addBox(g, BUILD_MATS.woodL, 4.1, 0.18, 0.18, 0, 1.42, 0, { rz: 0.6, shadow: false });
    addBox(g, BUILD_MATS.glow, 0.16, 0.3, 0.16, 0, 2.76, 0, { shadow: false });
  }
  return g;
}

function makeGhostMesh(type) {
  const g = makeBuildMesh(type);
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xa5ff6a, transparent: true, opacity: 0.42, depthWrite: false });
  g.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 4; } });
  g.userData = { ghostMat: ghostMat };
  return g;
}

/* ============================================================
   MONDE 3D — île, décor, POI, ciel
   ============================================================ */
function darker(hex, f = 0.72) { return new THREE.Color(hex).multiplyScalar(f).getHex(); }

function makeGrassTexture(rng) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#7b9a52'; x.fillRect(0, 0, 512, 512);
  const pal = ['#93b263', '#668848', '#a9b86a', '#577843', '#b6a66b', '#84a45b', '#6f914d'];
  for (let i = 0; i < 2400; i++) {
    x.globalAlpha = 0.05 + rng() * 0.17;
    x.fillStyle = pal[(rng() * pal.length) | 0];
    const px = rng() * 512, py = rng() * 512, rx = 3 + rng() * 18, ry = 2 + rng() * 9;
    x.beginPath(); x.ellipse(px, py, rx, ry, rng() * Math.PI, 0, TAU); x.fill();
  }
  x.globalAlpha = 0.14;
  for (let i = 0; i < 1800; i++) {
    x.fillStyle = rng() > 0.5 ? '#d7e09a' : '#395a2f';
    x.fillRect((rng() * 512) | 0, (rng() * 512) | 0, 1.5, 1.5);
  }
  x.globalAlpha = 1;
  return c;
}

function createWorld(scene, renderer) {
  const rng = mulberry32(20261229);
  const colliders = [];
  const pois = [
    { name: 'BASE AURORE', x: -52, z: -38, y: 7.8 },
    { name: 'VILLAGE PIN', x: 51, z: -38, y: 5.6 },
    { name: 'LES CONTENEURS', x: -47, z: 44, y: 6.1 },
    { name: 'TOUR DE GUET', x: 42, z: 46, y: 12.8 },
    { name: 'BALISE DE DROP', x: 0, z: -22, y: 7.8 }
  ];

  /* ---------- ciel ---------- */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x2f78c4) },
      uHorizon: { value: new THREE.Color(0xffd7a6) },
      uBottom: { value: new THREE.Color(0x8fa88f) },
      uSunColor: { value: new THREE.Color(0xffe1a8) },
      uSunDir: { value: new THREE.Vector3(0.46, 0.36, 0.62).normalize() }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'varying vec3 vDir; uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uBottom; uniform vec3 uSunColor; uniform vec3 uSunDir;',
      'void main(){',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.52));',
      '  col = mix(col, uBottom, clamp(-h * 4.0, 0.0, 1.0));',
      '  float sd = max(dot(d, normalize(uSunDir)), 0.0);',
      '  col += uSunColor * pow(sd, 520.0) * 4.0;',
      '  col += uSunColor * pow(sd, 10.0) * 0.32;',
      '  float band = smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.08, 0.36, h));',
      '  col = mix(col, vec3(1.0, 0.88, 0.72), band * 0.14);',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), skyMat);
  sky.frustumCulled = false; scene.add(sky);
  scene.fog = new THREE.Fog(0xe6d4b6, 95, 330);

  /* ---------- lumières ---------- */
  const hemi = new THREE.HemisphereLight(0xdbeaff, 0x4b5a3a, 1.25); scene.add(hemi);
  const amb = new THREE.AmbientLight(0xfff1de, 0.22); scene.add(amb);
  const sun = new THREE.DirectionalLight(0xffe3bd, 2.35);
  sun.position.set(58, 92, 70); sun.castShadow = true;
  const shadowSize = renderer && renderer.capabilities && renderer.capabilities.maxTextureSize > 4096 ? 2048 : 1024;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.camera.left = -112; sun.shadow.camera.right = 112; sun.shadow.camera.top = 112; sun.shadow.camera.bottom = -112;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 330; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun); scene.add(sun.target);
  const fill = new THREE.DirectionalLight(0x9fc6ff, 0.45); fill.position.set(-60, 40, -50); scene.add(fill);

  /* ---------- sol, eau, plage ---------- */
  const grassTex = new THREE.CanvasTexture(makeGrassTexture(rng));
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set(13, 13);
  grassTex.colorSpace = THREE.SRGBColorSpace;
  if (renderer) grassTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.012; ground.receiveShadow = true; scene.add(ground);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(300, 3, 300), mat(0x74694f, { rough: 1 }));
  slab.position.y = -1.51; scene.add(slab);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), mat(0x3b96b0, { rough: 0.22, metal: 0.2, transparent: true, opacity: 0.95 }));
  water.rotation.x = -Math.PI / 2; water.position.y = -0.62; scene.add(water);

  // taches de terrain
  function patch(x, z, rx, rz, color, opacity) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 26), baseMat(color, { transparent: true, opacity: opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.033, z); m.scale.set(rx, rz, 1); scene.add(m);
  }
  patch(-52, -38, 23, 17, 0xd0b582, 0.5); patch(51, -38, 21, 16, 0xc9b17f, 0.45);
  patch(-47, 44, 20, 16, 0xc7b182, 0.42); patch(42, 46, 13, 13, 0xc2ae80, 0.45);
  patch(0, -22, 9, 9, 0xcdbb8e, 0.42);
  for (let i = 0; i < 16; i++) {
    const a = rng() * TAU, r = 18 + rng() * 105;
    patch(Math.cos(a) * r, Math.sin(a) * r, 8 + rng() * 20, 5 + rng() * 12, i % 3 === 0 ? 0x4d7a43 : i % 3 === 1 ? 0xa8b560 : 0x93a668, 0.2);
  }
  // chemins de terre
  const roadMat = mat(0xc3ac7a, { rough: 1 });
  function road(x1, z1, x2, z2, width = 3.4) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, len), roadMat);
    m.position.set((x1 + x2) / 2, 0.026, (z1 + z2) / 2); m.rotation.y = Math.atan2(dx, dz); m.receiveShadow = true; scene.add(m);
  }
  road(-37, -29, -8, -8, 4.2); road(-8, -8, 0, 8, 4.6); road(0, 8, 33, -26, 3.8);
  road(33, -26, 49, -37, 3.6); road(-8, -8, -34, 31, 3.8); road(-34, 31, -45, 43, 3.8);
  road(0, 8, 31, 32, 3.8); road(31, 32, 41, 45, 3.6); road(-37, -29, 30, 30, 3.0);
  road(49, -37, 47, -31, 2.8);

  /* ---------- montagnes & nuages ---------- */
  const mountMats = [mat(0x53705c, { rough: 1, flat: true }), mat(0x627c66, { rough: 1, flat: true }), mat(0x48624f, { rough: 1, flat: true })];
  const snowMat = mat(0xeef2e4, { rough: 0.9, flat: true });
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU + rr(rng, -0.07, 0.07);
    const r = rr(rng, 196, 244), h = rr(rng, 26, 58), br = rr(rng, 24, 42);
    const m = new THREE.Mesh(new THREE.ConeGeometry(br, h, 6, 1), mountMats[i % 3]);
    m.position.set(Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r); m.rotation.y = rng() * TAU; scene.add(m);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(br * 0.27, h * 0.28, 6, 1), snowMat);
    cap.position.set(m.position.x, h * 0.86 - 4, m.position.z); cap.rotation.y = m.rotation.y; scene.add(cap);
  }
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.86, emissive: 0xfff0dc, emissiveIntensity: 0.28, fog: false });
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  const clouds = [];
  for (let i = 0; i < 11; i++) {
    const cg = new THREE.Group();
    const n = 4 + ((rng() * 3) | 0);
    for (let k = 0; k < n; k++) {
      const s = rr(rng, 4.5, 8.5);
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((k - n / 2) * 6.4 + rr(rng, -2, 2), rr(rng, -1.4, 1.6), rr(rng, -3, 3)); m.scale.set(s, s * 0.55, s * 0.8); cg.add(m);
    }
    cg.position.set(rr(rng, -250, 250), rr(rng, 56, 88), rr(rng, -270, 110));
    cg.userData.speed = rr(rng, 0.5, 1.3); scene.add(cg); clouds.push(cg);
  }

  /* ---------- helpers bâtiments ---------- */
  const conc = mat(0x79867e, { rough: 0.9 }), concD = mat(0x3b4a46, { rough: 0.88 }), concL = mat(0x9ba79d, { rough: 0.9 });
  const metalD = mat(0x26312f, { rough: 0.42, metal: 0.58 }), metalM = mat(0x4a5755, { rough: 0.45, metal: 0.5 });
  const glass = mat(0x8fe4ff, { rough: 0.15, metal: 0.3, emissive: 0x2aa6d8, ei: 0.75 });
  const glowCyan = mat(0x62f5ff, { rough: 0.2, emissive: 0x2fd1e8, ei: 2.2 });
  const accentMat = mat(0xd5fa4f, { rough: 0.4, emissive: 0x9fc42c, ei: 0.95 });
  const wood = mat(0xa87447, { rough: 0.86 }), woodD = mat(0x7c5534, { rough: 0.9 }), woodL = mat(0xc79a65, { rough: 0.84 });
  const roofRed = mat(0x9a4335, { rough: 0.86 }), roofBlue = mat(0x3d5a66, { rough: 0.86 }), roofGreen = mat(0x47634b, { rough: 0.86 });

  function deco(m, w, h, d, x, y, z, o = {}) { return addBox(scene, m, w, h, d, x, y, z, Object.assign({ shadow: true }, o)); }
  function solid(m, w, h, d, x, yBase, z, o = {}) {
    const mesh = addBox(scene, m, w, h, d, x, yBase + h / 2, z, Object.assign({ shadow: true }, o));
    if (o.collide !== false) colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: yBase, maxY: yBase + h, minZ: z - d / 2, maxZ: z + d / 2 });
    return mesh;
  }
  function crateAt(x, z, s = 1.25, yBase = 0) {
    const g = new THREE.Group(); g.position.set(x, yBase, z);
    addBox(g, wood, s, s, s, 0, s / 2, 0);
    addBox(g, woodD, s * 1.02, s * 0.16, s * 1.02, 0, s * 0.16, 0, { shadow: false });
    addBox(g, woodD, s * 1.02, s * 0.16, s * 1.02, 0, s * 0.84, 0, { shadow: false });
    for (const sx of [-1, 1]) {
      addBox(g, woodD, s * 0.14, s * 1.02, s * 1.02, sx * s * 0.43, s / 2, 0, { shadow: false });
      addBox(g, woodL, s * 0.09, s * 1.2, s * 0.1, sx * s * 0.43, s / 2, s * 0.5, { rz: sx * 0.72, shadow: false });
    }
    scene.add(g);
    if (s >= 0.9) colliders.push({ minX: x - s / 2, maxX: x + s / 2, minY: yBase, maxY: yBase + s, minZ: z - s / 2, maxZ: z + s / 2 });
    return g;
  }
  function container(cx, cz, alongX, color, yBase = 0) {
    const w = alongX ? 6.4 : 2.6, d = alongX ? 2.6 : 6.4;
    const cm = mat(color, { rough: 0.56, metal: 0.35 }), cd = mat(darker(color, 0.68), { rough: 0.55, metal: 0.4 });
    solid(cm, w, 2.6, d, cx, yBase, cz);
    if (alongX) {
      for (let i = 0; i < 6; i++) {
        const o = -2.75 + i * 1.1;
        for (const s of [-1, 1]) deco(cd, 0.14, 2.3, 0.08, cx + o, yBase + 1.3, cz + s * 1.32, { shadow: false });
      }
      for (const s of [-1, 1]) {
        deco(cd, 0.12, 2.4, d * 0.96, cx + s * 3.18, yBase + 1.3, cz, { shadow: false });
        deco(metalD, 0.08, 2.0, 0.12, cx + s * 3.26, yBase + 1.3, cz, { shadow: false });
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const o = -2.75 + i * 1.1;
        for (const s of [-1, 1]) deco(cd, 0.08, 2.3, 0.14, cx + s * 1.32, yBase + 1.3, cz + o, { shadow: false });
      }
      for (const s of [-1, 1]) {
        deco(cd, w * 0.96, 2.4, 0.12, cx, yBase + 1.3, cz + s * 3.18, { shadow: false });
        deco(metalD, 0.12, 2.0, 0.08, cx, yBase + 1.3, cz + s * 3.26, { shadow: false });
      }
    }
    deco(cd, w * 1.01, 0.14, d * 1.01, cx, yBase + 2.58, cz, { shadow: false });
  }
  function cabin(cx, cz, w, d, wallM, roofM, doorSide = 0) {
    solid(wallM, w, 3.2, d, cx, 0, cz);
    // planches
    for (let i = 0; i < 4; i++) {
      for (const s of [-1, 1]) deco(woodD, w + 0.05, 0.1, 0.07, cx, 0.62 + i * 0.72, cz + s * (d / 2 + 0.035), { shadow: false });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) deco(woodD, 0.22, 3.3, 0.22, cx + sx * (w / 2), 1.65, cz + sz * (d / 2));
    const slope = Math.atan2(1.5, d / 2), len = Math.hypot(1.5, d / 2) + 0.55;
    for (const s of [-1, 1]) deco(roofM, w + 1.1, 0.24, len, cx, 3.95, cz + s * (d / 4 + 0.06), { rx: s * slope });
    deco(darker(roofM.color.getHex(), 0.7), w + 1.15, 0.3, 0.34, cx, 4.71, cz);
    deco(concD, 0.55, 1.35, 0.55, cx + w * 0.28, 4.75, cz - d * 0.2);
    deco(concL, 0.7, 0.18, 0.7, cx + w * 0.28, 5.48, cz - d * 0.2);
    // porte
    const fz = cz + d / 2 + 0.07;
    deco(woodD, 1.05, 2.1, 0.1, cx - 0.6, 1.05, fz);
    deco(woodL, 0.82, 1.95, 0.06, cx - 0.6, 1.02, fz + 0.06);
    deco(accentMat, 0.08, 0.08, 0.05, cx - 0.33, 1.02, fz + 0.11, { shadow: false });
    // fenêtres
    for (const wx of [cx + 1.2, cx + 2.35]) {
      if (wx > cx + w / 2 - 0.5) continue;
      deco(woodD, 0.82, 0.9, 0.1, wx, 1.72, fz);
      deco(glass, 0.64, 0.72, 0.08, wx, 1.72, fz + 0.06, { shadow: false });
      deco(woodD, 0.06, 0.74, 0.1, wx, 1.72, fz + 0.1, { shadow: false });
    }
    // fenêtre de côté
    deco(woodD, 0.1, 0.9, 0.9, cx + w / 2 + 0.05, 1.75, cz);
    deco(glass, 0.08, 0.72, 0.72, cx + w / 2 + 0.1, 1.75, cz, { shadow: false });
  }

  /* ---------- BASE AURORE (-52,-38) ---------- */
  solid(conc, 14, 6, 10, -52, 0, -38);
  deco(concD, 15, 0.5, 11, -52, 6.25, -38);
  deco(concL, 14.4, 0.22, 10.4, -52, 6.05, -38, { shadow: false });
  deco(metalD, 5.6, 4.7, 0.2, -52, 2.36, -32.86);
  for (const dx of [-1.3, 1.3]) {
    deco(mat(0x3e5752, { rough: 0.5, metal: 0.4 }), 2.35, 4.25, 0.12, -52 + dx, 2.3, -32.74);
    for (let k = 0; k < 3; k++) deco(metalM, 2.0, 0.1, 0.08, -52 + dx, 1.0 + k * 1.1, -32.67, { shadow: false });
  }
  deco(accentMat, 0.12, 4.2, 0.1, -52, 2.3, -32.62, { shadow: false });
  deco(accentMat, 0.6, 0.14, 0.1, -51.4, 2.6, -32.64, { shadow: false });
  deco(accentMat, 14.1, 0.24, 0.1, -52, 5.42, -32.86, { shadow: false });
  deco(accentMat, 0.34, 5.8, 0.1, -58.96, 3.0, -38, { shadow: false });
  for (const wz of [-40.8, -36.8]) {
    deco(metalD, 0.1, 1.1, 1.8, -58.98, 4.0, wz);
    deco(glass, 0.08, 0.78, 1.45, -59.03, 4.0, wz, { shadow: false });
  }
  deco(concD, 3.2, 1.3, 2.4, -47, 7.15, -35.5);
  deco(concL, 0.12, 0.12, 2.0, -47, 7.9, -35.5, { rz: 0.5, shadow: false });
  // tour d'observation
  solid(conc, 3.2, 10, 3.2, -40.5, 0, -42);
  deco(metalM, 4.4, 2.0, 4.4, -40.5, 11.0, -42);
  colliders.push({ minX: -42.7, maxX: -38.3, minY: 10.0, maxY: 12.0, minZ: -44.2, maxZ: -39.8 });
  deco(concD, 5.2, 0.4, 5.2, -40.5, 12.2, -42);
  deco(glass, 4.46, 0.72, 4.46, -40.5, 11.2, -42, { shadow: false });
  addCyl(scene, metalD, 0.07, 0.1, 3.4, -40.5, 14.0, -42, { seg: 8 });
  const beaconL = addSphere(scene, glowCyan, 0.16, 0.16, 0.16, -40.5, 15.8, -42, { shadow: false, seg: 10 });
  deco(concD, 1.2, 9.0, 0.3, -42.2, 4.5, -42, { shadow: false });
  // caisses
  crateAt(-44.4, -30.6, 1.25); crateAt(-43.0, -29.8, 0.9); crateAt(-45.6, -30.5, 1.1, 1.25);
  crateAt(-60.0, -31.5, 1.2); crateAt(-58.6, -31.2, 1.0);
  crateAt(-38.0, -35.0, 1.3); crateAt(-38.2, -33.5, 0.85);

  /* ---------- VILLAGE PIN (51,-38) ---------- */
  cabin(45, -47, 6, 5, wood, roofRed);
  cabin(57.5, -40, 6.5, 5, woodL, roofBlue);
  cabin(47.5, -29.5, 6, 5, wood, roofGreen);
  cabin(58, -28.5, 4.4, 4.2, woodL, roofRed);
  crateAt(51, -44, 1.15); crateAt(52.1, -44.4, 0.85); crateAt(53.2, -34.2, 1.2);
  crateAt(42.2, -36.4, 1.05); crateAt(56.0, -45.4, 1.1); crateAt(61.0, -35.0, 0.9);
  // puits central
  addCyl(scene, concL, 1.25, 1.4, 1.0, 52, 0.5, -37.5, { seg: 14 });
  colliders.push({ minX: 50.6, maxX: 53.4, minY: 0, maxY: 1.0, minZ: -38.9, maxZ: -36.1 });
  addCyl(scene, mat(0x2d7d95, { rough: 0.2, metal: 0.2 }), 1.05, 1.05, 0.08, 52, 0.94, -37.5, { seg: 14, shadow: false });
  for (const sx of [-1, 1]) addCyl(scene, woodD, 0.09, 0.09, 2.4, 52 + sx * 1.05, 1.9, -37.5, { seg: 8 });
  deco(roofRed, 2.9, 0.16, 2.2, 52, 3.2, -37.5, { rz: 0 });

  /* ---------- LES CONTENEURS (-47,44) ---------- */
  container(-51, 47, true, 0x2f8f8a, 0);
  container(-51, 47, true, 0x3f6ea8, 2.6);
  container(-42, 42, false, 0xd5683f, 0);
  container(-36.8, 48.5, true, 0xe0b33f, 0);
  container(-46.5, 39.4, true, 0x3f6ea8, 0);
  container(-57.6, 41.6, false, 0xd5683f, 0);
  crateAt(-39.5, 37.4, 1.25); crateAt(-40.6, 36.7, 0.9); crateAt(-44.0, 44.2, 1.1);
  crateAt(-55.0, 36.4, 1.05);

  /* ---------- TOUR DE GUET (42,46) ---------- */
  solid(conc, 5, 7.8, 5, 42, 0, 46);
  deco(accentMat, 5.06, 0.35, 5.06, 42, 6.9, 46, { shadow: false });
  deco(metalD, 2.0, 3.2, 0.16, 42, 2.4, 48.54);
  deco(metalM, 0.16, 0.9, 0.14, 42.6, 2.2, 48.64, { shadow: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) deco(concL, 0.22, 0.5, 0.22, 42 + sx * 2.2, 1 + k * 1.9, 46 + sz * 2.2, { shadow: false });
  deco(concD, 8.2, 0.45, 8.2, 42, 8.05, 46);
  deco(metalM, 8.3, 0.14, 8.3, 42, 8.34, 46, { shadow: false });
  deco(conc, 4.6, 2.7, 4.6, 42, 9.4, 46);
  colliders.push({ minX: 39.7, maxX: 44.3, minY: 8.25, maxY: 10.75, minZ: 43.7, maxZ: 48.3 });
  deco(glass, 4.64, 0.78, 4.64, 42, 10.15, 46, { shadow: false });
  deco(metalD, 5.6, 0.36, 5.6, 42, 10.95, 46);
  deco(accentMat, 5.64, 0.12, 5.64, 42, 10.74, 46, { shadow: false });
  addCyl(scene, metalD, 0.06, 0.09, 2.6, 43.7, 12.5, 45.0, { seg: 8 });
  addSphere(scene, glowCyan, 0.14, 0.14, 0.14, 43.7, 13.85, 45.0, { shadow: false, seg: 10 });
  // rampe extérieure décorative
  for (let k = 0; k < 7; k++) deco(woodD, 1.5, 0.16, 1.1, 38.4, 0.55 + k * 0.95, 47.8 - k * 0.45, { shadow: false });
  crateAt(35.4, 43.0, 1.25); crateAt(34.2, 43.8, 0.95); crateAt(46.4, 41.2, 1.15);

  /* ---------- BALISE DE DROP (0,-22) ---------- */
  solid(concD, 2.6, 0.8, 2.6, 0, 0, -22);
  addCyl(scene, metalD, 0.24, 0.42, 5.6, 0, 3.6, -22, { seg: 10 });
  deco(accentMat, 2.7, 0.14, 2.7, 0, 0.86, -22, { shadow: false });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 10, 36), glowCyan); ringA.position.set(0, 6.5, -22); scene.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 10, 28), accentMat); ringB.position.set(0, 6.5, -22); scene.add(ringB);
  addSphere(scene, glowCyan, 0.24, 0.24, 0.24, 0, 6.5, -22, { shadow: false, seg: 14 });
  addCyl(scene, metalD, 0.04, 0.04, 2.2, 1.5, 1.9, -23.2, { seg: 6 });
  deco(accentMat, 1.7, 0.1, 0.1, 1.0, 2.8, -23.2, { rz: 0.35, shadow: false });
  crateAt(-3.4, -19.6, 1.15); crateAt(3.2, -19.9, 1.0); crateAt(3.9, -20.8, 0.8);
  const beaconPulse = [ringA, ringB, beaconL];

  /* ---------- arbres (instanciés) ---------- */
  const treePos = [];
  let guard = 0;
  while (treePos.length < 92 && guard++ < 2500) {
    const a = rng() * TAU, r = 14 + Math.sqrt(rng()) * 114;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z - 12) < 24) continue;
    if (Math.hypot(x - 52, z + 37.5) < 11 || Math.hypot(x + 52, z + 38) < 13 || Math.hypot(x + 47, z - 44) < 12 || Math.hypot(x - 42, z - 46) < 9) continue;
    if (blockedStatic(x, z, 2.4)) continue;
    treePos.push({ x: x, z: z, s: rr(rng, 0.8, 1.35), rot: rng() * TAU, tint: (rng() * 3) | 0 });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 2.6, 7);
  const leafGeos = [new THREE.ConeGeometry(2.0, 4.4, 8), new THREE.ConeGeometry(1.55, 3.5, 8), new THREE.ConeGeometry(1.05, 2.7, 8)];
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, mat(0x5d422c, { rough: 1 }), treePos.length);
  const leafMats = [mat(0x2c6848, { rough: 0.95, flat: true }), mat(0x3b7c52, { rough: 0.95, flat: true }), mat(0x4d8d59, { rough: 0.95, flat: true })];
  const leafMeshes = leafGeos.map((geo, i) => new THREE.InstancedMesh(geo, leafMats[i], treePos.length));
  const dummy = new THREE.Object3D();
  treePos.forEach((t, i) => {
    dummy.position.set(t.x, 1.3 * t.s, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.setScalar(t.s); dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    leafGeos.forEach((geo, k) => {
      dummy.position.set(t.x, (3.1 + k * 1.45) * t.s, t.z); dummy.rotation.set(0, t.rot + k * 0.5, 0);
      dummy.scale.set(t.s * (1 - k * 0.06), t.s, t.s * (1 - k * 0.06)); dummy.updateMatrix();
      leafMeshes[k].setMatrixAt(i, dummy.matrix);
    });
    colliders.push({ minX: t.x - 0.5 * t.s, maxX: t.x + 0.5 * t.s, minY: 0, maxY: 3, minZ: t.z - 0.5 * t.s, maxZ: t.z + 0.5 * t.s, tree: true });
  });
  trunkMesh.castShadow = true; trunkMesh.receiveShadow = true; scene.add(trunkMesh);
  leafMeshes.forEach((m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });

  /* ---------- rochers & herbes ---------- */
  const rockPos = [];
  guard = 0;
  while (rockPos.length < 30 && guard++ < 600) {
    const a = rng() * TAU, r = 16 + Math.sqrt(rng()) * 108;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z - 12) < 22) continue;
    if (blockedStatic(x, z, 2.0)) continue;
    rockPos.push({ x: x, z: z, s: rr(rng, 1.0, 2.9), rot: rng() * TAU });
  }
  const rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat(0x7d8078, { rough: 0.95, flat: true }), rockPos.length);
  rockPos.forEach((r, i) => {
    dummy.position.set(r.x, r.s * 0.45, r.z); dummy.rotation.set(rng() * 0.5, r.rot, rng() * 0.4); dummy.scale.set(r.s, r.s * 0.72, r.s * 0.9); dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
    if (r.s > 1.35) colliders.push({ minX: r.x - r.s * 0.8, maxX: r.x + r.s * 0.8, minY: 0, maxY: r.s * 1.1, minZ: r.z - r.s * 0.75, maxZ: r.z + r.s * 0.75 });
  });
  rockMesh.castShadow = true; rockMesh.receiveShadow = true; scene.add(rockMesh);

  const tuftGeo = new THREE.ConeGeometry(0.13, 0.62, 4);
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, mat(0x8fac57, { rough: 1, flat: true }), 420);
  for (let i = 0; i < 420; i++) {
    const a = rng() * TAU, r = Math.sqrt(rng()) * 130;
    const s = rr(rng, 0.6, 1.5);
    dummy.position.set(Math.cos(a) * r, 0.3 * s, Math.sin(a) * r); dummy.rotation.set(rr(rng, -0.2, 0.2), rng() * TAU, rr(rng, -0.2, 0.2)); dummy.scale.set(s, s, s); dummy.updateMatrix();
    tuftMesh.setMatrixAt(i, dummy.matrix);
  }
  tuftMesh.receiveShadow = true; scene.add(tuftMesh);

  function blockedStatic(x, z, pad = 0) {
    if (Math.abs(x) > WORLD_LIMIT - 3 || Math.abs(z) > WORLD_LIMIT - 3) return true;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return true;
    }
    return false;
  }

  return {
    colliders: colliders,
    pois: pois,
    sky: sky,
    clouds: clouds,
    sun: sun,
    ringA: ringA,
    ringB: ringB,
    beaconPulse: [
      { mesh: ringA, speed: 0.7, axis: 'y' }, { mesh: ringB, speed: -1.1, axis: 'z' }
    ],
    blocked: blockedStatic
  };
}

