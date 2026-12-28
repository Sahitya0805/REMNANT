import { loadImage } from '../utils/photo';
import { DISHES, Effect, PHOTO_STAND, SIDE, type Spot } from './dishes';
import type { DishName } from './dishFor';
import { createBurst, createSprites } from './pieces';
import { link } from './link';
import { FRAGMENT, VERTEX } from './shader';
import { createShards, SHARD_STYLES } from './shards';
import { Sound } from './sound';
import { createWheel, DISH_ROWS, PHOTO_CELLS, SHEET_ROWS, cellFor } from './wheel';

export interface StageItem {
  dish: DishName;
  /** A photo shown in the circle instead of the dish: the person's own, or Swiggy's of what they had. */
  photo?: string;
  /** A second photo, in a small circle beside it. */
  side?: string;
  /** Its photo is still being looked for, so the circle stays empty. */
  isWaiting?: boolean;
}

const isSameItem = (a: StageItem | undefined, b: StageItem | undefined) =>
  a?.dish === b?.dish && a?.photo === b?.photo && a?.side === b?.side && Boolean(a?.isWaiting) === Boolean(b?.isWaiting);

interface StageOptions {
  /** Draw single pictures instead of moving ones. */
  isStill: boolean;
  /** A swipe, wheel or edge click asks for this item. */
  onGo: (index: number) => void;
  /** How far the picture is from settling: 0 is at rest, 0.5 is halfway to the next one. */
  onDrift: (distance: number) => void;
  /** Draw at this size instead of filling the page, for a video. */
  size?: [number, number];
  /** Right after each picture is drawn, with the seconds that passed on the stage. */
  onFrame?: (seconds: number) => void;
}

export interface DishStage {
  show(items: StageItem[], index: number): void;
  setOrder(isOpen: boolean, isSent: boolean): void;
  /** Swiping is on at home, and off behind the login text and the order. */
  setSwipe(isOn: boolean): void;
  /** Keeps this many pixels at the bottom, and above, free for words on an upright phone. */
  setRoom(pixels: number, above?: number): void;
  setAsleep(isAsleep: boolean): void;
  /** Puts out the candles, and throws some of the cake's trimmings in the air. */
  blow(): void;
  /** The next item shown is picked by a wheel of dishes instead of sliding in. */
  spin(): void;
  /** Holds the dish in pieces: 1 is fully apart, and null lets it come together. */
  setApart(apart: number | null): void;
  /** Bounces everything once, and throws that many ingredients in the air. */
  beat(strength: number, ingredients: number): void;
  /** Whether the dish being shown has loaded. */
  isReady(): boolean;
  dispose(): void;
}

type Shape = 'wide' | 'tall';

/** The height of the bar over the dish on a phone. */
const TOP_LINE = 58;
/** A phone held sideways is no taller than this, and its words need this much beside the dish. The styles match. */
const SHORT = 520;
const WORDS_BESIDE = 232;
interface Picture { colour: WebGLTexture; map: WebGLTexture; size: [number, number]; readyAt: number; usedAt: number }

const WHITE = [1, 1, 1];
const ORANGE = [1, 0.3216, 0];
/** Each picture takes about 20 MB of graphics memory, so only the last few stay. */
const KEEP_PICTURES = 5;
const WHEEL_CELL = 400;
const HOLD_MS = 330;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

export function createDishStage(canvas: HTMLCanvasElement, { isStill, onGo, onDrift, size: fixedSize, onFrame }: StageOptions): DishStage {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!context) throw new Error('WebGL 2 is not available');
  const gl = context;

  const program = link(gl, VERTEX, FRAGMENT);
  gl.useProgram(program);
  const drawSprites = createSprites(gl);
  const drawShards = createShards(gl);
  gl.useProgram(program);
  const burst = createBurst();

  // One triangle that covers the screen.
  const layout = gl.createVertexArray();
  gl.bindVertexArray(layout);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  const places = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name)!;
  };
  ['P0', 'A0', 'P1', 'A1', 'Z'].forEach((name, unit) => gl.uniform1i(at(name), unit));

  const texture = (source: TexImageSource | null) => {
    const made = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, made);
    if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  };
  const nothing = texture(null);
  let ingredients = nothing;
  let sheet: WebGLTexture | null = null;
  let wheelPlace = 0;

  let items: StageItem[] = [];
  let shape: Shape = 'wide';
  let width = 1;
  let height = 1;

  // Where the picture is, and where it is going. Whole numbers are items.
  let position = 0;
  let goal = 0;
  let speed = 0;
  let shownSpeed = 0;
  let lastPosition = 0;
  // A long jump slides straight from one item to the other, so the item left behind stands in next to the new one.
  let standIn: { at: number; item: StageItem } | null = null;
  // White and orange take turns by position. This keeps the screen's colour when a jump changes the position.
  let isFlipped = false;

  let time = isStill ? 3 : 0;
  let entrance = isStill ? 1 : 0;
  let order = 0;
  let sent = 0;
  let blown = 0;
  let dark = 0;
  let isOrderOpen = false;
  let isSent = false;
  let isBlown = false;
  let isDarkening = false;
  let isSwipeOn = false;
  let isAsleep = false;
  // The dish is a jelly: [lean, squash] and how fast each is changing.
  const jelly = [0, 0];
  const jellySpeed = [0, 0];
  let wobble = 0;
  const ripple = { x: 0.5, y: 0.5, age: 9, strength: 0 };
  // Where the pointer has pushed each loose ingredient, away from its own spot.
  const pushed = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, vx: 0, vy: 0, turn: 0 }));
  let held: { piece: number; x: number; y: number; vx: number; vy: number; at: number } | null = null;
  const finger = { x: -1e4, y: -1e4 };
  let wheel: ReturnType<typeof createWheel> | null = null;
  let willSpin = false;
  // Holding a dish breaks it, and letting go puts it back together.
  const crack = { apart: 0, speed: 0, isHeld: false, wanted: null as number | null };
  let style = 0;
  let isFirstLook = true;
  // How big the picture is drawn, and how far down it starts, to leave the words their room.
  const view = { size: 1, down: 0 };
  let room = 0;
  let roomAbove = TOP_LINE;
  const pointer = [0, 0];
  const lean = [0, 0];

  let isGone = false;
  let frame = 0;
  let lastFrame = 0;
  let quality = 1;
  let slowness = 0;
  let framesSeen = 0;

  // ---- Pictures ----

  const pictures = new Map<string, Picture | 'loading'>();
  const keyOf = (item: StageItem) => `${shape}:${item.photo ? `${item.photo} ${item.side ?? ''}` : item.isWaiting ? 'waiting' : item.dish}`;

  /** Puts the photo in a circle, in the same frame the dishes use. */
  const framePhoto = async (photo: string, side: string | undefined, to: Shape) => {
    const [image, second] = await Promise.all([loadImage(photo), side ? loadImage(side).catch(() => null) : null]);
    const [w, h] = to === 'wide' ? [2200, 1375] : [900, 1600];
    const middle = [w / 2, h * (to === 'wide' ? 0.425 : 0.455)];
    const radius = to === 'wide' ? h * 0.3 : Math.min(w, h * (width / height)) * 0.36;
    const draw = (paint: (pen: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, size: number) => void) => {
      const sheet = document.createElement('canvas');
      sheet.width = w;
      sheet.height = h;
      const pen = sheet.getContext('2d')!;
      pen.fillStyle = 'rgb(128 0 0)';
      pen.fillRect(0, 0, w, h);
      pen.save();
      pen.beginPath();
      pen.arc(middle[0], middle[1], radius, 0, Math.PI * 2);
      paint(pen, image, middle[0], middle[1], radius);
      pen.restore();
      if (second) {
        const [x, y] = [middle[0] + radius * SIDE.x, middle[1] + radius * SIDE.y];
        pen.beginPath();
        pen.arc(x, y, radius * (SIDE.radius + 0.05), 0, Math.PI * 2);
        pen.fill();
        pen.beginPath();
        pen.arc(x, y, radius * SIDE.radius, 0, Math.PI * 2);
        paint(pen, second, x, y, radius * SIDE.radius);
      }
      return sheet;
    };
    const colour = draw((pen, shown, x, y, size) => {
      pen.clip();
      const scale = (size * 2) / Math.min(shown.naturalWidth, shown.naturalHeight);
      const [iw, ih] = [shown.naturalWidth * scale, shown.naturalHeight * scale];
      pen.drawImage(shown, x - iw / 2, y - ih / 2, iw, ih);
    });
    const map = draw(pen => {
      pen.fillStyle = 'rgb(128 255 0)';
      pen.fill();
    });
    return [colour, map] as const;
  };

  const load = async (item: StageItem) => {
    const key = keyOf(item);
    if (pictures.has(key) || (item.isWaiting && !item.photo)) return;
    pictures.set(key, 'loading');
    const to = shape;
    try {
      const [colour, map] = item.photo
        ? await framePhoto(item.photo, item.side, to)
        : await Promise.all([loadImage(`/dishes/${item.dish}-${to}.jpg`), loadImage(`/dishes/${item.dish}-${to}-m.webp`)]);
      if (isGone) return;
      pictures.set(key, { colour: texture(colour), map: texture(map), size: [colour.width, colour.height], readyAt: time, usedAt: time });
      forgetOld();
      if (isStill) draw();
    } catch (error) {
      // The circle still shows. The next visit tries again.
      pictures.delete(key);
      console.warn(error);
      if (!item.photo || isGone) return;
      // The dish it looks most like is better than an empty circle.
      items = items.map(other => (other.photo === item.photo ? { dish: other.dish } : other));
      void loadAround();
    }
  };

  const forgetOld = () => {
    const needed = new Set([goal - 1, goal, goal + 1, Math.floor(position), Math.ceil(position)].flatMap(index => (itemAt(index) ? [keyOf(itemAt(index)!)] : [])));
    const old = [...pictures].filter((entry): entry is [string, Picture] => entry[1] !== 'loading' && !needed.has(entry[0]));
    old.sort((a, b) => a[1].usedAt - b[1].usedAt);
    for (const [key, picture] of old.slice(0, Math.max(0, pictures.size - KEEP_PICTURES))) {
      gl.deleteTexture(picture.colour);
      gl.deleteTexture(picture.map);
      pictures.delete(key);
    }
  };

  const itemAt = (index: number): StageItem | undefined => (standIn?.at === index ? standIn.item : items[index]);
  const colourAt = (index: number) => ((Math.abs(index) % 2 === 0) !== isFlipped ? WHITE : ORANGE);

  /** Swiggy's photos, round, for the wheel. The oldest makes room when there are too many. */
  const wheelPhotos: string[] = [];
  const addToWheel = async (photo: string) => {
    if (!sheet || wheelPhotos.includes(photo)) return;
    const place = wheelPhotos.length < PHOTO_CELLS ? wheelPhotos.length : wheelPlace++ % PHOTO_CELLS;
    wheelPhotos[place] = photo;
    try {
      const image = await loadImage(photo);
      const round = document.createElement('canvas');
      round.width = WHEEL_CELL;
      round.height = WHEEL_CELL;
      const pen = round.getContext('2d')!;
      pen.beginPath();
      pen.arc(WHEEL_CELL / 2, WHEEL_CELL / 2, WHEEL_CELL * 0.46, 0, Math.PI * 2);
      pen.clip();
      const scale = (WHEEL_CELL * 0.92) / Math.min(image.naturalWidth, image.naturalHeight);
      const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
      pen.drawImage(image, (WHEEL_CELL - w) / 2, (WHEEL_CELL - h) / 2, w, h);
      if (isGone || !sheet || wheelPhotos[place] !== photo) return;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (place % 4) * WHEEL_CELL, (DISH_ROWS + Math.floor(place / 4)) * WHEEL_CELL, gl.RGBA, gl.UNSIGNED_BYTE, round);
      gl.generateMipmap(gl.TEXTURE_2D);
    } catch (error) {
      console.warn(error);
      if (wheelPhotos[place] === photo) wheelPhotos[place] = '';
    }
  };
  const fillWheel = async () => {
    for (const photo of new Set(items.flatMap(item => (item.photo ? [item.photo] : [])))) {
      if (isGone || wheelPhotos.filter(Boolean).length >= PHOTO_CELLS) return;
      await addToWheel(photo);
    }
  };
  const wheelCell = (item: StageItem) => {
    const place = item.photo ? wheelPhotos.indexOf(item.photo) : -1;
    return place >= 0 ? DISH_ROWS * 4 + place : cellFor(item.dish);
  };

  const loadAround = async () => {
    const wanted = [goal, goal + 1, goal - 1].flatMap(index => (items[index] ? [items[index]] : []));
    // The one being looked at comes first.
    for (const item of wanted) await load(item);
  };

  // ---- Drawing ----

  const resize = () => {
    width = fixedSize?.[0] ?? (canvas.clientWidth || window.innerWidth);
    height = fixedSize?.[1] ?? (canvas.clientHeight || window.innerHeight);
    const density = fixedSize ? 1 : Math.min(window.devicePixelRatio || 1, 2) * quality;
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const next: Shape = width / height < 0.85 ? 'tall' : 'wide';
    if (next !== shape) {
      shape = next;
      void loadAround();
    }
    draw();
  };

  const draw = () => {
    if (isGone || items.length === 0) return;
    fitView();
    gl.useProgram(program);
    gl.bindVertexArray(layout);
    const last = items.length - 1;
    const here = clamp(position, 0, last);
    const left = Math.min(Math.floor(here), Math.max(0, last - 1));
    const slots = [left, last === 0 ? 0 : left + 1];

    let size: [number, number] = shape === 'wide' ? [2200, 1375] : [900, 1600];
    slots.forEach((index, slot) => {
      const item = itemAt(index)!;
      const found = pictures.get(keyOf(item));
      const picture = found === 'loading' ? undefined : found;
      if (picture) {
        picture.usedAt = time;
        size = picture.size;
      }
      gl.activeTexture(gl.TEXTURE0 + slot * 2);
      gl.bindTexture(gl.TEXTURE_2D, picture?.colour ?? nothing);
      gl.activeTexture(gl.TEXTURE1 + slot * 2);
      gl.bindTexture(gl.TEXTURE_2D, picture?.map ?? nothing);

      const dish = DISHES[item.dish];
      const spots = dish.spots[shape];
      gl.uniform1f(at(`F${slot}`), !picture ? 0 : isStill ? 1 : clamp((time - picture.readyAt) / 0.35, 0, 1));
      gl.uniform1i(at(`m${slot}`), item.photo ? Effect.none : dish.effect);
      gl.uniform4f(at(`Q${slot}`), ...(item.photo ? PHOTO_STAND : dish[shape]));
      gl.uniform3fv(at(`g${slot}`), slot === 1 && last === 0 ? (colourAt(0) === WHITE ? ORANGE : WHITE) : colourAt(index));
      gl.uniform4fv(at(`S${slot}[0]`), spots.flatMap((place, spot) => {
        const [x, y] = spotOf(place);
        const [, , scale, turn] = place;
        const push = index === Math.round(here) ? pushed[spot] : undefined;
        return push ? [x + push.x, y + push.y, scale, turn + push.turn] : [x, y, scale, turn];
      }));
      gl.uniform4fv(at(`T${slot}[0]`), spots.flatMap(([, , , , near, blur], spot) => [dish.pieces[spot], near, blur, 0]));
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, ingredients);

    gl.uniform2f(at('R'), canvas.width, canvas.height);
    gl.uniform2f(at('I'), ...size);
    gl.uniform2f(at('M'), lean[0], lean[1]);
    gl.uniform2f(at('C'), view.size, view.down);
    gl.uniform1f(at('tall'), shape === 'tall' ? 1 : 0);
    gl.uniform1f(at('t'), time);
    gl.uniform1f(at('X'), here - left);
    gl.uniform1f(at('V'), clamp(shownSpeed, -3, 3));
    gl.uniform1f(at('L'), entrance);
    gl.uniform1f(at('O'), smooth(order));
    gl.uniform1f(at('E'), smooth(sent));
    gl.uniform1f(at('B'), blown);
    gl.uniform1f(at('D'), dark);
    gl.uniform2f(at('J'), jelly[0], jelly[1]);
    gl.uniform4f(at('W'), ripple.x, 1 - ripple.y, ripple.age, ripple.age < 1.6 ? ripple.strength : 0);
    gl.uniform1f(at('Y'), wobble);
    const cover = wheel?.cover() ?? 0;
    gl.uniform1f(at('H'), cover);
    const between = here - left;
    const isReady = [0, 1].map(slot => {
      const picture = pictures.get(keyOf(itemAt(slots[slot])!));
      return picture && picture !== 'loading' ? clamp((time - picture.readyAt) / 0.35, 0, 1) : 0;
    }) as [number, number];
    const arriving = isFirstLook ? (1 - clamp(entrance * 1.15, 0, 1)) ** 1.6 : 0;
    const apart = isStill || wheel || order > 0.001 || sent > 0.001 ? 0 : clamp(Math.max(Math.sin(between * Math.PI), crack.apart, arriving), 0, 1.15);
    const isBroken = apart > 0.004;
    gl.uniform2f(at('G'), isBroken ? 0 : 1, clamp(1 - apart * 2.4, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (isBroken) {
      drawShards({
        isTall: shape === 'tall',
        screen: [canvas.width, canvas.height],
        picture: size,
        view: [view.size, view.down],
        finger: [(finger.x - width / 2) / view.size / height, (finger.y / height - view.down) / view.size - 0.5],
        time,
        apart,
        between,
        shown: isReady,
        style: arriving > 0 ? 1 : crack.apart > 0.004 ? 0 : style,
      });
    }
    if (wheel && sheet) drawSprites(wheel.sprites(width, height, shape === 'tall'), sheet, SHEET_ROWS, width, height);
    if (ingredients !== nothing) drawSprites(burst.sprites(), ingredients, 4, width, height);
    onDrift(Math.max(Math.abs(here - Math.round(here)), cover * 0.5));
  };

  const towards = (from: number, to: number, share: number) => from + (to - from) * Math.min(1, share);

  const unit = () => (shape === 'tall' ? width : height);
  const span = () => unit() * view.size;
  /** The middle of the dish, from the top of the screen. */
  const middle = () => (0.42 * view.size + view.down) * height;

  /** Where a floating piece belongs, moved down if it would cover the top line of an upright screen. */
  const spotOf = (spot: Spot): [number, number] => {
    const [x, y, scale] = spot;
    if (shape !== 'tall') return [x, y];
    const highest = (TOP_LINE + 12 - (0.45 * view.size + view.down) * height) / span() + scale * 0.6;
    return [x, Math.max(y, highest)];
  };

  /** Fits the dish between the top line and the words on an upright phone, and beside them on a phone held sideways. */
  const fitView = () => {
    let [size, down] = [1, 0];
    if (shape === 'tall' && room > 0) {
      const picture = Math.max(height, (width * 16) / 9);
      const top = 0.47 * height - 0.33 * picture;
      const bottom = 0.47 * height + 0.24 * picture;
      const last = Math.min(bottom, height - room);
      size = clamp((last - roomAbove) / (bottom - top), 0.6, 1);
      down = (last - size * bottom) / height;
    } else if (shape === 'wide' && height <= SHORT) {
      size = clamp((width / 2 - WORDS_BESIDE) / (0.47 * height), 0.6, 1);
      down = 0.44 * (1 - size);
    }
    const free = 1 - smooth(order);
    view.size = 1 + (size - 1) * free;
    view.down = down * free;
  };

  /** Throws the dish's own ingredients in the air from the middle of it. */
  const celebrate = (count: number, power = 1) => {
    const item = items[goal];
    if (isStill || !item) return;
    burst.throwFrom(width / 2, middle(), DISHES[item.dish].pieces, count, unit(), power);
  };

  const touch = (x: number, y: number, strength: number) => {
    Object.assign(ripple, { x: x / width, y: y / height, age: 0, strength });
    wobble = Math.min(1.3, wobble + strength * 0.8);
    jellySpeed[0] += (x / width - 0.5) * -3.2 * strength;
    jellySpeed[1] += 2.4 * strength;
  };

  const placeOf = (piece: number) => {
    const place = DISHES[items[goal].dish].spots[shape][piece];
    const [x, y] = spotOf(place);
    const scale = place[2];
    return { x: width / 2 + x * span(), y: (0.45 * view.size + view.down) * height + y * span(), reach: Math.max(26, (scale * span()) / 2) };
  };

  const stepMotion = (seconds: number) => {
    // Being carried sideways leans it back, and stopping lets it swing.
    const pull = clamp(shownSpeed, -4, 4) * 0.16;
    for (let i = 0; i < 4; i += 1) {
      const slice = seconds / 4;
      jellySpeed[0] += ((pull - jelly[0]) * 190 - jellySpeed[0] * 7) * slice;
      jellySpeed[1] += (-jelly[1] * 230 - jellySpeed[1] * 7.5) * slice;
      jelly[0] = clamp(jelly[0] + jellySpeed[0] * slice, -0.5, 0.5);
      jelly[1] = clamp(jelly[1] + jellySpeed[1] * slice, -0.2, 0.25);
    }
    wobble = towards(wobble, Math.min(1, Math.abs(shownSpeed) * 0.28), seconds * 2.6);
    ripple.age += seconds;
    const wasApart = crack.apart;
    if (drag && !crack.isHeld && performance.now() - drag.downAt > HOLD_MS && !drag.hasMoved) {
      crack.isHeld = true;
      touch(finger.x, finger.y, 1.2);
      Sound.smash();
    }
    const isKept = crack.isHeld || crack.wanted !== null;
    crack.speed += ((crack.wanted ?? (crack.isHeld ? 0.6 : 0)) - crack.apart) * (isKept ? 60 : 95) * seconds;
    crack.speed *= Math.exp(-(isKept ? 7 : 11) * seconds);
    crack.apart = Math.max(0, crack.apart + crack.speed * seconds);
    if (!isKept && wasApart > 0.03 && crack.apart <= 0.03) {
      touch(width / 2, middle(), 0.9);
      Sound.pop();
    }
    burst.step(seconds, unit(), height);
    if (wheel) {
      wheel.step(seconds);
      if (wheel.isDone()) {
        wheel = null;
        touch(width / 2, middle(), 1);
        celebrate(22);
        Sound.cheer();
      }
    }
    if (!items[goal]) return;
    pushed.forEach((push, piece) => {
      const spot = placeOf(piece);
      if (held?.piece === piece) {
        push.x = (held.x - spot.x) / span();
        push.y = (held.y - spot.y) / span();
        push.vx = 0;
        push.vy = 0;
        return;
      }
      const dx = spot.x + push.x * span() - finger.x;
      const dy = spot.y + push.y * span() - finger.y;
      const far = Math.hypot(dx, dy) / span();
      const shove = isSwipeOn && !drag && far < 0.2 ? (0.2 - far) * 38 : 0;
      push.vx += ((dx / span() / (far + 0.02)) * shove - push.x * 16 - push.vx * 2.6) * seconds;
      push.vy += ((dy / span() / (far + 0.02)) * shove - push.y * 16 - push.vy * 2.6) * seconds;
      push.x += push.vx * seconds;
      push.y += push.vy * seconds;
      push.turn += (push.vx * 5 - push.turn * 1.4) * seconds;
    });
  };

  const step = (seconds: number) => {
    time += seconds;
    if (!drag) {
      // A spring that arrives without bouncing.
      for (let i = 0; i < 4; i += 1) {
        speed += ((goal - position) * 30 - speed * 2 * Math.sqrt(30)) * (seconds / 4);
        position += speed * (seconds / 4);
      }
      if (Math.abs(goal - position) < 0.0005 && Math.abs(speed) < 0.001) {
        position = goal;
        speed = 0;
        standIn = null;
      }
    }
    shownSpeed = towards(shownSpeed, ((position - lastPosition) / Math.max(seconds, 0.001)) * 0.9, seconds * 14);
    lastPosition = position;
    if (ingredients !== nothing) entrance = Math.min(1, entrance + seconds / 1.9);
    if (entrance === 1) isFirstLook = false;
    order = clamp(order + (isOrderOpen ? 1 : -1) * (seconds / 0.9), 0, 1);
    sent = towards(sent, isSent ? 1 : 0, seconds * (isSent ? 3.4 : 4));
    blown = towards(blown, isBlown ? 1 : 0, seconds * (isBlown ? 6 : 1.6));
    // The room goes dark with the flames, then the lights come back on so the words can be read.
    dark = blown > dark && isDarkening ? towards(dark, 1, seconds * 6) : towards(dark, 0, seconds * 0.9);
    if (dark > 0.97) isDarkening = false;
    lean[0] = towards(lean[0], pointer[0], seconds * 2.5);
    lean[1] = towards(lean[1], pointer[1], seconds * 2.5);
    stepMotion(seconds);
  };

  const loop = (now: number) => {
    if (isGone || isStill) return;
    frame = requestAnimationFrame(loop);
    const passed = now - lastFrame;
    lastFrame = now;
    if (isAsleep || document.hidden) return;
    const seconds = clamp(passed / 1000, 0, 0.05);
    step(seconds);
    draw();
    onFrame?.(seconds);
    // Draws fewer pixels when the device can't keep up.
    framesSeen += 1;
    if (framesSeen > 40 && passed < 400) {
      slowness = slowness * 0.95 + passed * 0.05;
      if (slowness > 24 && quality > 0.5) {
        quality *= 0.85;
        slowness = 0;
        framesSeen = 0;
        resize();
      }
    }
  };

  /** Without movement, every change is drawn once, already finished. */
  const settle = () => {
    if (!isStill) return;
    position = goal;
    standIn = null;
    order = isOrderOpen ? 1 : 0;
    sent = isSent ? 1 : 0;
    blown = isBlown ? 1 : 0;
    draw();
  };

  // ---- Hands ----

  let drag: { startX: number; startAt: number; lastX: number; lastTime: number; speed: number; downAt: number; hasMoved: boolean } | null = null;
  let wheelRestsUntil = 0;

  const onDown = (event: PointerEvent) => {
    if (!isSwipeOn || !event.isPrimary || wheel) return;
    if (!isStill) {
      const piece = pushed.findIndex((push, i) => {
        const spot = placeOf(i);
        return Math.hypot(spot.x + push.x * span() - event.clientX, spot.y + push.y * span() - event.clientY) < spot.reach;
      });
      if (piece >= 0) {
        held = { piece, x: event.clientX, y: event.clientY, vx: 0, vy: 0, at: event.timeStamp };
        return;
      }
    }
    drag = { startX: event.clientX, startAt: position, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, downAt: performance.now(), hasMoved: false };
    finger.x = event.clientX;
    finger.y = event.clientY;
  };

  const onMove = (event: PointerEvent) => {
    finger.x = event.clientX;
    finger.y = event.clientY;
    if (held) {
      const passed = Math.max(0.008, (event.timeStamp - held.at) / 1000);
      held.vx = held.vx * 0.5 + ((event.clientX - held.x) / span() / passed) * 0.5;
      held.vy = held.vy * 0.5 + ((event.clientY - held.y) / span() / passed) * 0.5;
      Object.assign(held, { x: event.clientX, y: event.clientY, at: event.timeStamp });
      return;
    }
    if (event.pointerType === 'mouse') {
      pointer[0] = (event.clientX / window.innerWidth) * 2 - 1;
      pointer[1] = (event.clientY / window.innerHeight) * 2 - 1;
    }
    if (!drag || isStill) return;
    if (Math.abs(event.clientX - drag.startX) > 6) drag.hasMoved = true;
    // While it is in pieces the finger stirs them instead of swiping.
    if (crack.isHeld) return;
    const reach = width * (shape === 'tall' ? 1 : 0.8);
    drag.speed = (drag.lastX - event.clientX) / reach / Math.max(0.004, (event.timeStamp - drag.lastTime) / 1000);
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    const next = drag.startAt - (event.clientX - drag.startX) / reach;
    const last = items.length - 1;
    // Past either end it follows only a little.
    position = next < 0 ? next * 0.25 : next > last ? last + (next - last) * 0.25 : next;
  };

  const onUp = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') finger.x = finger.y = -1e4;
    if (held) {
      // Let go while moving, and it flies before it drifts back.
      Object.assign(pushed[held.piece], { vx: clamp(held.vx, -5, 5), vy: clamp(held.vy, -5, 5) });
      held = null;
      return;
    }
    if (!drag) return;
    const done = drag;
    drag = null;
    if (crack.isHeld) {
      crack.isHeld = false;
      return;
    }
    const moved = event.clientX - done.startX;
    if (event.type === 'pointercancel') return;
    if (Math.abs(moved) < 6) {
      const fromMiddle = event.clientX / width - 0.5;
      if (event.pointerType === 'mouse' && Math.abs(fromMiddle) > 0.3) onGo(clamp(goal + Math.sign(fromMiddle), 0, items.length - 1));
      else {
        touch(event.clientX, event.clientY, 1);
        if (items[goal]?.dish === 'cake' && !items[goal].photo) {
          isBlown = !isBlown;
          isDarkening = isBlown;
          if (isBlown) Sound.puff();
          settle();
        } else Sound.pop();
        celebrate(16);
      }
      return;
    }
    speed = isStill ? 0 : clamp(done.speed, -4, 4);
    const isFar = Math.abs(moved) > width * 0.09 || Math.abs(done.speed) > 0.6;
    const next = clamp(Math.round(done.startAt) + (isFar ? -Math.sign(moved) : 0), 0, items.length - 1);
    if (next !== goal) onGo(next);
  };

  const onWheel = (event: WheelEvent) => {
    const by = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!isSwipeOn || wheel || Math.abs(by) < 8 || Date.now() < wheelRestsUntil) return;
    wheelRestsUntil = Date.now() + 650;
    const next = clamp(goal + Math.sign(by), 0, items.length - 1);
    if (next !== goal) onGo(next);
  };

  /** Phones that share it: the picture leans as the phone is tilted. */
  const onTilt = ({ gamma, beta }: DeviceOrientationEvent) => {
    if (gamma === null || beta === null || gamma === 0 && beta === 0) return;
    pointer[0] = clamp(gamma / 25, -1.4, 1.4);
    pointer[1] = clamp((beta - 45) / 35, -1.4, 1.4);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('pointermove', onMove);
  window.addEventListener('deviceorientation', onTilt);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);

  loadImage('/dishes/ingredients.webp')
    .then(image => {
      if (isGone) return;
      ingredients = texture(image);
      if (isStill) draw();
    })
    .catch(error => {
      console.warn(error);
      entrance = 1;
    });

  // Only the wheel needs this one, so it comes last.
  if (!isStill && !fixedSize) {
    setTimeout(() => {
      loadImage('/dishes/all.webp').then(image => {
        if (isGone) return;
        const all = document.createElement('canvas');
        all.width = WHEEL_CELL * 4;
        all.height = WHEEL_CELL * SHEET_ROWS;
        all.getContext('2d')!.drawImage(image, 0, 0);
        sheet = texture(all);
        void fillWheel();
      }).catch(error => console.warn(error));
    }, 2500);
  }
  if (fixedSize) resize();
  if (!isStill) frame = requestAnimationFrame(loop);

  return {
    show(next, index) {
      const before = itemAt(Math.round(clamp(position, 0, Math.max(0, items.length - 1))));
      const isFirst = items.length === 0;
      const isSameList = next.length === items.length && next.every((item, i) => isSameItem(item, items[i]));
      if (isSameList && index === goal) return;
      if (!isFirst && index === goal && next.length === items.length && next.every((item, i) => item.dish === items[i].dish)) {
        // Only photos came in, so they appear in place.
        items = next;
        void loadAround();
        void fillWheel();
        settle();
        return;
      }
      const from = Math.round(position);
      items = next;
      const isWheel = willSpin && !isFirst && sheet !== null;
      willSpin = false;
      if (isWheel && before) {
        const colour = colourAt(from);
        // The pick may not be in the wheel's pictures yet. It has until the wheel stops.
        if (next[index].photo) void addToWheel(next[index].photo);
        wheel = createWheel(next.map(wheelCell), wheelCell(next[index]), wheelCell(before), Sound.tick);
        position = index;
        speed = 0;
        standIn = null;
        lastPosition = index;
        if (colourAt(index) !== colour) isFlipped = !isFlipped;
      } else if (isFirst || !before) position = index;
      else if (!isSameList || Math.abs(index - from) > 1) {
        const isSamePicture = isSameItem(before, next[index]);
        const colour = colourAt(from);
        // Slide in from the side the new one is on, or stay put when a refresh only moved it.
        const place = isSamePicture ? index : index + (index >= from && index > 0 ? -1 : 1);
        const canSlide = place >= 0 && place < next.length;
        position = canSlide ? place : index;
        standIn = canSlide && !isSamePicture ? { at: place, item: before } : null;
        if (colourAt(position) !== colour) isFlipped = !isFlipped;
        lastPosition = position;
        speed = 0;
      }
      if (!isFirst && !wheel && !fixedSize && index !== from) Sound.slide();
      // Each change breaks the dish another way.
      if (!isFirst && index !== goal) style = (style + 1) % SHARD_STYLES;
      goal = index;
      isBlown = false;
      isDarkening = false;
      pushed.forEach(push => Object.assign(push, { x: 0, y: 0, vx: 0, vy: 0, turn: 0 }));
      held = null;
      void loadAround();
      settle();
    },
    setOrder(isOpen, hasLeft) {
      if (isOpen === isOrderOpen && hasLeft === isSent) return;
      if (hasLeft && !isSent) {
        touch(width / 2, middle(), 1.2);
        celebrate(60, 1.25);
        Sound.cheer();
      } else if (isOpen && !isOrderOpen) touch(width / 2, middle(), 0.7);
      isOrderOpen = isOpen;
      isSent = hasLeft;
      settle();
    },
    setSwipe(isOn) {
      isSwipeOn = isOn;
      canvas.style.cursor = isOn ? 'grab' : '';
      if (!isOn) {
        drag = null;
        crack.isHeld = false;
      }
    },
    setRoom(pixels, above = TOP_LINE) {
      if (pixels === room && above === roomAbove) return;
      room = pixels;
      roomAbove = above;
      settle();
    },
    setAsleep(asleep) {
      isAsleep = asleep;
    },
    blow() {
      if (isBlown) return;
      isBlown = true;
      isDarkening = true;
      touch(width / 2, height * 0.3, 1);
      celebrate(34, 1.1);
      Sound.puff();
      settle();
    },
    spin() {
      willSpin = !isStill;
    },
    setApart(apart) {
      crack.wanted = isStill ? null : apart;
    },
    beat(strength, count) {
      if (isStill) return;
      touch(width / 2, middle(), strength);
      if (count) celebrate(count, 1.1);
    },
    isReady() {
      const item = items[goal];
      const picture = item && pictures.get(keyOf(item));
      return Boolean(picture) && picture !== 'loading';
    },
    dispose() {
      isGone = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('deviceorientation', onTilt);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      for (const picture of pictures.values()) {
        if (picture === 'loading') continue;
        gl.deleteTexture(picture.colour);
        gl.deleteTexture(picture.map);
      }
      pictures.clear();
    },
  };
}
