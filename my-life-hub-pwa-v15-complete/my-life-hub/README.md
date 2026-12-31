# Life Hub PWA (Launchpad · The Quiet Shelf · Hevy)

A unified, dark-mode, offline-ready Progressive Web App combining:
1. **Launchpad (ADHD Planner)** — Two-tier anchor schedule (hard anchors + floating flex blocks), live countdown strip, energy-level toggle, context-filtered "Pick For Me" roulette, 2-minute escape hatch timer, micro-steps, Web Audio brown noise body-doubling, and guilt-free rollover.
2. **The Quiet Shelf (Book Tracker)** — Floating natural wood shelves (Oak, Walnut, Espresso, Pine), solid-colored spines with shuffle + cover URL toggle, half-star ratings, year-filtered reading goal & stats, editable reading streak, random TBR picker, and Goodreads/Fable CSV import/export.
3. **Hevy Workout Dashboard** — Live Hevy API sync via Netlify serverless function (`netlify/functions/hevy-proxy.js`), CSV import fallback, Planet Fitness A/B split rotation, 2-for-2 "Ready to Increase" progression alerts, cardio separation, and a color-coded monthly heatmap.

## Deploying to Netlify (with Live Hevy Sync)

1. Push the `my-life-hub` folder to a new GitHub repository (or deploy via Netlify CLI).
   *Note: Netlify serverless functions (`netlify/functions/hevy-proxy.js`) deploy automatically when connected to GitHub or deployed via `netlify deploy --prod`.*
2. In your Netlify dashboard, go to **Site configuration → Environment variables** and add:
   - **Key:** `HEVY_API_KEY`
   - **Value:** Your personal Hevy Pro API key (from Hevy Developer Settings)
3. Trigger a redeploy so the function picks up the environment variable.
4. Open your Netlify URL on Android Chrome or Desktop Chrome/Edge and tap **Install App** (or **Add to Home screen**).
