import * as THREE from 'three';
import type { DishName } from './dishFor';
import { isLoose, scatter, type Grains } from './grains';

const VERTEX = `
  attribute vec3 toPosition, fromNormal, toNormal;
  attribute vec4 fromColour, toColour, dice; // dice.w is 1 for a loose grain
  uniform float time, progress, grainSize, lift, push;
  uniform vec3 touch;
  varying vec3 tint, light;
  varying float glow;

  void main() {
    float loose = dice.w;
    float t = clamp(progress * 1.7 - dice.x * 0.7, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 p = mix(position, toPosition, t);
    vec3 n = normalize(mix(fromNormal, toNormal, t) + 1e-4);

    // Between two dishes, grains lift off and swirl.
    float air = sin(t * 3.14159) * lift * (1.0 - loose);
    float turn = air * (1.6 + dice.y * 2.6), c = cos(turn), s = sin(turn);
    p.xz = mat2(c, -s, s, c) * p.xz * (1.0 + air * (0.25 + dice.z * 1.5));
    p.y += air * (0.2 + dice.y * 2.3) + air * sin(time * 1.4 + dice.z * 6.28) * 0.12;

    vec4 colour = mix(fromColour, toColour, t);
    glow = colour.a;
    p += glow * vec3(sin(time * 7.0 + p.y * 9.0) * 0.015, 0.0, cos(time * 6.0 + p.y * 8.0) * 0.015);

    vec4 world = modelMatrix * vec4(p, 1.0);
    vec3 facing = normalize(mat3(modelMatrix) * n);

    // Grains move away from the pointer.
    vec3 away = world.xyz - touch;
    float near = exp(-dot(away, away) * 2.6) * push;
    world.xyz += (normalize(away + vec3(0.001)) * 0.55 + (dice.xyz - 0.5) * 0.5) * near * (1.0 - loose * 0.7);

    vec4 view = viewMatrix * world;
    vec3 eye = normalize(cameraPosition - world.xyz);
    float seen = max(step(-0.3, dot(facing, eye)), max(step(0.02, air), max(loose, glow)));
    gl_Position = projectionMatrix * view;
    gl_PointSize = grainSize * (0.8 + dice.z * 0.6) / -view.z * mix(1.0, 0.62, loose) * seen;

    vec3 key = normalize(vec3(-0.55, 0.95, 0.6)), rim = normalize(vec3(0.75, 0.35, -0.75));
    float k = max(dot(facing, key), 0.0), r = pow(max(dot(facing, rim), 0.0), 1.6);
    float edge = pow(1.0 - abs(dot(facing, eye)), 2.5);
    float low = mix(smoothstep(-0.1, 0.9, p.y) * 0.35 + 0.65, 1.0, loose);
    tint = colour.rgb * (vec3(0.16, 0.2, 0.19) + k * vec3(1.55, 1.38, 1.12) + r * vec3(0.95, 0.5, 0.2)) * low + edge * r * vec3(0.5, 0.24, 0.08);
    tint = mix(tint, colour.rgb * 2.4, glow) * mix(1.0, smoothstep(10.5, 2.0, length(world.xz)), loose);
    light = normalize(mat3(viewMatrix) * key);
  }`;

const FRAGMENT = `
  varying vec3 tint, light;
  varying float glow;

  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    q.y = -q.y;
    float r = dot(q, q);
    if (r > 1.0) discard;
    vec3 n = vec3(q, sqrt(1.0 - r));
    float shine = pow(max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0), 24.0) * 0.13 * (1.0 - glow) * length(tint);
    gl_FragColor = vec4(tint * mix(0.55 + max(dot(n, light), 0.0) * 0.65, 1.0, glow) + shine, 1.0);
    #include <colorspace_fragment>
  }`;

/** Where the dish sits: x and y as a share of half the screen, and how far away it is. */
export interface Place { x: number; y: number; distance: number }

export interface SpiceScene {
  show(dish: DishName): void;
  place(place: Place): void;
  /** Stops drawing while something covers the dish. */
  sleep(asleep: boolean): void;
  dispose(): void;
}

const MORPH_SECONDS = 2.1;
const FIRST_SECONDS = 2.8;
/** Shares of the grains to draw. Slower devices step down until they keep up. */
const QUALITY = [1, 0.62, 0.38];

export function createSpiceScene(canvas: HTMLCanvasElement, isStill: boolean): SpiceScene {
  const isSmall = () => window.innerWidth <= 760;
  const count = isSmall() ? 70_000 : 125_000;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const table = new THREE.Group();
  scene.add(table);

  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const added = new THREE.BufferAttribute(new Float32Array(count * size), size);
    geometry.setAttribute(name, added);
    return added;
  };
  const from = { position: attribute('position', 3), normal: attribute('fromNormal', 3), colour: attribute('fromColour', 4) };
  const to = { position: attribute('toPosition', 3), normal: attribute('toNormal', 3), colour: attribute('toColour', 4) };
  const dice = attribute('dice', 4);
  for (let i = 0; i < count; i++) dice.setXYZW(i, Math.random(), Math.random(), Math.random(), Number(isLoose(i)));

  const uniforms = {
    time: { value: 0 }, progress: { value: 0 }, grainSize: { value: 1 }, lift: { value: 1 }, push: { value: 0 }, touch: { value: new THREE.Vector3(99, 99, 99) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  table.add(points);

  const ready = new Map<DishName, Grains>();
  const grainsOf = (dish: DishName) => {
    const known = ready.get(dish) ?? scatter(dish, count);
    // Keeps the last few, so going back and forth is instant without filling a phone's memory.
    ready.delete(dish);
    ready.set(dish, known);
    if (ready.size > 4) ready.delete(ready.keys().next().value!);
    return known;
  };
  const load = (target: typeof from, grains: Grains) => {
    for (const key of ['position', 'normal', 'colour'] as const) {
      target[key].array.set(grains[key]);
      target[key].needsUpdate = true;
    }
  };

  let current: DishName | undefined;
  let morph: { start: number; seconds: number } | null = null;
  let spin = -0.35;
  let now = 0;
  let where: Place | null = null;
  let aim: Place = { x: 0, y: 0, distance: 10 };
  let pointer = { x: 0, y: 0, isOver: false };
  let quality = 0;
  let slowness: number[] = [];
  let request = 0;
  let isAsleep = false;

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio, quality ? 1.25 : 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    uniforms.grainSize.value = window.innerHeight * ratio * (isSmall() ? 0.073 : 0.055) / Math.sqrt(QUALITY[quality]);
    geometry.setDrawRange(0, Math.floor(count * QUALITY[quality]));
  };

  const ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), centre = new THREE.Vector3(0, 1, 0);
  const followPointer = () => {
    ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(hit).negate(), centre);
    if (ray.ray.intersectPlane(plane, hit)) uniforms.touch.value.lerp(hit.addScaledVector(ray.ray.direction, -1.1), 0.2);
  };

  const draw = (step: number) => {
    const ease = where && !isStill ? 1 - Math.exp(-step * 4.5) : 1;
    const last: Place = where ?? aim;
    where = {
      x: last.x + (aim.x - last.x) * ease,
      y: last.y + (aim.y - last.y) * ease,
      distance: last.distance + (aim.distance - last.distance) * ease,
    };
    table.rotation.y = spin + pointer.x * 0.25;
    const tilt = 0.43 - pointer.y * 0.06;
    camera.position.set(0, Math.sin(tilt) * where.distance + 1, Math.cos(tilt) * where.distance);
    camera.lookAt(centre);
    const { innerWidth: width, innerHeight: height } = window;
    camera.setViewOffset(width, height, (-where.x * width) / 2, (where.y * height) / 2, width, height);
    if (pointer.isOver) followPointer();
    uniforms.push.value += (Number(pointer.isOver && !isStill) - uniforms.push.value) * 0.08;
    renderer.render(scene, camera);
  };

  /** Drops to fewer grains if this device can't keep up. */
  const watchSpeed = (step: number) => {
    if (quality === QUALITY.length - 1 || step > 0.25) return;
    slowness.push(step);
    if (slowness.length < 50) return;
    const typical = slowness.sort((a, b) => a - b)[25];
    slowness = [];
    if (typical > 0.03) {
      quality += 1;
      resize();
    }
  };

  const loop = (milliseconds: number) => {
    request = requestAnimationFrame(loop);
    const time = milliseconds / 1000;
    const gap = now ? time - now : 0;
    now = time;
    const step = Math.min(0.05, gap);
    if (morph) {
      uniforms.progress.value = Math.min(1, (time - morph.start) / morph.seconds);
      if (uniforms.progress.value === 1) morph = null;
    }
    uniforms.time.value = time % 1000;
    spin += step * 0.16;
    if (gap) watchSpeed(gap);
    draw(step);
  };
  const update = () => {
    cancelAnimationFrame(request);
    now = 0;
    if (isAsleep || document.hidden) return;
    if (isStill) draw(0);
    else request = requestAnimationFrame(loop);
  };

  const onResize = () => { resize(); if (isStill) update(); };
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || isStill) return;
    pointer = { x: (event.clientX / window.innerWidth) * 2 - 1, y: 1 - (event.clientY / window.innerHeight) * 2, isOver: true };
  };
  const onLeave = () => { pointer = { ...pointer, isOver: false }; };
  window.addEventListener('resize', onResize);
  window.addEventListener('pointermove', onPointer);
  document.documentElement.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', update);
  resize();
  update();

  return {
    show(dish) {
      if (dish === current) return;
      const next = grainsOf(dish);
      const time = performance.now() / 1000;
      if (current) {
        // Starts from whichever dish the grains are closer to.
        if (!morph || uniforms.progress.value >= 0.5) load(from, grainsOf(current));
        uniforms.lift.value = 1;
        morph = { start: time, seconds: MORPH_SECONDS };
      } else {
        // The first dish gathers out of the air.
        const position = next.position.slice();
        for (let i = 0; i < count; i++) {
          if (isLoose(i)) continue;
          const angle = Math.random() * Math.PI * 2, radius = 3 + Math.random() * 7;
          position.set([Math.cos(angle) * radius, Math.random() * 5 - 0.5, Math.sin(angle) * radius], i * 3);
        }
        load(from, { ...next, position });
        uniforms.lift.value = 0.5;
        morph = { start: time, seconds: FIRST_SECONDS };
      }
      load(to, next);
      current = dish;
      uniforms.progress.value = isStill ? 1 : 0;
      if (isStill) { morph = null; update(); }
    },
    place(place) {
      aim = place;
      if (isStill) update();
    },
    sleep(asleep) {
      if (asleep === isAsleep) return;
      isAsleep = asleep;
      update();
    },
    dispose() {
      cancelAnimationFrame(request);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', update);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
