/* 钟楼旅馆 — level manifest.
 *
 * This file is the single source of truth for "which rooms exist, where they
 * are, how their door is labelled, and how bright their lamp is".
 * world.js consumes it; adding/removing a room should start here, not in the
 * middle of the procedural builder.
 */

// Room bays are 10.7m apart.  With a 10.5m clear width this leaves a 0.2m
// structural pier between neighbouring rooms, while staying inside the
// existing BUILDING_X/stairs envelope.
export const ROOM_BAYS = [-16.05, -5.35, 5.35, 16.05];

// One entry per playable storey.  `base` is the world-space floor height;
// `roomBaseLight` is the un-flickered PointLight intensity in a normal room.
export const FLOOR_SPECS = [
  {
    floor: 0, base: -4.2, basement: true, label: 'B1',
    wallTint: 0x2f3338, roomBaseLight: 14,
    corridorLight: 0x9fb6c8, corridorIntensity: 12,
  },
  {
    floor: 1, base: 0, basement: false, label: '1F',
    wallTint: 0x545246, roomBaseLight: 32,
    corridorLight: 0xffc785, corridorIntensity: 20,
  },
  {
    floor: 2, base: 4.2, basement: false, label: '2F',
    wallTint: 0x545246, roomBaseLight: 32,
    corridorLight: 0xffc785, corridorIntensity: 20,
  },
  {
    floor: 3, base: 8.4, basement: false, label: '3F',
    wallTint: 0x545246, roomBaseLight: 32,
    corridorLight: 0xffc785, corridorIntensity: 20,
  },
];

// Four wings of the dormitory.  Each floor gets eight distinct rooms so that
// opening a door always has a different silhouette, colour and prop cluster.
export const DORM_DESIGNS = [
  [
    { name: '松木房', en: 'PINE', wall: 0x4d5b48, accent: 0x8b6a44, light: 0xffd6a0, style: 'pine' },
    { name: '镜中房', en: 'MIRROR', wall: 0x46525d, accent: 0x7d8b96, light: 0xbfd8ee, style: 'mirror' },
    { name: '儿童房', en: 'CHILD', wall: 0x5c4448, accent: 0xa86e5d, light: 0xffb58f, style: 'child' },
    { name: '钟表房', en: 'CLOCK', wall: 0x5c503c, accent: 0xb08a4e, light: 0xffcf83, style: 'clock' },
    { name: '蓝调房', en: 'BLUE', wall: 0x394b5a, accent: 0x6e8fa4, light: 0x9cc7e6, style: 'blue' },
    { name: '浴室房', en: 'BATH', wall: 0x4b5653, accent: 0x8d9c94, light: 0xd9e7dd, style: 'bath' },
    { name: '书房', en: 'STUDY', wall: 0x4f4234, accent: 0x9a7952, light: 0xffce91, style: 'study' },
    { name: '空房', en: 'EMPTY', wall: 0x44423e, accent: 0x6c675e, light: 0xc7c1b3, style: 'empty' },
  ],
  [
    { name: '储藏室', en: 'STORE', wall: 0x464640, accent: 0x77705f, light: 0xe7d3a6, style: 'storage' },
    { name: '阁楼房', en: 'ATTIC', wall: 0x4b4439, accent: 0x806b4d, light: 0xffc47d, style: 'attic' },
    { name: '洗衣房', en: 'LAUNDRY', wall: 0x48565a, accent: 0x8fa3a5, light: 0xd3e4e2, style: 'laundry' },
    { name: '档案室', en: 'ARCHIVE', wall: 0x4f483a, accent: 0x9a8258, light: 0xf3d49a, style: 'archive' },
    { name: '育婴房', en: 'NURSERY', wall: 0x58464b, accent: 0xb07a70, light: 0xffc3ae, style: 'nursery' },
    { name: '温室房', en: 'GREENHOUSE', wall: 0x3f5344, accent: 0x6f9a6c, light: 0xc4e7b8, style: 'greenhouse' },
    { name: '礼拜堂', en: 'CHAPEL', wall: 0x443f50, accent: 0x7d7298, light: 0xd8c8f0, style: 'chapel' },
    { name: '锅炉房', en: 'BOILER', wall: 0x4a4038, accent: 0x8b6440, light: 0xffb066, style: 'boiler' },
  ],
  [
    { name: '女仆房', en: 'MAID', wall: 0x4b4d46, accent: 0x84917d, light: 0xdde5c8, style: 'maid' },
    { name: '行李房', en: 'LUGGAGE', wall: 0x4b3e35, accent: 0x8a6a4d, light: 0xf0c58d, style: 'luggage' },
    { name: '画室', en: 'ATELIER', wall: 0x4d4658, accent: 0x917d9a, light: 0xe0c7e8, style: 'art' },
    { name: '琴房', en: 'MUSIC', wall: 0x3e444d, accent: 0x6f7d8f, light: 0xc6d7e8, style: 'music' },
    { name: '诊疗室', en: 'CLINIC', wall: 0x4d5550, accent: 0x8da39a, light: 0xd8eee2, style: 'clinic' },
    { name: '暗房', en: 'DARKROOM', wall: 0x3a3533, accent: 0x7d5e4e, light: 0xff9c7a, style: 'darkroom' },
    { name: '吸烟室', en: 'SMOKING', wall: 0x4c4238, accent: 0x90745a, light: 0xffc17e, style: 'smoking' },
    { name: '顶层套房', en: 'SUITE', wall: 0x4f453a, accent: 0xa8895e, light: 0xffd89a, style: 'suite' },
  ],
  [
    { name: '煤仓', en: 'COAL', wall: 0x35343a, accent: 0x5e5a58, light: 0x8f9ba8, style: 'coal' },
    { name: '酒窖', en: 'CELLAR', wall: 0x41332e, accent: 0x765a44, light: 0xb98a5e, style: 'cellar' },
    { name: '旧洗衣房', en: 'OLD LAUNDRY', wall: 0x3f4b4c, accent: 0x708686, light: 0xa8c3c0, style: 'oldlaundry' },
    { name: '配电室', en: 'POWER', wall: 0x3d4148, accent: 0x6d778a, light: 0xb8c8e0, style: 'power' },
    { name: '储藏间', en: 'PANTRY', wall: 0x45413a, accent: 0x7b715d, light: 0xcbbf9e, style: 'pantry' },
    { name: '锅炉间', en: 'BOILER ROOM', wall: 0x413932, accent: 0x7d563c, light: 0xff9a55, style: 'boiler' },
    { name: '水泵房', en: 'PUMP', wall: 0x394346, accent: 0x627b80, light: 0x9fcfd2, style: 'pump' },
    { name: '无名房', en: 'NAMELESS', wall: 0x3b3837, accent: 0x635d59, light: 0xd0b7a0, style: 'nameless' },
  ],
];

// Room layouts are independent of the eight wall/furniture designs.  Every
// room now has: an entry screen wall (never a full partition), a bed against
// one side wall, a bathroom alcove in the opposite rear corner, a sofa + small
// table, a desk and a wardrobe.  `screenSide` is the side the solid entry-screen
// panel occupies; the walk-in opening is on the other side, so the door never
// shows the bed immediately.  `bathSide` is the rear corner opposite the bed.
const baseLayout = {
  openPlan: true, bed: true, bedSide: 'right', bedType: 'single',
  nightstand: false, desk: true, wardrobe: true, dresser: false,
  sofa: true, table: true, rug: false, painting: true, unique: false,
};

export const ROOM_LAYOUTS = [
  { ...baseLayout, key: 'right-single', label: '右床 · 单人房', bedSide: 'right', bedType: 'single', screenSide: 'right', nightstand: false, rug: false },
  { ...baseLayout, key: 'left-single', label: '左床 · 单人房', bedSide: 'left', bedType: 'single', screenSide: 'left', nightstand: true, rug: true },
  { ...baseLayout, key: 'right-night', label: '右床 · 夜灯房', bedSide: 'right', bedType: 'double', screenSide: 'right', nightstand: true, rug: true, dresser: true },
  { ...baseLayout, key: 'left-night', label: '左床 · 夜灯房', bedSide: 'left', bedType: 'double', screenSide: 'left', nightstand: true, rug: true },
  { ...baseLayout, key: 'right-suite', label: '右床 · 套房', bedSide: 'right', bedType: 'double', screenSide: 'right', nightstand: true, rug: true, dresser: true },
  { ...baseLayout, key: 'left-suite', label: '左床 · 套房', bedSide: 'left', bedType: 'double', screenSide: 'left', nightstand: true, rug: true, dresser: true },
  { ...baseLayout, key: 'right-twin', label: '右床 · 双床房', bedSide: 'right', bedType: 'single', screenSide: 'left', nightstand: false, rug: true, dresser: true },
  { ...baseLayout, key: 'left-twin', label: '左床 · 双床房', bedSide: 'left', bedType: 'single', screenSide: 'right', nightstand: true, rug: false },
];

export const BATH_LAYOUT = {
  key: 'bath', label: '浴室房', openPlan: true, bed: false, bedSide: 'right', bedType: 'single',
  nightstand: false, desk: true, wardrobe: true, dresser: false, sofa: false,
  table: false, rug: false, painting: false, unique: false,
  screenSide: 'left', bathSide: 'right',
};

export function hashRoomId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function layoutForRoom(id, style) {
  if (style === 'bath') return BATH_LAYOUT;
  return ROOM_LAYOUTS[hashRoomId(id) % ROOM_LAYOUTS.length];
}

export function roomNumberFor(floor, side, bay) {
  const n = side > 0 ? bay + 1 : bay + 5;
  return floor === 0
    ? `B${String(n).padStart(2, '0')}`
    : `${floor}${String(n).padStart(2, '0')}`;
}

// Flat, stable room list.  Iteration order is intentional: floors B1→3F, and
// within a floor north side (+Z) before south side (-Z).  `World.rooms` indices
// and several pickup/contract rules depend on this order.
export const ROOM_MANIFEST = (() => {
  const rooms = [];
  for (const floorSpec of FLOOR_SPECS) {
    for (const side of [1, -1]) {
      for (let bay = 0; bay < ROOM_BAYS.length; bay++) {
        const designSlot = side > 0 ? bay : bay + 4;
        const shell = { width: 10.5, depth: 15.1, partitionZ: 4.4 };
        rooms.push({
          id: roomNumberFor(floorSpec.floor, side, bay),
          floor: floorSpec.floor,
          base: floorSpec.base,
          basement: floorSpec.basement,
          side,
          bay,
          cx: ROOM_BAYS[bay],
          groupZ: side * 2.0,
          centerZ: side * (2.0 + shell.depth / 2),
          designSlot,
          // Door / lamp are data now; builders only read these fields.
          door: { width: 1.24, frame: 0.12, height: 2.2 },
          light: { base: floorSpec.roomBaseLight },
          shell,
        });
      }
    }
  }
  return rooms;
})();

export function roomsForFloor(floor) {
  return ROOM_MANIFEST.filter((room) => room.floor === floor);
}

export function floorSpecFor(floor) {
  return FLOOR_SPECS.find((spec) => spec.floor === floor);
}