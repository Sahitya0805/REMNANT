import React from 'react';

/** What Remnant is, and what it does with the orders it reads. */
export const AboutView: React.FC<{ isLive: boolean }> = ({ isLive }) => (
  <div className="page">
    <h1>You remember the night, not the restaurant.</h1>
    <p className="page-lead">Remnant turns your Swiggy orders into memories, and lets you have the same meal again.</p>
    <dl className="facts">
      <div><dt>What it reads</dt><dd>Your 15 latest Food orders and the last 15 days of Instamart, after you log in on Swiggy's own page.</dd></div>
      <div><dt>What it keeps</dt><dd>Only the orders you choose to save, with your notes and photos, in this browser.</dd></div>
      <div><dt>When it orders</dt><dd>Only after you see the bill, choose how to pay and confirm. It never swaps a dish for another: if yours isn't available, you can pick from the restaurant's menu.</dd></div>
      <div><dt>What you can ask</dt><dd>"Mom's birthday cake, but veg, under ₹900." Type it or say it.</dd></div>
      <div><dt>Without internet</dt><dd>Add Remnant to your home screen, and the meals you saved open even when you are offline.</dd></div>
      <div><dt>Birthday candles</dt><dd>When you blow them out, your microphone is only listened to on your device. Nothing is kept or sent.</dd></div>
      <div><dt>Going back</dt><dd>It books a free table on Dineout at a place you remember, after you pick the time.</dd></div>
      <div><dt>What it can't do yet</dt><dd>Read past Dineout visits, or book tables that must be paid for first.</dd></div>
    </dl>
    {!isLive && <a href="/api/auth/login" className="line-action is-inline">Log in with Swiggy</a>}
    <p className="text-[var(--text-secondary)]">Built for Swiggy Builders Club. Remnant is not made or endorsed by Swiggy.</p>
  </div>
);
