import type { OrderMemory } from '../types/memory';
import { loadImage, photosOf } from '../utils/photo';
import { dishFor } from './dishFor';
import { dishPicture } from './dishes';

const SIZE = 360;

/** A round plate with what someone had on it: the photo if there is one, or else the dish it looks most like. */
export async function drawPlate(memory: OrderMemory): Promise<HTMLCanvasElement> {
  const plate = document.createElement('canvas');
  plate.width = SIZE;
  plate.height = SIZE;
  const pen = plate.getContext('2d')!;
  const middle = SIZE / 2;
  const circle = (radius: number) => {
    pen.beginPath();
    pen.arc(middle, middle, radius, 0, Math.PI * 2);
  };
  circle(middle - 2);
  pen.fillStyle = '#fff';
  pen.fill();
  const { photo } = photosOf(memory);
  const picture = photo ? await loadImage(photo).catch(() => null) : null;
  const image = picture ?? await loadImage(dishPicture(dishFor(memory)));
  const [w, h] = [image.naturalWidth, image.naturalHeight];
  pen.save();
  circle(picture ? middle * 0.91 : middle - 2);
  pen.clip();
  // A photo fills the plate, and a cut-out dish sits inside it.
  const scale = picture ? (SIZE * 0.91) / Math.min(w, h) : (SIZE * 1.1) / Math.hypot(w, h);
  pen.drawImage(image, middle - (w * scale) / 2, middle - (h * scale) / 2, w * scale, h * scale);
  pen.restore();
  circle(middle - 2.5);
  pen.strokeStyle = 'rgb(31 13 4 / 0.12)';
  pen.lineWidth = 3;
  pen.stroke();
  return plate;
}

/** Keeps a canvas as sharp as the screen, and calls back with its size. Returns a way to stop. */
export function fitCanvas(canvas: HTMLCanvasElement, onSize: (width: number, height: number) => void): () => void {
  const fit = () => {
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    canvas.getContext('2d')!.setTransform(density, 0, 0, density, 0, 0);
    onSize(width, height);
  };
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  fit();
  return () => observer.disconnect();
}

/** Runs once for each picture on screen, with the seconds since the last. Returns a way to stop. */
export function everyFrame(run: (seconds: number) => void): () => void {
  let last = 0;
  let frame = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    run(Math.min(0.04, Math.max(0, now - (last || now)) / 1000));
    last = now;
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
