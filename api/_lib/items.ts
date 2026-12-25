/** "Jamoon [each ]" becomes "Jamoon". The brackets are for the restaurant. */
export const plainName = (name: string) => name.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim() || name.trim();

/**
 * Swiggy writes some orders as one line, such as "Jamoon [each ] (1),Rava Onion Masala (1)".
 * Splits it into dishes, or returns the whole line as one when it isn't written that way.
 */
export function splitItems(line: string): { name: string; quantity: number }[] {
  const found: { name: string; quantity: number }[] = [];
  // A quantity ends each dish, so a comma or a size in brackets inside a name doesn't split it.
  const rest = line.replace(/\s*(.+?)\s*\((\d{1,2})\)\s*(?:,|$)/gy, (_, name: string, quantity: string) => {
    found.push({ name: plainName(name), quantity: Math.max(1, Number(quantity)) });
    return '';
  });
  return found.length && !rest.trim() ? found : [{ name: plainName(line), quantity: 1 }];
}

const IMAGES = 'https://media-assets.swiggy.com/swiggy/image/upload/';

/** Swiggy sends either a full address or only the picture's own id. */
export function photoUrl(image: unknown): string | null {
  const text = String(image ?? '').trim();
  if (/^https:\/\/([\w-]+\.)*swiggy\.com\/[^\s"'<>]+$/.test(text) || /^https:\/\/res\.cloudinary\.com\/swiggy\/[^\s"'<>]+$/.test(text)) return text;
  return /^[\w-][\w./ -]*$/.test(text) && !text.includes('..') && !/^null$/i.test(text) ? `${IMAGES}fl_lossy,f_auto,q_auto,w_1000/${encodeURI(text)}` : null;
}
