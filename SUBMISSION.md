# Devpost Submission Pack — Fearless Draft HQ

**Hackathon:** Cloud9 × JetBrains: Sky's The Limit Hackathon 2026
**Category:** Category 2 (LoL) — Macro Scouting & Draft Management System
**Deadline:** January 12, 2027, 1:00 PM CST (11:00 AM PT)
**Status:** Build complete and verified. NOT yet registered or submitted.

---

## Project title

**Fearless Draft HQ**

## Tagline

Scout smarter, draft sharper: a Fearless-Draft-ready draft simulator and
opponent-scouting system that turns Cloud9's spreadsheet chaos into live,
explained pick/ban recommendations and win-probability reads.

## Description (paste into Devpost)

### Inspiration

Before every series, Cloud9's coaches wade through spreadsheets — opponent
pick/ban history, per-player champion pools, patch meta — while Fearless
Draft quietly shrinks the champion pool underneath them. We built the tool
that does that prep on one screen, and answers the two questions the
Submission Specifics say coaches actually ask: *what tendencies repeat for
this opponent?* and *how does their draft shift in a Fearless Game 3, 4,
or 5?*

### What it does

- **Rules-exact draft simulator** — the full professional pick/ban order for
  a single game or a Fearless best-of-5. Record a game result and its 10
  picks are burned for the rest of the series, exactly like real Fearless
  Draft; the series strip tracks score and total champions burned.
- **Explained recommendations for every pick and ban** — each suggestion
  carries reason chips: player comfort %, opponent first-pick tendency,
  synergy with your comp, counter value into enemy locks, meta strength.
  No black box; the staff can override anything with one click.
- **Live win probability** — a logistic read on the draft state that updates
  after every action, with a sparkline showing how the draft has swung.
- **Opponent scout report** — first-pick priorities, most-banned-against
  power picks, signature picks by role, macro tendencies (first dragon,
  Herald, first blood, game length), per-game Fearless game-plan shifts, and
  from Game 3 an accounting of which comfort picks the opponent has already
  lost to the Fearless burn.
- **"How to Win" insights** — counter-strategy lines regenerated after every
  action (open power picks to steal, counter answers still available, macro
  tells to draft against).
- **Composition profiles** for both teams and a one-click **Markdown draft
  summary export** for the coaching staff's notes.
- **Simulated opponent mode** — the other side drafts from its own tendency
  profile, so a coach can rehearse an entire series solo.

### How we built it

Zero-dependency HTML/CSS/JavaScript in three layers: a hand-authored sample
dataset (`js/data.js`, 84 champions and 7 teams, structured exactly like a
GRID export so it can be swapped 1:1), a pure-logic draft engine
(`js/engine.js` — state machine, scoring, win probability, recommendations,
scouting; no DOM, fully unit-testable), and the UI (`js/app.js`). A 20-case
Node self-check suite validates everything from dataset integrity to
Fearless rules to probability sanity across 300 random drafts, and a jsdom
smoke test drives the real UI through a full game and into a Fearless
Game 2.

**JetBrains tools — stated honestly:** the code was authored with Claude, an
AI coding agent, in an agent-driven environment (the workflow the hackathon
promotes via JetBrains Air, which hosts agents like Junie, Codex, and
Claude). The project is intentionally IDE-agnostic and opens as a WebStorm
project with zero build friction; the final packaging pass — opening the
repo in WebStorm, running it, and committing the `.idea` folder — is part
of our submission checklist, and our AI workflow case study is included at
`docs/AI_SHOWCASE.md` for the Best AI-Powered Workflow Story bonus prize.

**Data honesty:** bundled tendencies are an illustrative sample dataset,
labeled as such in the app. They mirror the shape of professional draft
data; they are not real GRID statistics.

### Challenges

- Making Fearless Draft a rules-level feature (state across games) rather
  than a UI filter — including proving a full Bo5 is completable from the
  pool.
- Calibrating win probability so drafts feel meaningful without absurd
  swings (a random-draft Monte Carlo in the test suite caught our first,
  over-hot calibration).
- A browser-only bug the Node tests couldn't see: dataset globals never
  reach `window` from a classic script — caught by the DOM smoke test.

### What's next

Swap the sample tables for a real GRID export (no engine changes), add
red-side series support, fit the win-probability model on historical draft
data, and package the engine as a WebStorm plugin panel for in-IDE prep.

## Built with

JavaScript · HTML · CSS · Node.js (tests) · Claude (AI coding agent) ·
WebStorm-ready project layout

## Demo video script (target 2:45, hard limit 3:00)

| Time | Shot | Narration |
| --- | --- | --- |
| 0:00–0:15 | Title card → app home, opponent = Gen.G, Fearless Bo5 selected | "This is Fearless Draft HQ — the draft-prep system we built for Cloud9's coaches for Category 2. One screen replaces the spreadsheets." |
| 0:15–0:40 | Scout Report panel close-up | "Before a single ban, the scout report answers the staff's first question: Gen.G's tendencies. Azir is the keystone — 24% of their first picks, banned against them 32% of the time. Watch the recommendations agree." |
| 0:40–1:05 | Ban phase: click the top ban recommendation (Azir); sim opponent bans; probability bar moves | "Every recommendation explains itself — comfort, tendencies, counters, meta. The opponent is simulated from their own profile, and the live win probability moves with every action." |
| 1:05–1:35 | Pick phase: draft a dive comp; show Poppy recommendation with counter chip into Jarvan + Vi; comp profile fills in | "When BLG-style dive comes in, the engine surfaces the answer — Poppy, with the counter math shown. The comp profile calls our identity as we build it." |
| 1:35–1:55 | How to Win panel; finish the draft; final probability + sparkline | "The How to Win feed keeps finding edges — open power picks, macro tells — and the sparkline tells the whole story of the draft." |
| 1:55–2:25 | Click "C9 won this game" → Game 2: 10 tiles locked with G1 badges, burned counter, scout report's Fearless-impact line | "Now Fearless Draft bites. Game 2: those ten picks are gone — locked tiles, burned counter, and the scout report shows exactly which comfort picks Gen.G just lost." |
| 2:25–2:45 | Export summary → open the Markdown; closing card with repo + category | "One click exports the coach's summary. Fearless Draft HQ — scout smarter, draft sharper. Category 2, Cloud9 × JetBrains." |

Recording notes: 1080p browser at 100% zoom, dark room not needed; rehearse
the click path once (the simulated opponent runs at ~0.6 s/turn, so a full
game films in about 90 seconds of raw footage — trim pauses, not content).
No third-party music or trademarks in the video beyond the project itself.

## Submission checklist (what remains — for Jayden)

- [ ] Register for the hackathon on cloud9.devpost.com ("Join Hackathon") —
      registration also triggers the free JetBrains All Products Pack + AI
      Ultimate trial codes email.
- [ ] Push this folder to a **public** GitHub/GitLab/Bitbucket repo (the
      MIT `LICENSE` is already at the root, as the rules require).
- [ ] Optional but encouraged: open the repo in WebStorm once, run it, and
      commit the generated `.idea` folder.
- [ ] Record the demo video from the script above; upload **public** to
      YouTube (under 3 minutes).
- [ ] On the Devpost submission form: paste the title/tagline/description
      above, select **Category 2**, link the repo, link the video, paste
      the methodology summary from `docs/METHODOLOGY.md`, and link
      `docs/AI_SHOWCASE.md` for the bonus prize.
- [ ] Submit before **Jan 12, 2027, 1:00 PM CST**.

## Eligibility notes (from the Official Rules)

Open to individuals at/above the age of majority where they reside; not open
to residents of Brazil, Quebec, Russia, Crimea, Cuba, Iran, North Korea or
other OFAC-sanctioned jurisdictions, nor to employees/agents of Cloud9,
Devpost, JetBrains, or GRID. Project must be new (it is — built during the
submission period) and use at least one JetBrains tool (see the honest
tooling statement above and complete the WebStorm packaging step). All
submission materials must be in English (they are).
