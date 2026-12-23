import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import type { DishName } from './dishFor';
import { DISHES, type Part } from './dishes';

export interface Grains {
  position: Float32Array;
  normal: Float32Array;
  /** Red, green, blue, glow. */
  colour: Float32Array;
}

/** Every seventh grain lies loose on the table. The rest make the dish. */
export const isLoose = (index: number) => index % 7 === 6;

const SPICES = ['#d99a1c', '#b8331f', '#7a4a22', '#e8bf55', '#41663a', '#8f2417'].map(colour => new THREE.Color(colour));

function randomFrom(seed: number) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function areaOf({ geometry }: Part): number {
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let area = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    area += b.cross(c).length() / 2;
  }
  return area;
}

/** Scatters `count` grains over a dish and the table. Any first part of the result still looks like the whole dish. */
export function scatter(name: DishName, count: number): Grains {
  const random = randomFrom(7);
  const parts = DISHES[name](random);
  const grains: Grains = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), colour: new Float32Array(count * 4) };
  const samplers = parts.map(part => {
    // The published types leave out setRandomGenerator.
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(part.geometry)) as MeshSurfaceSampler & { setRandomGenerator(random: () => number): MeshSurfaceSampler };
    return sampler.setRandomGenerator(random).build();
  });
  let total = 0;
  const upTo = parts.map(part => (total += areaOf(part) * part.density));

  const at = new THREE.Vector3(), normal = new THREE.Vector3(), colour = new THREE.Color();
  for (let i = 0; i < count; i++) {
    let glow = 0;
    if (isLoose(i)) {
      const angle = random() * Math.PI * 2, radius = 0.6 + Math.pow(random(), 1.5) * 8;
      const heap = Math.floor((angle + Math.sin(radius) * 0.7) * 1.7 + 12) % SPICES.length;
      at.set(Math.cos(angle) * radius, 0.015 + random() * 0.035, Math.sin(angle) * radius);
      normal.set((random() - 0.5) * 0.8, 1, (random() - 0.5) * 0.8);
      const shade = Math.min(1, Math.max(0.25, (radius - 1.2) / 1.5));
      colour.copy(SPICES[random() < 0.75 ? heap : Math.floor(random() * SPICES.length)]).multiplyScalar((0.55 + random() * 0.4) * shade);
    } else {
      const spot = random() * total;
      const index = Math.max(0, upTo.findIndex(limit => spot <= limit));
      const part = parts[index];
      samplers[index].sample(at, normal);
      at.addScaledVector(normal, (random() - 0.3) * part.rough * 2);
      colour.copy(part.colours[Math.floor(random() * part.colours.length)]).multiplyScalar(0.86 + random() * 0.28);
      glow = part.glow;
    }
    at.toArray(grains.position, i * 3);
    normal.toArray(grains.normal, i * 3);
    grains.colour.set([colour.r, colour.g, colour.b, glow], i * 4);
  }
  return grains;
}
