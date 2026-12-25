import type { OrderMemory } from '../types/memory';

const MAX_SIDE = 1200;

/** Loads a picture that can also be drawn into another one, which Swiggy's photos need permission for. */
export const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(`${url.slice(0, 200)} didn't load`));
  image.src = url;
});

export const isSwiggyPhoto = (url: string) => /^https:\/\/(([\w-]+\.)*swiggy\.com|res\.cloudinary\.com\/swiggy)\//.test(url);

/** The person's own photo of a memory, or else Swiggy's photos of the first two dishes in it. */
export function photosOf(memory: OrderMemory): { photo?: string; side?: string } {
  if (memory.photo) return { photo: memory.photo };
  const [photo, side] = new Set(memory.items.flatMap(item => (item.image ? [item.image] : [])));
  return { photo, side };
}

/** Shrinks a chosen photo to a JPEG data URL. Redrawing it also drops location and camera details. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}
