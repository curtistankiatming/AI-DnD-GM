"use strict";
/* What the party can set out on: chapters, trials, bounties, side jobs, a tavern night, and adventures written on
 * request. One description of each, used by "What's next?" on the story page and by the notice board in town
 * (town.js), which asks for the `full` version. Only the first thing to set out on is lit: see lead(). */
(function () {
  const G = window.Game;
  const BOOKS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  const book = (n) => `Book ${BOOKS[n] || n}`;
  const an = (word) => (/^[aeiou]/i.test(word) ? "an " : "a ") + word;
  const offline = () => Boolean(window.BriarwatchOffline);
  const gm = () => window.BriarwatchGM?.status?.() || { known: false, on: false };

  function deed({ key, picture, title, note, about = [], doing, more = null, data = {} }) {
    return h("article.deed", { key, data: { row: key, ...data } }, icon(picture),
      h("div.deed-words", h("h3", title, note ? h("small", note) : null), about.filter(Boolean).map((p) => (typeof p === "string" ? h("p", p) : p))),
      doing ? h("div.deed-do", doing) : null, more ? h("div.deed-more", more) : null);
  }
  // Both pages stay in the document, so an id belongs to one of them only.
  const only = (page, id) => (G.current === page ? { id } : {});
  const start = (label, action, { did = "", lit = false, ...props } = {}) => button(label, () => void G.send(action, { did }), { cls: lit ? "is-lit" : "", ...props });
  // The one thing to do next, by the key of its row: a journey under way comes first, then the hero's trial.
  const ready = () => { const w = G.view.world; return w.bellComplete ? w.quests.filter((q) => q.canDepart && q.id !== w.activeQuest) : []; };
  function lead() {
    const w = G.view.world;
    return w.activeQuest ? "resume" : w.bellComplete && w.director?.trial?.canRequest && !w.director.trial.questId ? "trial" : ready().length ? `quest-${ready()[0].id}` : w.tavern?.here ? "tavern" : "wish";
  }
  const blocked = (text) => h("p.soft.small", text);
  // Something that waits in another town the party can already reach.
  const travel = (id, name) => { const w = G.view.world; return w.town && w.town.id !== id && w.towns.some((t) => t.id === id) ? button(`Travel to ${name}`, () => void G.send({ type: "travel-town", townId: id }, { did: `Travel to ${name}` }), { cls: "btn-small", key: "go-" + id }) : null; };
  const paid = (b) => (b.closed ? `The written books open here are complete, and this save carries on with its own AI story. Upgrade, and it goes back into ${book(b.n)}, ${b.title}, then carries on with its own story after it.` : `The written books open here are complete. The story goes on in ${book(b.n)}, ${b.title}, for paid accounts: upgrade, and this save carries straight on into it. An AI adventure in the meantime does not close it.`);

  // A move answered where it was pressed: a receipt in the player's words, in place of the rules engine's.
  async function settle(action, told) {
    const payload = await G.send(action); if (!payload?.result?.ok) return null;
    if (told) { G.receipt(typeof told === "function" ? told(payload) : told); G.render(); }
    const answer = document.querySelector("main .receipt")?.getBoundingClientRect(), floor = window.innerHeight - (G.phone.matches ? 72 : 12); // a phone has its tabs there
    if (answer?.bottom > floor) window.scrollBy({ top: answer.bottom - floor, behavior: G.still.matches ? "auto" : "smooth" });
    return payload;
  }
  const pays = (q) => `${number(q.reward.xp)} XP and ${number(q.reward.gold)} gold`;
  function tiers(q) {
    if (q.trial) return blocked(`A trial is always ${q.trialTier}.`);
    if (!q.tiers?.length) return null;
    if (!q.canChangeTier) return blocked(`Difficulty: ${q.tierName}, fixed once you set out.`);
    const chosen = q.tiers.find((t) => t.id === q.tier);
    return h("div.stack", h("div.switch.adventure-tier", { role: "group", aria: { label: `Difficulty for ${q.name}` } }, q.tiers.map((t) => h("button", { key: `tier-${q.id}-${t.id}`, aria: { pressed: t.id === q.tier }, onclick: () => { if (t.id !== q.tier) void settle({ type: "adventure-tier", questId: q.id, tier: t.id }, () => `Set to ${t.name}. It pays ${pays(G.view.world.quests.find((x) => x.id === q.id))} now.`); } }, t.name))), chosen ? blocked(chosen.description) : null);
  }
  // Health and potions are the same for every chapter: the notice board says those once, above the list.
  const SHARED = /below 65% health|^No healing potions/;
  // For 5 gold the common room tells what waits in a chapter; knowing it also helps in its fight (+1, src/world.js).
  const rumour = (q) => settle({ type: "rumor", questId: q.id }, () => "Money well spent. What you heard also gives you +1 when you go for the goal of its fight.");
  // Nothing stands in the way of this chapter but the road to the town it leaves from.
  const elsewhere = (q) => q.available && !q.canDepart && !q.busyWith && Boolean(travel(q.town, q.townName));
  function chapter(q, { full = false } = {}) {
    const w = G.view.world, need = q.minLevel || q.level, dismiss = (w.director?.open || []).some((o) => o.id === q.id && !o.started);
    const where = q.needs ? `${q.needs} Leaves from ${q.townName}.` : G.view.player.level >= need ? `Leaves from ${q.townName}.` : need < q.level ? `Leaves from ${q.townName}, from level ${need} (written for ${q.level}).` : `Leaves from ${q.townName} at level ${q.level}${q.xpToGo ? `, ${number(q.xpToGo)} XP to go` : ""}.${w.bounty?.available && q.level > G.view.player.level ? " Bounties help you get there." : ""}`;
    const prep = full ? ((w.preparation || []).find((x) => x.questId === q.id)?.warnings || []).filter((x) => !SHARED.test(x)) : [];
    return deed({
      key: "quest-" + q.id, picture: q.trial ? "laurel-crown" : q.generated ? "scroll-unfurled" : "boot-prints", title: q.name, note: `Level ${q.level}${q.trial ? `, ${q.trialLabel.toLowerCase()}` : q.generated ? ", written for you" : ""}`, data: { questId: q.id },
      about: [q.brief,
        full ? h("p.soft", `Pays ${pays(q)}, whether you settle it by talking or by fighting.`) : null,
        q.straightOn && !q.inProgress ? h("p.warn", q.straightOnNote || "No town, shop or side job until the end of the book. The party rests between chapters, but buy potions and gear before you set out.") : null,
        q.white && !q.inProgress ? h("p.warn", q.white) : null,
        q.underSteps ? h("p.warn", `You are ${q.underBy} levels under this chapter. In its deciding fight the enemies get +${q.underSteps} to hit and ${q.underSteps * 10}% more damage, and its checks are ${q.underChecks ?? q.underSteps} harder. Bounties help you catch up.`)
          : q.underBy > 0 ? h("p.soft", `You are ${plural(q.underBy, "level")} under this chapter, so its fights are harder. Bounties and side jobs help you catch up.`) : null,
        prep.map((x) => h("p.warn", x)),
        q.canDepart ? null : h("p.soft", q.busyWith ? `Finish “${q.busyWith}” first.` : where),
        full && q.knownThreat ? h("p.soft", q.knownThreat) : null],
      doing: [q.canDepart ? start(q.returning ? "Continue" : "Set out", { type: "depart", questId: q.id }, { did: `Set out: ${q.name}`, lit: lead() === `quest-${q.id}`, aria: { label: `${q.returning ? "Continue" : "Set out"}: ${q.name}` } }) : elsewhere(q) ? travel(q.town, q.townName) : null,
        full && !q.knownThreat && !q.inProgress ? button("Ask around, 5 gold", () => void rumour(q), { cls: "btn-small", disabled: G.view.player.gold < 5, aria: { label: `Ask around, 5 gold: ${q.name}` } }) : null,
        dismiss ? h("button.link.small", { onclick: () => void G.send({ type: "director-dismiss", questId: q.id }), aria: { label: `Turn it down: ${q.name}` } }, "Turn it down") : null],
      more: tiers(q)
    });
  }
  const toInn = () => G.go("prepare", { part: "inn", top: true });
  function resume() {
    const w = G.view.world; if (!w.activeQuest) return null;
    const hurt = window.BriarwatchTown?.hurtLine(G.view), told = G.current === "adventure", fight = w.pendingBattle; // the story page says who is hurt above the rows
    const name = w.activeQuest === "bell" ? "The Bell Beneath Briarwatch" : w.quests.find((q) => q.id === w.activeQuest)?.name;
    return deed({ key: "resume", picture: fight ? "crossed-swords" : "boot-prints", title: fight ? "A fight is waiting for you" : "Back to the road", note: name, about: [fight ? "The enemy you walked away from has not moved." : "Pick the journey up where you left it.",
      hurt && !told ? h("p.warn", hurt) : null],
      doing: [start(fight ? "Resume the fight" : "Resume the journey", { type: "resume" }, { did: fight ? "Return to the fight" : "Return to the road", lit: !hurt }), hurt && !told ? button("Rest first", toInn, { cls: "is-lit" }) : null] });
  }
  function bounty() {
    const b = G.view.world.bounty; if (!b?.available) return null;
    return deed({ key: "bounty", picture: "wanted-reward", title: "Bounty", note: `Level ${b.level}, as often as you like`, data: { bounty: true },
      about: [`${b.name}, out in ${b.place}.`, h("p.soft", `${b.reward.xp ? `Pays ${number(b.reward.xp)} XP${b.catchUp ? " (more while you are behind the story)" : ""} and ${number(b.reward.gold)} gold` : `Pays ${number(b.reward.gold)} gold, and no XP: you are at the most a bounty can teach here`}. Losing or giving up costs ${number(b.loss)} gold.`)],
      doing: button("Take the bounty", () => void G.send({ type: "bounty" }, { did: "Take the bounty" })) });
  }
  function sideJob(j) {
    return deed({ key: "job-" + j.id, picture: "stabbed-note", title: j.name, note: `side job from ${j.giver.replace(/^(The|An|A) /, (m) => m.toLowerCase())}`, data: { sideJob: j.id },
      about: [j.brief, h("p.soft", `Optional. Pays ${number(j.reward.gold)} gold and a little XP.`)],
      doing: j.canStart ? button(j.started ? "Continue the job" : "Take the job", () => void G.send({ type: "side-job", jobId: j.id }, { did: `Take the job: ${j.name}` }), { aria: { label: `${j.started ? "Continue the job" : "Take the job"}: ${j.name}` } }) : travel(j.town, j.townName) || blocked(`Waits in ${j.townName}.`) });
  }
  const TRADE = { archer: ["bowman", "An archer"], shield: ["shield", "A shield-bearer"], healer: ["healing", "A healer"], blade: ["broadsword", "A blade"] };
  // "Bandit (Former)" in the roster reads as "former bandit" in a sentence.
  const role = (x) => x.role.toLowerCase().replace(/^(.+) \((.+)\)$/, "$2 $1");
  function tavern() {
    const t = G.view.world.tavern; if (!t) return null;
    return deed({ key: "tavern", picture: "tavern-sign", title: `Tavern night: ${t.title}`, note: t.townName, data: { tavern: t.night },
      about: ["Your party has an empty place, and tonight there are people looking for work. You can hire one. The rest move on once you set out.",
        h("ul.hires", t.hires.map((x) => { const [picture, trade] = TRADE[x.kind.toLowerCase()] || ["hooded-figure", x.kind]; return h("li", { key: x.fullName }, icon(picture), h("span", h("strong", x.fullName), h("span.soft", `, ${role(x)}. ${trade}, for ${number(x.fee)} gold.`))); }))],
      doing: t.here ? start("Go to the tavern", { type: "tavern" }, { did: "Go to the tavern", lit: lead() === "tavern" }) : travel(t.town, t.townName) || blocked(`Travel to ${t.townName} first.`) });
  }
  function trial() {
    const w = G.view.world, t = w.director?.trial, p = G.view.progression;
    if (t && !t.questId && w.bellComplete) return deed({ key: "trial", picture: "laurel-crown", title: `${t.label}: become ${an(t.title)}`, note: `Level ${t.level}, always ${t.tier}`, data: { trial: t.kind },
      about: [t.canRequest ? `${t.style || ""} Pass it to take your ${t.job} job.`.trim() : t.reason, t.framing ? h("p.soft", t.framing) : null],
      doing: t.canRequest ? button("Begin your trial", () => void window.BriarwatchChat.trial(), { cls: lead() === "trial" ? "is-lit" : "", ...only("prepare", "trialBtn") }) : null });
    if (w.booksComplete && !w.activeQuest && !w.paidBook && p?.job?.branch && !p.job.thirdJob && G.view.player.level < 40 && (w.bounty?.afterBooks || 0) >= 40) return h("p.soft", { key: "trial-soon" }, "Your 3rd job trial opens at level 40. Bounties can take you there.");
    return null;
  }
  // Ask the AI game master for an adventure of your own.
  let wish = "", writing = false;
  function request() {
    const w = G.view.world, d = w.director, s = gm(), side = Boolean(d?.sideQuests);
    if (offline() || !w.bellComplete || !d) return null; // Nothing to offer yet: say nothing.
    if (s.known && !s.on) return deed({ key: "wish", picture: "quill-ink", title: side ? "A side quest of your own" : "An adventure of your own", data: { director: true }, about: ["The AI game master can write one from the choices you have made. It is turned off at the moment."], doing: button("Turn it on", () => window.BriarwatchGM?.openSetup(), only("prepare", "directorBtn")) });
    if (writing) return deed({ key: "wish", picture: "quill-ink", title: "The game master is writing", data: { director: true, writing: true }, about: [h("p", { role: "status" }, "This can take up to a minute."), wish ? h("p.soft", `Your wish: ${wish}`) : null] });
    if (!d.canCommission) return d.reason ? deed({ key: "wish", picture: "quill-ink", title: side ? "A side quest of your own" : "An adventure of your own", data: { director: true }, about: [d.reason] }) : null;
    const ask = async () => {
      if (busy || writing) return; const before = (G.view.world.director?.open || []).length; writing = true; G.render();
      try { await window.BriarwatchChat.adventure(wish.trim()); } finally { writing = false; if ((G.view.world?.director?.open || []).length > before) wish = ""; G.render(); }
    };
    return deed({ key: "wish", picture: "quill-ink", title: side ? "Ask for a side quest" : "Ask for a new adventure", data: { director: true },
      about: [side ? "The AI game master ties it to your current chapter. It can help you catch up, never get ahead." : "The AI game master writes it from what has happened so far. The game sets its level and rewards.", !side && w.paidBook && !w.paidBook.closed ? h("p.soft", `${book(w.paidBook.n)}, ${w.paidBook.title}, stays waiting for you.`) : null],
      more: h("form.message-row", { onsubmit: (e) => { e.preventDefault(); void ask(); } }, h("label.field", { style: { flex: "1" } }, "Your wish, if you have one", h("input", { ...only("adventure", "wishInput"), type: "text", maxlength: "200", placeholder: "something in the marshes, or a rival from my past", value: wish, oninput: (e) => { wish = e.target.value; } })), (() => { const b = h("button.btn", { ...only("adventure", "wishBtn"), class: lead() === "wish" ? "is-lit" : "" }, "Write it"); b.type = "submit"; return b; })()) });
  }
  function ending() {
    const w = G.view.world; if (!w.booksComplete || w.activeQuest) return null;
    return h("p", { key: "ending" }, w.paidBook ? paid(w.paidBook) : "The written story is complete. New adventures come from the AI game master, and the bounty board stays open.");
  }
  function recap() { const r = G.view.world.bookRecap; return r ? h("article.stake", only("adventure", "bookRecap"), h("h3", r.title), r.lines.map((l) => h("p", l))) : null; }

  // "What's next?" under the story, in town.
  function next() {
    const w = G.view.world; if (!w?.town) return null;
    const open = ready(), later = w.bellComplete ? w.quests.filter((q) => !q.canDepart) : [];
    const rows = [recap(), resume(), ending(), trial(), open.slice(0, 3).map((q) => chapter(q)), tavern(), !open.length ? later.slice(0, 2).map((q) => chapter(q)) : null, w.bellComplete ? bounty() : null, (w.sideJobs || []).filter((j) => j.canStart).slice(0, 2).map(sideJob), request()].flat().filter(Boolean);
    if (!rows.length) return null;
    // A party in a bad way is told once, above everything it could set out on, and resting becomes the thing to do.
    const hurt = window.BriarwatchTown?.hurtLine(G.view);
    if (hurt) for (const lit of rows.flatMap((r) => [...r.querySelectorAll(".btn.is-lit")])) lit.classList.remove("is-lit");
    return h("section.next#whatsNext", { aria: { labelledby: "whatsNextTitle" } }, h("h2#whatsNextTitle", "What's next?"),
      hurt ? h("div.callout.is-hurt", { key: "hurt" }, icon("healing"), h("p", hurt), button("Rest first", toInn, { cls: "is-lit" })) : null, rows);
  }
  window.BriarwatchBoard = { next, chapter, resume, bounty, sideJob, tavern, trial, request, ending, recap, deed, ready, elsewhere, lead, travel, settle, rumour, paid, book, an };
})();
