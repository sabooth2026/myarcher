import { fb, READY, SAMPLE } from "./fb.js";
import * as S from "./store.js";
import { $, html, raw, clean, norm, today, nice, parse, ageOn, divisionOf, distanceOf, place, field, STATES, BOWS, PINS } from "./util.js";
const root = $("#app");
let admin = false, user = null, fam = null, fams = [], invites = [], kid = 0, tab = "home", busy = false, edit = null, group = "", flash = "", found = null, signMode = "create", sure = "";
const K = () => fam.kids[kid], owner = () => fam.me.role === "owner", locked = () => fam.status !== "ok" || (K() && K().status !== "ok");
const show = (h) => { root.innerHTML = h; };
const msgOf = (e) => ({
  "auth/email-already-in-use": "That email already has an account. Choose Sign in.", "auth/invalid-credential": "That email and password don't match.", "auth/wrong-password": "That email and password don't match.", "auth/user-not-found": "That email and password don't match.",
  "auth/weak-password": "Please choose a stronger password.", "auth/too-many-requests": "Too many tries. Wait a few minutes and try again.", "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups, or use your email.", "auth/requires-recent-login": "For safety, sign out and back in, then try again.", unavailable: "No connection. Check your internet and try again."
}[e && e.code] || "That didn't go through. Please try again.");
const errLine = html`<p class="error" role="alert" hidden></p>`;
const steps = (n) => html`<div class="steps"><span>Step ${n} of 4</span><div aria-hidden="true">${[1, 2, 3, 4].map((i) => html`<i class="${i <= n ? "on" : ""}"></i>`)}</div></div>`;
const btn = (label, act, cls = "", extra = "") => html`<button type="button" class="btn ${cls}" data-act="${act}" ${raw(extra)}>${label}</button>`;

/* ---------- Sign in and set up ---------- */
function signView() {
  const create = signMode === "create";
  show(html`<div class="narrow">${create && steps(1)}<h1>${create ? "Create your family account" : "Sign in"}</h1>
    <p class="lead">${create ? "A parent or adult archer sets this up. You add the kids later." : "Welcome back."}</p>
    ${btn("Continue with Google", "google", "line wide")}<p class="or">or use your email</p>
    <form data-form="sign" novalidate>${create && field("name", "Your name", { attrs: 'autocomplete="name" maxlength="80"' })}
      ${field("email", "Email", { type: "email", attrs: 'autocomplete="email" maxlength="120"' })}
      ${field("password", "Password", { type: "password", hint: create ? "At least 8 characters." : "", attrs: `autocomplete="${create ? "new-password" : "current-password"}"` })}
      ${create && html`<label class="check"><input type="checkbox" name="adult"><span>I'm 18 or older, or my family invited me.</span></label>`}${errLine}
      <button class="btn gold wide">${create ? "Continue" : "Sign in"}</button></form>
    <p class="after">${create ? html`Already have an account? <button class="link" data-act="mode" data-v="in">Sign in</button>` : html`New here? <button class="link" data-act="mode" data-v="create">Create an account</button><br><button class="link" data-act="reset">Forgot your password?</button>`}</p></div>`);
}
const verifyView = () => show(html`<div class="narrow"><h1>Check your email</h1><p class="lead">We sent a link to <b>${user.email}</b>. Open it, then come back here. If you don't see it, look in your spam folder.</p>${errLine}
  ${btn("I opened the link", "verified", "gold wide")}<p class="after"><button class="link" data-act="resend">Send it again</button> &nbsp; <button class="link" data-act="signout">Use a different email</button></p></div>`);
const inviteView = () => show(html`<div class="narrow"><h1>You're invited</h1>${invites.map((i) => html`<section class="box"><h2>${i.familyName}'s family</h2><p>${i.role === "parent" ? "Join as a parent. You'll see every archer in the family." : `Join as an archer. You'll see ${i.archerName}'s profile.`}</p>
  <form data-form="accept" data-id="${i.id}">${field("name", "Your name", { value: user.displayName || "", attrs: 'maxlength="80"' })}${errLine}<button class="btn gold">Join</button></form></section>`)}
  <p class="after"><button class="link" data-act="skipinvite">Set up my own family instead</button></p></div>`);
const permitView = () => show(html`<div class="narrow">${steps(2)}<h1>Your permission comes first</h1><p class="lead">Here is what we keep about a child, and why.</p>
  <dl class="why">${[["Name and birthday", "To set the age division and keep one profile per archer. Only your family and our reviewers see the birthday."], ["State, bow and member numbers", "To fill in the profile and remind you about renewals."], ["Scores, practice and pins", "To show the season and draw charts."]].map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl>
  <p>Other families cannot see your archers.</p>
  <form data-form="permit">${!user.displayName && field("name", "Your name", { attrs: 'autocomplete="name" maxlength="80"' })}<label class="check"><input type="checkbox" name="a"><span>I am 18 or older, and the parent or legal guardian of any child I add. I give permission to keep this information.</span></label>
  <label class="check"><input type="checkbox" name="b"><span>I agree to the <a href="terms.html" target="_blank">terms</a> and <a href="privacy.html" target="_blank">privacy policy</a>.</span></label>${errLine}
  <button class="btn gold wide">I give permission</button></form><p class="hint">You can delete everything at any time.</p></div>`);

/* ---------- Archer ---------- */
const numRows = (n = {}) => [["usa", "USA Archery"], ["nfaa", "NFAA"], ["s3da", "S3DA"]].map(([k, l]) => html`<div class="numrow">${field(k, l + " number", { value: n[k] || "", attrs: 'maxlength="30"' })}${field(k + "Exp", "Expires", { type: "date", value: n[k + "Exp"] || "" })}</div>`);
const archerView = (first) => show(html`<div class="narrow">${first && steps(3)}<h1>${first ? "Add your first archer" : "Add an archer"}</h1><p class="lead">Kids and parents can both be archers.</p>
  <form data-form="archer"><div class="two">${field("first", "First name", { attrs: 'maxlength="40"' })}${field("last", "Last name", { attrs: 'maxlength="40"' })}</div>
  <div class="two">${field("birthday", "Birthday", { type: "date", attrs: `max="${today()}"` })}${field("state", "Home state", { opts: STATES, value: "Texas" })}</div>${field("bow", "Bow style", { opts: BOWS })}
  <details><summary>Member numbers (you can add these later)</summary>${numRows()}</details><p class="hint">Check the name and birthday. They can't be changed later without our help.</p>${errLine}
  <button class="btn gold wide">Save archer</button></form>${!first && html`<p class="after"><button class="link" data-act="tab" data-v="home">Cancel</button></p>`}</div>`);

/* ---------- Family screens ---------- */
const TABS = [["home", "Home"], ["scores", "Scores"], ["practice", "Practice"], ["pins", "Pins"], ["family", "Family"]];
function frame(body) {
  const k = K();
  return html`${SAMPLE && html`<p class="sample">This is a sample with made-up people. Nothing here is saved. <a href="app.html">Start your own</a></p>`}
  <header class="hero"><svg aria-hidden="true" viewBox="0 0 240 240"><circle cx="120" cy="120" r="119" fill="#0B4F8C"/><circle cx="120" cy="120" r="94" fill="#3F9BE0"/><circle cx="120" cy="120" r="70" fill="#E4432F"/><circle cx="120" cy="120" r="44" fill="#FFC72C"/></svg>
    <div class="wrap"><div class="bar"><a class="logo" href="index.html">MyArcher</a><nav class="top" aria-label="Main">${TABS.map(([v, l]) => html`<button data-act="tab" data-v="${v}" ${raw(tab === v ? 'aria-current="page"' : "")}>${l}</button>`)}</nav>${admin && html`<a class="adminlink" href="admin.html${SAMPLE ? "?sample=admin" : ""}">Admin</a>`}</div>
    ${(fam.kids.length > 1 || fams.length > 1) && html`<div class="kids" role="group" aria-label="Choose an archer">${fam.kids.map((x, i) => html`<button data-act="kid" data-v="${i}" aria-pressed="${i === kid}">${x.first}</button>`)}${fams.length > 1 && fams.filter((f) => f.id !== fam.id).map((f) => html`<button data-act="fam" data-v="${f.id}">${f.ownerName}'s family</button>`)}</div>`}
    ${k ? html`<h1>${k.first} ${k.last}</h1><p>${divisionOf(k)}, ${k.state}</p>${stats(k)}` : html`<h1>Your family</h1>`}</div></header>
  <main class="wrap body">${flash && html`<p class="flash" role="status">${flash}</p>`}${fam.status !== "ok" && tab !== "home" && html`<p class="flash warn">Your account is under review, so adding is paused. <button class="link" data-act="tab" data-v="home">See why</button></p>`}${body}</main>
  <nav class="tabs" aria-label="Sections">${TABS.map(([v, l]) => html`<button data-act="tab" data-v="${v}" ${raw(tab === v ? 'aria-current="page"' : "")}>${l}</button>`)}</nav>`;
}
const bestOf = (k, per) => Math.max(0, ...k.scores.filter((s) => !per || s.per === per).flatMap((s) => s.rounds));
const mainPer = (k) => { const c = {}; k.scores.forEach((s) => c[s.per] = (c[s.per] || 0) + 1); return +Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 0; };
const stats = (k) => { const p = mainPer(k); return html`<div class="stats"><div><b>${p ? bestOf(k, p) : "0"}</b><span>${p ? `Best round of ${p}` : "Best round"}</span></div><div><b>${k.scores.filter((s) => s.kind === "tournament").length}</b><span>Tournaments</span></div><div><b>${k.pins.length}</b><span>Pins</span></div></div>`; };
function todos(k) {
  const o = [], n = k.nums || {}, soon = new Date(); soon.setDate(soon.getDate() + 45);
  if (!n.usa && !n.nfaa && !n.s3da) o.push(html`<button class="link" data-act="edit" data-v="nums">Add ${k.first}'s member numbers</button>`);
  for (const [e, l] of [["usaExp", "USA Archery"], ["nfaaExp", "NFAA"], ["s3daExp", "S3DA"]]) if (n[e] && parse(n[e]) < soon) o.push(html`${l} membership ${n[e] < today() ? "expired" : "expires"} ${nice(n[e])}`);
  if (!k.scores.length) o.push(html`<button class="link" data-act="tab" data-v="scores">Add a first score</button>`);
  if (k.goal && k.goal.score) { const b = bestOf(k, k.goal.per), left = k.goal.score - b; o.push(left > 0 ? html`Goal of ${k.goal.score}: ${b ? `${left} point${left === 1 ? "" : "s"} to go` : `no rounds of ${k.goal.per} yet`}` : html`Goal of ${k.goal.score} reached. <button class="link" data-act="edit" data-v="goal">Set a new one</button>`); }
  else if (k.scores.length) o.push(html`<button class="link" data-act="edit" data-v="goal">Set a goal score</button>`);
  return o;
}
const row = (s, tools) => html`<li><div><b>${s.name}</b><span>${nice(s.date)}${s.place ? `, ${place(s.place)}${s.of ? ` of ${s.of}` : ""}` : ""}${s.xs != null ? `, ${s.xs} Xs` : ""}</span>${tools && html`<span>${s.rounds.length > 1 ? `Rounds: ${s.rounds.join(", ")}. ` : ""}${s.src ? "From posted results. " : ""}${s.setting}${distanceOf(s) ? ` at ${distanceOf(s)}m` : ""}, out of ${s.per}${s.division ? `, ${s.division}` : ""}</span><span class="tools">${s.link && html`<a href="${s.link}" target="_blank" rel="noopener noreferrer">Posted results</a>`}${!locked() && html`${!s.src && html`<button class="link" data-act="editscore" data-v="${s.id}">Edit</button>`}${del("scores", s.id)}`}</span>`}</div><strong>${s.total}</strong></li>`;
const del = (kind, id) => sure === id ? html`<button class="link red" data-act="del" data-kind="${kind}" data-v="${id}">Yes, delete</button><button class="link" data-act="sure" data-v="">Keep</button>` : html`<button class="link" data-act="sure" data-v="${id}">Delete</button>`;
function chart(k) {
  const gs = {}; k.scores.forEach((s) => (gs[`${s.setting}|${s.per}`] ||= []).push(s));
  const keys = Object.keys(gs).sort((a, b) => gs[b].length - gs[a].length); if (!keys.length) return "";
  const g = gs[group] ? group : keys[0], [set, per] = g.split("|"), byDay = {};
  gs[g].forEach((s) => { const d = distanceOf(s), p = byDay[`${s.date}|${d}`] ||= [s.date, -1, d, s], m = Math.max(...s.rounds); if (m > p[1]) { p[1] = m; p[3] = s; } });
  const pts = Object.values(byDay).sort((a, b) => a[0].localeCompare(b[0]) || a[2] - b[2]).slice(-8), last = pts[pts.length - 1], far = pts.some((p) => p[2]), yr = (i) => pts[i][0].slice(0, 4), years = yr(0) !== yr(pts.length - 1), v = pts.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(3, (hi - lo) * .15);
  const X = (i) => pts.length === 1 ? 50 : 6 + i * 88 / (pts.length - 1), Yy = (n) => 78 - (n - lo + pad) / (hi - lo + 2 * pad) * 62;
  return html`<section class="chart"><h2>${set} rounds, out of ${per}</h2><p>Best round each day${pts.length === 8 ? ", last 8 days shot" : ""}. Tap a score to see the tournament.</p>
    ${keys.length > 1 && html`<div class="pick" role="group" aria-label="Choose a chart">${keys.map((x) => html`<button data-act="group" data-v="${x}" aria-pressed="${x === g}">${x.replace("|", " ")}</button>`)}</div>`}
    <div class="plot${far ? " far" : ""}${years ? " years" : ""}" role="group" aria-label="Scores, oldest first"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.map((p, i) => `${X(i)},${Yy(p[1])}`).join(" ")}" fill="none" stroke="#FFC72C" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>
    ${pts.map((p, i) => html`<button type="button" data-dot data-name="${p[3].name}" data-sub="${about(p)}" data-score="${p[1]}" aria-pressed="${i === pts.length - 1}" aria-label="${p[1]}, ${p[3].name}, ${about(p)}" style="left:${X(i)}%;top:${Yy(p[1])}%;width:${pts.length > 1 ? `min(56px, ${88 / (pts.length - 1)}%)` : "56px"}"><b>${p[2] > 0 && html`<em>${p[2]}m</em>`}${p[1]}</b><i></i></button><span style="left:${X(i)}%">${nice(p[0], { month: "numeric", day: "numeric" })}${years && (!i || yr(i) !== yr(i - 1)) && html`<em>${yr(i)}</em>`}</span>`)}</div>
    <div class="dotcard" data-dotcard aria-live="polite" aria-atomic="true"><div><b>${last[3].name}</b><span>${about(last)}</span></div><strong>${last[1]}</strong></div></section>`;
}
const about = (p) => [nice(p[0]), p[2] ? `${p[2]}m` : "", p[3].kind === "tournament" ? p[3].division : ""].filter(Boolean).join(", ");
const dot = (e) => { const b = e.target.closest("[data-dot]"), c = $("[data-dotcard]"); if (!b || !c || b.getAttribute("aria-pressed") === "true") return; b.parentElement.querySelectorAll("[data-dot]").forEach((x) => x.setAttribute("aria-pressed", x === b)); $("b", c).textContent = b.dataset.name; $("span", c).textContent = b.dataset.sub; $("strong", c).textContent = b.dataset.score; };
function reviewBox() {
  const held = fam.kids.filter((k) => k.status === "hold"), name = held.some((k) => k.holdReason === "name"), who = held.map((k) => k.first).join(" and ");
  return html`<section class="box gold"><h2>We are checking your account</h2><p>${name ? "You added an archer with a different last name, so we need a quick look." : "We need a quick look at the archer you just added."} You can still see everything you have saved. New archers and scores are paused until we finish.</p>
    ${fam.adminMsg && html`<p><b>From MyArcher:</b> ${fam.adminMsg}</p>`}
    ${owner() && html`<form data-form="note">${field("note", name ? `How is ${who} related to you?` : "Anything that would help us?", { type: "textarea", value: fam.note, attrs: 'rows="3" maxlength="1000"', hint: name ? "Different last names in one family are common. A short note is usually enough." : "" })}${errLine}<button class="btn navy">${fam.note ? "Update note" : "Send note"}</button></form>`}</section>`;
}
const homeTab = () => { const k = K(), t = k ? todos(k) : [], tr = k ? k.scores.filter((s) => s.kind === "tournament").slice(0, 3) : [];
  return html`${fam.status !== "ok" ? reviewBox() : fam.adminMsg && html`<p class="flash warn">${fam.adminMsg}</p>`}
  ${!k ? (owner() ? html`<p>No archers yet.</p>${btn("Add an archer", "addarcher", "gold")}` : html`<p>No archers yet.</p>`) : edit && edit.t === "nums" ? numsForm(k) : edit && edit.t === "goal" ? goalForm(k) : html`
  ${t.length > 0 && !locked() && html`<section class="box gold"><h2>To do</h2><ul>${t.map((x) => html`<li>${x}</li>`)}</ul></section>`}
  ${!locked() && html`<div class="acts">${btn("Add a tournament", "tab", "navy", 'data-v="scores"')}${btn("Log practice", "tab", "line", 'data-v="practice"')}</div>${btn("Find my tournaments", "find", "line wide mt")}`}
  ${chart(k)}${tr.length > 0 && html`<h2>Latest tournaments</h2><ul class="rows">${tr.map((s) => row(s))}</ul>`}
  ${!locked() && html`<h2>${k.first}'s details</h2><dl class="facts">${[["USA Archery", "usa"], ["NFAA", "nfaa"], ["S3DA", "s3da"]].filter(([, n]) => k.nums[n]).map(([l, n]) => html`<div><dt>${l}</dt><dd>${k.nums[n]}${k.nums[n + "Exp"] && html`, expires ${nice(k.nums[n + "Exp"])}`}</dd></div>`)}<div><dt>Goal</dt><dd>${k.goal.score ? `${k.goal.score} out of ${k.goal.per}` : "Not set"}</dd></div></dl><p class="links"><button class="link" data-act="edit" data-v="nums">Edit details</button><button class="link" data-act="edit" data-v="goal">${k.goal.score ? "Change goal" : "Set a goal"}</button></p>`}`}`; };
const numsForm = (k) => html`<form class="box" data-form="nums"><h2>${k.first}'s details</h2><div class="two">${field("state", "Home state", { opts: STATES, value: k.state })}${field("bow", "Bow style", { opts: BOWS, value: k.bow })}</div>${numRows(k.nums)}${errLine}<div class="acts"><button class="btn gold">Save</button>${btn("Cancel", "edit", "line")}</div></form>`;
const PERS = [[300, "300"], [360, "360"], [600, "600"], [720, "720"], [150, "150"], [450, "450"], [0, "Another score"]];
const goalForm = (k) => html`<form class="box" data-form="goal"><h2>Set a goal for ${k.first}</h2><div class="two">${field("score", "Goal score", { type: "number", value: k.goal.score || "", attrs: 'inputmode="numeric" min="1"' })}${field("per", "Round is out of", { type: "number", value: k.goal.per || mainPer(k) || 300, attrs: 'inputmode="numeric" min="10" max="1440"' })}</div>${errLine}<div class="acts"><button class="btn gold">Save goal</button>${btn("Cancel", "edit", "line")}</div></form>`;
function scoreForm(kind) {
  const k = K(), T = kind === "tournament", e = edit && edit.t === "score" ? edit.s : null, v = e || { date: today(), division: divisionOf(k), setting: "Indoor", per: mainPer(k) || 300, rounds: [], link: "" };
  const known = PERS.some(([p]) => p === v.per), n = Math.max(v.rounds.length, 2);
  return html`<form class="box" data-form="score" data-kind="${kind}"><h2>${e ? "Edit" : T ? "Add a tournament" : "Log practice"}</h2>
    ${T ? field("name", "Tournament name", { value: v.name || "", attrs: 'maxlength="120"' }) : ""}
    <div class="two">${field("date", "Date", { type: "date", value: v.date, attrs: `max="${today()}"` })}${field("setting", "Season", { opts: ["Indoor", "Outdoor"], value: v.setting })}</div>
    <div data-dist ${raw(v.setting === "Outdoor" ? "" : "hidden")}>${field("dist", "Distance in meters (optional)", { type: "number", value: v.dist || (!e && !T && k.scores.find((s) => s.kind === "practice" && s.dist)?.dist) || "", attrs: 'inputmode="numeric" min="5" max="100"', hint: T ? "Leave it blank to use USA Archery's distance for this division, if there is one." : "Shows above the score on the chart." })}</div>
    <div class="two">${field("per", "Each round is out of", { opts: PERS, value: known ? v.per : 0 })}<div data-other ${raw(known ? "hidden" : "")}>${field("other", "Highest possible score", { type: "number", value: known ? "" : v.per, attrs: 'inputmode="numeric" min="10" max="1440"' })}</div></div>
    <div class="rounds" data-rounds>${Array.from({ length: n }, (_, i) => field("r" + (i + 1), "Round " + (i + 1) + (i ? " (optional)" : ""), { type: "number", value: v.rounds[i] ?? "", attrs: 'inputmode="numeric" min="0"' }))}</div>
    <button type="button" class="link" data-act="moreround">Add another round</button>
    <div class="two">${field("xs", "Total Xs (optional)", { type: "number", value: v.xs ?? "", attrs: 'inputmode="numeric" min="0"' })}${T ? field("division", "Division", { value: v.division, attrs: 'maxlength="60"' }) : ""}</div>
    ${T && html`<div class="two">${field("place", "Place (optional)", { type: "number", value: v.place ?? "", attrs: 'inputmode="numeric" min="1"' })}${field("of", "Out of how many (optional)", { type: "number", value: v.of ?? "", attrs: 'inputmode="numeric" min="1"' })}</div>${field("link", "Link to posted results (optional)", { type: "url", value: v.link, attrs: 'maxlength="500" placeholder="https://"' })}`}
    <p class="total" role="status"><span>Total</span><b data-total>${v.rounds.reduce((a, b) => a + b, 0)}</b></p>${errLine}<div class="acts"><button class="btn gold">${e ? "Save changes" : "Save score"}</button>${e && btn("Cancel", "edit", "line")}</div></form>`;
}
const listTab = (kind) => { const k = K(); if (!k) return html`<p>Add an archer first.</p>`; const l = k.scores.filter((s) => s.kind === kind), T = kind === "tournament";
  return html`${T && !locked() && !edit && html`${btn("Find my tournaments", "find", "navy wide")}<p class="or">or type one in</p>`}${!locked() && scoreForm(kind)}<h2>${T ? "Tournaments" : "Practice"}</h2>${l.length ? html`<ul class="rows">${l.map((s) => row(s, true))}</ul><p class="hint">Scores you typed in were added by your family. The rest come from posted results.</p>` : html`<p>Nothing here yet.</p>`}`; };
const foundView = () => { const k = K(), l = found.list, open = l.filter((x) => !x.have);
  show(html`<div class="narrow find"><button class="link" data-act="tab" data-v="home">Back</button><h1>Find ${k.first}'s tournaments</h1>
  ${!l.length ? html`<p class="lead">We didn't find ${k.first} ${k.last} in our saved tournaments. The name may be spelled another way there, or we may not have that tournament yet.</p>${btn("Type in a score", "tab", "gold wide", 'data-v="scores"')}`
    : html`<p class="lead">${k.first} ${k.last} is in ${l.length === 1 ? "1 result" : `${l.length} results`} from our saved tournaments. Check the ones that are yours.</p>
    <form data-form="found"><ul class="rows picks">${l.map((x, i) => html`<li><label class="pickrow"><input type="checkbox" name="i" value="${i}" ${raw(x.have ? "disabled checked" : "")}><div><b>${x.name}</b><span>${nice(x.date, { month: "long", year: "numeric" })}, ${x.c}</span>${x.have && html`<span>Already on the profile</span>`}${x.taken && html`<span class="takenmsg">Another family already added this one. <a href="contact.html">Tell us</a></span>`}</div><strong>${x.s}</strong></label></li>`)}</ul>
    <p class="hint">We only show divisions that fit ${k.first}'s age. A different bow or division could be another archer with the same name.</p>${errLine}
    ${open.length > 0 && html`<button class="btn gold wide" data-addbtn disabled>Check at least one</button>`}</form><p class="after">Missing one? <button class="link" data-act="tab" data-v="scores">Type in the score</button></p>`}</div>`); };
const pinsTab = () => { const k = K(); if (!k) return html`<p>Add an archer first.</p>`; const col = Object.fromEntries(PINS);
  return html`<h2>USA Archery pins</h2>${k.pins.length ? html`<ul class="rows pins">${k.pins.map((p) => html`<li><i style="background:${col[p.pin] || "#fff"}" aria-hidden="true"></i><div><b>${p.pin}</b><span>${p.setting}, earned ${nice(p.date)}</span></div>${!locked() && html`<span class="tools">${del("pins", p.id)}</span>`}</li>`)}</ul>` : html`<p>No pins yet.</p>`}
  ${!locked() && html`<form class="box" data-form="pin"><h2>Add a pin</h2><div class="two">${field("pin", "Pin", { opts: PINS.map((p) => p[0]) })}${field("setting", "Season", { opts: ["Indoor", "Outdoor"] })}</div>${field("date", "Date earned", { type: "date", value: today(), attrs: `max="${today()}"` })}${errLine}<button class="btn gold">Save pin</button></form>`}
  <p class="hint">Pins are added by your family. MyArcher is not part of USA Archery.</p>`; };
function familyTab() {
  const old = fam.kids.filter((k) => k.status === "ok" && ageOn(k.birthday) >= 13 && !fam.members.some((m) => m.archerId === k.id));
  const role = { owner: "Owner", parent: "Parent, sees every archer", archer: "Archer, sees only their own profile" };
  return html`<h2>People</h2><ul class="rows">${fam.members.map((m) => html`<li><div><b>${m.name}</b><span>${role[m.role]}</span></div>${owner() && m.role !== "owner" && html`<span class="tools">${sure === m.id ? html`<button class="link red" data-act="unmember" data-v="${m.id}">Yes, remove</button><button class="link" data-act="sure" data-v="">Keep</button>` : html`<button class="link" data-act="sure" data-v="${m.id}">Remove</button>`}</span>`}</li>`)}
    ${fam.invites.map((i) => html`<li><div><b>${i.email}</b><span>Invited as ${i.role === "parent" ? "a parent" : i.archerName}, not joined yet</span><span class="tools"><a href="mailto:${i.email}?subject=${encodeURIComponent("Join our family on MyArcher")}&body=${encodeURIComponent(`I added you to our family on MyArcher.\n\n1. Go to ${location.origin}${location.pathname}\n2. Create an account with this email address: ${i.email}\n3. Tap Join`)}">Email the invite</a><button class="link" data-act="uninvite" data-v="${i.id}">Cancel</button></span></div></li>`)}</ul>
  ${owner() && fam.status === "ok" && html`<form class="box" data-form="invite"><h2>Invite someone</h2>${field("email", "Their email", { type: "email", attrs: 'maxlength="120"' })}${field("who", "They are", { opts: [["parent", "A parent"], ...old.map((k) => [k.id, `${k.first} (archer)`])], hint: "Archers can have their own login at 13. Younger archers use a parent's login." })}${errLine}<button class="btn gold">Add invite</button></form>
  <h2>Archers</h2><ul class="rows">${fam.kids.map((k) => html`<li><div><b>${k.first} ${k.last}</b><span>${divisionOf(k)}</span></div><span class="tools">${sure === k.id ? html`<button class="link red" data-act="unarcher" data-v="${k.id}">Yes, delete ${k.first} and all scores</button><button class="link" data-act="sure" data-v="">Keep</button>` : html`<button class="link" data-act="sure" data-v="${k.id}">Delete</button>`}</span></li>`)}</ul>${btn("Add an archer", "addarcher", "navy")}`}
  <h2>Your account</h2><p class="hint">Signed in as ${user.email}</p><p class="links"><button class="link" data-act="export">Download our information</button><button class="link" data-act="signout">Sign out</button><a href="contact.html">Contact us</a></p>
  ${owner() ? html`<p class="links">${sure === "all" ? html`<button class="link red" data-act="wipe">Yes, delete everything for good</button><button class="link" data-act="sure" data-v="">Keep my account</button>` : html`<button class="link red" data-act="sure" data-v="all">Delete our family and all information</button>`}</p>` : html`<p class="links"><button class="link red" data-act="leave">Leave this family</button></p>`}`;
}
function draw() {
  if (kid >= fam.kids.length) kid = 0;
  show(frame(tab === "home" ? homeTab() : tab === "scores" ? listTab("tournament") : tab === "practice" ? listTab("practice") : tab === "pins" ? pinsTab() : familyTab()));
}
async function reload(msg = "") { fam = await S.loadFamily(user, fam.id); flash = msg; edit = null; sure = ""; draw(); window.scrollTo(0, 0); }
async function start() {
  if (!user) return signView();
  if (!user.emailVerified) return verifyView();
  show(html`<p class="loading">Loading…</p>`);
  [fams, invites, admin] = await Promise.all([S.myFamilies(user), S.invitesFor(user), S.amAdmin(user).catch(() => false)]);
  if (invites.length && !start.skip) return inviteView();
  if (!fams.length) return permitView();
  fam = { id: (fams.find((f) => f.id === start.fid) || fams[0]).id };
  fam = await S.loadFamily(user, fam.id);
  if (!fam.kids.length && owner() && fam.status === "ok") return archerView(true);
  draw();
}

/* ---------- Actions ---------- */
const int = (v) => v === "" || v == null ? null : Math.round(+v);
const FORMS = {
  async sign(f) {
    const v = f.elements, email = clean(v.email.value).toLowerCase(), pw = v.password.value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw "Enter your email address.";
    if (signMode === "in") { if (!pw) throw "Enter your password."; await fb.signInWithEmailAndPassword(fb.auth, email, pw); return; }
    const name = clean(v.name.value); if (!name) throw "Enter your name."; if (pw.length < 8) throw "Choose a password with at least 8 characters."; if (!v.adult.checked) throw "Check the box to continue.";
    const c = await fb.createUserWithEmailAndPassword(fb.auth, email, pw);
    await fb.updateProfile(c.user, { displayName: name }); await fb.sendEmailVerification(c.user);
  },
  async accept(f) { const n = clean(f.elements.name.value); if (!n) throw "Enter your name."; const i = invites.find((x) => x.id === f.dataset.id); await S.acceptInvite(user, i, n); start.fid = i.fid; await start(); },
  async permit(f) {
    const n = clean(f.elements.name ? f.elements.name.value : user.displayName); if (!n) throw "Enter your name.";
    if (!f.elements.a.checked || !f.elements.b.checked) throw "Check both boxes to continue.";
    // The family may already exist if sign-up was finished in another tab.
    if (!(await S.myFamilies(user)).some((x) => x.id === user.uid)) await S.createFamily(user, n.slice(0, 80));
    start.fid = user.uid; await start();
  },
  async archer(f) {
    const v = f.elements, a = { first: clean(v.first.value), last: clean(v.last.value), birthday: v.birthday.value, state: v.state.value, bow: v.bow.value, nums: nums(v) };
    if (!norm(a.first) || !norm(a.last)) throw "Enter the archer's first and last name."; if (!a.birthday || a.birthday > today() || a.birthday < "1910") throw "Enter the archer's birthday.";
    if (fam.kids.some((k) => norm(k.first + k.last) === norm(a.first + a.last) && k.birthday === a.birthday)) throw "That archer is already in your family.";
    const first = !fam.kids.length, r = await S.addArcher(user, fam, a);
    fam = await S.loadFamily(user, fam.id); kid = Math.max(0, fam.kids.findIndex((k) => norm(k.first + k.last) === norm(a.first + a.last))); tab = r === "ok" && first ? "scores" : "home";
    await reload(r === "ok" ? `${a.first} is added.${first ? " Now add a tournament, or skip it and explore." : ""}` : "");
  },
  async note(f) { const n = f.elements.note.value.trim(); if (!n) throw "Write a short note first."; await S.sendNote(fam.id, n); await reload("Thanks. We got your note."); },
  async nums(f) { const v = f.elements; await S.saveArcher(fam.id, K().id, { state: v.state.value, bow: v.bow.value, nums: nums(v) }); await reload("Saved."); },
  async goal(f) { const s = int(f.elements.score.value), p = int(f.elements.per.value); if (!(p >= 10 && p <= 1440)) throw "Enter what the round is out of."; if (!(s > 0 && s <= p)) throw `Enter a goal from 1 to ${p}.`; await S.saveArcher(fam.id, K().id, { goal: { score: s, per: p } }); await reload("Goal saved."); },
  async score(f) {
    const v = f.elements, T = f.dataset.kind === "tournament", per = +v.per.value || int(v.other.value), rounds = [...f.querySelectorAll("[data-rounds] input")].map((i) => i.value).filter((x) => x !== "").map(int);
    const name = T ? clean(v.name.value) : "Practice", link = T ? v.link.value.trim() : "", num = (k) => v[k] ? int(v[k].value) : null;
    if (!name) throw "Enter the tournament name."; if (!v.date.value || v.date.value > today()) throw "Enter the date. It can't be in the future."; if (!(per >= 10 && per <= 1440)) throw "Enter the highest possible score for one round.";
    if (!rounds.length) throw "Enter at least one round score."; if (rounds.some((r) => !(r >= 0 && r <= per))) throw `Each round has to be from 0 to ${per}.`; if (link && !/^https?:\/\/.+/.test(link)) throw "The link has to start with https://";
    const pl = num("place"), of = num("of"); if (pl && of && pl > of) throw "The place can't be higher than the number of archers.";
    for (const x of [num("xs"), pl, of]) if (x != null && !(x >= 0 && x <= 999)) throw "Check the Xs and place.";
    const dist = v.setting.value === "Outdoor" && v.dist.value !== "" ? +v.dist.value : 0; if (dist && !(Number.isInteger(dist) && dist >= 5 && dist <= 100) || (v.setting.value === "Outdoor" && v.dist.value === "0")) throw "Enter the distance as a whole number of meters, from 5 to 100.";
    await S.saveScore(user, fam.id, K().id, { ...(dist && { dist }), kind: f.dataset.kind, name, date: v.date.value, division: T ? clean(v.division.value) : divisionOf(K()), setting: v.setting.value, per, rounds, total: rounds.reduce((a, b) => a + b, 0), xs: num("xs"), place: pl, of, link }, edit && edit.t === "score" ? edit.s.id : null);
    const g = K().goal, hit = g.score && g.per === per && Math.max(...rounds) >= g.score && bestOf(K(), per) < g.score;
    await reload(hit ? `Saved. ${K().first} reached the goal of ${g.score}!` : "Score saved.");
  },
  async found(f) {
    const picks = [...f.querySelectorAll("[name=i]:checked:not(:disabled)")].map((i) => found.list[+i.value]); if (!picks.length) throw "Check at least one tournament.";
    let n = 0; for (const x of picks) { if (await S.addResult(user, fam.id, K().id, x)) { x.have = true; n++; } else x.taken = true; }
    const lost = picks.length - n; fam = await S.loadFamily(user, fam.id);
    if (lost) { foundView(); throw `${n ? `Added ${n}. ` : ""}${lost === 1 ? "One was" : `${lost} were`} already added by another family.`; }
    tab = "scores"; await reload(`${n} score${n === 1 ? "" : "s"} added.`);
  },
  async pin(f) { const v = f.elements; if (!v.date.value || v.date.value > today()) throw "Enter the date it was earned."; if (K().pins.some((p) => p.pin === v.pin.value && p.setting === v.setting.value)) throw "That pin is already on the list."; await S.savePin(user, fam.id, K().id, { pin: v.pin.value, setting: v.setting.value, date: v.date.value }); await reload("Pin saved."); },
  async invite(f) {
    const email = clean(f.elements.email.value).toLowerCase(), who = f.elements.who.value, k = fam.kids.find((x) => x.id === who);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw "Enter their email address."; if (fam.members.some((m) => m.email === email) || fam.invites.some((i) => i.email === email)) throw "That person is already on the list.";
    await S.invite(user, fam, { email, role: k ? "archer" : "parent", archerId: k ? k.id : "", archerName: k ? `${k.first} ${k.last}` : "" }); await reload("Invite added. Tap Email the invite to let them know.");
  }
};
const nums = (v) => Object.fromEntries(["usa", "nfaa", "s3da", "usaExp", "nfaaExp", "s3daExp"].map((k) => [k, clean(v[k].value)]).filter(([, x]) => x));
const ACTS = {
  mode: (b) => { signMode = b.dataset.v; signView(); }, google: () => fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider()),
  async reset() { const e = clean($("#f-email").value); if (!e) throw "Enter your email first, then tap Forgot your password."; await fb.sendPasswordResetEmail(fb.auth, e).catch((x) => { if (x.code !== "auth/user-not-found") throw x; }); throw "If that email has an account, a reset link is on its way."; },
  async verified() { await user.reload(); await user.getIdToken(true); if (!user.emailVerified) throw "It isn't confirmed yet. Open the link in the email, then try again."; await start(); },
  async resend() { await fb.sendEmailVerification(user); throw "Sent. Check your inbox and spam folder."; },
  signout: () => fb.signOut(fb.auth), skipinvite: () => { start.skip = true; return start(); },
  tab: (b) => { tab = b.dataset.v; edit = null; sure = ""; flash = ""; draw(); window.scrollTo(0, 0); }, kid: (b) => { kid = +b.dataset.v; edit = null; group = ""; flash = ""; draw(); },
  fam: (b) => { start.fid = b.dataset.v; kid = 0; tab = "home"; start.skip = true; return start(); }, find: async () => { const k = K(); show(html`<p class="loading">Looking for ${k.first} ${k.last}…</p>`); try { found = { list: await S.findResults(user, fam, k) }; foundView(); window.scrollTo(0, 0); } catch (e) { console.error(e); flash = "We couldn't search the tournaments. Check your internet and try again."; tab = "home"; draw(); } }, group: (b) => { group = b.dataset.v; draw(); }, addarcher: () => { archerView(false); window.scrollTo(0, 0); },
  edit: (b) => { edit = b.dataset.v ? { t: b.dataset.v } : null; tab = edit ? "home" : tab; draw(); window.scrollTo(0, 0); }, editscore: (b) => { edit = { t: "score", s: K().scores.find((s) => s.id === b.dataset.v) }; draw(); $("[data-form=score]").scrollIntoView(); },
  sure: (b) => { sure = b.dataset.v; draw(); }, del: async (b) => { await S.removeItem(fam.id, K().id, b.dataset.kind, K()[b.dataset.kind].find((x) => x.id === b.dataset.v)); await reload("Deleted."); },
  moreround: (b) => { const r = $("[data-rounds]"), n = r.children.length + 1; if (n > 6) return; r.insertAdjacentHTML("beforeend", field("r" + n, `Round ${n} (optional)`, { type: "number", attrs: 'inputmode="numeric" min="0"' })); if (n === 6) b.hidden = true; },
  uninvite: async (b) => { await S.cancelInvite(b.dataset.v); await reload("Invite canceled."); }, unmember: async (b) => { await S.removeMember(fam.id, b.dataset.v); await reload("Removed."); },
  unarcher: async (b) => { await S.removeArcher(fam, fam.kids.find((k) => k.id === b.dataset.v)); kid = 0; await reload("Archer deleted."); },
  leave: async () => { await S.removeMember(fam.id, user.uid); start.fid = ""; await start(); },
  wipe: async () => { await S.deleteFamily(user, fam); await fb.deleteUser(user).catch(() => fb.signOut(fb.auth)); show(html`<div class="narrow"><h1>Everything is deleted</h1><p class="lead">Your family's information is gone from MyArcher.</p><a class="btn gold" href="index.html">Home page</a></div>`); wiped = true; },
  export: () => {
    const plain = { family: fam.ownerName, people: fam.members.map(({ name, email, role }) => ({ name, email, role })), archers: fam.kids.map((k) => ({ name: `${k.first} ${k.last}`, birthday: k.birthday, state: k.state, bow: k.bow, memberNumbers: k.nums, goal: k.goal, scores: k.scores.map(({ id, by, at, src, ...s }) => s), pins: k.pins.map(({ id, by, at, ...p }) => p) })) };
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(plain, null, 2)], { type: "application/json" })); a.download = "myarcher-family.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
};
let wiped = false;
function fail(e, box) {
  if (typeof e !== "string" && !(e && /popup-closed|cancelled-popup/.test(e.code || ""))) console.error(e);
  if (e && /popup-closed|cancelled-popup/.test(e.code || "")) return;
  const m = typeof e === "string" ? e : msgOf(e), p = (box && box.isConnected && $(".error", box)) || $(".error", root);
  if (p) { p.textContent = m; p.hidden = false; p.scrollIntoView({ block: "nearest" }); } else { flash = m; if (fam && fam.kids) draw(); }
}
async function run(fn, box) {
  if (busy) return; busy = true; root.classList.add("busy");
  try { await fn(); } catch (e) { fail(e, box); } finally { busy = false; root.classList.remove("busy"); }
}
root.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; const p = $(".error", f); if (p) p.hidden = true; run(() => FORMS[f.dataset.form](f), f); });
["click", "focusin", "pointerover"].forEach((t) => root.addEventListener(t, dot));
root.addEventListener("click", (e) => { const b = e.target.closest("[data-act]"); if (b) run(() => ACTS[b.dataset.act](b), b.closest("form")); });
root.addEventListener("change", (e) => {
  const f = e.target.closest("[data-form=found]"), b = f && $("[data-addbtn]", f); if (!b) return;
  const n = f.querySelectorAll("[name=i]:checked:not(:disabled)").length; b.disabled = !n; b.textContent = n ? `Add ${n} score${n === 1 ? "" : "s"}` : "Check at least one";
});
root.addEventListener("input", (e) => {
  const f = e.target.closest("[data-form=score]"); if (!f) return;
  $("[data-other]", f).hidden = f.elements.per.value !== "0"; $("[data-dist]", f).hidden = f.elements.setting.value !== "Outdoor";
  $("[data-total]", f).textContent = [...f.querySelectorAll("[data-rounds] input")].reduce((a, i) => a + (int(i.value) || 0), 0);
});
// Coming back to a sign-up step that was finished in another tab: move on to the family.
document.addEventListener("visibilitychange", async () => {
  if (document.hidden || busy || !user || !user.emailVerified || !$("[data-form=permit], [data-form=archer]", root) || $("[data-act=tab]", root)) return;
  try { const f = await S.myFamilies(user), now = f.find((x) => x.id === user.uid); if (now && (!fam || (await S.loadFamily(user, now.id)).kids.length)) { start.fid = now.id; await start(); } } catch (e) { console.error(e); }
});
if (new URLSearchParams(location.search).get("go") === "in") signMode = "in";
if (!READY) show(html`<div class="narrow"><h1>Opening soon</h1><p class="lead">Sign-up isn't open yet. You can look around the sample profile while we finish.</p><a class="btn gold" href="app.html?sample">See the sample profile</a></div>`);
else fb.onAuthStateChanged(fb.auth, (u) => { user = u; if (!wiped) start().catch((e) => { console.error(e); show(html`<div class="narrow"><h1>We couldn't load your family</h1><p class="lead">${msgOf(e)}</p><button class="btn gold" onclick="location.reload()">Try again</button></div>`); }); });
