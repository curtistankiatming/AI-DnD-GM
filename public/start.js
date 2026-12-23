"use strict";
/* Runs last, once every screen has registered: ask the server what this game offers, then show the title page. */
(async function start() {
  window.Game.paintPlace({ scene: "briarwatch" });
  setBusy(true);
  try {
    const { payload } = await api("/api/setup");
    catalog = payload.catalog; narratorInfo = payload.narrator;
    browserKeeps = Boolean(payload.hosted && !payload.hosted.serverSaves);
    window.BriarwatchTitle.ready();
    await refreshSaves();
  } catch (error) {
    window.BriarwatchTitle.failed(`The local server could not be reached: ${error.message}`);
  } finally { setBusy(false); }
})();
