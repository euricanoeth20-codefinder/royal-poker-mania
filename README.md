# Royal Poker Mania

Free, play-money Texas Hold'em at the VIP club. Static site (no build step): open the splash screen with the
rotating, glowing ace card, take a seat, and play four bot rivals.

Built with the **Code-SA** brand tokens (`#48D4D0` cyan, `#6EE7B7` mint, `#0B1422` navy, `#101F33` surface,
`#CBD5E1` silver) and Space Grotesk / JetBrains Mono.

> Play-money only. Chips have no cash value and there is no real-money gambling.

## What's inside

| Path | What it does |
|---|---|
| `index.html` | Splash screen, table, controls and modals |
| `css/style.css` | All styling; brand colours are CSS variables at the top |
| `js/engine.js` | Hold'em rules: blinds, betting rounds, side pots, hand evaluation (pure logic) |
| `js/ai.js` | Bot opponents (Monte-Carlo equity + four personalities) |
| `js/splash.js` | Sparks, loader and the enter transition |
| `js/ui.js` | Renders the table and handles your actions |
| `assets/` | Ace card, card back, icons, social preview image |
| `test/engine.test.js` | 15 tests, including a brute-force cross-check of the hand evaluator |

## Run locally

```bash
npm start        # http://localhost:8080
npm test         # engine tests (Node 18+)
```

## Deploy: GitHub -> Vercel -> subdomain

1. **GitHub** — create an empty repo (e.g. `royal-poker-mania`), then from this folder:
   ```bash
   git remote add origin https://github.com/<your-username>/royal-poker-mania.git
   git branch -M main
   git push -u origin main
   ```
2. **Vercel** — *Add New… -> Project*, import the repo. Framework preset: **Other**. Leave build command and
   output directory empty (it's a static site). Click **Deploy**.
3. **Subdomain** — in the Vercel project: *Settings -> Domains -> Add* `poker.yourdomain.com`.
   Then at your DNS provider add:

   | Type | Name | Value |
   |---|---|---|
   | `CNAME` | `poker` | `cname.vercel-dns.com` |

   Vercel shows the exact record it wants; use that if it differs. HTTPS is issued automatically once DNS resolves.
   (If your domain's nameservers are Vercel's, the record is added for you.)
4. **Social preview** — in `index.html` change `og:image` to the full URL, e.g.
   `https://poker.yourdomain.com/assets/og-image.png`, so link previews work on WhatsApp, Facebook and X.

Every `git push` to `main` redeploys automatically.

## Customising

- **Brand colours**: edit the variables at the top of `css/style.css`.
- **Rivals**: names and playing styles are at the top of `js/ui.js` (`BOTS`).
- **Splash timing**: `MIN_MS` in `js/splash.js`; spin speed is `animation: spin 9s` in `css/style.css`.
- **Card artwork**: `assets/ace-card.svg` and `assets/card-back.svg` are plain SVG; edit or replace them.
