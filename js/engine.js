/*
 * Fearless Draft HQ — draft engine (pure logic, no DOM).
 * Works in the browser (window.DraftEngine) and in Node for self-checks.
 *
 * Implements:
 *  - The standard professional pick/ban order (20 steps).
 *  - Fearless Draft series rules: champions PICKED in earlier games of the
 *    series are locked for the rest of the series; bans reset every game.
 *  - A transparent scoring model (meta power + synergy + counters + comfort).
 *  - Live win-probability estimation from the current draft state.
 *  - Pick/ban recommendation engines with human-readable reasons.
 *  - Opponent scouting insights generated from the bundled tendency data.
 */
(function (global) {
  "use strict";

  // In Node, pull the dataset via require. In the browser, data.js (loaded
  // first) publishes it as globalThis.FD_DATA.
  const DATA = typeof module !== "undefined" && module.exports && typeof require !== "undefined"
    ? require("./data.js")
    : global.FD_DATA;
  const CHAMPION_ROWS = DATA.CHAMPION_ROWS;
  const SYNERGY = DATA.SYNERGY;
  const COUNTERS = DATA.COUNTERS;
  const TEAMS = DATA.TEAMS;

  /* ---------- Champion index ---------- */
  const CHAMPS = {};
  for (const [id, name, roles, dmg, pr, wr, tags, curve] of CHAMPION_ROWS) {
    CHAMPS[id] = {
      id, name,
      roles: roles.split(","),
      dmg,
      presence: pr,
      winRate: wr,
      tags: tags.split(","),
      curve,
      // Meta power 30..75: win rate dominates, presence nudges.
      power: Math.round(50 + (wr - 50) * 1.6 + (pr - 18) * 0.22),
    };
  }
  const CHAMP_IDS = Object.keys(CHAMPS);
  const ROLES = ["top", "jungle", "mid", "adc", "support"];

  /* ---------- Draft order (standard pro pick/ban) ---------- */
  const DRAFT_ORDER = [
    ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"], ["red", "ban"],
    ["blue", "pick"], ["red", "pick"], ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
    ["red", "ban"], ["blue", "ban"], ["red", "ban"], ["blue", "ban"],
    ["red", "pick"], ["blue", "pick"], ["blue", "pick"], ["red", "pick"],
  ].map(([side, type], i) => ({ step: i + 1, side, type }));

  /* ---------- State ---------- */
  function createSeries(opts) {
    return {
      blueTeamId: opts.blueTeamId,
      redTeamId: opts.redTeamId,
      fearless: !!opts.fearless,
      gameNumber: 1,
      fearlessLocked: [],          // champ ids picked in previous games
      fearlessLockedByGame: {},    // gameNumber -> [champIds picked]
      results: {},                 // gameNumber -> "blue" | "red"
      draft: null,
    };
  }

  function newDraft(series) {
    return {
      stepIndex: 0,
      bans: { blue: [], red: [] },
      picks: { blue: [], red: [] },
      probHistory: [winProbability(series, { bans: { blue: [], red: [] }, picks: { blue: [], red: [] } })],
    };
  }

  function startSeries(opts) {
    const s = createSeries(opts);
    s.draft = newDraft(s);
    return s;
  }

  function currentAction(series) {
    if (!series.draft || series.draft.stepIndex >= DRAFT_ORDER.length) return null;
    return DRAFT_ORDER[series.draft.stepIndex];
  }

  function isComplete(series) {
    return series.draft && series.draft.stepIndex >= DRAFT_ORDER.length;
  }

  function unavailable(series) {
    const d = series.draft;
    const set = new Set([...d.bans.blue, ...d.bans.red, ...d.picks.blue, ...d.picks.red]);
    if (series.fearless) for (const id of series.fearlessLocked) set.add(id);
    return set;
  }

  function availableChampions(series) {
    const un = unavailable(series);
    return CHAMP_IDS.filter((id) => !un.has(id));
  }

  function applyAction(series, champId) {
    const action = currentAction(series);
    if (!action) throw new Error("Draft is already complete");
    if (!CHAMPS[champId]) throw new Error("Unknown champion: " + champId);
    if (unavailable(series).has(champId)) throw new Error("Champion unavailable: " + champId);
    const d = series.draft;
    if (action.type === "ban") d.bans[action.side].push(champId);
    else d.picks[action.side].push(champId);
    d.stepIndex += 1;
    d.probHistory.push(winProbability(series, d));
    return action;
  }

  /* Record the current game's result (and, in Fearless mode, burn its picks)
   * WITHOUT advancing. Use advanceToNextGame() to move on, or check
   * seriesWinner() first — a Bo5 ends as soon as a team reaches 3 wins. */
  function recordResult(series, winnerSide) {
    if (!isComplete(series)) throw new Error("Draft not complete");
    if (winnerSide !== "blue" && winnerSide !== "red") throw new Error("Invalid winner side: " + winnerSide);
    series.results[series.gameNumber] = winnerSide;
    if (series.fearless) {
      const picked = [...series.draft.picks.blue, ...series.draft.picks.red];
      series.fearlessLockedByGame[series.gameNumber] = picked;
      series.fearlessLocked.push(...picked);
    }
    return series;
  }

  function advanceToNextGame(series) {
    series.gameNumber += 1;
    series.draft = newDraft(series);
    return series;
  }

  function recordResultAndAdvance(series, winnerSide) {
    recordResult(series, winnerSide);
    return advanceToNextGame(series);
  }

  /* A Fearless Bo5 is first-to-3: returns "blue" | "red" once a team has
   * clinched the series, otherwise null. */
  function seriesWinner(series) {
    if (!series.fearless) return null;
    let blue = 0, red = 0;
    for (const r of Object.values(series.results)) { if (r === "blue") blue += 1; else if (r === "red") red += 1; }
    if (blue >= 3) return "blue";
    if (red >= 3) return "red";
    return null;
  }

  /* ---------- Scoring ---------- */
  function synergyBetween(a, b) {
    return (SYNERGY[a] && SYNERGY[a][b]) || (SYNERGY[b] && SYNERGY[b][a]) || 0;
  }
  function counterValue(a, b) {
    return (COUNTERS[a] && COUNTERS[a][b]) || 0;
  }

  function comfortShare(teamId, champId) {
    const team = TEAMS[teamId];
    if (!team) return 0;
    let best = 0;
    for (const role of ROLES) {
      for (const [cid, share] of team.pools[role] || []) {
        if (cid === champId) best = Math.max(best, share);
      }
    }
    return best;
  }

  function listShare(list, champId) {
    for (const [cid, share] of list || []) if (cid === champId) return share;
    return 0;
  }

  /* Value of `champId` as a pick for `side`, given the current draft. */
  function pickValue(series, draft, side, champId) {
    const champ = CHAMPS[champId];
    const myTeamId = side === "blue" ? series.blueTeamId : series.redTeamId;
    const myPicks = draft.picks[side];
    const enemyPicks = draft.picks[side === "blue" ? "red" : "blue"];
    let value = champ.power;
    const reasons = [];
    // Synergy with allies already picked
    let syn = 0;
    for (const ally of myPicks) syn += synergyBetween(champId, ally);
    if (syn > 0) { value += syn; reasons.push({ kind: "synergy", text: `Synergy +${syn} with ${myPicks.filter(a => synergyBetween(champId, a) > 0).map(a => CHAMPS[a].name).join(", ")}` }); }
    // Counter value into enemy picks
    let ctr = 0;
    const ctrTargets = [];
    for (const foe of enemyPicks) { const v = counterValue(champId, foe); if (v > 0) { ctr += v; ctrTargets.push(CHAMPS[foe].name); } }
    if (ctr > 0) { value += ctr; reasons.push({ kind: "counter", text: `Counters ${ctrTargets.join(", ")} (+${ctr})` }); }
    // Player comfort
    const comfort = comfortShare(myTeamId, champId);
    if (comfort >= 0.14) { const bonus = Math.round(comfort * 18); value += bonus; reasons.push({ kind: "comfort", text: `Comfort pick — ${Math.round(comfort * 100)}% of ${TEAMS[myTeamId].short}'s ${primaryRoleFor(myTeamId, champId)} games` }); }
    // Role coverage: filling an unfilled primary role is valuable
    const filled = filledRoles(draft, side);
    const openRoles = champ.roles.filter((r) => !filled.has(r));
    if (openRoles.length > 0 && myPicks.length < 5) { value += 3; }
    if (champ.presence >= 30) reasons.push({ kind: "meta", text: `Meta staple — ${champ.presence}% presence` });
    if (champ.winRate >= 52) reasons.push({ kind: "meta", text: `${champ.winRate}% win rate in sample` });
    return { champId, value: Math.round(value * 10) / 10, reasons };
  }

  function primaryRoleFor(teamId, champId) {
    const team = TEAMS[teamId];
    for (const role of ROLES) {
      if ((team.pools[role] || []).some(([cid]) => cid === champId)) return role;
    }
    return CHAMPS[champId].roles[0];
  }

  function filledRoles(draft, side) {
    // Greedy role assignment of current picks (first-fit over each pick's roles).
    const filled = new Set();
    for (const pid of draft.picks[side]) {
      for (const r of CHAMPS[pid].roles) if (!filled.has(r)) { filled.add(r); break; }
    }
    return filled;
  }

  function teamStrength(series, draft, side) {
    const picks = draft.picks[side];
    if (picks.length === 0) return 0;
    let total = 0;
    for (const pid of picks) {
      total += CHAMPS[pid].power;
      for (const ally of picks) if (ally !== pid) total += synergyBetween(pid, ally) / 2;
      const foes = draft.picks[side === "blue" ? "red" : "blue"];
      for (const foe of foes) total += counterValue(pid, foe) / 2;
      const teamId = side === "blue" ? series.blueTeamId : series.redTeamId;
      total += comfortShare(teamId, pid) * 10;
    }
    // Comp coherence: damage balance + engage presence (scaled by picks made)
    const dmg = { AD: 0, AP: 0 };
    let engage = 0;
    for (const pid of picks) {
      const c = CHAMPS[pid];
      if (c.dmg === "AD") dmg.AD += 1; else if (c.dmg === "AP") dmg.AP += 1; else { dmg.AD += 0.5; dmg.AP += 0.5; }
      if (c.tags.includes("engage")) engage += 1;
    }
    if (picks.length >= 3) {
      if (dmg.AD >= 1 && dmg.AP >= 1) total += 6;         // mixed damage threat
      if (engage >= 1) total += 4;                          // has an engage tool
      if (engage === 0 && picks.length === 5) total -= 8;    // no way to start fights
    }
    return total;
  }

  function winProbability(series, draft) {
    const b = teamStrength(series, draft, "blue");
    const r = teamStrength(series, draft, "red");
    // Blue side (first pick) historical edge ~ +2%; diff scaled so a full
    // draft typically lands in the 30–70% band.
    const logit = (b - r) * 0.03 + 0.08;
    const p = 1 / (1 + Math.exp(-logit));
    return Math.round(Math.min(0.95, Math.max(0.05, p)) * 1000) / 10;
  }

  /* ---------- Recommendations ---------- */
  function recommendPicks(series, limit) {
    const action = currentAction(series);
    if (!action || action.type !== "pick") return [];
    const side = action.side;
    return availableChampions(series)
      .map((id) => pickValue(series, series.draft, side, id))
      .sort((a, b) => b.value - a.value)
      .slice(0, limit || 5);
  }

  function recommendBans(series, limit) {
    const action = currentAction(series);
    if (!action || action.type !== "ban") return [];
    const side = action.side;
    const enemySide = side === "blue" ? "red" : "blue";
    const enemyTeamId = enemySide === "blue" ? series.blueTeamId : series.redTeamId;
    const enemy = TEAMS[enemyTeamId];
    return availableChampions(series)
      .map((id) => {
        const champ = CHAMPS[id];
        let value = champ.power * 0.7;
        const reasons = [];
        const comfort = comfortShare(enemyTeamId, id);
        if (comfort >= 0.14) { const bonus = Math.round(comfort * 30); value += bonus; reasons.push({ kind: "comfort", text: `${TEAMS[enemyTeamId].short} comfort — ${Math.round(comfort * 100)}% of their ${primaryRoleFor(enemyTeamId, id)} games` }); }
        const fp = listShare(enemy.firstPicks, id);
        if (fp >= 0.12) { value += Math.round(fp * 26); reasons.push({ kind: "tendency", text: `First-pick priority for ${enemy.short} (${Math.round(fp * 100)}% of first picks)` }); }
        const bannedVs = listShare(enemy.banAgainst, id);
        if (bannedVs >= 0.14) { value += Math.round(bannedVs * 14); reasons.push({ kind: "tendency", text: `League bans this vs ${enemy.short} ${Math.round(bannedVs * 100)}% of the time` }); }
        // Threat into our current picks
        let threat = 0;
        for (const mine of series.draft.picks[side]) threat += counterValue(id, mine);
        if (threat > 0) { value += threat; reasons.push({ kind: "counter", text: `Counters our ${series.draft.picks[side].filter(m => counterValue(id, m) > 0).map(m => CHAMPS[m].name).join(", ")}` }); }
        if (champ.presence >= 30) reasons.push({ kind: "meta", text: `Meta staple — ${champ.presence}% presence` });
        if (series.fearless && series.fearlessLocked.length >= 20) reasons.push({ kind: "fearless", text: `Game ${series.gameNumber}: pool is thin — premium bans gain value` });
        return { champId: id, value: Math.round(value * 10) / 10, reasons };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, limit || 5);
  }

  /* ---------- Composition profile ---------- */
  function compProfile(series, draft, side) {
    const picks = draft.picks[side].map((id) => CHAMPS[id]);
    const count = (tag) => picks.filter((c) => c.tags.includes(tag)).length;
    const dmg = { AD: 0, AP: 0 };
    const curve = { early: 0, mid: 0, late: 0 };
    for (const c of picks) {
      if (c.dmg === "AD") dmg.AD += 1; else if (c.dmg === "AP") dmg.AP += 1; else { dmg.AD += 0.5; dmg.AP += 0.5; }
      curve[c.curve] += 1;
    }
    return {
      picks: picks.length,
      engage: count("engage"), dive: count("dive"), poke: count("poke"),
      frontline: count("frontline"), scaling: count("scaling") + curve.late,
      dmg, curve,
      identity: picks.length === 0 ? "—"
        : count("dive") >= 2 ? "Dive / pick comp"
        : count("poke") >= 2 ? "Poke / siege comp"
        : count("engage") >= 2 ? "Teamfight engage comp"
        : curve.late >= 3 ? "Scaling front-to-back"
        : "Balanced skirmish comp",
    };
  }

  /* ---------- Scouting insights ---------- */
  function scoutReport(series, teamId) {
    const team = TEAMS[teamId];
    const lines = [];
    const name = (id) => CHAMPS[id].name;
    const topFirst = [...team.firstPicks].sort((a, b) => b[1] - a[1]).slice(0, 3);
    lines.push(`${team.short} first-pick priorities: ${topFirst.map(([id, s]) => `${name(id)} (${Math.round(s * 100)}%)`).join(", ")}.`);
    const topBanVs = [...team.banAgainst].sort((a, b) => b[1] - a[1])[0];
    lines.push(`Most-banned champion against ${team.short}: ${name(topBanVs[0])} (${Math.round(topBanVs[1] * 100)}% of opponent bans) — their highest-leverage power pick.`);
    const poolLine = ROLES.map((role) => {
      const top = [...(team.pools[role] || [])].sort((a, b) => b[1] - a[1])[0];
      return top ? `${role}: ${name(top[0])} ${Math.round(top[1] * 100)}%` : null;
    }).filter(Boolean).join(" · ");
    lines.push(`Signature picks by role — ${poolLine}.`);
    lines.push(`Macro: ${team.macro.style} First dragon ${team.macro.firstDragon}%, Herald ${team.macro.herald}%, first blood ${team.macro.firstBlood}%, avg game ${team.macro.avgGameMin} min.`);
    const g = series.gameNumber;
    const plan = g === 1 ? team.gamePlan.g1 : g <= 4 ? team.gamePlan.g3 : team.gamePlan.g5;
    lines.push(`Game ${g} tendency: ${plan}`);
    if (series.fearless && g >= 3) {
      const burned = series.fearlessLocked
        .filter((id) => comfortShare(teamId, id) >= 0.18);
      if (burned.length) lines.push(`Fearless impact: ${team.short} has already lost ${burned.map(name).join(", ")} from earlier games — their pool is measurably thinner here.`);
    }
    return lines;
  }

  /* "How to win" — draft-state-aware counter-strategy lines. */
  function howToWin(series) {
    const d = series.draft;
    const lines = [];
    const enemyId = series.redTeamId;
    const enemy = TEAMS[enemyId];
    const name = (id) => CHAMPS[id].name;
    const un = unavailable(series);
    // Unbanned enemy power picks still on the table
    for (const [id, share] of [...enemy.banAgainst].sort((a, b) => b[1] - a[1])) {
      if (!un.has(id) && share >= 0.2) {
        lines.push(`${name(id)} is still open — opponents ban it vs ${enemy.short} ${Math.round(share * 100)}% of the time. Take it away or first-pick it.`);
        break;
      }
    }
    // Enemy first-pick tendency vs current phase
    const action = currentAction(series);
    if (action && action.type === "ban") {
      const fp = [...enemy.firstPicks].sort((a, b) => b[1] - a[1]).find(([id]) => !un.has(id));
      if (fp) lines.push(`Next-ban candidate: ${name(fp[0])} is ${enemy.short}'s top remaining first-pick (${Math.round(fp[1] * 100)}%).`);
    }
    // Counter coverage check for our comp
    const foePicks = d.picks.red;
    for (const foe of foePicks) {
      const answers = availableChampions(series).filter((id) => counterValue(id, foe) >= 4);
      if (answers.length) lines.push(`${name(foe)} is in — ${answers.slice(0, 2).map(name).join(" / ")} answer${answers.length > 1 ? "" : "s"} it well and ${answers.length > 1 ? "are" : "is"} still open.`);
    }
    if (series.fearless && series.gameNumber >= 3) {
      lines.push(`Fearless Game ${series.gameNumber}: ${series.fearlessLocked.length} champions are already burned. Draft for role depth, not single-champion comfort.`);
    }
    if (enemy.macro.firstDragon >= 58) lines.push(`${enemy.short} plays for first dragon (${enemy.macro.firstDragon}%) — an early-game bot-side comp taxes their setup.`);
    if (enemy.macro.firstBlood <= 46) lines.push(`${enemy.short} rarely strikes first (first blood ${enemy.macro.firstBlood}%) — lane bullies can take free early plates.`);
    return lines.slice(0, 4);
  }

  const Engine = {
    CHAMPS, CHAMP_IDS, ROLES, DRAFT_ORDER, TEAMS,
    startSeries, currentAction, isComplete, unavailable, availableChampions,
    applyAction, recordResult, advanceToNextGame, recordResultAndAdvance, seriesWinner,
    pickValue, recommendPicks, recommendBans,
    teamStrength, winProbability, compProfile, scoutReport, howToWin,
    synergyBetween, counterValue, comfortShare,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Engine;
  global.DraftEngine = Engine;
})(typeof window !== "undefined" ? window : globalThis);
