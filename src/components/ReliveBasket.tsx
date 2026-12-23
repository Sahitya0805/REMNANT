import React, { useEffect, useState } from 'react';
import type { AddressOption, Basket, Bill, PaymentChoice, PaymentRef, PlaceResult } from '../types/relive';
import { SignedOutError, type ReliveSteps } from '../ai/relive';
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
  address: AddressOption;
  steps: ReliveSteps;
  isPractice: boolean;
  /** Another basket is being ordered. Swiggy carts are handled one at a time. */
  isWaiting: boolean;
  onBusy: (busy: boolean) => void;
  onPlaced: () => void;
  onSignedOut: () => void;
}

const PRIMARY = 'w-full py-3.5 px-4 bg-[var(--accent-color)] hover:bg-[var(--accent-hover)] text-white font-bold text-base rounded-xl disabled:opacity-50';
const SECONDARY = 'w-full py-3 px-4 border border-[var(--border-color)] text-[var(--text-primary)] text-sm rounded-xl hover:border-[var(--accent-color)]';

const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });

/** One order: its items, its bill, and the only button that places it. */
export const ReliveBasket: React.FC<ReliveBasketProps> = ({ basket, address, steps, isPractice, isWaiting, onBusy, onPlaced, onSignedOut }) => {
  const [stage, setStage] = useState<Stage>({ at: 'review' });
  const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
  const [paymentId, setPaymentId] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [stopWaiting, setStopWaiting] = useState(false);

  const service = basket.server === 'food' ? 'Swiggy' : 'Instamart';
  const chosen: Basket = { ...basket, lines: basket.lines.filter((_, index) => !skipped.has(index)) };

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
      const result = await steps.cart(address.id, chosen, replace);
      if (result.state === 'ready') {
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
        onPlaced();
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

  const toggle = (index: number) => setSkipped(current => {
    const next = new Set(current);
    if (!next.delete(index)) next.add(index);
    return next;
  });

  return (
    <section aria-label={`Order from ${basket.store}`} className="receipt p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xl font-extrabold">{basket.store}</h3>
          {basket.detail && <p className="text-sm text-[var(--text-secondary)]">{basket.detail}</p>}
          {!basket.isOriginalStore && (
            <p className="text-sm text-[var(--accent-color)] font-medium">
              {basket.server === 'im' ? 'Fills in what the restaurant no longer has' : 'Standing in for the original restaurant'}
            </p>
          )}
        </div>
        <PoweredBy server={basket.server} />
      </div>

      {stage.at === 'review' && (
        <>
          <ul className="divide-y divide-dashed divide-[var(--border-color)] border-y border-dashed border-[var(--border-color)]">
            {basket.lines.map((line, index) => (
              <li key={index}>
                <label className="flex items-start gap-3 py-3 cursor-pointer">
                  <input type="checkbox" checked={!skipped.has(index)} onChange={() => toggle(index)} className="mt-1 w-4 h-4 accent-[var(--accent-color)]" />
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium">{line.quantity} × {line.name}</span>
                    <span className="block text-sm text-[var(--text-secondary)]">
                      {[line.isVeg === undefined ? '' : line.isVeg ? 'Veg' : 'Non-veg', ...line.options].filter(Boolean).join(', ')}
                    </span>
                    {!line.same && line.name !== line.wanted && (
                      <span className="block text-sm text-[var(--accent-color)]">Instead of {line.wanted}</span>
                    )}
                    {!line.same && line.name === line.wanted && basket.isOriginalStore && (
                      <span className="block text-sm text-[var(--accent-color)]">Size, extras or quantity may differ from last time</span>
                    )}
                  </span>
                  {line.price !== undefined && <span className="font-mono-meta text-sm">₹{line.price * line.quantity}</span>}
                </label>
              </li>
            ))}
          </ul>
          {problem && <p role="alert" className="text-sm text-red-500">{problem}</p>}
          <button onClick={() => void makeBill(false)} disabled={isWaiting || chosen.lines.length === 0} className={PRIMARY}>See the bill</button>
          <p className="text-sm text-[var(--text-secondary)] text-center">
            {isWaiting ? 'Finish the other order first.' : isPractice ? 'This is practice, so no cart is used.' : `This fills your ${service} cart. It doesn't place an order.`}
          </p>
        </>
      )}

      {stage.at === 'working' && <p role="status" className="py-8 text-center animate-pulse">{stage.message}</p>}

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
          {stage.notice && <p role="alert" className="text-sm text-[var(--accent-color)] font-medium">{stage.notice}</p>}
          <dl className="font-mono-meta text-sm space-y-2">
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
            <div className="border-t border-dashed border-[var(--border-color)] pt-2 flex justify-between text-lg font-bold">
              <dt>To pay</dt><dd>₹{stage.bill.toPay}</dd>
            </div>
          </dl>
          <p className="text-sm"><span className="text-[var(--text-secondary)]">Delivering to </span>{address.label}, {address.line}</p>

          {stage.bill.overLimit ? (
            <p role="alert" className="text-sm text-[var(--accent-color)] font-medium">
              Swiggy limits food orders from apps like this one to ₹{stage.bill.overLimit}. Go back and take something out.
            </p>
          ) : stage.payments.length === 0 ? (
            <p role="alert" className="text-sm text-[var(--accent-color)] font-medium">Swiggy offers no payment method for this cart here. You can finish it in the Swiggy app.</p>
          ) : (
            <>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium mb-1">How do you want to pay?</legend>
                {stage.payments.map(choice => (
                  <label key={`${choice.kind}-${choice.id}`} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-[var(--border-color)] cursor-pointer has-checked:border-[var(--accent-color)]">
                    <input type="radio" name={`payment-${basket.server}`} checked={paymentId === choice.id} onChange={() => setPaymentId(choice.id)} className="accent-[var(--accent-color)]" />
                    {choice.label}
                  </label>
                ))}
              </fieldset>
              <button onClick={() => void place(stage.bill, stage.payments, false)} disabled={!paymentId} className={PRIMARY}>
                {isPractice ? `Practise placing the order, ₹${stage.bill.toPay}` : `Place this order, ₹${stage.bill.toPay}`}
              </button>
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
          <a href={stage.payUrl} target="_blank" rel="noreferrer" className={`${PRIMARY} block text-center`}>Open the payment page</a>
          <p role="status" className="text-sm text-[var(--text-secondary)] text-center animate-pulse">
            {stopWaiting ? 'Checking one last time…' : 'Waiting for your payment. Keep this open.'}
          </p>
          {!stopWaiting && <button onClick={() => setStopWaiting(true)} className={SECONDARY}>I'm not paying</button>}
        </div>
      )}

      {stage.at === 'placed' && (
        <div role="status" className="py-6 text-center space-y-2">
          <p className="text-2xl font-extrabold">{isPractice ? 'Practice complete' : `${service} order placed successfully`}</p>
          <p className="text-sm text-[var(--text-secondary)]">
            {isPractice
              ? 'No real order was placed.'
              : [stage.eta && `Estimated delivery: ${stage.eta}.`, stage.orderId && `Order ${stage.orderId}.`, 'Track it in the Swiggy app.'].filter(Boolean).join(' ')}
          </p>
        </div>
      )}

      {stage.at === 'unclear' && (
        <div role="alert" className="py-4 space-y-2">
          <p className="font-bold">We can't tell whether this order was placed.</p>
          {stage.message && <p className="text-sm">{service} said: {stage.message}</p>}
          <p className="text-sm">Check your recent orders and any payment in the Swiggy app before ordering again, so you don't pay twice.</p>
        </div>
      )}
    </section>
  );
};
