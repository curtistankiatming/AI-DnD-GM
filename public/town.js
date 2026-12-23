"use strict";
/* The town: a signpost of places, one open at a time. On the road the same page holds the way back and the trader.
 * Parts, for Game.go("prepare", { part, top: true }):
 *   board (notice board, the default), inn (rest and shrine), outfitter (buy), smith (upgrades, workshop),
 *   companions, storage (sell and store), road (travel, or the way back to town), records (deeds, standing, rules),
 *   trader (a merchant met on the road). The outfitter also takes a shelf: "outfitter/supplies".
 * The names the old page used (services, shop, expedition, personal, record, merchant) still work. */
(function () {
  const G = window.Game, I = window.BriarwatchIcons, B = window.BriarwatchBoard;
  const root = byId("workspace-prepare");
  const OLD = { services: "inn", shop: "outfitter", expedition: "board", personal: "companions", record: "records", merchant: "trader", travel: "road" };
  let part = "", picked = false; // picked: the player opened a door, so a phone folds the signpost to its small size
  let here = "";                 // where the party stood when the page was last opened
  let kind = "now", shelves = null, fresh = new Set(), stash = "pack", blessed = "player", allDeeds = false;

  const world = () => G.view.world;
  const hero = () => G.view.player;
  const everyone = () => G.partyMembers();
  const packed = (id) => G.view.inventory.find((i) => i.id === id);
  // Every town that can empty carries its `emptied` page in the view from the start; only `true` means it has happened.
  const deserted = () => world().town?.emptied === true;
  const townName = (id) => world().towns.find((t) => t.id === id)?.name || "town";
  const open = (next) => G.go("prepare", { part: next });

  // ---------------------------------------------------------------- words about people
  const you = (a) => (a.hero || a.id === "player" ? "you" : firstName(a.name));
  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const listed = (words) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : words[0] || "");
  function are(people, what) {
    if (people.length === everyone().length && people.length > 1) return `Everyone is ${what}`;
    return `${capital(listed(people.map(you)))} ${people.length > 1 || you(people[0]) === "you" ? "are" : "is"} ${what}`;
  }
  const HARM = ["poisoned", "bleeding", "frightened", "deafened"];
  const harmed = (a) => (a.conditions || []).filter((c) => HARM.includes(c.id));
  const hurt = () => everyone().filter((a) => a.hp < a.maxHp);
  const ill = () => everyone().filter((a) => harmed(a).length);
  const spent = () => Object.values(hero().resources || {}).filter((r) => r.current < r.max);

  const move = B.settle;
  // When the button that was pressed is gone, the keyboard goes on from the same row, or the nearest one with a button.
  function keepPlace(pressed) {
    if (document.activeElement !== document.body && !document.activeElement.disabled) return;
    const rows = [...root.querySelectorAll("[data-row]")], at = Math.max(0, rows.findIndex((n) => n.dataset.row === pressed));
    const next = [...rows.slice(at), ...rows.slice(0, at).reverse()].map((n) => n.querySelector(".btn:enabled") || n.querySelector("button:enabled")).find(Boolean);
    (next || byId("placeTitle")).focus({ preventScroll: true });
  }
  // Changes what is shown here; the last receipt belongs to what was shown before.
  const turn = (change) => () => { change(); G.receipt(""); G.render(); };

  // Lists stand still while the player works through them: what has been sold, stored or improved keeps its row, marked
  // as gone, so the page never moves under the finger. They are made up again on the next visit.
  let still = {};
  function steady(name, list, id) {
    const now = new Map(list.map((e) => [id(e), e])), before = still[name] || [], old = new Set(before.map(id));
    return (still[name] = [...before.map((e) => (now.has(id(e)) ? { ...now.get(id(e)), shelf: e.shelf } : { ...e, gone: true })), ...list.filter((e) => !old.has(id(e)))]);
  }

  // ---------------------------------------------------------------- rows
  function row({ key, picture, title, note, about = [], doing, more, data = {}, cls = "" }) {
    return h("li.ware", { key, class: cls, data: { row: key, ...data } }, picture instanceof Node ? picture : icon(picture),
      h("div.ware-words", h("h4", title, note ? h("small", note) : null), about.filter(Boolean).map((p) => (typeof p === "string" ? h("p", p) : p))),
      doing ? h("div.ware-do", doing) : null, more ? h("div.ware-more", more) : null);
  }
  const group = (key, title, rows, about) => (rows.length ? h("section.shelf", { key }, title ? h("h3", title) : null, about ? h("p.soft", about) : null, h("ul.wares", rows)) : null);
  const fold = (key, title, rows) => (rows.length ? h("details.shelf-fold", { key }, h("summary", `${title} (${rows.length})`), h("ul.wares", rows)) : null);
  const short = (price) => (hero().gold < price ? h("p.soft.small", `${number(price - hero().gold)} gold short`) : null);

  // ---------------------------------------------------------------- the doors
  // Each door says the one thing worth knowing there; `call` marks the ones that need the player.
  const DOORS = {
    board: { name: "Notice board", brief: "Board", picture: "stabbed-note", old: "expedition", draw: board, note() {
      const w = world(), lead = B.ready().length;
      if (w.activeQuest) return [w.pendingBattle ? "A fight is waiting" : "Your journey is waiting", true];
      if (w.director?.trial?.canRequest && !w.director.trial.questId) return ["Your trial is ready", true];
      if (lead) return [lead > 1 ? `${lead} chapters are ready` : "A new chapter is ready"];
      const next = w.bellComplete && w.quests.find(B.elsewhere); if (next) return [`On from ${next.townName}`];
      if (w.tavern) return ["A tavern night"];
      if (!w.bellComplete) return ["Nothing posted yet"];
      return [w.bounty?.available ? "A bounty is posted" : "Nothing new"];
    } },
    inn: { name: "Inn and shrine", brief: "Inn", picture: "bed", old: "services", draw: inn, note() {
      if (ill().length) return [are(ill(), harmed(ill()[0])[0].id), true];
      if (hurt().length) return [are(hurt(), "hurt"), true];
      return [spent().length ? "Your abilities are spent" : "Everyone is rested", spent().length > 0];
    } },
    outfitter: { name: "Outfitter", brief: "Outfitter", picture: "shop", old: "shop", draw: outfitter, note() {
      const n = stocked("town").best.length, potion = world().shop.find((i) => i.id === "healing-potion");
      return [n ? `${plural(n, "thing")} you could use` : potion && potion.price <= hero().gold ? `Potions from ${potion.price} gold` : "Nothing you can afford"];
    } },
    smith: { name: "Smith", brief: "Smith", picture: "anvil-impact", old: "smith", draw: smith, note() {
      const list = world().upgrades.filter((u) => u.actorId), able = list.filter((u) => u.cost <= hero().gold);
      return [able.length ? `${plural(able.length, "piece")} to improve` : list.length ? `From ${Math.min(...list.map((u) => u.cost))} gold` : "Nothing left to improve"];
    } },
    companions: { name: "Companions", brief: "Companions", picture: "conversation", old: "personal", draw: companions, note() {
      const w = world(), talk = w.personal.find((p) => p.canResolve || !p.started);
      if (w.canRecruit) return ["Someone wants to join", true];
      if (talk) return [`${firstName(G.view.party.find((a) => a.id === talk.companionId)?.name)} wants a word`, true];
      if (w.away.length) return [`${firstName(w.away[0].name)} is away`];
      return [places() ? "An empty place" : "All together"];
    } },
    storage: { name: "Storage", brief: "Storage", picture: "locked-chest", old: "storage", draw: storage, note() {
      const n = world().storage.reduce((sum, i) => sum + i.quantity, 0), spare = world().sellable.length;
      return [n ? `${plural(n, "thing")} put away` : spare ? `${plural(spare, "thing")} to spare` : "Empty"];
    } },
    road: { name: "The road", brief: "Road", picture: "crossroad", old: "travel", draw: road, note() {
      const others = world().towns.length - 1;
      return [others > 0 ? plural(others, "other town") : "No other town yet"];
    } },
    records: { name: "Records", brief: "Records", picture: "secret-book", old: "record", draw: records, note() {
      const n = world().completed.length; return [n ? `${plural(n, "adventure")} done` : "A clean page"];
    } }
  };
  const ROAD_DOORS = {
    trader: { name: "The trader", brief: "Trader", picture: "light-backpack", old: "merchant", draw: trader, note: () => [world().merchant.role] },
    road: { name: "Back to town", brief: "To town", picture: "village", old: "travel", draw: wayBack, note: () => [world().canReturn ? townName(world().townId) : "Not from here"] },
    companions: DOORS.companions, records: DOORS.records
  };
  function doors() {
    const w = world();
    if (!w.town) return Object.entries(ROAD_DOORS).filter(([id]) => id !== "trader" || w.merchant);
    return Object.entries(DOORS).filter(([id]) => !deserted() || !["outfitter", "smith"].includes(id));
  }
  function signpost(list) {
    return h("nav.doors#preparationCategories", { class: picked ? "" : "is-hub", aria: { label: world().town ? `Places in ${world().town.name}` : "On the road" } }, list.map(([id, d]) => {
      const [note, call] = d.note();
      return h("button.door", { key: "door-" + id, data: { prepareCategory: d.old, part: id, call: call || undefined }, aria: { pressed: id === part, label: `${d.name}: ${note}` }, onclick: () => visit(id) },
        icon(d.picture), h("span.door-name", h("span.door-long", d.name), h("span.door-brief", d.brief)), h("span.door-note", note));
    }));
  }
  // The place opens where the player is; on a phone the picture scrolls away and leaves the small signpost on top, and a
  // very small phone begins at the place itself.
  function visit(id) {
    open(id); G.announce(DOORS[id]?.name || ROAD_DOORS[id].name);
    const top = byId(window.innerHeight < 700 && G.phone.matches ? "worldPanel" : "townSquare").getBoundingClientRect().top + window.scrollY - (G.phone.matches ? 54 : 86);
    if (G.phone.matches || window.scrollY > top) window.scrollTo({ top, behavior: G.still.matches ? "auto" : "smooth" });
  }

  const head = (title, about, side) => h("header.place-head", { key: "head" }, h("h2#placeTitle", { tabindex: "-1" }, title), side || null, about ? h("p", about) : null);
  const purse = () => h("p.place-purse", icon("two-coins"), h("span", `${number(hero().gold)} gold`));

  // ---------------------------------------------------------------- the notice board
  // What to see to before leaving, each with the place that fixes it.
  function before() {
    const w = world(), waiting = G.waitingChoices(), lines = [];
    const potions = G.view.inventory.some((i) => ["healing-potion", "greater-healing"].includes(i.id));
    if (waiting) lines.push(["upgrade", waiting > 1 ? `You have ${waiting} new abilities or talents to choose.` : "You have something new to learn.", "Choose now", () => G.go("party", { part: "growth", top: true })]);
    if (ill().length) lines.push(["bandage-roll", `${are(ill(), harmed(ill()[0])[0].id)}. A night's sleep does not cure that.`, "Go to the shrine", () => visit("inn")]);
    if (hurt().length || spent().length) lines.push(["hearts", `${hurt().length ? are(hurt(), "hurt") : "Some of your abilities are spent"}. A bed for the night is free.`, "Go to the inn", () => visit("inn")]);
    if (!potions && w.shop.length) lines.push(["health-potion", "Nobody carries a healing potion.", "Buy potions", () => { kind = "supplies"; visit("outfitter"); }]);
    if (!lines.length || !(w.activeQuest || B.ready().length || w.bounty?.available)) return null;
    return h("section.before#readinessPanel", { key: "before" }, h("h3", "Before you set out"),
      h("ul", lines.map(([picture, text, label, go]) => h("li.readiness-line", { key: label }, icon(picture), h("span", text), h("button.link", { onclick: go }, label)))));
  }
  // The two short tales that start in Briarwatch (src/courier-scene.js, src/road-story.js).
  function tales() {
    const c = G.view.chat || {}, say = (text, did) => () => void window.BriarwatchChat.send(text, { mode: "action", did }), goOn = () => G.go("adventure", { top: true });
    const out = [];
    if (c.courierAvailable && !c.courier?.resolved) out.push(B.deed({ key: "tale-courier", picture: "stabbed-note", title: "The courier at the ferry", note: "a short tale",
      about: ["A courier is being held over a toll he says he has paid. Talk, look into it, or find another way to get him out.", h("p.soft", "A little XP and gold, and the traders will think better of you.")],
      doing: c.courier?.active ? [button("Go on with it", goOn), h("button.link.small", { onclick: say("/pause", "Set this tale aside") }, "Set it aside")] : button(c.courier ? "Pick it up again" : "Go to the ferry", say("/scenario", "Go to the ferry")) }));
    const r = c.road;
    if (c.roadAvailable && r?.phase !== "complete") out.push(B.deed({ key: "tale-road", picture: "old-lantern", title: "Lantern Road", note: "a short tale",
      about: ["Tamsin's medicine wagon has lost a wheel at the east gate, and the old mill infirmary is waiting for it.", h("p.soft", "Pays 120 XP and up to 25 gold.")],
      doing: button(r ? "Pick it up again" : "Go to the east gate", say("/journey", "Go to the east gate")) }));
    if (r?.phase === "complete" && r.options?.length) out.push(B.deed({ key: "tale-road", picture: "herbs-bundle", title: "Tamsin's thanks", about: [r.options[0].description.split(":")[0] + ": a bundle of Medicinal Herbs."], doing: button("Collect the herbs", say("road:" + r.options[0].id, r.options[0].label)) }));
    return out;
  }
  function board() {
    const w = world(), quests = w.bellComplete ? w.quests : [], later = quests.filter((q) => !q.canDepart && !B.elsewhere(q) && q.id !== w.activeQuest);
    const jobs = w.sideJobs, near = jobs.filter((j) => j.canStart), far = jobs.filter((j) => !j.canStart);
    const practice = w.canPractice ? B.deed({ key: "practice", picture: "sword-brandish", title: "Practice yard", note: "free, as often as you like", about: ["Fight the guild's own people to try out what you can do. Health, items and everything you spend come back afterwards. It pays nothing."], doing: button("Start a practice fight", () => void G.send({ type: "practice" }, { did: "Start a practice fight" })) }) : null;
    const part = (key, title, rows) => (rows.some(Boolean) ? h("section.notices", { key }, title ? h("h3", title) : null, rows) : null);
    return [head("Notice board"), before(),
      w.bellComplete ? null : h("div.stack.first-things", { key: "bell" }, h("p", deserted() ? "Nothing is posted." : "Nothing is posted here yet. The whole town is waiting to hear why the ward-bell stopped. Chapters, bounties and side jobs go up once you have found out."), w.activeQuest ? null : button("Go on with the story", () => G.go("adventure", { top: true }), { cls: "is-lit" })),
      part("main", "", [B.recap(), B.resume(), B.ending(), w.bellComplete ? B.trial() : null, [...B.ready(), ...quests.filter(B.elsewhere)].map((q) => B.chapter(q, { full: true })), B.tavern()].flat()),
      part("smaller", "Smaller work", [w.bellComplete ? B.bounty() : null, near.map(B.sideJob), tales(), practice].flat()),
      part("wish", "", [B.request()]),
      part("later", "Not yet", later.map((q) => B.chapter(q, { full: true }))),
      part("far", "In other towns", far.map(B.sideJob))];
  }

  // ---------------------------------------------------------------- the inn and the shrine
  // Everyone's faces are on the poster; on a phone it shows none in town, so the inn does.
  function inn() {
    const w = world(), service = (id) => w.services.find((s) => s.id === id), needs = hurt().length || spent().length;
    const free = service("civic-rest"), room = service("inn"), cure = service("treatment"), bless = service("blessing"), gold = hero().gold;
    const healthy = () => (everyone().every((a) => a.hp >= a.maxHp) ? "Everyone slept well. Full health, and every ability is ready." : "Everyone slept.");
    const target = everyone().find((a) => a.id === blessed) || everyone()[0], holy = (a) => (a.conditions || []).some((c) => c.id === "blessed");
    return [head("Inn and shrine", !needs ? "Everyone is rested. There is no need to stay." : hurt().length ? `${are(hurt(), "hurt")}: ${hurt().map((a) => `${a.hero ? "you have" : `${firstName(a.name)} has`} ${a.hp} of ${a.maxHp}`).join(", ")}.` : "Nobody is hurt, but some of your abilities are spent.", purse()),
      h("div.guests", { key: "guests" }, everyone().map((a) => h("span.face", { key: "guest-" + a.id, data: { health: healthTone(a) } }, medallion(a), h("strong", a.hero ? a.name : firstName(a.name)), h("small", a.hp <= 0 ? "Down" : `${a.hp}/${a.maxHp}`),
        a.temporaryHp ? h("small", `+${a.temporaryHp} extra`) : null, harmed(a).map((c) => h("small.warn", titleCase(c.id)))))),
      group("sleep", "Sleep", [
        free ? row({ key: "service-civic-rest", picture: "bed", title: "The town's free beds", note: "free", data: { service: "civic-rest" }, about: ["Back to full health, with every ability ready again.", ill().length ? h("p.warn", "Sleep does not cure poison. The shrine does.") : null, spent().length ? h("p.soft", `You get back: ${listed(spent().map((r) => r.name))}.`) : null],
          doing: button("Sleep here, free", () => void move({ type: "town-service", serviceId: "civic-rest" }, healthy), { cls: needs ? "is-lit" : "" }) }) : null,
        room ? row({ key: "service-inn", picture: "night-sleep", title: "A good room each", note: `${room.cost} gold`, data: { service: "inn" }, about: [`The same, and you all wake with ${4 + Math.min(20, hero().level)} extra health on top, which fades when you next rest. You also gain a point of inspiration, which lets you roll a check twice.`,
          room.disabled ? h("p.soft", "You have had this since your last adventure. It is offered once after each.") : null],
          doing: room.disabled ? null : [button(`Take the rooms, ${room.cost} gold`, () => void move({ type: "town-service", serviceId: "inn" }, () => `Everyone slept very well. ${4 + Math.min(20, hero().level)} extra health each, and ${plural(hero().inspiration, "point")} of inspiration.`), { disabled: gold < room.cost }), short(room.cost)] }) : null,
        steady("nap", G.view.scene.canShortRest ? [{}] : [], () => "nap").map((n) => row({ key: "short-rest", picture: "campfire", title: "An hour by the fire", note: "free, once here", about: ["A short rest: spend hit dice to get some health back. Some abilities come back too.", n.gone ? h("p.soft", "You have had your hour here.") : null], doing: n.gone ? null : button("Rest a while", () => void nap()) }))
      ].flat().filter(Boolean)),
      cure || bless ? group("shrine", "The shrine", [
        cure ? row({ key: "service-treatment", picture: "healing", title: "Treatment", note: `${cure.cost} gold for everyone`, data: { service: "treatment" }, about: ["Cures poison, bleeding, fear and deafness.", ill().length ? h("p.warn", `${ill().map((a) => `${capital(you(a))}: ${harmed(a).map((c) => c.id).join(", ")}`).join(". ")}.`) : h("p.soft", "Nobody needs it now.")],
          doing: ill().length ? [button(`Get treated, ${cure.cost} gold`, () => void move({ type: "town-service", serviceId: "treatment" }, "Treated. Nobody is ill any more."), { cls: "is-lit", disabled: gold < cure.cost }), short(cure.cost)] : null }) : null,
        bless ? row({ key: "service-blessing", picture: "holy-symbol", title: "Blessing", note: `${bless.cost} gold each`, data: { service: "blessing" }, about: ["Adds 1d4 to one person's next saving throw. It waits until it is needed, then it is used up."],
          more: h("div.line-up", h("div.switch", { role: "group", aria: { label: "Who is blessed" } }, everyone().map((a) => h("button", { key: "bless-" + a.id, aria: { pressed: a.id === target.id }, onclick: turn(() => { blessed = a.id; }) }, a.hero ? "You" : firstName(a.name)))),
            holy(target) ? h("p.soft", `${are([target], "blessed")} already.`) : button(`Bless ${you(target) === "you" ? "yourself" : you(target)}, ${bless.cost} gold`, () => void move({ type: "town-service", serviceId: "blessing", targetId: target.id }, `${are([target], "blessed")}: +1d4 on the next saving throw.`), { disabled: gold < bless.cost, key: "blessBtn" }), short(bless.cost)) }) : null
      ].filter(Boolean)) : h("p.soft", { key: "empty-shrine" }, "The shrine stands open, and there is nobody in it."),
      gossip()];
  }
  // What the common room knows about the chapters that are posted.
  function gossip() {
    const quests = world().bellComplete ? world().quests : [], open = quests.filter((q) => !q.knownThreat && !q.inProgress);
    return group("gossip", "Ask around", steady("gossip", open.slice(0, 3), (q) => q.id).map((q) => row({ key: "ask-" + q.id, picture: "talk", title: q.name,
      about: [q.gone ? quests.find((x) => x.id === q.id)?.knownThreat : "Someone here has been that way."],
      doing: q.gone ? null : [button("Buy a round, 5 gold", () => void B.rumour(q), { disabled: hero().gold < 5, aria: { label: `Buy a round and ask about ${q.name}, 5 gold` } }), short(5)] })));
  }
  function nap() {
    const before = new Map(everyone().map((a) => [a.id, a.hp]));
    return move({ type: "short-rest" }, () => {
      const better = everyone().filter((a) => a.hp > before.get(a.id));
      return better.length ? `Rested. ${capital(listed(better.map((a) => `${you(a)} got ${a.hp - before.get(a.id)} health back`)))}.` : "Rested. Nobody needed the health.";
    });
  }

  // ---------------------------------------------------------------- goods
  const T = () => window.BriarwatchItems;
  const known = new WeakMap(); // who gains by a thing: worked out once for every state of the game
  const who = (item) => { if (!known.has(item)) known.set(item, T().who(item)); return known.get(item); };
  const wearable = (item) => item.comparisons?.length > 0;
  const usable = (item) => !wearable(item) || who(item).some((w) => w.can);
  const gain = (item) => Math.max(0, ...who(item).filter((w) => w.can && !w.bothHands && !w.worn).map((w) => w.gain));
  const HEALING = ["healing-potion", "greater-healing", "healers-kit"];
  const SLOT = { focus: "weapon" };
  const KINDS = [["now", "For you now"], ["weapons", "Weapons", ["weapon"]], ["armour", "Armour", ["armor", "shield"]], ["magic", "Magic", ["focus", "accessory"]], ["supplies", "Supplies", ["consumable", "tool", "material"]], ["all", "All"]];
  const goods = (market) => (market === "merchant" ? world().merchant?.stock || [] : world().shop);

  // What is worth a look now: better than what somebody wears and payable, then healing, then what to save for.
  function stocked(market) {
    const gold = hero().gold, better = goods(market).filter((i) => i.stock > 0 && wearable(i) && gain(i) > 0 && !packed(i.id)?.available).sort((a, b) => gain(b) - gain(a));
    const best = better.filter((i) => i.price <= gold), dear = better.filter((i) => i.price > gold).sort((a, b) => a.price - b.price);
    return { best, dear, healing: goods(market).filter((i) => HEALING.includes(i.id)) };
  }
  // A few of each sort, so the best sword does not push the armour off the shelf.
  function pick(items, each, most) {
    const seen = {}; return items.filter((i) => { const slot = SLOT[i.category] || i.category; seen[slot] = (seen[slot] || 0) + 1; return seen[slot] <= each; }).slice(0, most);
  }
  // A trader's few goods are all shown at once: no switch, nothing folded away.
  const few = (market) => goods(market).length <= 8;
  const showing = (market) => (few(market) ? "all" : kind);
  function sort(market) {
    const stock = goods(market), ids = (list) => list.map((i) => i.id), folded = !few(market), what = showing(market);
    if (what === "now") {
      const { best, dear, healing } = stocked(market), first = pick(best, 2, 6);
      return [{ key: "best", title: best.length ? "Better than what you wear" : "", ids: ids(first) }, { key: "more", title: "More that would suit you", ids: ids(best.filter((i) => !first.includes(i))), folded: true },
        { key: "healing", title: "Healing for the road", ids: ids(healing) }, { key: "dear", title: "Worth saving for", ids: ids(pick(dear, 1, 3)) }];
    }
    const wanted = KINDS.find(([id]) => id === what)[2], list = wanted ? stock.filter((i) => wanted.includes(i.category)) : stock;
    const gear = list.filter(wearable), fits = gear.filter(usable), gold = hero().gold;
    return [{ key: "good", title: "Better than what you wear", ids: ids(fits.filter((i) => gain(i) > 0).sort((a, b) => (a.price > gold) - (b.price > gold) || gain(b) - gain(a))) },
      { key: "goods", title: gear.length && list.length > gear.length ? "Potions and supplies" : "", ids: ids(list.filter((i) => !wearable(i))) },
      { key: "same", title: "No better than what you have", ids: ids(fits.filter((i) => gain(i) <= 0)), folded },
      { key: "later", title: "Nobody with you can use these yet", ids: ids(gear.filter((i) => !usable(i)).sort((a, b) => (a.level || 1) - (b.level || 1))), folded }];
  }
  // The shelves keep their order while the player stands there: buying something never moves the next thing away.
  function shelved(market) {
    const w = world(), key = [market, w.townId, w.cycle, showing(market), hero().level, everyone().length].join();
    if (shelves?.key !== key) shelves = { key, list: sort(market) };
    return shelves.list;
  }
  function count(id, market) {
    if (id === "now") { const { best, healing } = stocked(market); return best.length + healing.filter((i) => i.price <= hero().gold && i.stock > 0).length; }
    const wanted = KINDS.find((k) => k[0] === id)[2]; return wanted ? goods(market).filter((i) => wanted.includes(i.category)).length : goods(market).length;
  }

  const buy = (item, market, quantity) => move({ type: "buy", market, itemId: item.id, quantity }, () => {
    fresh.add(item.id);
    return `Bought${quantity > 1 ? ` ${quantity}` : ""} for ${number(item.price * quantity)} gold. You have ${packed(item.id)?.quantity || quantity} now, and ${number(hero().gold)} gold left.`;
  });
  const wear = (item, w) => move({ type: "equip", itemId: item.id, actorId: w.member.id }, () => `${w.member.hero ? "You wear" : `${firstName(w.member.name)} wears`} it now.${w.replaces ? ` The ${w.replaces} is back in the pack.` : ""}`);
  // A thing in the pack that somebody would gain by: put it on here, without going to the party page.
  function offer(item) {
    const own = packed(item.id); if (!own?.available || !wearable(item)) return null;
    const people = who(own).filter((w) => w.can && !w.bothHands && !w.worn && (fresh.has(item.id) || w.gain > 0)); if (!people.length) return null;
    return h("div.offer", h("span", fresh.has(item.id) ? "Put it on now?" : "You have one to spare."), people.map((w) => button(w.member.hero ? "Wear it yourself" : `Give it to ${firstName(w.member.name)}`, () => void wear(own, w), { cls: "btn-small", key: `wear-${item.id}-${w.member.id}` })));
  }
  function owned(item) {
    const own = packed(item.id); if (!own) return null;
    const on = (own.quantity || 0) - (own.available ?? own.quantity);
    return h("p.soft.small", `You have ${own.quantity}${on ? `, ${on === own.quantity ? "worn" : `${on} worn`}` : ""}.`);
  }
  function good(item, market) {
    const gold = hero().gold, left = item.stock, gear = wearable(item), many = gear ? 0 : Math.min(3, left, Math.floor(gold / item.price)), dear = item.price > gold;
    const label = `Buy, ${number(item.price)} gold`, can = usable(item);
    return T().row(item, {
      key: "good-" + item.id, open: () => look(item.id, market), data: { shopItem: item.id },
      note: [gear ? T().suits(item) : null, owned(item), offer(item)],
      doing: left < 1 ? h("p.soft.small", "Sold out until you finish another adventure") : [
        button(label, () => void buy(item, market, 1), { disabled: dear, key: "buy-" + item.id, cls: can ? "" : "is-odd", aria: { label: `Buy ${item.name}, ${number(item.price)} gold` } }), short(item.price),
        many > 1 ? h("button.link.small", { key: "buys-" + item.id, onclick: () => void buy(item, market, many), aria: { label: `Buy ${many} of ${item.name}, ${number(item.price * many)} gold` } }, `${many} for ${number(item.price * many)}`) : null,
        left === 1 ? h("p.soft.small", "The last one") : null]
    });
  }
  // Everything about one thing, with the same buttons.
  function look(id, market) {
    G.receipt(""); G.sheet({ id: "goodSheet", title: () => goods(market).find((i) => i.id === id)?.name || "", body: () => {
      const item = goods(market).find((i) => i.id === id); if (!item) return null;
      const own = packed(id);
      return h("div.stack", T().detail(item, { have: own ? `You have ${own.quantity}` : "", act: (w) => (own?.available && w.can && !w.worn && !w.bothHands ? button(w.member.hero ? "Wear it" : "Give it", () => void wear(own, w), { cls: "btn-small" }) : null) }),
        h("div.sheet-actions", { data: { row: "look-" + id } }, short(item.price), item.stock > 0 ? button(`Buy, ${number(item.price)} gold`, () => void buy(item, market, 1), { cls: "is-lit", disabled: item.price > hero().gold }) : h("p.soft", "Sold out until you finish another adventure.")));
    } });
  }
  function shop(market) {
    const list = shelved(market).map((s) => ({ ...s, items: s.ids.map((id) => goods(market).find((i) => i.id === id)).filter(Boolean) })), rows = (s) => s.items.map((i) => good(i, market)), found = list.some((s) => s.items.length);
    return [
      !few(market) ? h("div.switch.kinds", { key: "kinds", role: "group", aria: { label: "What to look at" } }, KINDS.map(([id, label]) => [id, label, count(id, market)]).filter(([id, , n]) => n || id === "now" || id === kind).map(([id, label, n]) => h("button", { key: "kind-" + id, data: { shopKind: id }, aria: { pressed: id === kind }, onclick: turn(() => { kind = id; shelves = null; }) }, label, n ? h("span.kind-count", srOnly(", "), String(n)) : null))) : null,
      h("div.v4-shop", { key: "shelves-" + showing(market) }, showing(market) === "now" && !list[0].items.length ? h("p.soft.shelf-none", list[3].items.length ? "Nothing here is both better than what you wear and within your purse. This is what you could save for, and what is good to have on the road." : "Nothing here is better than what you already wear.") : null,
        list.filter((s) => s.items.length).map((s) => (s.folded
          ? h("details.shelf-fold", { key: "shelf-" + s.key, data: { shopGroup: s.key } }, h("summary", `${s.title} (${s.items.length})`), h("div.things", rows(s)))
          : h("section.shelf", { key: "shelf-" + s.key, data: { shopGroup: s.key } }, s.title ? h("h3", s.title) : null, h("div.things", rows(s))))),
        found ? null : h("p.empty", "There is nothing of that sort here."))];
  }
  function outfitter() { return [head("Outfitter", "New goods come in after every adventure.", purse()), shop("town")]; }

  // ---------------------------------------------------------------- the trader on the road
  function haggled(payload) {
    const roll = payload.events.find((e) => e.type === "roll"), total = (/d20 (\d+) \+ (-?\d+)/.exec(roll?.text || "") || []).slice(1).reduce((a, b) => a + Number(b), 0);
    return `${roll?.tone === "good" ? "It worked. Everything here is 10% cheaper now." : "It did not work. The prices stay as they are."}${total ? ` You rolled ${total} and needed 13.` : ""}`;
  }
  function trader() {
    const m = world().merchant, bonus = hero().skills.persuasion.bonus, chance = Math.max(5, Math.min(95, (21 - (13 - bonus)) * 5)), shard = packed("ward-fragment")?.available > 0;
    const deals = {
      bargain: { row: { picture: window.BriarwatchStory?.odds?.({ probability: chance }) || "conversation", title: "Haggle", note: "one try", about: [`If it works, everything here is 10% cheaper while you are here. If not, prices stay as they are. You roll Persuasion ${signed(bonus)} and need 13.`] }, doing: () => button("Haggle", () => void move({ type: "bargain" }, haggled)) },
      favor: { row: { picture: "rally-the-troops", title: "Help get the wagon through", note: "once", about: ["Walk with the wagon over the open stretch. It costs a day and 2 health each. Pella gives you 5% off for good."] }, doing: () => button("Help her", () => void move({ type: "merchant-favor" }, "The wagon is through. Pella takes 5% off for you from now on.")) },
      barter: { row: { picture: "walking-boot", title: "Swap for the Wayfarer’s Boots", note: "one swap", about: ["Give Edda a Ward Crystal Fragment and 30 gold. The boots give +2 to Athletics and Survival."] }, doing: () => [button("Swap, 30 gold", () => void move({ type: "barter" }, "Swapped. The Wayfarer’s Boots are in your pack."), { disabled: !shard || hero().gold < 30 }), short(30), shard ? null : h("p.soft.small", "You have no Ward Crystal Fragment to spare. Chapters from level 4 on give you one.")] }
    };
    const open = [!m.bargained && "bargain", m.id === "caravan" && !m.favorDone && "favor", m.id === "relic" && !m.bartered && "barter"].filter(Boolean).map((id) => ({ id })), offers = steady("deal", open, (d) => d.id);
    return [head(m.name, m.personality, purse()),
      group("deal", "", offers.map((d) => row({ key: d.id, ...deals[d.id].row, doing: d.gone ? null : deals[d.id].doing() }))),
      m.bargained && !offers.some((d) => d.id === "bargain") ? h("p.soft", { key: "bargained" }, "You have haggled here. One try is all you get.") : null,
      m.favorDone && m.id === "caravan" && !offers.some((d) => d.id === "favor") ? h("p.soft", { key: "favoured" }, "Pella remembers your help: 5% off, always.") : null,
      shop("merchant"), selling("merchant")];
  }

  // ---------------------------------------------------------------- the smith
  function smith() {
    const w = world(), gold = hero().gold;
    const better = (u) => ((/(?:Fine|Masterwork) quality: ([^.]+)\./.exec(u.purpose) || [])[1] || "").replace("base AC", "AC").replace("spell attack bonus", "to hit with spells").replace(/\+(\d+) spell save DC/, "spells $1 harder to resist");
    const piece = (u) => row({ key: `upgrade-${u.itemId}-${u.actorId || "pack"}`, picture: u.picture, title: u.gone ? u.newName : u.name, data: { upgrade: u.itemId },
      about: [`${u.masterwork ? "Masterwork" : "Fine"} quality: ${T().words(better(u))}.`],
      doing: u.gone ? null : [button(`Improve, ${number(u.cost)} gold`, () => void move({ type: "upgrade", itemId: u.itemId, actorId: u.actorId }, `Done. It is a ${u.newName} now.`), { disabled: gold < u.cost, key: `up-${u.itemId}-${u.actorId || "pack"}`, aria: { label: `Improve ${u.name}${u.actorId ? ` of ${firstName(u.owner)}` : ""}, ${number(u.cost)} gold` } }), short(u.cost)] });
    const order = (a, b) => b.masterwork - a.masterwork || b.cost - a.cost, list = steady("smith", w.upgrades.map((u) => ({ ...u, picture: I.item({ name: u.name, category: packed(u.itemId)?.category }) })).sort(order), (u) => `${u.itemId}-${u.actorId}`), worn = (a) => list.filter((u) => u.actorId === a.id), spare = list.filter((u) => !u.actorId);
    return [head("Smith", "Each thing can be made better once.", purse()),
      everyone().map((a) => group("of-" + a.id, a.hero ? "Your own things" : `${firstName(a.name)}'s things`, worn(a).map(piece))),
      list.some((u) => u.actorId) ? null : h("p.soft", { key: "none" }, "Nothing you wear can be made any better."),
      fold("spare", "Spare things in the pack", spare.map(piece)),
      group("workshop", "The workshop", w.recipes.map(recipe))];
  }
  function recipe(r) {
    const made = { brew: ["Greater Healing Draught", "Brew it", "Heals about 14 (4d4+4)."], charm: ["Sentinel Charm", "Make it", "A charm to wear: +1 to every saving throw."] }[r.id] || [r.name, "Make it", ""];
    const parts = r.ingredients.map((i) => ({ ...i, name: packed(i.itemId)?.name || { "herb-bundle": "Medicinal Herbs", "ward-fragment": "Ward Crystal Fragment" }[i.itemId] || titleCase(i.itemId), have: packed(i.itemId)?.available || 0, sold: world().shop.find((s) => s.id === i.itemId && s.stock > 0) }));
    const missing = parts.filter((i) => i.have < i.quantity);
    return row({ key: "craft-" + r.id, picture: I.item({ name: made[0] }), title: made[0], note: r.itemId && packed(r.itemId) ? `you have ${packed(r.itemId).quantity}` : "", data: { recipe: r.id },
      about: [made[2], `Takes ${listed(parts.map((i) => `${i.quantity} ${i.name} (you have ${i.have})`))} and ${r.gold} gold.`,
        missing.map((i) => (i.sold ? h("p", h("button.link", { onclick: () => { kind = "supplies"; visit("outfitter"); } }, `The outfitter sells ${i.name}, ${i.sold.price} gold each`)) : h("p.soft", `${i.name}: not sold here. Adventures bring some.`)))],
      doing: [button(`${made[1]}, ${r.gold} gold`, () => void move({ type: "craft", recipeId: r.id }, () => `Made. You have ${packed(r.itemId)?.quantity || 1} now.`), { disabled: !r.ready }), missing.length ? null : short(r.gold)] });
  }

  // ---------------------------------------------------------------- companions
  const places = () => Math.max(0, 3 - G.view.party.length - world().away.length);
  function companions() {
    const w = world(), room = places();
    const nessa = w.canRecruit ? row({ key: "recruit", picture: "feather", title: "Nessa Reed", note: "a scout", about: ["She is sitting on the roadwardens' bench with her pack already on. She brings her own gear and costs nothing."], doing: button("Ask her along, free", () => void G.send({ type: "recruit", companionId: "nessa" }, { did: "Ask Nessa along" }), { cls: "is-lit" }) }) : null;
    return [head("Companions"),
      group("with", "With you", G.view.party.map((a) => companion(a, w.personal.find((q) => q.companionId === a.id)))) || h("p", { key: "alone" }, "Nobody travels with you now."),
      w.away.length ? group("away", "Away", w.away.map((a) => row({ key: "away-" + a.id, picture: I.person(a), title: a.name, note: a.role.toLowerCase(), about: [`${firstName(a.name)} has left for a while, and comes back once ${a.untilName} is done.`] }))) : null,
      nessa || w.tavern ? h("section.notices", { key: "hire" }, h("h3", "Looking for company"), nessa ? h("ul.wares", nessa) : null, B.tavern()) : null,
      room && !w.canRecruit && !w.tavern ? h("p.soft", { key: "room" }, `There is room for ${room === 1 ? "one more" : `${room} more`} in the party. People looking for work meet at the inn on tavern nights, which come at turns in the story.`) : null];
  }
  function companion(a, quest) {
    const first = firstName(a.name), about = [];
    if (a.uneasy) about.push(h("p.warn", `${first} is unhappy with how things have gone, and may leave for a while.`));
    if (!quest) return row({ key: "with-" + a.id, picture: medallion(a), title: a.name, note: a.role.toLowerCase(), about: [...about, h("p.soft", a.hired ? "Hired at a tavern night." : a.summary)], cls: "is-person" });
    // The style's bonus is fixed by the engine: src/world.js resolve-personal.
    const settle = (choice) => () => void G.send({ type: "resolve-personal", companionId: a.id, choice }, { did: `${quest.name}: ${choice}` });
    if (quest.rewarded) about.push(`${quest.name}: settled. ${first} is ${quest.style === "watchful" ? "watchful now: +1 armour" : "decisive now: +1 to hit, and spells 1 harder to resist"}.`, h("p.soft", quest.reward));
    else if (quest.canResolve) about.push(`${quest.name}: it is done, and ${first} would like to talk about what it meant. How should ${first} go on from here?`, h("p.soft", quest.reward));
    else if (quest.started) about.push(quest.goal, h("p.soft", quest.reward));
    else about.push(quest.prompt, h("p.soft", quest.reward));
    return row({ key: "with-" + a.id, picture: medallion(a), title: a.name, note: a.role.toLowerCase(), about, cls: "is-person", data: { companion: a.id },
      more: quest.canResolve ? h("div.line-up", button("Watchful, +1 armour", settle("watchful")), button("Decisive, +1 to hit", settle("decisive"))) : !quest.started ? button(`Talk with ${first}`, () => void G.send({ type: "personal", companionId: a.id }, { did: `Talk with ${first}` })) : null });
  }

  // ---------------------------------------------------------------- storage and selling
  const DEAR = ["Rare", "Epic", "Legendary"];
  let asking = null; // { id, quantity }: a sale that wants a second press, asked in the row itself
  const wanted = (item) => who(item).find((w) => w.can && w.gain > 0 && !w.worn);
  function sell(entry, market, quantity) {
    if ((DEAR.includes(entry.item.rarity) || wanted(entry.item)) && !asking) { turn(() => { asking = { id: entry.itemId, quantity }; })(); return G.announce(doubt(entry.item)); }
    const sum = entry.sellPrice * quantity; asking = null;
    return move({ type: "sell", market, itemId: entry.itemId, quantity }, () => `Sold${quantity > 1 ? ` ${quantity}` : ""} for ${number(sum)} gold. ${number(hero().gold)} gold in your purse.`);
  }
  function doubt(item) {
    const use = wanted(item), name = use && firstName(use.member.name);
    return `${use ? (use.member.hero ? "You would do better with this than with what you wear now." : `${name} would do better with this than with what ${name} wears now.`) : `This is ${item.rarity.toLowerCase()}.`} The shop does not sell it back.`;
  }
  const usesLeft = (item, charges) => (charges !== undefined && item ? h("p.soft.small", `${plural(charges, "use")} left in the open one.`) : null);
  function spare(entry, market, stores) {
    const item = entry.item, n = entry.loose, buyer = goods(market).length > 0;
    if (entry.gone) return T().row(item, { key: `spare-${entry.itemId}`, doing: h("p.soft.small", "None left in your pack") });
    // "Keep it" takes the place of the button just pressed, so a hasty second press sells nothing.
    if (asking?.id === entry.itemId) return T().row(item, { key: `spare-${entry.itemId}`, count: n, data: { spare: entry.itemId }, note: h("p.warn", doubt(item)),
      doing: [button("Keep it", turn(() => { asking = null; }), { key: "sell-" + entry.itemId }), button(`Sell ${asking.quantity > 1 ? asking.quantity : "it"}, ${number(entry.sellPrice * asking.quantity)} gold`, () => void sell(entry, market, asking.quantity), { key: "sure-" + entry.itemId })] });
    return T().row(item, { key: `spare-${entry.itemId}`, count: n, data: { spare: entry.itemId }, note: [wearable(item) ? T().suits(item) : null, entry.partial ? h("p.soft.small", `An opened kit cannot be sold. ${plural(item.charges, "use")} left in it.`) : null],
      doing: [entry.partial || !buyer ? null : button(`Sell, ${number(entry.sellPrice)} gold`, () => void sell(entry, market, 1), { key: "sell-" + entry.itemId, aria: { label: `Sell ${entry.name}, ${number(entry.sellPrice)} gold` } }),
        entry.partial || !buyer || n < 2 ? null : h("button.link.small", { key: "sells-" + entry.itemId, onclick: () => void sell(entry, market, Math.min(20, n)), aria: { label: `Sell ${Math.min(20, n)} of ${entry.name}` } }, `Sell ${Math.min(20, n)}, ${number(entry.sellPrice * Math.min(20, n))} gold`),
        stores ? button("Store", () => void move({ type: "store", itemId: entry.itemId }, () => { const kept = world().storage.find((i) => i.itemId === entry.itemId)?.quantity || 1; return `Put away. There ${kept > 1 ? `are ${kept}` : "is one"} in storage now.`; }), { cls: buyer ? "btn-small btn-quiet" : "", key: "store-" + entry.itemId, aria: { label: `Store ${entry.name}` } }) : null] });
  }
  // What nobody would miss comes first.
  function selling(market, stores = false) {
    const sort = (item) => (!wearable(item) ? "rest" : wanted(item) ? "useful" : "unused");
    const carried = world().sellable.map((e) => ({ ...e, item: packed(e.itemId) })).filter((e) => e.item).map((e) => ({ ...e, shelf: sort(e.item) })).sort((a, b) => (a.shelf === "rest" ? 0 : b.sellPrice - a.sellPrice));
    const list = steady("spare", carried, (e) => e.itemId), shelf = (key, title) => { const rows = list.filter((e) => e.shelf === key); return rows.length ? h("section.shelf", { key }, h("h3", title), h("div.things", rows.map((e) => spare(e, market, stores)))) : null; };
    if (!list.length) return stores ? h("p.empty", { key: "nothing" }, "You carry nothing to spare. What people wear has to come off first, on the party page.") : null;
    const parts = [shelf("unused", "Nobody needs these"), shelf("useful", "Somebody could use these"), shelf("rest", "Potions, tools and materials")];
    return stores ? parts : h("details.shelf-fold", { key: "selling" }, h("summary", `Sell something (${carried.length})`), parts);
  }
  function storage() {
    const n = world().storage.reduce((sum, i) => sum + i.quantity, 0), kept = stash === "away" ? steady("kept", world().storage, (i) => i.itemId) : [], sold = world().shop.length > 0;
    const tab = (id, label) => h("button", { key: "stash-" + id, aria: { pressed: stash === id }, onclick: turn(() => { stash = id; still = {}; asking = null; }) }, label);
    return [head("Storage and selling", sold ? "What you store here waits for you in every town. The shop pays about a third of the price and does not sell things back." : "What you store here waits for you in every town. There is nobody here to sell to.", purse()),
      h("div.switch", { key: "stash", role: "group", aria: { label: "Pack or storage" } }, tab("pack", `Your pack (${world().sellable.length})`), tab("away", `Storage (${n})`)),
      stash === "pack" ? selling("town", true) : kept.length ? h("div.things", { key: "kept" }, kept.map(put)) : h("p.empty", { key: "kept-none" }, "Storage is empty. Put away what you want to keep but not carry.")];
  }
  function put(i) {
    const item = { ...(packed(i.itemId) || world().shop.find((s) => s.id === i.itemId) || { comparisons: [], category: "" }), id: i.itemId, name: i.name, purpose: i.purpose };
    return T().row(item, { key: "kept-" + i.itemId, count: i.gone ? 1 : i.quantity, data: { stored: i.itemId }, note: i.gone ? null : usesLeft(item, i.charges), doing: i.gone ? h("p.soft.small", "None left in storage") : button("Take one", () => void move({ type: "retrieve", itemId: i.itemId }, `In your pack again. You carry ${(packed(i.itemId)?.quantity || 0) + 1}.`), { key: "take-" + i.itemId, aria: { label: `Take one ${i.name}` } }) });
  }

  // ---------------------------------------------------------------- the road
  // Every town is a postcard in its own inks, in the order the story reached them.
  function waits(t) {
    const w = world(), chat = G.view.chat || {}, from = w.bellComplete ? w.quests.filter((q) => q.town === t.id && (q.available || q.canDepart)) : [];
    const tale = t.id === "briarwatch" && (!chat.courier?.resolved || chat.road?.phase !== "complete");
    return [...from.map((q) => `The chapter “${q.name}” starts here.`), ...w.sideJobs.filter((j) => j.town === t.id).map((j) => `A side job: ${j.name}.`), w.tavern?.town === t.id ? "A tavern night." : "", tale ? "A short tale or two you have not played." : ""].filter(Boolean);
  }
  function road() {
    const w = world();
    return [head("The road", w.towns.length > 1 ? `Going to another town is free and takes a day.${w.towns.some((t) => !t.current && waits(t).length) ? "" : " Nothing waits for you in the others now."}` : "The bell keeps you here for now. The story opens the road to other towns."),
      h("ol.route", { key: "route" }, w.towns.map((t) => {
        return h("li.stop", { key: "stop-" + t.id, class: t.current ? "is-here" : "", data: { row: "stop-" + t.id, town: t.id } }, postcard(t.id),
          h("div.stop-words", h("h3", t.name, t.current ? h("small", "you are here") : null), t.current ? h("p.soft", w.town.description) : waits(t).map((text) => h("p", text))),
          t.current ? null : button("Travel there", () => void G.send({ type: "travel-town", townId: t.id }, { did: `Travel to ${t.name}` }), { data: { travel: t.id }, aria: { label: `Travel to ${t.name}` } }));
      }))];
  }
  const postcard = (town) => h("div.postcard", { key: "card-" + town, keep: true, data: { card: town }, aria: { hidden: true } });
  // The pictures are drawn one after another once the page stands, so opening the road does not wait for them.
  function fill() {
    const next = [...root.querySelectorAll(".postcard")].find((n) => !n.dataset.art); if (!next) return;
    const id = next.dataset.card; G.art(next, "wide", id === G.view.world.town?.id ? undefined : { scene: window.BriarwatchPlaces.TOWNS[id] || "briarwatch" });
    requestAnimationFrame(fill);
  }

  // Not in a town: where the party is, and what a way back would mean.
  function wayBack() {
    const w = world(), v = G.view, name = townName(w.townId), quest = w.quests.find((q) => q.id === w.activeQuest)?.name || (w.activeQuest === "bell" ? "The Bell Beneath Briarwatch" : "");
    if (v.combat?.active) return [head("Not now"), h("p", { key: "fight" }, "You are in the middle of a fight. The town has to wait."), h("div", { key: "toFight" }, button("Back to the fight", () => G.go("adventure", { top: true }), { cls: "is-lit" }))];
    // Side jobs and tavern nights are played inside the town itself.
    const place = v.scene.location.split(":")[0].replace(/^The /, "the "), inside = place.includes(name);
    return [head(inside ? "In the middle of something" : "On the road"),
      h("p", { key: "where" }, inside && !quest ? `You are in ${name}, and “${v.scene.title}” is not over yet.` : `You are at ${place}${quest ? `, in the middle of “${quest}”` : ""}.`),
      w.canReturn ? h("section.homeward", { key: "home", data: { row: "home" } }, postcard(w.townId), h("div.stack", h("h3", inside ? "Back to the square?" : `Back to ${name}?`), h("p", `${name} has free beds, a shrine, an outfitter, a smith and your storage. Going back takes a day.`), h("p.soft", "The story waits where you left it, and what is settled stays settled."),
          h("div.line-up", button("Go on with the story", () => G.go("adventure", { top: true }), { cls: "is-lit" }), button(inside ? "Return to the square" : `Return to ${name}`, () => void G.send({ type: "return-town" }, { did: `Return to ${name}` }), { id: "returnTown" }))))
        : h("div.stack", { key: "no-way" }, h("p", v.scene.defeat ? "Your party has fallen. The story page asks how you get up again." : "There is no way back to a town from here. This has to be played to its end first, and then the road is open again."), h("p.soft", "A town has beds, a shrine, an outfitter, a smith and your storage."), h("div", button("Go on with the story", () => G.go("adventure", { top: true }), { cls: "is-lit" })))];
  }

  // ---------------------------------------------------------------- records
  const STANDING = { wardens: ["The wardens", "ringing-bell"], trade: ["The traders", "two-coins"], wilds: ["The hill folk", "evil-tree"], wold: ["The people of the Wold", "snowflake-1"] };
  const regard = (n) => (n >= 12 ? "would do almost anything for you" : n >= 6 ? "trust you" : n >= 1 ? "think well of you" : n > -5 ? "are wary of you" : "hold things against you");
  function standing() {
    const who = (id) => STANDING[id]?.[0] || titleCase(id), all = Object.entries(world().reputation), known = all.filter(([, n]) => n);
    const others = listed(all.filter(([, n]) => !n).map(([id]) => who(id).replace(/^The/, "the")));
    return h("section.shelf", { key: "standing" }, h("h3", "What people think of you"),
      known.length ? h("ul.standing", known.map(([id, n]) => h("li", { key: "standing-" + id }, icon(STANDING[id]?.[1] || "three-friends"), h("span", h("strong", who(id)), ` ${regard(n)}${n > 0 ? `. ${number(Math.min(10, n * .5))}% off in their towns` : ""}.`), h("b", signed(n))))) : null,
      others ? h("p.soft", known.length ? `${capital(others)} have no opinion of you yet.` : "Nobody has made up their mind about you yet.") : null);
  }
  const HOW = { peaceful: "settled by talking", objective: "won by reaching the goal", force: "won by fighting", costly: "done, at a cost" };
  function records() {
    const w = world(), done = [...w.completed].reverse(), shown = allDeeds ? done : done.slice(0, 6), level = catalog?.difficulties?.find((d) => d.id === G.view.difficulty), p = G.view.progression;
    const ahead = p.advancements.filter((a) => hero().level < a.level);
    return [head("Records", `Day ${number(w.day)} of your journey.`),
      h("section.shelf", { key: "done" }, h("h3", "What you have done"),
        done.length ? h("ul.deeds-done", shown.map((q) => h("li", { key: "done-" + q.id }, icon(q.quality === "peaceful" ? "conversation" : q.quality === "costly" ? "bandage-roll" : q.quality === "objective" ? "flag-objective" : "crossed-swords"), h("span", h("strong", q.name), h("span.soft", [HOW[q.quality], q.xp || q.gold ? listed([q.xp && `${number(q.xp)} XP`, q.gold && `${number(q.gold)} gold`].filter(Boolean)) : ""].filter(Boolean).map((t) => `, ${t}`)))))) : h("p.soft", "Your first adventure is still under way."),
        done.length > 6 ? h("button.link", { aria: { expanded: allDeeds }, onclick: turn(() => { allDeeds = !allDeeds; }) }, allDeeds ? "Show only the latest" : `Show all ${done.length}`) : null,
        w.jobsDone.length ? h("p", h("strong", "Side jobs: "), `${w.jobsDone.map((j) => j.name).join(", ")}.`) : null, w.setbacks ? h("p.soft", `The party has been carried home ${w.setbacks === 1 ? "once" : `${w.setbacks} times`}.`) : null,
        w.campaignComplete || w.regionalCrisisResolved ? h("p", w.recap) : null, w.book?.waiting ? h("p.soft", `The next chapters of ${B.book(w.book.n)}, ${w.book.title}, are still being written. Everything you have stays saved.`) : w.book?.locked ? h("p.soft", w.book.note) : w.book ? h("p.soft", `${B.book(w.book.n)}, ${w.book.title}. Next chapter: ${w.book.chapter}.`) : null),
      standing(),
      ahead.length ? h("section.shelf", { key: "ahead" }, h("h3", "Still ahead for you"), h("ul.deeds-done", ahead.map((a) => h("li", { key: "ahead-" + a.level }, h("b.ahead-level", String(a.level)), h("span", h("strong", `${a.name}. `), h("span.soft", a.requirement)))))) : null,
      h("section.shelf", { key: "rules" }, h("h3", "The rules of this table"), level ? h("p", h("strong", `${level.name}. `), level.description) : null, h("div.line-up", button("Explain the rules", () => void window.BriarwatchChat.send("/rules", { mode: "question", did: "Explain the rules" })), h("button.link", { onclick: () => G.go("settings", { top: true }) }, "Settings")))];
  }

  // ---------------------------------------------------------------- the page
  function draw() {
    const list = doors(), now = (list.find(([id]) => id === part) || list[0]), pressed = root.contains(document.activeElement) && document.activeElement.closest("[data-row]")?.dataset.row;
    part = now[0]; if (part !== "outfitter" && part !== "trader") shelves = null;
    patch(root, h("div.town#townSquare", signpost(list), h("section.place#worldPanel", { data: { section: now[1].old, place: part }, aria: { labelledby: "placeTitle" } }, now[1].draw(),
      h("button.link.to-doors", { key: "to-doors", onclick: () => { const top = byId("townSquare").getBoundingClientRect().top + window.scrollY - 54; window.scrollTo({ top, behavior: G.still.matches ? "auto" : "smooth" }); byId("preparationCategories").querySelector("[aria-pressed=true]").focus({ preventScroll: true }); } }, "Back to the signpost"))));
    if (pressed) keepPlace(pressed);
    if (root.querySelector(".postcard:not([data-art])")) requestAnimationFrame(fill);
  }
  // The place stays open between visits to the page; a new town, or the way out of it, starts at its first door.
  const where = () => `${world().town?.id || "road"}:${world().merchant?.id || ""}:${state.createdAt}`;
  function enter(wanted) {
    const [name, shelf] = String(wanted || "").split("/"), id = OLD[name] || name, moved = where() !== here;
    here = where(); shelves = null; fresh = new Set(); still = {}; asking = null; G.receipt("");
    if (moved) { part = ""; picked = false; kind = "now"; stash = "pack"; allDeeds = false; }
    if (id) { part = id; picked = true; }
    if (KINDS.some(([k]) => k === shelf)) kind = shelf;
  }
  document.addEventListener("briarwatch:opened", () => { here = ""; part = ""; picked = false; });
  G.screen("prepare", { draw, enter });
})();
