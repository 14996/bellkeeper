/* 敲钟人 — original procedural monster + hunt logic. */

import * as THREE from '../vendor/three.module.js';

function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/* Cheap procedural detail maps.  They cost almost nothing at runtime and give
   the cloth and bronze surfaces something to catch the flashlight with. */
function makeFabricBump() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const weave = Math.sin(x * 1.7) * Math.sin(y * 1.45) * 10;
      const grain = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453 % 1) * 18;
      const v = 128 + weave + grain;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeGlowTexture() {
  if (makeGlowTexture._tex) return makeGlowTexture._tex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,225,170,1)');
  grad.addColorStop(0.18, 'rgba(255,160,70,0.85)');
  grad.addColorStop(0.5, 'rgba(255,110,30,0.22)');
  grad.addColorStop(1, 'rgba(255,80,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  makeGlowTexture._tex = tex;
  return tex;
}

export class Monster {
  constructor(scene, world, audio) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.group = new THREE.Group();
    // The visual root is separate from the gameplay transform.  The old code
    // wrote the walk-bob directly into group.position.y, which threw basement
    // monsters up to y=0 while their AI still stood on the lower floor.
    this.visual = new THREE.Group();
    this.group.add(this.visual);
    this.scene.add(this.group);
    this.buildModel();

    this.pos = new THREE.Vector3();
    this.state = 'dormant';
    this.room = null;
    this.t = 0;
    this.yaw = 0;
    this.speed = 1.55;
    this.patrolSpeed = 1.15;
    this.chaseSpeed = 2.7;
    this.hearingMul = 1;
    this.awake = true;
    this.path = [];
    this.pathIndex = 0;
    this.patrolIndex = 0;
    this.patrolWait = 0;
    this.searchTimer = 0;
    this.emergeTimer = 0;
    this.lastSeen = new THREE.Vector3();
    this.lastSeenTime = -999;
    this.investigatePos = new THREE.Vector3();
    this.danger = 0;
    this.stepTimer = 0;
    this.ringTimer = 0;
    this.repathTime = 0;
    this.confine = null;
    this.visible = false;
    this.group.visible = false;
  }

  /**
   * Apply a night contract's monster modifiers.  Called before reset().
   * Keeping these on the instance (rather than reading a global) is the seam
   * a future co-op host would drive from its authoritative session state.
   */
  configure({ awake = true, speed = 1, hearing = 1 } = {}) {
    this.awake = !!awake;
    this.patrolSpeed = 1.15 * speed;
    this.chaseSpeed = 2.7 * speed;
    this.hearingMul = hearing;
  }

  buildModel() {
      // Procedural, but built from layered silhouettes instead of a handful of
      // primitives: a folded lathe robe, a torn mantle, a riveted bell head and
      // articulated hands.  All animation seams (arms/fore/head/bell/eyeMat) are
      // preserved so the hunt logic and animate() stay untouched.
      const clothBump = makeFabricBump();
      const black = new THREE.MeshStandardMaterial({
        color: 0x07070a, roughness: 0.97, metalness: 0.03,
        bumpMap: clothBump, bumpScale: 0.024,
      });
      const black2 = new THREE.MeshStandardMaterial({
        color: 0x101015, roughness: 0.93, metalness: 0.06,
        bumpMap: clothBump, bumpScale: 0.02,
      });
      const black3 = new THREE.MeshStandardMaterial({
        color: 0x1a171c, roughness: 0.98, metalness: 0.02,
      });
      const bronze = new THREE.MeshStandardMaterial({
        color: 0x5f4529, roughness: 0.43, metalness: 0.78,
      });
      const bronzeDark = new THREE.MeshStandardMaterial({
        color: 0x3a2a19, roughness: 0.58, metalness: 0.62,
      });
      const verdigris = new THREE.MeshStandardMaterial({
        color: 0x35443b, roughness: 0.78, metalness: 0.35,
      });
      const tarnish = new THREE.MeshStandardMaterial({
        color: 0x241d15, roughness: 0.68, metalness: 0.48,
      });
      this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb15e });
  
      const g = this.visual;
      const add = (parent, mesh) => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
  
      // ---- robe: lathed, with vertical fabric folds and a torn hem ----------
      const robeProfile = [
        [0.62, 0.02], [0.58, 0.08], [0.53, 0.22], [0.48, 0.48],
        [0.45, 0.78], [0.39, 1.08], [0.34, 1.32], [0.315, 1.52],
        [0.30, 1.63],
      ];
      const robeGeo = new THREE.LatheGeometry(
        robeProfile.map(([r, y]) => new THREE.Vector2(r, y)), 32,
      );
      {
        const p = robeGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i);
          const y = p.getY(i);
          const z = p.getZ(i);
          const a = Math.atan2(z, x);
          const f = 1
            + 0.042 * Math.sin(a * 9 + y * 1.8)
            + 0.018 * Math.sin(a * 19 - y * 3.1)
            + 0.012 * Math.sin(y * 23);
          p.setX(i, x * f);
          p.setZ(i, z * f);
        }
        robeGeo.computeVertexNormals();
      }
      this.robe = add(g, new THREE.Mesh(robeGeo, black));
      this.robe.position.y = 0;
  
      // Torn outer cloak: triangular tatters around the hem instead of flat panels.
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.18;
        const h = 0.34 + (i % 4) * 0.085;
        const tatter = add(g, new THREE.Mesh(
          new THREE.ConeGeometry(0.052, h, 3), black2,
        ));
        tatter.position.set(Math.cos(a) * 0.50, 0.56 - h * 0.5, Math.sin(a) * 0.50);
        tatter.rotation.x = Math.PI;
        tatter.rotation.y = -a;
        tatter.rotation.z = Math.sin(a * 3) * 0.10;
        tatter.scale.set(1.25, 1, 0.7);
      }
  
      // ---- mantle / shoulders ------------------------------------------------
      const mantleProfile = [
        [0.205, 1.83], [0.24, 1.75], [0.295, 1.65], [0.36, 1.53],
        [0.435, 1.40], [0.485, 1.30], [0.505, 1.25],
      ];
      const mantle = add(g, new THREE.Mesh(
        new THREE.LatheGeometry(mantleProfile.map(([r, y]) => new THREE.Vector2(r, y)), 28),
        new THREE.MeshStandardMaterial({
          color: 0x121116, roughness: 0.96, metalness: 0.03,
          bumpMap: clothBump, bumpScale: 0.022, side: THREE.DoubleSide,
        }),
      ));
      mantle.position.y = 0;
      this.mantle = mantle;
      // torn lower edge of the mantle
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.25;
        const rag = add(g, new THREE.Mesh(
          new THREE.ConeGeometry(0.045, 0.15 + (i % 3) * 0.05, 4), black2,
        ));
        rag.position.set(Math.cos(a) * 0.47, 1.24, Math.sin(a) * 0.47);
        rag.rotation.x = Math.PI;
        rag.rotation.z = Math.cos(a) * 0.15;
        rag.rotation.y = -a;
      }
      // ragged shoulder cloth, kept to the sides so it reads as a torn mantle
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 2; i++) {
          const tip = add(g, new THREE.Mesh(
            new THREE.ConeGeometry(0.05, 0.24 + i * 0.08, 4), black3,
          ));
          tip.position.set(sx * (0.31 + i * 0.07), 1.33 - i * 0.04, 0.14 + i * 0.06);
          tip.rotation.x = Math.PI;
          tip.rotation.z = sx * (0.18 + i * 0.13);
        }
      }
      const shoulders = add(g, new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 9), black2));
      shoulders.scale.set(1.12, 0.5, 0.82);
      shoulders.position.y = 1.66;
      // thin collar line catches the flashlight and separates head from body
      const collar = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.012, 5, 26), verdigris));
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.80;
  
      // ---- belt, keys and chain ---------------------------------------------
      const belt = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.032, 7, 26), tarnish));
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 1.07;
      const buckle = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.035), bronzeDark));
      buckle.position.set(0, 1.07, 0.418);
      const keyRing = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 6, 16), bronze));
      keyRing.position.set(0.29, 0.98, 0.405);
      keyRing.rotation.y = 0.55;
      for (let i = 0; i < 5; i++) {
        const key = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.20, 0.018), bronze));
        key.position.set(0.29 + (i % 2) * 0.035, 0.91 - i * 0.035, 0.433);
        key.rotation.z = -0.35 + i * 0.17;
        const tooth = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.026, 0.02), bronze));
        tooth.position.set(0.32 + (i % 2) * 0.035, 0.82 - i * 0.035, 0.438);
        tooth.rotation.z = -0.35 + i * 0.17;
      }
      // short chain hanging from the collar
      for (let i = 0; i < 5; i++) {
        const link = add(g, new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 5, 10), tarnish));
        link.position.set(0.12, 1.56 - i * 0.07, 0.335);
        link.rotation.y = (i % 2) * Math.PI / 2;
        link.rotation.x = 0.3;
      }
  
      // ---- bell head ---------------------------------------------------------
      const neck = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.24, 10), black2));
      neck.position.y = 1.82;
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.94, 0.045);
      g.add(headGroup);
      this.head = headGroup;
  
      const bellProfile = [
        [0.06, 0.60], [0.14, 0.57], [0.21, 0.51], [0.28, 0.42],
        [0.34, 0.31], [0.395, 0.18], [0.435, 0.04], [0.465, -0.08],
        [0.47, -0.15], [0.455, -0.19],
      ];
      const bellGeo = new THREE.LatheGeometry(
        bellProfile.map(([r, y]) => new THREE.Vector2(r, y)), 36,
      );
      const bellDome = add(headGroup, new THREE.Mesh(bellGeo, bronze));
      bellDome.rotation.y = 0.15;
      // dark mouth / interior
      const mouth = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(0.39, 20, 12), black));
      mouth.scale.set(1, 0.36, 0.55);
      mouth.position.set(0, -0.12, 0.06);
      const lip = add(headGroup, new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.024, 8, 34), tarnish));
      lip.rotation.x = Math.PI / 2;
      lip.position.y = -0.175;
      // patina / engraved bands
      for (const [r, y, tube] of [[0.37, 0.10, 0.007], [0.44, -0.03, 0.008], [0.305, 0.31, 0.006]]) {
        const band = add(headGroup, new THREE.Mesh(new THREE.TorusGeometry(r, tube, 5, 28), bronzeDark));
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
      }
      // small oxidized rivet plate near the back rim
      const patina = add(headGroup, new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.012), verdigris));
      patina.position.set(-0.32, -0.12, 0.30);
      patina.rotation.y = -0.55;
      // rivets around the lip
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rivet = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 5), bronzeDark));
        rivet.position.set(Math.cos(a) * 0.45, -0.15, Math.sin(a) * 0.45);
      }
      // crown / hanger
      const crown = add(headGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.17, 0.08, 12), tarnish));
      crown.position.y = 0.61;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const spike = add(headGroup, new THREE.Mesh(new THREE.ConeGeometry(0.037, 0.18, 5), bronzeDark));
        spike.position.set(Math.cos(a) * 0.145, 0.64, Math.sin(a) * 0.145);
        spike.rotation.z = Math.cos(a) * 0.30;
        spike.rotation.x = Math.sin(a) * 0.30;
      }
      const loop = add(headGroup, new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.015, 6, 16), tarnish));
      loop.position.y = 0.73;
      // four shallow grooves on the back half only, so the face stays clear
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * 0.55 + (i / 3) * Math.PI * 0.9;
        const rib = add(headGroup, new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.34, 0.014), bronzeDark));
        rib.position.set(Math.cos(a) * 0.36, 0.10, Math.sin(a) * 0.36);
        rib.rotation.y = -a;
        rib.rotation.z = 0.04;
      }
      // crack on the face
      for (const [x, y, len, rz] of [[-0.075, 0.12, 0.24, 0.34], [0.02, -0.02, 0.16, -0.22], [-0.02, 0.26, 0.12, 0.58]]) {
        const crack = add(headGroup, new THREE.Mesh(new THREE.BoxGeometry(0.014, len, 0.014), black));
        crack.position.set(x, y, 0.415);
        crack.rotation.z = rz;
      }
      // eyes + glow sprites
      this.eyeGlowMats = [];
      for (const sx of [-1, 1]) {
        const socket = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), black2);
        socket.scale.set(1, 0.9, 0.55);
        socket.position.set(sx * 0.108, 0.025, 0.415);
        headGroup.add(socket);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 9), this.eyeMat);
        eye.position.set(sx * 0.108, 0.025, 0.462);
        headGroup.add(eye);
        const gm = new THREE.SpriteMaterial({
          map: makeGlowTexture(), color: 0xff9b45, transparent: true,
          opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const glow = new THREE.Sprite(gm);
        glow.scale.set(0.34, 0.34, 1);
        glow.position.set(sx * 0.108, 0.025, 0.50);
        headGroup.add(glow);
        this.eyeGlowMats.push(gm);
      }
      // small hanging clapper visible in the mouth
      const clapper = add(headGroup, new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bronzeDark));
      clapper.position.set(0, -0.19, 0.0);
  
      // ---- articulated arms ------------------------------------------------
      this.arms = [];
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.535, 1.56, 0.03);
        g.add(pivot);
        // shoulder cap keeps the arm socket readable in silhouette
        const cap = add(pivot, new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), black2));
        cap.scale.set(1.15, 0.7, 1);
        cap.position.y = -0.02;
        const sleeve = add(pivot, new THREE.Mesh(
          new THREE.CylinderGeometry(0.10, 0.145, 0.36, 10), black2,
        ));
        sleeve.position.y = -0.20;
        sleeve.rotation.z = side * 0.13;
        const upper = add(pivot, new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.085, 0.50, 8), black3,
        ));
        upper.position.y = -0.29;
        upper.rotation.z = side * 0.22;
        const elbow = add(pivot, new THREE.Mesh(new THREE.SphereGeometry(0.082, 9, 7), black));
        elbow.position.set(side * 0.06, -0.53, 0);
  
        const fore = new THREE.Group();
        fore.position.set(side * 0.08, -0.54, 0.04);
        pivot.add(fore);
        const lower = add(fore, new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.062, 0.50, 8), black3,
        ));
        lower.position.y = -0.25;
        const cuff = add(fore, new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.074, 0.22, 9, 1, true), black2,
        ));
        cuff.position.y = -0.40;
        const cuffBand = add(fore, new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.01, 5, 18), bronzeDark));
        cuffBand.rotation.x = Math.PI / 2;
        cuffBand.position.y = -0.48;
        // ragged sleeve ends
        for (let i = 0; i < 3; i++) {
          const rag = add(fore, new THREE.Mesh(
            new THREE.ConeGeometry(0.036, 0.18 + i * 0.03, 4), black3,
          ));
          rag.position.set((i - 1) * 0.055, -0.51, 0.05);
          rag.rotation.x = Math.PI;
          rag.rotation.z = (i - 1) * 0.2;
        }
  
        const hand = add(fore, new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 7), black));
        hand.scale.set(1.0, 0.72, 1.25);
        hand.position.set(0, -0.56, 0.11);
        // fingers + claws, held slightly forward so the hands clear the robe
        for (let i = 0; i < 4; i++) {
          const finger = add(fore, new THREE.Mesh(
            new THREE.CylinderGeometry(0.013, 0.02, 0.18, 5), black3,
          ));
          finger.position.set((i - 1.5) * 0.045, -0.66, 0.15 + (i % 2) * 0.012);
          finger.rotation.x = 0.42 + i * 0.04;
          const claw = add(fore, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 5), bronze));
          claw.position.set((i - 1.5) * 0.045, -0.755, 0.22);
          claw.rotation.x = 0.62;
        }
        const thumb = add(fore, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.021, 0.15, 5), black3));
        thumb.position.set(side * 0.085, -0.58, 0.09);
        thumb.rotation.z = side * 0.85;
        thumb.rotation.x = 0.35;
  
        this.arms.push({ pivot, fore, side });
      }
  
      // ---- hand bell -------------------------------------------------------
      const bellPivot = new THREE.Group();
      bellPivot.position.set(0, -0.64, 0.22);
      this.arms[1].fore.add(bellPivot);
      const handBellGeo = new THREE.LatheGeometry([
        [0.035, 0.14], [0.07, 0.10], [0.105, 0.03], [0.135, -0.06],
        [0.16, -0.13], [0.175, -0.19], [0.17, -0.205],
      ].map(([r, y]) => new THREE.Vector2(r, y)), 18);
      const handBell = add(bellPivot, new THREE.Mesh(handBellGeo, bronze));
      const handLip = add(bellPivot, new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.014, 6, 20), tarnish));
      handLip.rotation.x = Math.PI / 2;
      handLip.position.y = -0.20;
      const handClapper = add(bellPivot, new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), bronzeDark));
      handClapper.position.y = -0.22;
      const handHandle = add(bellPivot, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.15, 7), tarnish));
      handHandle.position.y = 0.18;
      const handLoop = add(bellPivot, new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 5, 10), tarnish));
      handLoop.position.y = 0.26;
      this.bell = bellPivot;
  
      // ---- legs, feet ------------------------------------------------------
      for (const sx of [-1, 1]) {
        const leg = add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.66, 7), black));
        leg.position.set(sx * 0.14, 0.36, 0);
        const foot = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.28), black));
        foot.position.set(sx * 0.14, 0.045, 0.08);
        for (let i = 0; i < 3; i++) {
          const toe = add(g, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.10, 4), bronzeDark));
          toe.position.set(sx * 0.14 + (i - 1) * 0.035, 0.035, 0.23);
          toe.rotation.x = Math.PI / 2;
        }
      }
    }
  reset(room) {
    this.room = room;
    this.floorY = room.y || 0;
    const spawn = this.world.wardrobeWorld(room);
    this.pos.set(spawn.x, this.floorY, spawn.z);
    this.group.position.copy(this.pos);
    this.group.rotation.y = 0;
    this.yaw = 0;
    this.state = 'dormant';
    this.visible = false;
    this.group.visible = false;
    this.path = [];
    this.pathIndex = 0;
    this.lastSeenTime = -999;
    this.emergeTimer = 0;
    this.danger = 0;
    this.ringTimer = 0;
    this.repathTime = 0;
  }

  reveal(fromWardrobe = false, force = false) {
    if (!this.awake && !force) return;
    if (this.state !== 'dormant') return;
    this.group.visible = true;
    this.visible = true;
    this.state = 'emerge';
    this.emergeTimer = 0;
    this.path = [];
    this.pathIndex = 0;
    if (this.audio) {
      this.audio.growl();
      this.audio.bell(0.055);
    }
    if (fromWardrobe && this.room) {
      // Step out of the wardrobe toward the room center.
      const center = this.world.roomCenterWorld(this.room);
      this.path = [center];
    }
  }

  hear(pos, radius, source = 'noise') {
    if (!this.awake) return;
    if (this.state === 'dormant') {
      if (this.room && this.world.getRoomAt(pos) === this.room) this.reveal();
      return;
    }
    if (this.state === 'chase') return;
    const d = this.pos.distanceTo(pos);
    if (d < radius * this.hearingMul) {
      this.state = 'investigate';
      this.investigatePos.copy(pos);
      this.path = this.buildPath(pos);
      this.pathIndex = 0;
      this.searchTimer = 0;
    }
  }

  buildPath(target) {
    const a = this.world.getRoomAt(this.pos);
    const b = this.world.getRoomAt(target);
    const points = [];
    if (a && b && a === b) {
      const screen = a.entryScreen;
      if (screen) {
        const from = a.group.worldToLocal(this.pos.clone());
        const to = a.group.worldToLocal(target.clone());
        const crossing = (from.z < screen.z && to.z > screen.z) || (from.z > screen.z && to.z < screen.z);
        if (crossing) {
          // Walk around the L-screen through its open side, never through it.
          const openX = -screen.side * (a.width / 2 + screen.inner) / 2;
          points.push(a.group.localToWorld(new THREE.Vector3(openX, 0, screen.z + (from.z < screen.z ? 0.12 : -0.12))));
        }
      }
      points.push(target.clone());
    } else if (a && !b) {
      if (a.entryScreen) {
        const s = a.entryScreen;
        const openX = -s.side * (a.width / 2 + s.inner) / 2;
        points.push(a.group.localToWorld(new THREE.Vector3(openX, 0, s.z + 0.12)));
      }
      points.push(this.world.roomDoorWorld(a));
      points.push(target.clone());
    } else if (!a && b) {
      points.push(this.world.roomDoorWorld(b));
      if (b.entryScreen) {
        const s = b.entryScreen;
        const openX = -s.side * (b.width / 2 + s.inner) / 2;
        points.push(b.group.localToWorld(new THREE.Vector3(openX, 0, s.z + 0.12)));
      }
      points.push(target.clone());
    } else if (a && b && a !== b) {
      points.push(this.world.roomDoorWorld(a));
      points.push(this.world.roomDoorWorld(b));
      points.push(target.clone());
    } else {
      points.push(target.clone());
    }
    return points;
  }

  openNearbyDoors() {
    for (const door of this.world.doors) {
      if (door.open) continue;
      if (Math.abs((door.group.position.y || 0) - this.pos.y) > 1.4) continue;
      const dx = door.group.position.x - this.pos.x;
      const dz = door.group.position.z - this.pos.z;
      if (dx * dx + dz * dz < 5.8) this.world.openDoor(door);
    }
  }

  followPath(dt, speed) {
    if (!this.path.length || this.pathIndex >= this.path.length) return true;
    const target = this.path[this.pathIndex];
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const dy = target.y - this.pos.y;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.3 && Math.abs(dy) < 0.4) {
      this.pathIndex++;
      return this.pathIndex >= this.path.length;
    }
    const step = Math.min(dist, speed * dt);
    if (dist > 0.001) {
      this.pos.x += (dx / dist) * step;
      this.pos.z += (dz / dist) * step;
      const desiredYaw = Math.atan2(dx, dz);
      this.yaw = angleLerp(this.yaw, desiredYaw, Math.min(1, dt * 6));
    }
    this.pos.y += Math.max(-speed * dt, Math.min(speed * dt, dy));
    if (this.confine) {
      this.pos.x = Math.max(this.confine.minX, Math.min(this.confine.maxX, this.pos.x));
      this.pos.z = Math.max(this.confine.minZ, Math.min(this.confine.maxZ, this.pos.z));
      this.pos.y = Math.max(this.confine.minY, Math.min(this.confine.maxY, this.pos.y));
    }
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.openNearbyDoors();
    return false;
  }

  startPatrol() {
    this.state = 'patrol';
    this.path = [];
    this.pathIndex = 0;
    this.patrolWait = 0.5 + Math.random() * 1.5;
  }

  patrol(dt) {
    if (this.patrolWait > 0) {
      this.patrolWait -= dt;
      this.yaw += dt * 0.5;
      this.group.rotation.y = this.yaw;
      return;
    }
    if (!this.path.length) {
      const points = [-18, -10, -2, 6, 14, 20, 12, 2, -8, -16];
      const x = points[this.patrolIndex % points.length];
      this.patrolIndex++;
      this.path = [new THREE.Vector3(x, this.floorY || 0, 0.15)];
      this.pathIndex = 0;
    }
    const done = this.followPath(dt, this.patrolSpeed);
    if (done) {
      this.path = [];
      this.patrolWait = 1.2 + Math.random() * 2.2;
    }
  }

  investigate(dt) {
    const done = this.followPath(dt, 1.35 * (this.chaseSpeed / 2.7));
    if (done) {
      this.state = 'search';
      this.searchTimer = 4.5;
      this.yaw += 0.7;
      this.group.rotation.y = this.yaw;
    }
  }

  search(dt, player) {
    this.searchTimer -= dt;
    this.yaw += dt * 0.9;
    this.group.rotation.y = this.yaw;
    if (this.canSee(player)) {
      this.beginChase(player);
      return;
    }
    if (this.searchTimer <= 0) this.startPatrol();
  }

  beginChase(player) {
    this.state = 'chase';
    this.lastSeen.copy(player.pos);
    this.lastSeenTime = this.t;
    this.path = this.buildPath(player.pos);
    this.pathIndex = 0;
    this.audio.growl();
  }

  stagger(duration = 2.0) {
    if (!this.awake) return;
    this.state = 'search';
    this.searchTimer = duration;
    this.path = [];
    this.pathIndex = 0;
    this.yaw += (Math.random() - 0.5) * 1.4;
  }

  chase(dt, player, game) {
    if (player.downed || player.imprisoned) {
      // 倒地/被关押的人不再有仇恨，怪物回到巡逻或搜索。
      this.state = 'search';
      this.searchTimer = 3.0;
      this.path = [];
      return;
    }
    const dist = this.pos.distanceTo(player.pos);

    if (player.hidden) {
      const sinceSeen = this.t - this.lastSeenTime;
      if (sinceSeen < 2.6) {
        // It saw you hide. It comes straight for the wardrobe.
        this.path = [player.pos.clone()];
        this.pathIndex = 0;
        this.followPath(dt, this.chaseSpeed * 0.85);
        if (this.pos.distanceTo(player.pos) < 1.15) game.onCaught('它看见你躲进了衣柜。');
        return;
      }
      this.state = 'search';
      this.searchTimer = 4.0;
      return;
    }

    if (this.canSee(player)) {
      this.lastSeen.copy(player.pos);
      this.lastSeenTime = this.t;
      if (this.t - this.repathTime > 0.25) {
        this.path = this.buildPath(player.pos);
        this.pathIndex = 0;
        this.repathTime = this.t;
      }
    }

    this.followPath(dt, this.chaseSpeed);

    if (this.pos.distanceTo(player.pos) < 1.18) {
      game.onCaught('它伸出手，把你按进了走廊的地毯里。');
      return;
    }

    if (!this.canSee(player) && this.t - this.lastSeenTime > 3.1) {
      this.state = 'search';
      this.searchTimer = 4.5;
      this.path = this.buildPath(this.lastSeen);
      this.pathIndex = 0;
    }
  }

  canSee(player) {
    if (!this.awake) return false;
    if (player.hidden || player.downed || player.imprisoned) return false;
    if (Math.abs((player.pos.y || 0) - this.pos.y) > 1.5) return false;
    const dx = player.pos.x - this.pos.x;
    const dz = player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.001) return true;

    const roomA = this.world.getRoomAt(this.pos);
    const roomB = this.world.getRoomAt(player.pos);
    if (roomA && roomB && roomA !== roomB) return false; // walls between rooms
    if (roomA !== roomB) {
      // A room-to-corridor sight line only works through the room's open door.
      const room = roomA || roomB;
      if (!room || !room.door || !room.door.open) return false;
    }

    let range = player.flashlightOn ? 12.0 : 9.2;
    if (player.crouching) range *= 0.72;
    if (dist > range) return false;

    // Walls, entry screens and bathroom partitions really block sight now.
    const eye = this._losFrom || (this._losFrom = new THREE.Vector3());
    const chest = this._losTo || (this._losTo = new THREE.Vector3());
    eye.set(this.pos.x, this.pos.y + 1.35, this.pos.z);
    chest.set(player.pos.x, player.pos.y + 1.15, player.pos.z);
    if (this.world.occluded && this.world.occluded(eye, chest)) return false;

    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const dot = (dx * fx + dz * fz) / dist;
    if (dist > 2.0 && dot < 0.38) return false;
    return true;
  }

  /** Keep the player out of the warden's body instead of letting them walk through. */
  blockPlayer(player) {
    if (!this.isWarden || !this.visible) return;
    if (player.hidden || player.downed || player.imprisoned) return;
    if (Math.abs((player.pos.y || 0) - this.pos.y) > 0.9) return;
    let dx = player.pos.x - this.pos.x;
    let dz = player.pos.z - this.pos.z;
    let d = Math.hypot(dx, dz);
    if (d >= 0.62) return;
    if (d < 0.001) {
      dx = Math.sin(this.yaw);
      dz = Math.cos(this.yaw);
      d = 1;
    }
    const push = 0.62 - d;
    player.pos.x += (dx / d) * push;
    player.pos.z += (dz / d) * push;
  }

  getDanger(player) {
    if (!this.awake) return 0;
    if (player.downed || player.imprisoned) return 0;
    if (this.state === 'dormant') {
      if (this.room && this.world.getRoomAt(player.pos) === this.room) return 0.35;
      return 0;
    }
    if (this.state === 'chase') return 1;
    const dist = this.pos.distanceTo(player.pos);
    if (dist < 5) return 0.8;
    if (dist < 10) return 0.5;
    if (dist < 16) return 0.25;
    return 0.1;
  }

  animate(dt) {
    const moving = this.state === 'patrol' || this.state === 'chase' || this.state === 'investigate' || this.state === 'emerge';
    const speedFactor = this.state === 'chase' ? 2.3 : 1.0;
    const swing = moving ? Math.sin(this.t * 8.2 * speedFactor) : Math.sin(this.t * 2.0) * 0.2;

    this.visual.position.y = moving ? Math.abs(Math.sin(this.t * 8.2 * speedFactor)) * 0.035 : 0;
    for (const arm of this.arms) {
      arm.pivot.rotation.x = swing * 0.55 * arm.side;
      arm.pivot.rotation.z = arm.side * (0.08 + Math.abs(swing) * 0.04);
      arm.fore.rotation.x = -0.15 + swing * 0.2;
    }
    this.head.rotation.z = Math.sin(this.t * 1.8) * 0.045;
    this.head.rotation.x = this.state === 'chase' ? 0.15 : 0;
    const eyeHex = this.state === 'chase' ? 0xff6b3d : 0xffb15e;
    this.eyeMat.color.setHex(eyeHex);
    for (const gm of this.eyeGlowMats || []) {
      gm.color.setHex(eyeHex);
      gm.opacity = this.state === 'chase' ? 0.9 : 0.5 + Math.sin(this.t * 2.7) * 0.06;
    }
    if (this.robe) this.robe.rotation.z = Math.sin(this.t * 1.7) * 0.008;
    if (this.mantle) this.mantle.rotation.z = Math.sin(this.t * 1.7 + 0.6) * 0.012;

    if (this.state === 'chase') {
      this.bell.rotation.z = Math.sin(this.t * 14) * 0.35;
      this.ringTimer -= dt;
      if (this.ringTimer <= 0 && this.audio) {
        this.audio.bell(0.032);
        this.ringTimer = 1.4;
      }
    } else if (this.state === 'dormant') {
      this.bell.rotation.z = 0;
    }
  }

  update(dt, player, game) {
    this.t += dt;
    this.danger = this.getDanger(player);
    if (!this.awake) return;

    if (this.state === 'dormant') {
      if (this.room && this.world.getRoomAt(player.pos) === this.room && !player.hidden) {
        const d = this.pos.distanceTo(player.pos);
        if (d < 4.2) this.reveal();
      }
      return;
    }

    this.animate(dt);

    // The corridor warden is a physical body: touching it hurts even while it
    // is patrolling, not only after it has entered the chase state.
    if (this.isWarden
        && !player.hidden && !player.downed && !player.imprisoned
        && Math.abs((player.pos.y || 0) - this.pos.y) < 1.0
        && this.pos.distanceTo(player.pos) < 0.92) {
      game.onCaught('走廊里的钟怪抓住了你。');
    }

    if (this.state === 'emerge') {
      this.emergeTimer += dt;
      this.followPath(dt, 1.25);
      if (this.emergeTimer > 0.75) {
        if (this.world.getRoomAt(player.pos) === this.room) this.beginChase(player);
        else this.startPatrol();
      }
      return;
    }

    if (this.state === 'patrol') {
      this.patrol(dt);
      if (this.canSee(player)) this.beginChase(player);
      return;
    }

    if (this.state === 'investigate') {
      this.investigate(dt);
      if (this.canSee(player)) this.beginChase(player);
      return;
    }

    if (this.state === 'search') {
      this.search(dt, player);
      return;
    }

    if (this.state === 'chase') {
      this.chase(dt, player, game);
    }
  }
}