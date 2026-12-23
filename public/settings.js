"use strict";
/* Settings, and the AI game master behind them.
 * The first half is window.BriarwatchGM: what the server says about the AI, and the sheet that sets it up.
 * The second half is the settings page: this game and its saves, how it reads, who tells the story, the table's rules.
 * A pasted key goes from its box straight to the game's own server, which keeps it in a private file. It is never
 * kept in a variable that outlives the request, in the browser's storage or in a save, and the server never sends it back. */
(function () {
  const G = window.Game, offline = window.BriarwatchOffline;
  const capital = (t) => t[0].toUpperCase() + t.slice(1);
  const away = (href, label) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, label);

  // ================================================================ the AI game master
  const WHO = {
    claude: { name: "Claude", about: "By Anthropic, and the best storyteller of the three. Anthropic charges your account a little for each reply.", box: "claudeKeyInput", looks: "sk-ant-…", from: ["https://console.anthropic.com/", "console.anthropic.com"], firm: "Anthropic" },
    openai: { name: "OpenAI", about: "The GPT models. OpenAI charges your account a little for each reply.", box: "openaiKeyInput", looks: "sk-…", from: ["https://platform.openai.com/api-keys", "platform.openai.com"], firm: "OpenAI" },
    local: { name: "your own model", title: "A model on this computer", about: "Free, and nothing leaves this computer. It talks and tells the scenes more simply, and it can’t invent new choices or write adventures." }
  };
  const CLAUDES = { "claude-opus-5-5": ["Claude Opus 5.5", "the best storyteller"], "claude-sonnet-5-5": ["Claude Sonnet 5.5", "faster and cheaper"], "claude-haiku-5-5": ["Claude Haiku 5.5", "fastest and cheapest"] };
  const EFFORT = { low: "Briefly, for the quickest replies", medium: "For a moment", high: "Long, for the most careful replies" };
  const SIZES = { compact: ["Small, around 7B", 8000, 160], balanced: ["Medium, around 12B", 14000, 240], expanded: ["Large, around 27B", 22000, 320] };

  let info = null;       // the server's last answer about the AI
  let failed = false;    // it has not answered yet, and could not be reached
  let sheet = null;      // the open setup sheet
  let want = null;       // the choices on that sheet, until they are saved. Never a key
  let replacing = false; // a key is saved, and the player wants to paste another
  let found = [];        // models listed by the provider
  let working = "";      // "asking" while a model is being asked: only that can be stopped
  let said = { text: "", tone: "" };

  const saved = (id) => (id === "claude" ? Boolean(info?.claudeKeyConfigured) : id === "openai" ? Boolean(info?.openaiKeyConfigured) : true);
  const modelName = (c) => (c.provider === "claude" ? CLAUDES[c.claudeModel]?.[0] || c.claudeModel : c.provider === "openai" ? c.openaiModel : c.model);
  // known is false until the server has answered. The hosted allowance is the only usage the game can count.
  function status() {
    const c = info?.config, on = Boolean(c?.enabled);
    return { known: Boolean(info || offline), offline: Boolean(offline), on, provider: c?.provider || "claude", claude: on && c.provider === "claude", local: on && c.provider === "local", keySaved: Boolean(info?.claudeKeyConfigured), hosted: info?.hosted || null, model: on ? modelName(c) : "", usage: info?.hosted?.allowance || null };
  }
  // Tells every screen. With a game open they are all drawn again, the sheet too; on the title page the sheet is drawn here.
  function tell(changed = false) {
    document.dispatchEvent(new CustomEvent("briarwatch:ai", { detail: status() }));
    if (changed) document.dispatchEvent(new CustomEvent("briarwatch:ai-saved"));
    sheet?.draw();
  }
  async function refresh() {
    if (offline) return status();
    try { info = (await api("/api/ai/settings")).payload; failed = false; } catch { failed = !info; /* the last answer still holds */ }
    if (sheet && info && !want) want = begin();
    tell();
    return status();
  }
  const post = async (route, body) => (await api("/api/ai/" + route, { method: "POST", body: JSON.stringify(body) })).payload;

  // The form starts from what is saved. Lengths belong to a model on this computer; the other two have their own.
  function begin() {
    const c = info.config, own = c.provider === "local", [, reads, writes] = SIZES[c.profile] || SIZES.compact;
    return { ...c, timeout: c.timeoutMs / 1000, reads: own ? c.contextChars : reads, uncapped: own && c.replyTokens === -1, writes: own && c.replyTokens !== -1 ? c.replyTokens : writes };
  }
  function chosen(enabled) {
    const w = want, out = { enabled, provider: w.provider, narration: w.narration, claudeModel: w.claudeModel, openaiModel: w.openaiModel.trim(), effort: w.effort, baseUrl: w.baseUrl.trim(), model: w.model.trim(), profile: w.profile, format: w.format, roles: w.roles, timeoutMs: Math.round(Number(w.timeout) * 1000) };
    return w.provider === "local" ? { ...out, contextChars: Number(w.reads), replyTokens: w.uncapped ? -1 : Number(w.writes) } : out;
  }
  function say(text, tone = "") { said = { text, tone }; sheet?.draw(); if (sheet && text) byId("aiSettingsStatus")?.scrollIntoView({ block: "nearest" }); }
  // The rules' own messages speak to whoever runs the server. These say the same to a player.
  const SAID = [
    [/cancelled/i, "Stopped. Nothing was changed."],
    [/wait limit/i, "It took too long to answer. A large model can need longer than this test allows; you can turn it on without the test under More settings."],
    [/local model connection|connection failed/i, "Nothing answered at that address. Start the program that runs your model, then try again."],
    [/loopback|valid local API|API base address|API address/i, "That address is not on this computer. It should look like http://127.0.0.1:1234/v1."],
    [/HTTP 404|HTTP 400/, "The program answered, but it does not know that model. Look for its models and pick one."],
    [/Set (ANTHROPIC|OPENAI)_API_KEY/, "No key is saved yet. Paste one first."]
  ];
  const plain = (message) => SAID.find(([pattern]) => pattern.test(message))?.[1] || String(message || "That did not work. Nothing was changed.").replace(/ ?Nothing was applied[.;]?/, "");

  async function run(task) {
    if (working) return;
    working = "saving";
    try { await task(); }
    catch (error) { say(plain(error.message), /cancelled/i.test(error.message) ? "" : "bad"); }
    finally {
      working = ""; sheet?.draw(); redraw();
      if (!sheet && said.text) toast(said.text, said.tone || "neutral"); // the sheet was closed while it waited
    }
  }
  // A key is sent once, to the game's own server, and its box is emptied as soon as the server has it.
  async function sendKey(id) {
    const box = byId(WHO[id].box), key = box?.value.trim();
    if (!key) return false;
    say("Saving your key on this computer.");
    await post("key", id === "openai" ? { provider: "openai", key } : { key });
    if (box.isConnected) box.value = "";
    replacing = false; await refresh();
    return true;
  }
  function connect() {
    const box = byId(WHO[want.provider].box);
    if (working) return;
    if (box && !box.value.trim()) { say("Paste your key into the box first.", "warn"); box.focus(); return; }
    void run(ask);
  }
  async function ask() {
    const id = want.provider, name = WHO[id].name, config = chosen(true), first = !(info.config.enabled && info.config.provider === id), pasted = await sendKey(id);
    working = "asking"; say(`Asking ${name} to answer. This takes a few seconds.`);
    try { await post("test", { config }); }
    catch (error) { if (!pasted || /cancelled/i.test(error.message)) throw error; say(`Your key was saved, but ${name} did not answer. ${plain(error.message)}`, "bad"); return; }
    working = "saving";
    // Choosing a game master means letting it tell the story. Later the player can turn that part off again.
    if (first) config.narration = true;
    await post("settings", { config });
    if (want) Object.assign(want, { enabled: true, narration: config.narration });
    await refresh(); tell(true);
    say(`Connected. ${capital(name)} is your game master${G.view ? ". Close this, then type anything you want to try in the story" : " from now on"}.`, "good");
  }
  const saveAll = () => run(async () => {
    const config = chosen(want.enabled);
    await sendKey(config.provider);
    await post("settings", { config });
    await refresh(); tell(true);
    if (config.enabled && !saved(config.provider)) say(`Settings saved, but ${WHO[config.provider].name} has no key yet. Paste one above.`, "warn");
    else say(config.enabled ? "Settings saved. They count from the next reply." : "Settings saved. The AI game master is off.", "good");
  });
  const turnOff = () => run(async () => {
    await post("settings", { config: { ...info.config, enabled: false } });
    await refresh(); if (want) want.enabled = false; tell(true);
    if (sheet) say("The AI game master is off. The written story goes on as before.", "good");
    else { said = { text: "", tone: "" }; G.receipt("The AI game master is off. The written story goes on as before.", "good"); G.render(); }
  });
  const look = () => run(async () => {
    say("Looking for models.");
    found = (await post("models", { config: { ...chosen(false) } })).models;
    if (want.provider === "local" && !want.model && found.length) want.model = found[0];
    say(found.length ? `Found ${plural(found.length, "model")}. ${found.length > 1 ? "Pick the one to use." : ""}`.trim() : "The program answered, but it has no model loaded.", found.length ? "" : "warn");
  });
  const stop = async () => { try { await post("cancel", {}); } catch (error) { say(error.message, "bad"); } };

  // ---------------------------------------------------------------- the setup sheet
  const set = (name) => (event) => { want[name] = event.target.type === "checkbox" ? event.target.checked : event.target.value; };
  const redrawAfter = (change) => (event) => { change(event); sheet?.draw(); };
  const field = (label, id, name, props = {}, note) => h("label.field", { key: "f-" + id }, label, note ? h("small", note) : null, h("input#" + id, { type: "text", value: want[name], autocomplete: "off", spellcheck: "false", oninput: set(name), disabled: Boolean(working), ...props }));
  const pick = (label, id, name, options, change = set(name)) => h("label.field", { key: "f-" + id }, label, h("select#" + id, { value: want[name], onchange: change, disabled: Boolean(working) }, Object.entries(options).map(([value, text]) => h("option", { value }, text))));
  const tick = (label, id, name, note, change = set(name)) => h("div.tick", { key: "f-" + id }, h("label.check", h("input#" + id, { type: "checkbox", checked: want[name], onchange: change, disabled: Boolean(working) }), label), note ? h("p.soft.small", note) : null);
  const list = (id, names) => h("datalist#" + id, names.map((n) => h("option", { value: n })));

  function whoCard(id) {
    const who = WHO[id];
    return h("label.gm-who.cut", { key: "who-" + id, id: "gm-" + id }, h("input", { type: "radio", name: "gmWho", value: id, checked: want.provider === id, disabled: Boolean(working), onchange: () => { want.provider = id; replacing = false; found = []; say(""); } }),
      h("span", h("strong", who.title || who.name), id === "claude" ? h("span.soft", " Recommended") : null, h("span.gm-about", who.about)));
  }
  function keyPart(id) {
    const who = WHO[id];
    if (saved(id) && !replacing) return h("section.stack", { key: "key-kept-" + id, id: id + "KeyPanel" }, h("h3", `Your ${who.name} key`), h("p", { id: id + "KeyState" }, "It is saved on this computer. ", h("button.link", { disabled: Boolean(working), onclick: () => { replacing = true; sheet.draw(); byId(who.box)?.focus(); } }, "Use a different key")));
    return h("section.stack", { key: "key-new-" + id, id: id + "KeyPanel" }, h("h3", `Your ${who.name} key`),
      h("p", { id: id + "KeyState" }, "Make one at ", away(...who.from), `, under API keys. It works like a password: this computer keeps it in a private file, and only ${who.firm} ever sees it.`),
      h("label.field", "Paste the key here", h("input", { id: who.box, type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: "false", maxlength: "420", placeholder: who.looks, disabled: Boolean(working), onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); connect(); } } })),
      saved(id) ? h("p", h("button.link", { onclick: () => { replacing = false; sheet.draw(); } }, "Keep the saved key")) : null);
  }
  function ownModel() {
    const choices = found.filter((n) => n !== want.model).slice(0, 8);
    return h("section.stack", { key: "own" }, h("h3", "Your model"),
      h("p", "Start a program such as LM Studio or Ollama on this computer and load a model in it."),
      field("Its address", "localAIBase", "baseUrl", { inputmode: "url" }, "LM Studio usually has port 1234, Ollama 11434."),
      field("The model’s name", "localAIModel", "model", { list: "installedLocalModels", oninput: redrawAfter(set("model")) }), list("installedLocalModels", found),
      choices.length ? h("div.line-up", { role: "group", aria: { label: "Models found" } }, choices.map((n) => h("button.btn.btn-small", { key: "m-" + n, onclick: () => { want.model = n; say(""); } }, n))) : null);
  }
  function more() {
    const id = want.provider, own = id === "local";
    return h("details.gm-more#aiAdvanced", { key: "more" }, h("summary", "More settings"), h("div.stack",
      tick("The AI game master is on", "localAIEnabled", "enabled", "Turns it on or off without asking it first.", redrawAfter(set("enabled"))),
      tick("It tells the scenes in its own words", "aiNarration", "narration", "Without this, the written story stays as it is and the AI only answers what you type."),
      id === "claude" ? pick("Which Claude", "claudeModel", "claudeModel", Object.fromEntries((info.claudeModels || Object.keys(CLAUDES)).map((m) => [m, CLAUDES[m] ? CLAUDES[m].join(", ") : m]))) : null,
      id === "openai" ? [field("Which OpenAI model", "openaiModel", "openaiModel", { list: "openaiModels" }), list("openaiModels", found.length ? found : info.openaiModels || []), saved("openai") ? h("p", button("See which models I can use", look, { cls: "btn-small", disabled: Boolean(working) })) : null] : null,
      own ? null : pick("How long it thinks", "claudeEffort", "effort", EFFORT),
      own ? [
        pick("Size of the model", "localAIProfile", "profile", Object.fromEntries(Object.entries(SIZES).map(([k, v]) => [k, v[0]])), redrawAfter((e) => { set("profile")(e); [, want.reads, want.writes] = SIZES[want.profile]; })),
        field("How much it reads each time, in characters", "localAIContext", "reads", { type: "number", min: "4000", max: "32000" }, "From 4,000 to 32,000. More memory of your story, and slower replies."),
        field("Longest reply, in tokens", "localAITokens", "writes", { type: "number", min: "64", max: "768", disabled: Boolean(working) || want.uncapped }, "From 64 to 768. A token is most of a word."),
        tick("No limit on the length of a reply", "localAIUncapped", "uncapped", "Sends max_tokens = -1, which not every program accepts. The longest wait still counts.", redrawAfter(set("uncapped"))),
        pick("How it answers", "localAIFormat", "format", { "plain-json": "Plain JSON, which most programs can do", "json-schema": "Strict JSON, only if the program and the model support it" }),
        pick("How it is asked", "localAIRoles", "roles", { "system-user": "Rules and your message apart", "single-user": "Everything in one message, for models that need it" })
      ] : null,
      field("Longest wait for a reply, in seconds", "localAITimeout", "timeout", { type: "number", min: "3", max: "600" }),
      h("p", button("Save AI settings", saveAll, { id: "aiSettingsSave", disabled: Boolean(working) }))));
  }
  const allowance = (a) => `${plural(a.left, "AI turn")} left today, out of ${a.limit}.`;
  function hostedWords() {
    const a = info.hosted.allowance || {};
    if (!info.config.enabled) return "This site runs the game master, and its AI is off at the moment. The written story and every choice in it work as usual.";
    if (!a.limit) return "This site runs the game master, so there is nothing to set up. Its AI comes with an account. Without one, the written story and every choice in it are free to play.";
    return `This site runs the game master, so there is nothing to set up and no key to paste. ${allowance(a)}`;
  }
  const NO_AI = "This edition of the game runs inside your browser and has no AI. The written story, every choice in it and the dice work as usual. The full game, started on your own computer, can use one.";
  function setup() {
    if (offline) return [h("p", NO_AI)];
    if (!info) return [h("p", { role: "status" }, failed ? "The game did not answer. It may have been closed on this computer." : "Looking up who runs the table."), failed ? h("p", button("Try again", () => void refresh())) : null];
    if (info.hosted) return [h("p", hostedWords())];
    const c = info.config, id = want.provider, on = c.enabled, same = on && c.provider === id, unready = id === "local" && !want.model.trim();
    return [
      on ? h("p", h("strong", `${capital(WHO[c.provider].name)} is your game master. `), "It answers what you type; the game still rolls the dice and keeps your gold, items and experience.")
        : h("p", "Briarwatch is a whole story without any AI. With an AI game master you can also type anything you want to try, and it tells what happens. The game still rolls the dice and keeps your gold, items and experience. You can turn it off whenever you like."),
      h("section.stack", { key: "who", id: "localAISettings" }, h("h3#gmWhoTitle", "Who runs the table?"), h("div.stack#aiProvider", { role: "radiogroup", aria: { labelledby: "gmWhoTitle" } }, Object.keys(WHO).map(whoCard))),
      id === "local" ? ownModel() : keyPart(id),
      h("div.line-up", { key: "go" },
        id === "local" ? button("Look for my models", look, { key: "look", cls: unready ? "is-lit" : "", disabled: Boolean(working) }) : null,
        unready ? null : button(same ? "Test the connection" : saved(id) && !replacing ? `Connect to ${WHO[id].name}` : "Save the key and connect", connect, { key: "connect", id: "gmConnect", cls: same ? "" : "is-lit", disabled: Boolean(working) }),
        working === "asking" ? button("Stop", stop, { key: "stop" }) : on ? button("Turn the AI off", turnOff, { key: "off", id: "gm-classic", disabled: Boolean(working) }) : null),
      h("p.said#aiSettingsStatus", { key: "said", role: "status", data: { tone: said.tone || undefined } }, said.text),
      more()
    ];
  }
  function openSetup() {
    if (sheet) return;
    said = { text: "", tone: "" }; replacing = false; found = []; want = info && !info.hosted ? begin() : null;
    sheet = G.sheet({ id: "gmSetup", title: "The game master", cls: "gm-sheet", body: setup, onclose: () => { sheet = null; want = null; } });
    if (!info) void refresh();
  }
  window.BriarwatchGM = { status, refresh, openSetup };

  // ================================================================ the settings page
  const root = byId("workspace-settings");
  // Draws this page alone. An answer that app.js put beside a button stays where it is.
  function redraw() {
    if (!G.view || G.current !== "settings") return;
    const answer = root.querySelector(".receipt"), row = answer?.parentElement;
    draw(root); if (row?.isConnected) row.append(answer);
  }
  const tools = () => window.BriarwatchBackup; // testing-tools.js, only in the single-file edition
  let copyName = null;   // what the player typed for a new save, null until they do
  let allSaves = false;  // the older saves are shown
  let wishes = null;     // the words for the game master being written, null while they are the saved ones
  let version = offline?.build.version || "";

  // A press can change the size of everything above it. What was pressed stays under the finger.
  function steady(node, change) {
    const top = node.getBoundingClientRect().top, back = () => window.scrollBy({ top: node.getBoundingClientRect().top - top, behavior: "instant" });
    let frames = 6; // with reduced motion a new size spreads through the page over a few frames
    const hold = () => { back(); if (frames--) requestAnimationFrame(hold); };
    change(); redraw(); hold();
  }

  // ---------------------------------------------------------------- saves, in words
  const ROLLING = /^(sandbox-)?autosave$/i, practice = (save) => /^sandbox-/i.test(save.slot);
  function when(iso) {
    const then = new Date(iso), now = new Date(); if (!iso || Number.isNaN(then.getTime())) return "";
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), days = Math.round((midnight(now) - midnight(then)) / 864e5), time = then.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (days <= 0) return `today at ${time}`;
    if (days === 1) return `yesterday at ${time}`;
    if (days < 7) return `on ${then.toLocaleDateString("en-US", { weekday: "long" })} at ${time}`;
    return `on ${then.toLocaleDateString("en-US", { month: "long", day: "numeric", year: then.getFullYear() === now.getFullYear() ? undefined : "numeric" })}`;
  }
  // Names the game made up itself say what they are instead (ui-session.js, title.js).
  function savedAs(save) {
    const name = save.slot.replace(/^sandbox-/i, ""), own = String(save.playerName || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
    if (ROLLING.test(save.slot)) return "Autosave";
    if (/^campaign-\d+$/i.test(name) || (own && name.startsWith(own + "-") && /^[a-z0-9]{8,12}$/.test(name.slice(own.length + 1)))) return "Saved by hand";
    return `“${capital(name.replace(/[-_]+/g, " "))}”`;
  }
  const calling = (id) => catalog?.classes.find((c) => c.id === id)?.name.toLowerCase() || "";
  const who = (save) => `${save.playerName}, level ${save.level} ${calling(save.classId)}`.trim();

  // Saves are files, so a name can only hold plain letters, numbers, spaces and dashes. The rest is dropped quietly.
  const { fileName, freeSlot } = window.BriarwatchSession;
  const freeName = () => freeSlot(state, G.saves.saves);
  const saveNow = () => void saveGame(G.saves.activeSlot || freeName());
  async function saveCopy(event) {
    event.preventDefault(); if (busy) return;
    const name = fileName(byId("saveSlotInput").value);
    if (!name || ROLLING.test(name) || /^sandbox-/i.test(name)) { G.receipt(name ? "The game uses that name itself. Choose another one." : "Give the copy a name with letters or numbers in it.", "warn"); G.render(); byId("saveSlotInput").focus(); return; }
    if (await saveGame(name)) { copyName = null; redraw(); }
  }

  // Where this game is kept, and since when. After a load nothing has been played yet, so the autosave can be someone else's.
  function keeping() {
    const mine = G.saves.saves.find((s) => s.slot === "autosave" && !s.corrupted && s.playerName === G.view.player.name), here = G.saves.saves.find((s) => s.slot === G.saves.activeSlot);
    if (tools()?.forgetful()) return "This browser can’t keep your game. Save a backup file before you close the page.";
    if (state.publicTest?.mode === "sandbox") return offline ? "Practice heroes are saved after every move too, apart from your own saved games." : "A practice hero is not saved for you. Save by hand if you want to keep this one.";
    if (G.browserKeeps && !store.set("briarwatch-check", "1")) return "This browser won’t keep your game, so it ends when you close the page. Allow this site to store data, or play with an account.";
    if (G.browserKeeps) return "Your game is kept in this browser, on this device only, and is saved after every move. Clearing the browser’s data deletes it. With an account on this site it is kept for you on any device.";
    const last = !G.saves.dirty && here ? here : mine;
    return `The game saves itself after every move${offline ? ", in this browser" : ""}. ${last ? `Last saved ${when(last.savedAt)}.` : "Your first move does it."}`;
  }
  function saveRow(save) {
    const name = save.corrupted ? savedAs(save) : who(save), kept = `${savedAs(save)}, ${when(save.savedAt)}`, here = save.slot === G.saves.activeSlot;
    return h("li.save.cut", { key: "save-" + save.slot, data: { saveSlot: save.slot } },
      h("div.save-words", h("strong", name), h("span", save.corrupted ? "This file can’t be read. It stays here until you delete it." : save.scene), save.corrupted ? null : h("span.soft", kept, ". ", here ? h("b", "You are playing this one.") : null)),
      h("div.save-actions", save.corrupted ? null : button("Load", () => void loadGame(save.slot), { key: "load", aria: { label: `Load ${name}, ${kept}` } }),
        button("Delete", () => void deleteGame(save.slot), { key: "delete", cls: "btn-quiet", aria: { label: `Delete ${name}, ${kept}` } })));
  }
  function saveList() {
    const here = (save) => save.slot === G.saves.activeSlot, all = [...G.saves.saves].sort((a, b) => here(b) - here(a) || Boolean(a.corrupted) - Boolean(b.corrupted) || String(b.savedAt).localeCompare(String(a.savedAt))), real = all.filter((s) => !practice(s)), tries = all.filter(practice);
    if (!all.length) return null;
    const shown = allSaves || real.length <= 6 ? real : real.slice(0, 4);
    return [h("h4", "Your saved games"), h("ul.saves#saveList", shown.map(saveRow)),
      real.length > 6 ? h("p", h("button.btn.btn-small", { key: "older", aria: { expanded: allSaves }, onclick: () => { allSaves = !allSaves; redraw(); } }, allSaves ? "Show fewer" : `Show ${real.length - 4} older saves`)) : null,
      tries.length ? [h("h4", "Practice heroes"), h("ul.saves", tries.map(saveRow))] : null];
  }
  function thisGame() {
    const v = G.view, name = who({ playerName: v.player.name, level: v.player.level, classId: v.player.classId });
    return [
      h("p", h("strong", `${name}, in ${v.world?.town?.name || v.scene.location}. `), keeping()),
      G.browserKeeps ? null : [
        h("form.keep", { key: "keep", data: { row: "save" }, onsubmit: saveCopy },
          button(G.saves.activeSlot ? "Save now" : "Save this game", saveNow, { cls: "is-lit", id: "saveNowBtn" }),
          h("label.field", "Keep a copy to come back to", h("input#saveSlotInput", { type: "text", maxlength: "40", autocomplete: "off", value: copyName ?? freeName(), oninput: (e) => { copyName = e.target.value; } })),
          h("button.btn#saveBtn", { type: "submit" }, "Save the copy")),
        saveList()],
      tools()?.files() || null
    ];
  }

  // ---------------------------------------------------------------- reading
  // One of a few, each shown as it will look.
  const samples = (id, label, now, options, choose, look) => h("fieldset.samples", { id, key: id }, h("legend", label), h("div.samples-in", options.map(([value, name]) =>
    h("label.sample", { key: value, class: "is-" + value }, h("span.sample-look", { aria: { hidden: true } }, look(value)),
      h("span.sample-name", h("input", { type: "radio", name: id, value, checked: now === value, onchange: (e) => steady(e.target, () => choose(value)) }), name)))));
  const reading = () => [
    samples("readingSize", "Size of the text", G.settings.reading(), [["normal", "Standard"], ["large", "Large"], ["larger", "Largest"]], G.settings.setReading, () => "The bell rings once."),
    samples("pageColour", "Colour of the page", G.settings.page(), [["auto", "Match my device"], ["day", "Day"], ["night", "Night"]], G.settings.setPage, (value) => (value === "auto" ? [h("span.half.is-day", "The bell rings once."), h("span.half.is-night", "The bell rings once.")] : "The bell rings once."))
  ];

  // ---------------------------------------------------------------- who tells the story
  function gameMaster() {
    if (offline) return h("p", NO_AI);
    if (!info) return h("p", failed ? "The game could not look up the game master. " : "Looking up the game master.", failed ? h("button.link", { onclick: () => void refresh() }, "Try again") : null);
    if (info.hosted) return h("p", hostedWords());
    const c = info.config;
    if (!c.enabled) return [h("p", "You are playing the written story, with no AI. An AI game master is optional. With one you can type anything you want to try, and it tells what happens."), h("div", button("Set up an AI game master", openSetup, { id: "gmSetupBtn" }))];
    return [
      h("p", h("strong", `${capital(WHO[c.provider].name)} is your game master. `), c.provider === "local" ? `It is ${modelName(c)}, on this computer. It costs nothing.` : `It is ${modelName(c)}. ${WHO[c.provider].firm} charges your account for each reply. The game keeps no count of that; your account at ${WHO[c.provider].from[1]} does.`),
      h("div.line-up", button("Change the game master", openSetup, { id: "gmSetupBtn" }), button("Turn the AI off", turnOff, { id: "gmOffBtn", disabled: Boolean(working) }))
    ];
  }

  // ---------------------------------------------------------------- the table's rules
  const FIGHTS = { story: "Enemies are weaker and hurt you less.", standard: "An even match for you and the people with you.", gritty: "Enemies are tougher and hit harder." };
  // Both of these are moves for the rules, but the answer that counts here is a plain word beside the button.
  async function decide(action, answer) {
    if (!(await G.send(action, { quiet: true }))?.result?.ok) return false;
    G.receipt(answer, "good"); G.render(); return true;
  }
  async function saveWishes(event) {
    event.preventDefault();
    const text = byId("campaignInstructions").value.trim();
    if (text === (G.view.chat?.instructions || "")) return;
    if (await decide({ type: "chat-instructions", text }, text ? "Your game master will keep to that." : "Your wishes are cleared.")) { wishes = null; redraw(); }
  }
  function table() {
    const v = G.view, mine = Boolean(v.scene.heroRolls), level = catalog?.difficulties?.find((d) => d.id === v.difficulty), kept = v.chat?.instructions || "", ai = status().on;
    const roll = (id, label) => h("button", { key: id, role: "radio", tabindex: (id === "hero") === mine ? "0" : "-1", data: { roller: id }, aria: { checked: (id === "hero") === mine }, onclick: () => void decide({ type: "check-roller", roller: id }, id === "hero" ? `${v.player.name} rolls every check from now on.` : "From now on, whoever is best at a check rolls it.") }, label);
    return [
      h("form.stack", { key: "wishes", data: { row: "wishes" }, onsubmit: saveWishes },
        h("label.field", "Your wishes for the game master", h("small", `The mood you like, words or subjects to leave out, how much to describe. They change how the story is told, never the dice or the rewards.${ai ? "" : offline ? " This edition has no AI to read them. They stay with your saved game." : " They count once an AI game master is on."}`),
          h("textarea#campaignInstructions", { rows: "3", maxlength: "2000", value: wishes ?? kept, oninput: (e) => { wishes = e.target.value; const b = byId("wishesSave"); b.setAttribute("aria-disabled", wishes.trim() === kept); } })),
        h("div", h("button.btn#wishesSave", { type: "submit", aria: { disabled: (wishes ?? kept).trim() === kept } }, "Save your wishes"))),
      v.scene.companionsCanRoll ? h("div.stack", { key: "roller", data: { row: "roller" } }, h("h4#rollerTitle", "Who rolls when a choice needs a check"), h("div.switch", { role: "radiogroup", aria: { labelledby: "rollerTitle" }, onkeydown: rollerKeys }, roll("best", "Whoever is best at it"), roll("hero", `Always ${v.player.name}`))) : null,
      level ? h("p", { key: "fights" }, h("strong", `${level.name} difficulty. `), `${FIGHTS[level.id] || level.description} It was chosen when this story began, and it stays.`) : null,
      h("div", { key: "help" }, button("How the game works", explain, { id: "howItWorksBtn" }))
    ];
  }
  // The tips that are shown once, and where: on the story page (story.js) and in the first fight (combat.js).
  const FIRST_TIPS = ["briarwatch.howToPlay.v1", "briarwatch.firstFight.v1"];
  function explain() {
    const entry = (title, text) => h("section", h("h3", title), h("p", text));
    const again = (sheet) => { FIRST_TIPS.forEach((tip) => store.remove(tip)); G.render(); sheet.draw(); byId("firstTips").focus(); };
    G.sheet({ id: "howItWorks", title: "How the game works", body: (sheet) => [
      entry("Choices", "When a choice can go wrong, a twenty-sided die decides. The ring beside the choice shows the chance that it works. The roll adds what that person is good at. A choice that goes wrong still moves the story on."),
      entry("Fights", "You and your enemies act in turn. Pick what to do, then who it is for. Your companions fight for themselves unless you give them an order. A 20 on the die always hits, and hits hard; a 1 always misses. Losing a fight is not the end of the story."),
      entry("Towns", "Between journeys you rest, trade and talk in town. The next chapter waits on the notice board."),
      entry("What you decide", "Every chapter ends with a decision that is yours. What came of it is kept in your journal, and people remember it. The prices in towns and who walks with you depend on it."),
      h("p#firstTips", { role: "status", tabindex: "-1" }, FIRST_TIPS.some((tip) => store.get(tip) === "seen") ? h("button.link", { onclick: () => again(sheet) }, "Show the tips for beginners again") : "The tips for beginners show up by themselves: one above your choices, one in your next fight.")
    ] });
  }
  function rollerKeys(event) {
    const all = [...event.currentTarget.children], next = window.BriarwatchView.nextIndex(event.key, all.indexOf(document.activeElement), all.length);
    if (next === null) return;
    event.preventDefault(); all[next].focus(); all[next].click();
  }

  // ---------------------------------------------------------------- leaving, and thanks
  const another = () => [
    h("p", `Your saved games stay. You are asked about ${G.view.player.name}’s story before a new one takes its place.`),
    h("div.line-up", button("Begin a new story", () => window.BriarwatchTitle?.create?.(), { id: "newGameBtn" }), button("Back to the title page", () => window.BriarwatchTitle?.open?.(), { id: "titlePageBtn" }))
  ];
  const about = () => [
    h("p", `Briarwatch: Roads Beyond the Bell${version ? `, version ${version}` : ""}.`),
    h("p", "Icons by Lorc, Delapouite and contributors, from game-icons.net, under the Creative Commons Attribution 3.0 licence (CC BY 3.0). Only their colour and size are changed."),
    h("p", "Typefaces: Alegreya, Alegreya Sans and Grenze Gotisch, under the SIL Open Font License."),
    h("div.line-up", away("https://game-icons.net", "game-icons.net"), away("https://creativecommons.org/licenses/by/3.0/", "The icons’ licence"), away("https://openfontlicense.org", "The typefaces’ licence"))
  ];

  const part = (id, title, content) => (content ? h("section.part", { key: id, id: "settings-" + id, aria: { labelledby: `settings-${id}-title` } }, h("h3", { id: `settings-${id}-title`, tabindex: "-1" }, title), h("div.part-in", content)) : null);
  function draw() {
    patch(root, h("h1.sr-only.page-name", { key: "page-name" }, "The game and its settings"), h("header.screen-head", { key: "head" }, h("h2", "Settings")),
      h("div.parts",
        part("game", "This game", thisGame()),
        part("reading", "Reading", reading()),
        part("gm", "Game master", h("div.stack", { data: { row: "gm" } }, gameMaster())),
        part("table", "This table’s rules", table()),
        part("leave", "Another story", another()),
        part("testing", "Testing tools", tools()?.panel()),
        part("about", "About", about())));
  }
  async function enter(id) {
    copyName = null; wishes = null; allSaves = false;
    G.session.list().catch(() => {}); // for the time of the last autosave; the list from before stands if this fails
    if (id) requestAnimationFrame(() => { const title = byId(`settings-${id}-title`); title?.scrollIntoView({ block: "start" }); title?.focus({ preventScroll: true }); });
    if (!version) try { version = (await api("/api/health")).payload.version; redraw(); } catch { /* the page does without it */ }
  }
  document.addEventListener("briarwatch:saves", redraw);
  document.addEventListener("briarwatch:opened", () => { copyName = null; wishes = null; });
  G.screen("settings", { draw, enter });
  void refresh();
})();
