// The rider, built from simple shapes. Faces -z; the pedals turn with the bike's real cadence.
import { AdditiveBlending, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshLambertMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector3 } from "three";

const v = (x, y, z) => new Vector3(x, y, z);
const UP = v(0, 1, 0);
const WHEEL = 0.34, CRANK = 0.17, THIGH = 0.45, SHIN = 0.46;
const BOTTOM = v(0, 0.29, 0.06), HIP = v(0, 1.0, 0.24);

// Stretches a unit-long shape between two points.
function span(mesh, a, b) {
  const d = b.clone().sub(a), len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1));
  mesh.scale.y = len;
}
// Where the knee goes for a given hip and foot: always bending forwards.
function knee(hip, foot) {
  const dy = foot.y - hip.y, dz = foot.z - hip.z, d = Math.min(Math.hypot(dy, dz), THIGH + SHIN - 0.001);
  const along = (THIGH ** 2 - SHIN ** 2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, THIGH ** 2 - along ** 2));
  const uy = dy / d, uz = dz / d;
  return v((hip.x + foot.x) / 2, hip.y + uy * along - uz * out, hip.z + uz * along + uy * out);
}

export function createCyclist(glowTexture) {
  const root = new Group(), lean = new Group();
  root.add(lean);
  const paint = (color, emissive = 0) => new MeshLambertMaterial({ color, emissive });
  const frame = paint(0xdfe9f7, 0x26303f), black = paint(0x151a24, 0x05070a), jacket = paint(0xff6b4a, 0x4a1a10), tights = paint(0x1d2638, 0x0a0e18), skin = paint(0xd9a27e, 0x241710), helmet = paint(0x9fd3ff, 0x1c3448);
  const add = (geometry, material, parent = lean) => { const m = new Mesh(geometry, material); parent.add(m); return m; };
  const tube = (a, b, r, material, r2 = r) => { const m = add(new CylinderGeometry(r2, r, 1, 8), material); span(m, a, b); return m; };

  const rear = v(0, WHEEL, 0.5), front = v(0, WHEEL, -0.52), seat = v(0, 0.92, 0.24), head = v(0, 0.87, -0.36);
  const wheels = [rear, front].map((hub) => {
    const w = new Group();
    w.position.copy(hub);
    add(new TorusGeometry(WHEEL - 0.015, 0.018, 8, 36).rotateY(Math.PI / 2), black, w);
    add(new TorusGeometry(WHEEL - 0.045, 0.008, 6, 36).rotateY(Math.PI / 2), frame, w);
    for (let i = 0; i < 5; i++) add(new CylinderGeometry(0.003, 0.003, WHEEL * 1.85, 4).rotateX((i * Math.PI) / 5), frame, w);
    lean.add(w);
    return w;
  });
  tube(BOTTOM, seat, 0.017, frame);
  tube(BOTTOM, head, 0.021, frame);
  tube(v(0, 0.83, 0.21), head, 0.016, frame);
  tube(head, v(0, 0.97, -0.33), 0.016, black);
  for (const s of [-1, 1]) {
    tube(v(0.045 * s, BOTTOM.y, BOTTOM.z), v(0.05 * s, rear.y, rear.z), 0.009, frame);
    tube(v(0.02 * s, 0.83, 0.21), v(0.05 * s, rear.y, rear.z), 0.008, frame);
    tube(v(0.03 * s, head.y - 0.06, head.z), v(0.05 * s, front.y, front.z), 0.011, black);
    tube(v(0.2 * s, 0.97, -0.44), v(0.21 * s, 0.86, -0.42), 0.014, black);
  }
  tube(v(-0.21, 0.97, -0.42), v(0.21, 0.97, -0.42), 0.014, black);
  add(new CapsuleGeometry(0.05, 0.16, 4, 8).rotateX(Math.PI / 2), black).position.set(0, 0.95, 0.25);

  // Body
  const chest = v(0, 1.4, -0.14);
  const torso = add(new CapsuleGeometry(0.15, 0.36, 6, 14), jacket);
  torso.scale.set(1.08, 1, 0.82);
  torso.position.copy(HIP).lerp(chest, 0.55);
  torso.quaternion.setFromUnitVectors(UP, chest.clone().sub(HIP).normalize());
  add(new SphereGeometry(0.155, 14, 10), tights).position.copy(HIP);
  add(new SphereGeometry(0.1, 14, 12), skin).position.set(0, 1.6, -0.27);
  const hat = add(new SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), helmet);
  hat.position.set(0, 1.615, -0.25);
  hat.scale.set(0.95, 1, 1.25);
  for (const s of [-1, 1]) {
    const shoulder = v(0.17 * s, 1.4, -0.12), elbow = v(0.225 * s, 1.18, -0.24), hand = v(0.2 * s, 0.985, -0.43);
    tube(shoulder, elbow, 0.05, jacket, 0.042);
    tube(elbow, hand, 0.042, jacket, 0.034);
    add(new SphereGeometry(0.055, 10, 8), jacket).position.copy(shoulder);
    add(new SphereGeometry(0.04, 8, 6), black).position.copy(hand);
  }
  // Reflective strip, so the rider reads against dark streets.
  const strip = add(new CylinderGeometry(0.168, 0.168, 0.035, 16, 1, true), paint(0xffffff, 0x9fb4cc));
  strip.position.copy(torso.position);
  strip.quaternion.copy(torso.quaternion);
  strip.scale.set(1.08, 1, 0.84);

  const legs = [-1, 1].map((s) => ({
    side: s,
    thigh: add(new CylinderGeometry(0.058, 0.082, 1, 10), tights),
    joint: add(new SphereGeometry(0.06, 10, 8), tights),
    shin: add(new CylinderGeometry(0.036, 0.057, 1, 10), tights),
    crank: add(new CylinderGeometry(0.011, 0.011, 1, 6), black),
    shoe: add(new CapsuleGeometry(0.036, 0.14, 4, 8).rotateX(Math.PI / 2), frame),
  }));

  const glow = (color, size, x, y, z) => {
    const s = new Sprite(new SpriteMaterial({ map: glowTexture, color, blending: AdditiveBlending, transparent: true, depthWrite: false }));
    s.scale.set(size, size, 1);
    s.position.set(x, y, z);
    lean.add(s);
    return s;
  };
  add(new SphereGeometry(0.022, 8, 6), new MeshLambertMaterial({ color: 0xff2030, emissive: 0xff2030 })).position.set(0, 0.8, 0.3);
  const tail = glow(0xff2638, 0.55, 0, 0.8, 0.34);
  glow(0xdcebff, 0.5, 0, 0.95, -0.52);

  let turn = 0, roll = 0, time = 0;
  return {
    object: root,
    update(dt, { speed, cadence, bend }) {
      time += dt;
      turn += (cadence / 60) * 2 * Math.PI * dt;
      roll += (speed / WHEEL) * dt;
      wheels.forEach((w) => (w.rotation.x = -roll));
      for (const leg of legs) {
        const a = turn + (leg.side > 0 ? 0 : Math.PI), x = 0.09 * leg.side;
        const pedal = v(x, BOTTOM.y + Math.cos(a) * CRANK, BOTTOM.z - Math.sin(a) * CRANK);
        const ankle = v(x, pedal.y + 0.07, pedal.z + 0.05), hip = v(x, HIP.y - 0.03, HIP.z), k = knee(hip, ankle);
        span(leg.thigh, hip, k);
        span(leg.shin, k, ankle);
        leg.joint.position.copy(k);
        span(leg.crank, v(0.05 * leg.side, BOTTOM.y, BOTTOM.z), v(0.05 * leg.side, pedal.y, pedal.z));
        leg.shoe.position.set(x, pedal.y + 0.035, pedal.z - 0.02);
      }
      lean.rotation.z += (Math.max(-0.35, Math.min(0.35, bend)) + Math.sin(turn) * 0.012 * Math.min(1, cadence / 60) - lean.rotation.z) * Math.min(1, dt * 4);
      tail.material.opacity = 0.55 + 0.45 * (Math.sin(time * 9) > 0 ? 1 : 0.2);
    },
  };
}
