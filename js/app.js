/* Fearless Draft HQ — UI layer. All game logic lives in engine.js. */
"use strict";
const E = window.DraftEngine;
const $ = (id) => document.getElementById(id);

let series = null;
let roleFilter = "all";
let searchText = "";
let simBusy = false;
let seriesOver = false;

const US = "cloud9";

/* ---------- setup ---------- */
function init() {
  const sel = $("opponentSelect");
  for (const [id, team] of Object.entries(E.TEAMS)) {
    if (id === US) continue;
    const opt = document.createElement("option");
    opt.value = id; opt.textContent = `${team.name} (${team.short})`;
    sel.appendChild(opt);
  }
  sel.value = "geng";
  sel.addEventListener("change", startSeries);
  $("modeSelect").addEventListener("change", startSeries);
  $("newSeriesBtn").addEventListener("click", startSeries);
  $("exportBtn").addEventListener("click", exportSummary);
  $("searchInput").addEventListener("input", (e) => { searchText = e.target.value.toLowerCase(); renderPool(); });
  $("roleFilters").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-role]");
    if (!btn) return;
    roleFilter = btn.dataset.role;
    document.querySelectorAll("#roleFilters .chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderPool();
  });
  $("winBlueBtn").addEventListener("click", () => recordResult("blue"));
  $("winRedBtn").addEventListener("click", () => recordResult("red"));
  startSeries();
}

function startSeries() {
  seriesOver = false;
  simBusy = false;
  series = E.startSeries({
    blueTeamId: US,
    redTeamId: $("opponentSelect").value,
    fearless: $("modeSelect").value === "fearless",
  });
  render();
}

/* ---------- actions ---------- */
function doAction(champId) {
  if (seriesOver || E.isComplete(series)) return;
  try { E.applyAction(series, champId); } catch (err) { return; }
  render();
  maybeSimulate();
}

function maybeSimulate() {
  if (!$("simOpponent").checked || seriesOver || E.isComplete(series)) return;
  const action = E.currentAction(series);
  if (!action || action.side !== "red") return;
  simBusy = true;
  render();
  setTimeout(() => {
    simBusy = false;
    if (seriesOver || E.isComplete(series)) { render(); return; }
    const recs = action.type === "pick" ? E.recommendPicks(series, 3) : E.recommendBans(series, 3);
    if (!recs.length) { render(); return; }
    // Weighted choice among the top 3 — favourites, but not deterministic.
    const weights = recs.map((r, i) => Math.max(1, r.value) * (3 - i));
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    let pick = recs[0];
    for (let i = 0; i < recs.length; i++) { roll -= weights[i]; if (roll <= 0) { pick = recs[i]; break; } }
    try { E.applyAction(series, pick.champId); } catch (err) { /* state changed */ }
    render();
    maybeSimulate();
  }, 620);
}

function recordResult(side) {
  if (!E.isComplete(series)) return;
  if (!series.fearless) { startSeries(); return; }
  E.recordResult(series, side);
  // A Bo5 ends at 3 wins (or after Game 5) — don't start dead games.
  if (series.gameNumber === 5 || E.seriesWinner(series)) {
    seriesOver = true;
    render();
    return;
  }
  E.advanceToNextGame(series);
  render();
  maybeSimulate();
}

/* ---------- helpers ---------- */
function assignRoles(pickIds) {
  const filled = new Set();
  return pickIds.map((pid) => {
    for (const r of E.CHAMPS[pid].roles) if (!filled.has(r)) { filled.add(r); return r; }
    return E.CHAMPS[pid].roles[0];
  });
}
function lockGameMap() {
  const map = {};
  for (const [g, ids] of Object.entries(series.fearlessLockedByGame)) for (const id of ids) map[id] = g;
  return map;
}
function champState(id) {
  const d = series.draft;
  if (d.picks.blue.includes(id)) return "blue";
  if (d.picks.red.includes(id)) return "red";
  if (d.bans.blue.includes(id) || d.bans.red.includes(id)) return "banned";
  if (series.fearless && series.fearlessLocked.includes(id)) return "fearless";
  return "open";
}

/* ---------- rendering ---------- */
function render() {
  renderStrip();
  renderBoard();
  renderPool();
  renderIntel();
}

function renderStrip() {
  const el = $("seriesStrip");
  const opp = E.TEAMS[series.redTeamId];
  if (!series.fearless) {
    el.innerHTML = `<span>Single draft — Cloud9 vs ${opp.name}. Pools reset every draft.</span>`;
    return;
  }
  let chips = "";
  for (let g = 1; g <= 5; g++) {
    const res = series.results[g];
    const cur = g === series.gameNumber && !seriesOver;
    const label = res === "blue" ? `<span class="w-blue">C9 W</span>` : res === "red" ? `<span class="w-red">${opp.short} W</span>` : "—";
    chips += `<span class="game-chip ${cur ? "current" : ""}">Game ${g}: ${label}</span>`;
  }
  const wins = Object.values(series.results).filter((r) => r === "blue").length;
  const losses = Object.values(series.results).filter((r) => r === "red").length;
  const winner = E.seriesWinner(series);
  const verdict = winner === "blue" ? " · C9 takes the series 🏆" : winner === "red" ? ` · ${opp.short} takes the series 🏆` : "";
  const score = seriesOver ? `<strong>Series: C9 ${wins} – ${losses} ${opp.short}${verdict}</strong>` : `<strong>Series score: C9 ${wins} – ${losses} ${opp.short}</strong>`;
  el.innerHTML = chips + score + `<span class="burned">🔥 ${series.fearlessLocked.length} champions burned by Fearless rules</span>`;
}

function slotHTML(champId, extra) {
  if (!champId) return `<div class="slot ${extra || ""}">—</div>`;
  const c = E.CHAMPS[champId];
  return `<div class="slot filled"><span>${c.name}</span>${extra || ""}</div>`;
}

function renderBoard() {
  const d = series.draft;
  const action = E.currentAction(series);
  $("blueName").textContent = `🔵 Cloud9 — ${E.TEAMS[US].players.top.split(" ")[0]} & co.`;
  $("redName").textContent = `${E.TEAMS[series.redTeamId].name} 🔴`;
  const renderSlots = (side, kind) => {
    const ids = d[kind][side];
    const team = E.TEAMS[side === "blue" ? series.blueTeamId : series.redTeamId];
    let html = "";
    const total = 5;
    const roles = kind === "picks" ? assignRoles(ids) : [];
    for (let i = 0; i < total; i++) {
      const id = ids[i];
      if (kind === "picks" && id) {
        const role = roles[i];
        html += `<div class="slot filled"><span class="role">${role}</span><span>${E.CHAMPS[id].name}</span><span class="player">${team.players[role] || ""}</span></div>`;
      } else if (id) {
        html += slotHTML(id);
      } else {
        const isNext = action && action.side === side && action.type === (kind === "picks" ? "pick" : "ban")
          && ((kind === "picks" ? d.picks[side].length : d.bans[side].length) === i);
        html += `<div class="slot ${isNext ? "next" : ""}">${isNext ? "▶ on the clock" : "—"}</div>`;
      }
    }
    return html;
  };
  $("blueBans").innerHTML = renderSlots("blue", "bans");
  $("redBans").innerHTML = renderSlots("red", "bans");
  $("bluePicks").innerHTML = renderSlots("blue", "picks");
  $("redPicks").innerHTML = renderSlots("red", "picks");

  // Turn banner
  const oppShort = E.TEAMS[series.redTeamId].short;
  if (seriesOver) {
    $("turnBanner").innerHTML = `Series complete — final score in the strip above. Start a new series to draft again.`;
  } else if (E.isComplete(series)) {
    const p = E.winProbability(series, d);
    $("turnBanner").innerHTML = `Draft complete — model favours <span class="${p >= 50 ? "side-blue" : "side-red"}">${p >= 50 ? "Cloud9" : E.TEAMS[series.redTeamId].name} (${Math.max(p, 100 - p)}%)</span>. Record the result to continue the series.`;
  } else {
    const sideName = action.side === "blue" ? `<span class="side-blue">Cloud9</span>` : `<span class="side-red">${E.TEAMS[series.redTeamId].name}</span>`;
    const nth = { ban: d.bans[action.side].length + 1, pick: d.picks[action.side].length + 1 }[action.type];
    $("turnBanner").innerHTML = `${series.fearless ? `Game ${series.gameNumber} · ` : ""}Step ${d.stepIndex + 1}/20 — ${sideName} ${action.type === "ban" ? "🚫 BAN" : "✅ PICK"} #${nth}${simBusy && action.side === "red" ? " · opponent is thinking…" : ""}`;
  }

  // Probability
  const p = E.winProbability(series, d);
  $("probBlue").style.width = p + "%";
  $("probBlueLabel").textContent = `C9 ${p}%`;
  $("probRedLabel").textContent = `${oppShort} ${Math.round((100 - p) * 10) / 10}%`;
  drawSpark();

  const canRecord = E.isComplete(series) && !seriesOver;
  $("winBlueBtn").disabled = !canRecord;
  $("winRedBtn").disabled = !canRecord;
  $("winBlueBtn").textContent = series.fearless ? "Record: C9 won this game" : "Record: C9 won · new draft";
  $("winRedBtn").textContent = series.fearless ? `Record: ${oppShort} won this game` : `Record: ${oppShort} won · new draft`;
  $("boardHint").textContent = E.isComplete(series)
    ? (series.fearless && !seriesOver ? "Recording a result burns this game's 10 picks for the rest of the series (Fearless rules)." : "")
    : "Tip: click a recommendation to apply it instantly.";
}

function drawSpark() {
  const cv = $("spark");
  const ctx = cv.getContext("2d");
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#26304d";
  ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  const hist = series.draft.probHistory;
  if (hist.length < 2) return;
  ctx.strokeStyle = "#00aeef"; ctx.lineWidth = 2; ctx.beginPath();
  hist.forEach((p, i) => {
    const x = (i / (hist.length - 1)) * (W - 8) + 4;
    const y = H - (p / 100) * H;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = "#f5b942";
  const last = hist[hist.length - 1];
  ctx.beginPath(); ctx.arc(W - 4, H - (last / 100) * H, 3, 0, Math.PI * 2); ctx.fill();
}

function renderPool() {
  const grid = $("champGrid");
  const locks = lockGameMap();
  const action = E.currentAction(series);
  const ids = [...E.CHAMP_IDS].sort((a, b) => E.CHAMPS[b].power - E.CHAMPS[a].power);
  let availableCount = 0;
  let html = "";
  for (const id of ids) {
    const c = E.CHAMPS[id];
    const st = champState(id);
    if (st === "open") availableCount += 1;
    if (roleFilter !== "all" && !c.roles.includes(roleFilter)) continue;
    if (searchText && !c.name.toLowerCase().includes(searchText)) continue;
    const badge = st === "banned" ? "BAN" : st === "fearless" ? `G${locks[id]} 🔒` : st === "blue" ? "C9" : st === "red" ? E.TEAMS[series.redTeamId].short : "";
    const dis = st !== "open" || !action || simBusy || seriesOver ? "disabled" : "";
    html += `<button class="tile st-${st}" data-champ="${id}" ${dis}>
      <span class="tname">${c.name}</span>${badge ? `<span class="badge">${badge}</span>` : ""}
      <span class="tmeta"><span>${c.roles.join("/")}</span><span class="power">${c.power}</span></span>
    </button>`;
  }
  grid.innerHTML = html || `<p class="rec-empty">No champions match.</p>`;
  $("poolCount").textContent = `· ${availableCount} available of ${E.CHAMP_IDS.length}`;
  grid.querySelectorAll("[data-champ]").forEach((t) => t.addEventListener("click", () => doAction(t.dataset.champ)));
}

function renderIntel() {
  const action = E.currentAction(series);
  const recList = $("recList");
  if (seriesOver) {
    $("recContext").textContent = "";
    recList.innerHTML = `<p class="rec-empty">Series over. Export the summary or start a new series.</p>`;
  } else if (!action) {
    $("recContext").textContent = "";
    recList.innerHTML = `<p class="rec-empty">Draft complete — record the game result to continue.</p>`;
  } else {
    const who = action.side === "blue" ? "Cloud9" : E.TEAMS[series.redTeamId].name;
    $("recContext").textContent = `— ${who} to ${action.type}`;
    const recs = action.type === "pick" ? E.recommendPicks(series, 5) : E.recommendBans(series, 5);
    recList.innerHTML = recs.map((r) => `
      <button class="rec" data-rec="${r.champId}">
        <span class="rhead"><span class="rname">${E.CHAMPS[r.champId].name}</span><span class="rval">${r.value}</span></span>
        <span class="reasons">${r.reasons.map((x) => `<span class="reason ${x.kind}">${x.text}</span>`).join("") || `<span class="reason meta">Meta power ${E.CHAMPS[r.champId].power}</span>`}</span>
      </button>`).join("");
    recList.querySelectorAll("[data-rec]").forEach((b) => b.addEventListener("click", () => { simBusy = false; doAction(b.dataset.rec); }));
  }

  $("insightList").innerHTML = E.howToWin(series).map((l) => `<li>${l}</li>`).join("") || `<li>Draft to reveal insights.</li>`;
  $("scoutTeamName").textContent = E.TEAMS[series.redTeamId].name;
  $("scoutList").innerHTML = E.scoutReport(series, series.redTeamId).map((l) => `<li>${l}</li>`).join("");

  const prof = (side, teamId, cls) => {
    const p = E.compProfile(series, series.draft, side);
    const bar = (lbl, v, max) => `<div class="comp-row"><span class="lbl">${lbl}</span><span class="bar"><span class="fill" style="width:${Math.min(100, (v / max) * 100)}%"></span></span><span>${v}</span></div>`;
    return `<div class="comp-block ${cls}"><div class="cname ${cls}">${E.TEAMS[teamId].name} — ${p.picks}/5 picked</div>
      ${bar("Engage", p.engage, 4)}${bar("Dive", p.dive, 4)}${bar("Poke", p.poke, 4)}${bar("Frontline", p.frontline, 4)}${bar("Scaling", p.scaling, 5)}
      <div class="comp-id">${p.identity} · DMG ${Math.round(p.dmg.AD * 2) / 2} AD / ${Math.round(p.dmg.AP * 2) / 2} AP</div></div>`;
  };
  $("compProfiles").innerHTML = prof("blue", series.blueTeamId, "blue") + prof("red", series.redTeamId, "red");
}

/* ---------- export ---------- */
function exportSummary() {
  const opp = E.TEAMS[series.redTeamId];
  const lines = [`# Draft Summary — Cloud9 vs ${opp.name} (${series.fearless ? "Fearless Bo5" : "Single draft"})`, ""];
  const d = series.draft;
  const fmt = (ids) => ids.map((id) => E.CHAMPS[id].name).join(", ") || "—";
  lines.push(`## Game ${series.gameNumber}`);
  lines.push(`- C9 bans: ${fmt(d.bans.blue)}`);
  lines.push(`- ${opp.short} bans: ${fmt(d.bans.red)}`);
  lines.push(`- C9 picks: ${fmt(d.picks.blue)}`);
  lines.push(`- ${opp.short} picks: ${fmt(d.picks.red)}`);
  lines.push(`- Model win probability (C9): ${E.winProbability(series, d)}%`);
  if (Object.keys(series.results).length) {
    lines.push("", "## Series results");
    for (const [g, r] of Object.entries(series.results)) lines.push(`- Game ${g}: ${r === "blue" ? "Cloud9" : opp.name} won`);
  }
  if (series.fearless && series.fearlessLocked.length) {
    lines.push("", `## Fearless-burned champions (${series.fearlessLocked.length})`, fmt(series.fearlessLocked));
  }
  lines.push("", "## Scout notes", ...E.scoutReport(series, series.redTeamId).map((l) => "- " + l));
  lines.push("", "_Generated by Fearless Draft HQ. Sample dataset — illustrative tendencies, not real GRID statistics._");
  const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `draft-summary-c9-vs-${opp.short.toLowerCase()}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

document.addEventListener("DOMContentLoaded", init);
