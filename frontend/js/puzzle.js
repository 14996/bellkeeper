/*
 * 钟楼旅馆 — the door-code puzzle.
 *
 * The puzzle is deliberately data-driven:
 *   - N clue notes are placed in N random rooms;
 *   - each note carries a symbol and its position in the code;
 *   - a symbol chart in the lobby maps every symbol to a digit;
 *   - the player types the code into the front-door keypad.
 *
 * Nothing here knows about rendering the HUD.  main.js reads the public
 * state and the reader/keypad overlays consume the returned records.
 */

import * as THREE from '../vendor/three.module.js';
import { SYMBOLS } from './content.js';

const NOTE_W = 0.46;
const NOTE_H = 0.31;

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx, tex };
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function paperBackground(c, w, h) {
  c.fillStyle = '#d4c7ad';
  c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w * 0.45, h * 0.4, 20, w * 0.5, h * 0.5, w * 0.75);
  g.addColorStop(0, 'rgba(255, 247, 224, 0.45)');
  g.addColorStop(1, 'rgba(74, 54, 36, 0.3)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(68, 50, 34, 0.25)';
  c.lineWidth = 3;
  c.strokeRect(10, 10, w - 20, h - 20);
  const r = (n) => ((Math.sin(n * 91.37) * 43758.5) % 1 + 1) % 1;
  for (let i = 0; i < 180; i++) {
    c.fillStyle = `rgba(62, 44, 30, ${0.015 + r(i) * 0.025})`;
    c.fillRect(r(i + 2) * w, r(i + 3) * h, 1 + r(i + 5) * 3, 1 + r(i + 7) * 2);
  }
}

export class PuzzleSystem {
  constructor(world) {
    this.world = world;
    this.slots = [];
    this.code = '';
    this.legendKnown = false;
    this.legendEntries = [];
    this.notes = [];
    this.build();
  }

  build() {
    for (const room of this.world.rooms) {
      const group = new THREE.Group();
      group.position.set(2.55, 1.12, 5.72);
      group.rotation.y = Math.PI;
      group.visible = false;
      room.group.add(group);

      const made = canvasTexture(512, 352, (c, w, h) => this.drawNote(c, w, h, null));
      const mat = new THREE.MeshBasicMaterial({ map: made.tex, side: THREE.DoubleSide });
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(NOTE_W, NOTE_H), mat);
      group.add(paper);

      const pin = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x8d7445, metalness: 0.7, roughness: 0.35 })
      );
      pin.position.set(0, NOTE_H / 2 - 0.018, 0.012);
      group.add(pin);

      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.72, 0.34),
        new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
      );
      hit.layers.set(2);
      hit.position.set(0, 0, 0.18);
      hit.userData.interact = { type: 'clue', clue: null, room };
      hit.userData.active = false;
      group.add(hit);
      this.world.hitboxes.push(hit);

      const note = { room, group, paper, hit, made, slot: null };
      room.clue = note;
      this.notes.push(note);
    }

    this.buildLegend();
  }

  buildLegend() {
    const group = new THREE.Group();
    group.position.set(-3.0, 1.6, -1.94);
    group.rotation.y = 0;
    this.world.scene.add(group);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.78, 1.16, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x2b1a10, roughness: 0.7 })
    );
    frame.position.z = -0.035;
    group.add(frame);

    const made = canvasTexture(1024, 640, (c, w, h) => this.drawLegend(c, w, h));
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 1.0),
      new THREE.MeshBasicMaterial({ map: made.tex })
    );
    board.position.z = 0.012;
    group.add(board);

    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.3, 0.3),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
    );
    hit.layers.set(2);
    hit.position.z = 0.18;
    hit.userData.interact = { type: 'legend', legend: this };
    hit.userData.active = true;
    group.add(hit);
    this.world.hitboxes.push(hit);

    this.legend = { group, board, hit, made };
  }

  drawNote(c, w, h, slot) {
    paperBackground(c, w, h);
    c.fillStyle = '#3b2a1b';
    c.font = '600 24px "Microsoft YaHei", "Noto Serif SC", serif';
    c.fillText('钟楼旅馆 · 值班记录', 46, 58);

    c.strokeStyle = 'rgba(70, 50, 32, 0.4)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(46, 76);
    c.lineTo(w - 46, 76);
    c.stroke();

    if (!slot) {
      c.fillStyle = 'rgba(60, 42, 28, 0.4)';
      c.font = '300 28px "Microsoft YaHei", serif';
      c.fillText('尚未分配', 46, 130);
      return;
    }

    const pos = slot.position + 1;
    c.fillStyle = '#7e2e22';
    c.font = '700 30px "Microsoft YaHei", "Noto Serif SC", serif';
    c.fillText(`第 ${pos} 位 · ${slot.symbol.name}`, 46, 126);

    c.fillStyle = '#2d2117';
    c.font = '700 132px "Noto Serif SC", "Microsoft YaHei", serif';
    c.fillText(slot.symbol.glyph, 46, 270);

    c.fillStyle = 'rgba(48, 34, 22, 0.82)';
    c.font = '300 20px "Microsoft YaHei", serif';
    c.fillText(slot.symbol.note, 190, 190);

    c.fillStyle = 'rgba(48, 34, 22, 0.6)';
    c.font = '300 19px "Microsoft YaHei", serif';
    c.fillText('符号对照表在大厅。', 190, 226);
    c.fillText('门锁只认数字，不认图形。', 190, 256);

    c.fillStyle = 'rgba(90, 40, 28, 0.55)';
    c.font = 'italic 18px "Noto Serif SC", serif';
    c.fillText('—— 夜班经理', 46, 320);
  }

  drawLegend(c, w, h) {
    c.fillStyle = '#1b1510';
    c.fillRect(0, 0, w, h);

    const grd = c.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(139, 103, 52, 0.16)');
    grd.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    grd.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
    c.fillStyle = grd;
    c.fillRect(0, 0, w, h);

    c.strokeStyle = 'rgba(180, 143, 80, 0.45)';
    c.lineWidth = 4;
    c.strokeRect(24, 24, w - 48, h - 48);
    c.strokeStyle = 'rgba(180, 143, 80, 0.16)';
    c.lineWidth = 2;
    c.strokeRect(38, 38, w - 76, h - 76);

    c.fillStyle = '#c9ac74';
    c.font = '600 42px "Noto Serif SC", "Microsoft YaHei", serif';
    c.fillText('符 号 对 照 表', 82, 112);

    c.fillStyle = 'rgba(201, 172, 116, 0.55)';
    c.font = '300 20px "Microsoft YaHei", serif';
    c.fillText('每个符号对应一个数字。按从左到右的顺序读数。', 84, 148);

    const entries = this.legendEntries.length ? this.legendEntries : [];
    const colW = (w - 170) / 2;
    entries.forEach((entry, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 92 + col * (colW + 40);
      const y = 210 + row * 92;

      c.fillStyle = 'rgba(210, 178, 115, 0.06)';
      c.fillRect(x - 12, y - 48, colW + 8, 66);

      c.fillStyle = '#2a2119';
      c.beginPath();
      c.arc(x + 20, y - 16, 25, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = 'rgba(180, 143, 80, 0.55)';
      c.lineWidth = 2;
      c.stroke();

      c.fillStyle = '#e0c78f';
      c.font = '700 30px "Noto Serif SC", "Microsoft YaHei", serif';
      c.fillText(entry.symbol.glyph, x + 7, y - 5);

      c.fillStyle = '#bda67c';
      c.font = '400 22px "Microsoft YaHei", serif';
      c.fillText(entry.symbol.name, x + 58, y - 8);

      c.fillStyle = 'rgba(180, 143, 80, 0.45)';
      c.fillText('→', x + colW - 88, y - 8);

      c.fillStyle = '#d8b874';
      c.font = '700 42px "Cormorant Garamond", "Noto Serif SC", serif';
      c.fillText(String(entry.digit), x + colW - 58, y + 4);
    });

    c.fillStyle = 'rgba(201, 172, 116, 0.36)';
    c.font = '300 18px "Microsoft YaHei", serif';
    c.fillText('前门密码 · 按记录中的位次输入', 84, h - 62);
  }

  start(rng, contract) {
    const count = Math.max(1, Math.min(8, contract.codeLength || 4));
    this.code = '';
    this.slots = [];
    this.legendKnown = false;
    this.legendEntries = [];

    for (const note of this.notes) {
      note.group.visible = false;
      note.hit.userData.active = false;
      note.hit.userData.interact.clue = null;
      note.slot = null;
      if (note.room) note.room.clueSlot = null;
    }

    const chosenSymbols = shuffle(SYMBOLS, rng).slice(0, count);
    const digits = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng).slice(0, count);
    const rooms = shuffle(this.world.rooms, rng);
    const usedRooms = rooms.slice(0, count);

    this.slots = chosenSymbols.map((symbol, position) => ({
      position,
      symbol,
      digit: digits[position],
      room: usedRooms[position],
      found: false,
    }));

    for (const slot of this.slots) {
      const note = noteForRoom(this.notes, slot.room);
      if (!note) continue;
      note.slot = slot;
      note.hit.userData.interact.clue = slot;
      note.hit.userData.active = true;
      note.group.visible = true;
      note.room.clueSlot = slot;
      this.drawNote(note.made.ctx, note.made.canvas.width, note.made.canvas.height, slot);
      note.made.tex.needsUpdate = true;
    }

    this.code = this.slots.map((s) => s.digit).join('');

    const decoyPool = shuffle(
      SYMBOLS.filter((s) => !chosenSymbols.some((c) => c.id === s.id)),
      rng
    ).slice(0, 2);
    const usedDigits = new Set(digits);
    const freeDigits = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !usedDigits.has(d)), rng);

    this.legendEntries = shuffle([
      ...this.slots.map((s) => ({ symbol: s.symbol, digit: s.digit, real: true })),
      ...decoyPool.map((symbol, i) => ({ symbol, digit: freeDigits[i % freeDigits.length], real: false })),
    ], rng);

    this.drawLegend(this.legend.made.ctx, this.legend.made.canvas.width, this.legend.made.canvas.height);
    this.legend.made.tex.needsUpdate = true;
    return this.state();
  }

  readClue(slot) {
    if (!slot) return null;
    slot.found = true;
    return slot;
  }

  readLegend() {
    this.legendKnown = true;
    return this.legendEntries;
  }

  foundCount() {
    return this.slots.filter((s) => s.found).length;
  }

  allFound() {
    return this.slots.length > 0 && this.slots.every((s) => s.found);
  }

  codeString() {
    return this.code;
  }

  check(input) {
    return String(input) === this.code;
  }

  state() {
    return {
      codeLength: this.slots.length,
      found: this.foundCount(),
      allFound: this.allFound(),
      legendKnown: this.legendKnown,
      slots: this.slots.map((s) => ({
        position: s.position,
        glyph: s.symbol.glyph,
        name: s.symbol.name,
        found: s.found,
        room: s.room ? s.room.id : null,
      })),
    };
  }

  restore(data) {
    if (!data) return this.state();
    const byId = new Map(SYMBOLS.map((s) => [s.id, s]));
    this.code = String(data.code || '');
    this.legendKnown = !!data.legendKnown;
    this.slots = (data.slots || []).map((s) => ({
      position: Number(s.position) || 0,
      symbol: byId.get(s.symbol) || SYMBOLS[0],
      digit: Number(s.digit) || 0,
      room: this.world.getRoomById(s.room),
      found: !!s.found,
    })).filter((s) => s.room);
    this.legendEntries = (data.legend || []).map((e) => ({
      symbol: byId.get(e.symbol) || SYMBOLS[0],
      digit: Number(e.digit) || 0,
    }));

    for (const note of this.notes) {
      note.group.visible = false;
      note.hit.userData.active = false;
      note.hit.userData.interact.clue = null;
      note.slot = null;
      if (note.room) note.room.clueSlot = null;
    }
    for (const slot of this.slots) {
      const note = noteForRoom(this.notes, slot.room);
      if (!note) continue;
      note.slot = slot;
      note.hit.userData.interact.clue = slot;
      note.hit.userData.active = true;
      note.group.visible = true;
      note.room.clueSlot = slot;
      this.drawNote(note.made.ctx, note.made.canvas.width, note.made.canvas.height, slot);
      note.made.tex.needsUpdate = true;
    }

    this.drawLegend(this.legend.made.ctx, this.legend.made.canvas.width, this.legend.made.canvas.height);
    this.legend.made.tex.needsUpdate = true;
    return this.state();
  }

  serialize() {
    return {
      code: this.code,
      legendKnown: this.legendKnown,
      slots: this.slots.map((s) => ({
        position: s.position,
        symbol: s.symbol.id,
        digit: s.digit,
        room: s.room ? s.room.id : null,
        found: s.found,
      })),
      legend: this.legendEntries.map((e) => ({ symbol: e.symbol.id, digit: e.digit })),
    };
  }
}

function noteForRoom(notes, room) {
  return notes.find((n) => n.room === room) || null;
}