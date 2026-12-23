"use strict";
/* The cover of the book, the page where you make your hero, and the shelf of saved stories.
 * All three are drawn into #setupOverlay. app.js hides it when a game opens. */
(function () {
  const G = window.Game, I = window.BriarwatchIcons, root = byId("setupOverlay");
  const offline = window.BriarwatchOffline; // the single-file edition: no server, no AI, saves in the browser
  const BELL = { scene: "briarwatch", options: { ringing: true } };

  let leaf = "cover"; // cover, hero or saves
  let phase = "opening"; // opening, ready or failed
  let info = null; // the list of saves, null until it has been read
  let starting = false, retrying = false, rung = false;
  let scrolled = 0; // where a running game was left

  // ---------------------------------------------------------------- the picture
  const isArc = (node) => node.classList.contains("art-ring");
  // art() keeps its own note on the holder of what is drawn there; patch must not wipe it.
  const pictureNode = (id, cls) => h("div#" + id, { class: cls, keep: true, data: { art: byId(id)?.dataset.art }, aria: { hidden: true } });
  function paint(id, format) {
    const holder = byId(id);
    if (!holder || !G.art(holder, format, BELL)) return;
    const svg = holder.lastElementChild.firstElementChild, clapper = svg.querySelector("circle");
    [...svg.children].filter(isArc).forEach((arc, i) => { arc.classList.add("arc"); arc.style.setProperty("--i", i); });
    if (!clapper) return;
    const bell = svgNode("g", { class: "bell" }); clapper.previousElementSibling.before(bell); bell.append(bell.nextElementSibling, clapper);
  }
  // The sound parts around the title: marks that would run behind the letters are left out, so the words sit on clear sky.
  function clearSky() {
    const svg = byId("coverArt")?.lastElementChild?.firstElementChild, toPicture = svg?.getScreenCTM()?.inverse();
    if (!toPicture) return;
    const boxes = [...document.querySelectorAll("#setupTitle span")].map((word) => {
      const box = word.getBoundingClientRect(), room = box.height * 0.16, a = new DOMPoint(box.left - room, box.top + room * 0.4).matrixTransform(toPicture), b = new DOMPoint(box.right + room, box.bottom + room * 1.3).matrixTransform(toPicture);
      return [a.x, a.y, b.x, b.y];
    });
    const hit = (x, y) => boxes.some((b) => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
    for (const arc of svg.querySelectorAll(".arc")) {
      const all = arc._all || (arc._all = arc.getAttribute("d"));
      arc.setAttribute("d", all.split("M").filter(Boolean).filter((mark) => { const p = mark.match(/-?[\d.]+/g).map(Number); return !hit(p[0], p[1]) && !hit(p[4], p[5]) && !hit((p[0] + p[4]) / 2, (p[1] + p[5]) / 2); }).map((mark) => "M" + mark).join("") || "M0 0");
    }
  }
  const format = () => (window.innerWidth >= 900 ? "wide" : window.innerWidth < 600 && window.innerHeight > window.innerWidth ? "tall" : "band");
  function picture() {
    if (leaf === "cover") { paint("coverArt", format()); clearSky(); } else paint("leafArt", G.phone.matches ? "band" : "tall");
  }

  // ---------------------------------------------------------------- saves, in words
  const TOWN = (scene) => Object.keys(window.BriarwatchPlaces.TOWNS).some((id) => scene.toLowerCase().replace(/[^a-z]/g, "").startsWith(id));
  const where = (save) => (!save.scene ? "" : TOWN(save.scene) ? save.scene : `“${save.scene}”`);
  const practice = (save) => /^sandbox-/i.test(save.slot);
  function when(iso, { exact = false } = {}) {
    const then = new Date(iso), now = new Date();
    if (!iso || Number.isNaN(then.getTime())) return "";
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), days = Math.round((midnight(now) - midnight(then)) / 864e5);
    if (days <= 0) return !exact ? "today" : `today at ${then.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    if (days === 1) return "yesterday";
    if (days < 7) return `on ${then.toLocaleDateString("en-US", { weekday: "long" })}`;
    return `on ${then.toLocaleDateString("en-US", { month: "long", day: "numeric", year: then.getFullYear() === now.getFullYear() ? undefined : "numeric" })}`;
  }
  // The name a save was given. Names the game made up itself say what they are instead.
  function savedAs(save) {
    const slot = save.slot.replace(/^sandbox-/i, "");
    if (/^autosave$/i.test(slot)) return "Autosave";
    if (/^campaign-\d+$/i.test(slot)) return "Saved by hand";
    const own = String(save.playerName || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20);
    if (own && slot.startsWith(own + "-") && /^[a-z0-9]{8,12}$/.test(slot.slice(own.length + 1))) return "Saved by hand";
    return `“${slot[0].toUpperCase()}${slot.slice(1).replace(/[-_]+/g, " ")}”`;
  }
  const className = (id) => G.catalog?.classes.find((c) => c.id === id)?.name.toLowerCase() || "";
  const who = (save) => `${save.playerName}, level ${save.level}${className(save.classId) ? " " + className(save.classId) : ""}`;

  // A guest on a hosted game, and the single file, keep everything in this browser. If it refuses, say so before an evening is lost.
  const browserForgets = () => { if (!offline && !G.browserKeeps) return false; try { localStorage.setItem("briarwatch-check", "1"); localStorage.removeItem("briarwatch-check"); return false; } catch { return true; } };

  // ---------------------------------------------------------------- the cover
  function continueButton() {
    const save = info.continueSave, kept = save ? null : browserGame();
    if (save) return bigButton("continueBtn", `Continue as ${save.playerName}`, [`Level ${save.level}`, where(save), `played ${when(save.savedAt)}`].filter(Boolean).join(", "), () => void loadGame(save.slot));
    if (kept) return bigButton("continueBtn", `Continue as ${kept.player.name}`, `Level ${kept.player.level}, kept in this browser`, resumeBrowserGame);
    return null;
  }
  const bigButton = (id, label, more, onclick) => h("button.btn.is-lit.cover-go", { id, onclick }, h("strong", label), more ? h("span", more) : null);
  function gameMaster() {
    if (offline) return h("p.cover-note", "This edition runs in your browser. It needs no account and no AI.");
    const gm = window.BriarwatchGM, now = gm?.status?.(), on = now?.known ? now.on : Boolean(G.narrator?.enabled), can = gm?.openSetup && !now?.hosted;
    return h("p#coverGM.cover-note", on ? "An AI game master tells this story with you. " : "Playing without AI. The whole written story works like this. ",
      can ? h("button.link", { onclick: () => gm.openSetup() }, on ? "Change the game master" : "Add an AI game master") : null);
  }
  function coverActions() {
    if (phase === "failed") return [
      h("div.cover-trouble", { role: "alert" }, h("h2", "The game isn’t answering"),
        h("p", offline ? "This page did not open properly. Opening it again usually helps. Your saved games are still in this browser."
          : /^(localhost|127\.|\[::1\])/.test(location.hostname) ? "It runs in a small window on this computer, and that window may have been closed. Start the game again, then try once more. Your saved games are safe."
          : "The connection may have dropped. Your saved games are safe.")),
      h("div.cover-buttons", h("button.btn.is-lit#retryBtn", { onclick: () => void retry(), aria: { disabled: retrying || undefined } }, retrying ? "Trying" : "Try again"))
    ];
    if (phase === "opening" || (!info && G.busy)) return h("p.cover-wait", { role: "status" }, "Opening the book");
    const back = G.state ? bigButton("returnToGameBtn", `Back to ${G.state.player.name}’s story`, "", close) : null, onward = back || (info && continueButton());
    const count = info?.saves.length || 0;
    return [
      h("div.cover-buttons#resumePanel", onward,
        onward ? button("New story", () => turnTo("hero"), { id: "titleNewBtn" }) : bigButton("titleNewBtn", "New story", "Make a hero, or take the one that is ready", () => turnTo("hero"))),
      h("div.cover-more",
        !info ? h("p.cover-note", "Your saved games could not be listed. Nothing was deleted. ", h("button.link#homeRefreshSavesBtn", { onclick: () => void refreshSaves() }, "Look again")) : null,
        count ? h("button.link#homeSaves", { onclick: () => turnTo("saves") }, count === 1 ? "Your saved game" : `Your saved games (${count})`) : null,
        offline ? h("button.link", { onclick: pickBackup }, "Open a backup file") : null,
        browserForgets() ? h("p.cover-note.warn", "This browser won’t keep your game. Save a backup file from Settings before you close the page.") : null,
        gameMaster())
    ];
  }
  function cover() {
    return h("main#cover.cover.on-dark", { class: rung ? "" : "is-ringing", key: "cover" },
      pictureNode("coverArt", "cover-art"),
      h("h1#setupTitle.cover-title", { tabindex: "-1" }, h("span", "Roads "), h("span", "Beyond "), h("span", "the Bell")),
      h("div.cover-strip", h("p.cover-line", "A story you play, with real dice and companions who have opinions."), coverActions()));
  }
  async function retry() {
    if (retrying) return;
    retrying = true; draw();
    const [ok] = await Promise.all([offline ? true : api("/api/setup").then(() => true, () => false), new Promise((done) => setTimeout(done, 600))]);
    if (ok) { location.reload(); return; }
    retrying = false; draw(); G.announce("Still no answer.");
  }

  // ---------------------------------------------------------------- the hero
  const NAMES = ["Alder", "Brisa", "Cormac", "Delphine", "Elowen", "Finn", "Gwynne", "Hazel", "Ingrid", "Juniper", "Kestrel", "Liora", "Nyx", "Petra", "Rowan", "Saskia", "Thalia", "Ulric", "Vesna", "Yara"]; // nobody in the story has one of these (tests/player-words.test.js)
  const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"], COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
  // What a newcomer wants to know. Exact numbers live on the party page; a class or skill without a line here shows the engine's own.
  const PLAYS = {
    fighter: "Takes the blows meant for others.", rogue: "Strikes while the enemy looks away.", wizard: "Fragile, with a spell for most things.",
    cleric: "Keeps friends alive and still fights.", ranger: "Shoots from afar, knows the wild.", bard: "Turns luck with words and songs."
  };
  const DOES = {
    "second-wind": "Catch your breath in the middle of a fight and heal yourself.", brace: "Shield a friend and draw the enemy’s attacks to you.",
    "cunning-hide": "Slip out of sight. If it works, your next attack rolls two dice and keeps the better one.", "cunning-disengage": "Step away safely. The next attack on you is more likely to miss.",
    "fire-bolt": "Throw fire at one enemy, as often as you like.", "magic-missile": "Darts that never miss. Costs a spell slot.", sleep: "The weakest enemies fall asleep where they stand. Costs a spell slot.",
    "sacred-flame": "Holy light falls on one enemy, as often as you like. A quick one may dodge it.", "healing-word": "Heal a friend from a distance and still act in the same turn. Costs a spell slot.", "guiding-bolt": "A hard bolt of light that also makes the next attack easier to land. Costs a spell slot.",
    "hunters-mark": "Mark one enemy. Every hit of yours hurts it more.", "field-dressing": "Patch up a friend, once in each fight.",
    "vicious-mockery": "An insult that does real harm and spoils the enemy’s next attack.", "bardic-inspiration": "Give a friend a bonus die for the attack or save that would have failed."
  };
  const TABLES = {
    story: "Enemies are weaker and hurt you less. Your choices still decide how things go.", standard: "An even match for you and your two companions. The story was written for this.", gritty: "Enemies are tougher and hit harder. Keep a save from before each big fight."
  };
  const BRINGS = { "healers-kit": "a healer’s kit", "thieves-tools": "thieves’ tools", "scholars-journal": "a scholar’s journal", "holy-water": "holy water", "silk-rope": "a long silk rope", "disguise-kit": "a disguise kit" };

  let hero = null, details = false;
  const one = (list, id) => list.find((x) => x.id === id) || list[0];
  const chosen = () => one(G.catalog.classes, hero.classId);
  const spent = () => ABILITIES.reduce((sum, id) => sum + COST[hero.abilities[id]], 0);
  const andList = (words) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
  const skills = (ids) => andList(ids.map((id) => G.catalog.skills[id]?.name || titleCase(id)));
  const article = (word) => (/^[aeiou]/i.test(word) ? "an" : "a");
  const heroName = () => hero.name.trim() || hero.suggested;
  // Names no saved hero has yet, dealt out like cards so none comes back before all have been seen.
  let deck = [];
  function freshName() {
    const taken = new Set((info?.saves || []).map((s) => s.playerName)), free = NAMES.filter((n) => !taken.has(n)), first = !hero;
    if (!deck.length) deck = (free.length ? free : NAMES).slice();
    return deck.splice(first ? 0 : Math.floor(Math.random() * deck.length), 1)[0];
  }
  function newHero() {
    const c = G.catalog, first = c.classes[0], name = freshName();
    hero = { name, suggested: name, classId: first.id, backgroundId: one(c.backgrounds, "outlander").id, difficulty: one(c.difficulties, "standard").id, abilities: { ...first.preset } };
  }

  // One of several: a radio group that the arrow keys walk through.
  function choose(items, value, pick, { id, cls, label }, content) {
    const move = (event) => {
      const at = items.findIndex((x) => x.id === value), next = window.BriarwatchView.nextIndex({ ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft" }[event.key] || event.key, at, items.length);
      if (next === null) return;
      event.preventDefault(); pick(items[next].id); draw(); byId(`${id}-${items[next].id}`).focus();
    };
    return h("div#" + id, { class: cls, role: "radiogroup", aria: { label }, onkeydown: move }, items.map((x) => h("button", { id: `${id}-${x.id}`, role: "radio", tabindex: x.id === value ? "0" : "-1", aria: { checked: x.id === value }, data: { [id === "classCards" ? "classId" : "pick"]: x.id }, onclick: () => { pick(x.id); draw(); } }, content(x))));
  }
  const crest = (classId) => h("span.crest", icon(I.classIcon(classId)));

  function nameField() {
    return h("div.name-row", h("label.field", { for: "setupName" }, "Name"),
      h("input#setupName", { type: "text", maxlength: "28", autocomplete: "off", spellcheck: "false", placeholder: hero.suggested, value: hero.name, onfocus: (e) => e.target.select(), oninput: (e) => { hero.name = e.target.value; draw(); }, onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); byId("classCards-" + hero.classId).focus(); } } }),
      button("Another name", () => { hero.suggested = hero.name = freshName(); byId("setupName").value = hero.name; draw(); G.announce(hero.name); }, { id: "surpriseNameBtn" }));
  }
  function uses(classDef, action) {
    const kept = classDef.resources[action.id.replace(/-(\w)/g, (_, c) => c.toUpperCase())];
    return !kept ? "" : kept.refresh === "short" ? " Comes back after a short rest." : ` ${kept.max === 1 ? "Once" : kept.max === 2 ? "Twice" : `${kept.max} times`} before you need a night’s sleep.`;
  }
  function classPage() {
    const c = chosen(), hp = Math.max(1, c.hitDie + Math.floor((hero.abilities.con - 10) / 2)), slots = c.resources.spellSlots1?.max;
    return h("div.class-page#classPage",
      h("h3", `As ${article(c.name)} ${c.name.toLowerCase()}`),
      h("dl.class-facts",
        h("div", h("dt", "Good at"), h("dd", `${skills(c.defaultSkills)}, and most things that take ${G.catalog.abilities[c.primaryAbility].name}`)),
        h("div", h("dt", "Health"), h("dd", `${hp}, ${hp >= 12 ? "hard to bring down" : hp >= 9 ? "can take a few blows" : "keep out of reach"}`)),
        slots ? h("div", h("dt", "Spell slots"), h("dd", `${slots}, back after a night’s sleep`)) : null),
      h("ul.class-moves#setupFeatureList", c.actions.map((a) => h("li", { key: "move-" + a.id }, icon(I.action(a)), h("p", h("strong", a.name), " ", h("span", (DOES[a.id] || a.description) + uses(c, a)))))));
  }
  function abilityRow(id) {
    const a = G.catalog.abilities[id], score = hero.abilities[id], up = score < 15 && spent() - COST[score] + COST[score + 1] <= 27, down = score > 8;
    // Not `disabled`: a button that switches itself off would drop the keyboard focus.
    // So it says why it does nothing: beside the ability, in its name, and once more when it is pressed.
    const left = 27 - spent(), least = down ? "" : "8 is the least.", most = score === 15 ? "15 is the most a new hero can have." : !up && left ? `The next step costs ${COST[score + 1] - COST[score]} points.` : "";
    const step = (by, can) => { const no = can ? "" : by < 0 ? least : most || "All points are spent."; return button(by > 0 ? "+" : "−", () => { if (!can) { G.announce(no); return; } hero.abilities[id] = score + by; draw(); G.announce(`${a.name} ${score + by}`); }, { key: `${id}${by}`, cls: "btn-step", aria: { label: `${by > 0 ? "Raise" : "Lower"} ${a.name}, now ${score}${no ? `. ${no}` : ""}`, disabled: can ? undefined : true } }); };
    return h("li.ability", { key: "ability-" + id }, h("p", h("strong", a.name), h("span.small.soft", a.summary), h("span.small.ability-why", most || least)), h("div.stepper", step(-1, down), h("span.score", h("b", String(score)), h("small", `${signed(Math.floor((score - 10) / 2))}`)), step(1, up)));
  }
  function detailsPage() {
    const c = G.catalog, left = 27 - spent(), usual = ABILITIES.every((id) => hero.abilities[id] === chosen().preset[id]);
    return h("div.details#setupCustomise",
      h("section", h("h2.leaf-label", "How hard the fights are"),
        choose(c.difficulties, hero.difficulty, (id) => { hero.difficulty = id; }, { id: "setupDifficulty", cls: "switch", label: "How hard the fights are" }, (d) => d.name),
        h("p#difficultyDescription", TABLES[hero.difficulty] || one(c.difficulties, hero.difficulty).description, " ", h("span.soft", "This stays for the whole story."))),
      h("section", h("h2.leaf-label", "What you did before"),
        choose(c.backgrounds, hero.backgroundId, (id) => { hero.backgroundId = id; }, { id: "setupBackground", cls: "pasts", label: "What you did before" }, (b) => [h("strong", b.name), h("span", b.summary), h("span.pick-more", `Knows ${skills(b.skills)}. Brings ${BRINGS[b.item] || titleCase(b.item)} and ${b.gold} gold.`)])),
      h("section", h("h2.leaf-label", "Ability scores"),
        h("p", usual ? `These suit a ${chosen().name.toLowerCase()} well. ` : "", left ? `${plural(left, "point")} left to spend.` : "All 27 points are spent, so lower one to raise another.", " ", h("span.soft", "The step to 14 and the step to 15 cost two points each. The small number is what you add to a roll.")),
        h("ul.abilities#abilityBuilder", ABILITIES.map(abilityRow)),
        usual ? null : h("button.link#useClassPresetBtn", { onclick: () => { hero.abilities = { ...chosen().preset }; draw(); byId("detailsBtn").focus(); } }, `Use the scores that suit a ${chosen().name.toLowerCase()}`)));
  }
  const summary = () => `${heroName()}, ${article(chosen().name)} ${chosen().name.toLowerCase()}. ${one(G.catalog.difficulties, hero.difficulty).name} difficulty.`;
  function heroPage() {
    if (!hero) newHero();
    return [
      sidePicture([h("div.pennant", { key: "pennant" }, h("span", { key: "pennant-" + hero.classId }, icon(I.classIcon(hero.classId))))],
        h("p#setupSummaryName.poster-name", heroName()),
        h("p", `A level 1 ${chosen().name.toLowerCase()}, once ${article(one(G.catalog.backgrounds, hero.backgroundId).name)} ${one(G.catalog.backgrounds, hero.backgroundId).name.toLowerCase()}.`),
        h("div.with-you", h("p", "Two people go with you. Orin Stoneward stands between you and harm. Sister Maren Vale heals, gives advice, and tells you when you are being cruel."),
          h("div.with-faces", [{ id: "orin", name: "Orin" }, { id: "maren", name: "Maren" }].map((a) => h("span.face", medallion({ ...a, hp: 1, maxHp: 1 }), h("strong", a.name)))))),
      h("main#heroForm.leaf-page", { key: "heroForm" },
        backLink(),
        h("header.leaf-head", h("h1#heroTitle", { tabindex: "-1" }, "Your hero"), h("p", "Ready to go. Change what you like, or just begin.")),
        nameField(),
        h("section.classes", h("h2.leaf-label", "Class"),
          choose(G.catalog.classes, hero.classId, (id) => { hero.classId = id; hero.abilities = { ...chosen().preset }; }, { id: "classCards", cls: "class-cards", label: "Class" }, (c) => [crest(c.id), h("strong", c.name), h("span", PLAYS[c.id] || c.description)]),
          classPage()),
        h("div.more.is-line", h("button.link#detailsBtn", { aria: { expanded: details, controls: "setupCustomise" }, onclick: () => { details = !details; draw(); } }, details ? "Hide the details" : "Change the details"),
          details ? null : h("p.soft", `${one(G.catalog.backgrounds, hero.backgroundId).name}, ${one(G.catalog.difficulties, hero.difficulty).name.toLowerCase()} difficulty, ability scores`)),
        details ? detailsPage() : null,
        otherStarts()),
      h("div.begin-bar", { key: "begin-bar" }, h("div", h("p#setupSummaryIdentity", starting && G.narrator?.enabled ? "The game master is writing your first page. This can take a few seconds." : summary()), button(starting ? "Opening" : "Begin", () => void begin(), { id: "startCampaignBtn", cls: "is-lit", aria: { disabled: starting || undefined } })))
    ];
  }

  // The autosave holds one story at a time, and so does the browser of a guest on a hosted game. Beginning a new one
  // must never quietly cost the one that is there.
  async function makeRoom() {
    const kept = G.state ? null : browserGame(), save = G.state ? null : info?.saves.find((s) => s.slot === "autosave");
    if (kept) return await G.ask({ title: "Start a new story?", message: `This browser keeps one story at a time. A new one takes the place of ${kept.player.name}, level ${kept.player.level}.`, choices: [["cancel", "Cancel"], ["replace", "Start the new story"]] }) === "replace";
    if (!save) return true;
    const answer = await G.ask(save.corrupted
      ? { title: "Replace the autosave?", message: "There is an autosave here that can’t be read. The new story takes its place.", choices: [["cancel", "Cancel"], ["replace", "Start the new story"]] }
      : { title: `Keep ${save.playerName}’s story too?`, message: `The autosave holds one story at a time. Now it is ${who(save)}, ${where(save)}. The new story will take its place.`, choices: [["cancel", "Cancel"], ["replace", "Let it go"], ["keep", "Keep a copy and begin"]], primary: "keep" });
    if (answer === "keep") {
      const { payload } = await api("/api/session/load?slot=autosave");
      await api("/api/session/save", { method: "POST", body: JSON.stringify({ slot: window.BriarwatchSession.freeSlot(payload.state, info?.saves), state: payload.state }) });
    }
    return answer !== "cancel";
  }
  async function begin() {
    if (starting || G.busy) return;
    try { if (!await makeRoom()) return; } catch (error) { G.toast(`No copy could be kept, so nothing was changed. ${error.message}`, "bad"); return; }
    const setup = { name: heroName(), classId: hero.classId, backgroundId: hero.backgroundId, difficulty: hero.difficulty, abilities: hero.abilities };
    if (await start("/api/session/new", { setup }, "starting a new story") && (offline || !G.browserKeeps)) G.session.played("autosave"); // Continue means this story now
  }
  async function start(path, body, label) {
    starting = true; draw(); G.announce("Opening your story.");
    try {
      const opened = await G.session.replace(async () => {
        const { response, payload } = await api(path, { method: "POST", body: JSON.stringify(body) }).catch((error) => { throw error instanceof TypeError ? new Error("The game isn’t answering, so your story has not begun. Your hero is still here: try again in a moment.") : error; });
        if (!response.ok) throw new Error(payload.error || "Your story could not be opened. Try again.");
        return payload;
      }, { label });
      if (opened) hero = null; // the next hero starts from a fresh suggestion
      return opened;
    } finally { starting = false; draw(); }
  }

  // ---------------------------------------------------------------- the single-file edition: backups and practice heroes
  let practiceLevel = "5", practicePlace = "town", othersOpen = false;
  function pickBackup() {
    const input = h("input", { type: "file", accept: ".json,application/json" });
    input.addEventListener("change", async () => {
      const file = input.files[0]; if (!file) return;
      try {
        if (file.size > 1024 * 1024) throw new Error("That file is too big to be a Briarwatch backup.");
        const payload = offline.importText(await file.text());
        if (await G.session.replace(async () => payload, { label: "opening a backup" })) G.toast("Backup opened. Your other saved games are untouched.", "good");
      } catch (error) { G.toast(error.message, "bad"); }
    });
    input.click();
  }
  function otherStarts() {
    if (!offline) return null;
    return h("div.more#setupOfflineTools", h("button.link", { key: "others", aria: { expanded: othersOpen }, onclick: () => { othersOpen = !othersOpen; draw(); } }, "Other ways to start"),
      othersOpen ? h("div.details",
        h("section", h("h2.leaf-label", "Open a backup"), h("p", "Carry on with a game you saved to a file."), button("Choose the file", pickBackup)),
        h("section", h("h2.leaf-label", "Start further in"),
          h("p", `A practice ${chosen().name.toLowerCase()} with 400 gold and supplies, to try a later part of the story. Practice heroes are kept apart from your real saves. A chapter that needs a higher level raises the hero to it.`),
          h("div.practice", h("label.field", "Level", h("select#practiceLevel", { value: practiceLevel, onchange: (e) => { practiceLevel = e.target.value; } }, Array.from({ length: 10 }, (_, i) => h("option", { value: String(i + 1) }, String(i + 1))))),
            h("label.field", "Where", h("select#practicePlace", { value: practicePlace, onchange: (e) => { practicePlace = e.target.value; } }, h("option", { value: "town" }, "In town"), offline.scenarios.map((s) => h("option", { value: s.id }, `${s.name}, from level ${s.level}`)))),
            button("Start practising", () => void start("/api/test/start", { classId: hero.classId, level: Number(practiceLevel), questId: practicePlace }, "switching to a practice hero"), { id: "startPracticeBtn" }))),
        h("p.soft.small", `Playtest ${offline.build.version}, build ${String(offline.build.sourceSha256 || "").slice(0, 12)}. `, h("a", { href: "https://github.com/curtistankiatming/AI-DnD-GM/issues/new?template=playtest.yml", target: "_blank", rel: "noopener noreferrer" }, "Report a problem"))) : null);
  }

  // ---------------------------------------------------------------- the shelf
  function saveRow(save) {
    const name = save.corrupted ? savedAs(save) : who(save), kept = `${savedAs(save)}, ${when(save.savedAt, { exact: true })}`;
    return h("li.save.cut", { key: "save-" + save.slot, data: { saveSlot: save.slot, row: "save-" + save.slot } },
      h("span.crest", { aria: { hidden: true } }, save.corrupted ? "?" : save.classId ? icon(I.classIcon(save.classId)) : String(save.level)),
      h("div.save-words", h("strong", name), h("span", save.corrupted ? "This file can’t be read. It stays here until you delete it." : where(save)), save.corrupted ? null : h("span.soft", kept)),
      h("div.save-actions", save.corrupted ? null : button("Load", () => void loadGame(save.slot), { key: "load", aria: { label: `Load ${name}, ${kept}` } }),
        button("Delete", async () => { if (await deleteGame(save.slot)) byId("heroTitle")?.focus({ preventScroll: true }); }, { key: "delete", cls: "btn-quiet", aria: { label: `Delete ${name}, ${kept}` } })));
  }
  function savesPage() {
    const all = (info?.saves || []).slice().sort((a, b) => Boolean(a.corrupted) - Boolean(b.corrupted)), real = all.filter((s) => !practice(s)), tries = all.filter(practice);
    return [
      sidePicture(null, h("p.poster-book", "Roads Beyond the Bell"), h("p", "Every story you have begun, newest first.")),
      h("main#savesPage.leaf-page", { key: "savesPage" },
        backLink(),
        h("header.leaf-head", h("h1#heroTitle", { tabindex: "-1" }, "Your saved games")),
        all.length ? null : h("p.empty", "Nothing is saved here now."),
        h("ul#homeSaveList.saves", real.map(saveRow)),
        tries.length ? [h("h2.leaf-label", "Practice heroes"), h("ul.saves", tries.map(saveRow))] : null,
        offline ? button("Open a backup file", pickBackup) : null)
    ];
  }

  // ---------------------------------------------------------------- turning the pages
  const sidePicture = (over, ...words) => h("aside.leaf-poster.on-dark", { key: "leaf-poster", aria: { label: leaf === "hero" ? "Your hero so far" : "Roads Beyond the Bell" } }, pictureNode("leafArt", "leaf-art"), over, h("div.leaf-words", words));
  const backLink = () => h("button.btn.btn-quiet.leaf-back", { id: G.state ? "returnToGameBtn" : "backToCoverBtn", onclick: G.state ? close : () => turnTo("cover") }, G.state ? `Back to ${G.state.player.name}’s story` : "Back to the cover");

  function draw() {
    if (root.hidden) return;
    root.dataset.leaf = leaf;
    patch(root, leaf === "hero" ? heroPage() : leaf === "saves" ? savesPage() : cover());
    picture();
  }
  function turnTo(next) {
    if (root.hidden) scrolled = window.scrollY;
    if (next === "hero" && !G.catalog) next = "cover";
    leaf = next; root.hidden = false; document.body.classList.remove("in-combat"); // the game puts it back when it is drawn again
    G.paintPlace(BELL); draw();
    window.scrollTo(0, 0); byId(leaf === "cover" ? "setupTitle" : "heroTitle").focus({ preventScroll: true });
    if (next === "saves" || G.state) void refreshSaves();
  }
  function close() {
    root.hidden = true; patch(root); G.render(); window.scrollTo(0, scrolled);
  }

  document.addEventListener("briarwatch:saves", (event) => { if (G.catalog) info = event.detail; draw(); });
  document.addEventListener("briarwatch:busy", () => { if (!info) draw(); });
  document.addEventListener("briarwatch:ai", draw);
  document.addEventListener("briarwatch:opened", () => { leaf = "cover"; patch(root); });
  window.addEventListener("resize", () => { if (!root.hidden) requestAnimationFrame(picture); });
  document.fonts?.load('600 1em "Grenze Gotisch"').then(() => { if (!root.hidden) picture(); }, () => {}); // the words change size when their typeface arrives
  // The bell rings once, when the book is first opened.
  window.setTimeout(() => { rung = true; byId("cover")?.classList.remove("is-ringing"); }, 5000);

  window.BriarwatchTitle = {
    ready() { phase = "ready"; draw(); },
    failed(message) { console.warn(message); phase = "failed"; draw(); },
    open: () => turnTo("cover"),
    create: () => turnTo("hero")
  };
  draw();
})();
