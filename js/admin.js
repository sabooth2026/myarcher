import { fb, READY, SAMPLE } from "./fb.js";
import * as S from "./store.js";
import { $, html, raw, divisionOf, ageOn, nice, field } from "./util.js";
const root = $("#app"); let user = null, tab = "all", revs = [], msgs = [], flash = "", ask = "", busy = false;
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
function draw() {
  const open = msgs.filter((m) => !m.done).length, T = [["all", "Everything"], ["r", `Reviews: ${revs.length}`], ["m", `Messages: ${open}`]];
  show(html`${SAMPLE && html`<p class="flash">Sample page with made-up people. Nothing here is saved.</p>`}<h1>Waiting for you</h1><div class="pick light" role="group" aria-label="Show">${T.map(([v, l]) => html`<button data-act="tab" data-v="${v}" aria-pressed="${tab === v}">${l}</button>`)}</div>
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
  tab: (b) => { tab = b.dataset.v; draw(); }, ask: (b) => { ask = b.dataset.v || ""; draw(); },
  approve: async (b) => { const f = F(b.dataset.v); await S.approve(f, false); await load(`${f.ownerName}'s family is approved.`); },
  take: async (b) => { const f = F(b.dataset.v); await S.approve(f, true); await load(`Moved to ${f.ownerName}.`); },
  down: async (b) => { const f = F(b.dataset.v); await S.turnDown(f); await load(`Removed. ${f.ownerName} can use the rest of the account.`); },
  done: async (b) => { const m = msgs.find((x) => x.id === b.dataset.v); await S.markMessage(m.id, !m.done); await load(); }, unmsg: async (b) => { await S.removeMessage(b.dataset.v); await load("Message deleted."); },
  signin: () => fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider())
};
async function run(fn) { if (busy) return; busy = true; try { await fn(); } catch (e) { console.error(e); flash = "That didn't go through. Reload the page and try again."; draw(); } finally { busy = false; } }
root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) run(() => ACTS[b.dataset.act](b)); });
root.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; run(async () => { await S.askProof(f.dataset.id, f.elements.msg.value.trim()); await load("Saved. They'll see it when they sign in."); }); });
if (!READY) show(html`<h1>Not connected yet</h1><p>The admin page works once Firebase is connected.</p>`);
else fb.onAuthStateChanged(fb.auth, async (u) => {
  user = u;
  if (!u) return show(html`<h1>Admin</h1><p>Sign in on the <a href="app.html?go=in">sign-in page</a> first, then come back here.</p>`);
  try { if (!(await S.amAdmin(u))) return show(html`<h1>Admin</h1><p>This account isn't an admin.</p><p class="hint">Signed in as ${u.email}. Account ID: ${u.uid}</p>`); await load(); }
  catch (e) { console.error(e); show(html`<h1>We couldn't load this page</h1><p>Check your internet and reload.</p>`); }
});
