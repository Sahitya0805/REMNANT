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

- **3D Particle Archive Void**: Visualizes commercial history as an interactive 3D WebGL particle space.
- **Recall**: Searches your orders by dish, restaurant, month, weekday or late night, and says so when nothing matches.
- **Dual-Color Editorial Themes**: Parchment Beige (`#F5EFE6`) & Noir Charcoal (`#090909`).
- **Signature Orange Memory Thread**: Interactive canvas thread following cursor movements to stitch memories together.
- **Live Swiggy orders**: Log in on Swiggy's own page to see your 15 latest Food orders and the last 15 days of Instamart. Swiggy MCP has no Dineout booking history.
- **Saved memories**: Save an order with an occasion, people, a note and a photo. Saved orders stay in this browser (IndexedDB) after Swiggy stops returning them, until the user deletes them.
- **Relive**: Ask to "order what we had on Mom's birthday". REMNANT finds the order, checks what is available now, looks for an open restaurant or Instamart for anything missing, and shows Swiggy's bill. Nothing is ordered until the user picks a payment method and confirms. Food orders are limited to ₹1000 by Swiggy. Sample orders use a practice run that never contacts Swiggy.

---

## 🛠️ Tech Stack

- **Frontend**: React + TypeScript + Vite
- **Styling**: Tailwind CSS + Custom Editorial Design Tokens
- **Typography**: Cabinet Grotesk + Geist + IBM Plex Mono
- **3D Graphics**: Three.js (WebGL Particle Void & Topographic Contour Layers)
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

## 📄 License

MIT © Sahitya Singh & REMNANT Team. Built for Swiggy Builders Club.
