/*
 * 钟楼旅馆 — art-slot registry.
 *
 * The prototype deliberately ships procedural stand-ins.  Every place a
 * future art pass is expected to replace something has an ID here, with its
 * anchor and the fallback currently used.  Swapping in a glTF later is:
 *
 *   const gltf = await new GLTFLoader().loadAsync('./art/bellkeeper.glb');
 *   assets.register('monster.bellkeeper', gltf.scene);
 *   assets.attach('monster.bellkeeper', monsterRoot);
 *
 * Nothing else in the game needs to know whether a slot is procedural or a
 * real asset, which keeps the gameplay layer independent from art production.
 */

export const ART_SLOTS = {
  monster: {
    id: 'monster.bellkeeper',
    label: '敲钟人',
    anchor: 'scene / monster group',
    expected: 'glb, skinned, 1.9–2.3 m tall',
    fallback: 'js/monster.js — three.js primitives',
  },
  playerHands: {
    id: 'player.hands',
    label: '第一人称手部',
    anchor: 'camera',
    expected: 'glb + idle/walk/reach animations',
    fallback: 'none (camera only)',
  },
  furniture: {
    ids: [
      'furniture.bed', 'furniture.wardrobe', 'furniture.desk', 'furniture.chair',
      'furniture.sofa', 'furniture.armchair', 'furniture.bookshelf', 'furniture.cabinet',
      'furniture.bathtub', 'furniture.clock', 'furniture.plant', 'furniture.crate',
    ],
    label: '客房家具',
    anchor: 'room group, local floor space',
    expected: 'glb + PBR, shared material atlas',
    fallback: 'js/world.js — box/cylinder recipes',
  },
  props: {
    ids: [
      'prop.note', 'prop.legendBoard', 'prop.keypad', 'prop.key', 'prop.lamp',
      'prop.painting', 'prop.sign', 'prop.rug', 'prop.door', 'prop.wardrobeDoor',
    ],
    label: '剧情与交互道具',
    anchor: 'room group / lobby / door pivots',
    expected: 'glb, origin at interaction point',
    fallback: 'js/world.js + js/puzzle.js canvas textures',
  },
  textures: {
    ids: [
      'tex.wallpaper.pine', 'tex.wallpaper.mirror', 'tex.wallpaper.child',
      'tex.wallpaper.clock', 'tex.wallpaper.storage', 'tex.wallpaper.blue',
      'tex.wallpaper.bath', 'tex.wallpaper.study', 'tex.wallpaper.empty',
      'tex.wallpaper.attic', 'tex.carpet', 'tex.wood', 'tex.tile',
    ],
    label: '材质贴图',
    anchor: 'material.map slots',
    expected: '2k albedo + normal + roughness, KTX2 optional',
    fallback: 'procedural canvas textures in js/world.js',
  },
  audio: {
    ids: ['audio.ambience', 'audio.bell', 'audio.steps', 'audio.door', 'audio.chase'],
    label: '声音',
    anchor: 'AudioEngine buses',
    expected: 'ogg/wav, loop points documented',
    fallback: 'js/audio.js — WebAudio synthesis',
  },
};

export class AssetRegistry {
  constructor() {
    this.models = new Map();
    this.meta = new Map();
    this.roots = new Map();
  }

  has(id) {
    return this.models.has(id);
  }

  register(id, object, meta = {}) {
    if (!id || !object) throw new Error('AssetRegistry.register: id and object are required');
    const previous = this.models.get(id);
    if (previous && previous.parent) previous.parent.remove(previous);
    this.models.set(id, object);
    this.meta.set(id, {
      id,
      source: meta.source || 'runtime',
      author: meta.author || '',
      license: meta.license || '',
      scale: meta.scale ?? 1,
      forward: meta.forward || '+Z',
      addedAt: Date.now(),
    });
    const root = this.roots.get(id);
    if (root) root.add(object);
    return object;
  }

  attach(id, root) {
    this.roots.set(id, root);
    const model = this.models.get(id);
    if (model && model.parent !== root) root.add(model);
    return root;
  }

  get(id) {
    return this.models.get(id) || null;
  }

  metadata(id) {
    return this.meta.get(id) || null;
  }

  manifest() {
    return { slots: ART_SLOTS, registered: [...this.meta.values()] };
  }

  /**
   * Placeholder for a future GLTFLoader integration.  The loader is injected
   * so this repository does not have to vendor three/examples.
   */
  async load(id, url, loader, onProgress) {
    if (!loader || typeof loader.loadAsync !== 'function') {
      throw new Error('AssetRegistry.load: pass a GLTFLoader-like loader');
    }
    const gltf = await loader.loadAsync(url, onProgress);
    this.register(id, gltf.scene, { source: url });
    return gltf;
  }
}