"use strict";
/* The story screen: the page you are reading, the dice that decided it, and what you can do next.
 * During a fight combat.js draws here instead. */
(function () {
  const G = window.Game, P = window.BriarwatchPassage, I = window.BriarwatchIcons;
  const root = byId("workspace-adventure");
  let earlierOpen = false, rolled = "", shown = "", mode = "action";
  let boxOpen = null; // null: open when the AI game master is there to answer; true or false once the player chose

  // ---------------------------------------------------------------- the dice
  // A cut-paper d20: six flat faces around the one that landed up.
  function d20(value, { spare = false } = {}) {
    const pts = [[50, 2], [93, 26], [93, 74], [50, 98], [7, 74], [7, 26]], up = [[50, 24], [76, 68], [24, 68]];
    const face = (a, cls) => svgNode("polygon", { points: a.map((p) => p.join(",")).join(" "), class: cls });
    return h("span.die", { class: spare ? "is-spare" : "" },
      svgNode("svg", { viewBox: "0 0 100 100", "aria-hidden": "true", focusable: "false" }, face(pts, "die-back"), face([pts[0], up[0], up[1], pts[1]], "die-a"), face([pts[5], pts[0], up[0], up[2]], "die-b"), face([pts[1], up[1], pts[2]], "die-b"), face([pts[4], pts[5], up[2]], "die-a"), face([pts[2], pts[3], up[1]], "die-a"), face([pts[3], pts[4], up[2]], "die-b"), face([pts[3], up[1], up[2]], "die-c"), face(up, "die-up")),
      h("span.die-number", { aria: { hidden: true } }, String(value)));
  }
  // The bell's ring, in miniature: it spreads from the die when the roll is a success.
  function ringOut(cls = "die-ring") {
    const arcs = []; for (let i = 0; i < 3; i++) { const r = 30 + i * 9; arcs.push(svgNode("circle", { cx: 50, cy: 50, r, fill: "none", "stroke-width": 1.8 - i * .35, "stroke-dasharray": `${8 + i * 5} ${5 + i * 2} ${3 + i * 2} ${7 + i}` })); }
    return svgNode("svg", { class: cls, viewBox: "0 0 100 100", "aria-hidden": "true", focusable: "false" }, arcs);
  }
  const verb = (r) => (r.attack ? `${r.hero ? "You attack" : r.actor + " attacks"}` : `${r.hero ? "You rolled" : r.who + " rolled"} ${r.what}`);
  function rollStrip(r) {
    const sum = `${r.natural} ${r.bonus < 0 ? "−" : "+"} ${Math.abs(r.bonus)} = ${r.total}`;
    return h("div.roll.roll-chip", { data: { tone: r.tone, ok: r.ok || undefined } },
      h("span.roll-dice", r.ok && r.tone === "good" ? ringOut() : null, d20(r.natural), r.spare.map((n) => d20(n, { spare: true }))),
      h("span.roll-words", h("strong.roll-who", verb(r)), h("span.roll-sum", sum, r.needs !== null ? h("span.soft", `, needed ${r.needs}`) : null), r.spare.length ? h("span.soft.small", r.mode === "disadvantage" ? "Two dice, the worse one counts" : "Two dice, the better one counts") : null),
      h("strong.roll-outcome", r.word));
  }

  // ---------------------------------------------------------------- one page of the story
  // A fight ends in one strip: how it went, what it brought, and who needs care.
  function fightEnd(f, home) { // home: back in town, where "What's next?" says who should rest
    const chip = (picture, words, tone = "") => h("li.chip", { data: { tone: tone || undefined } }, icon(picture), words);
    const got = [f.xp ? chip("upgrade", `${number(f.xp)} XP`, "good") : null, f.gold ? chip("two-coins", f.gold > 0 ? `${number(f.gold)} gold` : `${number(-f.gold)} gold lost`, f.gold > 0 ? "good" : "warn") : null,
      f.loot.map((x) => chip(I.item({ name: x.name }), [x.count > 1 ? `${x.count} × ` : "", h("span", { data: { rarity: x.rarity || undefined } }, x.name), x.rarity && x.rarity !== "common" ? h("span.soft", ` ${x.rarity}`) : null], "good"))].flat().filter(Boolean);
    return h("section.outcome#fightOutcome", { data: { won: f.won }, aria: { label: f.title } }, f.won ? ringOut("peal") : null,
      h("h2", f.title), f.name ? h("p.fight-name", f.name.replace(/^Bounty: /, "")) : null,
      got.length ? h("ul.chips", { aria: { label: "What it brought" } }, got) : null,
      f.hurt.length && !home ? h("p.fight-hurt", icon("healing"), h("span", `Badly hurt: ${f.hurt.join(", ")}.`)) : null);
  }
  const NOTE_HIDE = new Set(["party"]); // "Maren is best placed for this": the roll already says who.
  const lineNode = (l) => l.narration ? h("p.story-line", l.narration) : h("p.story-line.is-speech", h("strong.story-speaker", { data: { speaker: l.speakerId || undefined } }, l.speaker), " ", h("span", l.text));
  function pageNode(page, { now = false } = {}) {
    const notes = page.notes.filter((n) => !(NOTE_HIDE.has(n.type) && page.rolls.length));
    return [
      page.fight ? fightEnd(page.fight, now && Boolean(G.view.world?.town)) : null,
      page.did ? h("p.did", { id: now ? "storyDid" : undefined }, h("span.soft", page.mode === "question" ? "You asked " : page.mode === "dialogue" ? "You said " : page.mode === "fight" ? "" : page.mode === "action" ? "You wrote " : "You chose "), h("span", page.did)) : null,
      page.rolls.length ? h("div.rolls", { id: now ? "storyChips" : undefined }, page.rolls.map(rollStrip)) : null,
      h("div.prose", { id: now ? "storyProse" : undefined }, page.lines.map(lineNode)),
      notes.length ? h("ul.gains", { aria: { label: "What changed" } }, notes.map((n) => h("li.chip", { data: { tone: n.tone } }, icon(I.event(n.type)), n.text))) : null,
      page.aside ? page.aside.map((t) => h("p.soft.small.page-aside", t)) : null
    ];
  }
  function earlier() {
    const old = G.pages.slice(0, -1);
    if (!old.length) return null;
    return h("div.earlier", { key: "earlier" },
      h("button.link#earlierBtn", { aria: { expanded: earlierOpen }, onclick: () => { earlierOpen = !earlierOpen; const from = document.documentElement.scrollHeight - window.scrollY; G.render(); if (earlierOpen) window.scrollTo(0, document.documentElement.scrollHeight - from); } }, earlierOpen ? "Hide the earlier pages" : `Read back (${plural(old.length, "page")})`),
      earlierOpen ? h("div.earlier-pages#chatTranscript", old.map((p, i) => h("article.page-old", { key: "old-" + p.id }, i === 0 || old[i - 1].scene !== p.scene ? h("h3.page-place", p.title) : null, pageNode(p)))) : null);
  }

  // ---------------------------------------------------------------- choices
  function odds(check) {
    const p = check.probability, tone = p >= 75 ? "good" : p < 50 ? "bad" : "";
    return h("span.odds.odds-badge", { data: { tone } }, ring(p / 100, { size: 52, width: 5, tone }), h("span", `${p}`, h("small", "%")), srOnly(" chance."));
  }
  function whoRolls(check) {
    const you = check.actorId === "player";
    const parts = [`${you ? "You roll" : firstName(check.actor) + " rolls"} ${check.skill} ${signed(check.bonus)}, needs ${check.dc}`];
    if (check.helper) parts.push(`${firstName(check.helper)} helps: two dice, the better counts`);
    else if (check.mode === "advantage") parts.push("two dice, the better counts");
    else if (check.mode === "disadvantage") parts.push("two dice, the worse counts");
    if (check.hero && !you) parts.push(`you would have ${check.hero.probability}%`);
    return parts.join(" · ");
  }
  function choiceNode(c) {
    if (c.completed) return h("li.choice-done", { key: "choice-" + c.id }, h("button", { disabled: true, data: { choiceId: c.id } }, icon("check-mark"), h("span", c.label), srOnly(" (done)")));
    const what = c.locked ? h("span.choice-mark", icon("padlock")) : c.check ? odds(c.check) : h("span.choice-mark", icon(I.choice(c)));
    return h("li", { key: "choice-" + c.id }, h("button.choice", { disabled: c.locked, data: { choiceId: c.id }, onclick: () => void G.send({ type: "story-choice", choiceId: c.id }, { did: c.label }) },
      what, h("span.choice-words", h("strong", c.label), c.description ? h("span", c.description) : null,
        c.locked || c.check ? h("span.choice-meta", c.locked ? c.lockedReason : whoRolls(c.check)) : null)));
  }
  function rollerLine() {
    const scene = G.view.scene, on = Boolean(scene.heroRolls);
    if (!scene.companionsCanRoll || !scene.choices.some((c) => c.check && !c.completed && !c.locked)) return null;
    const set = (id) => () => void G.send({ type: "check-roller", roller: id }, { quiet: true });
    return h("p.roller", on ? "You roll every check yourself. " : "Whoever is best at a check rolls it. ", h("button.link", { key: "roller", data: { roller: on ? "best" : "hero" }, onclick: set(on ? "best" : "hero") }, on ? "Let the best person roll" : "I'd rather roll every check myself"));
  }
  function restLine() {
    const v = G.view, tired = G.partyMembers().some((a) => a.hp < a.maxHp) || Object.values(v.player.resources || {}).some((r) => r.refresh === "short" && r.current < r.max);
    if (!v.scene.canShortRest || !tired) return null;
    return h("button.btn#shortRestBtn", { onclick: () => void G.send({ type: "short-rest" }) }, icon("campfire"), "Take a short rest");
  }
  function choices() {
    const v = G.view, side = sideStory();
    if (side) return side;
    const all = v.scene.choices, open = all.filter((c) => !c.completed), done = all.filter((c) => c.completed);
    if (!all.length) {
      if (v.world?.town) return null;
      return h("p.empty", { key: "no-choices" }, window.BriarwatchSession.emptyChoices(v));
    }
    return h("section.choices#choicePanel", { aria: { labelledby: "choiceTitle" }, data: { row: "choices" } },
      h("h2#choiceTitle", v.scene.ending || v.scene.defeat ? "What now?" : "What do you do?"),
      firstTime(),
      h("ul#storyChoices", open.map(choiceNode), done.map(choiceNode)),
      rollerLine());
  }
  // What is always possible here, whatever the page says.
  function asides() {
    const town = G.view.world?.town, rest = restLine();
    // The row stays when it is empty: what a short rest did is said here, where it was asked for, and not over the story.
    return h("div.line-up.asides", { key: "asides", data: { row: "asides" } }, rest, town ? button([icon("village"), `See ${town.name}`], () => G.go("prepare", { top: true })) : null);
  }
  // The two short tales that run beside the main story (src/courier-scene.js, src/road-story.js).
  function sideStory() {
    const c = G.view.chat || {}, road = c.road, courier = c.courier;
    if (road?.present || (road?.active && road.options?.length)) return sideNode("roadScenario", road.title, road.known, road.options || [], "road:");
    if (courier?.active && c.courierAvailable && c.courierOptions?.length) return sideNode("chatScenario", "The courier", courier.facts, c.courierOptions, "courier:");
    return null;
  }
  // A side story offers its steps the way the main story does: what it is, the chance, and who rolls.
  function sideNode(id, title, known, options, kind) {
    return h("section.choices", { id, aria: { label: title } }, h("h2", title), (known || []).slice(-3).map((f) => h("p.soft", f)),
      h("ul", options.map((o) => h("li", { key: `${id}-${o.id}` }, h("button.choice", { onclick: () => chat(kind + o.id, { pressed: true, mode: "action", did: o.label }) },
        o.check ? odds(o.check) : h("span.choice-mark", icon(I.choice(o))), h("span.choice-words", h("strong", o.label), o.about ? h("span", o.about) : null, o.check ? h("span.choice-meta", whoRolls(o.check)) : null))))),
      h("button.link", { onclick: () => chat("/pause", { did: "Set this tale aside" }) }, "Set this tale aside for now"));
  }
  // Said once, next to the thing it explains.
  const HINT = "briarwatch.howToPlay.v1";
  // The first roll shows what the tip tells, so the tip is not on the page that answers it, nor on any after it.
  document.addEventListener("briarwatch:payload", ({ detail }) => { if ((detail.events || []).some((e) => e.type === "roll" && e.roll?.checkName) && store.get(HINT) !== "seen") store.set(HINT, "seen"); });
  function firstTime() {
    if (store.get(HINT) === "seen" || !G.view.scene.choices.some((c) => c.check)) return null;
    return h("div.hint#howToPlay", h("p", "Pick what your hero does. The ring shows the chance that it works; a twenty-sided die decides. A choice that goes wrong still moves the story on."), h("button.btn.btn-small", { onclick: () => { store.set(HINT, "seen"); G.render(); } }, "Got it"));
  }

  // ---------------------------------------------------------------- an idea of your own, before the dice
  function pending() {
    const c = G.view.chat || {}, p = c.pendingPreview;
    if (G.view.pendingIntent) return h("section.stake#intentPanel", { aria: { label: "Confirm" } }, h("h3", "Is this what you mean to do?"), h("p", G.view.pendingIntent.label), h("div.line-up", button("Yes, do it", () => void G.send({ type: "confirm-intent" }, { did: G.view.pendingIntent.label }), { cls: "is-lit" }), button("No, something else", () => void G.send({ type: "cancel-intent" }))));
    if (!c.pending) return null;
    const label = p?.intent || c.pending.label, yes = () => chat("", { confirm: true, did: label }), no = () => chat("", { cancel: true, did: "Think again" });
    const listed = !p && G.view.scene.choices.find((x) => x.label === c.pending.label); // one of the page's own choices, typed out
    if (!p) return h("section.stake#chatPending", { tabindex: "-1", aria: { label: "Confirm" } },
      h("div.stake-head", listed?.check ? odds(listed.check) : h("span.choice-mark", icon(I.choice({ label }))), h("div", h("h3", label), listed?.description ? h("p", listed.description) : null, listed?.check ? h("p.soft", whoRolls(listed.check)) : null)),
      h("p.soft.small", "Is this what you mean? Nothing has been rolled or spent yet."), h("div.line-up", button("Yes, do it", yes, { cls: "is-lit" }), button("No, something else", no)));
    const plain = (x) => (x && x !== "nothing beyond the story" ? x : "");
    return h("section.stake#chatPending", { tabindex: "-1", aria: { label: "Your idea" } },
      h("div.stake-head", p.check ? odds({ probability: p.check.chance }) : h("span.choice-mark", icon("pointing")), h("div", h("h3", p.intent),
        h("p.soft", p.check ? `${p.check.actorId === "player" ? "You roll" : firstName(p.check.actor) + " rolls"} ${p.check.name} ${signed(p.check.bonus)}, needs ${p.check.dc}${p.check.mode === "advantage" ? " · two dice, the better counts" : p.check.mode === "disadvantage" ? " · two dice, the worse counts" : ""}` : "No roll needed. This simply works."))),
      h("dl.stake-sides", h("div", h("dt", p.check ? "If it works" : "What happens"), h("dd", p.success, plain(p.reward) ? ` You gain ${p.reward}.` : "")),
        p.check ? h("div", h("dt", "If it fails"), h("dd", p.failure, plain(p.risk) ? ` You risk ${p.risk}.` : "")) : null),
      (p.notes || []).map((n) => h("p.soft.small", n)),
      h("div.line-up", button(p.check ? "Roll the dice" : "Yes, do it", yes, { cls: "is-lit" }), button("No, something else", no), h("span.soft.small", "Nothing has been rolled or spent yet.")));
  }

  // ---------------------------------------------------------------- the message box
  const gm = () => window.BriarwatchGM?.status?.() || { known: false, on: false };
  const PROMPTS = { action: "What do you do?", dialogue: "What do you say?", question: "Ask the game master a question" };
  function composer() {
    const ai = gm().on, fight = Boolean(G.view.combat?.active), draft = byId("actionInput")?.value || "", open = boxOpen ?? (Boolean(draft) || (ai && !fight));
    const fold = (to) => () => { boxOpen = to; G.render(); byId(to ? "actionInput" : "openComposerBtn")?.focus({ preventScroll: !to }); };
    if (!open) return h("div.composer.is-folded#adventureComposer", { data: { row: "composer" } },
      button([icon("talk"), draft ? "Go on with your message" : fight ? "Say or ask something" : "Type a message"], fold(true), { cls: "btn-quiet", key: "openComposerBtn", id: "openComposerBtn" }),
      draft ? h("textarea#actionInput", { hidden: true, value: draft, aria: { label: "Your message" } }) : null);
    const pick = (id) => () => { mode = id; G.render(); byId("actionInput").focus(); };
    return h("div.composer#adventureComposer", { data: { row: "composer" }, onkeydown: (e) => { if (e.key === "Escape") { e.preventDefault(); fold(false)(); } } },
      h("form.message#actionForm", { onsubmit: (e) => { e.preventDefault(); const box = byId("actionInput"), text = box.value.trim(); if (!text || busy || !state) return; box.value = ""; fit(box); void chat(text, { mode }).then((p) => { if (!ai && boxOpen && p?.result?.ok && !p.narration?.receipt) { boxOpen = null; G.render(); } }); } }, // an answer stays with the box; a move turns the page and folds it
        h("div.message-top", h("div.switch#messageModes", { role: "radiogroup", aria: { label: "What kind of message" }, onkeydown: modeKeys }, [["action", "Do"], ["dialogue", "Say"], ["question", "Ask"]].map(([id, label]) => h(`button#mode-${id}`, { role: "radio", aria: { checked: mode === id }, tabindex: mode === id ? "0" : "-1", title: window.BriarwatchView.mode(id).help, onclick: pick(id) }, label))),
          button("Close", fold(false), { cls: "btn-quiet", key: "closeComposerBtn", id: "closeComposerBtn", aria: { label: "Close the message box" } })),
        h("div.message-row", h("textarea#actionInput", { rows: "1", maxlength: "2000", value: draft, placeholder: PROMPTS[mode], aria: { label: "Your message" }, oninput: (e) => fit(e.target), onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } } }),
          (() => { const b = h("button.btn.is-lit#actionSubmitBtn", "Send"); b.type = "submit"; return b; })())),
      ai ? null : h("p.soft.small", window.BriarwatchOffline ? "Questions and simple orders work here, such as “buy 2 healing potions”." : ["Without the AI game master, this box takes questions and simple orders such as “buy 2 healing potions”. ", h("button.link", { onclick: () => window.BriarwatchGM?.openSetup() }, "Turn on the AI game master"), " to try anything you can think of."]));
  }
  function modeKeys(event) {
    const items = [...event.currentTarget.children], i = items.indexOf(document.activeElement), n = window.BriarwatchView.nextIndex(event.key, i, items.length);
    if (i < 0 || n === null) return; event.preventDefault(); items[n].click(); byId("messageModes").children[n].focus();
  }
  function fit(box) { box.style.height = "auto"; box.style.height = Math.min(168, box.scrollHeight + 4) + "px"; }

  // Sends typed words, or one of the listed answers of a side tale, to the game master.
  async function chat(text, extra = {}) {
    if (!state || busy) return null;
    const { did = text, ...rest } = extra, kind = rest.mode || (extra.confirm || extra.cancel ? "action" : mode);
    setBusy(true, "model");
    try {
      const request = { mode: kind, text, requestId: globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2), ...rest };
      const { payload } = await api("/api/chat", { method: "POST", body: JSON.stringify({ state, request }) });
      if (!extra.confirm && !extra.cancel && !extra.did) G.answerAt("composer", text);
      const ok = G.ingest(payload, { did: did.replace(/^\/\w+ ?/, ""), mode: kind });
      if (!ok && !extra.confirm) giveBack(text);
      else if (ok && payload.result?.responseType?.adjusted) toast("The game master only answered. Nothing in the game changed.", "neutral");
      return payload;
    } catch (error) { if (!extra.confirm) giveBack(text); toast(error.message, "warn"); return null; }
    finally { setBusy(false); G.render(); }
  }
  // A message that was not taken goes back into the box, opened again if need be.
  function giveBack(text) {
    if (!text || /^(\/|road:|courier:)/.test(text)) return;
    if (!byId("actionInput")) { boxOpen = true; G.render(); }
    const box = byId("actionInput"); if (box && !box.value) { box.value = text; fit(box); }
  }
  window.BriarwatchChat = { send: chat, adventure: (wish = "") => chat(("/adventure " + wish).trim(), { did: "Ask for a new adventure" }), trial: () => chat("/trial", { did: "Begin your trial" }) };

  // ---------------------------------------------------------------- waiting for the game master
  let clock = null, began = 0;
  const wait = h("div.writing#waitNotice", { role: "status", hidden: true }); document.body.append(wait);
  document.addEventListener("briarwatch:busy", (event) => {
    window.clearInterval(clock); clock = null; wait.hidden = true;
    if (!event.detail.busy || event.detail.mode !== "model") return;
    began = Date.now();
    clock = window.setInterval(() => {
      const s = Math.floor((Date.now() - began) / 1000); if (Date.now() - began < 900) return;
      wait.hidden = false;
      patch(wait, icon("quill-ink"), h("span", `The game master is writing · ${s}s`, s >= 20 ? h("small", " A model on this computer can take minutes. Nothing is sent twice.") : null),
        window.BriarwatchOffline ? null : button("Stop waiting", async () => { try { await api("/api/ai/cancel", { method: "POST", body: "{}" }); } catch (e) { toast(e.message, "warn"); } }, { cls: "btn-small", title: "This does not undo a move that has already happened." }));
    }, 300);
  });

  // ---------------------------------------------------------------- after a move
  function levelUp(page) {
    const n = G.waitingChoices(), up = page?.level?.to === G.view.player.level ? page.level : null;
    if (!n && !up) return null;
    const learned = up?.skills?.length ? `You learned ${up.skills.length > 1 ? `${up.skills.slice(0, -1).join(", ")} and ${up.skills.at(-1)}` : up.skills[0]}. ` : "";
    return h("div.callout#levelCallout", { key: "level" }, icon("upgrade"), h("div", h("strong", up ? `You reached level ${up.to}. ` : `Level ${G.view.player.level}. `), learned, n === 1 ? "There is something new for your hero to choose." : n ? `There are ${n} new things for your hero to choose.` : learned ? "" : "The whole party is stronger."),
      button(n ? "Choose now" : "See what is new", () => G.go("party", { part: "growth", top: true }), { cls: `${n ? "is-lit " : ""}btn-small` }));
  }
  // The first page of a new scene, told by the storyteller.
  const opens = (page) => { if (page.fight || page.source === "save-recap") return false; const before = G.pages[G.pages.indexOf(page) - 1]; return !page.rolls.length && page.mode !== "question" && Boolean(page.lines[0]?.narration?.length > 60) && (!before || before.scene !== page.scene); };
  function draw() {
    const v = G.view;
    if (v.combat?.active && window.BriarwatchCombat) { window.BriarwatchCombat.draw(root, { composer }); watchChoices(); return; }
    // A new page folds the earlier ones away, or it would start far below what was being read.
    if (G.page && G.page.id !== shown) { if (shown) earlierOpen = false; shown = G.page.id; }
    const page = G.page || { rolls: [], notes: [], lines: [{ narration: v.scene.opening }], did: "", id: "none" };
    patch(root,
      earlier(),
      h("article.page-now#narrationCard", { tabindex: "-1", aria: { label: "The story" }, class: `${page.rolls.length && rolled !== page.id && !G.still.matches ? "is-rolling" : ""} ${opens(page) ? "is-opening" : ""}` }, pageNode(page, { now: true }), page.source === "deterministic-fallback" ? h("p.soft.small", "The AI game master did not answer, so this page is told in the game's own words.") : null),
      levelUp(page), pending(), choices(),
      v.world?.town ? window.BriarwatchBoard.next() : null, asides(),
      composer());
    if (page.rolls.length && rolled !== page.id) throwDice(page);
    watchChoices();
  }
  // The die tumbles, lands, and then the page is told. The words are in the page all along for screen readers.
  function throwDice(page) {
    rolled = page.id; const card = byId("narrationCard");
    if (G.still.matches || !page.did) { card.classList.remove("is-rolling"); return; }
    const faces = [...card.querySelectorAll(".die-number")], ends = faces.map((f) => f.textContent), start = performance.now();
    const spin = (now) => {
      if (now - start > 620 || !card.isConnected) { faces.forEach((f, i) => { f.textContent = ends[i]; }); card.classList.remove("is-rolling"); card.classList.add("has-landed"); window.setTimeout(() => card.classList.remove("has-landed"), 1200); return; }
      faces.forEach((f) => { f.textContent = String(1 + Math.floor(Math.random() * 20)); }); window.setTimeout(() => requestAnimationFrame(spin), 55);
    };
    requestAnimationFrame(spin);
  }
  // Bring the new page into view: a new place starts at its picture, the same place at the new words.
  function land({ moved, started } = {}) {
    if (started || G.view.combat?.active) { window.scrollTo(0, 0); byId("combatPanel")?.focus({ preventScroll: true }); return; }
    const card = byId("narrationCard"); if (!card) return;
    const top = card.getBoundingClientRect().top + window.scrollY - (G.phone.matches ? 60 : 86);
    window.scrollTo(0, moved ? 0 : Math.max(0, top));
    card.focus({ preventScroll: true });
    const page = G.page; if (page) announce([...page.rolls.map((r) => `${verb(r)}: ${r.word}.`), ...page.lines.slice(0, 2).map((l) => l.narration || `${l.speaker}: ${l.text}`)].join(" ").slice(0, 400));
  }
  // When the choices are further down than the screen shows, a marker says so and takes you there.
  const pointer = h("button.btn.is-lit.to-choices#toChoices", { hidden: true, onclick: () => { byId("choicePanel")?.scrollIntoView({ block: "start", behavior: G.still.matches ? "auto" : "smooth" }); byId("storyChoices")?.querySelector("button:not(:disabled)")?.focus({ preventScroll: true }); } });
  document.body.append(pointer);
  function watchChoices() {
    const panel = byId("choicePanel"), show = Boolean(panel && G.current === "adventure" && byId("setupOverlay").hidden && panel.getBoundingClientRect().top > window.innerHeight - 110);
    if (show) patch(pointer, `What do you do? ${plural(G.view.scene.choices.filter((c) => !c.completed && !c.locked).length, "choice")} below`);
    pointer.hidden = !show;
  }
  window.addEventListener("scroll", () => requestAnimationFrame(watchChoices), { passive: true });
  window.addEventListener("resize", () => requestAnimationFrame(watchChoices));
  document.addEventListener("briarwatch:drawn", watchChoices);
  document.addEventListener("briarwatch:opened", () => { earlierOpen = false; boxOpen = null; mode = "action"; rolled = ""; shown = ""; });
  document.addEventListener("briarwatch:ai", () => { if (state && view) G.render(); });

  G.screen("adventure", { draw, land });
  window.BriarwatchStory = { rollStrip, d20, pageNode, odds, choiceMark: (name) => h("span.choice-mark", icon(name)) };
})();
