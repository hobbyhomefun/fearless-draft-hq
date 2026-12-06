# Bonus Prize Case Study — Best AI-Powered Workflow Story

## How Fearless Draft HQ was built with an AI coding agent

**The honest headline first:** this project was built by a solo entrant
working with **Claude, an AI coding agent** — the same class of agent the
hackathon itself promotes running inside JetBrains Air ("work with coding
agents like Junie, Codex or Claude to guide their progress"). The code was
authored in an agent-driven environment rather than typed into a JetBrains
IDE, and this write-up doesn't pretend otherwise. What follows is what the
AI workflow genuinely did, where it failed, and the JetBrains steps that
complete the entry.

## The workflow

1. **Rules before code.** The agent's first task was research: read the
   hackathon's Official Rules and Submission Specifics end-to-end and
   extract a build spec — Category 2's blueprint capabilities, the judging
   criteria, and the two example coaching questions, which became the
   product's acceptance tests ("what tendencies repeat?", "how does the
   draft shift in a Fearless Game 3–5?").

2. **Data → engine → tests → UI, in that order.** The agent authored the
   84-champion / 7-team sample dataset, then a pure-logic draft engine
   (state machine, scoring, win probability, recommendations, scouting),
   then a **20-case self-check suite**, and only then the UI. Each layer
   was verified before the next was built on it.

3. **Tests caught real bugs — including one only a DOM could find.** The
   Node suite caught a miscalibrated win-probability curve (random drafts
   pinned at the clamp bounds) and recalibrated it. Then a jsdom browser
   smoke test caught a subtler failure: the engine loaded its dataset via
   `window` properties, but top-level `const` in a classic script never
   lands on `window` — the app would have rendered an empty page in a real
   browser. The fix (an explicit `globalThis.FD_DATA` namespace) took
   minutes; without an automated UI test it would have been the demo video
   that found it.

4. **Iteration at agent speed.** The full loop — dataset, engine, tests,
   UI, documentation — ran in a single working session, with the human
   entrant directing scope (scouting tool over mini game; honesty over
   hype on data and tooling) and the agent executing and self-verifying.

## The JetBrains tie-in

- The project is deliberately **IDE-agnostic, zero-dependency HTML/CSS/JS**
  so it opens cleanly as a WebStorm project — no build tooling to fight.
- The engine/UI split mirrors how you'd grow this in the JetBrains
  ecosystem: `engine.js` is a portable module that a WebStorm-run front end,
  a DataGrip-fed data pipeline, or a JetBrains plugin could all consume.
- **Final packaging step (entrant, ~15 minutes):** register for the
  hackathon, claim the free JetBrains All Products Pack + AI Ultimate trial
  codes, open this repo in WebStorm, run it, let Junie/Air review the diff,
  and commit the generated `.idea` folder as the rules encourage. That is
  also the natural setup for the roadmap work (red-side drafts, a
  GRID-data loader) with Junie pair-programming inside the IDE.

## What AI changed about this build

The scarce resource in a hackathon isn't typing speed — it's *verified
scope*. The agent workflow let one person attempt the ambitious version of
the brief (both featured blueprint ideas, plus both "next level" features:
live win-rate impact and data-backed how-to-win insights) because every
layer carried its own tests. The lesson we'd hand to next year's entrants:
**give the agent acceptance tests before you give it features.** The two
coaching questions in the Submission Specifics became literal test cases in
`tests/selfcheck.js` — and they pass.
