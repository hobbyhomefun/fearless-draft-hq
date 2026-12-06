# Fearless Draft HQ

**A League of Legends Macro Scouting & Draft Management System for Cloud9's coaching staff.**

Built for the **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Category 2 (LoL)**.

Fearless Draft HQ replaces the spreadsheet chaos of pro draft prep with one screen that:

- **Simulates full pick/ban drafts** in the exact professional order, for a single game or a full **Fearless Draft best-of-5** — champions picked in earlier games are automatically burned for the rest of the series, and the shrinking pool is visualized live.
- **Recommends every pick and ban** with transparent, human-readable reasons: player comfort, opponent first-pick tendencies, synergy with your comp, counter value into enemy picks, and meta strength.
- **Estimates live win probability** after every single action, with a sparkline of how the draft has swung.
- **Scouts the opponent**: first-pick priorities, most-banned-against power picks, signature picks by role, macro tendencies (first dragon / Herald / first blood rates), and — critically — **how their draft identity shifts in Fearless Games 3 and 5**, the exact questions Cloud9's coaches ask before a series.
- **Generates "How to Win" counter-strategy lines** that update with the draft state (e.g., an opponent's power pick still open, an answer to a dive pick still available).
- **Profiles both compositions** (engage / dive / poke / frontline / scaling, damage split, comp identity) and exports a coach-ready Markdown draft summary.

An optional **simulated opponent** drafts the other side from its own tendency profile, so a coach can rehearse a full series solo in minutes.

## Run it

No build step, no dependencies, no server required:

```bash
# Option A: just open the file
open index.html            # macOS
xdg-open index.html        # Linux

# Option B: serve it (recommended)
python3 -m http.server 8000
# then visit http://localhost:8000
```

**Working in a JetBrains IDE:** open this folder as a project in **WebStorm** (or IntelliJ IDEA / PyCharm). Everything is plain HTML/CSS/JS, so the IDE's built-in preview and debugger work out of the box; committing the generated `.idea` folder is encouraged by the hackathon. The scoring engine (`js/engine.js`) is deliberately UI-free so it can be unit-tested in Node and extended (e.g., driven from a JetBrains plugin or a DataGrip-fed data pipeline) without touching the front end.

## Verify it

```bash
node tests/selfcheck.js
```

23 checks covering dataset integrity, the pick/ban sequence, Fearless series rules (picks lock, bans reset, a full Bo5 is completable, and the series is decided first-to-3 — no dead games after a clinch), win-probability sanity across 300 random drafts, recommendation validity, and scout-report generation. An optional DOM-level smoke test (`tests/browser-smoke.js`, requires `jsdom`) drives the real UI through three full games to a 3-0 series clinch.

## Project layout

```
index.html            the app shell
css/styles.css        dark broadcast-style theme (Cloud9 blue)
js/data.js            bundled SAMPLE dataset (champions, synergies, counters, team tendencies)
js/engine.js          draft state machine, scoring, win probability, recommendations, scouting
js/app.js             UI rendering + opponent simulation
tests/selfcheck.js    Node self-check suite (no dependencies)
tests/browser-smoke.js  optional jsdom UI test
docs/METHODOLOGY.md   how the model works and why coaches can trust it
docs/AI_SHOWCASE.md   bonus-prize case study: the AI-assisted build workflow
SUBMISSION.md         Devpost submission pack (title, description, video script)
```

## Data

The bundled dataset is **illustrative sample data**, hand-authored to mirror the shape and scale of professional draft data (champion presence/win rate, per-role player pools, pick/ban tendencies, macro rates). It is **not** real GRID statistics. `js/data.js` is intentionally structured as a drop-in replacement target: swap its tables for a GRID export and the engine, recommendations, and scouting all work unchanged.

## How it maps to the Category 2 blueprint

| Blueprint capability | Where it lives |
| --- | --- |
| Modular Draft Organizer, Fearless-Draft ready | Draft board + series strip; `engine.js` enforces Fearless locks across Games 1–5 |
| Draft Tendency Analysis & Recommendations | Scout Report panel + ban/pick recommendation engine |
| Supporting Macro Context | Opponent macro profile (dragon/Herald/first-blood, game length, style note) |
| "How to Win" counter-strategies (next-level) | Live insights feed, regenerated after every action |
| Live Draft Winrate Impact (next-level) | Win-probability bar + sparkline, updated after every pick/ban |

## License

MIT — see `LICENSE`.

*Fearless Draft HQ is a hackathon project. League of Legends and champion names are trademarks of Riot Games; this project is not affiliated with or endorsed by Riot Games. Champion and team data in the demo is illustrative.*
