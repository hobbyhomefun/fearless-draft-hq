/* DOM smoke test for Fearless Draft HQ using jsdom. */
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT = require("path").join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

const dom = new JSDOM(html, {
  url: "file://" + ROOT + "/index.html",
  runScripts: "dangerously",
  resources: "usable",
  pretendToBeVisual: true,
  beforeParse(window) {
    // jsdom has no canvas 2d context without node-canvas; stub it (real browsers are fine).
    window.HTMLCanvasElement.prototype.getContext = function () {
      return new Proxy({}, { get: (t, k) => (k === "canvas" ? this : () => {}), set: () => true });
    };
    window.URL.createObjectURL = window.URL.createObjectURL || (() => "blob:stub");
    window.URL.revokeObjectURL = window.URL.revokeObjectURL || (() => {});
  },
});

const { window } = dom;
const { document } = window;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function assert(cond, msg) {
  if (!cond) { console.error("SMOKE FAIL: " + msg); process.exit(1); }
  console.log("  ok  " + msg);
}

(async () => {
  // wait for scripts + DOMContentLoaded init
  for (let i = 0; i < 50 && !document.querySelector("#champGrid .tile"); i++) await sleep(200);
  const tiles = document.querySelectorAll("#champGrid .tile");
  assert(tiles.length >= 70, `champion grid rendered (${tiles.length} tiles)`);
  assert(/BAN/.test(document.querySelector("#turnBanner").textContent), "turn banner shows a ban step");
  assert(document.querySelectorAll("#recList .rec").length === 5, "5 ban recommendations rendered");
  assert(document.querySelectorAll("#scoutList li").length >= 5, "scout report rendered");
  assert(/Azir/.test(document.querySelector("#scoutList").textContent), "scout report flags Gen.G's Azir");
  assert(/C9 52%/.test(document.querySelector("#probBlueLabel").textContent), "initial win probability is 52%");

  // Play a full Game 1: click first enabled tile on C9 turns; sim handles red.
  let guard = 0;
  while (!/Draft complete/.test(document.querySelector("#turnBanner").textContent)) {
    const enabled = document.querySelector("#champGrid .tile:not([disabled])");
    if (enabled) enabled.click();
    await sleep(240);
    if (++guard > 220) throw new Error("draft did not complete in time");
  }
  assert(true, "game 1 draft completed via UI clicks + simulated opponent");
  assert(!document.querySelector("#winBlueBtn").disabled, "record-result buttons enabled after draft");
  const lockedBefore = document.querySelectorAll("#champGrid .tile.st-fearless").length;
  assert(lockedBefore === 0, "no fearless locks during game 1");

  // Record C9 win -> Game 2 with fearless locks
  document.querySelector("#winBlueBtn").click();
  await sleep(300);
  assert(/Game 2/.test(document.querySelector("#turnBanner").textContent), "advanced to game 2");
  const locked = document.querySelectorAll("#champGrid .tile.st-fearless");
  assert(locked.length === 10, `10 champions fearless-locked in game 2 (got ${locked.length})`);
  assert(/C9 W/.test(document.querySelector("#seriesStrip").textContent), "series strip shows Game 1: C9 W");
  assert(/10 champions burned/.test(document.querySelector("#seriesStrip").textContent), "burned counter shows 10");

  // Play out Games 2 and 3, recording C9 wins: a 3-0 must END the series
  // (first-to-3) instead of starting a dead Game 4.
  async function playCurrentGame() {
    let g = 0;
    while (!/Draft complete/.test(document.querySelector("#turnBanner").textContent)) {
      const t = document.querySelector("#champGrid .tile:not([disabled])");
      if (t) t.click();
      await sleep(240);
      if (++g > 220) throw new Error("game did not complete in time");
    }
  }
  await playCurrentGame();
  document.querySelector("#winBlueBtn").click();
  await sleep(300);
  assert(/Game 3/.test(document.querySelector("#turnBanner").textContent), "advanced to game 3 at 2-0");
  await playCurrentGame();
  document.querySelector("#winBlueBtn").click();
  await sleep(300);
  assert(/Series complete/.test(document.querySelector("#turnBanner").textContent), "series ends at 3-0 — no dead game 4");
  assert(/C9 takes the series/.test(document.querySelector("#seriesStrip").textContent), "series strip declares C9 the winner");

  // Search + role filter sanity
  const search = document.querySelector("#searchInput");
  search.value = "azir";
  search.dispatchEvent(new window.Event("input", { bubbles: true }));
  await sleep(100);
  const filtered = document.querySelectorAll("#champGrid .tile");
  assert(filtered.length === 1 && /Azir/.test(filtered[0].textContent), "search filter finds Azir only");

  console.log("\nSMOKE TEST PASSED");
  process.exit(0);
})().catch((e) => { console.error("SMOKE ERROR:", e); process.exit(1); });
