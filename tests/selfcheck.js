/*
 * Self-check for Fearless Draft HQ.
 * Run:  node tests/selfcheck.js
 * Exits non-zero on any failure. Covers: dataset integrity, draft order,
 * Fearless series rules, win-probability sanity, recommendation validity,
 * and scouting insight generation.
 */
"use strict";
const assert = require("assert");
const path = require("path");
const data = require(path.join(__dirname, "..", "js", "data.js"));
const E = require(path.join(__dirname, "..", "js", "engine.js"));

let passed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("  ok  " + name); }
  catch (err) { console.error("FAIL  " + name + "\n      " + err.message); process.exitCode = 1; }
}

console.log("== Dataset integrity ==");
check("champion pool is large enough for a Fearless Bo5 (>= 70)", () => {
  assert.ok(E.CHAMP_IDS.length >= 70, "only " + E.CHAMP_IDS.length + " champions");
});
check("champion ids are unique and well-formed", () => {
  assert.strictEqual(new Set(E.CHAMP_IDS).size, E.CHAMP_IDS.length);
  for (const id of E.CHAMP_IDS) {
    const c = E.CHAMPS[id];
    assert.ok(c.name && c.roles.length >= 1 && ["AD", "AP", "Mixed"].includes(c.dmg), id);
    assert.ok(c.presence >= 0 && c.presence <= 100 && c.winRate >= 0 && c.winRate <= 100, id);
    for (const r of c.roles) assert.ok(E.ROLES.includes(r), id + " role " + r);
  }
});
check("every role has at least 12 champions", () => {
  for (const role of E.ROLES) {
    const n = E.CHAMP_IDS.filter((id) => E.CHAMPS[id].roles.includes(role)).length;
    assert.ok(n >= 12, role + " has only " + n);
  }
});
check("synergy references point at real champions", () => {
  for (const [a, map] of Object.entries(data.SYNERGY)) {
    assert.ok(E.CHAMPS[a], "synergy key " + a);
    for (const b of Object.keys(map)) assert.ok(E.CHAMPS[b], `synergy ${a}->${b}`);
  }
});
check("counter references point at real champions", () => {
  for (const [a, map] of Object.entries(data.COUNTERS)) {
    assert.ok(E.CHAMPS[a], "counter key " + a);
    for (const b of Object.keys(map)) assert.ok(E.CHAMPS[b], `counter ${a}->${b}`);
  }
});
check("team data references real champions and sane shares", () => {
  for (const [tid, team] of Object.entries(data.TEAMS)) {
    for (const role of E.ROLES) {
      assert.ok(Array.isArray(team.pools[role]) && team.pools[role].length >= 3, `${tid}.${role}`);
      for (const [cid, share] of team.pools[role]) {
        assert.ok(E.CHAMPS[cid], `${tid}.${role} -> ${cid}`);
        assert.ok(share > 0 && share <= 1, `${tid}.${role} ${cid} share ${share}`);
      }
    }
    for (const key of ["firstPicks", "banBy", "banAgainst"]) {
      for (const [cid, share] of team[key]) assert.ok(E.CHAMPS[cid], `${tid}.${key} -> ${cid}`);
    }
    assert.ok(team.gamePlan.g1 && team.gamePlan.g3 && team.gamePlan.g5, tid + " gamePlan");
  }
});

console.log("== Draft order & rules ==");
check("draft order is 20 steps: 10 bans + 10 picks, standard sequence", () => {
  assert.strictEqual(E.DRAFT_ORDER.length, 20);
  assert.strictEqual(E.DRAFT_ORDER.filter((a) => a.type === "ban").length, 10);
  assert.strictEqual(E.DRAFT_ORDER.filter((a) => a.type === "pick").length, 10);
  const expected = [
    ["blue","ban"],["red","ban"],["blue","ban"],["red","ban"],["blue","ban"],["red","ban"],
    ["blue","pick"],["red","pick"],["red","pick"],["blue","pick"],["blue","pick"],["red","pick"],
    ["red","ban"],["blue","ban"],["red","ban"],["blue","ban"],
    ["red","pick"],["blue","pick"],["blue","pick"],["red","pick"],
  ];
  E.DRAFT_ORDER.forEach((a, i) => {
    assert.strictEqual(a.side, expected[i][0], "step " + (i + 1) + " side");
    assert.strictEqual(a.type, expected[i][1], "step " + (i + 1) + " type");
  });
});
check("a full draft completes with unique champions and rejects replays", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "t1", fearless: false });
  const avail = () => E.availableChampions(s);
  while (!E.isComplete(s)) E.applyAction(s, avail()[0]);
  assert.strictEqual(s.draft.picks.blue.length + s.draft.picks.red.length, 10);
  assert.throws(() => E.applyAction(s, "ahri"), /complete/);
});
check("banned/picked champions cannot be selected again", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "geng", fearless: false });
  E.applyAction(s, "azir"); // blue ban 1
  assert.throws(() => E.applyAction(s, "azir"), /unavailable/);
});
check("Fearless: picks carry over as locks, bans do not", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "flyquest", fearless: true });
  const g1firstBan = E.availableChampions(s)[0];
  E.applyAction(s, g1firstBan); // a ban — must NOT lock
  while (!E.isComplete(s)) E.applyAction(s, E.availableChampions(s)[0]);
  const g1picks = [...s.draft.picks.blue, ...s.draft.picks.red];
  E.recordResultAndAdvance(s, "blue");
  assert.strictEqual(s.gameNumber, 2);
  const un = E.unavailable(s);
  for (const pid of g1picks) assert.ok(un.has(pid), pid + " should be fearless-locked in game 2");
  assert.ok(!un.has(g1firstBan), "bans must reset between games");
});
check("recordResult validates the winner and does not advance on its own", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "t1", fearless: true });
  assert.throws(() => E.recordResult(s, "blue"), /not complete/);
  while (!E.isComplete(s)) E.applyAction(s, E.availableChampions(s)[0]);
  assert.throws(() => E.recordResult(s, "banana"), /Invalid winner/);
  E.recordResult(s, "blue");
  assert.strictEqual(s.gameNumber, 1, "recordResult must not advance the game counter");
  assert.strictEqual(s.results[1], "blue");
  assert.strictEqual(s.fearlessLocked.length, 10, "game 1 picks must burn immediately");
});
check("a Fearless Bo5 is decided at 3 wins (first-to-3)", () => {
  const play = (s) => { while (!E.isComplete(s)) E.applyAction(s, E.availableChampions(s)[0]); };
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "g2", fearless: true });
  assert.strictEqual(E.seriesWinner(s), null);
  play(s); E.recordResultAndAdvance(s, "blue");
  play(s); E.recordResultAndAdvance(s, "red");
  play(s); E.recordResult(s, "blue");
  assert.strictEqual(E.seriesWinner(s), null, "2-1 must not decide the series");
  E.advanceToNextGame(s);
  play(s); E.recordResult(s, "blue");
  assert.strictEqual(E.seriesWinner(s), "blue", "3-1 must clinch the series");
  const single = E.startSeries({ blueTeamId: "cloud9", redTeamId: "g2", fearless: false });
  assert.strictEqual(E.seriesWinner(single), null, "single drafts have no series winner");
});
check("Fearless Bo5 can complete all 5 games from the pool", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "blg", fearless: true });
  for (let g = 1; g <= 5; g++) {
    while (!E.isComplete(s)) {
      const recs = E.currentAction(s).type === "pick" ? E.recommendPicks(s, 1) : E.recommendBans(s, 1);
      assert.ok(recs.length === 1, "no recommendation available in game " + g);
      E.applyAction(s, recs[0].champId);
    }
    if (g < 5) E.recordResultAndAdvance(s, g % 2 ? "blue" : "red");
  }
  assert.strictEqual(s.fearlessLocked.length, 40);
});

console.log("== Win probability ==");
check("empty draft starts near blue-side edge (50-55%)", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "t1", fearless: false });
  const p = E.winProbability(s, s.draft);
  assert.ok(p >= 50 && p <= 55, "got " + p);
});
check("probability stays in [5, 95] across 300 random drafts", () => {
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let t = 0; t < 300; t++) {
    const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "g2", fearless: false });
    while (!E.isComplete(s)) {
      const av = E.availableChampions(s);
      E.applyAction(s, av[Math.floor(rnd() * av.length)]);
      const p = E.winProbability(s, s.draft);
      assert.ok(!Number.isNaN(p) && p >= 5 && p <= 95, "prob out of band: " + p);
    }
  }
});
check("drafting a high-power pick moves probability toward that side", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "t1", fearless: false });
  // fast-forward through bans with the six lowest-power choices
  const lowImpact = [...E.CHAMP_IDS].sort((a, b) => E.CHAMPS[a].power - E.CHAMPS[b].power).slice(0, 6);
  for (const id of lowImpact) E.applyAction(s, id);
  const before = E.winProbability(s, s.draft);
  const best = E.recommendPicks(s, 1)[0].champId; // blue pick 1
  E.applyAction(s, best);
  const after = E.winProbability(s, s.draft);
  assert.ok(after > before, `expected prob to rise for blue: ${before} -> ${after}`);
});

console.log("== Recommendations ==");
check("pick recommendations are available, sorted, and reasoned", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "teamliquid", fearless: true });
  while (E.currentAction(s).type === "ban") {
    const b = E.recommendBans(s, 1)[0];
    E.applyAction(s, b.champId);
  }
  const recs = E.recommendPicks(s, 5);
  assert.strictEqual(recs.length, 5);
  for (let i = 1; i < recs.length; i++) assert.ok(recs[i - 1].value >= recs[i].value, "not sorted");
  const un = E.unavailable(s);
  for (const r of recs) assert.ok(!un.has(r.champId), r.champId + " unavailable");
  assert.ok(recs[0].reasons.length >= 1, "top recommendation should carry a reason");
});
check("ban recommendations target the opponent's profile", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "geng", fearless: false });
  const recs = E.recommendBans(s, 5);
  assert.strictEqual(recs.length, 5);
  // Gen.G's keystone Azir (32% banned-against, 26% mid pool, 24% first pick) must be a top-3 ban
  assert.ok(recs.slice(0, 3).some((r) => r.champId === "azir"), "Azir should be a top ban vs Gen.G, got " + recs.map(r => r.champId).join(","));
});
check("Poppy is surfaced as a counter into dive picks", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "blg", fearless: false });
  // bans
  for (const b of ["skarner", "aurora", "ksante", "varus", "kalista", "rumble"]) E.applyAction(s, b);
  E.applyAction(s, "ambessa");        // blue pick 1
  E.applyAction(s, "jarvan");         // red pick 1 (dive)
  E.applyAction(s, "vi");             // red pick 2 (dive)
  const recs = E.recommendPicks(s, 8);
  const poppy = recs.find((r) => r.champId === "poppy");
  assert.ok(poppy, "Poppy should be recommended into Jarvan+Vi");
  assert.ok(poppy.reasons.some((r) => r.kind === "counter"), "Poppy rec should cite counter value");
});

console.log("== Scouting ==");
check("scout report answers the judges' questions for every team & game", () => {
  for (const tid of Object.keys(data.TEAMS)) {
    for (let g = 1; g <= 5; g++) {
      const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: tid, fearless: true });
      s.gameNumber = g;
      const lines = E.scoutReport(s, tid);
      assert.ok(lines.length >= 5, `${tid} game ${g}: only ${lines.length} lines`);
      assert.ok(lines.some((l) => /first-pick/i.test(l)), tid + " missing first-pick tendency");
      assert.ok(lines.some((l) => /Game \d tendency/.test(l)), tid + " missing per-game tendency");
    }
  }
});
check("scout report counts comfort burns from ANY earlier game, not just games 1-2", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "geng", fearless: true });
  s.gameNumber = 4;
  s.fearlessLockedByGame = { 3: ["yunara"] }; // Yunara: 28% of Gen.G's adc pool, burned in game 3 only
  s.fearlessLocked = ["yunara"];
  const line = E.scoutReport(s, "geng").find((l) => /Fearless impact/.test(l));
  assert.ok(line && /Yunara/.test(line), "game-3 burn must surface in the game-4 report, got: " + line);
});
check("how-to-win generates draft-aware lines mid-draft", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "geng", fearless: false });
  const lines = E.howToWin(s);
  assert.ok(lines.length >= 2, "expected >= 2 insight lines, got " + lines.length);
  assert.ok(lines.some((l) => /Azir/.test(l)), "should flag Gen.G's open Azir");
});
check("comp profile identifies a dive comp", () => {
  const s = E.startSeries({ blueTeamId: "cloud9", redTeamId: "t1", fearless: false });
  const draft = { bans: { blue: [], red: [] }, picks: { blue: ["jarvan", "ahri", "kaisa", "alistar", "camille"], red: [] } };
  const prof = E.compProfile(s, draft, "blue");
  assert.ok(/Dive|engage/i.test(prof.identity), "identity was: " + prof.identity);
  assert.ok(prof.dmg.AD >= 2 && prof.dmg.AP >= 2, "damage split wrong");
});

console.log(`\n${passed} checks passed${process.exitCode ? " (with failures above)" : ""}.`);
