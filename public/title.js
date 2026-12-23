"use strict";
(function () {
  const root = byId("setupOverlay");
  let info = { saves: [] };
  function draw() { const c = info.continueSave; patch(root, h("h1", "Roads Beyond the Bell"), c ? button(`Continue: ${c.playerName}`, () => loadGame(c.slot), { cls: "is-lit", id: "continueBtn" }) : null, h("div#homeSaveList", info.saves.map((s) => h("article", { data: { saveSlot: s.slot } }, s.slot, button("Load", () => loadGame(s.slot)))))); }
  document.addEventListener("briarwatch:saves", (e) => { info = e.detail; draw(); });
  window.BriarwatchTitle = { ready: draw, failed: (m) => patch(root, h("p", m)) };
})();
