import type { Basket, PaymentChoice, PaymentRef, WantedMeal } from '../src/types/relive.js';
import { json } from './_lib/oauth.js';
import { checkPayment, fillCart, findItems, listAddresses, MAX_ITEMS, placeOrder, planRelive, readMenu, trackOrder } from './_lib/relive.js';
import { respondWithToken } from './_lib/session.js';

export const maxDuration = 90;

type Body = Record<string, any>;

const isText = (value: unknown, most = 200): value is string => typeof value === 'string' && value.length > 0 && value.length <= most;
const isCount = (value: unknown) => Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 50;

const isMeal = (meal: Body | undefined): meal is WantedMeal =>
  Boolean(meal) && (meal!.category === 'Food' || meal!.category === 'Instamart') && isText(meal!.store)
  && Array.isArray(meal!.items) && meal!.items.length > 0 && meal!.items.length <= 100 && meal!.items.every((item: Body) => isText(item?.name) && isCount(item.quantity));

const isBasket = (basket: Body | undefined): basket is Basket =>
  Boolean(basket) && isText(basket!.store)
  && (basket!.server === 'im' || (basket!.server === 'food' && isText(basket!.storeId)))
  && Array.isArray(basket!.lines) && basket!.lines.length > 0 && basket!.lines.length <= MAX_ITEMS
  && basket!.lines.every((line: Body) => isCount(line?.cart?.quantity)
    && (basket!.server === 'im' ? isText(line.cart.spinId) && isText(line.cart.skuId) : isText(line.cart.menu_item_id)));

const isPayment = (payment: Body | undefined): payment is PaymentChoice =>
  isText(payment?.id) && ['cash', 'wallet', 'upi', 'qr'].includes(payment.kind);

const isPaymentRef = (ref: Body | undefined): ref is PaymentRef =>
  (ref?.server === 'food' || ref?.server === 'im') && isText(ref.paasId) && isText(ref.orderId);

/** The Swiggy work for a request, or null if the request isn't valid. */
function workFor(body: Body): ((token: string) => Promise<unknown>) | null {
  const { step, addressId, basket } = body;
  if (step === 'addresses') return listAddresses;
  if (step === 'payment') {
    return isPaymentRef(body.ref) ? token => checkPayment(token, body.ref, body.finish === true) : null;
  }
  if (step === 'track') return isText(body.orderId) ? token => trackOrder(token, body.orderId) : null;
  if (!isText(addressId)) return null;
  if (step === 'plan') {
    const { meal } = body;
    return isMeal(meal) ? token => planRelive(token, addressId, meal) : null;
  }
  const { storeId, query, itemId } = body;
  if (step === 'menu') return isText(storeId) && isCount(body.page) ? token => readMenu(token, addressId, storeId, body.page) : null;
  if (step === 'find') {
    return isText(query) && (storeId === undefined || isText(storeId)) && (itemId === undefined || isText(itemId))
      ? async token => ({ lines: await findItems(token, { addressId, storeId, query, itemId }) })
      : null;
  }
  if (!isBasket(basket)) return null;
  if (step === 'cart') return token => fillCart(token, addressId, basket, body.replace === true, isBasket(body.filled) ? body.filled.lines.map(line => line.cart) : []);
  if (step === 'place') {
    const { payment, toPay } = body;
    return isPayment(payment) && typeof toPay === 'number'
      ? token => placeOrder(token, { addressId, basket, payment, toPay, again: body.again === true })
      : null;
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  // SameSite cookies already block other sites. This also blocks other vercel.app pages in older browsers.
  const origin = request.headers.get('origin');
  if (origin && origin.replace(/^https?:\/\//, '') !== request.headers.get('host')) return json({ error: 'forbidden' }, 403);

  const body = await request.json().catch(() => null) as Body | null;
  const work = body && workFor(body);
  if (!work) return json({ error: 'bad_request' }, 400);
  return respondWithToken(request, `Relive ${body.step}`, work);
}
