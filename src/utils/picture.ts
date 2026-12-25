import { DISHES, SIDE } from '../stage/dishes';
import type { DishName } from '../stage/dishFor';
import { loadImage } from './photo';

/** The size of a story on a phone. The tall dish pictures have the same shape. */
const WIDTH = 1080;
const HEIGHT = 1920;
const EDGE = 72;
const INK = '#1f0d04';

export interface PictureWords {
  title: string;
  lines: string[];
}

const sheet = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, pen: canvas.getContext('2d', { willReadFrequently: true })! };
};

/** The dish without its background. Its picture is stored on black, with the cut-out in the green of a second one. */
async function cutOut(dish: DishName): Promise<HTMLCanvasElement> {
  const [colour, map] = await Promise.all([loadImage(`/dishes/${dish}-tall.jpg`), loadImage(`/dishes/${dish}-tall-m.webp`)]);
  const { canvas, pen } = sheet(colour.width, colour.height);
  pen.drawImage(map, 0, 0, colour.width, colour.height);
  const mask = pen.getImageData(0, 0, colour.width, colour.height).data;
  pen.drawImage(colour, 0, 0);
  const image = pen.getImageData(0, 0, colour.width, colour.height);
  for (let i = 0; i < mask.length; i += 4) {
    const cover = Math.min(1, Math.max(0, (mask[i + 1] / 255 - 0.07) / 0.9));
    for (let c = 0; c < 3; c += 1) image.data[i + c] = cover ? image.data[i + c] / cover : 0;
    image.data[i + 3] = cover * 255;
  }
  pen.putImageData(image, 0, 0);
  return canvas;
}

function wrap(pen: CanvasRenderingContext2D, words: string, most: number): string[] {
  const lines: string[] = [];
  for (const word of words.split(' ')) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && pen.measureText(longer).width <= most) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Draws a memory the way the home screen shows it, as a picture to send to someone. */
export async function drawPicture(dish: DishName, { photo, side }: { photo?: string; side?: string }, { title, lines }: PictureWords): Promise<Blob> {
  const { canvas, pen } = sheet(WIDTH, HEIGHT);
  const middle = [WIDTH / 2, HEIGHT * 0.41];
  const radius = WIDTH * 0.43;
  const lift = HEIGHT * (0.455 - 0.41);

  await Promise.all(['500 90px "Hanken Grotesk"', '600 44px "Hanken Grotesk"', '400 44px "Hanken Grotesk"'].map(font => document.fonts.load(font)));
  pen.fillStyle = '#ff5200';
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.beginPath();
  pen.arc(middle[0], middle[1], radius, 0, Math.PI * 2);
  pen.fillStyle = '#fff';
  pen.fill();

  if (photo) {
    const inCircle = async (url: string, x: number, y: number, size: number) => {
      const image = await loadImage(url);
      const scale = (size * 2) / Math.min(image.naturalWidth, image.naturalHeight);
      const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
      pen.save();
      pen.beginPath();
      pen.arc(x, y, size, 0, Math.PI * 2);
      pen.clip();
      pen.drawImage(image, x - w / 2, y - h / 2, w, h);
      pen.restore();
    };
    await inCircle(photo, middle[0], middle[1], radius * 0.94);
    if (side) {
      const [x, y] = [middle[0] + radius * SIDE.x, middle[1] + radius * SIDE.y];
      pen.beginPath();
      pen.arc(x, y, radius * (SIDE.radius + 0.04), 0, Math.PI * 2);
      pen.fillStyle = '#fff';
      pen.fill();
      await inCircle(side, x, y, radius * SIDE.radius);
    }
  } else {
    const { tall: [floor, , , shadow], pieces, spots } = DISHES[dish];
    const [plate, loose] = await Promise.all([cutOut(dish), loadImage('/dishes/ingredients.webp')]);
    pen.save();
    pen.translate(WIDTH / 2, floor * HEIGHT - lift - 14);
    pen.scale(1, 0.12);
    const shade = pen.createRadialGradient(0, 0, 0, 0, 0, WIDTH * 0.42 * Math.max(shadow, 0.6));
    shade.addColorStop(0, 'rgb(31 13 4 / 0.55)');
    shade.addColorStop(1, 'rgb(31 13 4 / 0)');
    pen.fillStyle = shade;
    pen.fillRect(-WIDTH, -WIDTH, WIDTH * 2, WIDTH * 2);
    pen.restore();
    pen.drawImage(plate, 0, -lift, WIDTH, HEIGHT);

    const cell = loose.width / 4;
    spots.tall.forEach(([x, y, size, turn], spot) => {
      pen.save();
      pen.translate(WIDTH * (0.5 + x), HEIGHT * 0.45 - lift + y * WIDTH);
      pen.rotate(-turn);
      const side = size * WIDTH;
      pen.drawImage(loose, (pieces[spot] % 4) * cell, Math.floor(pieces[spot] / 4) * cell, cell, cell, -side / 2, -side / 2, side, side);
      pen.restore();
    });
  }

  pen.fillStyle = INK;
  pen.textBaseline = 'alphabetic';
  pen.font = '600 44px "Hanken Grotesk", sans-serif';
  pen.fillText('Remnant', EDGE, 112);

  pen.font = '400 44px "Hanken Grotesk", sans-serif';
  const small = lines.flatMap(line => wrap(pen, line, WIDTH - EDGE * 2)).slice(0, 5);
  pen.font = '500 90px "Hanken Grotesk", sans-serif';
  pen.letterSpacing = '-3px';
  const big = wrap(pen, title, WIDTH - EDGE * 2).slice(0, 3);
  let y = HEIGHT - 96 - (small.length - 1) * 60 - 76 - (big.length - 1) * 96;
  for (const line of big) {
    pen.fillText(line, EDGE, y);
    y += 96;
  }
  y += 76 - 96;
  pen.font = '400 44px "Hanken Grotesk", sans-serif';
  pen.letterSpacing = '0px';
  for (const line of small) {
    pen.fillText(line, EDGE, y);
    y += 60;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The picture could not be made'))), 'image/jpeg', 0.92);
  });
}
