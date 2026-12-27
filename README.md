# R E M N A N T

> **"The memories behind every order."**  
> *The World's First Commerce Memory Operating System built for Swiggy Builders Club.*

---

## 🖤 Vision & Overview

People don't remember restaurant names or receipt numbers — they remember moments:
- *"The coffee I ordered while working on my internship."*
- *"The biryani I ate after India won the IPL finals."*
- *"The cake I ordered for mom's 50th birthday."*

**REMNANT** shows your recent Swiggy orders as memories you can search and add to.

---

## 🏛️ Key Capabilities

- **One memory at a time**: Each order fills the screen as its dish. Swipe, scroll or use the arrow keys to move through them.
- **Search**: Type or say what you remember. It searches your orders by dish, restaurant, month, weekday or late night, and says so when nothing matches.
- **Live Swiggy orders**: Log in on Swiggy's own page to see your 15 latest Food orders and the last 15 days of Instamart. Swiggy MCP has no Dineout booking history.
- **Saved memories**: Save an order with an occasion, people, a note and a photo. Saved orders stay in this browser (IndexedDB) after Swiggy stops returning them, until the user deletes them.
- **Book a table again**: Finds a remembered place on Swiggy Dineout, shows its free tables for the next seven days, and books one after the user picks a time and confirms.
- **Share, look back, back up**: Turn a memory or a year of meals into a picture, let the app pick something to have, and download saved memories to move them to another browser.
- **The real dish**: Each order shows Swiggy's own photo of what was in it, from the order or the restaurant's menu. An order with two dishes shows both.
- **Play with it**: Hold a dish to shatter it and let go to put it back together, let two dishes battle and order the winner, fly through every meal in a 3D tunnel, guess a meal while its dish comes together, watch the dishes dance to music made in the browser, drop every meal into a pile, stack falling plates, tap a dish to burst it into ingredients, throw the ingredients around, spin a wheel of dishes (or shake the phone) to pick one, and blow on the microphone to put out birthday candles. The breath is measured on the device and never kept or sent.
- **Calendar**: A month at a time, with the dish that was had on each day.
- **Split the bill**: Divides an order by shares, down to the paisa, and sends the list to a chat.
- **Spending**: The year page shows what each month or day cost, and how the total adds up.
- **On a phone**: It can be added to the home screen, the back button goes back inside the app, and saved memories open without internet. Orders and logins are never kept by the offline copy.
- **Play my year**: A short film of the year's meals, recorded in the browser and saved or shared as a video. Prices are left out.
- **Order again**: Ask to "order what we had on Mom's birthday". REMNANT finds the order, checks what is available now, looks for an open restaurant or Instamart for anything missing, and shows Swiggy's bill. Nothing is ordered until the user picks a payment method and confirms. Food orders are limited to ₹1000 by Swiggy. Sample orders use a practice run that never contacts Swiggy.

---

## 🛠️ Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Styling**: Tailwind CSS
- **Typography**: Hanken Grotesk
- **Motion**: WebGL 2 shaders (`src/stage`), with still pictures when WebGL is off or motion is reduced
- **Icons**: Lucide React

---

## 🚀 Local Setup & Development

```bash
# Clone repository
git clone https://github.com/Sahitya0805/REMNANT.git
cd REMNANT

# Install dependencies
npm install

# Run dev server
npm run dev

# Build for production
npm run build
```

### Swiggy login

The functions in `api/` run the OAuth login, read orders and place confirmed ones, so tokens stay in HttpOnly cookies and never reach page scripts. `npm run dev` serves only the frontend; run `npx vercel dev` to include the functions.

Swiggy only accepts the exact redirect URI `https://remnant-teal.vercel.app/callback` (or localhost), so login doesn't work on Vercel preview URLs. Email builders@swiggy.in before changing the domain.

---

## 📷 Photos

The dishes and loose ingredients are cut from Unsplash photos, used under the [Unsplash licence](https://unsplash.com/license).

## 📄 License

MIT © Sahitya Singh & REMNANT Team. Built for Swiggy Builders Club.
