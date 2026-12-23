"use strict";
/* The journal: the party's own book. What has happened, what you chose and what came of it, what you have learned,
 * who you have met, what is still open, and your own notes. Everything here is read from the game; only notes are written.
 * One part of the book is open at a time, and a part appears once there is something in it. */
(function () {
  const G = window.Game, P = window.BriarwatchPassage;
  const root = byId("workspace-journal");
  const PARTS = [["story", "Story"], ["choices", "Choices"], ["known", "Clues"], ["people", "People"], ["quests", "Quests"], ["notes", "Notes"]];
  const NOTES = 12, NOTE_LENGTH = 400; // the most the rules keep (src/journal.js)
  let part = "story";
  let find = "";       // the words looked for in this part
  let leaf = -1;       // which of the last pages lies open; -1 while the pages are closed
  let turned = new Set(); // what the player opened or closed by hand

  const redraw = () => draw(root);
  const sentence = (t) => { const s = String(t || "").trim(); return s && !/[.!?”"]$/.test(s) ? s + "." : s; };
  const title = (t) => String(t || "").replace(/\s+—\s+/g, ": ");
  const book = () => G.view.journal || {};
  const prose = (lines) => window.BriarwatchStory.pageNode({ did: "", rolls: [], notes: [], lines });
  const isOpen = (id, open = false) => turned.has(id) !== open;
  const turn = (id) => { if (!turned.delete(id)) turned.add(id); redraw(); };
  const soft = (text) => h("p.soft", text);
  const invite = (text) => h("p.empty", text);

  // ---------------------------------------------------------------- reading the record
  // The books, for the headings of a long journal. The rest of a chapter comes from the game.
  const BOOKS = { 1: "Book One, The Bell Beneath Briarwatch", 2: "Book Two, The Council of Small Voices", 3: "Book Three, The Names in the Bronze", 4: "Book Four, The Long Tally", own: "Your own adventures" };
  const FIRST = new Set(["bell", "road", "marsh", "bridge", "archive", "signal", "summit", "breach", "beacon", "trial", "aftermath"]);
  const bookOf = (id) => (/^b(\d)-/.exec(id) || [])[1] || (id.startsWith("ai-") ? "own" : FIRST.has(id) ? "1" : "2");
  const HOW = { peaceful: "Settled without a fight.", objective: "Done in the thick of a fight.", force: "Won by force.", costly: "Won, at a cost." };

  // What came of a decision arrives as story lines, some of them meant only for certain parties and earlier choices.
  function applies(when) {
    if (!when) return true;
    const flags = G.state.story?.flags || {}, here = (id) => G.view.party.some((m) => m.id === id);
    const rule = { is: () => true, flag: (f) => (when.is === undefined ? Boolean(flags[f]) : flags[f] === when.is), notFlag: (f) => !flags[f], anyFlag: (all) => all.some((f) => flags[f]), noneFlag: (all) => !all.some((f) => flags[f]), party: here, absent: (id) => !here(id) };
    return Object.entries(when).every(([k, x]) => rule[k]?.(x));
  }
  const companion = (id) => (book().relationships || []).find((r) => r.id === "companion:" + id)?.title;
  function lineOf(raw) {
    if (!applies(raw.when)) return null;
    if (raw.oneOf) { for (const other of raw.oneOf) { const line = lineOf(other); if (line) return line; } return null; }
    if (!raw.say) return { narration: raw.narrate || raw.text || "" };
    if (!/^[a-z]/.test(raw.say)) return { speaker: raw.say, text: raw.text };
    const name = companion(raw.say); // a companion who was never there said nothing
    return name ? { speaker: name, speakerId: raw.say, text: raw.text } : null;
  }
  const linesOf = (text) => (Array.isArray(text) ? text.map(lineOf).filter(Boolean) : String(text || "").split(/\n+/).filter((p) => p.trim()).map(P.line));

  // Every finished chapter, first to last, with what was found out, what was decided and how it is told.
  function chapters() {
    const j = book(), facts = new Map((j.facts || []).map((f) => [f.id, f])), songs = new Map((j.telling || []).map((t) => [t.id.replace(/^told:/, ""), t])), own = new Map((G.state.chronicle?.chapters || []).map((c) => [c.id, c]));
    return (G.view.world?.completed || []).map((q) => {
      const written = own.get(q.id), made = (j.facts || []).filter((f) => f.id.startsWith(`decision:${q.id}:`)).map((f) => ({ id: f.id, label: f.title, lines: linesOf(f.text) }));
      if (!made.length && written?.choice) made.push({ id: "own:" + q.id, label: written.choice, lines: linesOf(written.consequence) });
      return { id: q.id, name: title(q.name), book: bookOf(q.id), day: q.quality ? q.day : 0, how: HOW[q.quality] || "", learned: written?.brief || facts.get(`clue:${q.id}-evidence`)?.text || "", choices: made, song: songs.get(q.id) };
    });
  }
  function byBook(list) { const out = new Map(); for (const c of list) { if (!out.has(c.book)) out.set(c.book, []); out.get(c.book).push(c); } return [...out]; }
  const chapterName = (nodeId) => { const id = (/^q-(.+)-[a-z]+$/.exec(nodeId || "") || [])[1]; return id && title((G.view.world.completed || []).concat(G.view.world.quests || []).find((q) => q.id === id)?.name); };

  // ---------------------------------------------------------------- pieces
  // A line that opens in place. Its contents are only made while it is open.
  function fold(id, label, note, inside, { open = false } = {}) {
    const on = isOpen(id, open);
    return h("div.fold", { key: "fold-" + id, data: { fold: id } },
      h("button.fold-head", { key: "head-" + id, aria: { expanded: on }, onclick: () => turn(id) }, h("strong", label), note ? h("span", note) : null),
      on ? h("div.fold-in", inside()) : null);
  }
  // The book you are in lies open, and the one before it while there is little to read. Older books are one line each.
  // Trials and written adventures come after that book, open while they are the latest thing you did.
  function shelves(list, name, noun, inside) {
    let read = 0; const open = [], shut = [], books = byBook(list), fresh = books.length > 1 && books[0][0] === "own";
    if (fresh) books.splice(1, 0, books.shift());
    for (const [id, items] of books) {
      if (read < 3 || (fresh && id === "own")) open.push(h("section", { key: `${name}-${id}` }, h("h3", BOOKS[id]), inside(id, items, !read)));
      else shut.push(fold(`${name}-${id}`, BOOKS[id], plural(items.length, noun), () => inside(id, items, false)));
      read += items.length;
    }
    return [open, shut.length ? h("div.old-books", { key: name + "-shelf" }, shut) : null];
  }
  // The latest few stay in sight; the rest wait under one line.
  function some(list, keep, id, node, more) {
    if (find || list.length <= keep + 2) return list.map(node);
    const on = isOpen(id);
    return [list.slice(0, on ? list.length : keep).map(node), h("li.show-more", { key: "more-" + id }, h("button.btn.btn-small", { key: "more-btn-" + id, aria: { expanded: on }, onclick: () => turn(id) }, on ? "Show fewer" : more(list.length - keep)))];
  }
  const finder = (n) => (n > 12 || find ? h("div.finder", { key: "finder" }, icon("magnifying-glass"), h("input#journalFind", { type: "search", value: find, placeholder: "Find a name or a word", autocomplete: "off", aria: { label: "Find in this part of the journal" }, oninput: (e) => { find = e.target.value; redraw(); } })) : null);
  const has = (...texts) => { const all = texts.flat(Infinity).join(" ").toLowerCase(); return find.toLowerCase().split(/\s+/).every((w) => all.includes(w)); };
  const nothing = () => h("p.empty", { key: "nothing" }, `Nothing here mentions “${find.trim()}”.`);

  // ---------------------------------------------------------------- the story so far
  function lastPages() {
    const pages = G.pages; if (pages.length < 2) return null;
    if (leaf < 0) return h("p", { key: "pages" }, h("button.btn#lastPagesBtn", { onclick: () => { leaf = pages.length - 1; redraw(); } }, icon("open-book"), `Read the last ${pages.length} pages again`));
    const at = Math.min(leaf, pages.length - 1), page = pages[at], go = (to) => () => { if (!pages[to]) return; leaf = to; redraw(); byId("lastPages")?.scrollIntoView({ block: "nearest" }); };
    return h("section.leaves#lastPages", { key: "pages", aria: { label: "The last pages" } },
      h("article.page-old", { key: "leaf" }, h("h3.page-place", page.title), window.BriarwatchStory.pageNode(page)),
      h("div.line-up.leaves-turn", button("Earlier page", go(at - 1), { key: "leaf-back", cls: "btn-small", aria: { disabled: at === 0 } }), button("Next page", go(at + 1), { key: "leaf-on", cls: "btn-small", aria: { disabled: at === pages.length - 1 } }), h("span.soft", { role: "status" }, `Page ${at + 1} of ${pages.length}`), h("button.link.push", { onclick: () => { leaf = -1; redraw(); } }, "Close the pages")));
  }
  function chapterNode(c) {
    return h("li.chapter", { key: "chapter-" + c.id, data: { journalId: "quest:" + c.id } },
      h("h4.page-place", c.name),
      c.day || c.how ? h("p.soft.small", [c.day ? `Day ${number(c.day)}.` : "", c.how].filter(Boolean).join(" ")) : null,
      c.learned ? h("p.told", c.learned) : null,
      c.song?.ballad ? h("p.told", h("b", "The song: "), h("i", c.song.ballad)) : null,
      c.song?.tally ? h("p.told", h("b", "The Long Tally: "), h("i", c.song.tally)) : null,
      c.choices.map((x) => h("p.chose", h("b", "You chose: "), sentence(x.label), " ", x.lines.length ? h("button.link", { key: "to-" + x.id, onclick: () => show(x.id), aria: { label: `What came of it: ${x.label}` } }, "What came of it") : null)));
  }
  function story() {
    const all = chapters().reverse(), now = book().current, earlier = G.state.chronicle?.earlier;
    return [
      now ? h("p.now", h("strong", `${now.scene}. `), now.objective) : null,
      lastPages(),
      all.length ? shelves(all, "book", "chapter", (id, list) => h("ol.chapters", some(list, 5, "chapters-" + id, chapterNode, (n) => `Show ${plural(n, "earlier chapter")}`))) : invite("Nothing has been written here yet. Every chapter you finish is told on this page, with the choices you made in it."),
      earlier ? fold("earlier", "Long ago", "the oldest chapters, in short", () => h("p.told", earlier)) : null
    ];
  }

  // ---------------------------------------------------------------- choices, and what they led to
  const FOLK = { wardens: ["The wardens", "Their towns"], trade: ["The trading houses", "Their towns"], wilds: ["The folk of the wild country", "Their towns"], wold: ["The people of the Wold", "Lantry and Orme"] };
  const regard = (n) => (n >= 15 ? "count you as one of their own" : n >= 8 ? "trust you" : n > 0 ? "think well of you" : n > -5 ? "have their doubts about you" : "want nothing to do with you");
  // What the choices have added up to. A good name lowers prices by half a percent for each point, ten at most (src/world.js).
  function sum() {
    const w = G.view.world || {}, lines = [...(G.view.scene.endingSummary || []), ...(w.regionalCrisisResolved && w.recap ? [w.recap] : [])];
    for (const [id, n] of Object.entries(w.reputation || {})) {
      if (!n || !FOLK[id]) continue;
      const less = Math.floor(Math.min(10, n * .5));
      lines.push(`${FOLK[id][0]} ${regard(n)}.${less >= 1 ? ` ${FOLK[id][1]} sell to you for ${less}% less.` : ""}`);
    }
    return lines;
  }
  function choiceNode(c, open) {
    const inside = () => [c.lines.length ? prose(c.lines) : soft("Nothing more was written down about it."), c.song?.ballad ? h("p.told", h("b", "The song now says: "), h("i", c.song.ballad)) : null];
    return h("li.waymark", { key: "choice-" + c.id, data: { journalId: c.id } }, fold(c.id, c.label, [c.chapter, c.day ? `day ${number(c.day)}` : ""].filter(Boolean).join(", "), inside, { open: open || Boolean(find) }));
  }
  function steps() {
    return (G.view.history || []).filter((e) => e.kind === "choice" && !/-after$/.test(e.nodeId)).reverse()
      .filter((e, i, list) => e.summary !== list[i + 1]?.summary).map((e, i) => ({ key: `${e.turn}-${e.choiceId}-${i}`, label: String(e.summary).replace(/: (succeeded|failed)\.$/, ""), failed: e.success === false, where: chapterName(e.nodeId) }));
  }
  const stepNode = (s) => h("li.way-step", { key: "step-" + s.key, class: s.failed ? "is-failed" : "" }, icon(s.failed ? "uncertainty" : "check-mark"), h("span", s.label, s.failed ? h("span.soft", ". It went wrong.") : null));
  function choices() {
    const all = chapters().reverse().flatMap((c) => c.choices.map((x) => ({ ...x, chapter: c.name, day: c.day, song: c.song, book: c.book }))), small = steps();
    const said = (c) => [c.label, c.chapter, c.lines.map((l) => [l.speaker, l.text, l.narration])], hit = find ? all.filter((c) => has(said(c))) : all, added = sum();
    const road = (list, first) => h("ol.road", list.map((c, i) => choiceNode(c, first && i < 2)));
    return [
      finder(all.length),
      added.length && !find ? h("section", { key: "sum" }, h("h3", "What your choices have added up to"), h("ul.plain", added.map((t) => h("li", t)))) : null,
      find ? (hit.length ? road(hit, false) : nothing()) : all.length ? shelves(all, "choices", "choice", (id, list, first) => road(list, first))
        : soft("Every chapter ends with a decision that is yours. It is kept here, with what came of it."),
      small.length && !find ? h("section", { key: "steps" }, h("h3", "On the way, latest first"), h("ul.way-steps", some(small, 8, "steps", stepNode, (n) => `Show ${n} more`))) : null
    ];
  }

  // ---------------------------------------------------------------- what we know
  // Each clue under the name of the chapter it belongs to.
  function clue(f) {
    const id = (/^clue:(.+)-evidence$/.exec(f.id) || [])[1], quest = id && [...(G.view.world.completed || []), ...(G.view.world.quests || [])].find((q) => q.id === id);
    const name = title(quest?.name || String(f.title).replace(/^A lead on (the )?/, (m, the) => (the ? "The " : "")));
    return { id: f.id, name, text: typeof f.text === "string" ? f.text : linesOf(f.text).map((l) => l.narration || `${l.speaker}: ${l.text}`).join(" "), now: Boolean(id && id === G.view.world.activeQuest) };
  }
  const known = () => (book().facts || []).filter((f) => !f.id.startsWith("decision:")).map(clue).reverse();
  const HEARD = { disproved: "It turned out not to be true. ", unverified: "Nobody has checked it. " };
  const factNode = (f) => h("li.fact", { key: f.id, data: { journalId: f.id } }, h("h4", f.name), h("p", f.text));
  function clues() {
    const all = known(), rumours = (book().rumors || []).map((r) => ({ id: r.id, name: title(r.title.replace(/ briefing$/, "")), text: (HEARD[r.status] || "") + r.text }));
    const hit = (list) => (find ? list.filter((f) => has(f.name, f.text)) : list), now = hit(all.filter((f) => f.now)), rest = hit(all.filter((f) => !f.now)), said = hit(rumours);
    const list = (id, items) => h("ul.facts", some(items, 8, id, factNode, (n) => `Show ${n} older`));
    return [
      finder(all.length + rumours.length),
      now.length ? h("section", { key: "now" }, h("h3", "About the journey you are on"), list("known-now", now)) : null,
      said.length ? h("section", { key: "heard", data: { journalGroup: "rumors" } }, h("h3", "Heard, but not seen for yourselves"), list("known-heard", said)) : null,
      rest.length ? h("section", { key: "known", data: { journalGroup: "facts" } }, h("h3", now.length || said.length ? "What you know for certain" : "What you have found out"), list("known-all", rest)) : null,
      find && !now.length && !said.length && !rest.length ? nothing() : null
    ];
  }

  // ---------------------------------------------------------------- people
  const BOND = [[4, "Devoted to you"], [2, "Trusts you"], [0, "Stands by you"], [-2, "Guarded around you"], [-9, "Close to walking away"]];
  const bond = (n) => BOND.find(([least]) => n >= least)[1];
  const forHero = (t) => t.replace(/\bthe hero's\b/g, "your").replace(/\bThe hero's\b/g, "Your").replace(/\bthe hero\b/g, "you").replace(/\bThe hero\b/g, "You");
  function companionNode(m) {
    const name = firstName(m.name), lived = [...(m.standing || [])].reverse(), quest = (G.view.world.personal || []).find((p) => p.companionId === m.id);
    const request = quest?.rewarded ? `You saw “${quest.name}” through together.` : quest?.canResolve ? `“${quest.name}” is behind you. Talk it over with ${name} in town.` : quest?.started ? `You promised to help with “${quest.name}”.` : "";
    return h("li.person", { key: "who-" + m.id, data: { journalId: "companion:" + m.id } }, medallion(m),
      h("div.person-words", h("h4", m.name), h("p", h("span", { class: m.bond < 0 || m.uneasy ? "warn" : "good" }, `${bond(Number(m.bond) || 0)}.`), m.uneasy ? ` One more choice ${name} can't stand behind, and you walk on without them for a while.` : ""),
        lived.length ? h("ul.lived", some(lived, 2, "lived-" + m.id, (t) => h("li.told", { key: t.slice(0, 60) }, forHero(t)), (n) => `Show ${n} earlier`)) : null, request ? soft(request) : null));
  }
  // Everyone who had something to say when you decided, and the people of the adventures written for you.
  function met() {
    const out = new Map(), add = (p) => { out.delete(p.name); out.set(p.name, p); };
    for (const c of chapters()) for (const x of c.choices) for (const l of x.lines) if (l.speaker && !l.speakerId) add({ name: l.speaker, where: c.name, quote: l.text });
    const MOOD = { friendly: "Glad of you", hostile: "Against you", dead: "Dead", missing: "Missing" };
    for (const p of G.state.chronicle?.cast || []) add({ name: p.name, mood: MOOD[p.status === "alive" ? p.attitude : p.status], about: [p.role, p.wants ? `Wants ${lower(p.wants)}` : ""].filter(Boolean).map(sentence).join(" ") });
    const t = (book().relationships || []).find((r) => r.id === "tamsin");
    if (t) add({ id: t.id, name: t.title, mood: t.value > 0 ? "Trusts you" : t.value < 0 ? "Wary of you" : "", about: /^No trust/.test(t.text) ? "She is waiting for her medicine wagon to roll." : t.text });
    return [...out.values()].reverse();
  }
  const lower = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  const metNode = (p) => h("li.met", { key: "met-" + p.name, data: { journalId: p.id } }, h("h4", p.name, p.mood ? h("span.soft", `, ${lower(p.mood)}`) : null), p.quote ? h("p.told", `“${p.quote}”`) : null, p.about ? h("p", p.about) : null, p.where ? h("p.soft.small", `In ${p.where}`) : null);
  const KEPT = { active: "You gave your word, and it is still to be kept.", kept: "You kept your word.", broken: "You broke your word.", declined: "You made no promise." };
  function people() {
    const away = G.view.world.away || [], others = met(), hit = find ? others.filter((p) => has(p.name, p.where || "", p.quote || "", p.about || "")) : others, owed = book().promises || [];
    return [
      finder(others.length),
      find ? null : h("section", { key: "companions", data: { journalGroup: "relationships" } }, h("h3", "Those who walk with you"), h("ul.companions", G.view.party.map(companionNode),
        away.map((a) => h("li.person", { key: "away-" + a.id }, h("span.person-gone", icon("walking-boot")), h("div.person-words", h("h4", a.name), h("p.warn", `${firstName(a.name)} has left for a while: your last choices were too hard to stand behind.`), soft(`Back after ${title(a.untilName)}.`)))))),
      owed.length && !find ? h("section", { key: "owed", data: { journalGroup: "promises" } }, h("h3", "Promises"), h("ul.plain", owed.map((p) => h("li", { key: p.id, data: { journalId: p.id, status: p.status } }, h("strong", `${p.title}. `), p.status === "active" ? "Deliver it unopened. " : "", KEPT[p.status] || p.text)))) : null,
      others.length ? h("section", { key: "met" }, h("h3", "People you have met"), hit.length ? h("ul.people", some(hit, 8, "met", metNode, (n) => `Show ${n} more`)) : nothing()) : null
    ];
  }

  // ---------------------------------------------------------------- quests
  const TALES = { "lantern-road": ["The Lantern Road", "Tamsin's medicine is still on its way to the old mill infirmary."], courier: ["The courier at the ferry", "A courier is being held in Briarwatch over a toll he says he has paid."], herbs: ["Tamsin's thanks", "She has a bundle of medicinal herbs for you in Briarwatch."] };
  const STANDS = { paused: "Set aside for now.", offered: "On the notice board.", "ready-to-discuss": "Done. It only needs talking over." };
  function openQuests() {
    const w = G.view.world, seen = new Set(), out = [];
    for (const l of (book().leads || []).filter((x) => !x.id.startsWith("thread:"))) {
      const id = l.id.replace(/^quest:/, ""), [name, text] = TALES[l.id] || [title(l.title), l.text]; seen.add(id);
      out.push({ id: l.id, name, text, note: l.id.startsWith("arc:") ? sentence(l.status[0].toUpperCase() + l.status.slice(1)) : STANDS[l.status] || "", now: id === w.activeQuest });
    }
    for (const q of w.quests || []) if (!seen.has(q.id)) out.push({ id: "quest:" + q.id, name: title(q.name), text: q.brief, note: q.id === w.activeQuest ? "" : `Leaves from ${q.townName}, level ${q.level}.`, now: q.id === w.activeQuest, board: true });
    for (const s of w.sideJobs || []) out.push({ id: "job:" + s.id, name: s.name, text: s.brief, note: `A side job in ${s.townName}.`, now: s.started });
    return out.sort((a, b) => Number(b.now) - Number(a.now));
  }
  const board = () => (G.view.world.town ? button([icon("stabbed-note"), "See the notice board"], () => G.go("prepare", { part: "board", top: true })) : null);
  const loose = () => (book().leads || []).filter((x) => x.id.startsWith("thread:"));
  function finished() {
    const w = G.view.world, out = [];
    for (const e of G.view.history || []) { const m = /^Bounty claimed: (?:Bounty: )?(.+)\.$/.exec(e.summary); if (m) out.push({ key: `bounty-${e.turn}`, name: m[1], note: "bounty" }); }
    for (const c of book().completed || []) { if (c.id.startsWith("personal:")) out.push({ key: c.id, name: c.title, note: `with ${firstName(companion(c.id.slice(9))) || "a companion"}` }); else if (TALES[c.id]) out.push({ key: c.id, name: TALES[c.id][0], note: "a short tale" }); }
    for (const s of w.jobsDone || []) out.push({ key: "job-" + s.id, name: s.name, note: "side job" });
    return out;
  }
  function quests() {
    const now = openQuests(), ends = loose(), done = finished();
    return [
      now.length ? h("section", { key: "open", data: { journalGroup: "leads" } }, h("h3", "Still to do"), h("ul.errands", now.map((q) => h("li.errand", { key: q.id, data: { journalId: q.id } }, h("h4", q.name, q.now ? h("span.chip", "You are on it") : null), h("p", q.text), q.note ? h("p.soft.small", q.note) : null))),
        board()) : h("section", { key: "open" }, soft("Nothing is waiting for you. New work turns up on the notice board in every town."), board()),
      ends.length ? h("section", { key: "ends" }, h("h3", "Loose ends"), h("ul.plain", ends.map((t) => h("li", { key: t.id, data: { journalId: t.id } }, sentence(t.text))))) : null,
      done.length ? h("section", { key: "done", data: { journalGroup: "completed" } }, h("h3", "Done, besides the main story"), h("ul.done", some(done, 14, "done", (d) => h("li", { key: d.key, data: { journalId: d.key } }, icon("check-mark"), h("span", d.name, h("span.soft", `, ${d.note}`))), (n) => `Show ${n} more`))) : null
    ];
  }

  // ---------------------------------------------------------------- your notes
  // A note travels as a chat command, but the answer belongs on this page and never in the story.
  async function jot(command, answer) {
    if (busy || !state) return false;
    setBusy(true, "rules");
    try {
      const reading = state.lastNarration, request = { mode: "action", text: command, requestId: globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2) };
      const { payload } = await api("/api/chat", { method: "POST", body: JSON.stringify({ state, request }) });
      if (payload.result?.ok !== false) { payload.state.lastNarration = reading; payload.narration = { text: answer, receipt: true }; }
      return G.ingest(payload);
    } catch (error) { toast(error.message, "bad"); return false; }
    finally { setBusy(false); }
  }
  async function keepNote() {
    const box = byId("journalNoteInput"), text = box.value.trim();
    if (!text) { box.focus(); return; }
    if (await jot("/note " + text, "Written down.")) { byId("journalNoteInput").value = ""; count(); byId("journalNoteInput").focus({ preventScroll: true }); }
  }
  async function dropNote(note) {
    const answer = await G.ask({ title: "Cross out this note?", message: `“${note.text}”`, choices: [["cancel", "Keep it"], ["confirm", "Cross it out"]] });
    if (answer === "confirm" && await jot("/forget-note " + note.id, "Crossed out.")) byId("journalNoteInput")?.focus({ preventScroll: true });
  }
  function count() { const left = NOTE_LENGTH - (byId("journalNoteInput")?.value.length || 0), node = byId("journalNoteLeft"); if (node) node.textContent = left < 80 ? `Room for ${plural(left, "more character")}.` : ""; }
  function notes() {
    const mine = book().notes || [], full = mine.length >= NOTES;
    return [
      h("section.write", { key: "write", data: { row: "note" } },
        full ? soft("This page is full. Cross out an old note to write a new one.") : [
          h("label.field", "Write a note", h("small", "For your eyes: a name to remember, a plan, a suspicion. Notes never change the story."), h("textarea#journalNoteInput", { rows: "3", maxlength: String(NOTE_LENGTH), oninput: count })),
          h("div.line-up", button("Write it down", () => void keepNote(), { cls: "is-lit", id: "journalNoteSave" }), h("span.soft.small#journalNoteLeft", { role: "status", keep: true }))]),
      mine.length ? h("ul.notes", { key: "notes", data: { journalGroup: "notes" } }, [...mine].reverse().map((n) => h("li.note", { key: n.id, data: { journalId: n.id } }, h("p", n.text), h("button.link", { onclick: () => void dropNote(n), aria: { label: `Cross out the note: ${n.text.slice(0, 60)}` } }, "Cross out")))) : null
    ];
  }

  // ---------------------------------------------------------------- the book itself
  const INSIDE = {
    story: { draw: story, any: () => true },
    choices: { draw: choices, any: () => steps().length > 0 || chapters().some((c) => c.choices.length) },
    known: { draw: clues, any: () => known().length > 0 || (book().rumors || []).length > 0 },
    people: { draw: people, any: () => G.view.party.length > 0 || (G.view.world.away || []).length > 0 || (book().promises || []).length > 0 },
    quests: { draw: quests, any: () => openQuests().length > 0 || loose().length > 0 || finished().length > 0 },
    notes: { draw: notes, any: () => true }
  };
  function pick(id, focus = false) {
    if (id !== part) find = "";
    part = id; redraw();
    const tabs = byId("journalParts"), top = root.getBoundingClientRect().top + window.scrollY - parseFloat(getComputedStyle(root.parentElement).paddingTop);
    if (window.scrollY > top) window.scrollTo(0, Math.max(0, top)); // a new part is read from its beginning
    if (focus) tabs.querySelector("[aria-selected=true]")?.focus();
  }
  // Opens one decision in the part about choices.
  function show(id) {
    const c = chapters().find((x) => x.choices.some((y) => y.id === id)); if (!c) return;
    const row = () => [...root.querySelectorAll(".waymark")].find((n) => n.dataset.journalId === id), press = (name) => root.querySelector(`[data-fold="${CSS.escape(name)}"] > [aria-expanded=false]`)?.click();
    part = "choices"; find = ""; redraw();
    if (!row()) press("choices-" + c.book);
    press(id);
    row()?.scrollIntoView({ block: "start" }); row()?.querySelector("button").focus({ preventScroll: true });
  }
  function keys(event) {
    const tabs = [...event.currentTarget.children], next = window.BriarwatchView.nextIndex(event.key, tabs.indexOf(document.activeElement), tabs.length);
    if (next === null) return;
    event.preventDefault(); pick(tabs[next].dataset.part, true);
  }
  function draw() {
    const shown = PARTS.filter(([id]) => INSIDE[id].any());
    if (!shown.some(([id]) => id === part)) part = "story";
    const day = G.view.world?.day;
    patch(root,
      h("header.screen-head", h("h2", `${G.view.player.name}’s journal`), day > 1 ? h("p", `Day ${number(day)}`) : null),
      h("div.binder#storyJournal",
        h("div.binder-tabs#journalParts", { role: "tablist", aria: { label: "Parts of the journal" }, onkeydown: keys }, shown.map(([id, label]) => h("button", { key: "part-" + id, id: "journal-" + id, role: "tab", data: { part: id }, tabindex: id === part ? "0" : "-1", aria: { selected: id === part, controls: "journalRecords" }, onclick: () => pick(id) }, label))),
        h("div.sheet-of-paper#journalRecords", { role: "tabpanel", data: { part }, aria: { labelledby: "journal-" + part } }, h("div.leaf", { key: "leaf-" + part }, INSIDE[part].draw()))));
    count();
  }
  document.addEventListener("briarwatch:opened", () => { part = "story"; find = ""; leaf = -1; turned = new Set(); });

  G.screen("journal", { draw, enter(next) { leaf = -1; if (INSIDE[next]) { part = next; find = ""; } } });
})();
