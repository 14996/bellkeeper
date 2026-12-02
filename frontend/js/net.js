/*
 * 钟楼旅馆 — session/network seam.
 *
 * Single-player is just a local session: the game emits the same events a
 * future host would broadcast, and reads the same snapshot shape.  A co-op
 * transport only needs to implement connect/send and dispatch the messages
 * documented in NET_PROTOCOL.  Gameplay code never calls a socket directly.
 */

export const NET_VERSION = 1;

export const NET_PROTOCOL = {
  v: NET_VERSION,
  clientToHost: [
    'hello {name, version}',
    'player.input {seq, moveX, moveZ, yaw, actions}',
    'player.interact {targetId}',
    'player.ready {contractId}',
  ],
  hostToClient: [
    'welcome {playerId, sessionId, hostTime}',
    'player.state {playerId, x, z, yaw, crouch, hidden, flashlight}',
    'monster.state {state, x, z, yaw, targetPlayerId}',
    'session.state {contractId, codeLength, found, startedAt, state}',
    'session.event {kind, payload, at}',
    'session.end {result, elapsed, deaths}',
  ],
  notes: [
    'The host owns contract selection, clue placement, the code and monster AI.',
    'Clients send input/intent; the host sends snapshots at 10–15 Hz.',
    'This prototype runs the host and the only client in the same tab.',
  ],
};

function now() {
  return performance.now();
}

export class NetSession extends EventTarget {
  constructor({ mode = 'local', name = '夜班员' } = {}) {
    super();
    this.mode = mode;
    this.name = name;
    this.sessionId = `local-${Math.random().toString(36).slice(2, 10)}`;
    this.playerId = 'p1';
    this.connected = false;
    this.socket = null;
    this.seq = 0;
    this.lastSnapshot = null;
    this.unlockedRooms = [];
    this.gifts = { incoming: [], outgoing: [] };
    this.hasSave = false;
    this.saveAt = null;
    this.failureAt = 0;
  }

  connect() {
    if (this.connected) return this;
    this.connected = true;
    this.emit('status', { connected: true, mode: this.mode, sessionId: this.sessionId });
    this.emit('welcome', {
      playerId: this.playerId,
      sessionId: this.sessionId,
      hostTime: now(),
      version: NET_VERSION,
    });
    return this;
  }

  /**
   * Future transport hook.  The local mode already behaves like a host that
   * echoes its own events, so gameplay can be written once.
   */
  connectRemote(url) {
    this.mode = 'remote';
    this.socket = new WebSocket(url);
    this.socket.addEventListener('open', () => {
      this.connected = true;
      this.send('hello', { name: this.name, version: NET_VERSION });
      this.emit('status', { connected: true, mode: 'remote', sessionId: this.sessionId });
    });
    this.socket.addEventListener('message', (ev) => {
      let message;
      try { message = JSON.parse(ev.data); } catch { return; }
      if (!message || !message.type) return;
      this.lastSnapshot = message;
      this.emit(message.type, message.payload || {});
    });
    this.socket.addEventListener('close', () => {
      this.connected = false;
      this.emit('status', { connected: false, mode: 'remote' });
    });
    return this;
  }

  /**
   * LAN transport: dependency-free HTTP polling against serve.mjs.
   * Up to four players share one contract room; each client reports its own
   * transform and receives the other three transforms.
   */
  async joinHttp(name, contract) {
    this.mode = 'http';
    this.name = name || '夜班员';
    const res = await fetch('/api/mp/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: this.name, contract }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error === 'full' ? '房间已满（最多四人）' : (data.error || '加入失败'));
    this.playerId = data.id;
    this.sessionId = data.sessionId;
    this.connected = true;
    this.players = data.players || [];
    this.unlockedRooms = data.unlockedRooms || [];
    this.gifts = data.gifts || { incoming: [], outgoing: [] };
    this.hasSave = !!data.hasSave;
    this.saveAt = data.saveAt || null;
    this.failureAt = data.failureAt || 0;
    this.emit('status', { connected: true, mode: 'http', sessionId: this.sessionId, count: data.count, players: this.players });
    return data;
  }

  async syncHttp(state) {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    const res = await fetch('/api/mp/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: this.playerId, state }),
    });
    if (res.status === 410) {
      this.connected = false;
      this.emit('status', { connected: false, mode: 'http', reason: 'session gone' });
      return null;
    }
    const data = await res.json();
    if (!res.ok) return null;
    this.players = data.players || [];
    this.unlockedRooms = data.unlockedRooms || this.unlockedRooms || [];
    this.gifts = data.gifts || this.gifts;
    this.hasSave = !!data.hasSave;
    this.saveAt = data.saveAt || this.saveAt;
    this.failureAt = data.failureAt || 0;
    this.emit('peers', {
      players: this.players,
      count: data.count,
      unlockedRooms: this.unlockedRooms,
      gifts: this.gifts,
    });
    return data;
  }

  async leaveHttp() {
    if (this.mode === 'http' && this.playerId) {
      try {
        await fetch('/api/mp/leave', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: this.playerId }),
        });
      } catch { /* offline is fine */ }
    }
    this.players = [];
    this.playerId = null;
    this.connected = false;
    this.mode = 'local';
    this.emit('status', { connected: false, mode: 'local' });
  }

  send(type, payload = {}) {
    const message = { v: NET_VERSION, type, payload, at: now() };
    if (this.mode === 'http') return message;
    if (this.mode === 'remote' && this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return message;
    }
    // Local host: echo through the same dispatcher, then let listeners react.
    queueMicrotask(() => this.emit(type, payload));
    return message;
  }

  /**
   * Tell the LAN host that a locked basement room was opened from outside.
   * The downed/rescued client polls the same value in every sync response.
   */
  async requestUnlock(roomId) {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    try {
      const res = await fetch('/api/mp/unlock', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId, room: String(roomId || '') }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      this.unlockedRooms = data.unlockedRooms || this.unlockedRooms;
      return data;
    } catch {
      return null;
    }
  }

  async saveShared(save) {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    try {
      const res = await fetch('/api/mp/save', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId, save }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      this.hasSave = true;
      this.saveAt = data.savedAt || Date.now();
      return data;
    } catch {
      return null;
    }
  }

  async reportFailure() {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return 0;
    try {
      const res = await fetch('/api/mp/fail', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId }),
      });
      if (!res.ok) return 0;
      const data = await res.json();
      this.failureAt = data.failureAt || Date.now();
      return this.failureAt;
    } catch {
      return 0;
    }
  }

  async loadShared() {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    try {
      const res = await fetch('/api/mp/load', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      this.hasSave = !!data.save;
      return data.save || null;
    } catch {
      return null;
    }
  }

  async requestGift(toId, item) {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    try {
      const res = await fetch('/api/mp/gift', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId, toId, item }),
      });
      const data = await res.json();
      if (!res.ok) return null;
      return data.gift || null;
    } catch {
      return null;
    }
  }

  async respondGift(giftId, accept) {
    if (this.mode !== 'http' || !this.connected || !this.playerId) return null;
    try {
      const res = await fetch('/api/mp/gift/respond', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.playerId, giftId, accept: !!accept }),
      });
      const data = await res.json();
      if (!res.ok) return null;
      this.gifts = data.gifts || this.gifts;
      return data.gift || null;
    } catch {
      return null;
    }
  }

  emit(type, payload = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail: payload }));
  }

  on(type, handler) {
    const wrapped = (ev) => handler(ev.detail);
    this.addEventListener(type, wrapped);
    return () => this.removeEventListener(type, wrapped);
  }

  /** Host-side helper; the single-player build exposes it for debugging. */
  snapshot(game, player, monster, world, puzzle) {
    return {
      sessionId: this.sessionId,
      playerId: this.playerId,
      state: game.state,
      contract: game.contract ? game.contract.id : null,
      player: {
        x: +player.pos.x.toFixed(3),
        z: +player.pos.z.toFixed(3),
        yaw: +player.yaw.toFixed(3),
        crouch: player.crouching,
        hidden: player.hidden,
        flashlight: player.flashlightOn,
      },
      monster: {
        state: monster.state,
        x: +monster.pos.x.toFixed(3),
        z: +monster.pos.z.toFixed(3),
        yaw: +monster.yaw.toFixed(3),
      },
      puzzle: puzzle ? puzzle.serialize() : null,
      world: {
        monsterRoom: world.monsterRoom ? world.monsterRoom.id : null,
        rooms: world.rooms.map((r) => ({ id: r.id, name: r.name })),
      },
    };
  }
}