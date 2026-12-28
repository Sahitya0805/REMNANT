import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { AddressOption, Basket, Bill, PaymentChoice, PaymentRef, PlaceResult } from '../types/relive';
import type { ReliveSteps } from '../ai/relive';
import { SignedOutError } from '../utils/ask';
import { OrderTracker } from './OrderTracker';
import { PoweredBy } from './PoweredBy';

type Stage =
  | { at: 'review' }
  | { at: 'working'; message: string }
  | { at: 'cart_in_use'; store?: string; items: string[] }
  | { at: 'bill'; bill: Bill; payments: PaymentChoice[]; notice?: string }
  | { at: 'already_active'; bill: Bill; payments: PaymentChoice[] }
  | { at: 'paying'; payUrl: string; ref: PaymentRef; pollMs: number; deadline: number }
  | { at: 'placed'; orderId?: string; eta?: string }
  | { at: 'unclear'; message?: string };

interface ReliveBasketProps {
  basket: Basket;
  startAt: number[];
  /** What is left of the budget the person asked for, if they gave one. */
  budget?: number;
  vegOnly: boolean;
  address: AddressOption;
  steps: ReliveSteps;
  isPractice: boolean;
  /** Another basket is being ordered. Swiggy carts are handled one at a time. */
  isWaiting: boolean;
  onBusy: (busy: boolean) => void;
  onPlaced: (paid: number) => void;
  onSignedOut: () => void;
}

const PRIMARY = 'line-action is-inline w-full';
const SECONDARY = 'link';

/** Stays at the bottom of the screen while this order is being read. */
const BOTTOM_BAR = 'order-bottom';
const HOW_IT_PAYS: Partial<Record<PaymentChoice['kind'], string>> = {
  upi: 'Pay in the app before the order is placed',
  qr: 'Any UPI app can scan it',
  wallet: 'Taken from your balance',
};

/** The square mark that Indian food labels use. */
const VegMark: React.FC<{ isVeg?: boolean }> = ({ isVeg }) => {
  if (isVeg === undefined) return null;
  const colour = isVeg ? '#1E8E3E' : '#B3261E';
  return (
    <span role="img" aria-label={isVeg ? 'Veg' : 'Non-veg'} className="mt-1 w-4 h-4 shrink-0 border-2 rounded-sm bg-white flex items-center justify-center" style={{ borderColor: colour }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: colour }} />
    </span>
  );
};

const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

/** One order: its items, its bill, and the only button that places it. */
export const ReliveBasket: React.FC<ReliveBasketProps> = ({ basket, startAt, budget, vegOnly, address, steps, isPractice, isWaiting, onBusy, onPlaced, onSignedOut }) => {
  const [stage, setStage] = useState<Stage>({ at: 'review' });
  const [quantities, setQuantities] = useState(startAt);
  // What the order being placed costs, so it can be taken off the budget.
  const [toPay, setToPay] = useState(0);
  // What this screen last put in the Swiggy cart.
  const [filled, setFilled] = useState<Basket>();
  const [paymentId, setPaymentId] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [stopWaiting, setStopWaiting] = useState(false);

  const service = basket.server === 'food' ? 'Swiggy' : 'Instamart';
  const chosen: Basket = { ...basket, lines: basket.lines.flatMap((line, index) => {
      const quantity = quantities[index];
      return quantity > 0 ? [{ ...line, quantity, cart: { ...line.cart, quantity } }] : [];
    }) };

  const stopWith = (error: unknown, message: string) => {
    onBusy(false);
    if (error instanceof SignedOutError) onSignedOut();
    setProblem(message);
    setStage({ at: 'review' });
  };

  const makeBill = async (replace: boolean) => {
    onBusy(true);
    setProblem(null);
    setPaymentId('');
    setStage({ at: 'working', message: `Checking the price with ${service}…` });
    try {
      const result = await steps.cart(address.id, chosen, replace, filled);
      if (result.state === 'ready') {
        setFilled(chosen);
        setStage({ at: 'bill', bill: result.bill, payments: result.payments });
      } else if (result.state === 'cart_in_use') {
        setStage({ at: 'cart_in_use', store: result.store, items: result.items });
      } else {
        stopWith(null, result.message);
      }
    } catch (error) {
      stopWith(error, `${service} didn't answer. Nothing was ordered.`);
    }
  };

  const settle = (result: PlaceResult) => {
    switch (result.state) {
      case 'placed':
        onBusy(false);
        onPlaced(toPay);
        setStage({ at: 'placed', orderId: result.orderId, eta: result.eta });
        break;
      case 'pay':
        setStopWaiting(false);
        setStage({ at: 'paying', payUrl: result.payUrl, ref: result.ref, pollMs: result.pollMs, deadline: Date.now() + result.maxMs });
        break;
      case 'changed':
        setPaymentId('');
        setStage({ at: 'bill', bill: result.bill, payments: result.payments, notice: 'The price or payment options just changed. Nothing was ordered. Please check the new bill.' });
        break;
      case 'unclear':
        onBusy(false);
        setStage({ at: 'unclear', message: result.message });
        break;
      case 'problem':
        stopWith(null, result.message);
        break;
    }
  };

  const place = async (bill: Bill, payments: PaymentChoice[], again: boolean) => {
    const payment = payments.find(choice => choice.id === paymentId);
    if (!payment) return;
    setToPay(bill.toPay);
    setStage({ at: 'working', message: isPractice ? 'Practising the order…' : `Placing your order with ${service}…` });
    try {
      const result = await steps.place({ addressId: address.id, basket: chosen, payment, toPay: bill.toPay, again });
      if (result.state === 'already_active') setStage({ at: 'already_active', bill, payments });
      else settle(result);
    } catch (error) {
      if (error instanceof SignedOutError) stopWith(error, 'Your Swiggy login ran out before the order was placed.');
      // No answer came back, so the order may exist.
      else settle({ state: 'unclear' });
    }
  };

  const paying = stage.at === 'paying' ? stage : null;
  useEffect(() => {
    if (!paying) return;
    let isCurrent = true;
    const watch = async () => {
      let failures = 0;
      while (isCurrent) {
        const finish = stopWaiting || Date.now() > paying.deadline;
        let state: Awaited<ReturnType<ReliveSteps['payment']>>['state'];
        try {
          ({ state } = await steps.payment(paying.ref, finish));
          failures = 0;
        } catch {
          failures += 1;
          state = finish || failures >= 5 ? 'unclear' : 'waiting';
        }
        if (!isCurrent) return;
        if (state === 'waiting') {
          await pause(paying.pollMs);
          continue;
        }
        if (state === 'placed') settle({ state: 'placed', orderId: paying.ref.orderId });
        else if (state === 'unclear') settle({ state: 'unclear' });
        else if (state === 'refund') settle({ state: 'unclear', message: 'Swiggy says a refund has already started for this payment.' });
        else if (state === 'cart_changed') stopWith(null, 'The cart changed while you were paying, so the order was not placed. Check the bill again.');
        else stopWith(null, 'The payment did not go through, so the order was not placed. You can try again.');
        return;
      }
    };
    void watch();
    return () => { isCurrent = false; };
    // Only a new payment, or giving up on this one, should restart the watch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paying, stopWaiting]);

  const setQuantity = (index: number, quantity: number) =>
    setQuantities(current => current.map((value, position) => (position === index ? quantity : value)));

  return (
    <section aria-label={`Order from ${basket.store}`} className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3>{basket.store}</h3>
          {basket.detail && <p className="text-base text-[var(--text-secondary)]">{basket.detail}</p>}
          {!basket.isOriginalStore && (
            <p className="text-base text-[var(--accent-text)] font-medium">
              {basket.server === 'im' ? 'Fills in what the restaurant no longer has' : 'Standing in for the original restaurant'}
            </p>
          )}
        </div>
        <PoweredBy server={basket.server} />
      </div>

      {stage.at === 'review' && (
        <>
          <ul className="divide-y divide-[var(--border-color)]">
            {basket.lines.map((line, index) => {
              const quantity = quantities[index];
              return (
                <li key={index} className={`flex items-start gap-3 py-3 ${quantity === 0 ? 'text-[var(--text-secondary)]' : ''}`}>
                  {line.image && <img src={line.image} crossOrigin="anonymous" alt="" width={56} height={56} className="w-14 h-14 rounded-full object-cover" />}
                  <VegMark isVeg={line.isVeg} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{line.name}</p>
                    {line.price !== undefined && <p className="font-mono-meta">₹{line.price * Math.max(quantity, 1)}</p>}
                    {line.options.length > 0 && <p className="text-base text-[var(--text-secondary)]">{line.options.join(', ')}</p>}
                    {vegOnly && line.isVeg === undefined && <p className="text-base text-[var(--accent-text)]">{isPractice ? 'Sample orders have no veg mark' : `${service} shows no veg mark for this one`}</p>}
                    {!line.same && line.name !== line.wanted && <p className="text-base text-[var(--accent-text)]">Instead of {line.wanted}</p>}
                    {!line.same && line.name === line.wanted && basket.isOriginalStore && (
                      <p className="text-base text-[var(--accent-text)]">Size, extras or quantity may differ from last time</p>
                    )}
                  </div>
                  <div className="flex items-center -mr-3 -mt-2">
                    <button onClick={() => setQuantity(index, quantity - 1)} disabled={quantity === 0} aria-label={`One less ${line.name}`} className="p-3.5 disabled:opacity-30"><Minus className="w-4 h-4" /></button>
                    <output aria-label={`Quantity of ${line.name}`} className="w-6 text-center font-mono-meta">{quantity}</output>
                    <button onClick={() => setQuantity(index, quantity + 1)} disabled={quantity >= (line.maxQuantity ?? 20)} aria-label={`One more ${line.name}`} className="p-3.5 disabled:opacity-30"><Plus className="w-4 h-4" /></button>
                  </div>
                </li>
              );
            })}
          </ul>
          {problem && <p role="alert" className="text-base text-[var(--problem)]">{problem}</p>}
          {/* Only the order being placed keeps its button in view. */}
          <div className={isWaiting ? 'mt-4' : BOTTOM_BAR}>
          <button onClick={() => void makeBill(false)} disabled={isWaiting || chosen.lines.length === 0} className={PRIMARY}>See the bill</button>
          <p className="text-base text-[var(--text-secondary)]">
            {isWaiting ? 'Finish the other order first.' : isPractice ? 'This is practice, so no cart is used.' : `This fills your ${service} cart. It doesn't place an order.`}
          </p>
          </div>
        </>
      )}

      {stage.at === 'working' && <p role="status" className="py-8 animate-pulse">{stage.message}</p>}

      {stage.at === 'cart_in_use' && (
        <div className="space-y-3">
          <p>
            {stage.items.length > 0
              ? `Your ${service} cart already has ${stage.items.join(', ')}${stage.store ? ` from ${stage.store}` : ''}.`
              : `Your ${service} cart couldn't be read, so something may already be in it.`}
            {' '}Continuing replaces it.
          </p>
          <button onClick={() => void makeBill(true)} className={PRIMARY}>Replace my cart</button>
          <button onClick={() => { onBusy(false); setStage({ at: 'review' }); }} className={SECONDARY}>Keep my cart</button>
        </div>
      )}

      {stage.at === 'bill' && (
        <div className="space-y-5">
          {stage.notice && <p role="alert" className="text-base text-[var(--accent-text)] font-medium">{stage.notice}</p>}
          <dl className="font-mono-meta text-base space-y-2">
            {stage.bill.items.map((item, index) => (
              <div key={index} className="flex justify-between gap-4">
                <dt>{item.quantity} × {item.name}</dt>
                <dd>{item.price !== undefined && `₹${item.price}`}</dd>
              </div>
            ))}
            <div className="border-t border-dashed border-[var(--border-color)] pt-2 space-y-1 text-[var(--text-secondary)]">
              {stage.bill.charges.map(charge => (
                <div key={charge.label} className="flex justify-between gap-4"><dt>{charge.label}</dt><dd>{charge.value}</dd></div>
              ))}
            </div>
            <div className="border-t border-dashed border-[var(--border-color)] pt-2 flex justify-between font-semibold">
              <dt>To pay</dt><dd>₹{stage.bill.toPay}</dd>
            </div>
          </dl>
          {budget !== undefined && stage.bill.toPay > budget && (
            <p role="alert" className="font-semibold text-[var(--accent-text)]">With delivery and taxes, this is ₹{Math.ceil(stage.bill.toPay - budget)} over your budget.</p>
          )}
          <p className="text-base"><span className="text-[var(--text-secondary)]">Delivering to </span>{address.label}, {address.line}</p>

          {stage.bill.overLimit ? (
            <p role="alert" className="text-base text-[var(--accent-text)] font-medium">
              Swiggy limits food orders from apps like this one to ₹{stage.bill.overLimit}. Go back and take something out.
            </p>
          ) : stage.payments.length === 0 ? (
            <p role="alert" className="text-base text-[var(--accent-text)] font-medium">Swiggy offers no payment method for this cart here. You can finish it in the Swiggy app.</p>
          ) : (
            <>
              <fieldset className="space-y-2">
                <legend className="font-semibold mb-1">How do you want to pay?</legend>
                {stage.payments.map(choice => (
                  <label key={`${choice.kind}-${choice.id}`} className="flex items-center gap-3 py-2 cursor-pointer">
                    <input type="radio" name={`payment-${basket.server}`} checked={paymentId === choice.id} onChange={() => setPaymentId(choice.id)} className="w-5 h-5 accent-[var(--accent-color)]" />
                    <span>{choice.label}<span className="block text-base text-[var(--text-secondary)]">{HOW_IT_PAYS[choice.kind]}</span></span>
                  </label>
                ))}
                {isPractice && <p className="text-base text-[var(--text-secondary)]">On a real order, Swiggy decides which of these you see.</p>}
              </fieldset>
              <div className={BOTTOM_BAR}>
                <button onClick={() => void place(stage.bill, stage.payments, false)} disabled={!paymentId} className={PRIMARY}>
                  {isPractice ? `Practise placing the order, ₹${stage.bill.toPay}` : `Place this order, ₹${stage.bill.toPay}`}
                </button>
              </div>
            </>
          )}
          <button onClick={() => { onBusy(false); setStage({ at: 'review' }); }} className={SECONDARY}>Go back</button>
        </div>
      )}

      {stage.at === 'already_active' && (
        <div className="space-y-3">
          <p>You already have an order on its way from {basket.store}. Do you want a second one?</p>
          <button onClick={() => void place(stage.bill, stage.payments, true)} className={PRIMARY}>Yes, order again, ₹{stage.bill.toPay}</button>
          <button onClick={() => { onBusy(false); setStage({ at: 'review' }); }} className={SECONDARY}>No, go back</button>
        </div>
      )}

      {stage.at === 'paying' && (
        <div className="space-y-3">
          <p>Your order is waiting for payment. It isn't placed until you pay.</p>
          <a href={stage.payUrl} target="_blank" rel="noreferrer" className={PRIMARY}>Open the payment page</a>
          <p role="status" className="text-base text-[var(--text-secondary)] animate-pulse">
            {stopWaiting ? 'Checking one last time…' : 'Waiting for your payment. Keep this open.'}
          </p>
          {!stopWaiting && <button onClick={() => setStopWaiting(true)} className={SECONDARY}>I'm not paying</button>}
        </div>
      )}

      {stage.at === 'placed' && (
        <div role="status" className="space-y-2">
          <svg width="54" height="42" viewBox="0 0 54 42" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="tick"><path d="M3 22 19 38 51 4" pathLength="1" /></svg>
          <h2>{isPractice ? 'Practice complete' : `${service} order placed successfully`}</h2>
          <p className="text-base text-[var(--text-secondary)]">
            {isPractice
              ? 'No real order was placed.'
              : [stage.eta && `Estimated delivery: ${stage.eta}.`, stage.orderId && `Order ${stage.orderId}.`, 'You can also follow it in the Swiggy app.'].filter(Boolean).join(' ')}
          </p>
          {!isPractice && basket.server === 'food' && stage.orderId && <OrderTracker orderId={stage.orderId} track={steps.track} />}
        </div>
      )}

      {stage.at === 'unclear' && (
        <div role="alert" className="py-4 space-y-2">
          <p className="font-bold">We can't tell whether this order was placed.</p>
          {stage.message && <p className="text-base">{service} said: {stage.message}</p>}
          <p className="text-base">Check your recent orders and any payment in the Swiggy app before ordering again, so you don't pay twice.</p>
        </div>
      )}
    </section>
  );
};
