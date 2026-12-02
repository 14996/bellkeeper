/*
 * 钟楼旅馆 — data-driven content.
 *
 * Everything that defines a "night" lives here.  The rest of the game only
 * consumes these records, so adding a contract is a data edit rather than a
 * code change.  Future art / level packs can extend this file with new room
 * palettes and prop slots without touching the simulation.
 */

export const SYMBOLS = [
  { id: 'bell',   glyph: '钟', name: '铜钟',   note: '午夜之前，铜钟会自己响一次。' },
  { id: 'mirror', glyph: '镜', name: '镜子',   note: '镜子里的房间，比走廊多一盏灯。' },
  { id: 'crow',   glyph: '鸦', name: '乌鸦',   note: '窗台上留下三根黑色的羽毛。' },
  { id: 'rose',   glyph: '玫', name: '玫瑰',   note: '干枯的玫瑰压在旧登记簿里。' },
  { id: 'key',    glyph: '钥', name: '钥匙',   note: '铜钥匙的齿痕，像一小段楼梯。' },
  { id: 'moon',   glyph: '月', name: '月亮',   note: '窗帘缝里，月亮停在同一个位置。' },
  { id: 'hand',   glyph: '掌', name: '手掌',   note: '墙纸上有一个褪色的手印。' },
  { id: 'eye',    glyph: '眼', name: '眼睛',   note: '画像的眼睛，好像跟着你转。' },
];

/*
 * A contract is one playable "level".  The corridor layout is shared (the
 * hotel only has one wing), but clue placement, code length, monster
 * aggression, visibility and fog are all contract parameters.  This keeps the
 * ten rooms reusable while making each night read and play differently.
 */
export const CONTRACTS = [
  {
    id: 'induction',
    night: 1,
    title: '试岗夜',
    subtitle: '四道门闩',
    codeLength: 4,
    clueCount: 4,
    threat: 1,
    story: '先熟悉走廊，再读大厅里的符号对照表。',
    intro: '凌晨 02:17。找到 4 条值班线索，拼出前门密码。',
    outro: '第一夜结束了。铜钟没有响。',
    monster: { awake: false, speed: 0.85, hearing: 0.9 },
    flashlight: 42,
    fog: 0.042,
    tag: '教学',
  },
  {
    id: 'fullhouse',
    night: 2,
    title: '满房夜',
    subtitle: '走廊里的脚步',
    codeLength: 4,
    clueCount: 4,
    threat: 2,
    story: '所有客房都住满了。它会在走廊里巡逻，脚步声比客人更重。',
    intro: '它醒了。找到 4 条线索，别让它听见你。',
    outro: '你听见身后的门一扇扇合上。',
    monster: { awake: true, speed: 1.0, hearing: 1.0 },
    flashlight: 42,
    fog: 0.042,
    tag: '标准',
  },
  {
    id: 'blackout',
    night: 3,
    title: '停电夜',
    subtitle: '五位数',
    codeLength: 5,
    clueCount: 5,
    threat: 3,
    story: '保险丝烧了。手电只剩一圈发黄的光，密码却多了一位。',
    intro: '手电很弱。找到 5 条线索，别走进没有光的房间。',
    outro: '灯没有再亮。但你看见了门外的天。',
    monster: { awake: true, speed: 1.0, hearing: 1.05 },
    flashlight: 19,
    fog: 0.055,
    tag: '黑暗',
  },
  {
    id: 'bells',
    night: 4,
    title: '钟声夜',
    subtitle: '它越来越快',
    codeLength: 5,
    clueCount: 5,
    threat: 4,
    story: '铜钟每响一次，走廊就短一截。它的耐心也一样。',
    intro: '铜钟在响。找到 5 条线索，在它找到你之前。',
    outro: '最后一声钟响，被你关在了门里。',
    monster: { awake: true, speed: 1.3, hearing: 1.3 },
    flashlight: 42,
    fog: 0.05,
    tag: '压迫',
  },
  {
    id: 'lastshift',
    night: 5,
    title: '最后一夜',
    subtitle: '六位密码',
    codeLength: 6,
    clueCount: 6,
    threat: 5,
    story: '六位密码，六个符号。这是旅馆给你的最后一次夜班。',
    intro: '最后一夜。找到 6 条线索，打开前门，活着出去。',
    outro: '天亮了。钟楼旅馆的招牌，第一次没有亮。',
    monster: { awake: true, speed: 1.5, hearing: 1.5 },
    flashlight: 38,
    fog: 0.05,
    tag: '终局',
  },
];

export function getContract(index) {
  const i = Math.max(0, Math.min(CONTRACTS.length - 1, index | 0));
  return CONTRACTS[i];
}

export function contractIndex(id) {
  const i = CONTRACTS.findIndex((c) => c.id === id);
  return i < 0 ? 0 : i;
}

export function bestKey(id) {
  return `bellkeeper.best.${id}`;
}