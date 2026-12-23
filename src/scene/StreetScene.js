// Street-level view of a ride, drawn with Three.js: the route's real buildings and roads at night,
// street lamps, weather and the rider. It owns its canvas and WebGL context; destroy() frees both.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, FogExp2, Group, HemisphereLight,
  IcosahedronGeometry, InstancedMesh, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Points, Quaternion,
  Scene, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, WebGLRenderer, PointsMaterial,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createPath, createTracker, headingAt, turnTowards } from "./path.js";
import { decodeTile, fetchTile, madeUpBlocks, tileAt, tilesAlong } from "./tiles.js";
import { areaGeometry, buildingGeometry, routeGeometry, streetGeometry, treePlaces } from "./geometry.js";
import { applyLook, buildingMaterial, createUniforms, flatMaterial, LAMP_EVERY, LAMP_SIDE, rainMaterial, roadMaterial, skyMaterial, snowMaterial } from "./materials.js";
import { createCyclist } from "./cyclist.js";

const AHEAD = 900, BEHIND = 250;
const DROPS = 4200, FLAKES = 2600;
const MAX_PIXEL_RATIO = 1.5;

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.18, "rgba(255,255,255,.55)");
  r.addColorStop(0.5, "rgba(255,255,255,.12)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
function labelTexture(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d"), font = '600 44px "Inter Variable", Inter, sans-serif';
  g.font = font;
  let name = text;
  while (name.length > 4 && g.measureText(name).width > 560) name = `${name.slice(0, -2).trimEnd()}…`;
  c.width = Math.ceil(g.measureText(name).width) + 56;
  c.height = 84;
  g.font = font;
  g.textBaseline = "middle";
  g.beginPath();
  g.roundRect(3, 3, c.width - 6, 78, 26);
  g.fillStyle = "rgba(12,16,26,.82)";
  g.fill();
  g.strokeStyle = "rgba(255,200,97,.6)";
  g.lineWidth = 3;
  g.stroke();
  g.fillStyle = "#ffe2a8";
  g.fillText(name, 28, 44);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return { texture: t, ratio: c.width / c.height };
}
function randomPoints(count) {
  const a = new Float32Array(count * 3);
  for (let i = 0; i < a.length; i++) a[i] = Math.random();
  return a;
}

export class StreetScene {
  constructor(canvas, { route, sky = "clear", meters = 0, onStatus = () => {} }) {
    this.canvas = canvas;
    this.onStatus = onStatus;
    this.path = createPath(route.points);
    this.tracker = createTracker(meters);
    this.state = { meters, speed: 0, cadence: 0, cinema: false, padding: { top: 0, bottom: 0 } };
    this.uniforms = createUniforms();
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(this.ratio);
    this.scene = new Scene();
    this.scene.fog = new FogExp2(0x0c1526, 0.004);
    this.camera = new PerspectiveCamera(58, 1, 0.3, 1500);
    this.eye = new Vector3();
    this.flash = 0;
    this.weight = { frames: 0, time: 0 };
    this.tiles = new Map();
    this.aborter = new AbortController();

    this.build();
    this.setSky(sky);
    this.resize();
    this.placeCamera(1);
    this.loadAround();
    this.previous = performance.now();
    this.renderer.setAnimationLoop((now) => this.frame(now));
  }

  build() {
    const { scene, uniforms, path } = this;
    const flat = (geometry, material, order) => {
      const m = new Mesh(geometry, material);
      m.renderOrder = order; // flat layers are painted in order without depth, so they can't flicker
      m.frustumCulled = false;
      scene.add(m);
      return m;
    };
    this.dome = flat(new SphereGeometry(900, 32, 16), skyMaterial(uniforms), -10);
    this.ground = flat(new PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2), flatMaterial(uniforms, 0x0b111c), -9);
    this.road = flat(routeGeometry(path), roadMaterial(uniforms), -5);
    this.materials = {
      building: Object.assign(buildingMaterial(uniforms), { side: DoubleSide }),
      street: Object.assign(flatMaterial(uniforms, 0x151d2c, { sheen: 0.25 }), { side: DoubleSide }),
      park: Object.assign(flatMaterial(uniforms, 0x0c1f1a), { side: DoubleSide }),
      water: Object.assign(flatMaterial(uniforms, 0x0a1c33, { sheen: 1 }), { side: DoubleSide }),
      crown: new MeshLambertMaterial({ color: 0x2c4a3c, flatShading: true }),
      trunk: new MeshLambertMaterial({ color: 0x2b2622 }),
    };
    this.road.material.side = DoubleSide;
    this.treeShapes = {
      trunk: new CylinderGeometry(0.12, 0.2, 3, 6).translate(0, 1.5, 0),
      crown: mergeGeometries([new IcosahedronGeometry(1.9, 1).translate(0, 4.4, 0), new IcosahedronGeometry(1.35, 1).translate(0.8, 5.6, 0.4), new IcosahedronGeometry(1.2, 1).translate(-0.9, 5.2, -0.5)]),
    };

    scene.add(new HemisphereLight(0x9db8e6, 0x4a3526, 1.5));
    const key = new DirectionalLight(0xffd2a1, 1.3);
    key.position.set(5, 9, 6);
    scene.add(key);

    this.glow = glowTexture();
    this.buildLamps();
    this.rider = createCyclist(this.glow);
    scene.add(this.rider.object);

    const rain = new BufferGeometry(), seeds = randomPoints(DROPS), pairs = new Float32Array(DROPS * 6), ends = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      pairs.set(seeds.subarray(i * 3, i * 3 + 3), i * 6);
      pairs.set(seeds.subarray(i * 3, i * 3 + 3), i * 6 + 3);
      ends[i * 2 + 1] = 1;
    }
    rain.setAttribute("position", new BufferAttribute(pairs, 3));
    rain.setAttribute("aEnd", new BufferAttribute(ends, 1));
    this.rain = new LineSegments(rain, rainMaterial(uniforms));
    const snow = new BufferGeometry();
    snow.setAttribute("position", new BufferAttribute(randomPoints(FLAKES), 3));
    this.snow = new Points(snow, snowMaterial(uniforms));
    for (const p of [this.rain, this.snow]) {
      p.frustumCulled = false;
      p.renderOrder = 10;
      scene.add(p);
    }

    this.landmarks = new Group();
    scene.add(this.landmarks);
  }

  buildLamps() {
    const { path, scene } = this, count = Math.floor(path.length / LAMP_EVERY) + 3;
    const pole = mergeGeometries([new CylinderGeometry(0.05, 0.09, 6.4, 6).translate(0, 3.2, 0), new CylinderGeometry(0.035, 0.045, 1.9, 6).rotateZ(Math.PI / 2 - 0.12).translate(-0.9, 6.45, 0)]);
    const poles = new InstancedMesh(pole, new MeshLambertMaterial({ color: 0x55617a }), count);
    const bulbs = new Float32Array(count * 3), turn = new Quaternion(), up = new Vector3(0, 1, 0), one = new Vector3(1, 1, 1);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1, m = i * LAMP_EVERY, [x, z] = path.at(m), [dx, dz] = path.direction(m);
      const px = x - dz * LAMP_SIDE * side, pz = z + dx * LAMP_SIDE * side;
      turn.setFromAxisAngle(up, Math.atan2(-dx * side, -dz * side));
      poles.setMatrixAt(i, new Matrix4().compose(new Vector3(px, 0, pz), turn, one));
      bulbs.set([px + dz * side * 1.8, 6.5, pz - dx * side * 1.8], i * 3);
    }
    poles.frustumCulled = false;
    const light = new BufferGeometry();
    light.setAttribute("position", new BufferAttribute(bulbs, 3));
    const lights = new Points(light, new PointsMaterial({ map: this.glow, color: 0xffb873, size: 4.2, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    lights.frustumCulled = false;
    scene.add(poles, lights);
  }

  setRide({ meters, speed, cadence }) {
    Object.assign(this.state, { meters, speed: speed / 3.6, cadence });
  }
  setView({ cinema, padding }) {
    Object.assign(this.state, { cinema, padding });
  }
  setSky(sky) {
    const look = applyLook(this.uniforms, sky);
    this.scene.fog.color.setHex(look.fog);
    this.scene.fog.density = look.density;
    this.rain.visible = look.rain > 0;
    this.rain.geometry.setDrawRange(0, Math.round(DROPS * look.rain) * 2);
    this.snow.visible = look.snow > 0;
  }
  strike() { this.flash = 1; }

  // A column of light and a name plate for each sight, so it can be seen coming from down the road.
  setLandmarks(list) {
    this.clear(this.landmarks);
    for (const l of list) {
      const [x, z] = this.path.project(...l.pos), { texture, ratio } = labelTexture(l.name);
      const beam = new Mesh(new CylinderGeometry(1.1, 1.8, 90, 16, 1, true).translate(0, 45, 0), new MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.1, blending: AdditiveBlending, side: DoubleSide, depthWrite: false, fog: false }));
      beam.position.set(x, 0, z);
      const label = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      label.position.set(x, 13, z);
      label.scale.set(2.6 * ratio, 2.6, 1);
      label.renderOrder = 20;
      label.userData.at = l.at;
      this.landmarks.add(beam, label);
    }
  }

  async loadAround() {
    const { path } = this, m = this.tracker.position;
    this.loadedAt = m;
    const wanted = new Set(tilesAlong(path, m - BEHIND, m + AHEAD));
    for (const [key, tile] of this.tiles) if (!wanted.has(key) && tile) { this.clear(tile); this.scene.remove(tile); this.tiles.delete(key); }
    let failed = 0;
    for (const key of wanted) {
      if (this.tiles.has(key)) continue;
      this.tiles.set(key, null);
      try {
        const data = await fetchTile(key, this.aborter.signal);
        if (this.gone) return;
        this.addTile(key, data ? decodeTile(data, key, path) : { buildings: [], roads: [], parks: [], water: [] });
      } catch (e) {
        if (this.gone) return;
        this.tiles.delete(key);
        failed++;
        console.warn("Street view tile failed:", key, e?.message);
      }
    }
    if (failed) this.standIn(m);
    else if (this.madeUp) { this.clear(this.madeUp); this.scene.remove(this.madeUp); this.madeUp = null; }
    this.onStatus(failed ? "offline" : "ready");
  }
  addTile(key, city) {
    const group = this.cityGroup(city, 0, this.path.length, key);
    this.tiles.set(key, group);
    this.scene.add(group);
  }
  standIn(m) {
    if (this.madeUp) { this.clear(this.madeUp); this.scene.remove(this.madeUp); }
    const from = m - BEHIND, to = m + AHEAD;
    this.madeUp = this.cityGroup(madeUpBlocks(this.path, from, to), from, to);
    this.scene.add(this.madeUp);
  }
  cityGroup(city, from, to, key = null) {
    const group = new Group(), { materials } = this;
    const add = (geometry, material, order = 0) => { const m = new Mesh(geometry, material); m.renderOrder = order; group.add(m); };
    if (city.parks.length) add(areaGeometry(city.parks), materials.park, -8);
    if (city.water.length) add(areaGeometry(city.water), materials.water, -7);
    if (city.roads.length) add(streetGeometry(city.roads), materials.street, -6);
    if (city.buildings.length) add(buildingGeometry(city.buildings), materials.building);
    // A tree belongs to the tile it stands in, so overlapping tiles don't plant it twice.
    const places = treePlaces(this.path, from, to, city).filter(({ elements: e }) => !key || tileAt(this.path, e[12], e[14]) === key);
    for (const part of ["trunk", "crown"]) {
      if (!places.length) break;
      const trees = new InstancedMesh(this.treeShapes[part], materials[part], places.length);
      places.forEach((p, i) => trees.setMatrixAt(i, p));
      trees.computeBoundingSphere();
      group.add(trees);
    }
    return group;
  }
  // Frees what a group owns. Materials and tree shapes are shared by every tile and stay.
  clear(group) {
    const shared = new Set(Object.values(this.materials));
    group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      else if (!o.isSprite) o.geometry?.dispose();
      if (o.material && !shared.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
    });
    group.clear();
  }

  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.size = [w, h];
    this.renderer.setSize(w, h, false);
    this.uniforms.uPixel.value = this.ratio * (h / 900);
    this.camera.aspect = w / h;
    this.camera.fov = w > h ? 48 : 60;
    this.camera.updateProjectionMatrix();
    this.shift = null;
  }

  placeCamera(ease) {
    const { path, camera, state } = this, m = this.tracker.position, t = this.uniforms.uTime.value;
    const film = (this.film = (this.film ?? 0) + ((state.cinema ? 1 : 0) - (this.film ?? 0)) * Math.min(1, ease * 0.4));
    // Cinema: lower, further back and slowly drifting from side to side.
    const back = 6.4 + film * 1.6, height = 2.7 - film * 1.0, side = 0.7 + film * Math.sin(t * 0.16) * (camera.aspect < 1 ? 1 : 2.4);
    const [x, z] = path.at(m), wantedTurn = headingAt(path, m);
    // The camera swings round behind the rider instead of looking down the road, which on a
    // hairpin would leave the rider out of the picture. It turns quicker at higher ground speed.
    this.heading = this.heading === undefined || ease >= 1 ? wantedTurn : turnTowards(this.heading, wantedTurn, 1 - (1 - ease) ** Math.max(1, this.tracker.speed / 25));
    const dx = Math.cos(this.heading), dz = Math.sin(this.heading);
    camera.position.copy(this.eye.set(x - dx * back - dz * side, height, z - dz * back + dx * side));
    camera.lookAt(x + dx * 13, 0.7 + film * 1.1, z + dz * 13);
    // Keep the rider in the part of the screen the panels leave free.
    const [w, h] = this.size, wanted = (state.padding.bottom - state.padding.top) / 2;
    this.shift = this.shift === null || this.shift === undefined ? wanted : this.shift + (wanted - this.shift) * Math.min(1, ease * 0.6);
    camera.setViewOffset(w, h, 0, Math.min(this.shift, h * 0.26), w, h);
    this.uniforms.uEye.value.copy(this.eye);
    this.dome.position.copy(this.eye);
    this.ground.position.set(this.eye.x, 0, this.eye.z);
  }

  frame(now) {
    const dt = Math.min(0.1, (now - this.previous) / 1000);
    this.adapt(now - this.previous);
    this.previous = now;
    const { path, tracker, state, uniforms } = this;
    const m = Math.min(path.length, tracker.update(state.meters, dt));
    uniforms.uTime.value = (uniforms.uTime.value + dt) % 3600;
    uniforms.uRider.value = m;
    this.flash *= Math.exp(-dt * 5);
    uniforms.uFlash.value = this.flash * (Math.sin(this.flash * 23) > -0.2 ? 1 : 0.25);

    const [x, z] = path.at(m), [dx, dz] = path.direction(m), [nx, nz] = path.direction(m + 9);
    this.rider.object.position.set(x, 0, z);
    this.rider.object.rotation.y = Math.atan2(-dx, -dz);
    // Wheels follow the bike's own speed, not the faster ground speed of a compressed demo.
    this.rider.update(dt, { speed: state.speed, cadence: state.cadence, bend: (dx * nz - dz * nx) * -0.9 });
    this.placeCamera(1 - Math.exp(-dt * 5));

    for (const o of this.landmarks.children) {
      if (!o.isSprite) continue;
      const gap = Math.abs(o.userData.at - m);
      o.material.opacity = Math.max(0, Math.min(1, (360 - gap) / 120));
      o.visible = o.material.opacity > 0.01;
    }
    if (Math.abs(m - this.loadedAt) > 250) this.loadAround();
    this.renderer.render(this.scene, this.camera);
  }

  // Slow phone: draw fewer pixels first, then thin out the rain.
  adapt(ms) {
    if (ms > 500) return;
    const w = this.weight;
    w.frames++;
    w.time += ms;
    if (w.frames < 90) return;
    const average = w.time / w.frames;
    w.frames = w.time = 0;
    if (average < 36 || this.ratio <= 0.6) return;
    this.ratio = Math.max(0.6, this.ratio * 0.75);
    this.renderer.setPixelRatio(this.ratio);
    this.resize();
    const range = this.rain.geometry.drawRange;
    this.rain.geometry.setDrawRange(0, Math.floor(range.count * 0.35) * 2);
  }

  destroy() {
    this.gone = true;
    this.aborter.abort();
    this.renderer.setAnimationLoop(null);
    this.clear(this.scene);
    Object.values(this.materials).forEach((m) => m.dispose());
    Object.values(this.treeShapes).forEach((g) => g.dispose());
    this.glow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

