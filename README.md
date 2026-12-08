# Spotify usability test (concept redesign)

A Maze-style unmoderated usability test that runs on GitHub Pages.
Student project for a UX class — not affiliated with Spotify.

- **Take the test:** `index.html`
- **See results:** `results.html` (Maze-style report: success rate, time, misclick rate, paths, ratings, answers)
- **Results storage:** every finished test is sent to a Google Sheet through a Google Apps Script web app (`apps-script.gs`). Paste the web app URL into `data.js` → `endpoint`.

## What's tested
1. Turn on data saver · 2. Clear the cache (Data & storage card iteration)
3. Music stopped playing (error banner + connection check)
4. Find your listening stats in **Version A** (Your stats chip on Home) and **Version B** (Your stats chip in Your Library). The order is randomized per tester.
Plus ease ratings, a preference question, open questions and a short "about you" question.

Screens and clickable areas were exported from the Figma file "Spotify", page "Test – Data & storage".
