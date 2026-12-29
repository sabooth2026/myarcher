import { fb, READY, SAMPLE } from "./fb.js";
import * as S from "./store.js";
import * as R from "./results.js";
import { $, html, raw, clean, divisionOf, ageOn, nice, today, field } from "./util.js";
const root = $("#app"); let user = null, tab = "all", revs = [], msgs = [], flash = "", ask = "", busy = false, page = "wait", tours = null, ready = null, all = false, who = null, link = "", q = "", sq = "", more = 20, linking = false, posted = null, site = "BetweenEnds", oops = "", turn = 0;
const when = (t) => t && t.seconds ? new Date(t.seconds * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "today";
const show = (h) => { root.innerHTML = h; };
const mailto = (to, s, b = "") => `mailto:${to}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`;
function review(f) {
  const held = f.kids.filter((k) => k.status === "hold"), claimed = held.filter((k) => k.claim), first = held.map((k) => k.first).join(" and ") || "archer", me = (a) => ask === a + f.id;
  const reason = claimed.length ? "Archer already claimed" : held.some((k) => k.holdReason === "name") ? "Different last name" : "Needs a look";
  return html`<section class="card"><div><p class="tag">${reason}</p><h2>${f.ownerName}</h2><p class="hint">${f.ownerEmail}. Joined ${when(f.createdAt)}, flagged ${when(f.flaggedAt)}.</p><p><b>Their note:</b> ${f.note || "None yet."}</p>${f.adminMsg && html`<p><b>You asked:</b> ${f.adminMsg}</p>`}</div>
  <div><ul class="rows">${f.kids.map((k) => html`<li><div><b>${k.first} ${k.last}</b><span>${divisionOf(k)}, born ${nice(k.birthday)} (${ageOn(k.birthday)}), ${k.state}</span>${k.claim && html`<span>Same name and birthday as an archer in <b>${k.other ? k.other.ownerName : "another"}</b>'s family${k.other ? html` (<a href="${mailto(k.other.ownerEmail, "A question about your MyArcher account")}">${k.other.ownerEmail}</a>)` : ""}</span>`}</div><span class="tools">${k.status === "hold" ? "On hold" : "In family"}</span></li>`)}</ul>
  ${me("take") ? html`<p class="flash warn">This deletes ${first} and the saved scores and pins from ${claimed[0].other ? claimed[0].other.ownerName : "the other"}'s family for good.</p><div class="acts"><button class="btn red" data-act="take" data-v="${f.id}">Yes, move ${first}</button><button class="btn line" data-act="ask">Cancel</button></div>`
    : me("down") ? html`<div class="acts"><button class="btn red" data-act="down" data-v="${f.id}">Yes, remove ${first}</button><button class="btn line" data-act="ask">Cancel</button></div>`
    : me("proof") ? html`<form data-form="proof" data-id="${f.id}">${field("msg", "What do you need from them?", { type: "textarea", attrs: 'rows="3" maxlength="500"', value: f.adminMsg || `Please tell us how you are related to ${first}.`, hint: "They see this when they sign in. Don't ask for photos of a child's ID here." })}<div class="acts"><button class="btn navy">Save message</button><button type="button" class="btn line" data-act="ask">Cancel</button></div></form>`
    : html`<div class="acts">${claimed.length ? html`<button class="btn blue" data-act="ask" data-v="take${f.id}">Give ${first} to ${f.ownerName.split(" ")[0]}</button>` : html`<button class="btn blue" data-act="approve" data-v="${f.id}">Approve all</button>`}<button class="btn line" data-act="ask" data-v="proof${f.id}">Ask for proof</button><button class="btn line danger" data-act="ask" data-v="down${f.id}">Remove ${first}</button></div>`}</div></section>`;
}
const nav = () => html`<nav class="admnav" aria-label="Admin">${[["wait", "Waiting for you"], ["res", "Tournament results"]].map(([v, l]) => html`<button data-act="page" data-v="${v}" ${raw(page === v ? 'aria-current="page"' : "")}>${l}</button>`)}</nav>`;
const n = (x) => Number(x).toLocaleString("en-US"), many = (x, w) => `${n(x)} ${w}${x === 1 ? "" : "s"}`;
const say = (m) => { flash = m; const p = $("[data-say]"); if (p) p.textContent = m; };
const real = () => tours.filter((t) => !t.id.startsWith("_"));
function hits() {
  if (!q.trim()) return "";
  if (oops) return html`<p class="hint">${oops}</p>`; if (!posted) return html`<p class="hint">Searching ${site}…</p>`;
  const l = posted.filter((t) => R.matches(t, q)), have = real();
  return html`<p class="hint">${l.length ? `${many(l.length, "tournament")}, newest first` : "No tournament matches that. Try fewer words, or paste a link."}</p>
  <ul class="rows hits">${l.slice(0, more).map((t) => html`<li><div><b>${t.name}</b><span>${nice(t.start)}${t.location ? `, ${t.location}` : ""}</span></div>${R.savedAs(t, have) ? html`<span class="note">Already saved</span>` : t.phase === "upcoming" || t.start > today() ? html`<span class="note">Not shot yet</span>` : t.phase === "live" ? html`<span class="note">Still being shot</span>` : html`<button class="btn line" data-act="get" data-v="${t.id}" aria-label="Get scores from ${t.name}">Get scores</button>`}</li>`)}</ul>${l.length > more && html`<button class="link" data-act="morehits">Show more</button>`}`;
}
function savedList() {
  const list = real(), l = list.filter((t) => R.matches(t, sq)), cut = !all && !sq.trim() ? l.slice(0, 8) : l;
  if (!list.length) return html`<p>No tournaments saved yet.</p>`;
  if (!l.length) return html`<p>No saved tournament matches that. Search above to add it.</p>`;
  return html`<ul class="rows">${cut.map((t) => html`<li><div><b>${t.name}</b><span>${nice(t.start)}${t.location ? `, ${t.location}` : ""}. ${many(t.people || 0, "archer")}</span></div><span class="tools">${ask === "rm" + t.id ? html`<button class="link red" data-act="rm" data-v="${t.id}">Yes, remove it</button><button class="link" data-act="ask">Keep</button>` : html`<button class="link" data-act="dl" data-v="${t.id}">Download</button>${/^[bea]-/.test(t.id) && html`<button class="link" data-act="update" data-v="${t.id}">Update</button>`}<button class="link red" data-act="ask" data-v="rm${t.id}">Remove</button>`}</span></li>`)}</ul>${!sq.trim() && list.length > 8 && html`<button class="link" data-act="all">${all ? "Show fewer" : `Show ${list.length - 8} more`}</button>`}`;
}
function drawResults() {
  const list = real(), stuck = [...new Set(list.map((t) => t.load).filter(Boolean))];
  show(html`${SAMPLE && html`<p class="flash">Sample page with made-up results. Nothing here is saved.</p>`}${nav()}
  <div class="headrow"><div><h1>Tournament results</h1><p class="hint">${many(list.length, "tournament")}, ${many(list.reduce((a, t) => a + (t.rows || 0), 0), "row")}. Only admins can see the full lists.</p></div>${list.length > 0 && html`<button class="btn line" data-act="dlall">Download all scores (CSV)</button>`}</div>
  <p class="${flash ? "flash" : ""}" role="status" data-say>${flash}</p>
  ${stuck.map((l) => html`<p class="flash warn">A load didn't finish. ${list.filter((t) => t.load === l).map((t) => t.name).slice(0, 2).join(" and ")}${list.filter((t) => t.load === l).length > 2 ? " and others" : ""} can't be searched fully yet. <button class="link" data-act="resume" data-v="${l}">Finish loading</button></p>`)}
  <section class="box"><h2>Add a tournament</h2>${ready ? html`${ready.map((t, i) => { const s = t.sum; return html`<div class="readyrow"><b>${t.name}</b><span>${nice(t.start)}. ${many(s.rows, "row")}, ${many(s.divisions, "division")}, ${many(s.usable, "score")} families can add.${tours.some((h) => h.id === t.id || (h.name === t.name && h.start === t.start)) ? " Already saved, so this replaces it." : ""}</span>${t.source !== "file" && field("set" + i, "Indoor or outdoor?", { opts: ["Indoor", "Outdoor"], value: t.setting, attrs: "" })}</div>`; })}<div class="acts"><button class="btn gold" data-act="save">Save ${ready.length === 1 ? "all scores" : `all ${ready.length} tournaments`}</button><button class="btn line" data-act="cancel">Cancel</button></div>`
    : html`<p>Pick where the results are posted, search, then save the scores here.</p><div class="pick light" role="group" aria-label="Where to search">${["BetweenEnds", "Eyes on Score"].map((x) => html`<button data-act="site" data-v="${x}" aria-pressed="${x === site}">${x}</button>`)}</div><div class="searchbox">${field("q", "Tournament name, place or year", { type: "search", value: q, attrs: 'data-find="q" autocomplete="off" placeholder="Try USAT, Texas or 2026 JOAD"' })}</div><div data-hits aria-live="polite">${hits()}</div>
    ${linking && html`<form data-form="link" class="linkrow gap">${field("link", "BetweenEnds results link", { type: "url", value: link, attrs: 'placeholder="https://www.betweenends.com/tournament/…"' })}<button class="btn navy">Check this link</button></form>`}
    <p class="links">Can't find it? <button class="link" data-act="linking">Paste a link</button> <label class="link filelink">Upload a CSV<input type="file" accept=".csv,.gz,text/csv" data-file></label></p>`}</section>
  <div class="headrow savedhead"><h2>Saved tournaments</h2>${list.length > 0 && field("sq", "Search saved tournaments", { type: "search", value: sq, attrs: 'data-find="sq" autocomplete="off"' })}</div><div data-saved>${savedList()}</div>
  <h2 class="gap">Take someone off the list</h2><p>When a person asks not to be listed, remove their name from every tournament here. It stays off when you add new ones.</p>
  ${who ? (who.hits.length ? html`<div class="box"><p><b>${who.name}</b> is in ${many(who.hits.length, "tournament")}: ${who.hits.map((h) => h.t.name).join("; ")}. This removes everyone with that exact name.</p><div class="acts"><button class="btn red" data-act="off">Yes, remove this name</button><button class="btn line" data-act="cancelwho">Cancel</button></div></div>` : html`<p class="flash">No one named ${who.name} is in the saved results. <button class="link" data-act="cancelwho">Search again</button></p>`) : html`<form data-form="who" class="linkrow">${field("who", "Archer's full name", { attrs: 'maxlength="90"' })}<button class="btn line">Find this name</button></form>`}`);
}
const save = (text, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
const refresh = async (m = "") => { tours = await R.tournaments(); flash = m; ask = ""; draw(); };
const prep = (l) => { ready = l.map((t) => ({ ...t, sum: R.summary(t) })); flash = ""; draw(); scrollTo(0, 0); };
const T = (id) => tours.find((t) => t.id === id);
function draw() {
  if (page === "res") return drawResults();
  const open = msgs.filter((m) => !m.done).length, T = [["all", "Everything"], ["r", `Reviews: ${revs.length}`], ["m", `Messages: ${open}`]];
  show(html`${SAMPLE && html`<p class="flash">Sample page with made-up people. Nothing here is saved.</p>`}${nav()}<h1>Waiting for you</h1><div class="pick light" role="group" aria-label="Show">${T.map(([v, l]) => html`<button data-act="tab" data-v="${v}" aria-pressed="${tab === v}">${l}</button>`)}</div>
  ${flash && html`<p class="flash" role="status">${flash}</p>`}
  ${tab !== "m" && (revs.length ? revs.map(review) : html`<p>No accounts to review.</p>`)}
  ${tab !== "r" && html`<h2 class="gap">Messages from Contact us</h2>${msgs.length ? html`<ul class="rows">${msgs.map((m) => html`<li class="${m.done ? "done" : ""}"><div><b>${m.topic}</b><p class="msg">${m.message}</p><span>${m.name}, ${m.email}, ${when(m.at)}</span></div><span class="tools"><a href="${mailto(m.email, "MyArcher: " + m.topic, `\n\nYou wrote:\n${m.message}`)}">Reply by email</a><button class="link" data-act="done" data-v="${m.id}">${m.done ? "Mark not done" : "Mark done"}</button>${m.done && html`<button class="link red" data-act="unmsg" data-v="${m.id}">Delete</button>`}</span></li>`)}</ul>` : html`<p>No messages.</p>`}`}`);
}
async function load(msg = "") {
  [revs, msgs] = await Promise.all([S.reviews(), S.messages()]);
  msgs.sort((a, b) => a.done - b.done || (b.at?.seconds || 0) - (a.at?.seconds || 0)); revs.sort((a, b) => (a.flaggedAt?.seconds || 0) - (b.flaggedAt?.seconds || 0));
  flash = msg; ask = ""; draw();
}
const F = (id) => revs.find((f) => f.id === id);
const ACTS = {
  page: async (b) => { page = b.dataset.v; flash = ""; ask = ""; if (page === "res" && !tours) { show(html`<p class="loading">Loading…</p>`); tours = await R.tournaments(); } draw(); },
  site: (b) => { site = b.dataset.v; posted = null; oops = ""; more = 20; draw(); $("#f-q").focus(); find(); },
  linking: () => { linking = !linking; draw(); if (linking) $("#f-link").focus(); }, morehits: () => { more += 20; $("[data-hits]").innerHTML = hits(); },
  get: async (b) => { const t = posted.find((x) => x.id === b.dataset.v); ready = null; say(`Reading ${t.name}…`); scrollTo(0, 0); prep(await R.fetchOne(t.id, say)); },
  save: async () => { ready.forEach((t, i) => { const x = $("#f-set" + i); if (x) t.setting = x.value; }); const l = ready, count = l.length; ready = null; draw(); scrollTo(0, 0); say("Saving…"); try { await R.save(l, tours, say); await refresh(count === 1 ? `${l[0].name} is saved. Families can find it now.` : `${count} tournaments are saved. Families can find them now.`); } catch (e) { await R.tournaments().then((t) => { tours = t; }).catch(() => {}); throw e; } },
  cancel: () => { ready = null; flash = ""; draw(); }, all: () => { all = !all; draw(); }, cancelwho: () => { who = null; draw(); },
  resume: async (b) => { await R.resume(tours, b.dataset.v, say); await refresh("The load is finished."); },
  update: async (b) => { const t = T(b.dataset.v); say(`Reading ${t.name}…`); prep((await R.fetchOne(t.id, say)).map((x) => ({ ...x, setting: t.setting }))); window.scrollTo(0, 0); },
  dl: async (b) => { const t = T(b.dataset.v); save(await R.csvOf([t]), `${t.name.replace(/[^\w. -]+/g, "").trim()}.csv`); say(`${t.name} is downloaded.`); },
  dlall: async () => { save(await R.csvOf(tours.filter((t) => !t.id.startsWith("_")), say), "MyArcher all scores.csv"); say("Every tournament is downloaded. The file has kids' names in it, so keep it private."); },
  rm: async (b) => { const t = T(b.dataset.v); ask = ""; draw(); await R.removeTournament(t, say); await refresh(`${t.name} is removed. Scores families already added stay with them.`); },
  off: async () => { const w = who; who = null; draw(); say("Removing…"); await R.removePerson(w.name, w.hits); await refresh(`${w.name} is off the list.`); },
  tab: (b) => { tab = b.dataset.v; draw(); }, ask: (b) => { ask = b.dataset.v || ""; draw(); },
  approve: async (b) => { const f = F(b.dataset.v); await S.approve(f, false); await load(`${f.ownerName}'s family is approved.`); },
  take: async (b) => { const f = F(b.dataset.v); await S.approve(f, true); await load(`Moved to ${f.ownerName}.`); },
  down: async (b) => { const f = F(b.dataset.v); await S.turnDown(f); await load(`Removed. ${f.ownerName} can use the rest of the account.`); },
  done: async (b) => { const m = msgs.find((x) => x.id === b.dataset.v); await S.markMessage(m.id, !m.done); await load(); }, unmsg: async (b) => { await S.removeMessage(b.dataset.v); await load("Message deleted."); },
  signin: () => fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider())
};
const paint = () => { const h = $("[data-hits]"); if (h) h.innerHTML = hits(); };
// BetweenEnds is one list, read once. Eyes on Score is searched a moment after the typing stops.
async function find() {
  const mine = ++turn, at = site; oops = ""; if (at !== "BetweenEnds") posted = null; paint();
  if (q.trim().length < 2 || posted) return;
  if (at !== "BetweenEnds") { await new Promise((ok) => setTimeout(ok, 400)); if (mine !== turn) return; }
  try { const l = await (at === "BetweenEnds" ? R.betweenEnds() : R.eyesOnScore(q)); if (at === site && (mine === turn || at === "BetweenEnds")) posted = l; } catch (e) { if (mine === turn) oops = typeof e === "string" ? e : `We couldn't reach ${at}. Try again in a minute, or upload a CSV.`; }
  if (at === site) paint();
}
async function run(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { if (typeof e !== "string") console.error(e); flash = typeof e === "string" ? e : /resource-exhausted/.test(e.code || "") ? "The free plan's daily limit is used up. It resets overnight. Come back then and click Finish loading." : "That didn't go through. Reload the page and try again."; draw(); } finally { busy = false; } }
root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) run(() => ACTS[b.dataset.act](b)); });
root.addEventListener("input", (e) => {
  const f = e.target.dataset.find; if (!f) return;
  if (f === "sq") { sq = e.target.value; $("[data-saved]").innerHTML = savedList(); return; }
  q = e.target.value; more = 20; find();
});
root.addEventListener("change", (e) => { const i = e.target; if (!i.matches("[data-file]") || !i.files[0]) return; const file = i.files[0]; run(async () => { say("Reading the file…"); prep(await R.fromCsv(await (/\.gz$/i.test(file.name) ? new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))) : file).text())); }); });
root.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; run(async () => {
  if (f.dataset.form === "link") { link = f.elements.link.value.trim(); if (!link) throw "Paste a link first."; say("Reading the tournament…"); const got = await R.fromLink(link, say); link = ""; linking = false; prep(got); return; }
  if (f.dataset.form === "who") { const name = clean(f.elements.who.value); if (!name) throw "Enter a full name."; say("Looking…"); who = { name, hits: await R.findPerson(name, tours.filter((t) => !t.id.startsWith("_"))) }; flash = ""; draw(); return; }
  await S.askProof(f.dataset.id, f.elements.msg.value.trim()); await load("Saved. They'll see it when they sign in."); }); });
if (!READY) show(html`<h1>Not connected yet</h1><p>The admin page works once Firebase is connected.</p>`);
else fb.onAuthStateChanged(fb.auth, async (u) => {
  user = u;
  if (!u) return show(html`<h1>Admin</h1><p>Sign in on the <a href="app.html?go=in">sign-in page</a> first, then come back here.</p>`);
  try { if (!(await S.amAdmin(u))) return show(html`<h1>Admin</h1><p>This account isn't an admin.</p><p class="hint">Signed in as ${u.email}. Account ID: ${u.uid}</p>`); await load(); }
  catch (e) { console.error(e); show(html`<h1>We couldn't load this page</h1><p>Check your internet and reload.</p>`); }
});
