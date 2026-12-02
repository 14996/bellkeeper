/* Procedural night-porter body.
   Used both for the local first-person body and for LAN teammates.  No
   external model files: the whole character is built from primitives so it can
   never 404 on a machine without the art pack. */

import * as THREE from '../vendor/three.module.js';

const SKIN = 0xb09a7e;

function mat(color, rough = 0.92) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough });
}

export function createHumanoid({ coat = 0x5a4a36, accent = 0x8a6b45, skin = SKIN } = {}) {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  group.add(rig);

  const coatMat = mat(coat, 0.96);
  const trouserMat = mat(0x24282a, 1);
  const skinMat = mat(skin, 0.9);
  const shoeMat = mat(0x11100e, 0.8);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), coatMat);
  torso.position.y = 1.24;
  rig.add(torso);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.27), coatMat);
  belly.position.set(0, 0.91, 0.005);
  rig.add(belly);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.22), mat(accent, 0.8));
  collar.position.set(0, 1.54, 0);
  rig.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skinMat);
  neck.position.y = 1.585;
  rig.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
  head.scale.set(0.94, 1.08, 0.9);
  head.position.y = 1.72;
  rig.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(0x211a13, 1));
  hair.position.y = 1.755;
  hair.scale.set(1.01, 0.82, 1.02);
  rig.add(hair);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.1, 10), mat(0x1b1d1c, 0.9));
  cap.position.y = 1.84;
  rig.add(cap);

  function arm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 1.46, 0);
    rig.add(pivot);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.32, 0.14), coatMat);
    upper.position.y = -0.16;
    pivot.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.32;
    pivot.add(elbow);
    const fore = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.3, 0.12), coatMat);
    fore.position.y = -0.15;
    elbow.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), skinMat);
    hand.position.y = -0.33;
    elbow.add(hand);
    return { pivot, elbow, hand };
  }
  const leftArm = arm(-1);
  const rightArm = arm(1);

  function leg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.12, 0.78, 0);
    rig.add(pivot);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.18), trouserMat);
    thigh.position.y = -0.19;
    pivot.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.38;
    pivot.add(knee);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.16), trouserMat);
    shin.position.y = -0.17;
    knee.add(shin);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.3), shoeMat);
    shoe.position.set(0, -0.36, -0.06);
    knee.add(shoe);
    return { pivot, knee, shoe };
  }
  const leftLeg = leg(-1);
  const rightLeg = leg(1);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.055, 0.275), mat(0x171411, 0.7));
  belt.position.y = 1.02;
  rig.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.045, 0.02), mat(0xc3a05b, 0.4));
  buckle.position.set(0, 1.02, -0.145);
  rig.add(buckle);

  group.userData.avatar = {
    rig, torso, head, hair, cap, leftArm, rightArm, leftLeg, rightLeg,
    downed: false, phase: 0,
  };
  return group;
}

export function setHumanoidDowned(group, downed) {
  const a = group.userData.avatar;
  if (!a || a.downed === downed) return;
  a.downed = downed;
  a.rig.rotation.x = downed ? -Math.PI / 2 : 0;
  a.rig.rotation.z = downed ? 0.08 : 0;
  a.rig.position.y = downed ? 0.26 : 0;
  if (downed) {
    a.leftArm.pivot.rotation.z = -0.4;
    a.rightArm.pivot.rotation.z = 0.4;
    a.leftLeg.pivot.rotation.x = -0.1;
    a.rightLeg.pivot.rotation.x = 0.1;
  }
}

export function animateHumanoid(group, { moving = false, sprinting = false, crouch = false, downed = false, dt = 0.016, phase = 0 } = {}) {
  const a = group.userData.avatar;
  if (!a) return;
  setHumanoidDowned(group, downed);
  if (downed) {
    a.phase += dt * (moving ? 4.2 : 1.2);
    const s = Math.sin(a.phase);
    a.leftArm.pivot.rotation.x = s * 0.16;
    a.rightArm.pivot.rotation.x = -s * 0.16;
    return;
  }
  const speed = moving ? (sprinting ? 11 : 7) : 1.2;
  a.phase += dt * speed;
  const swing = moving ? (sprinting ? 0.75 : 0.5) : 0.03;
  const s = Math.sin(a.phase);
  a.leftArm.pivot.rotation.x = s * swing;
  a.rightArm.pivot.rotation.x = -s * swing;
  a.leftLeg.pivot.rotation.x = -s * swing * 0.9;
  a.rightLeg.pivot.rotation.x = s * swing * 0.9;
  a.leftLeg.knee.rotation.x = Math.max(0, s) * 0.35;
  a.rightLeg.knee.rotation.x = Math.max(0, -s) * 0.35;
  a.rig.position.y = crouch ? -0.33 : 0;
  a.rig.rotation.x = crouch ? 0.1 : 0;
  a.torso.rotation.z = moving ? s * 0.02 : 0;
}

export function makeHeldItem(type) {
  const group = new THREE.Group();
  if (type === 'medkit') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.2), mat(0xd8d2c2, 0.7));
    group.add(body);
    for (const rot of [0, Math.PI / 2]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.035, 0.035), mat(0x9d2f28, 0.6));
      cross.rotation.y = rot;
      cross.position.y = 0.095;
      group.add(cross);
    }
  } else if (type === 'energy') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.22, 10), mat(0x8a7632, 0.45));
    group.add(can);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 10), mat(0xc3a05b, 0.35));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    group.add(ring);
  } else if (type === 'fuse') {
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.2, 8), mat(0xc9bda1, 0.55));
    fuse.rotation.z = Math.PI / 2;
    group.add(fuse);
    for (const x of [-0.11, 0.11]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 8), mat(0xc3a05b, 0.35));
      cap.rotation.z = Math.PI / 2;
      cap.position.x = x;
      group.add(cap);
    }
  } else if (type === 'tonic') {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.057, 0.18, 9), mat(0x4f6a52, 0.25));
    group.add(bottle);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.07, 8), mat(0xc3a05b, 0.35));
    neck.position.y = 0.125;
    group.add(neck);
  }
  return group;
}