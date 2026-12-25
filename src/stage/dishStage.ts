import { DISHES, Effect, PHOTO_STAND } from './dishes';
import type { DishName } from './dishFor';
import { FRAGMENT, VERTEX } from './shader';

export interface StageItem {
  dish: DishName;
  /** The person's own photo, shown in the circle instead of the dish. */
  photo?: string;
}

interface StageOptions {
  /** Draw single pictures instead of moving ones. */
  isStill: boolean;
  /** A swipe, wheel or edge click asks for this item. */
  onGo: (index: number) => void;
  /** How far the picture is from settling: 0 is at rest, 0.5 is halfway to the next one. */
  onDrift: (distance: number) => void;
}

export interface DishStage {
  show(items: StageItem[], index: number): void;
  setOrder(isOpen: boolean, isSent: boolean): void;
  /** Swiping is on at home, and off behind the login text and the order. */
  setSwipe(isOn: boolean): void;
  setAsleep(isAsleep: boolean): void;
  dispose(): void;
}

type Shape = 'wide' | 'tall';
interface Picture { colour: WebGLTexture; map: WebGLTexture; size: [number, number]; readyAt: number; usedAt: number }

const WHITE = [1, 1, 1];
const ORANGE = [1, 0.3216, 0];
/** Each picture takes about 20 MB of graphics memory, so only the last few stay. */
const KEEP_PICTURES = 5;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const smooth = (value: number) => value * value * (3 - 2 * value);

const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(`${url} didn't load`));
  image.src = url;
});

export function createDishStage(canvas: HTMLCanvasElement, { isStill, onGo, onDrift }: StageOptions): DishStage {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!context) throw new Error('WebGL 2 is not available');
  const gl = context;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'The drawing code did not start');
  gl.useProgram(program);

  // One triangle that covers the screen.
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
  let isOrderOpen = false;
  let isSent = false;
  let isBlown = false;
  let isSwipeOn = false;
  let isAsleep = false;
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
  const keyOf = (item: StageItem) => `${shape}:${item.photo ?? item.dish}`;

  /** Puts the photo in a circle, in the same frame the dishes use. */
  const framePhoto = async (photo: string, to: Shape) => {
    const image = await loadImage(photo);
    const [w, h] = to === 'wide' ? [2200, 1375] : [900, 1600];
    const middle = [w / 2, h * (to === 'wide' ? 0.425 : 0.455)];
    const radius = to === 'wide' ? h * 0.3 : Math.min(w, h * (width / height)) * 0.36;
    const draw = (paint: (pen: CanvasRenderingContext2D) => void) => {
      const sheet = document.createElement('canvas');
      sheet.width = w;
      sheet.height = h;
      const pen = sheet.getContext('2d')!;
      pen.fillStyle = 'rgb(128 0 0)';
      pen.fillRect(0, 0, w, h);
      pen.beginPath();
      pen.arc(middle[0], middle[1], radius, 0, Math.PI * 2);
      paint(pen);
      return sheet;
    };
    const colour = draw(pen => {
      pen.clip();
      const scale = (radius * 2) / Math.min(image.naturalWidth, image.naturalHeight);
      const [iw, ih] = [image.naturalWidth * scale, image.naturalHeight * scale];
      pen.drawImage(image, middle[0] - iw / 2, middle[1] - ih / 2, iw, ih);
    });
    const map = draw(pen => {
      pen.fillStyle = 'rgb(128 255 0)';
      pen.fill();
    });
    return [colour, map] as const;
  };

  const load = async (item: StageItem) => {
    const key = keyOf(item);
    if (pictures.has(key)) return;
    pictures.set(key, 'loading');
    const to = shape;
    try {
      const [colour, map] = item.photo
        ? await framePhoto(item.photo, to)
        : await Promise.all([loadImage(`/dishes/${item.dish}-${to}.jpg`), loadImage(`/dishes/${item.dish}-${to}-m.webp`)]);
      if (isGone) return;
      pictures.set(key, { colour: texture(colour), map: texture(map), size: [colour.width, colour.height], readyAt: time, usedAt: time });
      forgetOld();
      if (isStill) draw();
    } catch (error) {
      // The circle still shows. The next visit tries again.
      pictures.delete(key);
      console.warn(error);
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

  const loadAround = async () => {
    const wanted = [goal, goal + 1, goal - 1].flatMap(index => (items[index] ? [items[index]] : []));
    // The one being looked at comes first.
    for (const item of wanted) await load(item);
  };

  // ---- Drawing ----

  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    const density = Math.min(window.devicePixelRatio || 1, 2) * quality;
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
      gl.uniform4fv(at(`S${slot}[0]`), spots.flatMap(([x, y, scale, turn]) => [x, y, scale, turn]));
      gl.uniform4fv(at(`T${slot}[0]`), spots.flatMap(([, , , , near, blur], spot) => [dish.pieces[spot], near, blur, 0]));
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, ingredients);

    gl.uniform2f(at('R'), canvas.width, canvas.height);
    gl.uniform2f(at('I'), ...size);
    gl.uniform2f(at('M'), lean[0], lean[1]);
    gl.uniform1f(at('tall'), shape === 'tall' ? 1 : 0);
    gl.uniform1f(at('t'), time);
    gl.uniform1f(at('X'), here - left);
    gl.uniform1f(at('V'), clamp(shownSpeed, -3, 3));
    gl.uniform1f(at('L'), entrance);
    gl.uniform1f(at('O'), smooth(order));
    gl.uniform1f(at('E'), smooth(sent));
    gl.uniform1f(at('B'), blown);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    onDrift(Math.abs(here - Math.round(here)));
  };

  const towards = (from: number, to: number, share: number) => from + (to - from) * Math.min(1, share);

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
    order = clamp(order + (isOrderOpen ? 1 : -1) * (seconds / 0.9), 0, 1);
    sent = towards(sent, isSent ? 1 : 0, seconds * (isSent ? 3.4 : 4));
    blown = towards(blown, isBlown ? 1 : 0, seconds * (isBlown ? 6 : 1.6));
    lean[0] = towards(lean[0], pointer[0], seconds * 2.5);
    lean[1] = towards(lean[1], pointer[1], seconds * 2.5);
  };

  const loop = (now: number) => {
    if (isGone || isStill) return;
    frame = requestAnimationFrame(loop);
    const passed = now - lastFrame;
    lastFrame = now;
    if (isAsleep || document.hidden) return;
    step(clamp(passed / 1000, 0, 0.05));
    draw();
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

  let drag: { startX: number; startAt: number; lastX: number; lastTime: number; speed: number } | null = null;
  let wheelRestsUntil = 0;

  const onDown = (event: PointerEvent) => {
    if (isSwipeOn && event.isPrimary) drag = { startX: event.clientX, startAt: position, lastX: event.clientX, lastTime: event.timeStamp, speed: 0 };
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
      pointer[0] = (event.clientX / window.innerWidth) * 2 - 1;
      pointer[1] = (event.clientY / window.innerHeight) * 2 - 1;
    }
    if (!drag || isStill) return;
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
    if (!drag) return;
    const done = drag;
    drag = null;
    const moved = event.clientX - done.startX;
    if (event.type === 'pointercancel') return;
    if (Math.abs(moved) < 6) {
      const fromMiddle = event.clientX / width - 0.5;
      if (event.pointerType === 'mouse' && Math.abs(fromMiddle) > 0.3) onGo(clamp(goal + Math.sign(fromMiddle), 0, items.length - 1));
      else if (items[goal]?.dish === 'cake' && !items[goal].photo) {
        isBlown = !isBlown;
        settle();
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
    if (!isSwipeOn || Math.abs(by) < 8 || Date.now() < wheelRestsUntil) return;
    wheelRestsUntil = Date.now() + 650;
    const next = clamp(goal + Math.sign(by), 0, items.length - 1);
    if (next !== goal) onGo(next);
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('pointermove', onMove);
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

  if (!isStill) frame = requestAnimationFrame(loop);

  return {
    show(next, index) {
      const before = itemAt(Math.round(clamp(position, 0, Math.max(0, items.length - 1))));
      const isFirst = items.length === 0;
      const isSameList = next.length === items.length && next.every((item, i) => item.dish === items[i].dish && item.photo === items[i].photo);
      if (isSameList && index === goal) return;
      const from = Math.round(position);
      items = next;
      if (isFirst || !before) position = index;
      else if (!isSameList || Math.abs(index - from) > 1) {
        const isSamePicture = before.dish === next[index]?.dish && before.photo === next[index]?.photo;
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
      goal = index;
      isBlown = false;
      void loadAround();
      settle();
    },
    setOrder(isOpen, hasLeft) {
      if (isOpen === isOrderOpen && hasLeft === isSent) return;
      isOrderOpen = isOpen;
      isSent = hasLeft;
      settle();
    },
    setSwipe(isOn) {
      isSwipeOn = isOn;
      canvas.style.cursor = isOn ? 'grab' : '';
      if (!isOn) drag = null;
    },
    setAsleep(asleep) {
      isAsleep = asleep;
    },
    dispose() {
      isGone = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onMove);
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
