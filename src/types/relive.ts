/** Shapes shared by /api/relive and the relive screen. */

export type ReliveServer = 'food' | 'im';

/** What a past order says about one dish, so the same size and extras can be picked again. */
export interface PastChoice {
  itemId?: string;
  variants?: { groupId: string; id: string }[];
  addons?: { groupId: string; id: string }[];
}

export interface WantedItem {
  name: string;
  quantity: number;
  choice?: PastChoice;
}

export interface WantedMeal {
  category: 'Food' | 'Instamart';
  store: string;
  storeId?: string;
  items: WantedItem[];
  /** Swap meat for the closest veg dish. */
  vegOnly?: boolean;
}

/** A change asked for on top of a memory, such as "same but veg, under ₹500". */
export interface Remix {
  vegOnly?: boolean;
  maxPrice?: number;
  times?: number;
}

export interface AddressOption {
  id: string;
  label: string;
  line: string;
}

/** The item exactly as Swiggy's cart tools take it. */
export type CartItem =
  | {
      menu_item_id: string;
      quantity: number;
      variants?: { group_id: string; variation_id: string }[];
      variantsV2?: { group_id: string; variation_id: string }[];
      addons?: { group_id: string; choice_id: string }[];
    }
  | { spinId: string; skuId: string; quantity: number };

export interface BasketLine {
  wanted: string;
  name: string;
  quantity: number;
  maxQuantity?: number;
  /** A guide only. The bill comes from Swiggy's cart. */
  price?: number;
  isVeg?: boolean;
  /** Swiggy's photo of it. */
  image?: string;
  /** Sizes and extras picked for this line. */
  options: string[];
  /** Same dish, with the same size and extras as last time. */
  same: boolean;
  /** Chosen from the menu just now, and not part of the memory. */
  isPicked?: boolean;
  cart: CartItem;
}

export interface Basket {
  server: ReliveServer;
  store: string;
  storeId?: string;
  detail?: string;
  lines: BasketLine[];
}

export interface ToolCallRecord {
  server: ReliveServer | 'dineout';
  tool: string;
  ms: number;
}

export interface RelivePlan {
  original: { store: string; storeId?: string; detail?: string; state: 'open' | 'closed' | 'not_found'; opensAt?: string };
  baskets: Basket[];
  missing: string[];
  calls: ToolCallRecord[];
}

export interface MenuItem {
  id: string;
  name: string;
  price?: number;
  isVeg?: boolean;
  isAvailable: boolean;
}

export interface MenuPage {
  sections: { title: string; items: MenuItem[] }[];
  hasMore: boolean;
}

export interface Bill {
  items: { name: string; quantity: number; price?: number }[];
  charges: { label: string; value: string }[];
  toPay: number;
  /** Swiggy's limit for food orders from Builders Club apps, when this bill is over it. */
  overLimit?: number;
}

export interface PaymentChoice {
  id: string;
  label: string;
  kind: 'cash' | 'wallet' | 'upi' | 'qr';
}

/** Handed back unchanged while a UPI payment is in progress. */
export interface PaymentRef {
  server: ReliveServer;
  paasId: string;
  orderId: string;
  addressId?: string;
  cartId?: string;
  lat?: number;
  lng?: number;
}

export type CartResult =
  | { state: 'ready'; bill: Bill; payments: PaymentChoice[] }
  | { state: 'cart_in_use'; store?: string; items: string[] }
  | { state: 'problem'; message: string };

export type PlaceResult =
  | { state: 'placed'; orderId?: string; eta?: string }
  | { state: 'pay'; payUrl: string; ref: PaymentRef; pollMs: number; maxMs: number }
  | { state: 'changed'; bill: Bill; payments: PaymentChoice[] }
  | { state: 'already_active'; store: string }
  /** Swiggy gave no clear answer, so the order may exist. Never retried automatically. */
  | { state: 'unclear'; message?: string }
  | { state: 'problem'; message: string };

/** Where a food order is right now, in Swiggy's words. */
export interface TrackResult {
  title?: string;
  detail?: string;
  eta?: string;
  percent?: number;
  isFinished: boolean;
}

export type PaymentResult = { state: 'placed' | 'waiting' | 'failed' | 'cancelled' | 'cart_changed' | 'refund' | 'unclear' };
