# Methodology — Fearless Draft HQ

## The problem

Before a professional League of Legends series, a coaching staff juggles
spreadsheets of opponent pick/ban history, champion pools per player, patch
meta, and — since Fearless Draft became the standard — the compounding
question of how the champion pool shrinks across a best-of-5. The Cloud9 ×
JetBrains Category 2 brief asks for a tool that eliminates that spreadsheet
chaos and accelerates pre-match preparation. Fearless Draft HQ answers with
three coupled systems: a rules-exact draft simulator, a transparent scoring
model, and a tendency-driven scouting layer.

## 1. Rules-exact draft simulation

The engine implements the standard professional pick/ban order (6 bans →
6 picks → 4 bans → 4 picks, alternating exactly as in pro play) as a pure
state machine (`js/engine.js`, no DOM dependencies). **Fearless Draft** is a
first-class rule, not a display filter: when a game ends and a result is
recorded, that game's 10 picks move into a series-level lock set; bans reset,
as they do in real Fearless series. The series is first-to-3, as in real
play: once a team records its third win the series is over and no dead
games are drafted. A self-check proves a full Bo5 is completable from the
bundled 84-champion pool, that locked champions can never be re-selected,
and that a 3-0 or 3-1 clinch ends the series.

## 2. Transparent scoring (no black box)

Every champion carries a **meta power** score derived from presence and win
rate in the dataset. A pick's value is then computed additively and — this is
the design point — **every point is explained in the UI**:

- **Meta power**: the champion's baseline strength this patch.
- **Synergy**: hand-authored pair bonuses (e.g., Xayah–Rakan, Orianna–Jarvan IV)
  with champions already in your comp.
- **Counter value**: authored matchup edges into champions the opponent has
  already locked (e.g., Poppy into Jarvan IV + Vi dive).
- **Comfort**: the picking player's historical share on that champion, from
  the team dataset — because a B-tier champion a player has 200 games on
  beats an S-tier first-timer in a Game 5.
- **Role coverage**: a small bonus for filling an unfilled role.

Ban recommendations invert the lens: they score the *opponent's* comfort,
first-pick priorities, how often the league bans a champion against them,
and the threat a champion poses into picks you already hold. Coaches see the
reason chips on every recommendation and can override with one click — the
tool advises, the staff decides.

## 3. Live win probability

Team strength is the sum of pick values plus composition coherence terms
(mixed damage threat, having at least one engage tool, a penalty for a
finished comp with no way to start a fight). Blue's win probability is a
logistic function of the strength differential plus a small blue-side
(first-pick) edge, clamped to 5–95% because a draft alone never decides a
game. The model is deliberately conservative: the self-check verifies the
probability stays in band across 300 random drafts and moves in the correct
direction when a high-value pick is made. It is an estimate for rehearsal
and discussion, presented as one — not a betting line.

## 4. Scouting that answers the judges' questions

The brief's example coaching questions are treated as acceptance tests:

- *"What pick/ban tendencies repeat most often for this opponent?"* → the
  Scout Report panel: first-pick priorities with shares, most-banned-against
  power pick, signature pick per role, and the opponent's own ban habits.
- *"How does the opponent's draft strategy shift in a Fearless Game 3, 4, or
  5?"* → each team carries per-phase game-plan notes, and from Game 3 the
  report computes **which comfort picks the opponent has already burned**,
  so the staff sees the thinned pool, not just a static note.
- *"How do we win this draft?"* → a live insight feed regenerated after
  every action: open power picks to steal or ban, available counter answers
  to enemy locks, macro tells (e.g., a first-dragon-focused opponent taxed
  by an early bot-side comp).

## 5. Data honesty

The bundled dataset is **illustrative sample data**, authored to mirror the
shape and scale of professional draft data. It is labeled as such in the UI
footer, the README, and the data file itself. The data layer was designed
against the structure a GRID export provides, so replacing the sample tables
with real GRID data changes no engine code — that swap is the intended
production path, and the self-check's referential-integrity tests will
validate any replacement dataset automatically.

## Limitations & roadmap

- Win probability is a heuristic rehearsal aid, not a trained model; with
  real GRID data it could be fit by logistic regression on historical drafts.
- Role assignment is greedy first-fit; a full assignment optimizer would
  handle flex picks more precisely.
- Side selection is fixed (Cloud9 blue) in this version; red-side series
  and per-game side choice are the natural next iteration.
- Player pools are team-level aggregates; per-player champion mastery
  grades would sharpen comfort scoring.
