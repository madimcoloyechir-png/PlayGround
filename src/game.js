'use strict';
/* ============================================================
   LAST DROP 3D — jeu (caméra, combat, bots, tempête, build)
   ============================================================ */
const $ = (s, root) => (root || document).querySelector(s);
const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));

function detectSoftwareGL() {
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2') || c.getContext('webgl');
    if (!g) return false;
    const ext = g.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : (g.getParameter(g.RENDERER) || '');
    return /swiftshader|llvmpipe|software|basic render|softpipe/i.test(String(name));
  } catch (e) { return false; }
}
const SOFTWARE_GL = detectSoftwareGL();

const canvas = $('#game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !SOFTWARE_GL, powerPreference: 'high-performance', alpha: false, stencil: false });
} catch (err) {
  document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;z-index:99;display:grid;place-items:center;background:#0c1512;text-align:center;padding:24px;font:600 15px system-ui">WebGL n’est pas disponible dans ce navigateur.<br>Active l’accélération matérielle puis recharge la page.</div>');
  throw err;
}
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 700);
camera.rotation.order = 'YXZ';
scene.add(camera);

const world = createWorld(scene, renderer);

/* ---------- podium du lobby ---------- */
const podium = new THREE.Group();
{
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.72, 0.24, 48), mat(0x14201c, { rough: 0.35, metal: 0.6 }));
  base.position.y = 0.12; base.receiveShadow = true; podium.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.5, 0.05, 48), mat(0x26342e, { rough: 0.4, metal: 0.5 }));
  top.position.y = 0.262; top.receiveShadow = true; podium.add(top);
  const glowMat = mat(0xd5fa4f, { rough: 0.3, emissive: 0xd5fa4f, ei: 1.8 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.035, 8, 72), glowMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.255; podium.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.018, 6, 72), baseMat(0xd5fa4f, { transparent: true, opacity: 0.35 }));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.02; podium.add(ring2);
}
scene.add(podium);

/* ---------- état global ---------- */
const G = {
  state: 'lobby', paused: false, time: 0, tick: 0,
  skin: 'bonbi', quality: 'auto', pointerLocked: false, hadLock: false,
  yaw: 0, pitch: -0.12, shake: 0, previewAngle: 0.6, aimZoom: 0,
  input: { fire: false, aim: false, jumpQueued: false, fireTouch: false },
  keys: { forward: false, back: false, left: false, right: false, sprint: false },
  touch: { joy: false, joyId: null, x: 0, y: 0, lookId: null, lastX: 0, lastY: 0 },
  player: null, bots: [], loots: [], builds: [], tracers: [], particles: [], projectiles: [], blasts: [],
  zone: null, timers: {}, hudDirty: true, qualityInfo: { pw: 0, ph: 0 },
  muted: false, firstFrame: true
};
G.player = {
  kind: 'player', name: 'TOI', pos: new THREE.Vector3(0, 0, 14), vel: new THREE.Vector3(), vy: 0, grounded: true,
  hp: 100, shield: 60, mats: 180, alive: true, radius: 0.55,
  weapons: { assault: { rarity: 0 }, shotgun: { rarity: 0 }, carbine: { rarity: 0 }, repulsor: { rarity: 0 } },
  weapon: 'assault', cooldown: 0, recoil: 0, kills: 0, damageDealt: 0,
  buildMode: false, buildType: 'wall', buildRot: 0, buildCooldown: 0,
  stormAcc: 0, animT: 0, speedBob: 0, lastHurt: -10, lastShotSfx: -10
};
const RES_LIMITS = {
  auto: SOFTWARE_GL ? [1920, 1080] : [3840, 2160],
  hd: [1920, 1080], '2k': [2560, 1440], '4k': [3840, 2160]
};
const ZONE_RADII = [150, 108, 78, 55, 36, 22, 12, 5, 2];
const ZONE_WAIT = [32, 26, 22, 20, 18, 16, 14, 12];
const ZONE_SHRINK = [22, 20, 18, 16, 14, 12, 12, 10];
const ZONE_DMG = [2, 3, 4, 5, 7, 9, 11, 13, 16];

/* ---------- éléments DOM ---------- */
const ui = {
  hud: $('#hud'), lobby: $('#lobby'), end: $('#end'), pause: $('#pause'),
  resInfo: $('#resInfo'), skinCounter: $('#skinCounter'), spotIndex: $('#spotIndex'), spotName: $('#spotName'), spotTag: $('#spotTag'), spotlight: $('#spotlight'),
  alive: $('#aliveCount'), kills: $('#kills'), zoneBox: $('#zoneBox'), zonePhase: $('#zonePhase'), zoneTimer: $('#zoneTimer'), zoneProgress: $('#zoneProgress'), miniZone: $('#miniZone'),
  minimap: $('#minimap'), hpbar: $('#hpbar'), shbar: $('#shbar'), hpv: $('#hpv'), shv: $('#shv'), mats: $('#mats'),
  avatar: $('#avatarBadge'), skinNameHud: $('#skinNameHud'), skinTagHud: $('#skinTagHud'),
  crosshair: $('#crosshair'), buildReticle: $('#buildReticle'), prompt: $('#prompt'), toast: $('#toast'),
  killfeed: $('#killfeed'), poiLabels: $('#poiLabels'), botBars: $('#botBars'), damageLayer: $('#damageLayer'),
  stormVeil: $('#stormVeil'), hurtVeil: $('#hurtVeil'), flash: $('#flash'), muteBtn: $('#muteBtn'),
  pauseBtn: $('#resumeBtn'), quitBtn: $('#quitBtn'), againBtn: $('#againBtn'), lobbyBtn: $('#lobbyBtn'),
  dmg: $('#endDmg'), endMats: $('#endMats'), endKills: $('#endKills'), endPlace: $('#endPlace'), endKicker: $('#endKicker'), endTitle: $('#endTitle'), endSub: $('#endSub'),
  joy: $('#joy'), joyKnob: $('#joyKnob'), mFireBtn: $('#mFireBtn'), mBuildBtn: $('#mBuildBtn'), mJumpBtn: $('#mJumpBtn'), mRotateBtn: $('#mRotateBtn')
};
const minimapCtx = ui.minimap.getContext('2d');

/* ---------- audio synthétisé ---------- */
const Sfx = {
  ctx: null, master: null,
  init() {
    if (this.ctx) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = G.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  setMuted(m) { G.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; ui.muteBtn.classList.toggle('off', m); ui.muteBtn.textContent = m ? '✕' : '♪'; },
  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || G.muted) return;
    const t = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.03);
  },
  noise(dur, gain, type, freq, q) {
    if (!this.ctx || G.muted) return;
    const t = this.ctx.currentTime, sr = this.ctx.sampleRate, len = Math.max(1, Math.floor(sr * dur));
    const buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.setValueAtTime(freq || 1400, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, (freq || 1400) * 0.35), t + dur); f.Q.value = q || 0.7;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  },
  shot(kind, rarity) {
    const boost = 1 + (rarity || 0) * 0.05;
    if (kind === 'shotgun') { this.noise(0.22, 0.55, 'lowpass', 1800, 0.7); this.tone(120, 0.16, 'square', 0.22, 45); }
    else if (kind === 'assault') { this.noise(0.07, 0.26 * boost, 'bandpass', 2200, 0.9); this.tone(190, 0.05, 'square', 0.1, 80); }
    else if (kind === 'carbine') { this.noise(0.16, 0.42 * boost, 'bandpass', 3100, 1.2); this.tone(240, 0.13, 'sawtooth', 0.13, 60); }
    else { this.tone(180, 0.22, 'sine', 0.22, 520); this.noise(0.1, 0.12, 'highpass', 2400, 0.5); }
  },
  hit(kill) { this.tone(kill ? 1250 : 880, 0.07, 'square', kill ? 0.16 : 0.1, kill ? 1700 : 1020); if (kill) { this.tone(1480, 0.16, 'triangle', 0.14, 1960, 0.06); } },
  pickup(level) { const base = 520 + (level || 0) * 55; this.tone(base, 0.08, 'triangle', 0.12, base * 1.25); this.tone(base * 1.5, 0.12, 'triangle', 0.11, base * 2, 0.07); if ((level || 0) > 0) { this.tone(base * 2, 0.2, 'sine', 0.12, base * 2.7, 0.15); } },
  upgrade(rarity) {
    const scale = [523, 659, 784, 988, 1175];
    for (let i = 0; i <= Math.min(4, rarity + 1); i++) this.tone(scale[i], 0.16, 'triangle', 0.12, scale[i] * 1.01, i * 0.065);
  },
  build() { this.noise(0.08, 0.3, 'lowpass', 700, 0.8); this.tone(130, 0.09, 'square', 0.16, 70); this.tone(520, 0.05, 'triangle', 0.07, 380, 0.02); },
  explode() { this.noise(0.5, 0.62, 'lowpass', 1100, 0.9); this.tone(90, 0.45, 'sine', 0.36, 32); this.noise(0.16, 0.3, 'highpass', 2500, 0.5); },
  hurt() { const now = performance.now(); if (now - (this._hurtAt || 0) < 220) return; this._hurtAt = now; this.tone(150, 0.16, 'sawtooth', 0.16, 70); this.noise(0.08, 0.16, 'lowpass', 600, 0.7); },
  enemyShot(dist) { const now = performance.now(); if (now - (this._enemyAt || 0) < 110) return; this._enemyAt = now; const g = 0.14; this.noise(0.08, g, 'bandpass', 1500, 0.9); this.tone(150, 0.05, 'square', g * 0.5, 70); },
  jump() { this.tone(320, 0.12, 'sine', 0.09, 520); },
  error() { this.tone(170, 0.1, 'square', 0.08, 120); },
  victory() { [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(f, 0.5, 'triangle', 0.16, f, i * 0.11); this.tone(f / 2, 0.5, 'sine', 0.1, f / 2, i * 0.11); }); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.42, 'sawtooth', 0.09, f * 0.94, i * 0.16)); }
};

/* ---------- qualité / redimensionnement ---------- */
function setQuality(q, silent) {
  if (!RES_LIMITS[q]) q = 'auto';
  G.quality = q;
  $$('#qualitySeg button').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
  try { localStorage.setItem('lastdrop_quality', q); } catch (e) {}
  applySize();
  if (!silent) showToast(`Qualité <em>${q === 'auto' ? 'AUTO' : q.toUpperCase()}</em> · ${G.qualityInfo.pw}×${G.qualityInfo.ph}`, false);
}
function applySize() {
  const cw = Math.max(320, window.innerWidth), ch = Math.max(240, window.innerHeight);
  const lim = RES_LIMITS[G.quality] || RES_LIMITS.auto;
  let scale = Math.min(lim[0] / cw, lim[1] / ch);
  if (G.quality === 'auto') {
    if (SOFTWARE_GL) scale = Math.min(scale, 1);
    else scale = Math.min(scale, Math.min(window.devicePixelRatio || 1, 2));
  }
  scale = Math.max(0.5, scale);
  const pw = Math.max(320, Math.round(cw * scale)), ph = Math.max(240, Math.round(ch * scale));
  renderer.setSize(pw, ph, false);
  camera.aspect = cw / ch;
  camera.updateProjectionMatrix();
  G.qualityInfo = { pw: pw, ph: ph, w: cw, h: ch };
  const tag = G.quality === 'auto' ? 'AUTO' : (G.quality === '2k' ? '2K' : G.quality.toUpperCase());
  if (ui.resInfo) ui.resInfo.textContent = `${tag} · ${pw}×${ph}`;
}
window.addEventListener('resize', () => { applySize(); });

/* ---------- helpers UI ---------- */
let toastTimer = 0;
function showToast(html, up) {
  if (!ui.toast) return;
  ui.toast.innerHTML = html;
  ui.toast.classList.toggle('up', !!up);
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2100);
}
function addKillfeed(html, mine) {
  const el = document.createElement('div');
  el.className = 'kf' + (mine ? ' mine' : '');
  el.innerHTML = html;
  ui.killfeed.appendChild(el);
  while (ui.killfeed.children.length > 5) ui.killfeed.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 550); }, 4800);
}
function hitFlashHurt() {
  ui.hurtVeil.classList.add('on');
  clearTimeout(G.timers.hurt);
  G.timers.hurt = setTimeout(() => ui.hurtVeil.classList.remove('on'), 260);
}
function flashScreen(ms) {
  ui.flash.classList.add('on');
  clearTimeout(G.timers.flash);
  G.timers.flash = setTimeout(() => ui.flash.classList.remove('on'), ms || 40);
}
const _proj = new THREE.Vector3();
function projectToScreen(x, y, z) {
  _proj.set(x, y, z).project(camera);
  return { x: (_proj.x * 0.5 + 0.5) * window.innerWidth, y: (-_proj.y * 0.5 + 0.5) * window.innerHeight, z: _proj.z, visible: _proj.z > -1 && _proj.z < 1 };
}
function showDamageNumber(point, text, cls) {
  const s = projectToScreen(point.x, point.y, point.z);
  if (!s.visible) return;
  const el = document.createElement('div');
  el.className = 'dmg' + (cls ? ' ' + cls : '');
  el.textContent = text;
  el.style.left = (s.x + (Math.random() * 24 - 12)) + 'px';
  el.style.top = (s.y + (Math.random() * 10 - 5)) + 'px';
  ui.damageLayer.appendChild(el);
  setTimeout(() => el.remove(), 850);
}
function bumpMats() { ui.mats.classList.remove('bump'); void ui.mats.offsetWidth; ui.mats.classList.add('bump'); }

function updateHudVitals() {
  const p = G.player;
  const hp = Math.max(0, Math.ceil(p.hp)), sh = Math.max(0, Math.ceil(p.shield));
  ui.hpbar.style.width = hp + '%'; ui.hpv.textContent = hp;
  ui.shbar.style.width = sh + '%'; ui.shv.textContent = sh;
  ui.hpbar.parentElement.classList.toggle('low', hp <= 30);
  ui.mats.textContent = Math.floor(p.mats);
  ui.alive.textContent = aliveCount();
  ui.kills.textContent = p.kills;
  const skin = SKINS[G.skin] || SKINS.bonbi;
  ui.avatar.textContent = skin.letter; ui.avatar.style.background = skin.css;
  ui.skinNameHud.textContent = skin.name; ui.skinTagHud.textContent = skin.tag;
  ui.avatar.style.boxShadow = `0 0 0 2px ${skin.css}44`;
}
function aliveCount() {
  let n = G.player && G.player.alive ? 1 : 0;
  for (let i = 0; i < G.bots.length; i++) if (G.bots[i].alive) n++;
  return n;
}
function aliveBots() { let n = 0; for (let i = 0; i < G.bots.length; i++) if (G.bots[i].alive) n++; return n; }
function updateLoadoutUI() {
  const p = G.player;
  $$('.wslot[data-weapon]').forEach((el) => {
    const k = el.dataset.weapon, r = p.weapons[k].rarity;
    el.classList.remove('rar-0', 'rar-1', 'rar-2', 'rar-3', 'rar-4');
    el.classList.add('rar-' + r);
    el.querySelector('.rar').textContent = RARITIES[r].name;
    el.classList.toggle('active', p.weapon === k && !p.buildMode);
  });
  $$('.build-slot').forEach((el) => {
    el.classList.toggle('on', p.buildMode && p.buildType === el.dataset.build);
    el.classList.toggle('poor', p.mats < BUILD_DEFS[el.dataset.build].cost);
  });
  ui.hud.classList.toggle('building', !!p.buildMode);
  ui.crosshair.classList.toggle('build', !!p.buildMode);
  ui.buildReticle.classList.toggle('on', !!p.buildMode && G.state === 'playing');
  $('#buildBtn').classList.toggle('active', !!p.buildMode);
  ui.mBuildBtn.classList.toggle('on', !!p.buildMode);
  ui.mFireBtn.innerHTML = p.buildMode ? '<svg><use href="#ico-build"/></svg>POSER' : '<svg><use href="#ico-fire"/></svg>TIR';
}
function updateHudFromState() { updateHudVitals(); updateLoadoutUI(); }

/* ---------- modèle du joueur ---------- */
let playerModel = null, playerGuns = {}, activeGun = null;
const MUZZLE_Z = { assault: 1.24, shotgun: 1.28, carbine: 1.22, repulsor: 1.03 };

function rebuildPlayerModel() {
  if (playerModel) scene.remove(playerModel);
  playerModel = instantiateCharacter(G.skin);
  scene.add(playerModel);
  rebuildPlayerGuns();
}
function rebuildPlayerGuns() {
  if (!playerModel) return;
  const mount = playerModel.userData.gunMount;
  mount.clear();
  playerGuns = {};
  for (const kind of WEAPON_IDS) {
    const r = G.player.weapons[kind].rarity;
    const g = makeGun(kind, RARITIES[r].hex);
    g.visible = kind === G.player.weapon;
    mount.add(g); playerGuns[kind] = g;
  }
  activeGun = playerGuns[G.player.weapon] || null;
}
function showActiveGun() {
  for (const k of WEAPON_IDS) if (playerGuns[k]) playerGuns[k].visible = k === G.player.weapon;
  activeGun = playerGuns[G.player.weapon] || null;
}
const _mz = new THREE.Vector3();
function getMuzzle(out) {
  const gun = playerGuns[G.player.weapon];
  if (gun && playerModel) {
    playerModel.updateMatrixWorld(true);
    out.set(0, 0.02, MUZZLE_Z[G.player.weapon] || 1.2);
    return gun.localToWorld(out);
  }
  return out.copy(camera.position);
}
function placeModelForLobby() {
  podium.visible = true;
  if (!playerModel) return;
  playerModel.position.set(0, 0.29, 0);
  playerModel.rotation.set(0, G.previewAngle, 0);
  showActiveGun();
}
function setSkin(id) {
  if (!SKINS[id]) return;
  G.skin = id;
  try { localStorage.setItem('lastdrop_skin', id); } catch (e) {}
  rebuildPlayerModel();
  if (G.state === 'lobby') placeModelForLobby();
  else { playerModel.position.copy(G.player.pos); playerModel.rotation.set(0, G.yaw + Math.PI, 0); }
  $$('.skin-card').forEach((b) => b.classList.toggle('on', b.dataset.skin === id));
  const idx = SKIN_IDS.indexOf(id), sk = SKINS[id];
  ui.skinCounter.textContent = `0${idx + 1} / 04`;
  ui.spotIndex.textContent = `SKIN 0${idx + 1} · 3D LIVE`;
  ui.spotName.textContent = sk.name; ui.spotTag.textContent = sk.tag;
  ui.spotlight.classList.remove('swap'); void ui.spotlight.offsetWidth; ui.spotlight.classList.add('swap');
  updateHudVitals();
}

/* ---------- effets visuels (flash, tracers, particules) ---------- */
const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), baseMat(0xfff2a8, { transparent: true, opacity: 0.95, depthWrite: false }));
muzzleFlash.visible = false; scene.add(muzzleFlash);
const muzzleLight = new THREE.PointLight(0xffd98a, 0, 9, 2); scene.add(muzzleLight);
let muzzleT = 0;
const tracerMatCache = {};
const sparkGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
const sparkMats = {};
function getSparkMat(color) { if (!sparkMats[color]) sparkMats[color] = baseMat(color); return sparkMats[color]; }

function spawnTracer(from, to, color, width, life) {
  const dist = from.distanceTo(to); if (dist < 0.2) return;
  const matT = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(width || 0.028, width || 0.028, 1, 5, 1), matT);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  _v1.copy(to).sub(from).normalize();
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v1);
  mesh.scale.set(1, dist, 1);
  scene.add(mesh);
  G.tracers.push({ mesh: mesh, mat: matT, life: life || 0.075, maxLife: life || 0.075 });
}
function spawnSparks(x, y, z, color, count, speed) {
  const n = count || 6, sp = speed || 4;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(sparkGeo, getSparkMat(color));
    m.position.set(x, y, z);
    const s = 0.5 + Math.random() * 1.1;
    m.scale.setScalar(s);
    scene.add(m);
    G.particles.push({
      mesh: m, life: 0.32 + Math.random() * 0.35, maxLife: 0.6, grav: 12,
      vx: (Math.random() * 2 - 1) * sp, vy: Math.random() * sp + 1.2, vz: (Math.random() * 2 - 1) * sp
    });
  }
}
function spawnBlast(x, y, z, color, radius) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.position.set(x, y, z); g.add(core);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 40), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.15, z); g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.set(x, 0.16, z); g.add(ring2);
  scene.add(g);
  G.blasts.push({ group: g, core: core, ring: ring, ring2: ring2, coreMat: core.material, ringMat: ring.material, ring2Mat: ring2.material, radius: radius, life: 0.55, maxLife: 0.55 });
  spawnSparks(x, y + 0.3, z, color, 18, 11);
}
function addMuzzleFlash() {
  getMuzzle(_v2);
  muzzleFlash.position.copy(_v2); muzzleFlash.visible = true; muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.8);
  muzzleLight.position.copy(_v2); muzzleLight.intensity = 5;
  muzzleT = 0.055;
}
function updateEffects(dt) {
  if (muzzleT > 0) { muzzleT -= dt; if (muzzleT <= 0) { muzzleFlash.visible = false; muzzleLight.intensity = 0; } else { muzzleLight.intensity = 5 * (muzzleT / 0.055); } }
  for (let i = G.tracers.length - 1; i >= 0; i--) {
    const t = G.tracers[i]; t.life -= dt;
    if (t.life <= 0) { scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mat.dispose(); G.tracers.splice(i, 1); }
    else t.mat.opacity = 0.85 * (t.life / t.maxLife);
  }
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i]; p.life -= dt;
    if (p.life <= 0) { scene.remove(p.mesh); G.particles.splice(i, 1); continue; }
    p.vy -= p.grav * dt; p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
    const k = Math.max(0.05, p.life / p.maxLife); p.mesh.scale.setScalar(k * 1.2);
  }
  for (let i = G.blasts.length - 1; i >= 0; i--) {
    const b = G.blasts[i]; b.life -= dt;
    if (b.life <= 0) { scene.remove(b.group); b.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); G.blasts.splice(i, 1); continue; }
    const k = 1 - b.life / b.maxLife, e = 1 - Math.pow(1 - k, 3);
    const cr = 0.5 + e * b.radius * 0.5; b.core.scale.setScalar(cr); b.coreMat.opacity = 0.75 * (1 - k);
    const rr = 0.5 + e * b.radius; b.ring.scale.set(rr, rr, 1); b.ringMat.opacity = 0.85 * (1 - k);
    const r2 = 0.4 + e * b.radius * 0.72; b.ring2.scale.set(r2, r2, 1); b.ring2Mat.opacity = 0.65 * (1 - k);
  }
}

/* ---------- géométrie / collisions ---------- */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _camDir = new THREE.Vector3(), _camRight = new THREE.Vector3(), _camUp = new THREE.Vector3();

function rayAABB(ox, oy, oz, dx, dy, dz, c, maxT) {
  let tmin = 0, tmax = maxT;
  for (let a = 0; a < 3; a++) {
    const o = a === 0 ? ox : a === 1 ? oy : oz;
    const d = a === 0 ? dx : a === 1 ? dy : dz;
    const mn = a === 0 ? c.minX : a === 1 ? c.minY : c.minZ;
    const mx = a === 0 ? c.maxX : a === 1 ? c.maxY : c.maxZ;
    if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) return -1; }
    else {
      let t1 = (mn - o) / d, t2 = (mx - o) / d;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
  }
  return tmin;
}
function rayAABB2D(ax, az, dx, dz, c, maxT) {
  let tmin = 0, tmax = maxT;
  if (Math.abs(dx) < 1e-8) { if (ax < c.minX || ax > c.maxX) return -1; }
  else { let t1 = (c.minX - ax) / dx, t2 = (c.maxX - ax) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return -1; }
  if (Math.abs(dz) < 1e-8) { if (az < c.minZ || az > c.maxZ) return -1; }
  else { let t1 = (c.minZ - az) / dz, t2 = (c.maxZ - az) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return -1; }
  return tmin;
}
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const mx = ox - cx, my = oy - cy, mz = oz - cz;
  const b = mx * dx + my * dy + mz * dz, c = mx * mx + my * my + mz * mz - r * r;
  if (c > 0 && b > 0) return -1;
  const disc = b * b - c; if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc); return t >= 0 ? t : 0;
}
function pushCircleAABB(px, pz, r, c) {
  const cx = clamp(px, c.minX, c.maxX), cz = clamp(pz, c.minZ, c.maxZ);
  let dx = px - cx, dz = pz - cz; const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; return [px + dx * k, pz + dz * k]; }
  const l = px - c.minX, rt = c.maxX - px, tp = pz - c.minZ, bt = c.maxZ - pz;
  const m = Math.min(l, rt, tp, bt);
  if (m === l) return [c.minX - r, pz]; if (m === rt) return [c.maxX + r, pz]; if (m === tp) return [px, c.minZ - r]; return [px, c.maxZ + r];
}
function resolveHorizontal(px, pz, r, feetY) {
  for (let it = 0; it < 2; it++) {
    for (let i = 0; i < world.colliders.length; i++) {
      const c = world.colliders[i];
      if (c.maxY <= feetY + 0.06 || c.minY >= feetY + 1.72) continue;
      const p = pushCircleAABB(px, pz, r, c); if (p) { px = p[0]; pz = p[1]; }
    }
    for (let i = 0; i < G.builds.length; i++) {
      const b = G.builds[i]; if (b.dead || !b.aabb) continue;
      const c = b.aabb;
      if (c.maxY <= feetY + 0.06 || c.minY >= feetY + 1.72) continue;
      const p = pushCircleAABB(px, pz, r, c); if (p) { px = p[0]; pz = p[1]; }
    }
  }
  return [px, pz];
}
function groundHeightAt(x, z, currentY) {
  let best = 0;
  for (let i = 0; i < G.builds.length; i++) {
    const b = G.builds[i]; if (b.dead) continue;
    if (b.type === 'floor') {
      if (Math.abs(x - b.cx) <= 2.02 && Math.abs(z - b.cz) <= 2.02) {
        const top = b.baseY + 0.2; if (currentY >= top - 0.42) best = Math.max(best, top);
      }
    } else if (b.type === 'ramp') {
      const a = (b.rot % 4) * Math.PI / 2, dx = x - b.cx, dz = z - b.cz;
      const lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      if (Math.abs(lx) <= 2.05 && Math.abs(lz) <= 2.05) {
        const t = clamp((2 - lz) / 4, 0, 1), h = b.baseY + t * 3.0;
        if (currentY >= h - 0.85) best = Math.max(best, h);
      }
    }
  }
  return best;
}
function rayBlocked2D(ax, az, bx, bz, height) {
  const dx = bx - ax, dz = bz - az, dist = Math.hypot(dx, dz);
  if (dist < 0.05) return false;
  const nx = dx / dist, nz = dz / dist, h = height === undefined ? 1.25 : height;
  for (let i = 0; i < world.colliders.length; i++) {
    const c = world.colliders[i]; if (h < c.minY || h > c.maxY) continue;
    const t = rayAABB2D(ax, az, nx, nz, c, dist);
    if (t >= 0 && t < dist - 0.25) return true;
  }
  for (let i = 0; i < G.builds.length; i++) {
    const b = G.builds[i]; if (b.dead || !b.aabb) continue; const c = b.aabb;
    if (h < c.minY || h > c.maxY) continue;
    const t = rayAABB2D(ax, az, nx, nz, c, dist);
    if (t >= 0 && t < dist - 0.25) return true;
  }
  return false;
}
function hasLOS(from, to) { return !rayBlocked2D(from.x, from.z, to.x, to.z, 1.25); }

const _rayHit = { type: 'none', dist: 0, point: new THREE.Vector3(), bot: null, build: null };
function castRay(ox, oy, oz, dx, dy, dz, maxT) {
  let bestT = maxT, type = 'none', hitBot = null, hitBuild = null;
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i]; if (!b.alive) continue;
    const t = raySphere(ox, oy, oz, dx, dy, dz, b.pos.x, b.pos.y + 1.05, b.pos.z, 0.88);
    if (t >= 0 && t < bestT && t > 0.5) { bestT = t; type = 'bot'; hitBot = b; hitBuild = null; }
  }
  for (let i = 0; i < world.colliders.length; i++) {
    const t = rayAABB(ox, oy, oz, dx, dy, dz, world.colliders[i], bestT);
    if (t >= 0 && t < bestT && t > 0.25) { bestT = t; type = 'world'; hitBot = null; hitBuild = null; }
  }
  for (let i = 0; i < G.builds.length; i++) {
    const b = G.builds[i]; if (b.dead || !b.aabb) continue;
    const t = rayAABB(ox, oy, oz, dx, dy, dz, b.aabb, bestT);
    if (t >= 0 && t < bestT && t > 0.25) { bestT = t; type = 'build'; hitBot = null; hitBuild = b; }
  }
  if (dy < -1e-4) {
    const t = -oy / dy;
    if (t > 0.3 && t < bestT) { bestT = t; type = 'ground'; hitBot = null; hitBuild = null; }
  }
  _rayHit.type = type; _rayHit.dist = bestT; _rayHit.bot = hitBot; _rayHit.build = hitBuild;
  _rayHit.point.set(ox + dx * bestT, oy + dy * bestT, oz + dz * bestT);
  return _rayHit;
}

/* ---------- constructions : ghost, placement, dégâts ---------- */
const ghostGroup = new THREE.Group(); ghostGroup.visible = false; scene.add(ghostGroup);
let ghostPiece = null, ghostMat = null, ghostType = '';
const _ghostInfo = { valid: false, gx: 0, gz: 0, cx: 0, cz: 0, type: 'wall', rot: 0, level: 0, baseY: 0 };
let buildSeq = 0;

function buildAABBForBuild(b) {
  const base = b.baseY;
  if (b.type === 'wall') {
    const even = b.rot % 2 === 0;
    return { minX: b.cx - (even ? 2.0 : 0.3), maxX: b.cx + (even ? 2.0 : 0.3), minY: base, maxY: base + 3.05, minZ: b.cz - (even ? 0.3 : 2.0), maxZ: b.cz + (even ? 0.3 : 2.0) };
  }
  if (b.type === 'roof') return { minX: b.cx - 2.05, maxX: b.cx + 2.05, minY: base, maxY: base + 2.65, minZ: b.cz - 2.05, maxZ: b.cz + 2.05 };
  return null;
}
function autoBuildRot(type, yaw) {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (type === 'wall') return Math.abs(fz) >= Math.abs(fx) ? 0 : 1;
  if (type === 'ramp') {
    let best = 0, bs = -9;
    for (let i = 0; i < 4; i++) { const s = RAMP_DIRS[i][0] * fx + RAMP_DIRS[i][1] * fz; if (s > bs) { bs = s; best = i; } }
    return best;
  }
  return 0;
}
function addBuildRecord(type, gx, gz, level, rot, hp, group) {
  const b = { id: ++buildSeq, type: type, gx: gx, gz: gz, cx: gx * CELL, cz: gz * CELL, level: level, baseY: level * LEVEL_H, rot: ((rot % 4) + 4) % 4, hp: hp, maxHp: hp, group: group, dead: false };
  b.aabb = buildAABBForBuild(b);
  group.position.set(b.cx, b.baseY, b.cz); group.rotation.y = b.rot * Math.PI / 2;
  scene.add(group); G.builds.push(b);
  return b;
}
function computeGhost() {
  const p = G.player;
  const level = clamp(Math.floor((p.pos.y + 0.2) / LEVEL_H), 0, 2), baseY = level * LEVEL_H;
  const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw), dist = 5.0;
  const gx = Math.round((p.pos.x + fx * dist) / CELL), gz = Math.round((p.pos.z + fz * dist) / CELL);
  const cx = gx * CELL, cz = gz * CELL, type = p.buildType, rot = p.buildRot % 4;
  let occ = false;
  for (let i = 0; i < G.builds.length; i++) { const b = G.builds[i]; if (!b.dead && b.type === type && b.gx === gx && b.gz === gz && b.level === level) { occ = true; break; } }
  const inBounds = Math.abs(cx) <= 124 && Math.abs(cz) <= 124;
  const farEnough = Math.hypot(cx - p.pos.x, cz - p.pos.z) > 1.7;
  const blocked = world.blocked(cx, cz, 0.35);
  const affordable = p.mats >= BUILD_DEFS[type].cost;
  _ghostInfo.valid = !occ && inBounds && farEnough && !blocked && affordable;
  _ghostInfo.occ = occ; _ghostInfo.inBounds = inBounds; _ghostInfo.farEnough = farEnough; _ghostInfo.blocked = blocked; _ghostInfo.affordable = affordable;
  _ghostInfo.gx = gx; _ghostInfo.gz = gz; _ghostInfo.cx = cx; _ghostInfo.cz = cz; _ghostInfo.type = type; _ghostInfo.rot = rot; _ghostInfo.level = level; _ghostInfo.baseY = baseY;
  return _ghostInfo;
}
function updateGhost() {
  const p = G.player;
  const show = G.state === 'playing' && !G.paused && p.alive && p.buildMode;
  if (!show) { ghostGroup.visible = false; ghostGroup.userData.shown = false; return; }
  const gi = computeGhost();
  if (ghostType !== p.buildType || !ghostPiece) {
    ghostGroup.clear();
    ghostPiece = makeGhostMesh(p.buildType);
    ghostMat = null;
    ghostPiece.traverse((o) => { if (o.isMesh && !ghostMat) ghostMat = o.material; });
    ghostGroup.add(ghostPiece); ghostType = p.buildType;
  }
  ghostGroup.visible = true;
  ghostGroup.position.set(gi.cx, gi.baseY, gi.cz);
  ghostGroup.rotation.y = gi.rot * Math.PI / 2;
  if (ghostMat) ghostMat.color.setHex(gi.valid ? 0xa8ff6a : 0xff5a4a);
}
function toggleBuildMode(force) {
  const p = G.player;
  if (G.state !== 'playing' || !p.alive || G.paused) return;
  p.buildMode = force !== undefined ? !!force : !p.buildMode;
  if (p.buildMode) { p.buildRot = autoBuildRot(p.buildType, G.yaw); showToast('MODE CONSTRUCTION · <em>CLIC</em> pour placer · <em>R</em> pivoter', false); }
  else ghostGroup.visible = false;
  updateLoadoutUI();
}
function selectBuildType(type) {
  if (!BUILD_DEFS[type]) return;
  const p = G.player;
  p.buildType = type;
  p.buildRot = autoBuildRot(type, G.yaw);
  if (!p.buildMode) { p.buildMode = true; }
  updateLoadoutUI();
}
function rotateBuild() {
  const p = G.player;
  if (G.state !== 'playing' || !p.alive) return;
  if (!p.buildMode) return;
  p.buildRot = (p.buildRot + 1) % 4;
  updateLoadoutUI();
}
function placeBuild() {
  const p = G.player;
  if (p.buildCooldown > 0 || !p.buildMode || !p.alive) return;
  const gi = computeGhost(), def = BUILD_DEFS[gi.type];
  if (!gi.affordable) { showToast('Matériaux insuffisants · <em>+10</em> par caisse', false); Sfx.error(); p.buildCooldown = 0.3; return; }
  if (!gi.valid) { Sfx.error(); p.buildCooldown = 0.2; return; }
  const g = makeBuildMesh(gi.type);
  addBuildRecord(gi.type, gi.gx, gi.gz, gi.level, gi.rot, def.hp, g);
  p.mats -= def.cost; p.buildCooldown = 0.16; bumpMats(); updateHudVitals(); updateLoadoutUI(); Sfx.build();
  spawnSparks(gi.cx, gi.baseY + 0.5, gi.cz, 0xe2bd8d, 8, 3.6);
  G.shake = Math.max(G.shake, 0.08);
}
function damageBuild(b, amount) {
  if (!b || b.dead) return;
  b.hp -= amount;
  if (b.hp <= 0) {
    b.dead = true; scene.remove(b.group);
    spawnSparks(b.cx, b.baseY + 1.0, b.cz, 0xc9945c, 14, 5.5);
    spawnSparks(b.cx, b.baseY + 1.6, b.cz, 0x6b4a2c, 8, 4.0);
    for (let i = G.builds.length - 1; i >= 0; i--) if (G.builds[i] === b) { G.builds.splice(i, 1); break; }
  }
}
function botTryBuild(bot, awayFrom) {
  if (bot.buildCd > 0) return;
  bot.buildCd = 5.5 + Math.random() * 4;
  let dx = awayFrom.x - bot.pos.x, dz = awayFrom.z - bot.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  const bx = bot.pos.x + dx * 4.0, bz = bot.pos.z + dz * 4.0;
  const gx = Math.round(bx / CELL), gz = Math.round(bz / CELL), cx = gx * CELL, cz = gz * CELL;
  if (Math.abs(cx) > 124 || Math.abs(cz) > 124) return;
  if (Math.hypot(cx - G.player.pos.x, cz - G.player.pos.z) < 2.6) return;
  if (world.blocked(cx, cz, 0.35)) return;
  for (let i = 0; i < G.builds.length; i++) { const b = G.builds[i]; if (!b.dead && b.type === 'wall' && b.gx === gx && b.gz === gz && b.level === 0) return; }
  const rot = Math.abs(dz) >= Math.abs(dx) ? 0 : 1;
  const g = makeBuildMesh('wall');
  const b = addBuildRecord('wall', gx, gz, 0, rot, 90, g);
  b.owner = bot; spawnSparks(cx, 0.5, cz, 0xe2bd8d, 6, 3.0);
}

/* ============================================================
   COMBAT
   ============================================================ */
let hitMarkerTimer = 0;
function hitMarker(kill) {
  ui.crosshair.classList.add('hit'); if (kill) ui.crosshair.classList.add('kill');
  clearTimeout(hitMarkerTimer);
  hitMarkerTimer = setTimeout(() => ui.crosshair.classList.remove('hit', 'kill'), kill ? 240 : 110);
}
function selectWeapon(kind) {
  if (!WEAPON_DEFS[kind]) return;
  const p = G.player;
  p.weapon = kind;
  if (p.buildMode) { p.buildMode = false; ghostGroup.visible = false; }
  showActiveGun(); updateLoadoutUI();
}
function fireWeapon() {
  const p = G.player, kind = p.weapon, def = WEAPON_DEFS[kind], rar = p.weapons[kind].rarity, mult = RARITIES[rar].mult;
  if (p.cooldown > 0 || !p.alive) return;
  if (kind === 'repulsor') { throwRepulsor(def, rar, mult); p.cooldown = def.rate; return; }
  p.cooldown = def.rate;
  camera.getWorldDirection(_camDir);
  _camRight.crossVectors(_camDir, camera.up).normalize();
  _camUp.crossVectors(_camRight, _camDir).normalize();
  const muzzle = getMuzzle(_v3).clone();
  const hitMap = new Map();
  const baseDmg = def.dmg * mult;
  for (let i = 0; i < def.pellets; i++) {
    _v1.copy(_camDir);
    if (def.pellets > 1 || def.spread > 0) {
      _v1.addScaledVector(_camRight, (Math.random() * 2 - 1) * def.spread).addScaledVector(_camUp, (Math.random() * 2 - 1) * def.spread).normalize();
    }
    const hit = castRay(camera.position.x, camera.position.y, camera.position.z, _v1.x, _v1.y, _v1.z, def.range);
    const htype = hit.type, hdist = hit.dist, hbot = hit.bot, hbuild = hit.build;
    const hp = _v4.copy(camera.position).addScaledVector(_v1, hdist).clone();
    if (htype === 'bot') {
      let dmg = baseDmg;
      if (kind === 'shotgun') dmg *= clamp(1.15 - hdist / 34, 0.35, 1);
      const res = damageBot(hbot, dmg, G.player);
      if (res && res.dealt > 0) {
        const e = hitMap.get(hbot) || { dmg: 0, point: hp };
        e.dmg += res.dealt; hitMap.set(hbot, e);
      }
    } else if (htype === 'build') {
      damageBuild(hbuild, baseDmg * 0.8);
      spawnSparks(hp.x, hp.y, hp.z, 0xd9b27c, 4, 3.2);
    } else if (htype === 'world') {
      spawnSparks(hp.x, hp.y, hp.z, 0xd3c6a6, 4, 3.0);
    } else if (htype === 'ground') {
      spawnSparks(hp.x, hp.y, hp.z, 0xd8c79a, 3, 2.4);
    }
    spawnTracer(muzzle, hp, kind === 'carbine' ? 0x9fe8ff : 0xfff0a0, kind === 'shotgun' ? 0.02 : 0.027, 0.07);
  }
  let anyHit = false;
  hitMap.forEach((v, bot) => {
    showDamageNumber(v.point, Math.round(v.dmg), kind === 'carbine' ? 'crit' : '');
    anyHit = true;
  });
  if (anyHit) { hitMarker(false); Sfx.hit(false); }
  addMuzzleFlash(); Sfx.shot(kind, rar);
  const kick = kind === 'shotgun' ? 0.036 : kind === 'carbine' ? 0.03 : 0.008;
  G.pitch = clamp(G.pitch + kick, -0.95, 0.5);
  p.recoil = Math.min(1.2, p.recoil + kick * 3);
  G.shake = Math.max(G.shake, kind === 'shotgun' ? 0.2 : kind === 'carbine' ? 0.15 : 0.055);
  ui.crosshair.classList.add('kick'); setTimeout(() => ui.crosshair.classList.remove('kick'), 90);
}

function throwRepulsor(def, rar, mult) {
  const p = G.player;
  camera.getWorldDirection(_camDir);
  _camRight.crossVectors(_camDir, camera.up).normalize();
  const start = new THREE.Vector3().copy(p.pos).addScaledVector(_camDir, 0.9).addScaledVector(_camRight, 0.45);
  start.y = p.pos.y + 1.5;
  const vel = _camDir.clone().multiplyScalar(24); vel.y += 4.8;
  const hex = RARITIES[rar].hex;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), mat(hex, { rough: 0.2, metal: 0.3, emissive: hex, ei: 1.9 }));
  mesh.position.copy(start); scene.add(mesh);
  const light = new THREE.PointLight(hex, 2.4, 9, 2); mesh.add(light);
  G.projectiles.push({ mesh: mesh, pos: start.clone(), vel: vel, t: 0, fuse: 0.95, dmg: def.dmg * mult, radius: def.radius, rar: rar });
  Sfx.shot('repulsor', rar);
  p.recoil = Math.min(1.2, p.recoil + 0.05); G.shake = Math.max(G.shake, 0.12);
}
function pointInAABB(x, y, z, c) { return x > c.minX && x < c.maxX && y > c.minY && y < c.maxY && z > c.minZ && z < c.maxZ; }
function updateProjectiles(dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const pr = G.projectiles[i];
    pr.t += dt; pr.vel.y -= 22 * dt; pr.pos.addScaledVector(pr.vel, dt);
    pr.mesh.position.copy(pr.pos); pr.mesh.rotation.x += dt * 9; pr.mesh.rotation.z += dt * 6;
    let boom = pr.t >= pr.fuse || pr.pos.y <= 0.2 || Math.abs(pr.pos.x) > WORLD_LIMIT || Math.abs(pr.pos.z) > WORLD_LIMIT;
    if (!boom) {
      for (let k = 0; k < world.colliders.length; k++) { if (pointInAABB(pr.pos.x, pr.pos.y, pr.pos.z, world.colliders[k])) { boom = true; break; } }
    }
    if (!boom) {
      for (let k = 0; k < G.builds.length; k++) { const b = G.builds[k]; if (!b.dead && b.aabb && pointInAABB(pr.pos.x, pr.pos.y, pr.pos.z, b.aabb)) { boom = true; damageBuild(b, pr.dmg * 0.8); break; } }
    }
    if (boom) {
      const pos = pr.pos.clone(), dmg = pr.dmg, radius = pr.radius, rar = pr.rar;
      scene.remove(pr.mesh); pr.mesh.geometry.dispose(); pr.mesh.material.dispose();
      G.projectiles.splice(i, 1);
      explodeAt(pos, dmg, radius, rar);
    }
  }
}
function explodeAt(pos, dmg, radius, rar) {
  const hex = RARITIES[rar].hex;
  spawnBlast(pos.x, Math.max(0.5, pos.y), pos.z, hex, radius);
  Sfx.explode();
  const p = G.player;
  const pd = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);
  G.shake = Math.max(G.shake, clamp(1.3 - pd / 22, 0, 0.7));
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i]; if (!b.alive) continue;
    const ddx = b.pos.x - pos.x, ddz = b.pos.z - pos.z, dd = Math.hypot(ddx, ddz);
    if (dd < radius) {
      const falloff = 1 - 0.55 * (dd / radius);
      const res = damageBot(b, dmg * falloff, G.player);
      if (res && res.dealt > 0) showDamageNumber(new THREE.Vector3(b.pos.x, b.pos.y + 1.9, b.pos.z), Math.round(res.dealt), 'crit');
      if (dd > 0.01) { const k = (1 - dd / radius); b.knock.x += (ddx / dd) * 17 * k; b.knock.z += (ddz / dd) * 17 * k; }
    }
  }
  if (G.state === 'playing' && p.alive && pd < radius && pd > 0.05) {
    const k = 1 - pd / radius;
    p.vel.x += ((p.pos.x - pos.x) / pd) * 18 * k; p.vel.z += ((p.pos.z - pos.z) / pd) * 18 * k;
    if (k > 0.2 && p.grounded && p.pos.y < 0.5) { p.vy = Math.max(p.vy, 2.5 + 6.5 * k); p.grounded = false; }
  }
}
function damageBot(bot, amount, source) {
  if (!bot.alive) return { dealt: 0, killed: false };
  const dmg = Math.min(bot.hp, amount);
  bot.hp -= amount;
  if (source && source.kind === 'player') G.player.damageDealt += dmg;
  bot.hitFlash = 0.16; bot.lastAttacker = source || null;
  spawnSparks(bot.pos.x, bot.pos.y + 1.15, bot.pos.z, source && source.kind === 'player' ? 0xffe08a : 0xffb0a0, 4, 3.2);
  if (source && source.kind === 'player' && Math.random() < 0.3) botTryBuild(bot, source.pos);
  if (bot.hp <= 0) {
    bot.hp = 0;
    eliminateBot(bot, source || null, 'combat');
    return { dealt: dmg, killed: true };
  }
  return { dealt: dmg, killed: false };
}
function eliminateBot(bot, killer, cause) {
  if (!bot.alive) return;
  bot.alive = false; bot.deadT = 0; bot.fallDir = Math.random() < 0.5 ? -1 : 1;
  if (bot.barEl) { bot.barEl.remove(); bot.barEl = null; }
  spawnSparks(bot.pos.x, bot.pos.y + 1.1, bot.pos.z, 0xfff0a0, 12, 6);
  // butin au sol
  const dropRar = Math.min(4, bot.rarity + (Math.random() < 0.25 ? 1 : 0));
  const ax = bot.pos.x + (Math.random() * 2 - 1) * 1.5, az = bot.pos.z + (Math.random() * 2 - 1) * 1.5;
  spawnLootAt(ax, az, bot.kind, dropRar);
  if (Math.random() < 0.5) spawnLootAt(bot.pos.x - 1.3, bot.pos.z + 1.1, 'mats', -1);
  const p = G.player;
  if (killer === p) {
    p.kills++; p.mats += 25; p.shield = Math.min(100, p.shield + 15);
    const rc = RARITIES[dropRar].css;
    addKillfeed(`<b>TOI</b> a éliminé <em>${bot.name}</em> <span style="color:${rc}">· ${WEAPON_DEFS[bot.kind].short}</span>`, true);
    showToast(`ÉLIMINATION · <em>${bot.name}</em> · +25 matériaux · +15 bouclier`, true);
    hitMarker(true); Sfx.hit(true);
    updateHudVitals();
  } else if (killer && killer.kind === 'bot') {
    addKillfeed(`<b>${killer.name}</b> a éliminé <b>${bot.name}</b>`);
  } else {
    addKillfeed(`<b>${bot.name}</b> a été emporté par la tempête`);
  }
  updateHudVitals();
  if (G.state === 'playing' && p.alive && aliveBots() === 0) endGame(true, null);
}
function damagePlayer(amount, sourceName, isStorm) {
  const p = G.player;
  if (G.state !== 'playing' || G.paused || !p.alive) return;
  let amt = amount;
  if (p.shield > 0) { const s = Math.min(p.shield, amt); p.shield -= s; amt -= s; }
  if (amt > 0) p.hp = Math.max(0, p.hp - amt);
  p.lastHurt = G.time;
  if (!isStorm) { hitFlashHurt(); G.shake = Math.max(G.shake, 0.24); Sfx.hurt(); }
  updateHudVitals();
  if (p.hp <= 0) {
    p.hp = 0; p.alive = false;
    endGame(false, isStorm ? 'storm' : sourceName);
  }
}

/* ============================================================
   BUTIN
   ============================================================ */
function weightedRarity() {
  let total = 0; for (const r of RARITIES) total += r.weight;
  let roll = Math.random() * total;
  for (let i = 0; i < RARITIES.length; i++) { roll -= RARITIES[i].weight; if (roll <= 0) return i; }
  return 0;
}
function spawnLootAt(x, z, type, rarity) {
  const g = makeLootMesh(type, rarity);
  g.position.set(x, 0.02, z);
  scene.add(g);
  const l = { group: g, type: type, rarity: rarity, x: x, z: z, phase: Math.random() * TAU };
  G.loots.push(l);
  return l;
}
function disposeLoot(l) {
  scene.remove(l.group);
  l.group.traverse((o) => { if (o.isMesh) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } });
}
function removeLootAt(i) { const l = G.loots[i]; if (!l) return; disposeLoot(l); G.loots.splice(i, 1); }
function spawnInitialLoot() {
  const kinds = WEAPON_IDS;
  let placed = [], guard = 0, count = 0;
  while (count < 64 && guard++ < 4000) {
    const a = Math.random() * TAU, r = 8 + Math.sqrt(Math.random()) * 112;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z - 14) < 7) continue;
    if (world.blocked(x, z, 1.7)) continue;
    let ok = true; for (let k = 0; k < placed.length; k++) if (Math.hypot(x - placed[k][0], z - placed[k][1]) < 2.8) { ok = false; break; }
    if (!ok) continue;
    spawnLootAt(x, z, kinds[count % 4], weightedRarity());
    placed.push([x, z]); count++;
  }
  guard = 0; count = 0;
  while (count < 26 && guard++ < 3000) {
    const a = Math.random() * TAU, r = 9 + Math.sqrt(Math.random()) * 110;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z - 14) < 6) continue;
    if (world.blocked(x, z, 1.7)) continue;
    let ok = true; for (let k = 0; k < placed.length; k++) if (Math.hypot(x - placed[k][0], z - placed[k][1]) < 2.6) { ok = false; break; }
    if (!ok) continue;
    spawnLootAt(x, z, 'mats', -1);
    placed.push([x, z]); count++;
  }
}
function pickupLootAt(i, manual) {
  const l = G.loots[i]; if (!l) return false;
  const p = G.player;
  const lx = l.x, lz = l.z;
  if (l.type === 'mats') {
    p.mats += 25; bumpMats(); updateHudVitals(); updateLoadoutUI();
    Sfx.pickup(0); showToast('+25 <em>MATÉRIAUX</em>', false);
    removeLootAt(i); return true;
  }
  const kind = l.type, rar = l.rarity, cur = p.weapons[kind].rarity;
  if (rar > cur) {
    p.weapons[kind].rarity = rar; p.shield = Math.min(100, p.shield + 10);
    bumpMats(); rebuildPlayerGuns(); updateHudFromState();
    const rc = RARITIES[rar].css;
    showToast(`<em style="color:${rc}">${WEAPON_DEFS[kind].short} · ${RARITIES[rar].name}</em> équipé · +10 bouclier`, true);
    Sfx.upgrade(rar);
    spawnSparks(lx, 0.9, lz, RARITIES[rar].hex, 14, 4.2);
    removeLootAt(i); return true;
  }
  if (manual) {
    p.mats += 8; bumpMats(); updateHudVitals(); updateLoadoutUI();
    showToast('DOUBLON RECYCLÉ · +8 <em>MATÉRIAUX</em>', false);
    Sfx.pickup(0); removeLootAt(i); return true;
  }
  return false;
}
function manualPickup() {
  if (G.state !== 'playing' || G.paused || !G.player.alive) return;
  const p = G.player;
  let best = -1, bestD = 5.0;
  for (let i = 0; i < G.loots.length; i++) {
    const l = G.loots[i]; const d = Math.hypot(p.pos.x - l.x, p.pos.z - l.z);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best >= 0) pickupLootAt(best, true);
}
function updateLoot(dt) {
  const p = G.player;
  let promptText = '', bestD = 1e9;
  const canPick = G.state === 'playing' && !G.paused && p.alive;
  for (let i = G.loots.length - 1; i >= 0; i--) {
    const l = G.loots[i]; if (!l) continue;
    l.phase += dt; l.group.rotation.y += dt * 0.85; l.group.position.y = 0.02 + Math.sin(l.phase * 1.8) * 0.065;
    if (!canPick) continue;
    const d = Math.hypot(p.pos.x - l.x, p.pos.z - l.z);
    if (l.type === 'mats') {
      if (d < 1.95) { pickupLootAt(i, false); continue; }
      if (d < 4.8 && d < bestD) { bestD = d; promptText = 'Caisse de matériaux · +25'; }
      continue;
    }
    const cur = p.weapons[l.type].rarity;
    if (d < 1.95 && l.rarity > cur) { pickupLootAt(i, false); continue; }
    if (d < 4.8 && d < bestD) {
      bestD = d;
      if (l.rarity > cur) promptText = `Équiper ${WEAPON_DEFS[l.type].short} · ${RARITIES[l.rarity].name}`;
      else promptText = `Recycler ${WEAPON_DEFS[l.type].short} · +8 matériaux`;
    }
  }
  if (promptText && !p.buildMode) { ui.prompt.innerHTML = `<kbd>F</kbd>${promptText}`; ui.prompt.classList.add('on'); }
  else { ui.prompt.classList.remove('on'); if (showPromptForBuild()) { ui.prompt.innerHTML = `<kbd>CLIC</kbd>Placer ${BUILD_DEFS[p.buildType].name} · ${BUILD_DEFS[p.buildType].cost} matériaux`; ui.prompt.classList.add('on'); } }
}
function showPromptForBuild() { return G.state === 'playing' && !G.paused && G.player.alive && G.player.buildMode; }

/* ============================================================
   TEMPÊTE / ZONE
   ============================================================ */
const stormMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x7a2fe0) }, uOpacity: { value: 0.44 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
  fragmentShader: [
    'uniform float uTime; uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vWorld;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }',
    'void main(){',
    '  float n = noise(vec2(vUv.x * 90.0, vUv.y * 7.0 - uTime * 0.35));',
    '  float n2 = noise(vec2(vUv.x * 200.0 + 5.0, vUv.y * 13.0 - uTime * 0.85));',
    '  float streak = pow(n, 2.2) * 0.95 + n2 * 0.25;',
    '  vec3 col = mix(uColor, vec3(1.0, 0.78, 1.0), clamp(streak * 0.7, 0.0, 1.0));',
    '  float fade = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.78, vUv.y);',
    '  gl_FragColor = vec4(col, uOpacity * (0.32 + streak * 0.78) * fade);',
    '}'
  ].join('\n')
});
const stormMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 38, 96, 1, true), stormMat);
stormMesh.position.y = 17; stormMesh.renderOrder = 6; stormMesh.frustumCulled = false; stormMesh.visible = false; scene.add(stormMesh);
const stormRingMat = new THREE.MeshBasicMaterial({ color: 0xc98bff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
const stormRing = new THREE.Mesh(new THREE.RingGeometry(0.988, 1.012, 128), stormRingMat);
stormRing.rotation.x = -Math.PI / 2; stormRing.position.y = 0.16; stormRing.visible = false; scene.add(stormRing);

function pickZoneTarget(zone, nextR) {
  const maxOff = Math.max(0, zone.r - nextR - 11);
  const a = Math.random() * TAU, off = Math.sqrt(Math.random()) * maxOff;
  let cx = zone.cx + Math.cos(a) * off, cz = zone.cz + Math.sin(a) * off;
  const lim = Math.max(0, 126 - nextR);
  cx = clamp(cx, -lim, lim); cz = clamp(cz, -lim, lim);
  return [cx, cz];
}
function initZone() {
  const t = pickZoneTarget({ cx: 0, cz: 0, r: ZONE_RADII[0] }, ZONE_RADII[1]);
  G.zone = {
    phase: 0, state: 'wait', timer: ZONE_WAIT[0], duration: ZONE_WAIT[0], shrink: ZONE_SHRINK[0], damage: ZONE_DMG[0],
    cx: 0, cz: 0, r: ZONE_RADII[0], fromR: ZONE_RADII[0], fromCx: 0, fromCz: 0,
    toR: ZONE_RADII[1], toCx: t[0], toCz: t[1]
  };
  stormMesh.visible = true; stormRing.visible = true;
  stormMesh.scale.set(G.zone.r, 1, G.zone.r);
  stormRing.scale.set(G.zone.r, G.zone.r, 1);
}
function updateZone(dt) {
  const z = G.zone; if (!z) return;
  const p = G.player;
  if (z.state === 'wait') {
    z.timer -= dt;
    if (z.timer <= 0) { z.state = 'shrink'; z.timer = z.shrink; z.duration = z.shrink; z.fromR = z.r; z.fromCx = z.cx; z.fromCz = z.cz; }
  } else if (z.state === 'shrink') {
    z.timer -= dt;
    const k = clamp(1 - z.timer / z.shrink, 0, 1);
    z.r = lerp(z.fromR, z.toR, k); z.cx = lerp(z.fromCx, z.toCx, k); z.cz = lerp(z.fromCz, z.toCz, k);
    if (z.timer <= 0) {
      z.r = z.toR; z.cx = z.toCx; z.cz = z.toCz; z.phase++;
      if (z.phase >= ZONE_RADII.length - 1) {
        z.phase = ZONE_RADII.length - 1; z.state = 'final'; z.timer = 0; z.duration = 1;
      } else {
        z.state = 'wait'; z.timer = ZONE_WAIT[z.phase]; z.duration = z.timer; z.shrink = ZONE_SHRINK[z.phase]; z.damage = ZONE_DMG[z.phase];
        const nt = pickZoneTarget(z, ZONE_RADII[z.phase + 1]);
        z.toR = ZONE_RADII[z.phase + 1]; z.toCx = nt[0]; z.toCz = nt[1];
      }
    }
  } else { z.timer = 0; }
  const r = Math.max(0.15, z.r);
  stormMesh.scale.set(r, 1, r); stormMesh.position.set(z.cx, 17, z.cz);
  stormMat.uniforms.uTime.value = G.time;
  stormMat.uniforms.uOpacity.value = z.state === 'shrink' ? 0.52 : 0.4;
  stormRing.position.set(z.cx, 0.16, z.cz); stormRing.scale.set(r, r, 1);
  stormRingMat.opacity = 0.65 + Math.sin(G.time * 4) * 0.15;
  const outside = G.state === 'playing' && Math.hypot(p.pos.x - z.cx, p.pos.z - z.cz) > z.r;
  if (G.state === 'playing' && !G.paused && p.alive) {
    ui.stormVeil.classList.toggle('on', outside);
    if (outside) {
      p.stormAcc += dt;
      if (p.stormAcc >= 0.5) {
        p.stormAcc -= 0.5;
        let amt = z.damage * 0.5;
        if (p.shield > 0) { const s = Math.min(p.shield, amt); p.shield -= s; amt -= s; }
        if (amt > 0) p.hp = Math.max(0, p.hp - amt);
        showDamageNumber(new THREE.Vector3(p.pos.x, p.pos.y + 2.15, p.pos.z), '-' + Math.max(1, Math.round(z.damage * 0.5)), 'zone');
        hitFlashHurt(); updateHudVitals();
        if (p.hp <= 0) { p.alive = false; endGame(false, 'storm'); }
      }
    } else p.stormAcc = 0;
  } else ui.stormVeil.classList.remove('on');
  if (G.state === 'playing' && !G.paused) {
    const bd = z.damage * dt * 1.2;
    for (let i = 0; i < G.bots.length; i++) {
      const b = G.bots[i]; if (!b.alive) continue;
      if (Math.hypot(b.pos.x - z.cx, b.pos.z - z.cz) > z.r + 0.4) {
        b.hp -= bd; b.stormAcc = (b.stormAcc || 0) + dt;
        if (b.hp <= 0) eliminateBot(b, null, 'storm');
        else if (b.stormAcc > 0.7) { b.stormAcc = 0; spawnSparks(b.pos.x, 1.4, b.pos.z, 0xb26bff, 2, 1.5); }
      }
    }
  }
  const tim = Math.max(0, Math.ceil(z.timer)), mm = Math.floor(tim / 60), ss = tim % 60;
  ui.zoneTimer.textContent = z.state === 'final' ? 'FINALE' : mm + ':' + String(ss).padStart(2, '0');
  const label = z.state === 'shrink' ? 'LA TEMPÊTE SE REFERME' : z.state === 'final' ? 'ZONE FINALE' : 'TEMPÊTE DANS';
  ui.zonePhase.textContent = `PHASE ${Math.min(z.phase + 1, ZONE_RADII.length)} · ${label}`;
  ui.zoneProgress.style.width = (z.state === 'final' ? 100 : clamp(z.timer / (z.duration || 1), 0, 1) * 100) + '%';
  ui.zoneBox.classList.toggle('shrink', z.state === 'shrink');
  ui.miniZone.textContent = `ZONE ${Math.min(z.phase + 1, ZONE_RADII.length)}`;
}

/* ============================================================
   BOTS
   ============================================================ */
const _botPos = new THREE.Vector3();
function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * t;
}
function createBotBar(bot) {
  const el = document.createElement('div');
  el.className = 'botbar';
  el.innerHTML = `<span>${bot.name}</span><i><b></b></i>`;
  ui.botBars.appendChild(el);
  bot.barEl = el; bot.barFill = el.querySelector('b');
}
function spawnBots() {
  const skins = [];
  for (let i = 0; i < 19; i++) skins.push(SKIN_IDS[i % SKIN_IDS.length]);
  for (let i = skins.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = skins[i]; skins[i] = skins[j]; skins[j] = t; }
  for (let i = 0; i < 19; i++) {
    let x = 0, z = 0, guard = 0;
    do {
      const a = Math.random() * TAU, r = 28 + Math.sqrt(Math.random()) * 84;
      x = Math.cos(a) * r; z = Math.sin(a) * r; guard++;
    } while (guard < 120 && (world.blocked(x, z, 1.3) || Math.hypot(x, z - 14) < 24));
    const skin = skins[i];
    const gunKind = WEAPON_IDS[(Math.random() * WEAPON_IDS.length) | 0];
    const rarity = Math.min(4, weightedRarity());
    const group = instantiateCharacter(skin);
    const gun = makeGun(gunKind, RARITIES[rarity].hex);
    group.userData.gunMount.add(gun);
    const yaw = Math.random() * TAU;
    group.position.set(x, 0, z); group.rotation.y = yaw;
    scene.add(group);
    const bot = {
      kind: 'bot', name: BOT_NAMES[i % BOT_NAMES.length], skin: skin, group: group, pos: new THREE.Vector3(x, 0, z),
      yaw: yaw, yawTarget: yaw, gunKind: gunKind, rarity: rarity, hp: 100, maxHp: 100, alive: true,
      targetRef: null, targetIsPlayer: false, fireTimer: 0.8 + Math.random() * 2.0, think: Math.random() * 0.4,
      strafe: Math.random() < 0.5 ? 1 : -1, strafeTimer: 1 + Math.random() * 2.5,
      buildCd: 4 + Math.random() * 6, knock: new THREE.Vector3(), hitFlash: 0,
      animT: Math.random() * 10, moveAmt: 0, deadT: 0, fallDir: 1, removed: false,
      wanderT: 0, wanderX: x, wanderZ: z, stormAcc: 0, barEl: null, barFill: null
    };
    G.bots.push(bot); createBotBar(bot);
  }
}
function countPlayerTargets(except) {
  let n = 0;
  for (let i = 0; i < G.bots.length; i++) { const b = G.bots[i]; if (b !== except && b.alive && b.targetIsPlayer) n++; }
  return n;
}
function acquireTarget(bot) {
  let best = null, bestD = 37;
  const p = G.player;
  if (p.alive) {
    const d = Math.hypot(p.pos.x - bot.pos.x, p.pos.z - bot.pos.z);
    if (d < bestD && countPlayerTargets(bot) < 3 && hasLOS(bot.pos, p.pos)) { best = p; bestD = d; }
  }
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i]; if (b === bot || !b.alive) continue;
    const d = Math.hypot(b.pos.x - bot.pos.x, b.pos.z - bot.pos.z);
    if (d < bestD && hasLOS(bot.pos, b.pos)) { best = b; bestD = d; }
  }
  return best;
}
function botShoot(bot, target, dist) {
  const fx = Math.sin(bot.yaw), fz = Math.cos(bot.yaw);
  const from = new THREE.Vector3(bot.pos.x + fx * 0.85, 1.32, bot.pos.z + fz * 0.85);
  const tpos = new THREE.Vector3(target.pos.x, (target.pos.y || 0) + 1.2, target.pos.z);
  const miss = new THREE.Vector3((Math.random() - 0.5) * 2.6, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 2.6);
  const end = tpos.clone().add(miss);
  spawnTracer(from, end, 0xffb86b, 0.024, 0.085);
  if (dist < 40) Sfx.enemyShot(dist);
  const dmg = (6 + Math.random() * 4.5) * RARITIES[bot.rarity].mult;
  if (target.kind === 'player') {
    let chance = clamp(0.66 - dist * 0.012, 0.18, 0.58);
    const ps = Math.hypot(G.player.vel.x, G.player.vel.z);
    if (ps > 6) chance *= 0.7;
    if (!G.player.grounded) chance *= 0.75;
    if (G.player.buildMode) chance *= 0.92;
    if (Math.random() < chance) {
      spawnSparks(tpos.x, tpos.y, tpos.z, 0xffc59b, 3, 2.6);
      damagePlayer(dmg, bot.name, false);
    } else {
      spawnSparks(end.x, Math.max(0.15, end.y), end.z, 0xe6d7b8, 2, 2.0);
    }
  } else if (Math.random() < 0.56) {
    damageBot(target, dmg, bot);
  }
}
function separateBots() {
  for (let i = 0; i < G.bots.length; i++) {
    const a = G.bots[i]; if (!a.alive) continue;
    for (let j = i + 1; j < G.bots.length; j++) {
      const b = G.bots[j]; if (!b.alive) continue;
      let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z; const d = Math.hypot(dx, dz);
      if (d < 1.5 && d > 0.001) { const k = (1.5 - d) * 0.5 / d; dx *= k; dz *= k; a.pos.x -= dx; a.pos.z -= dz; b.pos.x += dx; b.pos.z += dz; }
    }
    const p = G.player;
    if (p.alive) {
      let dx = a.pos.x - p.pos.x, dz = a.pos.z - p.pos.z; const d = Math.hypot(dx, dz);
      if (d < 1.1 && d > 0.001) { const k = (1.1 - d) / d; a.pos.x += dx * k; a.pos.z += dz * k; }
    }
  }
}
function updateBots(dt) {
  const z = G.zone, p = G.player;
  let removedAny = false;
  for (let i = 0; i < G.bots.length; i++) {
    const bot = G.bots[i];
    if (!bot.alive) {
      bot.deadT += dt;
      if (!bot.removed) {
        bot.group.rotation.z = bot.fallDir * Math.min(1.5, bot.deadT * 5);
        bot.group.position.y = -Math.min(0.55, bot.deadT * 0.7);
        if (bot.deadT > 1.9) { scene.remove(bot.group); bot.removed = true; removedAny = true; }
      }
      continue;
    }
    bot.think -= dt; bot.fireTimer -= dt; bot.buildCd -= dt; bot.strafeTimer -= dt;
    if (bot.hitFlash > 0) bot.hitFlash -= dt;
    if (bot.strafeTimer <= 0) { bot.strafe *= -1; bot.strafeTimer = 1.2 + Math.random() * 2.2; }
    if (bot.think <= 0) {
      bot.think = 0.32 + Math.random() * 0.22;
      const tg = acquireTarget(bot);
      bot.targetRef = tg; bot.targetIsPlayer = tg === p;
    }
    let target = bot.targetRef;
    if (target && !target.alive) { target = null; bot.targetRef = null; bot.targetIsPlayer = false; }

    // recul (grenade répulsive)
    if (bot.knock.lengthSq() > 0.01) {
      const nx = clamp(bot.pos.x + bot.knock.x * dt, -130, 130), nz = clamp(bot.pos.z + bot.knock.z * dt, -130, 130);
      const rr2 = resolveHorizontal(nx, nz, 0.5, 0);
      bot.pos.x = rr2[0]; bot.pos.z = rr2[1];
      bot.knock.multiplyScalar(Math.max(0, 1 - 3.8 * dt));
    }
    let mx = 0, mz = 0, speed = 0;
    const dc = Math.hypot(bot.pos.x - z.cx, bot.pos.z - z.cz);
    if (dc > z.r - 2.5) {
      const dx = z.cx - bot.pos.x, dz = z.cz - bot.pos.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d; mz = dz / d; speed = 4.7; bot.yawTarget = Math.atan2(dx, dz);
    } else if (target) {
      const dx = target.pos.x - bot.pos.x, dz = target.pos.z - bot.pos.z, d = Math.hypot(dx, dz) || 1;
      const nx = dx / d, nz = dz / d, px = -nz * bot.strafe, pz = nx * bot.strafe;
      if (d > 17) { mx = nx * 0.85 + px * 0.35; mz = nz * 0.85 + pz * 0.35; speed = 3.4; }
      else if (d < 8) { mx = -nx * 0.7 + px * 0.55; mz = -nz * 0.7 + pz * 0.55; speed = 3.0; }
      else { mx = px; mz = pz; speed = 2.5; }
      bot.yawTarget = Math.atan2(dx, dz);
      if (d < 36 && bot.fireTimer <= 0) { bot.fireTimer = 1.15 + Math.random() * 0.95; botShoot(bot, target, d); }
    } else {
      bot.wanderT -= dt;
      if (bot.wanderT <= 0 || Math.hypot(bot.wanderX - bot.pos.x, bot.wanderZ - bot.pos.z) < 2.2) {
        bot.wanderT = 2.6 + Math.random() * 3.0;
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * Math.max(3, z.r - 7);
        bot.wanderX = clamp(z.cx + Math.cos(a) * r, -126, 126); bot.wanderZ = clamp(z.cz + Math.sin(a) * r, -126, 126);
      }
      const dx = bot.wanderX - bot.pos.x, dz = bot.wanderZ - bot.pos.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d; mz = dz / d; speed = 2.35; bot.yawTarget = Math.atan2(dx, dz);
    }
    if (speed > 0) {
      const ml = Math.hypot(mx, mz) || 1;
      const nx = bot.pos.x + (mx / ml) * speed * dt, nz = bot.pos.z + (mz / ml) * speed * dt;
      const res = resolveHorizontal(nx, nz, 0.5, 0);
      bot.pos.x = clamp(res[0], -130, 130); bot.pos.z = clamp(res[1], -130, 130);
    }
    bot.yaw = lerpAngle(bot.yaw, bot.yawTarget, 1 - Math.exp(-8 * dt));
    bot.moveAmt += (clamp(speed / 3.2, 0, 1.15) - bot.moveAmt) * Math.min(1, dt * 8);
    bot.animT += dt * (4.5 + speed * 1.1) * Math.max(0.12, bot.moveAmt);
    bot.group.position.set(bot.pos.x, Math.abs(Math.sin(bot.animT)) * 0.025 * bot.moveAmt, bot.pos.z);
    bot.group.rotation.set(0, bot.yaw, 0);
    animateCharacter(bot.group, bot.animT, bot.moveAmt, 0);
  }
  separateBots();
  if (removedAny) G.bots = G.bots.filter((b) => !b.removed);
}

function updateBotBars() {
  const p = G.player;
  const show = G.state === 'playing' && p.alive;
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i];
    if (!b.barEl) continue;
    if (!show || !b.alive) { b.barEl.style.display = 'none'; continue; }
    const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 44) { b.barEl.style.display = 'none'; continue; }
    const s = projectToScreen(b.pos.x, b.pos.y + 2.65, b.pos.z);
    if (!s.visible) { b.barEl.style.display = 'none'; continue; }
    b.barEl.style.display = 'block';
    b.barEl.style.left = s.x.toFixed(1) + 'px'; b.barEl.style.top = s.y.toFixed(1) + 'px';
    if (b.barFill) b.barFill.style.width = clamp(b.hp, 0, 100) + '%';
    b.barEl.classList.toggle('aimed', b.targetIsPlayer);
  }
}

/* ================== boucle de partie ================== */
function resetMatchState() {
  for (const l of G.loots) disposeLoot(l);
  G.loots.length = 0;
  for (const b of G.builds) if (b.group) scene.remove(b.group);
  G.builds.length = 0;
  for (const bot of G.bots) {
    if (bot.barEl) bot.barEl.remove();
    if (bot.group) scene.remove(bot.group);
  }
  G.bots.length = 0;
  G.tracers.length = 0;
  G.particles.length = 0;
  G.projectiles.length = 0;
  G.blasts.length = 0;

  const p = G.player;
  Object.assign(p, {
    pos: new THREE.Vector3(0, 0, 14), vel: new THREE.Vector3(), vy: 0, grounded: true,
    hp: 100, shield: 60, mats: 180, alive: true, cooldown: 0, recoil: 0,
    kills: 0, damageDealt: 0, buildMode: false, buildType: 'wall', buildRot: 0,
    buildCooldown: 0, stormAcc: 0, weapon: 'assault', animT: 0, speedBob: 0
  });
  p.weapons = { assault: { rarity: 0 }, shotgun: { rarity: 0 }, carbine: { rarity: 0 }, repulsor: { rarity: 0 } };
  G.time = 0; G.tick = 0; G.shake = 0; G.paused = false;
  G.yaw = 0; G.pitch = -0.12;
  G.input.fire = false; G.input.aim = false; G.input.jumpQueued = false; G.input.fireTouch = false;
  G.keys.forward = G.keys.back = G.keys.left = G.keys.right = G.keys.sprint = false;
}

function startGame() {
  Sfx.init(); Sfx.resume();
  resetMatchState();
  G.state = 'playing';
  ui.lobby.classList.add('hidden'); ui.end.classList.add('hidden'); ui.pause.classList.add('hidden'); ui.hud.classList.remove('hidden');
  podium.visible = false;
  rebuildPlayerModel();
  playerModel.position.copy(G.player.pos);
  playerModel.rotation.set(0, G.yaw + Math.PI, 0);
  G.zone = { phase: 0, phaseT: 0, wait: ZONE_WAIT[0], shrinking: false, r: ZONE_RADII[0], targetR: ZONE_RADII[0], cx: 0, cz: 0, targetCx: 0, targetCz: 0, damage: ZONE_DMG[0] };
  spawnBots();
  spawnInitialLoot();
  updateHudFromState();
  showToast('LA TEMPÊTE ARRIVE · <em>20 combattants</em>', true);

  if (!isTouchDevice()) {
    try { canvas.requestPointerLock(); } catch (e) {}
  }
}

function endGame(victory, reason) {
  if (G.state !== 'playing') return;
  G.state = 'ended'; G.paused = false;
  document.exitPointerLock && document.exitPointerLock();
  G.input.fire = false;
  const p = G.player;
  const place = victory ? 1 : Math.max(2, 1 + aliveCount());
  ui.hud.classList.remove('hidden');
  ui.end.classList.remove('hidden'); ui.pause.classList.add('hidden');
  ui.endKicker.textContent = victory ? 'VICTOIRE ROYALE' : 'PARTIE TERMINÉE';
  ui.endTitle.innerHTML = victory ? 'DERNIER<br><span>DEBOUT.</span>' : 'TU ES<br><span>ÉLIMINÉ.</span>';
  ui.endSub.textContent = victory ? "La tempête s'est tue. Personne ne t'a résisté." : (reason === 'storm' ? 'La tempête t’a emporté.' : `${reason || 'Un adversaire'} t’a éliminé.`);
  ui.endPlace.textContent = '#' + place;
  ui.endKills.textContent = p.kills;
  ui.dmg.textContent = Math.round(p.damageDealt || 0);
  ui.endMats.textContent = Math.floor(p.mats);
  victory ? Sfx.victory() : Sfx.defeat();
}

function goLobby() {
  G.state = 'lobby'; G.paused = false;
  document.exitPointerLock && document.exitPointerLock();
  ui.end.classList.add('hidden'); ui.pause.classList.add('hidden'); ui.hud.classList.add('hidden'); ui.lobby.classList.remove('hidden');
  resetMatchState();
  for (const bot of G.bots) if (bot.group) scene.remove(bot.group);
  G.bots.length = 0;
  for (const b of G.builds) if (b.group) scene.remove(b.group);
  G.builds.length = 0;
  for (const l of G.loots) disposeLoot(l);
  G.loots.length = 0;
  rebuildPlayerModel(); placeModelForLobby();
}

function togglePause(force) {
  if (G.state !== 'playing') return;
  G.paused = force !== undefined ? !!force : !G.paused;
  ui.pause.classList.toggle('hidden', !G.paused);
  if (G.paused) document.exitPointerLock && document.exitPointerLock();
  else if (!isTouchDevice()) { try { canvas.requestPointerLock(); } catch (e) {} }
}

function isTouchDevice() { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0; }

function updatePlayer(dt) {
  const p = G.player;
  if (!p.alive || G.paused) return;
  p.cooldown = Math.max(0, p.cooldown - dt); p.buildCooldown = Math.max(0, p.buildCooldown - dt);
  let fx = 0, fz = 0;
  if (G.keys.forward) fx -= Math.sin(G.yaw);
  if (G.keys.back) fx += Math.sin(G.yaw);
  if (G.keys.left) fz -= Math.cos(G.yaw);
  if (G.keys.right) fz += Math.cos(G.yaw);
  if (G.touch.joy) { fx += G.touch.x * -Math.sin(G.yaw) - G.touch.y * -Math.cos(G.yaw); fz += G.touch.x * -Math.cos(G.yaw) - G.touch.y * Math.sin(G.yaw); }
  const mag = Math.hypot(fx, fz);
  if (mag > 0.05) { fx /= mag; fz /= mag; }
  const speed = (G.keys.sprint ? 8.2 : 5.8) * (p.buildMode ? 0.72 : 1);
  p.vel.x += (fx * speed - p.vel.x) * Math.min(1, dt * 12);
  p.vel.z += (fz * speed - p.vel.z) * Math.min(1, dt * 12);
  if (mag < 0.05) p.vel.multiplyScalar(Math.max(0, 1 - dt * 10));

  if (G.input.jumpQueued && p.grounded) { p.vy = 8.4; p.grounded = false; Sfx.jump(); }
  G.input.jumpQueued = false;
  p.vy -= 20 * dt; p.pos.y += p.vy * dt;
  if (p.pos.y <= 0) { p.pos.y = 0; p.vy = 0; p.grounded = true; }

  let nx = clamp(p.pos.x + p.vel.x * dt, -130, 130);
  let nz = clamp(p.pos.z + p.vel.z * dt, -130, 130);
  const rr = resolveHorizontal(nx, nz, p.radius, p.pos.y);
  p.pos.x = rr[0]; p.pos.z = rr[1];

  p.animT += dt * (4.2 + Math.hypot(p.vel.x, p.vel.z) * 0.9);
  p.speedBob += (Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 5) - p.speedBob) * Math.min(1, dt * 8);
  playerModel.position.set(p.pos.x, p.pos.y + Math.abs(Math.sin(p.animT)) * 0.025 * p.speedBob, p.pos.z);
  playerModel.rotation.set(0, G.yaw + Math.PI, 0);
  animateCharacter(playerModel, p.animT, p.speedBob, p.vy);

  if (G.input.fire || G.input.fireTouch) fireWeapon();
}

function updateCamera(dt) {
  const p = G.player;
  const dist = 5.7 - G.aimZoom * 1.7;
  const yaw = G.yaw;
  const target = p.pos.clone().add(new THREE.Vector3(0, 2.05 + G.pitch * 0.28, 0));
  const back = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const desired = target.clone().add(back.multiplyScalar(dist));
  desired.y += 1.15 + G.pitch * 2.0;
  camera.position.lerp(desired, 1 - Math.exp(-12 * dt));
  camera.lookAt(target.x - Math.sin(yaw) * 7, target.y + G.pitch * 3.5, target.z - Math.cos(yaw) * 7);
  G.aimZoom += ((G.input.aim ? 1 : 0) - G.aimZoom) * Math.min(1, dt * 9);
  camera.fov += ((G.input.aim ? 58 : 72) - camera.fov) * Math.min(1, dt * 9); camera.updateProjectionMatrix();
}

function updateMinimap() {
  const c = ui.minimap, ctx = minimapCtx, w = c.width, h = c.height;
  ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#101c18'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(213,250,79,.18)'; ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) { const v = i * w / 8; ctx.beginPath(); ctx.moveTo(v, 0); ctx.lineTo(v, h); ctx.moveTo(0, v); ctx.lineTo(w, v); ctx.stroke(); }
  if (G.zone) {
    ctx.strokeStyle = '#d5fa4f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(w/2 + G.zone.cx/w*12, h/2 + G.zone.cz/w*12, G.zone.r/w*12, 0, TAU); ctx.stroke();
  }
  ctx.fillStyle = '#ffdf68';
  ctx.beginPath(); ctx.arc(w/2 + G.player.pos.x/w*12, h/2 + G.player.pos.z/w*12, 7, 0, TAU); ctx.fill();
}

let lastT = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.033, Math.max(0.001, (now - lastT) / 1000)); lastT = now;
  G.time += dt;

  if (G.state === 'lobby') {
    G.previewAngle += dt * 0.32;
    if (playerModel) placeModelForLobby();
  }
  if (G.state === 'playing') {
    if (!G.paused) {
      G.tick++;
      updatePlayer(dt); updateEffects(dt); updateProjectiles(dt); updateLoot(dt); updateZone(dt);
      updateBots(dt); updateGhost(); updateBotBars(); updateHudFromState(); updateMinimap();
      updatePlayerBars();
    }
  }
  updateCamera(dt);
  renderer.render(scene, camera);
}
function updatePlayerBars() { updateHudVitals(); }

/* ================== entrées ================== */
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (G.state === 'playing') togglePause(); return; }
  if (k === 'b') toggleBuildMode();
  if (k === 'r') rotateBuild();
  if (k === 'f') manualPickup();
  if (k === 'm') Sfx.setMuted(!G.muted);
  if (k === 'w' || k === 'z') G.keys.forward = true;
  if (k === 's') G.keys.back = true;
  if (k === 'a' || k === 'q') G.keys.left = true;
  if (k === 'd') G.keys.right = true;
  if (k === 'shift') G.keys.sprint = true;
  if (e.code === 'Space') { e.preventDefault(); G.input.jumpQueued = true; }
  if (k >= '1' && k <= '4') {
    if (G.player.buildMode) selectBuildType(['wall','ramp','floor','roof'][+k-1]);
    else selectWeapon(WEAPON_IDS[+k-1]);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w' || k === 'z') G.keys.forward = false;
  if (k === 's') G.keys.back = false;
  if (k === 'a' || k === 'q') G.keys.left = false;
  if (k === 'd') G.keys.right = false;
  if (k === 'shift') G.keys.sprint = false;
});
canvas.addEventListener('mousedown', (e) => {
  Sfx.init();
  if (G.state !== 'playing' || G.paused) return;
  if (e.button === 0) G.player.buildMode ? placeBuild() : (G.input.fire = true);
  if (e.button === 2) G.input.aim = true;
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) G.input.fire = false; if (e.button === 2) G.input.aim = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  if (G.state !== 'playing' || G.paused || (!G.pointerLocked && !isTouchDevice())) return;
  G.yaw -= e.movementX * 0.0022;
  G.pitch = clamp(G.pitch - e.movementY * 0.0018, -1.25, 0.72);
});
document.addEventListener('pointerlockchange', () => {
  G.pointerLocked = document.pointerLockElement === canvas;
  if (!G.pointerLocked && G.state === 'playing' && !isTouchDevice() && !G.paused) togglePause(true);
});

ui.mFireBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.player.buildMode) placeBuild(); else G.input.fireTouch = true; });
ui.mFireBtn.addEventListener('pointerup', () => G.input.fireTouch = false); ui.mFireBtn.addEventListener('pointercancel', () => G.input.fireTouch = false);
ui.mJumpBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); G.input.jumpQueued = true; });
ui.mBuildBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); toggleBuildMode(); });
ui.mRotateBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); rotateBuild(); });

let joyPointer = null;
ui.joy.addEventListener('pointerdown', (e) => { e.preventDefault(); joyPointer = e.pointerId; G.touch.joy = true; ui.joy.setPointerCapture(e.pointerId); });
ui.joy.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointer) return;
  const r = ui.joy.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2;
  let dx = e.clientX-cx, dy = e.clientY-cy, d = Math.hypot(dx,dy), max = r.width*0.34;
  if (d > max) { dx = dx/d*max; dy = dy/d*max; }
  G.touch.x = dx/max; G.touch.y = dy/max;
  ui.joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
});
function endJoy(e) { if (e.pointerId === joyPointer) { joyPointer = null; G.touch.joy = false; G.touch.x = G.touch.y = 0; ui.joyKnob.style.transform = 'translate(0,0)'; } }
ui.joy.addEventListener('pointerup', endJoy); ui.joy.addEventListener('pointercancel', endJoy);

canvas.addEventListener('touchstart', (e) => { for (const t of e.changedTouches) if (t.clientX > window.innerWidth * 0.55) { G.touch.lookId = t.identifier; G.touch.lastX = t.clientX; G.touch.lastY = t.clientY; } }, { passive: true });
canvas.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === G.touch.lookId) { G.yaw -= (t.clientX-G.touch.lastX)*0.004; G.pitch = clamp(G.pitch-(t.clientY-G.touch.lastY)*0.003,-1.25,.72); G.touch.lastX=t.clientX; G.touch.lastY=t.clientY; } }, { passive: true });

/* ================== boutons ================== */
$('#startBtn').addEventListener('click', startGame);
$('#againBtn').addEventListener('click', startGame);
$('#lobbyBtn').addEventListener('click', goLobby);
$('#quitBtn').addEventListener('click', goLobby);
ui.pauseBtn.addEventListener('click', () => togglePause(false));
ui.muteBtn.addEventListener('click', () => Sfx.setMuted(!G.muted));
$$('.skin-card').forEach((b) => b.addEventListener('click', () => setSkin(b.dataset.skin)));
$$('#qualitySeg button').forEach((b) => b.addEventListener('click', () => setQuality(b.dataset.q, false)));
$$('.wslot[data-weapon]').forEach((b) => b.addEventListener('click', () => selectWeapon(b.dataset.weapon)));
$$('.build-slot').forEach((b) => b.addEventListener('click', () => selectBuildType(b.dataset.build)));
$('#buildBtn').addEventListener('click', () => toggleBuildMode());

/* ================== initialisation ================== */
try { const saved = localStorage.getItem('lastdrop_skin'); if (SKINS[saved]) G.skin = saved; } catch (e) {}
try { const savedQ = localStorage.getItem('lastdrop_quality'); if (RES_LIMITS[savedQ]) G.quality = savedQ; } catch (e) {}
setQuality(G.quality, true); rebuildPlayerModel(); setSkin(G.skin); placeModelForLobby();
applySize(); Sfx.setMuted(false);
requestAnimationFrame(animate);

