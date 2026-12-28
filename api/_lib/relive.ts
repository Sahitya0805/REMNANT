import type {
  AddressOption, Basket, BasketLine, Bill, CartItem, CartResult, PaymentChoice, PaymentRef, PaymentResult,
  PlaceResult, RelivePlan, ReliveServer, ToolCallRecord, TrackResult, WantedItem, WantedMeal,
} from '../../src/types/relive.js';
import { likeness, sameName, toFoodLine, toInstamartLine, withoutMeat } from './match.js';
import { SwiggyAuthError, SwiggyToolError, withServer, type ToolCall } from './mcp.js';

/** Swiggy's limit on food orders placed through Builders Club apps. */
const FOOD_LIMIT = 1000;
/** Items looked up per order. Any beyond this are reported as missing. */
export const MAX_ITEMS = 10;
const OTHER_RESTAURANTS_TO_TRY = 3;
/** Past this point the plan stops looking for stand-ins and answers with what it has. */
const PLAN_BUDGET_MS = 35_000;

type Data = Record<string, any>;

const text = (value: unknown) => (value === undefined || value === null || value === '' ? undefined : String(value));
const amount = (value: unknown) => Number(String(value ?? '').replace(/[^\d.]/g, '')) || 0;

export async function listAddresses(token: string): Promise<{ addresses: AddressOption[]; suggestedId?: string }> {
  return withServer('food', token, async call => {
    const addresses: AddressOption[] = [];
    let suggestedId: string | undefined;
    for (let page = 1; page <= 3; page++) {
      const result = await call('get_addresses', { page });
      if (page === 1) suggestedId = text(result.resolution?.defaultAddressId);
      for (const address of (result.addresses ?? []) as Data[]) {
        addresses.push({
          id: String(address.id),
          label: String(address.addressTag || address.addressCategory || 'Saved address'),
          line: String(address.addressLine ?? ''),
        });
      }
      if (!result.pagination?.hasMore) break;
    }
    return { addresses, suggestedId };
  });
}

/** Looks a dish up without failing the whole plan when Swiggy rejects that one search. */
async function searchRows(call: ToolCall, tool: string, args: Data, key: string): Promise<Data[]> {
  try {
    return (await call(tool, args))[key] ?? [];
  } catch (error) {
    if (error instanceof SwiggyToolError) return [];
    throw error;
  }
}

async function findLines(call: ToolCall, addressId: string, storeId: string, items: WantedItem[], vegOnly = false): Promise<BasketLine[]> {
  const lines: BasketLine[] = [];
  for (const item of items) {
    const rows = await searchRows(call, 'search_menu', {
      addressId,
      query: vegOnly ? withoutMeat(item.name) : item.name,
      restaurantIdOfAddedItem: storeId,
      ...(vegOnly ? { vegFilter: 1 } : {}),
    }, 'items');
    const line = toFoodLine(item, rows.filter(row => row.restaurant_id === undefined || String(row.restaurant_id) === storeId), vegOnly);
    if (line) lines.push(line);
  }
  return mergeLines(lines);
}

/** Two past items can match the same live one. Swiggy's cart takes each item once. */
function mergeLines(lines: BasketLine[]): BasketLine[] {
  const merged = new Map<string, BasketLine>();
  for (const line of lines) {
    const key = JSON.stringify({ ...line.cart, quantity: 0 });
    const other = merged.get(key);
    if (!other) {
      merged.set(key, line);
      continue;
    }
    const quantity = other.quantity + line.quantity;
    merged.set(key, { ...other, wanted: `${other.wanted}, ${line.wanted}`, quantity, cart: { ...other.cart, quantity } });
  }
  return [...merged.values()];
}

const describe = (restaurant: Data) =>
  [
    text(restaurant.areaName),
    restaurant.distanceKm === undefined ? undefined : `${restaurant.distanceKm} km away`,
    text(restaurant.deliveryTimeRange) ?? (restaurant.deliveryTimeMinutes ? `about ${restaurant.deliveryTimeMinutes} min` : undefined),
  ].filter(Boolean).join(', ') || undefined;

const isOpen = (restaurant: Data) => restaurant.availabilityStatus === 'OPEN';

async function planFood(call: ToolCall, addressId: string, meal: WantedMeal, isLate: () => boolean) {
  const found = await searchRows(call, 'search_restaurants', { addressId, query: meal.store }, 'restaurants');
  // A saved id is exact. Without one, only the same name counts, so another place is never passed off as the original.
  const home = found.find(restaurant => meal.storeId && String(restaurant.id) === meal.storeId)
    ?? (meal.storeId ? undefined : found.find(restaurant => sameName(String(restaurant.name), meal.store)));

  const original: RelivePlan['original'] = {
    store: meal.store,
    state: !home ? 'not_found' : isOpen(home) ? 'open' : 'closed',
    opensAt: home && !isOpen(home) ? text(home.nextOpenTime) : undefined,
  };

  if (home && isOpen(home)) {
    const lines = await findLines(call, addressId, String(home.id), meal.items, meal.vegOnly);
    if (lines.length) {
      const basket: Basket = { server: 'food', store: String(home.name), storeId: String(home.id), detail: describe(home), isOriginalStore: true, lines };
      return { original, basket };
    }
  }

  return { original, basket: await findElsewhere(call, addressId, meal, String(home?.id ?? meal.storeId ?? ''), isLate) };
}

/** The open restaurant nearby that has the most of this meal. */
async function findElsewhere(call: ToolCall, addressId: string, meal: WantedMeal, skipId: string, isLate: () => boolean): Promise<Basket | undefined> {
  const main = meal.items[0];
  if (!main) return undefined;
  const mainName = meal.vegOnly ? withoutMeat(main.name) : main.name;
  const dishes = await searchRows(call, 'search_menu', { addressId, query: mainName, ...(meal.vegOnly ? { vegFilter: 1 } : {}) }, 'items');
  const candidates = new Map<string, string>();
  for (const dish of dishes) {
    const id = text(dish.restaurant_id);
    if (id && id !== skipId && dish.restaurant_name && likeness(mainName, String(dish.name)) > 0) candidates.set(id, String(dish.restaurant_name));
  }

  let best: Basket | undefined;
  for (const [id, name] of [...candidates].slice(0, OTHER_RESTAURANTS_TO_TRY)) {
    if (isLate()) break;
    const matches = await searchRows(call, 'search_restaurants', { addressId, query: name }, 'restaurants');
    const restaurant = matches.find(match => String(match.id) === id);
    if (!restaurant || !isOpen(restaurant)) continue;
    const lines = await findLines(call, addressId, id, meal.items, meal.vegOnly);
    if (lines.length > (best?.lines.length ?? 0)) {
      best = { server: 'food', store: name, storeId: id, detail: describe(restaurant), isOriginalStore: false, lines };
    }
    if (lines.length === meal.items.length) break;
  }
  return best;
}

async function planInstamart(call: ToolCall, addressId: string, items: WantedItem[], isOriginalStore: boolean, vegOnly = false): Promise<Basket | undefined> {
  const lines: BasketLine[] = [];
  for (const item of items) {
    const line = toInstamartLine(item, await searchRows(call, 'search_products', { addressId, query: vegOnly ? withoutMeat(item.name) : item.name }, 'products'), vegOnly);
    if (line) lines.push(line);
  }
  return lines.length ? { server: 'im', store: 'Instamart', isOriginalStore, lines: mergeLines(lines) } : undefined;
}

/** Works out how to have a past meal again right now. Reads only: no cart is touched. */
export async function planRelive(token: string, addressId: string, meal: WantedMeal): Promise<RelivePlan> {
  const calls: ToolCallRecord[] = [];
  const started = Date.now();
  const isLate = () => Date.now() - started > PLAN_BUDGET_MS;
  const baskets: Basket[] = [];
  let original: RelivePlan['original'] = { store: meal.store, state: 'open' };
  const stillMissing = () => {
    const covered = new Set(baskets.flatMap(basket => basket.lines.flatMap(line => line.wanted.split(', '))));
    return meal.items.filter(item => !item.name.split(', ').every(part => covered.has(part)));
  };

  if (meal.category === 'Food') {
    const food = await withServer('food', token, call => planFood(call, addressId, { ...meal, items: meal.items.slice(0, MAX_ITEMS) }, isLate), calls);
    original = food.original;
    if (food.basket) baskets.push(food.basket);
  }

  if (stillMissing().length && !isLate()) {
    try {
      const groceries = await withServer('im', token, call => planInstamart(call, addressId, stillMissing().slice(0, MAX_ITEMS), meal.category === 'Instamart', meal.vegOnly), calls);
      if (groceries) baskets.push(groceries);
    } catch (error) {
      // Instamart is only a backup for a food order, so its failure shouldn't hide the food.
      if (error instanceof SwiggyAuthError || !baskets.length) throw error;
      console.error('Instamart search failed:', (error as Error).message);
    }
  }

  return { original, baskets, missing: stillMissing().map(item => item.name), calls };
}

/** Food nests the cart one level deeper than Instamart does. */
const cartIn = (result: Data): Data => result.data ?? result;
const cartItemsIn = (cart: Data): Data[] => cart.items ?? [];

const idOf = (item: CartItem) => ('spinId' in item ? item.spinId : item.menu_item_id);
const picksOf = (item: Data) =>
  [
    ...[...item.variants ?? [], ...item.variantsV2 ?? []].map((pick: Data) => `v${pick.group_id ?? pick.groupId}:${pick.variation_id ?? pick.variationId ?? pick.id}`),
    ...(item.addons ?? []).map((pick: Data) => `a${pick.group_id ?? pick.groupId}:${pick.choice_id ?? pick.choiceId ?? pick.addon_id ?? pick.id}`),
  ].sort().join('|');

/** Whether Swiggy's cart holds exactly these items. Options are compared only when Swiggy lists them. */
function holds(cart: Data, wanted: CartItem[]): boolean {
  const left = [...cartItemsIn(cart)];
  for (const item of wanted) {
    const index = left.findIndex(other =>
      String(other.spinId ?? other.menu_item_id) === idOf(item)
      && Number(other.quantity) === item.quantity
      && (!picksOf(other) || picksOf(other) === picksOf(item))
      && other.in_stock !== false && other.isInStockAndAvailable !== false);
    if (index < 0) return false;
    left.splice(index, 1);
  }
  return left.length === 0;
}

const rupees = (value: unknown) => `₹${amount(value)}`;

function toBill(server: ReliveServer, cart: Data): Bill {
  if (server === 'im') {
    return {
      items: cartItemsIn(cart).map(item => ({ name: String(item.itemName), quantity: Number(item.quantity) || 1, price: Number(item.discountedFinalPrice) || undefined })),
      charges: (cart.billBreakdown?.lineItems ?? []).map((line: Data) => ({ label: String(line.label), value: String(line.value) })),
      toPay: amount(cart.billBreakdown?.toPay?.value ?? cart.cartTotalAmount),
    };
  }
  const pricing: Data = cart.pricing ?? {};
  const discount = Number(cart.offers?.coupon_discount) || 0;
  const toPay = amount(pricing.to_pay);
  return {
    items: cartItemsIn(cart).map(item => ({ name: String(item.name), quantity: Number(item.quantity) || 1, price: Number(item.final_price) || undefined })),
    charges: [
      { label: 'Items', value: rupees(pricing.item_total) },
      { label: 'Delivery', value: rupees(pricing.delivery_charge) },
      { label: 'Taxes and charges', value: rupees(pricing.taxes_and_charges) },
      ...(discount > 0 ? [{ label: 'Coupon', value: `-${rupees(discount)}` }] : []),
    ],
    toPay,
    ...(toPay > FOOD_LIMIT ? { overLimit: FOOD_LIMIT } : {}),
  };
}

export function toPayments(options: Data): PaymentChoice[] {
  const choices: PaymentChoice[] = [];
  // Swiggy lists its UPI apps in one place or both.
  const others = ((options.allMethods ?? []) as Data[]).filter(method => method.kind === 'intent' && /^upi$/i.test(String(method.groupName)));
  for (const method of [...(options.platforms?.mobile?.methods ?? []) as Data[], ...others]) {
    if (method.id && method.enabled !== false && !choices.some(choice => choice.id === String(method.id))) choices.push({ id: String(method.id), label: String(method.displayName ?? 'UPI app'), kind: 'upi' });
  }
  const qr = ((options.platforms?.desktop?.methods ?? []) as Data[]).find(method => /^(paywithqr|pay_with_qr|qr)$/i.test(String(method.id)) && method.enabled !== false);
  if (qr) choices.push({ id: String(qr.id), label: 'Scan a UPI QR code', kind: 'qr' });
  if (options.swiggyMoney?.available) choices.push({ id: 'SwiggyPay', label: String(options.swiggyMoney.displayName ?? 'Swiggy Money'), kind: 'wallet' });
  if (options.cod?.available) choices.push({ id: String(options.cod.id || 'Cash'), label: 'Pay on delivery', kind: 'cash' });
  return choices;
}

const readCart = async (call: ToolCall, server: ReliveServer, addressId: string, basket: Basket) =>
  cartIn(server === 'food'
    ? await call('get_food_cart', { addressId, restaurantName: basket.store })
    : await call('get_cart', {}));

async function billAndPayments(call: ToolCall, addressId: string, basket: Basket, cart: Data): Promise<{ bill: Bill; payments: PaymentChoice[] }> {
  const bill = toBill(basket.server, cart);
  if (bill.overLimit) return { bill, payments: [] };
  return { bill, payments: toPayments(await call('get_payment_options', basket.server === 'food' ? { addressId } : {})) };
}

/**
 * Fills the user's Swiggy cart. Stops and asks first if something else is already in it.
 * What this screen put there earlier (`filled`) can be changed without asking.
 */
export function fillCart(token: string, addressId: string, basket: Basket, replace: boolean, filled: CartItem[] = []): Promise<CartResult> {
  const wanted = basket.lines.map(line => line.cart);
  return withServer(basket.server, token, async (call): Promise<CartResult> => {
    if (!replace) {
      try {
        const current = await readCart(call, basket.server, addressId, { ...basket, store: '' });
        const items = cartItemsIn(current);
        if (items.length && !holds(current, wanted) && !holds(current, filled)) {
          return { state: 'cart_in_use', store: text(current.restaurant?.name), items: items.map(item => String(item.name ?? item.itemName)) };
        }
      } catch (error) {
        if (!(error instanceof SwiggyToolError)) throw error;
        // Swiggy can't say what is in the cart, so don't clear it unasked.
        return { state: 'cart_in_use', items: [] };
      }
    }

    let updated: Data;
    try {
      updated = cartIn(basket.server === 'food'
        ? await call('update_food_cart', { restaurantId: basket.storeId, restaurantName: basket.store, addressId, cartItems: wanted })
        : await call('update_cart', { selectedAddressId: addressId, items: wanted }));
    } catch (error) {
      if (!(error instanceof SwiggyToolError)) throw error;
      return { state: 'problem', message: error.detail ?? "Swiggy couldn't add these items to your cart." };
    }

    const cart = await readCart(call, basket.server, addressId, basket);
    if (!holds(cart, wanted)) {
      return { state: 'problem', message: text(updated.modifier_issue) ?? "Swiggy's cart doesn't match this list, so nothing was ordered. An item may have just sold out. Search again to refresh it." };
    }
    return { state: 'ready', ...await billAndPayments(call, addressId, basket, cart) };
  });
}

const activeOrders = async (call: ToolCall, server: ReliveServer, addressId: string): Promise<Data[]> => {
  const { orders = [] } = server === 'food'
    ? await call('get_food_orders', { addressId, activeOnly: true })
    : await call('get_orders', { activeOnly: true });
  return orders;
};

function paymentArgs(payment: PaymentChoice): Data {
  if (payment.kind === 'cash') return { paymentMethod: 'Cash' };
  if (payment.kind === 'wallet') return { paymentMethod: 'SwiggyPay' };
  return payment.kind === 'qr' ? { paymentMethod: 'UPI', generateUPIQR: true } : { paymentMethod: 'UPI', intentApp: payment.id };
}

const isWebLink = (value: unknown): value is string => typeof value === 'string' && value.startsWith('https://');

export interface PlaceRequest {
  addressId: string;
  basket: Basket;
  payment: PaymentChoice;
  /** The total the user saw and agreed to. */
  toPay: number;
  /** The user knows they already have an order on its way from here, and wants another. */
  again: boolean;
}

/** Places a real order. Called only after the user has seen the items, address, total and payment method. */
export function placeOrder(token: string, { addressId, basket, payment, toPay, again }: PlaceRequest): Promise<PlaceResult> {
  const { server } = basket;
  return withServer(server, token, async (call): Promise<PlaceResult> => {
    const cart = await readCart(call, server, addressId, basket);
    if (!holds(cart, basket.lines.map(line => line.cart))) {
      return { state: 'problem', message: 'Your Swiggy cart changed since you checked it, so nothing was ordered. Go back and build it again.' };
    }
    const live = await billAndPayments(call, addressId, basket, cart);
    if (live.bill.toPay !== toPay || live.bill.overLimit || !live.payments.some(choice => choice.id === payment.id && choice.kind === payment.kind)) {
      return { state: 'changed', ...live };
    }

    const before = await activeOrders(call, server, addressId);
    const sameStore = (order: Data) => server === 'im' || String(order.restaurantId) === basket.storeId;
    if (!again && before.some(sameStore)) return { state: 'already_active', store: basket.store };

    let result: Data;
    try {
      result = await call(server === 'food' ? 'place_food_order' : 'checkout', { addressId, ...paymentArgs(payment) }, 25_000);
    } catch (error) {
      // The order may exist whatever the error says. Look for it, and never place it a second time.
      console.error('Placing an order gave no clear answer:', (error as Error).message);
      const known = new Set(before.map(order => String(order.orderId)));
      const placed = payment.kind === 'cash' || payment.kind === 'wallet'
        ? (await activeOrders(call, server, addressId).catch(() => [])).find(order => !known.has(String(order.orderId)) && sameStore(order))
        : undefined;
      if (placed) return { state: 'placed', orderId: String(placed.orderId) };
      return { state: 'unclear', message: error instanceof SwiggyToolError ? error.detail : undefined };
    }

    if (result.status === 'PENDING_PAYMENT') {
      if (!isWebLink(result.bridgeUrl) || !result.paasId || !result.orderId) return { state: 'unclear' };
      return {
        state: 'pay',
        payUrl: result.bridgeUrl,
        ref: {
          server,
          paasId: String(result.paasId),
          orderId: String(result.orderId),
          addressId: text(result.addressId) ?? addressId,
          cartId: text(result.cartId),
          lat: typeof result.lat === 'number' ? result.lat : undefined,
          lng: typeof result.lng === 'number' ? result.lng : undefined,
        },
        pollMs: Math.max(Number(result.pollingIntervalInMs) || 0, 3_000),
        maxMs: Number(result.maxTimeToPollForInMs) || 300_000,
      };
    }
    // An Instamart cart can span shops, and each shop's order succeeds or fails on its own.
    if (Array.isArray(result.orders)) {
      return result.allSucceeded
        ? { state: 'placed', orderId: result.orders.map((order: Data) => order.orderId).filter(Boolean).join(', ') }
        : { state: 'unclear', message: `Swiggy placed ${Number(result.successCount) || 0} of ${Number(result.orderCount) || result.orders.length} parts of this order.` };
    }
    return result.orderId
      ? { state: 'placed', orderId: String(result.orderId), eta: text(result.estimatedDelivery) }
      : { state: 'unclear' };
  }).catch((error): PlaceResult => {
    if (error instanceof SwiggyAuthError) throw error;
    // Everything that can fail after the order call is handled above, so nothing has been placed here.
    console.error('Order checks failed:', (error as Error).message);
    return { state: 'problem', message: "Swiggy didn't answer the last checks, so nothing was ordered. Please try again." };
  });
}

/** Checks a UPI payment once. `finish` settles it when the payment window has run out. */
export function checkPayment(token: string, ref: PaymentRef, finish: boolean): Promise<PaymentResult> {
  const { server, ...ids } = ref;
  const echo = server === 'food' ? ids : { paasId: ids.paasId, orderId: ids.orderId };
  const confirmArgs = server === 'food'
    ? { orderId: ids.orderId, addressId: ids.addressId, cartId: ids.cartId, lat: ids.lat, lng: ids.lng }
    : { orderId: ids.orderId, paasId: ids.paasId };
  return withServer(server, token, async (call): Promise<PaymentResult> => {
    const confirm = async (): Promise<PaymentResult> => {
      const { result } = await call('confirm_order', confirmArgs, 25_000);
      return { state: result === 'success' ? 'placed' : result === 'failed' ? 'failed' : 'unclear' };
    };
    const payment = await call('check_payment_status', echo, 30_000);
    if (payment.confirmed) return { state: 'placed' };
    const status = String(payment.status ?? '').toLowerCase().replace(/[_\s]/g, '-');
    if (status === 'cart-changed') return { state: 'cart_changed' };
    if (status.startsWith('refund')) return { state: 'refund' };
    if (status === 'cancelled') return { state: 'cancelled' };
    if (payment.isTerminalSuccess) return confirm();
    if (payment.isTerminalFailure) return { state: 'failed' };
    return finish ? confirm() : { state: 'waiting' };
  });
}

/** Follows a food order. Instamart tracking needs coordinates that Swiggy doesn't give apps, so it isn't offered. */
export function trackOrder(token: string, orderId: string): Promise<TrackResult> {
  return withServer('food', token, async call => {
    const { orders = [] } = await call('track_food_order', { orderId });
    const order = (orders as Data[]).find(other => String(other.orderId) === orderId);
    if (!order) return { isFinished: true };
    const percent = Number.parseFloat(String(order.progressPercentage ?? ''));
    return {
      title: text(order.title),
      detail: text(order.subtitle),
      eta: text(order.etaText),
      percent: Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) : undefined,
      isFinished: /deliver(ed|y complete)|cancel/i.test(String(order.orderStatus ?? '')) && !/not|un|yet to/i.test(String(order.orderStatus ?? '')),
    };
  });
}
