# Glass Stack

> Stack the glass. Claim the coins. One tap, one slab, one perfect drop at a time.

**Glass Stack** is a glassy one-tap stacking game that runs entirely in the browser — no installs, no dependencies, no build step. A glass slab slides back and forth above your tower; tap to drop it. Whatever hangs over the edge shatters away, so every imperfect drop makes the next slab smaller. Land a perfect drop to build a combo, glow, and grow your slab back.

Built by **[Abin Abraham](https://github.com/abin41)**.

---

## Features

### Gameplay
- **One-tap stacking** — tap, click, or press Space to drop the sliding slab; overhang shatters into glass shards
- **Perfect drops** — exact landings trigger a glow, combo counter, and slab grow-back
- **50 levels across 5 chapters** — rising slab goals (5 → 62), increasing speed, and shrinking slabs, ending with the *Eternal Prism* finale; star ratings, level locks, and a scrolling level map
- **Endless mode** — stack as high as you can for a best score
- **Lives** — buy extra hearts (max 3); on a miss the game asks *"Use a life?"* so you choose whether to continue the same tower, retry, or go home — lives are never spent automatically

### Tasks & coins
- **Renewing tasks** — 6 active tasks at a time (tower heights, perfect drops, combos, steady hands, thread-the-needle, total stacks); completing one brings a fresh task
- **Manual claiming** — task coins are never auto-collected; tap **Claim** when you're ready
- **Balanced coin economy** — task rewards, level-completion coins (first clear pays more than replays), and a **50-coin cap per run** so coins stay worth earning

### Shop
- **7 buyable places** (100–750 coins; Sky Glass is free) — Sunset Bay, Mint Garden, Sakura Dream, Deep Ocean, Golden Hour, and Midnight City. The place you equip is used on the home screen and in every level until you buy and equip another; stack colors adapt to the place theme
- **7 slab shapes** (75–350 coins; Classic Glass is free) — Rounded Pebble, Octagon Cut, Round Disc, Diamond, Golden Trim, and Crystal Prism
- **Extra lives** for sale in the shop

### Profile
- Name, selectable **avatars** (6) and **frames** (5) with live preview on the stack-based login screen
- Home profile chip showing your avatar, name, and best score; tap to edit (age lives in the edit popup only)
- In-game **About Us** with the author's name and GitHub

### Presentation & performance
- **Procedural places** — every location is generated in code: floating island and cloud sea, palms and lighthouse, cottage garden with butterflies, torii and falling petals, coral reef with fish, wheat field and windmill, neon skyline in the rain
- **Planar reflection** — the tower reflects on a rippling mirror floor, and the sliding slab reflects in the tower's glossy top face
- **Per-place color grading** — each location has its own palette, tint, and vignette
- **Phone-optimized** — cached static scenery, adaptive quality tiers that step resolution/effects down before lag appears, frame-rate-independent motion, pause when hidden or when panels are open, safe-area aware layout, big touch targets, no scroll/zoom interference while playing
- Lightweight clear-glass loading screen, chunky glass-slab home menu, sound effects with mute, light/dark support

---

## How to play

1. Enter your name, pick an avatar and frame, and tap **Confirm**.
2. Tap **Play** to start your current level (or open **Levels** / **Endless**).
3. The slab slides on its own — **tap anywhere (or press Space)** to drop it.
4. Overhang shatters; a smaller slab means a harder next drop. Perfect drops build combo and grow the slab back.
5. Reach the level's slab goal to finish, earn stars and coins, and unlock the next level.
6. Check **Tasks** to claim coins from completed tasks, then spend them in **Places** and **Shapes**.
7. The **Home** button in the HUD takes you back anytime without dropping a slab.

> **Note:** progress (coins, levels, stars, shop items, lives, tasks, profile, best score) is **session-only** — it resets when you leave or reload the page. There is no account and nothing is stored or sent anywhere.

---

## Run it locally

The whole game is a single self-contained file: [`index.html`](index.html). All art, scenery, and sound are generated in code — there are no external assets to load.

**Option 1 — just open it**

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

**Option 2 — serve it** (recommended on phones / for testing)

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

Any static host works too — drop `index.html` on GitHub Pages, Netlify, Vercel, or your own server.

---

## Tech notes

- **Single-file HTML/CSS/JavaScript** — everything inline in `index.html` (~330 KB), zero dependencies, no build step, no network requests
- **Canvas 2D rendering** with isometric slabs, procedural scenery, sprite-cached static layers, and adaptive device-pixel-ratio tiers for smooth phone performance
- **Web Audio** for synthesized sound effects (no audio files)
- Responsive, portrait-first layout designed and tested at phone sizes; keyboard (Space) supported on desktop

## Project structure

```text
Glass-Stack/
├── index.html    # the entire game — markup, styles, and logic
├── README.md     # this file
├── LICENSE       # MIT
└── .gitignore
```

---

## About the author

**Abin Abraham** — MCA student, learning, building, and breaking things.
GitHub: [@abin41](https://github.com/abin41)

> *Every tower starts with a single slab of glass — drop it well, and see how high your light can climb.* ✨

## License

Released under the [MIT License](LICENSE) © Abin Abraham.
