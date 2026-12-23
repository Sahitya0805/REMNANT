import * as THREE from 'three';
import type { DishName } from './dishFor';

type Triple = [number, number, number];

export interface Part {
  geometry: THREE.BufferGeometry;
  colours: THREE.Color[];
  density: number;
  glow: number;
  rough: number;
}

interface Placing {
  at?: Triple;
  turn?: Triple;
  size?: number | Triple;
  /** How thickly grains cover this part, next to the others. */
  density?: number;
  /** 1 for a flame, which gives light instead of catching it. */
  glow?: number;
  /** How uneven the surface is. */
  rough?: number;
}

const TURN = Math.PI * 2;
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function part(shape: THREE.BufferGeometry, colours: string[], { at = [0, 0, 0], turn = [0, 0, 0], size = 1, density = 1, glow = 0, rough = 0.012 }: Placing = {}): Part {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  const scale = Array.isArray(size) ? size : [size, size, size];
  geometry.applyMatrix4(new THREE.Matrix4().compose(point(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), point(...(scale as Triple))));
  geometry.computeVertexNormals();
  return { geometry, colours: colours.map(colour => new THREE.Color(colour)), density, glow, rough };
}

const lathe = (points: [number, number][]) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 72);
const tube = (points: THREE.Vector3[], radius: number, segments = 80) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 8);
const ball = (radius: number) => new THREE.SphereGeometry(radius, 28, 20);
const disc = (radius: number) => new THREE.CylinderGeometry(radius, radius, 0.03, 64);

/** Every dish, built from simple shapes that grains are then scattered over. `rnd` keeps each one the same every time. */
export const DISHES: Record<DishName, (rnd: () => number) => Part[]> = {
  cake(rnd) {
    const p = [
      part(lathe([[0, 0], [1.75, 0], [1.95, .1], [1.9, .13], [1.7, .05], [0, .05]]), ['#f3e7d2', '#d9c7a8']),
      part(lathe([[1.36, .06], [1.4, .1], [1.4, 1.15], [1.36, 1.22]]), ['#4a2114', '#5e2c19', '#35160c'], { density: 1.3 }),
      part(lathe([[1.405, .52], [1.43, .56], [1.43, .68], [1.405, .72]]), ['#f2d7ae', '#e8c391'], { density: 1.8 }),
      part(lathe([[1.43, 1.12], [1.38, 1.22], [1.2, 1.28], [0, 1.28]]), ['#7a3a20', '#8d4526', '#64301b'], { density: 1.5 }),
    ];
    for (let i = 0; i < 19; i++) { const a = i / 19 * TURN + rnd() * .1, h = .08 + rnd() * rnd() * .75; p.push(part(new THREE.CapsuleGeometry(.15 + rnd() * .05, h, 6, 12), ['#7a3a20', '#8d4526', '#64301b'], { at: [Math.cos(a) * 1.33, 1.1 - h / 2, Math.sin(a) * 1.33], density: 1.5 })); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * TURN; p.push(part(ball(.17), ['#c01f2e', '#e0394a', '#8f1220'], { at: [Math.cos(a) * 1.08, 1.42, Math.sin(a) * 1.08], size: [1, 1.15, 1], density: 1.7 })); }
    [[-.42, .1], [0, -.25], [.42, .12]].forEach(([x, z], i) => {
      p.push(part(new THREE.CylinderGeometry(.052, .052, .78, 16), [['#f7c948', '#fff1c4'], ['#ff7f8e', '#ffd6db'], ['#7fd1b0', '#d9f5e8']][i], { at: [x, 1.68, z], density: 2.6, rough: .004 }));
      p.push(part(ball(.095), ['#ffd257', '#ff9a2e', '#fff3c0'], { at: [x, 2.27, z], size: [.85, 2, .85], density: 4, glow: 1 }));
    });
    return p;
  },
  ramen(rnd) {
    const p = [
      part(lathe([[.62, 0], [.7, .02], [.72, .18], [1.25, .5], [1.68, 1.0], [1.86, 1.46], [1.8, 1.47], [1.66, 1.2]]), ['#a81e22', '#c42c2c', '#84141a'], { density: 1.15 }),
      part(lathe([[1.84, 1.36], [1.885, 1.46], [1.86, 1.52], [1.79, 1.48]]), ['#f4d9a0', '#ecc678'], { density: 2 }),
      part(disc(1.72), ['#d98a2b', '#e8a244', '#b96a18'], { at: [0, 1.2, 0], density: .9 }),
    ];
    for (let i = 0; i < 26; i++) { const x = -1.05 + (i % 13) * .13, y = 1.27 + rnd() * .12, a = .25 + rnd() * .5, pts = []; for (let k = 0; k <= 8; k++) pts.push(point(x + Math.sin(k * 1.1 + i) * .11, y + Math.sin(k * .8 + i * 2) * .05 + .1 * Math.sin(k / 8 * 3.14), -1.15 * a * 2.2 + k * .29 * a * 2.2)); p.push(part(tube(pts, .04, 60), ['#f6d98b', '#ffe9ae', '#e2b75c'], { density: 1.7, rough: .003 })); }
    [[.72, .72, .3], [1.14, .12, -.2]].forEach(([x, z, r]) => { p.push(part(ball(.36), ['#fff6e6', '#f0e2c8'], { at: [x, 1.36, z], turn: [.35, 0, r], size: [1, .55, .8], density: 1.7 })); p.push(part(ball(.2), ['#ff9d1c', '#ffb93d'], { at: [x - .02, 1.53, z + .05], size: [1, .4, .9], density: 3 })); });
    p.push(part(new THREE.BoxGeometry(.75, .95, .03), ['#10291d', '#1c3d2b'], { at: [.62, 1.72, -1.05], turn: [-.25, -.3, .1], density: 1.6 }));
    for (let i = 0; i < 38; i++) { const a = rnd() * TURN, r = Math.sqrt(rnd()) * .62; p.push(part(new THREE.TorusGeometry(.075, .026, 6, 14), ['#6cc04a', '#a6dc6a', '#3f8f33'], { at: [-.1 + Math.cos(a) * r, 1.46 + rnd() * .1, .55 + Math.sin(a) * r], turn: [1.2 + rnd(), rnd() * 3, 0], density: 2.6, rough: .003 })); }
    [[0, 0], [.1, .42]].forEach(([d, e]) => p.push(part(new THREE.CylinderGeometry(.034, .055, 3.7, 12), ['#d9a45b', '#b97f3a', '#f0c587'], { at: [-1.15 + d, 2.05 + e * .4, -.35 + e], turn: [.25, .1 + e * .3, .95 - e * .16], density: 1.9, rough: .004 })));
    return p;
  },
  coffee(rnd) {
    const p = [
      part(lathe([[0, 0], [1.2, .02], [1.85, .2], [1.95, .28], [1.88, .3], [1.15, .1], [0, .09]]), ['#ece3d3', '#cfc3ad'], { density: .9 }),
      part(lathe([[.5, .1], [.62, .14], [.95, .5], [1.12, 1.05], [1.17, 1.62], [1.1, 1.65], [1.05, 1.42]]), ['#2f7a63', '#3c9478', '#1f5b49'], { density: 1.35 }),
      part(lathe([[1.14, 1.58], [1.185, 1.63], [1.15, 1.68], [1.08, 1.63]]), ['#f1e6cf'], { density: 2 }),
      part(new THREE.TorusGeometry(.4, .1, 14, 40, 3.7), ['#2f7a63', '#3c9478'], { at: [1.18, .95, 0], turn: [0, 0, -1.85], density: 1.6 }),
      part(disc(1.05), ['#5a2f17', '#6d3b1e', '#432010'], { at: [0, 1.5, 0], density: 1.4 }),
    ];
    // Milk art: a leaf of nested curves.
    for (let k = 0; k < 5; k++) { const w = .62 - k * .1, z = .5 - k * .24; p.push(part(tube([point(-w, 1.54, z - .12), point(-w * .5, 1.54, z + .1), point(0, 1.54, z + .18), point(w * .5, 1.54, z + .1), point(w, 1.54, z - .12)], .045, 40), ['#f8e8cf', '#e9cfa8'], { size: [1, 1, 1], density: 2.4, rough: .002 })); }
    for (let i = 0; i < 9; i++) { const a = -1.15 + i * .29, r = .27 - Math.abs(i - 4) * .042; p.push(part(ball(r), ['#d08a35', '#e8ab55', '#a8621d'], { at: [-1.5 + Math.cos(a) * .72 - .45, .42, .95 + Math.sin(a) * .78], size: [1.1, 1, .72], turn: [0, -a, 0], density: 1.7 })); }
    for (let i = 0; i < 9; i++) p.push(part(ball(.085), ['#3b1c0e', '#5a2f17'], { at: [.4 + rnd() * 1.3, .32, 1.1 + rnd() * .5], size: [1.4, .8, 1], turn: [0, rnd() * 3, 0], density: 2.4 }));
    return p;
  },
  sweets() {
    const p = [part(lathe([[0, 0], [1.9, 0], [2.05, .3], [2.1, .32], [1.95, .06], [0, .06]]), ['#d8a441', '#f2c96a', '#a87522'], { density: 1.2 })];
    const add = (x: number, y: number, z: number) => { p.push(part(ball(.43), ['#ee9412', '#ffb231', '#d2760a', '#ffc95c'], { at: [x, y, z], density: 1.5, rough: .035 })); p.push(part(ball(.07), ['#8ac05a', '#5f9a3c'], { at: [x, y + .43, z], size: [1.5, .6, .8], density: 4 })); };
    for (let i = 0; i < 7; i++) add(Math.cos(i / 7 * TURN) * 1.02, .48, Math.sin(i / 7 * TURN) * 1.02);
    add(0, .48, 0);
    for (let i = 0; i < 4; i++) add(Math.cos(i / 4 * TURN + .5) * .6, 1.14, Math.sin(i / 4 * TURN + .5) * .6);
    add(0, 1.76, 0);
    const at: Triple = [1.62, .05, 1.35];
    p.push(part(lathe([[0, .0], [.2, .02], [.42, .24], [.38, .26], [0, .16]]), ['#b5532a', '#d06d3c'], { at, density: 1.6 }), part(ball(.1), ['#ffd257', '#ff9a2e', '#fff3c0'], { at: [at[0], .52, at[2]], size: [.9, 2.1, .9], density: 4, glow: 1 }));
    return p;
  },
  biryani(rnd) {
    const parts = [
      // A copper handi, open at the top.
      part(lathe([[0.7, 0], [1.25, 0.08], [1.68, 0.5], [1.74, 0.95], [1.5, 1.3], [1.46, 1.38], [1.72, 1.48], [1.7, 1.55], [1.36, 1.42]]), ['#b8622c', '#d17d3f', '#8f461b'], { density: 1.2 }),
      part(lathe([[1.42, 1.3], [1.15, 1.58], [0.7, 1.78], [0, 1.86]]), ['#f8ecc9', '#f3d27a', '#e8a93a', '#fff6de'], { density: 1.6, rough: 0.04 }),
    ];
    for (let i = 0; i < 70; i++) {
      const angle = rnd() * TURN, radius = Math.sqrt(rnd()) * 1.15;
      parts.push(part(new THREE.CapsuleGeometry(0.026, 0.13, 3, 6), i % 3 ? ['#fff6de', '#f8ecc9'] : ['#f0a52c', '#f6bd4e'], {
        at: [Math.cos(angle) * radius, 1.9 - radius * radius * 0.32, Math.sin(angle) * radius], turn: [1.2 + rnd() * 0.7, rnd() * 3, rnd() * 3], density: 2.2, rough: 0.003,
      }));
    }
    for (const [x, z, turn] of [[-0.5, 0.42, 0.3], [0.52, 0.2, -0.5], [-0.05, -0.5, 1]]) {
      parts.push(part(ball(0.32), ['#a4501c', '#c56a29', '#7d3712'], { at: [x, 1.86, z], turn: [0, turn, 0.2], size: [1.25, 0.72, 0.85], density: 1.6, rough: 0.03 }));
    }
    for (let i = 0; i < 16; i++) {
      const angle = rnd() * TURN, radius = 0.25 + rnd() * 0.8;
      parts.push(part(ball(0.1), ['#4f9a3a', '#7cc255', '#35752a'], { at: [Math.cos(angle) * radius, 2.0 - radius * radius * 0.3, Math.sin(angle) * radius], turn: [rnd(), rnd() * 3, rnd()], size: [1.3, 0.2, 0.75], density: 3 }));
    }
    for (let i = 0; i < 5; i++) {
      parts.push(part(new THREE.TorusGeometry(0.2, 0.025, 6, 26), ['#c2477c', '#e08bb0'], { at: [-0.7 + rnd() * 1.4, 1.93 - rnd() * 0.08, 0.25 + rnd() * 0.5], turn: [1.3 + rnd() * 0.5, rnd(), 0], density: 2.4, rough: 0.003 }));
    }
    return parts;
  },
  dosa(rnd) {
    const parts = [
      part(lathe([[0, 0], [2, 0], [2.18, 0.12], [2.14, 0.16], [1.95, 0.06], [0, 0.06]]), ['#3f8a4a', '#5fae62', '#2c6b38'], { density: 1 }),
      // The rolled dosa, crisp and browned.
      part(new THREE.CylinderGeometry(0.42, 0.5, 3.5, 48, 1, true), ['#dc9a3e', '#edb659', '#b8701f', '#f4cc7c'], { at: [-0.1, 0.52, -0.45], turn: [0, 0.18, Math.PI / 2], density: 1.5, rough: 0.016 }),
      part(new THREE.CylinderGeometry(0.3, 0.36, 3.42, 40, 1, true), ['#f3d99e', '#e9c47a'], { at: [-0.1, 0.52, -0.45], turn: [0, 0.18, Math.PI / 2], density: 0.8 }),
      part(ball(0.2), ['#fff0b0', '#ffe07a'], { at: [0.25, 1.0, -0.42], size: [1.2, 0.5, 1], density: 3 }),
    ];
    const bowls: [number, string[]][] = [[-0.95, ['#fbf7ea', '#e8f0d8']], [0, ['#c94b22', '#e06a35']], [0.95, ['#c98a1f', '#e5ab3f']]];
    for (const [x, filling] of bowls) {
      parts.push(
        part(lathe([[0.2, 0.06], [0.34, 0.12], [0.42, 0.42], [0.38, 0.44], [0.34, 0.34]]), ['#d3d8d6', '#aeb7b5', '#eef1ef'], { at: [x, 0, 1.05], density: 1.8 }),
        part(disc(0.36), filling, { at: [x, 0.36, 1.05], density: 2.4 }),
      );
      for (let i = 0; i < 5; i++) parts.push(part(ball(0.035), ['#2f5f2a', '#3a1f14'], { at: [x - 0.2 + rnd() * 0.4, 0.4, 0.9 + rnd() * 0.3], density: 4 }));
    }
    return parts;
  },
  pizza(rnd) {
    const parts = [
      part(disc(2.15), ['#b98148', '#cf9a5f', '#96632f'], { density: 0.6 }),
      part(lathe([[0, 0.05], [1.8, 0.05], [1.95, 0.14], [1.96, 0.26], [1.84, 0.34], [1.68, 0.27], [1.62, 0.2]]), ['#d9974a', '#ecb566', '#b06a26'], { density: 1.4, rough: 0.02 }),
      part(lathe([[1.68, 0.2], [1.2, 0.26], [0, 0.27]]), ['#f5c94f', '#ffe08a', '#e27a2c', '#cf4a22'], { density: 1.5, rough: 0.02 }),
    ];
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.4, radius = 0.42 + Math.sqrt(i / 11) * 1.02;
      parts.push(part(new THREE.CylinderGeometry(0.23, 0.23, 0.07, 28), ['#a3221b', '#c63a2b', '#7f1713'], { at: [Math.cos(angle) * radius, 0.33, Math.sin(angle) * radius], turn: [rnd() * 0.16, 0, rnd() * 0.16], density: 2 }));
    }
    for (let i = 0; i < 18; i++) {
      const angle = rnd() * TURN, radius = Math.sqrt(rnd()) * 1.5;
      parts.push(part(ball(0.12), ['#3f8f3a', '#69b955', '#2b6b2a'], { at: [Math.cos(angle) * radius, 0.39, Math.sin(angle) * radius], turn: [rnd() * 0.5, rnd() * 3, rnd() * 0.5], size: [1.4, 0.25, 0.8], density: 3 }));
      parts.push(part(new THREE.TorusGeometry(0.07, 0.03, 8, 16), ['#1d1a22', '#37313f'], { at: [Math.cos(angle + 2) * radius, 0.35, Math.sin(angle + 2) * radius], turn: [1.5, 0, 0], density: 3 }));
    }
    return parts;
  },
  burger(rnd) {
    const parts = [
      part(disc(2), ['#c89a60', '#b58348', '#dcb27a'], { density: 0.7 }),
      part(lathe([[0, 0.08], [1.1, 0.08], [1.3, 0.2], [1.3, 0.4], [1.2, 0.48]]), ['#d88b36', '#e9a653'], { density: 1.3 }),
      part(new THREE.CylinderGeometry(1.34, 1.34, 0.34, 64), ['#5a2c16', '#74391c', '#401c0c'], { at: [0, 0.7, 0], density: 1.3, rough: 0.04 }),
      part(new THREE.BoxGeometry(2.15, 0.05, 2.15), ['#ffb21f', '#ffc64a'], { at: [0, 0.91, 0], turn: [0, 0.5, 0], density: 1.6 }),
      part(new THREE.CylinderGeometry(1.24, 1.24, 0.13, 64), ['#d13425', '#ea5440'], { at: [0, 1.02, 0], density: 1.5 }),
      part(lathe([[1.36, 1.24], [1.34, 1.42], [1.16, 1.78], [0.75, 2.05], [0, 2.17]]), ['#d9882f', '#eda24a', '#c2701f'], { density: 1.4 }),
    ];
    const frill = Array.from({ length: 73 }, (_, i) => {
      const angle = (i / 72) * TURN;
      return new THREE.Vector3(Math.cos(angle) * (1.4 + Math.sin(angle * 9) * 0.09), 1.16 + Math.sin(angle * 13) * 0.06, Math.sin(angle) * (1.4 + Math.sin(angle * 9) * 0.09));
    });
    parts.push(part(tube(frill, 0.09, 220), ['#5fae3c', '#8fd25c', '#3f8a2a'], { density: 1.8 }));
    for (let i = 0; i < 70; i++) {
      const angle = rnd() * TURN, tilt = Math.sqrt(rnd()) * 0.95;
      parts.push(part(ball(0.045), ['#fff0cf', '#f5dba4'], { at: [Math.cos(angle) * Math.sin(tilt) * 1.33, 1.24 + Math.cos(tilt) * 0.95, Math.sin(angle) * Math.sin(tilt) * 1.33], size: [1.4, 0.8, 0.9], turn: [0, rnd() * 3, 0], density: 5, rough: 0.003 }));
    }
    return parts;
  },
  taco(rnd) {
    const parts = [part(lathe([[0, 0], [2.05, 0], [2.2, 0.14], [2.14, 0.18], [1.98, 0.06], [0, 0.06]]), ['#2b6f86', '#3d8ea8', '#1d5264'], { density: 0.9 })];
    // Half a disc, curved side down, one leaning each way.
    const half = new THREE.Shape();
    half.absarc(0, 0, 1.05, Math.PI, Math.PI * 2);
    for (const z of [-1, 0, 1]) {
      for (const side of [-1, 1]) {
        const shell = new THREE.ExtrudeGeometry(half, { depth: 0.05, bevelEnabled: false, curveSegments: 40 });
        parts.push(part(shell, ['#e8a83c', '#f5c462', '#cc8424'], { at: [0, 1.08, z + side * 0.27], turn: [side * 0.24, 0, 0], density: 1.5, rough: 0.016 }));
      }
      for (let i = 0; i < 44; i++) {
        const across = (rnd() - 0.5) * 1.85;
        const colours = [['#5fae3c', '#8fd25c'], ['#d13425', '#ea5440'], ['#7a3a1c', '#96502a'], ['#fff2cf', '#ffdc7a']][i % 4];
        parts.push(part(ball(0.13), colours, { at: [across, 1.02 + rnd() * 0.22 - across * across * 0.12, z + (rnd() - 0.5) * 0.42], size: [1.1, 0.8, 0.9], density: 2.2, rough: 0.02 }));
      }
    }
    return parts;
  },
  smoothie(rnd) {
    const parts = [
      part(disc(1.5), ['#c89a60', '#b58348', '#dcb27a'], { density: 0.8 }),
      part(lathe([[0, 0.08], [0.62, 0.08], [0.7, 0.3], [0.98, 2.3]]), ['#d63a74', '#f0689a', '#b3265c'], { density: 1.3 }),
      part(lathe([[0.95, 2.28], [1.0, 2.3], [1.04, 2.52], [0.99, 2.52]]), ['#eef6f4', '#cfe0dc'], { density: 1.6 }),
      part(lathe([[0.96, 2.3], [0.8, 2.5], [0.4, 2.68], [0, 2.74]]), ['#fff4e4', '#ffdfe6', '#ffffff'], { density: 1.8, rough: 0.035 }),
      part(new THREE.CylinderGeometry(0.075, 0.075, 1.3, 16), ['#ffd04a', '#fff0b8'], { at: [0.36, 2.85, -0.1], turn: [0.1, 0, -0.24], density: 2.2, rough: 0.004 }),
    ];
    for (let i = 0; i < 9; i++) {
      const angle = rnd() * TURN, radius = 0.15 + rnd() * 0.5;
      parts.push(part(ball(0.14), i % 2 ? ['#3b3f8f', '#5a62bd'] : ['#c01f2e', '#e8485a'], { at: [Math.cos(angle) * radius, 2.76, Math.sin(angle) * radius], density: 2.4 }));
    }
    for (let i = 0; i < 7; i++) parts.push(part(ball(0.19), i % 2 ? ['#3b3f8f', '#5a62bd'] : ['#c01f2e', '#e8485a'], { at: [-1.1 + i * 0.37, 0.24, 1.0 + rnd() * 0.3], density: 2 }));
    return parts;
  },
  groceries(rnd) {
    const parts: Part[] = [];
    // A woven basket: rings, with posts through them.
    for (let ring = 0; ring < 8; ring++) parts.push(part(new THREE.TorusGeometry(1.3 + ring * 0.055, 0.075, 8, 72), ['#b9803f', '#d49b58', '#95622a'], { at: [0, 0.1 + ring * 0.15, 0], turn: [Math.PI / 2, 0, 0], density: 1.3 }));
    parts.push(part(disc(1.55), ['#6f4a20', '#4f3414'], { at: [0, 0.95, 0], density: 0.9 }));
    parts.push(part(new THREE.TorusGeometry(1.55, 0.07, 10, 80, Math.PI), ['#b9803f', '#d49b58'], { at: [0, 1.15, -0.1], turn: [0.05, 0, 0], density: 1.5 }));
    const fruit: [string[], number, Triple][] = [
      [['#c8281f', '#e64a35'], 0.42, [-0.75, 1.32, 0.62]], [['#c8281f', '#e64a35'], 0.4, [-0.1, 1.3, 0.92]], [['#f39a1d', '#ffb845'], 0.44, [0.68, 1.33, 0.7]],
      [['#6b8f2c', '#8db447'], 0.42, [0.05, 1.5, 0.2]], [['#5d2e74', '#7f4699'], 0.42, [1.02, 1.32, -0.02]],
    ];
    for (const [colours, radius, at] of fruit) parts.push(part(ball(radius), colours, { at, density: 1.5 }));
    // A loaf, a carrot bunch, a milk bottle and greens.
    parts.push(part(new THREE.CapsuleGeometry(0.3, 1.3, 10, 24), ['#d08a35', '#e8ab55', '#a8621d'], { at: [0.7, 1.95, -0.45], turn: [-0.1, 0, -0.35], density: 1.5, rough: 0.02 }));
    parts.push(part(lathe([[0.32, 0], [0.33, 0.95], [0.17, 1.25], [0.17, 1.42]]), ['#fdfaf1', '#e6ecea'], { at: [-0.05, 1.05, -0.55], density: 1.4 }));
    parts.push(part(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 24), ['#2d6fb5', '#4c93da'], { at: [-0.05, 2.5, -0.55], density: 3 }));
    for (let i = 0; i < 4; i++) parts.push(part(new THREE.ConeGeometry(0.12, 0.85, 14), ['#ee7a1b', '#ff9a3d'], { at: [-1.15 + i * 0.16, 1.4, 0.1 - i * 0.13], turn: [Math.PI - 0.3, 0, 0.5 - i * 0.1], density: 2.2 }));
    for (let i = 0; i < 46; i++) parts.push(part(ball(0.15), ['#3f8f3a', '#69b955', '#2b6b2a'], { at: [-0.85 + (rnd() - 0.5) * 0.9, 1.85 + rnd() * 0.65, -0.35 + (rnd() - 0.5) * 0.7], turn: [rnd() * 3, rnd() * 3, 0], size: [1.2, 0.4, 0.8], density: 2 }));
    return parts;
  },
  thali(rnd) {
    const parts = [part(lathe([[0, 0], [2.1, 0], [2.25, 0.28], [2.3, 0.3], [2.14, 0.06], [0, 0.06]]), ['#cfd4d2', '#aab3b1', '#eef1ef'], { density: 1.1 })];
    const bowls: string[][] = [['#d9921e', '#f0b43f'], ['#b5341c', '#d4552f'], ['#3f7d33', '#65a34d'], ['#fbf7ea', '#e9ecdd'], ['#7a3a1c', '#a35a2c']];
    bowls.forEach((filling, i) => {
      const angle = Math.PI + (i / 4) * Math.PI, at: Triple = [Math.cos(angle) * 1.5, 0, Math.sin(angle) * 1.4 + 0.1];
      parts.push(
        part(lathe([[0.3, 0.06], [0.44, 0.12], [0.5, 0.5], [0.46, 0.52], [0.43, 0.4]]), ['#cfd4d2', '#aab3b1', '#eef1ef'], { at, density: 1.8 }),
        part(disc(0.45), filling, { at: [at[0], 0.42, at[2]], density: 2.4, rough: 0.03 }),
      );
      for (let k = 0; k < 4; k++) parts.push(part(ball(0.07), ['#4f9a3a', '#7cc255'], { at: [at[0] + (rnd() - 0.5) * 0.45, 0.47, at[2] + (rnd() - 0.5) * 0.45], size: [1.3, 0.4, 0.8], density: 4 }));
    });
    parts.push(part(ball(0.72), ['#fffaf0', '#f3ead4', '#ffffff'], { at: [-0.55, 0.1, 0.65], size: [1, 0.72, 1], density: 1.6, rough: 0.05 }));
    for (let i = 0; i < 4; i++) parts.push(part(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 48), ['#e3b06a', '#f0c98c', '#a86a2c'], { at: [0.85 + i * 0.02, 0.12 + i * 0.07, 0.75 - i * 0.04], turn: [0.05 * i, i, 0.04], density: 1.6, rough: 0.012 }));
    return parts;
  },
};
