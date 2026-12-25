/** What /api/photos needs to find Swiggy's photos of an order. */
export interface PhotoOrder {
  id: string;
  storeId?: string;
  items: { name: string; itemId?: string }[];
}

/** Orders asked about in one go, and dishes looked up in each. */
export const PHOTO_ORDERS = 4;
export const PHOTO_ITEMS = 4;
