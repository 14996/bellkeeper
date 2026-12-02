/* 钟楼旅馆 — main loop, player, interactions and presentation. */

import * as THREE from '../vendor/three.module.js';
import { World } from './world.js';
import { Monster } from './monster.js';
import { AudioEngine } from './audio.js';
import { PuzzleSystem } from './puzzle.js';
import { CONTRACTS, getContract, bestKey } from './content.js';
import { AssetRegistry } from './assets.js';
import { NetSession } from './net.js';
import { createHumanoid, setHumanoidDowned, animateHumanoid, makeHeldItem } from './avatar.js';

const $ = (sel) => document.querySelector(sel);
const debugMode = new URLSearchParams(location.search).has('test');

const audio = new AudioEngine();
const assets = new AssetRegistry();
const net = new NetSession();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 80);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
window.__renderer = renderer;
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.id = 'view';
renderer.domElement.tabIndex = 0;
$('#game').appendChild(renderer.domElement);

const world = new World(scene, audio);
world.installFrameworkModel();
const monster = new Monster(scene, world, audio);
const puzzle = new PuzzleSystem(world);

assets.attach('monster.bellkeeper', monster.group);
assets.attach('player.hands', camera);

// The only shadow-casting light is the flashlight, which follows the camera.
const flashlight = new THREE.SpotLight(0xffd8a8, 0, 22, Math.PI * 0.19, 0.6, 1.5);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.camera.near = 0.2;
flashlight.shadow.camera.far = 18;
flashlight.shadow.bias = -0.0004;
scene.add(flashlight);
const flashTarget = new THREE.Object3D();
scene.add(flashTarget);
flashlight.target = flashTarget;

const dom = {
  game: $('#game'),
  hud: $('#hud'),
  menu: $('#menu'),
  pause: $('#pause'),
  death: $('#death'),
  win: $('#win'),
  journal: $('#journal'),
  reader: $('#reader'),
  keypad: $('#keypad'),
  loading: $('#loading'),
  objective: $('#objectiveText'),
  contractTag: $('#contractTag'),
  codeStrip: $('#codeStrip'),
  codeProgress: $('#codeProgress'),
  clock: $('#clock'),
  threat: $('#threat'),
  threatText: $('#threatText'),
  staminaBar: $('#staminaBar'),
  healthBar: $('#healthBar'),
  backpack: $('#backpack'),
  backpackClose: $('#backpackClose'),
  bagHealth: $('#bagHealth'),
  bagStamina: $('#bagStamina'),
  bagHealthBar: $('#bagHealthBar'),
  bagStaminaBar: $('#bagStaminaBar'),
  bagLog: $('#bagLog'),
  bagTip: $('#bagTip'),
  hotbar: $('#hotbar'),
  hotSlots: Array.from(document.querySelectorAll('#hotbar .hot-slot')),
  downedOverlay: $('#downed'),
  downedTimer: $('#downedTimer'),
  downedBar: $('#downedBar'),
  downedHint: $('#downedHint'),
  downedKicker: $('#downedKicker'),
  downedSuffix: $('#downedSuffix'),
  saveHint: $('#saveHint'),
  saveBtn: $('#saveBtn'),
  volumeRange: $('#volumeRange'),
  volumeValue: $('#volumeValue'),
  muteBtn: $('#muteBtn'),
  giftPrompt: $('#giftPrompt'),
  giftFrom: $('#giftFrom'),
  giftItem: $('#giftItem'),
  failOverlay: $('#failOverlay'),
  failLine: $('#failLine'),
  bagSlots: Array.from(document.querySelectorAll('#backpack .bag-slot')),
  crosshair: $('#crosshair'),
  prompt: $('#prompt'),
  toast: $('#toast'),
  hiding: $('#hiding'),
  danger: $('#danger'),
  contractList: $('#contractList'),
  nightNo: $('#nightNo'),
  nightRoman: $('#nightRoman'),
  nightTitle: $('#nightTitle'),
  nightStory: $('#nightStory'),
  nightStatus: $('#nightStatus'),
  prevNight: $('#prevNight'),
  nextNight: $('#nextNight'),
  keyRack: document.querySelector('.key-rack'),
  bestLine: $('#bestLine'),
  startBtn: $('#startBtn'),
  mpToggle: $('#mpToggle'),
  mpName: $('#mpName'),
  mpStatus: $('#mpStatus'),
  resumeBtn: $('#resumeBtn'),
  menuBtn: $('#menuBtn'),
  restartBtn: $('#restartBtn'),
  retryBtn: $('#retryBtn'),
  againBtn: $('#againBtn'),
  nextBtn: $('#nextBtn'),
  journalClose: $('#journalClose'),
  journalBody: $('#journalBody'),
  readerKicker: $('#readerKicker'),
  readerTitle: $('#readerTitle'),
  readerBody: $('#readerBody'),
  readerClose: $('#readerClose'),
  keypadKicker: $('#keypadKicker'),
  keypadHint: $('#keypadHint'),
  keypadDisplay: $('#keypadDisplay'),
  keypadGrid: $('#keypadGrid'),
  keypadError: $('#keypadError'),
  keypadClose: $('#keypadClose'),
  deathLine: $('#deathLine'),
  deathTitle: $('#deathTitle'),
  killfx: $('#killfx'),
  killfxText: $('#killfxText'),
  winTitle: $('#winTitle'),
  winLine: $('#winLine'),
  winStats: $('#winStats'),
};

const START = { x: 0, z: -1.15, y: 0, yaw: -Math.PI / 2 };
const SAVE_VERSION = 4;
const SAVE_PREFIX = 'bellkeeper.save.v4.';
let saveHintTimer = 0;
let lastLocalSave = null;
const player = {
  pos: new THREE.Vector3(START.x, START.y, START.z),
  yaw: START.yaw,
  pitch: 0,
  eyeH: 1.62,
  crouching: false,
  crouchToggle: false,
  sprinting: false,
  exhausted: false,
  stamina: 1,
  staminaRegenDelay: 0,
  staminaFreeUntil: 0,
  health: 100,
  maxHealth: 100,
  maxStamina: 100,
  vy: 0,
  onGround: true,
  jumping: false,
  inventory: {
    medkit: 0,
    energy: 0,
    fuse: 0,
    note: 0,
  },
  // Two physical pockets.  `inventory` above stays a derived count table so
  // older puzzle checks and the debug API keep working.
  slots: [null, null],
  heldIndex: 0,
  itemLog: [],
  downed: false,
  downTimer: 0,
  reviveProgress: 0,
  reviveBy: null,
  imprisoned: false,
  lockedRoom: null,
  crawl: false,
  downSince: 0,
  moving: false,
  bobPhase: 0,
  bobY: 0,
  bobX: 0,
  stepAccum: 0,
  flashlightOn: true,
  hidden: false,
  hideSpot: null,
  hideWardrobe: null,
  hideRoom: null,
  hideFlashlight: true,
  radius: 0.29,
};

const game = {
  state: 'menu',
  contractIndex: 0,
  contract: null,
  deaths: 0,
  runStart: 0,
  elapsed: 0,
  pointerLocked: false,
  hasLockedOnce: false,
  menuT: 0,
  target: null,
  fps: 60,
  modal: null,
  codeInput: '',
  codeError: '',
  runNumber: 0,
  hurtCooldown: 0,
  hitLog: [],
  fuseInstalled: false,
  killing: false,
  killTimer: 0,
  killKind: 'bell',
  killReason: '',
  onCaught: onMonsterHit,
  mpJoined: false,
  mpNextSync: 0,
  mpError: '',
  mpCount: 1,
  remotePlayers: [],
  failed: false,
  loadPending: false,
  giftPending: null,
  incomingGift: null,
  avoidAutoSave: false,
};

const roomMonsters = [];
const extraMonsters = [];

/* LAN avatars ------------------------------------------------------------- */
const remoteGroup = new THREE.Group();
scene.add(remoteGroup);
const remoteAvatars = new Map();

// The body the player would see if they looked down or at a mirror.  It is
// hidden from the first-person camera's default head position, but the torso,
// arms and legs remain visible at the edge of the view.
const playerAvatar = createHumanoid({ coat: 0x514534, accent: 0x8a6b45 });
playerAvatar.visible = false;
playerAvatar.userData.avatar.head.visible = false;
playerAvatar.userData.avatar.hair.visible = false;
playerAvatar.userData.avatar.cap.visible = false;
scene.add(playerAvatar);

const heldPivot = new THREE.Group();
heldPivot.position.set(0.27, -0.26, -0.52);
heldPivot.rotation.set(-0.12, 0.22, 0.1);
camera.add(heldPivot);
let heldMesh = null;

function makeRemoteAvatar(color) {
  const group = createHumanoid({
    coat: color ? new THREE.Color(color).multiplyScalar(0.55).getHex() : 0x27302c,
    accent: color || 0x8a6b45,
  });
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshStandardMaterial({ color: color || 0xffc785, emissive: color || 0xffc785, emissiveIntensity: 2.2 })
  );
  lamp.position.set(0.14, 1.72, -0.1);
  group.add(lamp);
  const light = new THREE.PointLight(color || 0xffc785, 2.4, 4.2, 2);
  light.position.set(0.14, 1.68, -0.1);
  group.add(light);
  return group;
}

function updateRemotePlayers(players) {
  const seen = new Set();
  for (const p of players || []) {
    if (!p || p.id === net.playerId) continue;
    seen.add(p.id);
    let avatar = remoteAvatars.get(p.id);
    if (!avatar) {
      avatar = makeRemoteAvatar(p.color || '#d9b36c');
      remoteAvatars.set(p.id, avatar);
      remoteGroup.add(avatar);
    }
    const target = avatar.userData;
    if (!target.init) {
      avatar.position.set(p.x, (p.y || 0) + 0.02, p.z);
      target.init = true;
    }
    const beforeX = avatar.position.x;
    const beforeZ = avatar.position.z;
    // Smooth 10 Hz network transforms without adding visible jitter.
    avatar.position.x += (p.x - avatar.position.x) * 0.35;
    avatar.position.y += ((p.y || 0) + 0.02 - avatar.position.y) * 0.35;
    avatar.position.z += (p.z - avatar.position.z) * 0.35;
    avatar.rotation.y = p.yaw || 0;
    const moved = Math.hypot(avatar.position.x - beforeX, avatar.position.z - beforeZ) > 0.002;
    setHumanoidDowned(avatar, !!p.downed);
    animateHumanoid(avatar, {
      moving: moved && !p.downed,
      downed: !!p.downed,
      dt: 0.12,
      crouch: false,
    });
  }
  for (const [id, avatar] of remoteAvatars) {
    if (!seen.has(id)) {
      remoteGroup.remove(avatar);
      remoteAvatars.delete(id);
    }
  }
}

function clearRemotePlayers() {
  for (const avatar of remoteAvatars.values()) remoteGroup.remove(avatar);
  remoteAvatars.clear();
}

function resetCorridorMonsters(contract) {
  for (const m of extraMonsters) scene.remove(m.group);
  extraMonsters.length = 0;
  const count = Math.min(3, 1 + Math.floor(contract.night / 2));
  for (let i = 1; i < count; i += 1) {
    const m = new Monster(scene, world, audio);
    m.configure(contract.monster);
    const room = world.rooms[Math.floor(Math.random() * world.rooms.length)];
    m.reset(room);
    extraMonsters.push(m);
  }
  if (contract.night >= 3) {
    const warden = new Monster(scene, world, audio);
    warden.configure({ awake: true, speed: 0.82, hearing: 1.2 });
    const basementRoom = world.rooms.find((r) => r.y === -4.2) || world.rooms[0];
    warden.reset(basementRoom);
    warden.confine = { minX: -23.6, maxX: 23.6, minZ: -1.9, maxZ: 1.9, minY: -4.2, maxY: -4.2 };
    warden.pos.set(0, -4.2, 0.2);
    warden.floorY = -4.2;
    warden.state = 'patrol';
    warden.group.visible = true;
    warden.visible = true;
    warden.startPatrol();
    warden.isWarden = true;
    extraMonsters.push(warden);
  }
}

const keys = new Set();
const raycaster = new THREE.Raycaster();
raycaster.layers.set(2);
raycaster.far = 2.8;
const screenCenter = new THREE.Vector2(0, 0);

let toastTimer = 0;
let lastFrame = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function showToast(text, ms = 3200) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove('show'), ms);
}

function setHudVisible(v) {
  dom.hud.classList.toggle('hidden', !v);
}

function roomOf(pos) {
  return world.getRoomAt(pos);
}

function roomLabel(room) {
  return room ? `${room.id} ${room.name}` : '走廊';
}

function resetPlayer() {
  player.pos.set(START.x, START.y, START.z);
  player.yaw = START.yaw;
  player.pitch = 0;
  player.eyeH = 1.62;
  player.crouching = false;
  player.crouchToggle = false;
  player.sprinting = false;
  player.exhausted = false;
  player.stamina = 1;
  player.staminaRegenDelay = 0;
  player.staminaFreeUntil = 0;
  player.health = player.maxHealth;
  player.vy = 0;
  player.onGround = true;
  player.jumping = false;
  player.moving = false;
  player.bobPhase = 0;
  player.bobY = 0;
  player.bobX = 0;
  player.stepAccum = 0;
  player.flashlightOn = true;
  player.hidden = false;
  player.hideSpot = null;
  player.hideWardrobe = null;
  player.hideRoom = null;
  player.hideFlashlight = true;
  player.inventory = { medkit: 0, energy: 0, fuse: 0, note: 0 };
  player.slots = [null, null];
  player.heldIndex = 0;
  player.itemLog = [];
  player.downed = false;
  player.downTimer = 0;
  player.reviveProgress = 0;
  player.reviveBy = null;
  player.imprisoned = false;
  player.lockedRoom = null;
  player.crawl = false;
  player.downSince = 0;
  playerAvatar.visible = false;
  if (heldMesh) updateHeldVisual();
  updateHotbar();
  dom.downedOverlay?.classList.add('hidden');
  dom.hiding.classList.remove('active');
  document.body.classList.remove('is-hiding');
  dom.prompt.classList.remove('show');
  dom.crosshair.classList.remove('hot');
}

/* Save / load ------------------------------------------------------------- */

function localSaveKey() {
  return SAVE_PREFIX + (game.contract ? game.contract.id : 'default');
}

function localPlayerId() {
  return game.mpJoined && net.playerId ? net.playerId : 'solo';
}

function showSaveHint(text) {
  if (!dom.saveHint) return;
  dom.saveHint.textContent = text;
  dom.saveHint.classList.add('show');
  clearTimeout(saveHintTimer);
  saveHintTimer = window.setTimeout(() => dom.saveHint.classList.remove('show'), 1800);
}

function playerSaveState(extra = {}) {
  return {
    id: extra.id || localPlayerId(),
    name: extra.name || (net.name || '夜班员'),
    x: +player.pos.x.toFixed(3),
    y: +player.pos.y.toFixed(3),
    z: +player.pos.z.toFixed(3),
    yaw: +player.yaw.toFixed(3),
    pitch: +player.pitch.toFixed(3),
    health: +player.health.toFixed(1),
    stamina: +player.stamina.toFixed(3),
    slots: player.slots.slice(),
    heldIndex: player.heldIndex,
    flashlight: !!player.flashlightOn,
    downed: !!player.downed,
    imprisoned: !!player.imprisoned,
    lockedRoom: player.lockedRoom ? player.lockedRoom.id : null,
    ...extra,
  };
}

function collectSave(label = 'auto') {
  if (!game.contract) return null;
  const players = [playerSaveState()];
  for (const p of game.remotePlayers || []) {
    if (!p || !p.id || p.id === net.playerId) continue;
    players.push({
      id: p.id,
      name: p.name || p.id,
      x: Number(p.x) || 0,
      y: Number(p.y) || 0,
      z: Number(p.z) || 0,
      yaw: Number(p.yaw) || 0,
      health: Number(p.health) || 100,
      downed: !!p.downed,
      imprisoned: !!p.imprisoned,
      lockedRoom: p.lockedRoom || null,
      remote: true,
    });
  }
  return {
    v: SAVE_VERSION,
    label,
    at: Date.now(),
    contract: game.contract.id,
    contractIndex: game.contractIndex,
    elapsed: game.state === 'playing' ? +((performance.now() - game.runStart) / 1000).toFixed(1) : +(game.elapsed || 0).toFixed(1),
    deaths: game.deaths,
    fuseInstalled: !!game.fuseInstalled,
    puzzle: puzzle.serialize(),
    world: {
      doors: world.doors.map((d) => !!d.open),
      exitOpen: !!(world.exitDoor && world.exitDoor.open),
      pickups: world.pickups.map((p) => !!p.active),
      monsterRoom: world.monsterRoom ? world.monsterRoom.id : null,
      lockedRooms: world.rooms.filter((r) => r.lockedFromInside).map((r) => r.id),
    },
    player: playerSaveState(),
    players,
  };
}

function saveGame(kind = 'auto', label = '', silent = false) {
  if (!game.contract || !['playing', 'paused'].includes(game.state)) return false;
  if (game.loadPending || game.avoidAutoSave) return false;
  if (game.giftPending) {
    if (kind === 'manual') showToast('手里的物品还在递交中，等队友回应后再存档。', 2800);
    return false;
  }
  if (player.downed || player.imprisoned) {
    if (kind === 'manual') showToast('倒地状态不能存档。', 2200);
    return false;
  }
  const data = collectSave(label || kind);
  lastLocalSave = data;
  try {
    localStorage.setItem(localSaveKey(), JSON.stringify(data));
  } catch { /* private mode / quota */ }
  if (game.mpJoined) {
    net.saveShared(data).then((res) => {
      if (!res && !silent) showToast('联机存档没送出去，已先保存在本机。', 2600);
    });
  }
  if (kind === 'manual') {
    audio.key();
    showToast('已手动存档。', 2200);
  } else if (!silent) {
    showSaveHint(label ? `已自动存档 · ${label}` : '已自动存档');
  }
  return true;
}

function readLocalSave() {
  try {
    const raw = localStorage.getItem(localSaveKey());
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.v >= 3 ? data : null;
  } catch {
    return null;
  }
}

async function fetchLastSave() {
  if (game.mpJoined) {
    const shared = await net.loadShared();
    if (shared) return shared;
  }
  return readLocalSave() || lastLocalSave;
}

function clearWorldLocks() {
  for (const room of world.rooms) {
    room.lockedFromInside = false;
    if (room.door) room.door.lockedFromInside = false;
  }
}

function applySave(save) {
  if (!save || !save.world) return false;
  game.avoidAutoSave = true;
  try {
    closeModal(true);
    dom.death?.classList.add('hidden');
    dom.win?.classList.add('hidden');
    dom.failOverlay?.classList.add('hidden');
    if (Number.isInteger(save.contractIndex)) {
      game.contractIndex = clamp(save.contractIndex, 0, CONTRACTS.length - 1);
      game.contract = getContract(game.contractIndex);
    }
    if (!game.contract) return false;

    world.resetRun(() => 0.5);
    clearWorldLocks();
    const mr = save.world.monsterRoom ? world.getRoomById(save.world.monsterRoom) : null;
    if (mr) {
      for (const room of world.rooms) room.wardrobe.monsterInside = false;
      mr.wardrobe.monsterInside = true;
      world.monsterRoom = mr;
    }
    const doorStates = Array.isArray(save.world.doors) ? save.world.doors : [];
    world.doors.forEach((door, i) => {
      door.open = !!doorStates[i];
      door.pivot.rotation.y = door.open ? -1.36 : 0;
    });
    if (world.exitDoor) {
      world.exitDoor.open = !!save.world.exitOpen;
      world.exitDoor.pivot.rotation.y = world.exitDoor.open ? -1.36 : 0;
    }
    const pickupStates = Array.isArray(save.world.pickups) ? save.world.pickups : [];
    world.pickups.forEach((pickup, i) => {
      pickup.active = pickupStates[i] !== false;
      pickup.hit.userData.active = pickup.active;
      pickup.group.visible = pickup.active;
    });
    for (const id of save.world.lockedRooms || []) {
      const room = world.getRoomById(id);
      if (room) {
        room.lockedFromInside = true;
        if (room.door) room.door.lockedFromInside = true;
      }
    }

    puzzle.restore(save.puzzle);

    let me = (save.players || []).find((p) => p && p.id === localPlayerId())
      || (save.players || []).find((p) => p && p.name && p.name === net.name)
      || save.player
      || (save.players || [])[0];
    if (me && me.remote) {
      const local = readLocalSave();
      const own = (local?.players || []).find((p) => p && p.id === localPlayerId());
      if (own) me = { ...me, ...own };
    }
    if (!me) return false;
    player.pos.set(Number(me.x) || 0, Number(me.y) || 0, Number(me.z) || 0);
    player.yaw = Number.isFinite(me.yaw) ? me.yaw : START.yaw;
    player.pitch = clamp(Number(me.pitch) || 0, -1.35, 1.35);
    player.health = Math.max(1, Math.min(player.maxHealth, Number(me.health) || 100));
    player.stamina = Math.max(0, Math.min(1, Number(me.stamina) || 1));
    player.slots = Array.isArray(me.slots) ? [me.slots[0] || null, me.slots[1] || null] : [null, null];
    player.heldIndex = me.heldIndex === 1 ? 1 : 0;
    player.flashlightOn = me.flashlight !== false;
    player.hidden = false;
    player.hideSpot = null;
    player.hideRoom = null;
    player.hideWardrobe = null;
    player.downed = false;
    player.imprisoned = false;
    player.lockedRoom = null;
    player.downTimer = 0;
    player.reviveProgress = 0;
    player.reviveBy = null;
    player.crawl = false;
    player.sprinting = false;
    player.crouching = false;
    player.vy = 0;
    player.onGround = true;
    refreshInventoryCounts();
    updateHeldVisual();
    updateHotbar();
    dom.downedOverlay?.classList.add('hidden');
    dom.giftPrompt?.classList.add('hidden');
    game.incomingGift = null;
    game.giftPending = null;

    game.deaths = Number(save.deaths) || 0;
    game.fuseInstalled = !!save.fuseInstalled;
    game.failed = false;
    game.lastFailureAt = Number(net.failureAt) || game.lastFailureAt || 0;
    game.killing = false;
    game.hurtCooldown = 0;
    game.codeInput = '';
    game.codeError = '';
    game.elapsed = Number(save.elapsed) || 0;
    game.runStart = performance.now() - game.elapsed * 1000;
    dom.killfx?.classList.add('hidden');
    document.body.classList.remove('killing');
    game.state = 'playing';

    monster.configure(game.contract.monster);
    monster.reset(world.monsterRoom);
    resetCorridorMonsters(game.contract);
    clearRoomMonsters();
    setupRoomMonsters(game.contract);

    hideAllScreens();
    setHudVisible(true);
    document.body.classList.add('playing');
    updateCodeHud();
    updateDowned(0);
    if (!debugMode) requestPointerLock();
    showToast(`已回到上一个存档 · ${save.label || '自动存档'}`, 3200);
    return true;
  } finally {
    game.loadPending = false;
    game.avoidAutoSave = false;
  }
}

async function loadLastSave() {
  if (game.loadPending) return false;
  game.loadPending = true;
  const save = await fetchLastSave();
  if (!save) {
    game.loadPending = false;
    beginRun(game.contractIndex);
    return false;
  }
  return applySave(save);
}

function allPlayersDown() {
  if (!player.downed && !player.imprisoned) return false;
  if (!game.mpJoined || game.mpCount <= 1) return true;
  const mates = game.remotePlayers || [];
  const expected = Math.max(0, game.mpCount - 1);
  if (mates.length < expected) return false;
  return mates.every((p) => p && (p.downed || p.imprisoned));
}

function checkAllDown() {
  if (game.failed || game.loadPending || game.state !== 'playing') return false;
  if (allPlayersDown()) {
    triggerFailure();
    return true;
  }
  return false;
}

function triggerFailure() {
  if (game.failed || game.loadPending) return;
  game.failed = true;
  game.state = 'failing';
  game.failTimer = 1.6;
  setHudVisible(false);
  dom.prompt.classList.remove('show');
  if (document.pointerLockElement) document.exitPointerLock();
  dom.failOverlay?.classList.remove('hidden');
  if (dom.failLine) dom.failLine.textContent = '全员倒地 · 正在回到上一个自动存档…';
  audio.scare();
  audio.setChase(0);
  net.send('session.event', { kind: 'game.failure' });
  if (net.mode === 'http' && game.mpJoined) {
    game.lastFailureAt = Infinity;
    net.reportFailure().then((at) => {
      if (at) game.lastFailureAt = at;
    });
  }
}

function handleFailureSignal(failureAt) {
  if (!failureAt || !game.mpJoined) return;
  if (game.failed || game.loadPending) return;
  if (failureAt <= (game.lastFailureAt || 0)) return;
  game.lastFailureAt = failureAt;
  game.failed = true;
  game.state = 'failing';
  game.failTimer = 0.45;
  setHudVisible(false);
  dom.prompt.classList.remove('show');
  if (document.pointerLockElement) document.exitPointerLock();
  dom.failOverlay?.classList.remove('hidden');
  if (dom.failLine) dom.failLine.textContent = '队友全灭 · 正在回到上一个自动存档…';
  audio.scare();
  audio.setChase(0);
}

function updateFailing(dt) {
  if (!game.failed) return;
  game.failTimer -= dt;
  if (game.failTimer <= 0 && !game.loadPending) {
    loadLastSave();
  }
}

/* Contract UI ------------------------------------------------------------- */

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

function buildContractCards() {
  dom.contractList.innerHTML = CONTRACTS.map((c, i) => `
    <button class="night-dot${i === game.contractIndex ? ' active' : ''}" data-index="${i}" type="button" aria-label="第 ${c.night} 夜 ${c.title}">
      <span>N·${String(c.night).padStart(2, '0')}</span>
    </button>`).join('');
  dom.contractList.querySelectorAll('.night-dot').forEach((dot) => {
    dot.addEventListener('click', () => selectContract(Number(dot.dataset.index)));
  });
}

function selectContract(index) {
  game.contractIndex = clamp(Number(index) || 0, 0, CONTRACTS.length - 1);
  const c = getContract(game.contractIndex);
  game.contract = c;
  dom.contractList.querySelectorAll('.night-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === game.contractIndex);
  });
  dom.nightNo.textContent = String(c.night).padStart(2, '0');
  dom.nightRoman.textContent = ROMAN[game.contractIndex] || '';
  dom.nightTitle.textContent = c.title;
  dom.nightStory.textContent = c.story;
  dom.nightStatus.textContent = `${c.tag} · ${c.monster.awake ? `它醒着 · 速度 ×${c.monster.speed.toFixed(1)}` : '它还在睡'} · ${c.clueCount} 条记录 · ${c.codeLength} 位密码`;
  dom.contractTag.textContent = `第 ${c.night} 夜 · ${c.title}`;
  if (dom.keyRack) {
    dom.keyRack.querySelectorAll('.rack-board i').forEach((key, i) => {
      key.classList.toggle('active', i === game.contractIndex);
    });
  }
  const best = localStorage.getItem(bestKey(c.id));
  dom.bestLine.textContent = best ? `今夜最佳 ${best}` : '';
}

/* Run lifecycle ----------------------------------------------------------- */

function prepareRun(index) {
  selectContract(index);
  const c = game.contract;
  if (net.mode === 'http' || game.mpJoined) net.leaveHttp();
  clearRemotePlayers();
  game.mpJoined = false;
  game.mpCount = 1;
  game.mpError = '';
  game.failed = false;
  game.loadPending = false;
  game.lastFailureAt = Number(net.failureAt) || 0;
  game.giftPending = null;
  game.incomingGift = null;
  dom.giftPrompt?.classList.add('hidden');
  dom.failOverlay?.classList.add('hidden');
  game.deaths = 0;
  game.elapsed = 0;
  game.codeInput = '';
  game.codeError = '';
  game.hurtCooldown = 0;
  game.hitLog = [];
  game.fuseInstalled = false;
  game.killing = false;
  dom.killfx.classList.add('hidden');
  document.body.classList.remove('killing');
  camera.rotation.z = 0;
  closeModal(true);
  world.resetRun(Math.random);
  puzzle.start(Math.random, c);
  monster.configure(c.monster);
  monster.reset(world.monsterRoom);
  resetCorridorMonsters(c);
  clearRoomMonsters();
  setupRoomMonsters(c);
  resetPlayer();
  updateCodeHud();
  dom.clock.textContent = '02:17';
}

function hideAllScreens() {
  for (const el of [dom.menu, dom.pause, dom.death, dom.win]) el.classList.add('hidden');
}

function beginRun(index = game.contractIndex) {
  audio.init();
  audio.resume();
  hideAllScreens();
  prepareRun(index);
  game.state = 'playing';
  game.runStart = performance.now();
  game.failed = false;
  game.loadPending = false;
  document.body.classList.add('playing');
  setHudVisible(true);
  dom.startBtn.blur();
  saveGame('auto', '开局', true);
  if (!debugMode) requestPointerLock();
  showToast(game.contract.intro, 5200);
  net.send('session.start', {
    contract: game.contract.id,
    codeLength: game.contract.codeLength,
    at: performance.now(),
  });
  if (dom.mpToggle && dom.mpToggle.checked) {
    const name = (dom.mpName.value || '夜班员').trim().slice(0, 12) || '夜班员';
    try { localStorage.setItem('bellkeeper.name', name); } catch { /* private mode */ }
    dom.mpStatus.textContent = '连接中…';
    dom.mpStatus.className = 'mp-status';
    net.joinHttp(name, game.contract.id).then((data) => {
      game.mpJoined = true;
      game.mpCount = data.count || 1;
      game.lastFailureAt = Number(data.failureAt) || 0;
      dom.mpStatus.textContent = `联机 · ${game.mpCount}/4`;
      dom.mpStatus.classList.add('online');
      handleGiftData(data.gifts || net.gifts);
      showToast(`局域网联机已加入：${data.count}/4 人。`, 2600);
      saveGame('auto', '联机开局', true);
    }).catch((err) => {
      game.mpJoined = false;
      game.mpError = err.message || '联机失败';
      dom.mpStatus.textContent = game.mpError;
      dom.mpStatus.classList.add('error');
      showToast(`联机失败：${game.mpError}，已按单机开始。`, 3600);
    });
  } else {
    dom.mpStatus.textContent = '单机';
    dom.mpStatus.className = 'mp-status';
  }
}

function syncAudioUI() {
  if (!dom.volumeRange || !dom.volumeValue || !dom.muteBtn) return;
  const pct = Math.round(audio.volume * 100);
  dom.volumeRange.value = String(pct);
  dom.volumeValue.textContent = `${pct}%`;
  dom.muteBtn.classList.toggle('muted', audio.muted);
  dom.muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
  dom.muteBtn.innerHTML = audio.muted ? '取消静音 <kbd>M</kbd>' : '静音 <kbd>M</kbd>';
}

function setAudioVolume(pct) {
  audio.setVolume(Math.max(0, Math.min(100, Number(pct) || 0)) / 100);
  syncAudioUI();
}

function toggleMute() {
  audio.toggleMute();
  syncAudioUI();
  if (game.state === 'playing') {
    showToast(audio.muted ? '已静音（按 M 恢复）' : '声音已恢复', 1400);
  }
}

function pauseGame() {
  if (game.state !== 'playing' || game.modal) return;
  game.state = 'paused';
  document.body.classList.remove('playing');
  setHudVisible(false);
  syncAudioUI();
  dom.pause.classList.remove('hidden');
  dom.prompt.classList.remove('show');
  setTarget(null);
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (game.state !== 'paused') return;
  game.state = 'playing';
  dom.pause.classList.add('hidden');
  document.body.classList.add('playing');
  setHudVisible(true);
  audio.resume();
  if (!debugMode) requestPointerLock();
}

function returnToMenu() {
  if (!['playing', 'paused', 'dead', 'win'].includes(game.state)) return;
  if (document.pointerLockElement) document.exitPointerLock();
  if (net.mode === 'http' || game.mpJoined) net.leaveHttp();
  clearRemotePlayers();
  game.mpJoined = false;
  game.mpCount = 1;
  game.mpError = '';
  game.killing = false;
  closeModal(true);
  game.state = 'menu';
  hideAllScreens();
  dom.menu.classList.remove('hidden');
  document.body.classList.remove('playing', 'killing');
  dom.killfx.classList.add('hidden');
  setHudVisible(false);
  setTarget(null);
  dom.prompt.classList.remove('show');
  clearRoomMonsters();
  prepareRun(game.contractIndex);
  game.runStart = 0;
  dom.clock.textContent = '02:17';
  audio.resume();
}

function onMonsterHit(reason) {
  if (game.state !== 'playing' || game.hurtCooldown > 0) return;
  if (player.downed || player.imprisoned) return;
  const before = player.health;
  const damage = player.hidden ? 100 : 34;
  game.hitLog.push({ t: +(performance.now() / 1000).toFixed(2), before, damage, hidden: player.hidden, reason: String(reason || '') });
  player.health = Math.max(0, player.health - damage);
  game.hurtCooldown = 1.15;
  player.reviveProgress = 0;
  audio.scare();
  showToast(player.hidden ? '它看见你躲进去了。' : '它撞了你一下。快跑，别停在走廊里。', 2600);
  dom.danger.style.opacity = '0.9';
  if (monster && typeof monster.stagger === 'function') monster.stagger(2.1);
  net.send('session.event', { kind: 'player.hurt', damage, health: player.health });
  if (player.health <= 0) {
    goDown(reason);
  }
}

function goDown(reason = '铜钟响了三下。') {
  if (player.downed || player.imprisoned || game.state !== 'playing') return;
  player.downed = true;
  player.downTimer = 15;
  player.reviveProgress = 0;
  player.reviveBy = null;
  player.reviveHelperHp = null;
  player.health = 0;
  player.downSince = performance.now();
  player.hidden = false;
  player.hideSpot = null;
  player.hideRoom = null;
  player.hideWardrobe = null;
  player.crouching = false;
  player.sprinting = false;
  player.vy = 0;
  player.flashlightOn = false;
  dom.hiding.classList.remove('active');
  dom.crosshair.classList.remove('hot');
  dom.prompt.classList.remove('show');
  dom.downedOverlay?.classList.remove('hidden');
  if (dom.downedKicker) dom.downedKicker.textContent = '你倒下了';
  if (dom.downedSuffix) dom.downedSuffix.textContent = '秒后会被拖走';
  if (dom.downedHint) dom.downedHint.textContent = '趴在地上等待救援 · 可缓慢爬行';
  audio.downed();
  audio.setChase(0);
  showToast('你倒下了。撑住——等同伴来扶你，或者被拖进地下室。', 4200);
  net.send('session.event', { kind: 'player.down', reason, timer: 15 });
  window.setTimeout(checkAllDown, 650);
}

function revivePlayer(silent = false) {
  if (!player.downed && !player.imprisoned) return;
  player.downed = false;
  player.imprisoned = false;
  player.downTimer = 0;
  player.reviveProgress = 0;
  player.reviveBy = null;
  player.reviveHelperHp = null;
  player.lockedRoom = null;
  player.health = Math.max(35, player.health);
  dom.downedOverlay?.classList.add('hidden');
  audio.revived();
  if (!silent) showToast('有人把你扶了起来。', 2600);
  net.send('session.event', { kind: 'player.revived' });
}

function imprisonPlayer() {
  const candidates = world.rooms.filter((room) => room.basement);
  const room = candidates[Math.floor(Math.random() * candidates.length)];
  if (!room) return;
  const spawn = room.group.localToWorld(new THREE.Vector3(0, 0, 1.9));
  player.pos.copy(spawn);
  player.pos.y = room.y;
  player.vy = 0;
  player.onGround = true;
  player.yaw = room.side > 0 ? Math.PI : 0;
  player.pitch = 0;
  player.downed = false;
  player.downTimer = 0;
  player.reviveProgress = 0;

  // Single-player / lone LAN session: there is nobody to open the door from
  // outside.  Still drag the player to the basement, but let them get up so the
  // run is not soft-locked.  With a real teammate the full locked-room rule
  // below applies.
  const hasRescuer = game.mpJoined && game.mpCount > 1;
  if (!hasRescuer) {
    player.imprisoned = false;
    player.lockedRoom = null;
    player.health = 30;
    dom.downedOverlay?.classList.add('hidden');
    showToast(`你被拖进了 ${room.id} ${room.name}，趁它离开挣扎着爬了起来。`, 4200);
    audio.locked();
    net.send('session.event', { kind: 'player.imprisoned', room: room.id, solo: true });
    return;
  }

  player.imprisoned = true;
  player.lockedRoom = room;
  player.health = 28;
  room.lockedFromInside = true;
  if (room.door) room.door.lockedFromInside = true;
  dom.downedOverlay?.classList.remove('hidden');
  if (dom.downedKicker) dom.downedKicker.textContent = '你被锁住了';
  if (dom.downedSuffix) dom.downedSuffix.textContent = room.id;
  if (dom.downedHint) dom.downedHint.textContent = `${room.id} ${room.name} · 门从外面锁着，只能等正常玩家打开`;
  dom.downedTimer.textContent = '锁';
  dom.downedBar.style.transform = 'scaleX(0)';
  audio.locked();
  showToast(`你被拖进了 ${room.id} ${room.name}。门从外面锁上了。`, 4200);
  net.send('session.event', { kind: 'player.imprisoned', room: room.id });
}

function updateDowned(dt) {
  if (player.imprisoned) {
    const room = player.lockedRoom;
    // Once a teammate opens the door the room returns to its normal logic.
    if (!room || !room.lockedFromInside) {
      player.imprisoned = false;
      player.lockedRoom = null;
      dom.downedOverlay?.classList.add('hidden');
      showToast('门开了。你自由了。', 2000);
    }
    return;
  }
  if (!player.downed) return;
  if (checkAllDown()) return;

  player.downTimer = Math.max(0, player.downTimer - dt);
  dom.downedTimer.textContent = player.downTimer.toFixed(1);
  dom.downedBar.style.transform = `scaleX(${clamp(1 - player.downTimer / 15, 0, 1)})`;

  const helpers = (game.remotePlayers || []).filter((p) => p && p.id !== net.playerId && !p.downed);
  let helper = null;
  for (const p of helpers) {
    const d = Math.hypot((p.x || 0) - player.pos.x, (p.z || 0) - player.pos.z);
    if (d < 1.9 && Math.abs((p.y || 0) - player.pos.y) < 1.4) {
      helper = p;
      break;
    }
  }
  if (helper) {
    // If the rescuer is hit (health drops), the revive is interrupted.
    if (player.reviveHelperHp != null && Number.isFinite(helper.health) && helper.health < player.reviveHelperHp - 0.5) {
      player.reviveProgress = 0;
      showToast('扶你的人被打了，救援中断。', 1800);
    }
    player.reviveHelperHp = Number.isFinite(helper.health) ? helper.health : player.reviveHelperHp;
    player.reviveBy = helper.name || helper.id;
    player.reviveProgress = Math.min(3, player.reviveProgress + dt);
    if (dom.downedHint) dom.downedHint.textContent = `${player.reviveBy} 正在扶你 · 3 秒`;
    audio.rescue(player.reviveProgress / 3);
    if (player.reviveProgress >= 3) {
      revivePlayer();
      return;
    }
  } else {
    player.reviveProgress = Math.max(0, player.reviveProgress - dt * 2);
    player.reviveBy = null;
    if (dom.downedHint) dom.downedHint.textContent = '趴在地上等待救援 · 可缓慢爬行';
  }

  if (player.downed && player.downTimer <= 0) imprisonPlayer();
}

function startKillFx(kind, reason) {
  game.killing = true;
  game.killTimer = 1.45;
  game.killKind = kind;
  game.killReason = reason || '铜钟响了三下。';
  const labels = {
    bell: '它从走廊尽头扑了上来',
    lurker: '隔间里的东西站了起来',
    warden: '地下室的东西拖住了你',
  };
  dom.killfxText.textContent = labels[kind] || labels.bell;
  dom.killfx.classList.remove('hidden');
  document.body.classList.add('killing');
  setTarget(null);
  dom.prompt.classList.remove('show');
  dom.crosshair.classList.remove('hot');
  audio.scare();
  if (document.pointerLockElement) document.exitPointerLock();
  net.send('session.event', { kind: 'player.down', source: kind });
}

function finishCaught() {
  game.killing = false;
  dom.killfx.classList.add('hidden');
  document.body.classList.remove('killing');
  if (game.state !== 'playing') return;
  game.state = 'dead';
  game.deaths += 1;
  player.hidden = false;
  player.hideRoom = null;
  player.hideSpot = null;
  player.hideWardrobe = null;
  dom.hiding.classList.remove('active');
  dom.prompt.classList.remove('show');
  dom.crosshair.classList.remove('hot');
  setHudVisible(false);
  document.body.classList.remove('playing');
  const titles = {
    bell: '你被敲钟人抓住了',
    lurker: '你被隔间里的东西抓住了',
    warden: '你被地下室的东西抓住了',
  };
  dom.deathTitle.textContent = titles[game.killKind] || titles.bell;
  dom.deathLine.textContent = game.killReason;
  dom.death.classList.remove('hidden');
  audio.scare();
  net.send('session.end', { result: 'caught', contract: game.contract ? game.contract.id : null });
  if (document.pointerLockElement) document.exitPointerLock();
}

function updateKill(dt) {
  game.killTimer -= dt;
  const shake = Math.max(0, game.killTimer) * 0.085;
  camera.position.x += (Math.random() - 0.5) * shake;
  camera.position.y += (Math.random() - 0.5) * shake * 0.7;
  camera.rotation.z = (Math.random() - 0.5) * shake;
  if (game.killTimer <= 0) finishCaught();
}

function winGame() {
  if (game.state !== 'playing') return;
  game.state = 'win';
  game.elapsed = (performance.now() - game.runStart) / 1000;
  player.hidden = false;
  dom.hiding.classList.remove('active');
  dom.prompt.classList.remove('show');
  setHudVisible(false);
  document.body.classList.remove('playing');
  closeModal(true);

  const c = game.contract;
  const found = puzzle.foundCount();
  const best = localStorage.getItem(bestKey(c.id));
  const timeText = formatTime(game.elapsed);
  if (!best || game.elapsed < parseBest(best)) {
    localStorage.setItem(bestKey(c.id), timeText);
    dom.winLine.textContent = `${c.outro} 今夜也是你的最佳记录。`;
  } else {
    dom.winLine.textContent = c.outro;
  }

  dom.winTitle.textContent = `${c.title} · 通关`;
  dom.winStats.innerHTML = `
    <div>用时<b>${timeText}</b></div>
    <div>线索<b>${found} / ${c.clueCount}</b></div>
    <div>被抓<b>${game.deaths}</b></div>
    <div>密码<b>${puzzle.code}</b></div>`;
  const next = CONTRACTS[game.contractIndex + 1];
  if (next) {
    dom.nextBtn.classList.remove('hidden');
    dom.nextBtn.textContent = `下一夜：${next.title}`;
  } else {
    dom.nextBtn.classList.add('hidden');
  }
  dom.win.classList.remove('hidden');
  audio.win();
  net.send('session.end', {
    result: 'win',
    contract: c.id,
    elapsed: +game.elapsed.toFixed(1),
    found,
  });
  if (document.pointerLockElement) document.exitPointerLock();
}

function parseBest(text) {
  const [m, s] = String(text).split(':').map(Number);
  return (m || 0) * 60 + (s || 0);
}

/* Target / interaction ---------------------------------------------------- */

function setTarget(target) {
  game.target = target;
  const has = !!target;
  dom.crosshair.classList.toggle('hot', has);
  if (has) {
    dom.prompt.innerHTML = `<kbd>E</kbd>${target.label}`;
    dom.prompt.classList.add('show');
  } else {
    dom.prompt.classList.remove('show');
  }
}

function labelFor(data) {
  if (!data) return '';
  if (data.type === 'door') {
    if (data.door.isExit) return '检查前门密码锁';
    if (data.door.lockedFromInside) return '门被从外面锁住了';
    return `${data.door.open ? '关上' : '打开'} ${data.door.label}`;
  }
  if (data.type === 'wardrobe') {
    if (data.wardrobe.monsterInside) return '拉开衣柜';
    return '躲进衣柜';
  }
  if (data.type === 'bedhide') return '躲到床下';
  if (data.type === 'clue') return '阅读值班记录';
  if (data.type === 'legend') return '查看符号对照表';
  if (data.type === 'ledger') return '翻阅登记簿';
  if (data.type === 'item') {
    const names = { medkit: '急救包', energy: '能量饮', fuse: '保险丝', tonic: '补剂' };
    return `拿起 ${names[data.itemType] || '物品'}`;
  }
  if (data.type === 'exitpanel') return '检查前门配电盘';
  return '';
}

function findTarget() {
  if (player.hidden) return { data: { type: 'unhide' }, label: '离开藏身处' };
  camera.updateMatrixWorld();
  raycaster.setFromCamera(screenCenter, camera);
  const hits = raycaster.intersectObjects(world.hitboxes, false);
  for (const hit of hits) {
    if (hit.distance > 2.55) break;
    const obj = hit.object;
    if (!world.isHitboxActive(obj)) continue;
    const data = obj.userData.interact;
    if (!data) continue;
    if (world.occluded(camera.position, hit.point)) continue;
    return { data, label: labelFor(data) };
  }
  return null;
}

function interact() {
  if (game.state !== 'playing') return;
  if (player.downed) {
    showToast('你趴在地上，只能爬行或等待救援。', 1800);
    return;
  }

  if (player.hidden) {
    leaveHide();
    return;
  }

  const target = game.target;
  if (!target) return;
  const data = target.data;

  if (data.type === 'door') {
    const door = data.door;
    if (door.isExit) {
      tryExitDoor();
      return;
    }
    if (door.lockedFromInside) {
      const inside = world.getRoomAt(player.pos) === door.room;
      if (inside) {
        showToast(`门从外面锁住了。${player.lockedRoom ? '只能等外面的人打开。' : ''}`, 2800);
        return;
      }
      // A normal player outside can open it.  This restores the room logic.
      door.lockedFromInside = false;
      if (door.room) door.room.lockedFromInside = false;
      if (player.lockedRoom === door.room) revivePlayer(true);
      world.openDoor(door);
      monster.hear(new THREE.Vector3(door.group.position.x, 0, door.group.position.z), 13, 'door');
      showToast('你从外面打开了锁住的门。', 2200);
      net.requestUnlock(door.room?.id);
      net.send('session.event', { kind: 'room.unlock', room: door.room?.id });
      setTarget(findTarget());
      return;
    }
    if (door.open) {
      world.closeDoor(door);
      monster.hear(new THREE.Vector3(door.group.position.x, 0, door.group.position.z), 9, 'door');
    } else {
      world.openDoor(door);
      monster.hear(new THREE.Vector3(door.group.position.x, 0, door.group.position.z), 13, 'door');
    }
    setTarget(findTarget());
    return;
  }

  if (data.type === 'item') {
    collectPickup(data);
    setTarget(null);
    return;
  }

  if (data.type === 'exitpanel') {
    tryExitDoor();
    return;
  }

  if (data.type === 'clue') {
    openClue(data.clue);
    return;
  }

  if (data.type === 'legend') {
    openLegend();
    return;
  }

  if (data.type === 'wardrobe') {
    const room = data.room;
    if (data.wardrobe.monsterInside) {
      monster.reveal(true);
      audio.scare();
      showToast('衣柜里传来一声铜铃。快跑。', 3000);
      return;
    }
    enterHide(data.wardrobe, room);
    return;
  }

  if (data.type === 'bedhide') {
    enterHide(data.bed, data.room);
    return;
  }

  if (data.type === 'ledger') {
    showToast('登记簿上写着：前门的锁只认数字，密码按符号位次输入。', 5000);
  }
}

function enterHide(spot, room) {
  player.hidden = true;
  player.hideSpot = spot;
  player.hideWardrobe = spot;
  player.hideRoom = room;
  player.hideFlashlight = player.flashlightOn;
  player.flashlightOn = false;
  const p = world.hideWorld(room, spot);
  player.pos.set(p.x, p.y, p.z);
  player.pitch = 0;
  player.yaw = spot.hideYaw;
  dom.hiding.classList.add('active');
  document.body.classList.add('is-hiding');
  dom.hiding.querySelector('.hiding-text').textContent = spot.type === 'bedhide'
    ? '床下 · 屏住呼吸，按 E 爬出'
    : '屏住呼吸 · 按 E 离开';
  dom.prompt.classList.remove('show');
  showToast(spot.type === 'bedhide' ? '你滚进床下。灰尘堵住呼吸，按 E 爬出去。' : '你躲进衣柜。屏住呼吸，按 E 出去。', 2200);
}

function leaveHide() {
  if (!player.hidden) return;
  const room = player.hideRoom;
  const spot = player.hideSpot;
  if (room && spot) {
    const p = world.hideExitWorld(room, spot);
    player.pos.set(p.x, room.y || 0, p.z);
    if (world.collides(player.pos.x, player.pos.z, player.radius, player.pos.y)) {
      const q = room.group.localToWorld(new THREE.Vector3(-2.35, 0, 4.15));
      player.pos.set(q.x, room.y || 0, q.z);
    }
  }
  player.hidden = false;
  player.hideSpot = null;
  player.hideWardrobe = null;
  player.hideRoom = null;
  player.flashlightOn = player.hideFlashlight;
  dom.hiding.classList.remove('active');
  document.body.classList.remove('is-hiding');
  setTarget(findTarget());
  if (spot && spot.type === 'wardrobe') monster.hear(player.pos, 5, 'wardrobe');
}

/* Code puzzle HUD --------------------------------------------------------- */

function updateCodeHud() {
  const c = game.contract || getContract(game.contractIndex);
  const slots = puzzle.slots;
  const found = puzzle.foundCount();
  dom.contractTag.textContent = `第 ${c.night} 夜 · ${c.title}`;
  dom.codeProgress.textContent = `${found} / ${slots.length}`;
  dom.codeStrip.innerHTML = slots.map((s) => `
    <span class="code-cell ${s.found ? 'found' : ''}" title="${s.found ? `第 ${s.position + 1} 位：${s.symbol.name}` : `第 ${s.position + 1} 位：未找到`}">
      ${s.found ? s.symbol.glyph : '?'}
    </span>`).join('');
  if (!game.fuseInstalled) {
    if (player.inventory.fuse > 0) {
      dom.objective.textContent = '保险丝已到手。去一楼正门旁的配电盘，先给门锁通电。';
    } else {
      dom.objective.textContent = '前门没有电。先在地下室找到备用保险丝，再回一楼配电盘。';
    }
  } else if (puzzle.allFound()) {
    dom.objective.textContent = '线索齐了。对照大厅的符号表，去前门输入密码。';
  } else {
    dom.objective.textContent = `在客房墙上找到值班记录（还差 ${slots.length - found} 条），对照大厅符号表打开前门。`;
  }
}

/* Modals ------------------------------------------------------------------ */

const KEYPAD_KEYS = [
  ['1', '1'], ['2', '2'], ['3', '3'],
  ['4', '4'], ['5', '5'], ['6', '6'],
  ['7', '7'], ['8', '8'], ['9', '9'],
  ['⌫', 'del'], ['0', '0'], ['确认', 'ok'],
];

function buildKeypad() {
  dom.keypadGrid.innerHTML = KEYPAD_KEYS.map(([label, value]) => `
    <button type="button" class="keypad-key ${value === 'ok' ? 'wide' : ''}" data-value="${value}">${label}</button>
  `).join('');
  dom.keypadGrid.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => pressKeypad(btn.dataset.value));
  });
}

function openClue(slot) {
  if (!slot) return;
  if (document.pointerLockElement) document.exitPointerLock();
  const wasFound = !!slot.found;
  const read = puzzle.readClue(slot);
  game.modal = 'reader';
  setTarget(null);
  dom.reader.classList.remove('hidden');
  dom.readerKicker.textContent = `ROOM ${slot.room.id} · 值班记录`;
  dom.readerTitle.textContent = `第 ${slot.position + 1} 位 · ${slot.symbol.name}`;
  dom.readerBody.innerHTML = `
    <div class="reader-glyph">${slot.symbol.glyph}</div>
    <p>${slot.symbol.note}</p>
    <p class="reader-quote">“门锁只认数字，不认图形。对照表在大厅。”</p>
    <div class="reader-meta">记录已记入值班日志 · 还差 ${puzzle.slots.length - puzzle.foundCount()} 条</div>`;
  audio.key();
  updateCodeHud();
  net.send('session.event', { kind: 'clue.found', position: read.position, room: read.room.id });
  if (!wasFound) saveGame('auto', `线索 ${read.room.id}`);
}

function openLegend() {
  if (document.pointerLockElement) document.exitPointerLock();
  puzzle.readLegend();
  game.modal = 'reader';
  setTarget(null);
  dom.reader.classList.remove('hidden');
  dom.readerKicker.textContent = 'LOBBY · 符号对照表';
  dom.readerTitle.textContent = '每一个符号，都有一个数字';
  dom.readerBody.innerHTML = `
    <p>大厅墙上钉着一张旧表。图案、名字和数字排成两列，墨迹被烟熏得发黄。</p>
    <div class="reader-legend">
      ${puzzle.legendEntries.map((e) => `
        <div class="jlegend"><span class="jlg">${e.symbol.glyph}</span><span>${e.symbol.name}</span><span class="jld">${e.digit}</span></div>
      `).join('')}
    </div>
    <p class="reader-quote" style="clear:both">“按记录中的位次，从左到右输入。”</p>`;
  showToast('符号对照表已抄进值班日志。', 2600);
  net.send('session.event', { kind: 'legend.read' });
}

function openJournal() {
  if (game.state !== 'playing' || game.modal) return;
  if (document.pointerLockElement) document.exitPointerLock();
  game.modal = 'journal';
  setTarget(null);
  dom.journal.classList.remove('hidden');
  renderJournal();
}

const ITEMS = {
  medkit: { name: '急救包', glyph: '＋', desc: '恢复 35 点生命', effect: '使用后立刻恢复 35 点生命。生命已满时不会消耗。' },
  energy: { name: '能量饮', glyph: '↯', desc: '回满气力 · 10 秒不耗气力', effect: '使用后气力直接回满，并且接下来 10 秒内奔跑、跳跃等动作都不消耗气力。' },
  fuse: { name: '保险丝', glyph: '⌁', desc: '装进一楼配电盘', effect: '拿到一楼前门旁的配电盘处安装，恢复旅馆供电。' },
  tonic: { name: '镇静补剂', glyph: '◐', desc: '压住心跳，恢复少量生命', effect: '使用后恢复 18 点生命，并短暂压住恐慌带来的心跳声。' },
};

function refreshInventoryCounts() {
  const counts = { medkit: 0, energy: 0, fuse: 0, note: 0 };
  for (const slot of player.slots) {
    if (!slot) continue;
    counts[slot] = (counts[slot] || 0) + 1;
  }
  player.inventory = counts;
}

function hasItem(type) {
  return player.slots.includes(type);
}

function addItem(type) {
  const index = player.slots.findIndex((slot) => !slot);
  if (index < 0) return false;
  player.slots[index] = type;
  player.itemLog.push(`拾取：${ITEMS[type]?.name || type}`);
  refreshInventoryCounts();
  updateHeldVisual();
  return true;
}

function removeItem(type, preferIndex = null) {
  let index = preferIndex !== null && player.slots[preferIndex] === type ? preferIndex : player.slots.indexOf(type);
  if (index < 0) return false;
  player.slots[index] = null;
  refreshInventoryCounts();
  updateHeldVisual();
  return true;
}

function heldItemType() {
  return player.slots[player.heldIndex] || null;
}

function updateHeldVisual() {
  if (heldMesh) {
    heldPivot.remove(heldMesh);
    heldMesh.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material && !Array.isArray(node.material)) node.material.dispose();
    });
    heldMesh = null;
  }
  const type = heldItemType();
  if (!type) return;
  heldMesh = makeHeldItem(type);
  heldMesh.position.set(0, 0, 0);
  heldPivot.add(heldMesh);
}

function updateHotbar() {
  for (let i = 0; i < dom.hotSlots.length; i += 1) {
    const el = dom.hotSlots[i];
    const type = player.slots[i];
    const def = type ? ITEMS[type] : null;
    el.classList.toggle('empty', !def);
    el.classList.toggle('selected', player.heldIndex === i);
    const name = el.querySelector('.hot-name');
    if (name) name.textContent = def ? def.name : '空';
    const key = el.querySelector('.hot-key');
    if (key) key.textContent = String(i + 1);
  }
}

function cycleHeld(direction) {
  player.heldIndex = (player.heldIndex + (direction > 0 ? 1 : 1)) % 2;
  updateHeldVisual();
  updateHotbar();
  const type = heldItemType();
  showToast(type ? `手上：${ITEMS[type].name}` : '手上空了。', 1200);
}

function useHeldItem() {
  const type = heldItemType();
  if (!type) {
    showToast('物品栏是空的。', 1200);
    return;
  }
  if (type === 'medkit') {
    if (player.health >= player.maxHealth) {
      showToast('生命已满，留着急救包。', 1600);
      return;
    }
    player.health = Math.min(player.maxHealth, player.health + 35);
    removeItem('medkit', player.heldIndex);
    showToast('你处理了伤口。生命 +35。', 2000);
    audio.heldUse('medkit');
  } else if (type === 'energy') {
    player.stamina = 1;
    player.exhausted = false;
    player.staminaRegenDelay = 0;
    player.staminaFreeUntil = performance.now() + 10000;
    removeItem('energy', player.heldIndex);
    showToast('能量饮下肚，气力回满。10 秒内不消耗气力。', 2600);
    audio.heldUse('energy');
  } else if (type === 'tonic') {
    player.health = Math.min(player.maxHealth, player.health + 18);
    removeItem('tonic', player.heldIndex);
    showToast('补剂压住了心跳。生命 +18。', 2000);
    audio.heldUse('tonic');
  } else if (type === 'fuse') {
    if (game.fuseInstalled) {
      showToast('保险丝已经装好了。', 1600);
    } else {
      showToast('保险丝要装到一楼前门旁的配电盘里。', 2400);
    }
  }
  updateHotbar();
}

/* Co-op gifting ----------------------------------------------------------- */

function giftItemName(type) {
  return ITEMS[type]?.name || type || '物品';
}

function findGiftTarget() {
  const floor = world.floorBaseAt(player.pos.y || 0);
  let best = null;
  let bestDist = 2.6;
  for (const p of game.remotePlayers || []) {
    if (!p || p.id === net.playerId || p.downed || p.imprisoned) continue;
    if (Math.abs((Number(p.y) || 0) - floor) > 1.5) continue;
    const d = Math.hypot((Number(p.x) || 0) - player.pos.x, (Number(p.z) || 0) - player.pos.z);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function restorePendingGiftItem(item) {
  if (!item) return false;
  if (!addItem(item)) {
    showToast(`物品栏满了，${giftItemName(item)}掉在了地上。`, 2600);
    return false;
  }
  updateHotbar();
  return true;
}

function sendHeldGift() {
  if (!game.mpJoined || game.mpCount < 2) {
    showToast('只有联机时才能把东西递给队友。', 2200);
    return;
  }
  if (game.giftPending) {
    showToast('你手上还有一件东西在等队友回应。', 1800);
    return;
  }
  const item = heldItemType();
  if (!item) {
    showToast('手上没有可以递出去的东西。', 1600);
    return;
  }
  const target = findGiftTarget();
  if (!target) {
    showToast('靠近队友一点（2.6 米内，同一层）再按 G。', 2200);
    return;
  }
  const slot = player.heldIndex;
  player.slots[slot] = null;
  refreshInventoryCounts();
  updateHeldVisual();
  updateHotbar();
  game.giftPending = {
    id: null,
    item,
    toId: target.id,
    toName: target.name || target.id,
  };
  showToast(`把 ${giftItemName(item)} 递给 ${game.giftPending.toName}，等对方回应…`, 2600);
  net.requestGift(target.id, item).then((gift) => {
    if (!gift) {
      const pending = game.giftPending;
      game.giftPending = null;
      if (pending) restorePendingGiftItem(pending.item);
      showToast('递送失败，东西还在你手里。', 2200);
      return;
    }
    if (game.giftPending) game.giftPending.id = gift.id;
  }).catch(() => {
    const pending = game.giftPending;
    game.giftPending = null;
    if (pending) restorePendingGiftItem(pending.item);
    showToast('递送失败，东西还在你手里。', 2200);
  });
}

function updateIncomingGift(gifts) {
  const incoming = (gifts?.incoming || []).find((g) => g && g.status === 'pending') || null;
  if (!incoming) {
    game.incomingGift = null;
    dom.giftPrompt?.classList.add('hidden');
    return;
  }
  if (game.incomingGift?.id === incoming.id) return;
  game.incomingGift = incoming;
  if (dom.giftFrom) dom.giftFrom.textContent = incoming.fromName || '队友';
  if (dom.giftItem) dom.giftItem.textContent = giftItemName(incoming.item);
  dom.giftPrompt?.classList.remove('hidden');
  audio.key();
}

function handleGiftData(gifts) {
  if (!gifts) return;
  updateIncomingGift(gifts);
  const pending = game.giftPending;
  if (!pending || !pending.id) return;
  const result = (gifts.outgoing || []).find((g) => g.id === pending.id);
  if (!result || result.status === 'pending') return;
  game.giftPending = null;
  if (result.status === 'accepted') {
    showToast(`${pending.toName} 收下了 ${giftItemName(pending.item)}。`, 2400);
    audio.pickup();
  } else {
    restorePendingGiftItem(pending.item);
    showToast(`${pending.toName} 没有收下 ${giftItemName(pending.item)}，东西回到你手里。`, 2600);
  }
}

function respondToGift(accept) {
  const gift = game.incomingGift;
  if (!gift) return;
  if (accept && player.slots.every(Boolean)) {
    showToast('你的物品栏满了，先用掉一件再接受。', 2200);
    return;
  }
  game.incomingGift = null;
  dom.giftPrompt?.classList.add('hidden');
  net.respondGift(gift.id, accept).then((result) => {
    if (!result) {
      showToast('回应没有送出去，队友的东西还在路上。', 2200);
      return;
    }
    if (!accept) {
      showToast(`你拒绝了 ${giftItemName(gift.item)}。`, 1800);
      return;
    }
    if (!addItem(gift.item)) {
      showToast('物品栏满了，没能接住。', 2200);
      return;
    }
    updateHotbar();
    audio.pickup();
    showToast(`你收下了 ${giftItemName(gift.item)}。`, 2200);
  }).catch(() => {
    showToast('回应失败。', 1800);
  });
}

function openBackpack() {
  if (game.state !== 'playing' || game.modal) return;
  if (document.pointerLockElement) document.exitPointerLock();
  game.modal = 'backpack';
  setTarget(null);
  dom.backpack.classList.remove('hidden');
  renderBackpack();
}

function positionBagTip(event) {
  if (!dom.bagTip) return;
  const pad = 14;
  const rect = dom.bagTip.getBoundingClientRect();
  let left = event.clientX + 16;
  let top = event.clientY + 16;
  if (left + rect.width > window.innerWidth - pad) left = event.clientX - rect.width - 16;
  if (top + rect.height > window.innerHeight - pad) top = window.innerHeight - rect.height - pad;
  dom.bagTip.style.left = `${Math.max(pad, left)}px`;
  dom.bagTip.style.top = `${Math.max(pad, top)}px`;
}

function showBagTip(index, event) {
  if (!dom.bagTip) return;
  const type = player.slots[index];
  if (!type) {
    hideBagTip();
    return;
  }
  const def = ITEMS[type];
  dom.bagTip.innerHTML = `<b>${def.name}</b><span>${def.effect || def.desc}</span><small>滚轮选中后按 R 直接使用</small>`;
  dom.bagTip.classList.remove('hidden');
  positionBagTip(event);
}

function hideBagTip() {
  if (dom.bagTip) dom.bagTip.classList.add('hidden');
}

function renderBackpack() {
  const hp = Math.max(0, Math.round(player.health));
  const st = Math.round(player.stamina * 100);
  dom.bagHealth.textContent = `${hp} / ${player.maxHealth}`;
  dom.bagStamina.textContent = `${st} / ${player.maxStamina}`;
  dom.bagHealthBar.style.transform = `scaleX(${clamp(player.health / player.maxHealth, 0, 1)})`;
  dom.bagStaminaBar.style.transform = `scaleX(${clamp(player.stamina, 0, 1)})`;
  dom.bagSlots.forEach((el, index) => {
    const type = player.slots[index];
    const def = type ? ITEMS[type] : null;
    el.classList.toggle('empty', !def);
    el.classList.toggle('selected', player.heldIndex === index);
    const glyph = el.querySelector('.bag-glyph');
    const name = el.querySelector('b');
    const desc = el.querySelector('small');
    const count = el.querySelector('em');
    if (glyph) glyph.textContent = def ? def.glyph : String(index + 1);
    if (name) name.textContent = def ? def.name : '空槽位';
    if (desc) desc.textContent = def ? def.desc : '拾取物优先进入物品栏';
    if (count) count.textContent = def ? '1' : '0';
  });
  dom.bagLog.textContent = player.itemLog.length
    ? player.itemLog.slice(-4).join(' · ')
    : '背包是空的。房间里也许藏着能用的东西。';
}

function useBackpackItem(item) {
  if (game.modal !== 'backpack') return;
  const slotIndex = typeof item === 'number' ? item : player.slots.indexOf(item);
  const type = typeof item === 'number' ? player.slots[item] : item;
  if (!type) return;
  if (type === 'medkit') {
    if (player.health >= player.maxHealth) {
      showToast('生命已满，留着急救包吧。', 1800);
      return;
    }
    player.health = Math.min(player.maxHealth, player.health + 35);
    removeItem('medkit', slotIndex);
    showToast('你处理了伤口。生命 +35。', 2200);
  } else if (type === 'energy') {
    player.stamina = 1;
    player.exhausted = false;
    player.staminaRegenDelay = 0;
    player.staminaFreeUntil = performance.now() + 10000;
    removeItem('energy', slotIndex);
    showToast('能量饮下肚，气力回满。10 秒内不消耗气力。', 2600);
  } else if (type === 'tonic') {
    player.health = Math.min(player.maxHealth, player.health + 18);
    removeItem('tonic', slotIndex);
    showToast('补剂压住了心跳。生命 +18。', 2200);
  } else if (type === 'fuse') {
    showToast('保险丝要装到一楼前门旁的配电盘里。', 2400);
    return;
  }
  renderBackpack();
  updateHudLive();
  updateHotbar();
}

function renderJournal() {
  const c = game.contract;
  const found = puzzle.foundCount();
  const slots = puzzle.slots.map((s) => `
    <div class="jslot ${s.found ? 'found' : ''}">
      <div class="jg">${s.found ? s.symbol.glyph : '?'}</div>
      <div>
        <div class="jt">${s.found ? `${s.symbol.name} · ${s.symbol.note}` : '尚未找到这条记录'}</div>
        <div class="jpos">第 ${s.position + 1} 位${s.found ? ` · ${s.room.id}` : ''}</div>
      </div>
      <div class="jpos">${s.found ? '已记录' : '—'}</div>
    </div>`).join('');

  const legend = puzzle.legendKnown
    ? `<div class="journal-legend">${puzzle.legendEntries.map((e) => `
        <div class="jlegend"><span class="jlg">${e.symbol.glyph}</span><span>${e.symbol.name}</span><span class="jld">${e.digit}</span></div>`).join('')}</div>`
    : `<div class="journal-tip">你还没有看大厅的符号对照表。没有它，记录上的图案只是图案。</div>`;

  dom.journalBody.innerHTML = `
    <div class="journal-grid">
      <div class="journal-section">
        <h3>今夜契约</h3>
        <div class="journal-copy">
          <b>第 ${c.night} 夜 · ${c.title}</b><br />
          ${c.story}<br /><br />
          门锁：<b>${c.codeLength} 位</b> · 线索：<b>${found} / ${c.clueCount}</b><br />
          ${c.monster.awake ? `威胁：它醒着，巡逻速度 ×${c.monster.speed.toFixed(1)}。` : '威胁：今夜它不会醒。'}
        </div>
        <h3 style="margin-top:22px">记录位次</h3>
        <div class="journal-slots">${slots}</div>
      </div>
      <div class="journal-section">
        <h3>大厅符号表</h3>
        ${legend}
        <div class="journal-tip">
          每一条记录只告诉你“第几位是什么符号”。找到全部记录后，把符号换成数字，按位次输入前门。
        </div>
        <h3 style="margin-top:22px">操作</h3>
        <div class="journal-copy">
          <b>E</b> 阅读 / 开门 / 躲藏<br />
          <b>F</b> 手电筒 · <b>Ctrl / C</b> 蹲下 · <b>Shift</b> 奔跑<br />
          <b>TAB</b> 打开或关闭日志 · <b>ESC</b> 暂停
        </div>
      </div>
    </div>`;
}

function tryExitDoor() {
  if (!game.fuseInstalled) {
    if (hasItem('fuse')) {
      installFuse();
    } else {
      showToast('前门没有电。配电盘里缺一根保险丝，地下室也许有备用的。', 4200);
    }
    return;
  }
  openKeypad();
}

function installFuse() {
  if (!hasItem('fuse')) {
    showToast('配电盘是空的。需要一根保险丝。', 2600);
    return;
  }
  removeItem('fuse');
  game.fuseInstalled = true;
  player.itemLog.push('把保险丝装进了一楼配电盘');
  showToast('保险丝接通。前门密码锁亮了起来。', 3200);
  net.send('session.event', { kind: 'fuse.install' });
  updateCodeHud();
  saveGame('auto', '保险丝已安装');
}

function makeLurker() {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x0b0909, roughness: 0.94 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xb9ad98, roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1111, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 1.32, 7), cloth);
  body.position.y = 0.86;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skin);
  head.position.set(0, 1.64, 0.02);
  head.scale.set(0.9, 1.16, 0.86);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff2416 }));
  eyeL.position.set(-0.065, 1.67, 0.18);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.065;
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.94, 6), dark);
  armL.position.set(-0.31, 1.18, 0.04);
  armL.rotation.z = 0.22;
  const armR = armL.clone();
  armR.position.x = 0.31;
  armR.rotation.z = -0.22;
  g.add(body, head, eyeL, eyeR, armL, armR);
  g.visible = false;
  return g;
}

function clearRoomMonsters() {
  for (const rm of roomMonsters) {
    if (rm.group.parent) rm.group.parent.remove(rm.group);
    if (rm.room) rm.room.roomMonster = null;
  }
  roomMonsters.length = 0;
}

function setupRoomMonsters(contract) {
  const clueRooms = new Set(puzzle.slots.map((s) => s.room.id));
  const floors = new Map();
  for (const room of world.rooms) {
    if (clueRooms.has(room.id) || room.id === 'B01') continue;
    const list = floors.get(room.y) || [];
    list.push(room);
    floors.set(room.y, list);
  }
  const chosen = [];
  for (const list of floors.values()) {
    if (!list.length) continue;
    const room = list[Math.floor(Math.random() * list.length)];
    if (room) chosen.push(room);
  }
  const extra = world.rooms.filter((r) => !clueRooms.has(r.id) && r.id !== 'B01' && !chosen.includes(r));
  const target = Math.min(6, 1 + contract.night);
  while (chosen.length < target && extra.length) {
    chosen.push(extra.splice(Math.floor(Math.random() * extra.length), 1)[0]);
  }
  for (const room of chosen.slice(0, target)) {
    const group = makeLurker();
    group.position.set(0, 0, 5.72);
    group.rotation.y = Math.PI;
    room.group.add(group);
    const rm = { room, group, armed: false, timer: 0, strike: 0, triggered: false, warned: false };
    room.roomMonster = rm;
    roomMonsters.push(rm);
  }
}

function updateRoomMonsters(dt) {
  if (game.killing) return;
  const current = roomOf(player.pos);
  for (const rm of roomMonsters) {
    if (rm.strike > 0) {
      rm.strike -= dt;
      if (rm.strike <= 0) {
        const stillInside = roomOf(player.pos) === rm.room && !player.hidden;
        if (stillInside) {
          goDown('隔间里的东西抓住了你。');
        } else {
          rm.group.visible = false;
          rm.armed = false;
          rm.triggered = false;
          rm.timer = 0;
        }
      }
      continue;
    }
    if (rm.triggered) continue;
    if (current !== rm.room || player.hidden) {
      rm.timer = Math.max(0, rm.timer - dt * 2.4);
      if (rm.timer <= 0) rm.group.visible = false;
      continue;
    }
    const local = rm.room.group.worldToLocal(player.pos.clone());
    const penetrating = local.z > 4.55 && local.z < 8.95 && Math.abs(local.x) < 4.0;
    if (!penetrating) {
      rm.timer = Math.max(0, rm.timer - dt * 2.4);
      if (rm.timer <= 0) rm.group.visible = false;
      continue;
    }
    rm.timer += dt;
    if (!rm.warned && rm.timer > 0.12) {
      rm.warned = true;
      rm.group.visible = true;
      audio.bell(0.07);
      audio.growl();
      showToast('隔间里有东西动了一下。离开这里。', 2200);
    }
    if (rm.timer > 0.95) {
      rm.triggered = true;
      rm.group.visible = true;
      rm.strike = 0.82;
      rm.group.position.set(local.x > 0 ? -0.4 : 0.4, 0, 5.35);
      audio.scare();
      showToast('它从隔间里站起来了。快跑！', 1800);
    }
  }
}

function collectPickup(data) {
  const pickup = data.pickup;
  if (!pickup) return;
  if (!addItem(pickup.type)) {
    audio.inventoryFull();
    showToast('物品栏只有两格，先用掉或放下手里的东西。', 2400);
    return;
  }
  if (!world.takePickup(pickup)) return;
  const names = { medkit: '急救包', energy: '能量饮', fuse: '保险丝', tonic: '补剂' };
  player.itemLog[player.itemLog.length - 1] = `拾取：${names[pickup.type] || pickup.type}（${pickup.room.id}）`;
  const hints = {
    medkit: '滚轮选中后按 R 使用，恢复生命。',
    energy: '滚轮选中后按 R 使用，恢复气力。',
    fuse: '去一楼前门旁，把保险丝装进配电盘。',
    tonic: '滚轮选中后按 R 使用。',
  };
  audio.pickup();
  showToast(`拿到 ${names[pickup.type] || pickup.type}。${hints[pickup.type] || ''}`, 3000);
  updateHotbar();
  net.send('session.event', { kind: 'item.pickup', item: pickup.type, room: pickup.room.id });
  updateCodeHud();
  saveGame('auto', `拾取 ${names[pickup.type] || pickup.type}`);
}

function openKeypad() {
  if (document.pointerLockElement) document.exitPointerLock();
  game.modal = 'keypad';
  game.codeInput = '';
  dom.keypadKicker.textContent = `FRONT DOOR · ${puzzle.slots.length} LOCKS`;
  game.codeError = '';
  setTarget(null);
  dom.keypad.classList.remove('hidden');
  const remaining = puzzle.slots.length - puzzle.foundCount();
  dom.keypadHint.textContent = remaining > 0
    ? `你还差 ${remaining} 条值班记录。也可以试着猜，但锁舌会响。`
    : '记录齐了。对照符号表，把数字按位次输入。';
  renderKeypad();
}

function renderKeypad() {
  const c = game.contract;
  const len = puzzle.slots.length;
  const chars = game.codeInput.split('');
  dom.keypadDisplay.classList.toggle('empty', chars.length === 0);
  dom.keypadDisplay.textContent = chars.length ? chars.join(' ') : `${len} 位数字`;
  dom.keypadError.textContent = game.codeError;
  dom.keypadDisplay.classList.toggle('error', !!game.codeError);
}

function pressKeypad(value) {
  if (game.modal !== 'keypad') return;
  const len = puzzle.slots.length;
  if (value === 'del') {
    game.codeInput = game.codeInput.slice(0, -1);
    game.codeError = '';
  } else if (value === 'ok') {
    submitCode();
    return;
  } else if (/^\d$/.test(value)) {
    if (game.codeInput.length < len) game.codeInput += value;
    game.codeError = '';
  }
  renderKeypad();
}

function submitCode() {
  if (game.codeInput.length !== puzzle.slots.length) {
    game.codeError = `需要 ${puzzle.slots.length} 位数字。`;
    renderKeypad();
    return;
  }
  if (puzzle.check(game.codeInput)) {
    world.openDoor(world.exitDoor);
    closeModal(true);
    winGame();
    return;
  }
  game.codeError = '锁舌弹了回去。走廊里传来一声很轻的铃。';
  game.codeInput = '';
  renderKeypad();
  audio.door(false);
  monster.hear(new THREE.Vector3(world.exitDoor.group.position.x, 0, world.exitDoor.group.position.z), 26, 'keypad');
}

function closeModal(silent = false) {
  if (!game.modal) return;
  game.modal = null;
  dom.journal.classList.add('hidden');
  dom.backpack.classList.add('hidden');
  dom.reader.classList.add('hidden');
  dom.keypad.classList.add('hidden');
  hideBagTip();
  if (game.state === 'playing') setTarget(findTarget());
  if (!silent) {
    audio.tone(240, 'sine', 0.06, 0.02);
    if (game.hasLockedOnce) requestPointerLock();
  }
}

/* Movement / camera ------------------------------------------------------- */

function moveWithCollision(dx, dz) {
  const r = player.radius;
  if (dx !== 0) {
    const nx = player.pos.x + dx;
    if (!world.collides(nx, player.pos.z, r, player.pos.y)) player.pos.x = nx;
  }
  if (dz !== 0) {
    const nz = player.pos.z + dz;
    if (!world.collides(player.pos.x, nz, r, player.pos.y)) player.pos.z = nz;
  }
  player.pos.x = clamp(player.pos.x, -28.85, 28.85);
  player.pos.z = clamp(player.pos.z, -17.95, 17.95);
}

function updateMovement(dt) {
  if (player.hidden) {
    player.moving = false;
    player.crouching = false;
    player.sprinting = false;
    player.staminaRegenDelay = 0;
    // 藏起来时也能快速回气：从空到满不超过三秒。
    player.stamina = Math.min(1, player.stamina + dt * 1.5);
    return;
  }

  let ix = 0;
  let iz = 0;
  if (keys.has('KeyW')) iz += 1;
  if (keys.has('KeyS')) iz -= 1;
  if (keys.has('KeyD')) ix += 1;
  if (keys.has('KeyA')) ix -= 1;
  const len = Math.hypot(ix, iz);
  if (len > 0) {
    ix /= len;
    iz /= len;
  }

  const crouchWanted = !player.downed && (keys.has('ControlLeft') || keys.has('ControlRight') || player.crouchToggle);
  player.crouching = crouchWanted;

  // The shift key is sampled continuously; releasing it for even one tick
  // starts the one-second recovery delay.
  const sprintWanted = !player.downed && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && len > 0 && !player.crouching;
  let canSprint = sprintWanted && !player.exhausted && player.stamina > 0.015;
  if (!canSprint && sprintWanted && player.stamina <= 0.02) {
    player.exhausted = true;
  }

  // 能量饮：10 秒内气力锁定为满，任何动作都不消耗。
  const staminaFree = performance.now() < (player.staminaFreeUntil || 0);
  if (staminaFree) {
    player.stamina = 1;
    player.exhausted = false;
    player.staminaRegenDelay = 0;
  }

  if (canSprint && !staminaFree) {
    // Longer sprint window: 0.175/s emptied in ~5.7s, 0.115/s lasts ~8.7s.
    player.stamina = Math.max(0, player.stamina - dt * 0.115);
    player.staminaRegenDelay = 0.18;
    if (player.stamina <= 0.001) {
      player.stamina = 0;
      player.exhausted = true;
      canSprint = false;
    }
  } else if (!staminaFree && player.stamina < 1) {
    if (player.staminaRegenDelay > 0) {
      player.staminaRegenDelay = Math.max(0, player.staminaRegenDelay - dt);
    } else {
      // 正常状态回得更快；力竭时稍慢，但也能较快回满。
      player.stamina = Math.min(1, player.stamina + dt * (player.exhausted ? 0.84 : 1.15));
    }
  }
  if (player.stamina >= 0.999) {
    player.stamina = 1;
    player.exhausted = false;
    player.staminaRegenDelay = 0;
  }
  player.sprinting = canSprint;

  const walkSpeed = 2.7;
  let speed = walkSpeed;
  if (player.downed) speed = walkSpeed * 0.2;
  else if (player.imprisoned) speed = 1.5;
  else if (player.crouching) speed = 1.45;
  // 1.75 -> 2.275: another +30% on top of the previous sprint speed.
  else if (player.sprinting) speed = walkSpeed * 2.275;
  else if (player.exhausted) speed = walkSpeed * 0.5;

  const forwardX = -Math.sin(player.yaw);
  const forwardZ = -Math.cos(player.yaw);
  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);

  const dx = (forwardX * iz + rightX * ix) * speed * dt;
  const dz = (forwardZ * iz + rightZ * ix) * speed * dt;
  const beforeX = player.pos.x;
  const beforeZ = player.pos.z;
  moveWithCollision(dx, dz);
  monster.blockPlayer(player);
  for (const m of extraMonsters) m.blockPlayer(player);
  const moved = Math.hypot(player.pos.x - beforeX, player.pos.z - beforeZ);
  player.moving = moved > 0.0004;

  // Jump / gravity.  The support height can be a floor, a bed, a stair step
  // or another solid piece of furniture.
  if (player.jumping && player.onGround && !player.downed) {
    player.vy = 4.7;
    player.onGround = false;
    player.jumping = false;
  }
  player.vy -= 12.5 * dt;
  player.pos.y += player.vy * dt;
  const support = world.groundHeightAt(player.pos.x, player.pos.z, player.pos.y + 0.12);
  if (player.pos.y <= support && player.vy <= 0) {
    player.pos.y = support;
    player.vy = 0;
    player.onGround = true;
  } else if (support > player.pos.y && support - player.pos.y < 0.5 && player.vy <= 0) {
    player.pos.y = support;
    player.vy = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }
  if (player.pos.y < -6) {
    // Fell through an open stairwell: return to the foyer instead of only
    // resetting Y over the same void, which caused an endless fall loop.
    player.pos.set(START.x, START.y, START.z);
    player.vy = 0;
    player.onGround = true;
  }
  player.jumping = false;

  if (player.moving) {
    player.stepAccum += moved;
    const stride = player.sprinting ? 0.44 : player.crouching ? 0.8 : 0.62;
    if (player.stepAccum >= stride) {
      player.stepAccum = 0;
      if (player.downed) audio.crawl();
      else audio.step(player.sprinting);
      monster.hear(player.pos, player.sprinting ? 10.5 : player.crouching ? 2.3 : 4.9, 'step');
    }
    player.bobPhase += moved * (player.sprinting ? 0.98 : player.crouching ? 1.02 : 0.82);
  }
}

function updateCamera(dt) {
  if (player.hidden && player.hideRoom && player.hideSpot) {
    const p = world.hideWorld(player.hideRoom, player.hideSpot);
    camera.position.set(p.x, p.y, p.z);
    camera.rotation.set(player.pitch, player.hideSpot.hideYaw, 0);
    return;
  }
  const eyeTarget = player.downed ? 0.42 : player.crouching ? 1.03 : 1.62;
  player.eyeH += (eyeTarget - player.eyeH) * (1 - Math.exp(-dt * 11));

  // 步态起伏：降低频率和幅度，并用指数平滑吸收采样抖动。
  const bobAmpY = player.downed ? 0.003 : player.sprinting ? 0.016 : player.crouching ? 0.008 : 0.012;
  const bobAmpX = player.downed ? 0.002 : player.sprinting ? 0.006 : player.crouching ? 0.003 : 0.0045;
  const targetY = player.moving ? Math.sin(player.bobPhase * Math.PI * 2) * bobAmpY : 0;
  const targetX = player.moving ? Math.cos(player.bobPhase * Math.PI * 2) * bobAmpX : 0;
  const bobEase = 1 - Math.exp(-dt * 10);
  player.bobY += (targetY - player.bobY) * bobEase;
  player.bobX += (targetX - player.bobX) * bobEase;

  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);
  camera.position.set(
    player.pos.x + rightX * player.bobX,
    player.pos.y + player.eyeH + player.bobY,
    player.pos.z + rightZ * player.bobX
  );
  camera.rotation.set(player.pitch, player.yaw, 0);
}

function updatePlayerAvatar(dt) {
  const inWorld = game.state === 'playing';
  // 第一人称时不要让自己的身体挡住镜头；倒地后才把身体摊在地上展示。
  playerAvatar.visible = inWorld && player.downed;
  if (!playerAvatar.visible) return;
  playerAvatar.position.copy(player.pos);
  playerAvatar.rotation.y = player.yaw;
  animateHumanoid(playerAvatar, {
    moving: player.moving && !player.hidden,
    sprinting: player.sprinting,
    crouch: player.crouching,
    downed: player.downed,
    dt,
  });
}

const flashDir = new THREE.Vector3();
function updateFlashlight(dt) {
  camera.getWorldDirection(flashDir);
  flashlight.position.copy(camera.position);
  flashlight.position.y -= 0.04;
  flashTarget.position.copy(camera.position).addScaledVector(flashDir, 10);
  const c = game.contract;
  const wanted = game.state === 'playing' && player.flashlightOn && !player.hidden && !game.modal
    ? (c ? c.flashlight : 42)
    : 0;
  flashlight.intensity += (wanted - flashlight.intensity) * Math.min(1, dt * 14);
}

function updateDanger() {
  let danger = 0;
  if (game.state === 'playing') {
    danger = monster.getDanger(player);
    if (monster.state === 'chase') danger = Math.max(danger, 0.9);
    for (const m of extraMonsters) {
      danger = Math.max(danger, m.getDanger(player));
      if (m.state === 'chase') danger = Math.max(danger, 0.9);
    }
  }
  dom.danger.style.opacity = String(clamp(danger * 0.72, 0, 0.82));
  return danger;
}

function updateThreat() {
  const all = [monster, ...extraMonsters];
  const chasing = all.find((m) => m.state === 'chase');
  const searching = all.find((m) => m.state === 'search' || m.state === 'investigate');
  const patrolling = all.find((m) => m.state === 'patrol' || m.state === 'emerge');
  let text = '铜钟安静';
  if (!all.some((m) => m.awake)) text = '今夜它不会醒';
  else if (chasing) text = '它就在你身后';
  else if (searching) text = '它在找你';
  else if (patrolling) text = '走廊里有脚步';
  else if (all.some((m) => m.state === 'dormant')) text = '它还藏在某间客房';
  dom.threatText.textContent = text;
  dom.threat.classList.toggle('hot', !!chasing || !!searching || (all.some((m) => m.awake && m.getDanger(player) > 0.6)));
}

function updateClock() {
  if (game.state !== 'playing') return;
  const mins = 137 + Math.floor((performance.now() - game.runStart) / 1000 / 28);
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  dom.clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function updateHudLive() {
  dom.staminaBar.style.transform = `scaleX(${clamp(player.stamina, 0, 1).toFixed(3)})`;
  dom.staminaBar.style.background = player.exhausted ? 'var(--red-bright)' : '';
  dom.healthBar.style.transform = `scaleX(${clamp(player.health / player.maxHealth, 0, 1).toFixed(3)})`;
  updateClock();
}

function applyRemoteUnlocks(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  for (const id of ids) {
    const room = world.rooms.find((r) => r.id === id);
    if (!room) continue;
    if (room.lockedFromInside || (room.door && room.door.lockedFromInside)) {
      room.lockedFromInside = false;
      if (room.door) {
        room.door.lockedFromInside = false;
        if (!room.door.open) world.openDoor(room.door);
      }
      if (player.lockedRoom === room) revivePlayer(true);
    }
  }
}

function updateMultiplayer() {
  if (!game.mpJoined) return;
  const now = performance.now();
  if (now < game.mpNextSync) return;
  game.mpNextSync = now + 120;
  net.syncHttp({
    x: +player.pos.x.toFixed(2),
    y: +player.pos.y.toFixed(2),
    z: +player.pos.z.toFixed(2),
    yaw: +player.yaw.toFixed(2),
    hidden: player.hidden,
    health: player.health,
    downed: player.downed,
    imprisoned: player.imprisoned,
    lockedRoom: player.lockedRoom ? player.lockedRoom.id : null,
    floor: world.floorBaseAt(player.pos.y || 0),
  }).then((data) => {
    if (!data) return;
    game.mpCount = data.count || 1;
    game.remotePlayers = data.players || [];
    applyRemoteUnlocks(data.unlockedRooms || net.unlockedRooms);
    handleFailureSignal(data.failureAt || net.failureAt);
    handleGiftData(data.gifts || net.gifts);
    updateRemotePlayers(data.players);
    checkAllDown();
    if (dom.mpStatus && game.state === 'playing') {
      dom.mpStatus.textContent = `联机 · ${game.mpCount}/4`;
      dom.mpStatus.className = 'mp-status online';
    }
  }).catch(() => {
    game.mpJoined = false;
    if (dom.mpStatus) {
      dom.mpStatus.textContent = '联机断开';
      dom.mpStatus.className = 'mp-status error';
    }
  });
}

function updatePlaying(dt) {
  game.hurtCooldown = Math.max(0, game.hurtCooldown - dt);
  updateDowned(dt);
  updateMovement(dt);
  setTarget(findTarget());
  updateCamera(dt);
  updatePlayerAvatar(dt);
  updateFlashlight(dt);
  world.update(dt);
  monster.update(dt, player, game);
  for (const m of extraMonsters) m.update(dt, player, game);
  updateRoomMonsters(dt);
  const danger = updateDanger();
  const chasing = monster.state === 'chase' || extraMonsters.some((m) => m.state === 'chase');
  if (chasing && !game.chaseAudio) audio.chaseStart();
  game.chaseAudio = chasing;
  audio.setChase(chasing ? 1 : 0);
  audio.update(dt, danger);
  updateHudLive();
  updateThreat();
  updateMultiplayer();
}

function updateModal(dt) {
  updateFlashlight(dt);
  world.update(dt);
  updateDanger();
  audio.update(dt, 0);
}

function updateMenu(dt) {
  game.menuT += dt;
  camera.position.set(0, 1.74, -1.15);
  camera.rotation.set(-0.01, -Math.PI / 2 + Math.sin(game.menuT * 0.11) * 0.09, 0);
  updateFlashlight(dt);
  world.update(dt);
}

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(0.05, rawDt);
  fpsAccum += rawDt;
  fpsFrames += 1;
  if (fpsAccum >= 0.6) {
    game.fps = Math.round(fpsFrames / fpsAccum);
    fpsAccum = 0;
    fpsFrames = 0;
  }

  if (game.killing) {
    updateKill(dt);
  } else if (game.state === 'failing') {
    updateFailing(dt);
  } else if (game.state === 'playing') {
    if (game.modal) updateModal(dt);
    else updatePlaying(dt);
  } else if (game.state === 'menu') {
    updateMenu(dt);
  } else {
    world.update(dt);
    updateFlashlight(dt);
  }

  renderer.render(scene, camera);
}

function requestPointerLock() {
  try {
    const el = renderer.domElement;
    const p = el.requestPointerLock && el.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* ignored */ }
}

/* Debug / integration API ------------------------------------------------- */

function getSnapshot() {
  const r = roomOf(player.pos);
  const mr = roomOf(monster.pos);
  const c = game.contract || getContract(game.contractIndex);
  return {
    state: game.state,
    contract: c.id,
    contractTitle: c.title,
    codeLength: puzzle.slots.length,
    code: puzzle.code,
    found: puzzle.foundCount(),
    slots: puzzle.slots.map((s) => ({ pos: s.position + 1, glyph: s.symbol.glyph, room: s.room.id, found: s.found })),
    legendKnown: puzzle.legendKnown,
    modal: game.modal,
    codeInput: game.codeInput,
    deaths: game.deaths,
    fps: game.fps,
    monsterCount: 1 + extraMonsters.length,
    hitLog: game.hitLog.slice(-5),
    player: {
      x: +player.pos.x.toFixed(2),
      y: +player.pos.y.toFixed(2),
      z: +player.pos.z.toFixed(2),
      yaw: +player.yaw.toFixed(2),
      room: r ? `${r.id} ${r.name}` : '走廊',
      hidden: player.hidden,
      crouching: player.crouching,
      sprinting: player.sprinting,
      flashlight: player.flashlightOn,
      health: Math.round(player.health),
      stamina: +player.stamina.toFixed(2),
      exhausted: player.exhausted,
      inventory: { ...player.inventory },
      fuseInstalled: game.fuseInstalled,
    },
    target: game.target ? game.target.label : null,
    monster: {
      state: monster.state,
      awake: monster.awake,
      x: +monster.pos.x.toFixed(2),
      z: +monster.pos.z.toFixed(2),
      room: mr ? `${mr.id} ${mr.name}` : '走廊',
      danger: +monster.getDanger(player).toFixed(2),
    },
    monsterRoom: world.monsterRoom ? world.monsterRoom.id : null,
    elapsed: game.state === 'playing' ? +((performance.now() - game.runStart) / 1000).toFixed(1) : 0,
  };
}

window.BELLKEEPER = {
  audio,
  start(index = game.contractIndex) { beginRun(index); },
  restart() { beginRun(game.contractIndex); },
  selectContract,
  pause: pauseGame,
  resume: resumeGame,
  returnToMenu,
  snapshot: getSnapshot,
  openJournal,
  openBackpack,
  useBackpackItem,
  interact,
  closeModal,
  teleport(x, z, yaw = player.yaw, y = 0) {
    player.pos.set(x, y, z);
    player.yaw = yaw;
    player.pitch = 0;
    player.vy = 0;
    player.onGround = true;
  },
  look(yaw, pitch = 0) {
    player.yaw = yaw;
    player.pitch = clamp(pitch, -1.35, 1.35);
  },
  readAllClues() {
    for (const slot of puzzle.slots) puzzle.readClue(slot);
    updateCodeHud();
    return puzzle.state();
  },
  readClue(index = 0) { openClue(puzzle.slots[index]); },
  readLegend() { return puzzle.readLegend(); },
  enterCode(code) {
    if (game.state !== 'playing') return false;
    openKeypad();
    game.codeInput = String(code || '').slice(0, puzzle.slots.length);
    renderKeypad();
    return true;
  },
  submitCode,
  win() {
    if (game.state !== 'playing') beginRun(game.contractIndex);
    for (const slot of puzzle.slots) puzzle.readClue(slot);
    world.openDoor(world.exitDoor);
    winGame();
  },
  kill() { goDown('调试：铜钟响了。'); },
  revive() { revivePlayer(true); },
  save(kind = 'manual', label = '调试存档') { return saveGame(kind, label); },
  load() { return loadLastSave(); },
  gift() { sendHeldGift(); },
  respondGift(accept = true) { respondToGift(accept); },
  triggerFailure() { triggerFailure(); },
  signalFailure(at = Date.now()) { handleFailureSignal(at); },
  pickup(type = null) {
    const target = world.pickups.find((p) => p.active && (!type || p.type === type));
    if (!target) return false;
    collectPickup({ pickup: target });
    return true;
  },
  give(type, slot = null) {
    if (slot === 0 || slot === 1) player.slots[slot] = type || null;
    else if (!addItem(type)) return false;
    refreshInventoryCounts();
    updateHeldVisual();
    updateHotbar();
    return true;
  },
  fullInventory() {
    player.slots = ['medkit', 'energy'];
    refreshInventoryCounts();
    updateHeldVisual();
    updateHotbar();
  },
  revealMonster() { monster.reveal(true, true); },
  setMonsterAwake(v) { monster.awake = !!v; },
  setMonsterState(state) { monster.state = state; },
  world,
  monster,
  extraMonsters,
  roomMonsters,
  player,
  game,
  puzzle,
  assets,
  net,
};

/* Input ------------------------------------------------------------------- */

function handleMenuKey(e) {
  if (e.code === 'Enter') {
    e.preventDefault();
    beginRun();
    return;
  }
  if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    e.preventDefault();
    const dir = e.code === 'ArrowRight' ? 1 : -1;
    selectContract((game.contractIndex + dir + CONTRACTS.length) % CONTRACTS.length);
  }
}

function handleKeypadKey(e) {
  const digit = /^Digit(\d)$/.exec(e.code) || /^Numpad(\d)$/.exec(e.code);
  if (digit) {
    e.preventDefault();
    pressKeypad(digit[1]);
  } else if (e.code === 'Backspace') {
    e.preventDefault();
    pressKeypad('del');
  } else if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    pressKeypad('ok');
  } else if (e.code === 'Escape') {
    e.preventDefault();
    closeModal();
  }
}

document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);

  if (game.state === 'menu') {
    handleMenuKey(e);
    return;
  }

  if ((e.code === 'F6' || (e.ctrlKey && e.code === 'KeyS')) && (game.state === 'playing' || game.state === 'paused')) {
    e.preventDefault();
    saveGame('manual', '手动存档');
    return;
  }

  if (e.code === 'KeyM' && (game.state === 'playing' || game.state === 'paused')) {
    e.preventDefault();
    toggleMute();
    return;
  }

  if (game.state === 'playing' && !game.modal && game.incomingGift
    && (e.code === 'KeyY' || e.code === 'KeyN')) {
    e.preventDefault();
    respondToGift(e.code === 'KeyY');
    return;
  }

  if (game.state === 'playing' && game.modal) {
    if (game.modal === 'keypad') handleKeypadKey(e);
    else if (game.modal === 'reader') {
      if (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Enter') {
        e.preventDefault();
        closeModal();
      }
    } else if (game.modal === 'journal') {
      if (e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    } else if (game.modal === 'backpack') {
      if (e.code === 'KeyB' || e.code === 'Tab' || e.code === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    }
    return;
  }

  if (e.code === 'Escape') {
    if (game.state === 'playing') {
      e.preventDefault();
      pauseGame();
    } else if (game.state === 'paused') {
      e.preventDefault();
      resumeGame();
    }
    return;
  }

  if (game.state !== 'playing') return;

  // 躲在床下/柜子里时只保留“按 E 离开”，其他快捷键一律不响应。
  if (player.hidden) {
    if (e.code === 'KeyE') {
      e.preventDefault();
      interact();
    }
    return;
  }

  if (e.code === 'Tab') {
    e.preventDefault();
    openJournal();
  } else if (e.code === 'KeyB') {
    e.preventDefault();
    openBackpack();
  } else if (e.code === 'KeyG') {
    e.preventDefault();
    sendHeldGift();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (!player.hidden && !player.downed && player.onGround) {
      player.vy = 4.7;
      player.onGround = false;
      player.pos.y += 0.02;
    }
    player.jumping = true;
  } else if (e.code === 'KeyE') {
    e.preventDefault();
    interact();
  } else if (e.code === 'KeyF') {
    if (!player.hidden && !player.downed) {
      player.flashlightOn = !player.flashlightOn;
      showToast(player.flashlightOn ? '手电筒打开' : '手电筒关掉', 1000);
    }
  } else if (e.code === 'KeyC') {
    if (player.downed) return;
    player.crouchToggle = !player.crouchToggle;
    showToast(player.crouchToggle ? '蹲下' : '站起', 900);
  } else if (e.code === 'KeyR') {
    e.preventDefault();
    if (debugMode && e.shiftKey) beginRun(game.contractIndex);
    else useHeldItem();
  }
});

document.addEventListener('keyup', (e) => keys.delete(e.code));

document.addEventListener('wheel', (e) => {
  if (game.state !== 'playing' || game.modal || player.downed || player.hidden) return;
  e.preventDefault();
  cycleHeld(e.deltaY);
}, { passive: false });

document.addEventListener('mousemove', (e) => {
  if (game.state !== 'playing' || player.hidden || game.modal) return;
  if (!game.pointerLocked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch -= e.movementY * 0.0022;
  player.pitch = clamp(player.pitch, -1.35, 1.35);
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  game.pointerLocked = locked;
  if (locked) game.hasLockedOnce = true;
  if (!locked && game.state === 'playing' && game.hasLockedOnce && !game.modal && !debugMode) {
    pauseGame();
  }
});

document.addEventListener('pointerlockerror', () => {
  game.pointerLocked = false;
  if (game.state === 'playing') showToast('点击画面以锁定鼠标。', 2400);
});

renderer.domElement.addEventListener('click', () => {
  if (game.state === 'playing' && !game.modal && !debugMode) requestPointerLock();
});

dom.startBtn.addEventListener('click', () => beginRun());
dom.mpToggle.addEventListener('change', () => {
  if (!dom.mpToggle.checked) {
    dom.mpStatus.textContent = '单机';
    dom.mpStatus.className = 'mp-status';
  } else {
    dom.mpStatus.textContent = '开始后加入';
    dom.mpStatus.className = 'mp-status';
  }
});
dom.prevNight.addEventListener('click', () => selectContract((game.contractIndex + CONTRACTS.length - 1) % CONTRACTS.length));
dom.nextNight.addEventListener('click', () => selectContract((game.contractIndex + 1) % CONTRACTS.length));
dom.resumeBtn.addEventListener('click', resumeGame);
dom.saveBtn.addEventListener('click', () => saveGame('manual', '手动存档'));
dom.volumeRange.addEventListener('input', (e) => setAudioVolume(e.target.value));
dom.muteBtn.addEventListener('click', toggleMute);
syncAudioUI();
dom.menuBtn.addEventListener('click', returnToMenu);
dom.restartBtn.addEventListener('click', () => beginRun(game.contractIndex));
dom.retryBtn.addEventListener('click', () => beginRun(game.contractIndex));
dom.againBtn.addEventListener('click', () => beginRun(game.contractIndex));
dom.nextBtn.addEventListener('click', () => {
  const next = Math.min(CONTRACTS.length - 1, game.contractIndex + 1);
  beginRun(next);
});
dom.journalClose.addEventListener('click', () => closeModal());
dom.backpackClose.addEventListener('click', () => closeModal());
dom.readerClose.addEventListener('click', () => closeModal());
dom.keypadClose.addEventListener('click', () => closeModal());
dom.backpack.querySelectorAll('.bag-slot').forEach((slot, index) => {
  slot.addEventListener('click', () => useBackpackItem(Number(slot.dataset.slot)));
  slot.addEventListener('pointerenter', (event) => showBagTip(index, event));
  slot.addEventListener('pointermove', (event) => positionBagTip(event));
  slot.addEventListener('pointerleave', hideBagTip);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
});

/* Boot -------------------------------------------------------------------- */

buildContractCards();
buildKeypad();
try {
  const savedName = localStorage.getItem('bellkeeper.name');
  if (savedName) dom.mpName.value = savedName;
} catch { /* private mode */ }
net.connect();
prepareRun(0);
game.state = 'menu';
setHudVisible(false);
dom.menu.classList.remove('hidden');
requestAnimationFrame(frame);
setTimeout(() => dom.loading.classList.add('done'), 420);
setTimeout(() => { if (dom.loading.parentNode) dom.loading.parentNode.removeChild(dom.loading); }, 1300);

if (debugMode) {
  window.__view = { renderer, camera, scene, world, game, player, monster };
  window.__renderOnce = () => renderer.render(scene, camera);
  console.info('[BELLKEEPER] debug mode: window.BELLKEEPER is available.');
}