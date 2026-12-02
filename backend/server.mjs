/* 钟楼旅馆 — tiny static server + dependency-free LAN session API. */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(backendDir, '..', 'frontend');
const port = Number(process.env.PORT || 8123);
const maxPlayers = Number(process.env.MAX_PLAYERS || 4);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const COLORS = ['#d9b36c', '#7fb6c9', '#b98ac9', '#c98a8a'];
const GIFT_ITEMS = new Set(['medkit', 'energy', 'fuse', 'tonic']);
const rooms = new Map();
const clients = new Map();
let nextId = 1;
let nextGiftId = 1;

function json(res, code, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 128 * 1024) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}

function pruneRoom(room) {
  const now = Date.now();
  for (const [id, player] of room.players) {
    if (now - player.last > 60000) {
      room.players.delete(id);
      clients.delete(id);
    }
  }
}

function roomState(room, exceptId) {
  return [...room.players.values()]
    .filter((p) => p.id !== exceptId)
    .map((p) => ({ id: p.id, name: p.name, color: p.color, ...p.state }));
}

function roomOf(id) {
  const meta = clients.get(id);
  return meta ? rooms.get(meta.room) : null;
}

function giftsFor(room, playerId) {
  const now = Date.now();
  for (const gift of room.gifts.values()) {
    if (gift.status === 'pending' && now - gift.createdAt > 60000) gift.status = 'expired';
  }
  const incoming = [];
  const outgoing = [];
  for (const gift of room.gifts.values()) {
    if (gift.toId === playerId && gift.status === 'pending') incoming.push({ ...gift });
    if (gift.fromId === playerId) outgoing.push({ ...gift });
    if (gift.status !== 'pending' && now - gift.createdAt > 5 * 60000) room.gifts.delete(gift.id);
  }
  return { incoming, outgoing };
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/health') {
    return json(res, 200, { ok: true, game: 'bellkeeper', port, maxPlayers, rooms: rooms.size });
  }

  if (req.method === 'POST' && pathname === '/api/mp/join') {
    const body = await readBody(req);
    const contract = String(body.contract || 'induction').slice(0, 32);
    const name = String(body.name || '夜班员').trim().slice(0, 12) || '夜班员';
    let room = rooms.get(contract);
    if (!room) {
      room = { contract, players: new Map(), unlockedRooms: new Set(), gifts: new Map(), save: null, failureAt: 0, createdAt: Date.now() };
      rooms.set(contract, room);
    }
    pruneRoom(room);
    if (room.players.size >= maxPlayers) return json(res, 409, { error: 'full', count: room.players.size });
    const id = `p${nextId++}`;
    const color = COLORS[(room.players.size + nextId) % COLORS.length];
    const player = {
      id, name, color,
      last: Date.now(),
      state: {
        x: 0, y: 0, z: -1.15, yaw: Math.PI, hidden: false, health: 100, floor: 0,
        downed: false, imprisoned: false, lockedRoom: null,
      },
    };
    room.players.set(id, player);
    clients.set(id, { room: contract });
    return json(res, 200, {
      id, name, color, contract,
      sessionId: `lan-${contract}-${room.createdAt.toString(36)}`,
      count: room.players.size,
      players: roomState(room, id),
      unlockedRooms: [...room.unlockedRooms],
      gifts: giftsFor(room, id),
      hasSave: !!room.save,
      saveAt: room.save ? room.save.updatedAt : null,
      failureAt: room.failureAt || 0,
    });
  }

  if (req.method === 'POST' && pathname === '/api/mp/sync') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    const player = room.players.get(id);
    player.last = Date.now();
    const s = body.state || {};
    player.state = {
      x: Number.isFinite(s.x) ? s.x : 0,
      y: Number.isFinite(s.y) ? s.y : 0,
      z: Number.isFinite(s.z) ? s.z : -1.15,
      yaw: Number.isFinite(s.yaw) ? s.yaw : Math.PI,
      hidden: !!s.hidden,
      health: Number.isFinite(s.health) ? s.health : 100,
      floor: Number.isFinite(s.floor) ? s.floor : 0,
      downed: !!s.downed,
      imprisoned: !!s.imprisoned,
      lockedRoom: s.lockedRoom ? String(s.lockedRoom).slice(0, 8) : null,
    };
    pruneRoom(room);
    return json(res, 200, {
      count: room.players.size,
      players: roomState(room, id),
      unlockedRooms: [...room.unlockedRooms],
      gifts: giftsFor(room, id),
      hasSave: !!room.save,
      saveAt: room.save ? room.save.updatedAt : null,
      failureAt: room.failureAt || 0,
    });
  }

  if (req.method === 'POST' && pathname === '/api/mp/unlock') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    const roomId = String(body.room || '').slice(0, 8);
    if (roomId) room.unlockedRooms.add(roomId);
    return json(res, 200, { ok: true, unlockedRooms: [...room.unlockedRooms] });
  }

  if (req.method === 'POST' && pathname === '/api/mp/fail') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    room.failureAt = Date.now();
    return json(res, 200, { ok: true, failureAt: room.failureAt });
  }

  if (req.method === 'POST' && pathname === '/api/mp/save') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    const incoming = body.save;
    if (!incoming || typeof incoming !== 'object') return json(res, 400, { error: 'bad save' });
    const previous = room.save;
    const merged = { ...incoming };
    if (previous && previous.contract === incoming.contract) {
      const states = new Map();
      for (const p of previous.players || []) if (p && p.id) states.set(p.id, p);
      for (const p of incoming.players || []) {
        if (!p || !p.id) continue;
        const existing = states.get(p.id);
        // A save written by another client contains only a rough remote
        // transform for this player.  Never let that overwrite the player's
        // own full inventory/position state.
        if (p.remote && existing && !existing.remote) continue;
        states.set(p.id, p);
      }
      merged.players = [...states.values()];
    }
    merged.updatedAt = Date.now();
    merged.savedBy = id;
    room.save = merged;
    return json(res, 200, { ok: true, savedAt: merged.updatedAt });
  }

  if (req.method === 'POST' && pathname === '/api/mp/load') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    return json(res, 200, { save: room.save || null });
  }

  if (req.method === 'POST' && pathname === '/api/mp/gift') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    const toId = String(body.toId || '');
    const item = String(body.item || '');
    if (!GIFT_ITEMS.has(item)) return json(res, 400, { error: 'bad item' });
    if (toId === id || !room.players.has(toId)) return json(res, 400, { error: 'no target' });
    const from = room.players.get(id);
    const pending = [...room.gifts.values()].find((g) => g.fromId === id && g.status === 'pending');
    if (pending) return json(res, 409, { error: 'pending' });
    const gift = {
      id: `g${nextGiftId++}`,
      fromId: id,
      fromName: from.name,
      toId,
      item,
      status: 'pending',
      createdAt: Date.now(),
    };
    room.gifts.set(gift.id, gift);
    return json(res, 200, { ok: true, gift });
  }

  if (req.method === 'POST' && pathname === '/api/mp/gift/respond') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const room = roomOf(id);
    if (!room || !room.players.has(id)) return json(res, 410, { error: 'gone' });
    const gift = room.gifts.get(String(body.giftId || ''));
    if (!gift || gift.toId !== id || gift.status !== 'pending') {
      return json(res, 409, { error: 'not available' });
    }
    gift.status = body.accept ? 'accepted' : 'declined';
    gift.respondedAt = Date.now();
    return json(res, 200, { ok: true, gift, gifts: giftsFor(room, id) });
  }

  if (req.method === 'POST' && pathname === '/api/mp/leave') {
    const body = await readBody(req);
    const id = String(body.id || '');
    const meta = clients.get(id);
    if (meta) {
      const room = rooms.get(meta.room);
      if (room) room.players.delete(id);
      clients.delete(id);
      if (room && room.players.size === 0) rooms.delete(meta.room);
    }
    return json(res, 200, { ok: true });
  }

  return json(res, 404, { error: 'not found' });
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  } catch {
    res.writeHead(400); res.end('bad request'); return;
  }
  if (pathname.startsWith('/api/')) {
    handleApi(req, res, pathname).catch((err) => json(res, 400, { error: err.message }));
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403); res.end('forbidden'); return;
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('not found');
      return;
    }
    res.writeHead(200, {
      'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store, no-cache, must-revalidate',
      'content-length': stat.size,
    });
    fs.createReadStream(file).pipe(res);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[bellkeeper] port ${port} is already in use — open http://127.0.0.1:${port}/`);
  } else {
    console.error('[bellkeeper] server error:', err.message);
  }
  process.exit(1);
});

server.listen(port, '0.0.0.0', () => {
  const ips = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  console.log(`[bellkeeper] local  http://127.0.0.1:${port}/`);
  for (const ip of ips) console.log(`[bellkeeper] LAN    http://${ip}:${port}/`);
});