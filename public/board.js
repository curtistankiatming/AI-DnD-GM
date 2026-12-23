"use strict";
/* What the party can set out on: chapters, trials, bounties, side jobs, a tavern night, and adventures written on
 * request. One description of each, used by "What's next?" on the story page and by the notice board in town. */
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
  const start = (label, action, props = {}) => button(label, () => void G.send(action, { did: props.did || "" }), { cls: "is-lit", ...props });
  const blocked = (text) => h("p.soft.small", text);
  const paid = (b) => (b.closed ? `The written books open here are complete, and this save carries on with its own AI story. Upgrade, and it goes back into ${book(b.n)}, ${b.title}, then carries on with its own story after it.` : `The written books open here are complete. The story goes on in ${book(b.n)}, ${b.title}, for paid accounts: upgrade, and this save carries straight on into it. An AI adventure in the meantime does not close it.`);

  function tiers(q) {
    if (q.trial) return blocked(`A trial is always ${q.trialTier}.`);
    if (!q.tiers?.length) return null;
    if (!q.canChangeTier) return blocked(`Difficulty: ${q.tierName}, fixed once you set out.`);
    const chosen = q.tiers.find((t) => t.id === q.tier);
    return h("div.stack", h("div.switch.adventure-tier", { role: "group", aria: { label: `Difficulty for ${q.name}` } }, q.tiers.map((t) => h("button", { key: `tier-${q.id}-${t.id}`, aria: { pressed: t.id === q.tier }, onclick: () => { if (t.id !== q.tier) void G.send({ type: "adventure-tier", questId: q.id, tier: t.id }); } }, t.name))), chosen ? blocked(chosen.description) : null);
  }
  function chapter(q, { full = false } = {}) {
    const w = G.view.world, need = q.minLevel || q.level, dismiss = (w.director?.open || []).some((o) => o.id === q.id && !o.started);
    const where = q.needs ? `${q.needs} Leaves from ${q.townName}.` : need < q.level ? `Leaves from ${q.townName}, from level ${need} (written for ${q.level}).` : `Leaves from ${q.townName} at level ${q.level}${q.xpToGo ? `, ${number(q.xpToGo)} XP to go` : ""}.${w.bounty?.available && q.level > G.view.player.level ? " Bounties help you get there." : ""}`;
    const prep = full ? (w.preparation || []).find((x) => x.questId === q.id)?.warnings || [] : [];
    return deed({
      key: "quest-" + q.id, picture: q.trial ? "laurel-crown" : q.generated ? "scroll-unfurled" : "boot-prints", title: q.name, note: `Level ${q.level}${q.trial ? `, ${q.trialLabel.toLowerCase()}` : q.generated ? ", written for you" : ""}`, data: { questId: q.id },
      about: [q.brief,
        full ? h("p.soft", `Pays ${number(q.reward.xp)} XP and ${number(q.reward.gold)} gold, whether you settle it by talking or by fighting.`) : null,
        q.straightOn && !q.inProgress ? h("p.warn", q.straightOnNote || "No town, shop or side job until the end of the book. The party rests between chapters, but buy potions and gear before you set out.") : null,
        q.white && !q.inProgress ? h("p.warn", q.white) : null,
        q.underSteps ? h("p.warn", `You are ${q.underBy} levels under this chapter. In its deciding fight the enemies get +${q.underSteps} to hit and ${q.underSteps * 10}% more damage, and its checks are ${q.underChecks ?? q.underSteps} harder. Bounties help you catch up.`)
          : q.underBy > 0 ? h("p.soft", `You are ${plural(q.underBy, "level")} under this chapter, so its fights are harder. Bounties and side jobs help you catch up.`) : null,
        prep.map((x) => h("p.warn", x)),
        full && q.knownThreat ? h("p.soft", q.knownThreat) : null],
      doing: [q.canDepart ? start(q.returning ? "Continue" : "Set out", { type: "depart", questId: q.id }, { did: `Set out: ${q.name}` }) : blocked(q.busyWith ? `Finish “${q.busyWith}” first.` : where),
        full && !q.knownThreat && !q.inProgress ? button("Ask around, 5 gold", () => void G.send({ type: "rumor", questId: q.id }), { cls: "btn-small", disabled: G.view.player.gold < 5 }) : null,
        dismiss ? h("button.link.small", { onclick: () => void G.send({ type: "director-dismiss", questId: q.id }) }, "Turn it down") : null],
      more: tiers(q)
    });
  }
  function resume() {
    const w = G.view.world; if (!w.activeQuest) return null;
    const hurt = G.partyMembers().filter((a) => a.hp / Math.max(1, a.maxHp) < .5), fight = w.pendingBattle;
    return deed({ key: "resume", picture: fight ? "crossed-swords" : "boot-prints", title: fight ? "A fight is waiting for you" : "Back to the road", about: [fight ? "The enemy you walked away from has not moved." : "Pick the journey up where you left it.",
      hurt.length ? h("p.warn", `${hurt.map((a) => (a.hero ? "You are" : `${firstName(a.name)} is`)).join(", ")} badly hurt. Rest at the inn before you go back.`) : null],
      doing: [start(fight ? "Resume the fight" : "Resume the journey", { type: "resume" }, { did: fight ? "Return to the fight" : "Return to the road", cls: hurt.length ? "" : "is-lit" }), hurt.length ? button("Rest first", () => G.go("prepare", { part: "inn" }), { cls: "is-lit" }) : null] });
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
      doing: j.canStart ? button(j.started ? "Continue the job" : "Take the job", () => void G.send({ type: "side-job", jobId: j.id }, { did: `Take the job: ${j.name}` })) : blocked(`Travel to ${j.townName} to take it.`) });
  }
  function tavern() {
    const t = G.view.world.tavern; if (!t) return null;
    return deed({ key: "tavern", picture: "tavern-sign", title: `Tavern night: ${t.title}`, note: t.townName, data: { tavern: t.night },
      about: ["Your party has an empty place, and tonight there are people looking for work. You can hire one. The rest move on once you set out.",
        h("ul.stack", t.hires.map((x) => h("li.line-up", icon(window.BriarwatchIcons.person(x)), h("span", h("strong", x.fullName), h("span.soft", `, ${x.role.toLowerCase()} (${x.kind.toLowerCase()}), fee ${number(x.fee)} gold`)))))],
      doing: t.here ? start("Go to the tavern", { type: "tavern" }, { did: "Go to the tavern" }) : blocked(`Travel to ${t.townName} first.`) });
  }
  function trial() {
    const w = G.view.world, t = w.director?.trial, p = G.view.progression;
    if (t && !t.questId && w.bellComplete) return deed({ key: "trial", picture: "laurel-crown", title: `${t.label}: become ${an(t.title)}`, note: `Level ${t.level}, always ${t.tier}`, data: { trial: t.kind },
      about: [t.canRequest ? `${t.style || ""} Pass it to take your ${t.job} job.`.trim() : t.reason, t.framing ? h("p.soft", t.framing) : null],
      doing: t.canRequest ? button("Begin your trial", () => void window.BriarwatchChat.trial(), { cls: "is-lit", id: "trialBtn" }) : null });
    if (w.booksComplete && !w.activeQuest && !w.paidBook && p?.job?.branch && !p.job.thirdJob && G.view.player.level < 40 && (w.bounty?.afterBooks || 0) >= 40) return h("p.soft", { key: "trial-soon" }, "Your 3rd job trial opens at level 40. Bounties can take you there.");
    return null;
  }
  // Ask the AI game master for an adventure of your own.
  let wish = "", writing = false;
  function request() {
    const w = G.view.world, d = w.director, s = gm(), side = Boolean(d?.sideQuests);
    if (offline() || !w.bellComplete || !d) return null; // Nothing to offer yet: say nothing.
    if (s.known && !s.on) return deed({ key: "wish", picture: "quill-ink", title: side ? "A side quest of your own" : "An adventure of your own", data: { director: true }, about: ["The AI game master can write one from the choices you have made. It is turned off at the moment."], doing: button("Turn it on", () => window.BriarwatchGM?.openSetup(), { id: "directorBtn" }) });
    if (writing) return deed({ key: "wish", picture: "quill-ink", title: "The game master is writing", data: { director: true, writing: true }, about: [h("p", { role: "status" }, "This can take up to a minute."), wish ? h("p.soft", `Your wish: ${wish}`) : null] });
    if (!d.canCommission) return d.reason ? deed({ key: "wish", picture: "quill-ink", title: side ? "A side quest of your own" : "An adventure of your own", data: { director: true }, about: [d.reason] }) : null;
    const ask = async () => {
      if (busy || writing) return; const before = (G.view.world.director?.open || []).length; writing = true; G.render();
      try { await window.BriarwatchChat.adventure(wish.trim()); } finally { writing = false; if ((G.view.world?.director?.open || []).length > before) wish = ""; G.render(); }
    };
    return deed({ key: "wish", picture: "quill-ink", title: side ? "Ask for a side quest" : "Ask for a new adventure", data: { director: true },
      about: [side ? "The AI game master ties it to your current chapter. It can help you catch up, never get ahead." : "The AI game master writes it from what has happened so far. The game sets its level and rewards.", !side && w.paidBook && !w.paidBook.closed ? h("p.soft", `${book(w.paidBook.n)}, ${w.paidBook.title}, stays waiting for you.`) : null],
      more: h("form.message-row", { onsubmit: (e) => { e.preventDefault(); void ask(); } }, h("label.field", { style: { flex: "1" } }, "Your wish, if you have one", h("input#wishInput", { type: "text", maxlength: "200", placeholder: "something in the marshes, or a rival from my past", value: wish, oninput: (e) => { wish = e.target.value; } })), (() => { const b = h("button.btn.is-lit#wishBtn", "Write it"); b.type = "submit"; return b; })()) });
  }
  function ending() {
    const w = G.view.world; if (!w.booksComplete || w.activeQuest) return null;
    return h("p", { key: "ending" }, w.paidBook ? paid(w.paidBook) : "The written story is complete. New adventures come from the AI game master, and the bounty board stays open.");
  }
  function recap() { const r = G.view.world.bookRecap; return r ? h("article.stake#bookRecap", h("h3", r.title), r.lines.map((l) => h("p", l))) : null; }

  // "What's next?" under the story, in town.
  function next() {
    const w = G.view.world; if (!w?.town) return null;
    const quests = w.bellComplete ? w.quests : [], ready = quests.filter((q) => q.canDepart), later = quests.filter((q) => !q.canDepart);
    const rows = [recap(), resume(), ending(), trial(), ready.slice(0, 3).map((q) => chapter(q)), tavern(), !ready.length ? later.slice(0, 2).map((q) => chapter(q)) : null, w.bellComplete ? bounty() : null, (w.sideJobs || []).filter((j) => j.canStart).slice(0, 2).map(sideJob), request()].flat().filter(Boolean);
    return rows.length ? h("section.next#whatsNext", { aria: { labelledby: "whatsNextTitle" } }, h("h2#whatsNextTitle", "What's next?"), rows) : null;
  }
  window.BriarwatchBoard = { next, chapter, resume, bounty, sideJob, tavern, trial, request, ending, recap, deed, paid, book, an };
})();
