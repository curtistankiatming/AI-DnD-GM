"use strict";
/* Only in the single-file edition (scripts/build-public.js puts it in): backups to a file, and tools for testers.
 * It draws nothing by itself. Settings asks for files() and panel() whenever it is drawn. The title page has its own
 * buttons for opening a backup and starting a practice hero (title.js). */
(function () {
  const G = window.Game, client = window.BriarwatchOffline;
  if (!client) return;
  const LIMIT = 1024 * 1024; // the most a backup can hold (src/public-preview.js)
  let forgetful = false; // the browser refused to keep a save
  let level = "5", place = "town";

  const practice = () => state?.publicTest?.mode === "sandbox";
  function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" })), link = h("a", { href: url, download: name });
    link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function saveFile() {
    download(`${practice() ? "sandbox-" : ""}briarwatch-save.json`, client.exportText(state));
    G.receipt("Saved to your downloads. Open it here, or from the title page, to go on from this moment.", "good"); G.render();
  }
  async function openFile(event) {
    const box = event.target, file = box.files[0];
    try {
      if (busy || !file) return;
      if (file.size > LIMIT) throw new Error("That file is too big to be a Briarwatch backup.");
      const text = await file.text(); let payload;
      try { payload = client.importText(text); } catch { throw new Error("That is not a Briarwatch backup this version can open. Nothing was changed."); }
      if (await G.session.replace(async () => payload, { label: "opening a backup" })) G.toast("Backup opened. Your other saved games are untouched.", "good");
    } catch (error) { G.toast(error.message, "bad"); }
    finally { box.value = ""; }
  }
  // Facts about this build and this moment only: no name, no story, no save.
  function report() {
    const facts = { build: client.build, mode: state?.publicTest?.mode || "no-campaign", class: state?.player.classId, level: state?.player.level, scene: view?.scene.id, browser: navigator.userAgent, limitations: "Build data only: no name, dialogue history, save or credentials included." };
    download("briarwatch-test-report.json", JSON.stringify(facts, null, 2));
    G.receipt("Saved to your downloads. It holds no names and nothing from your story.", "good"); G.render();
  }
  const begin = () => void G.session.replace(async () => {
    const { response, payload } = await api("/api/test/start", { method: "POST", body: JSON.stringify({ classId: state.player.classId, level: Number(level), questId: place }) });
    if (!response.ok) throw new Error(payload.error || "The practice hero could not be made. Nothing was changed.");
    return payload;
  }, { label: "starting a practice hero" });

  const files = () => h("div.stack", { key: "backup", data: { row: "backup" } }, h("h4", "A backup file"),
    h("p", { class: forgetful ? "warn" : "" }, forgetful ? "This browser can’t keep your game. Save a backup file before you close the page." : "Clearing your browser’s data deletes your saved games. A backup file is yours to keep, and it opens in a newer version of the game too."),
    h("div.line-up", button("Save a backup file", saveFile, { id: "exportSaveBtn" }), button("Open a backup file", () => byId("backupFile").click(), { id: "importSaveBtn" }), h("input#backupFile", { type: "file", accept: ".json,application/json", hidden: true, onchange: openFile })));

  const panel = () => h("div.stack#offlineTools", { data: { row: "testing" } },
    h("p", `This is an unfinished test version, ${client.build.version}, build ${String(client.build.sourceSha256 || "").slice(0, 12)}. Tell us what breaks.`),
    practice() ? h("p", h("strong", `${state.player.name} is a practice hero. `), `Level ${state.publicTest.grantedLevel} was given, not earned, so fights here say little about the real game. Practice heroes are kept apart from your saved games.`) : null,
    h("div.line-up", button("Save a test report", report, { id: "testReportBtn" }), h("a", { href: "https://github.com/curtistankiatming/AI-DnD-GM/issues/new?template=playtest.yml", target: "_blank", rel: "noopener noreferrer" }, "Report a problem on GitHub")),
    h("details.gm-more", { key: "practice" }, h("summary", "Try a later part of the story"), h("div.stack",
      h("p", "Makes a practice hero of your class, with 400 gold and supplies. Your own saved games are not touched. A chapter that needs a higher level raises the hero to it."),
      h("div.line-up.practice-fields",
        h("label.field", "Level", h("select#practiceLevelHere", { value: level, onchange: (e) => { level = e.target.value; } }, Array.from({ length: 10 }, (_, i) => h("option", { value: String(i + 1) }, String(i + 1))))),
        h("label.field", "Where", h("select#practicePlaceHere", { value: place, onchange: (e) => { place = e.target.value; } }, h("option", { value: "town" }, "In town"), client.scenarios.map((s) => h("option", { value: s.id }, `${s.name}, from level ${s.level}`))))),
      h("div", button("Start the practice hero", begin, { id: "practiceStartBtn" })))));

  // Every move is saved in the browser. When it refuses, say so once, loudly, and keep it on the settings page.
  document.addEventListener("briarwatch:payload", (event) => {
    if (!event.detail.storageWarning) return;
    if (!forgetful) G.toast("This browser can’t keep your game. Save a backup file from Settings before you close the page.", "warn");
    forgetful = true;
  });
  window.BriarwatchBackup = { files, panel, forgetful: () => forgetful };
})();
