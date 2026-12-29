// Admin: saved tournament results. Reads a BetweenEnds link or a CSV file, saves every row,
// and builds the per-name lookup that "Find my tournaments" uses.
import { fb } from "./fb.js";
import { nameKey, norm, clean } from "./util.js";
const F = (...p) => fb.doc(fb.db, ...p), C = (...p) => fb.collection(fb.db, ...p);
const list = async (q) => (await fb.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const BE = "https://resultsapi.herokuapp.com";
export const COLS = ["Tournament", "Year", "Start", "End", "Location", "Round", "Archer", "Category", "Place", "Of", "Score", "Xs / inner", "10s", "Arrows", "Round scores", "Round max", "Distance (m)"];
// A saved row: [round, archer, category, place, of, score, xs, 10s, arrows, round scores, round max, distance in meters if known]
const setting = (n) => /indoor|vegas|lancaster/i.test(n) ? "Indoor" : "Outdoor";
// Smaller events often don't say, so the winter months count as indoor. The admin can change it before saving.
const guess = (n, d) => /outdoor|field|target nationals|usat #/i.test(n) ? "Outdoor" : setting(n) === "Indoor" || /11|12|01|02|03/.test(d.slice(5, 7)) ? "Indoor" : "Outdoor";
const ord = (n) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

/* ---------- Reading a file ---------- */
export function parseCsv(text) {
  const rows = []; let row = [], v = "", q = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(v); v = ""; }
    else if (c === "\n") { row.push(v.replace(/\r$/, "")); rows.push(row); row = []; v = ""; }
    else v += c;
  }
  if (v || row.length) { row.push(v); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0]);
}
export async function fromCsv(text) {
  const [head, ...rows] = parseCsv(text), at = Object.fromEntries((head || []).map((h, i) => [h.trim(), i]));
  const miss = ["Tournament", "Start", "Archer", "Category", "Score"].filter((c) => !(c in at));
  if (miss.length) throw `This file is missing these columns: ${miss.join(", ")}.`;
  const by = new Map(), g = (r, c) => clean(r[at[c]] ?? "");
  for (const r of rows) {
    const name = g(r, "Tournament"), start = g(r, "Start");
    if (!name || !g(r, "Archer")) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw `"${name}" needs a start date like 2026-03-25.`;
    const k = `${name}|${start}`;
    if (!by.has(k)) by.set(k, { name, start, end: g(r, "End"), location: g(r, "Location"), setting: setting(name), source: "file", link: "", rows: [] });
    by.get(k).rows.push([g(r, "Round"), g(r, "Archer"), g(r, "Category"), g(r, "Place"), g(r, "Of"), g(r, "Score"), g(r, "Xs / inner"), g(r, "10s"), g(r, "Arrows"), g(r, "Round scores"), g(r, "Round max"), g(r, "Distance (m)")]);
  }
  const out = [...by.values()];
  if (!out.length) throw "There are no results in this file.";
  for (const t of out) t.id = "c-" + (await nameKey(`${t.name}${t.start}`)).slice(0, 14);
  return out;
}

/* ---------- Reading a BetweenEnds link ---------- */
const get = async (p) => { const r = await fetch(BE + p); if (!r.ok) throw `BetweenEnds answered with an error (${r.status}). Try again in a minute.`; return r.json(); };
// X = inner 10, a = 11, T = 10, 1-9 = value, M = miss. Anything else is an arrow that wasn't shot.
function arrows(str) {
  let t = 0, x = 0, tens = 0, n = 0, el = false;
  for (const c of String(str || "")) { if (c === "X") { t += 10; x++; n++; } else if (c === "a") { t += 11; x++; n++; el = true; } else if (c === "T") { t += 10; tens++; n++; } else if (c === "M") n++; else if (/[1-9]/.test(c)) { t += +c; n++; } }
  return { t, x, tens, n, el };
}
const DEPTH = { 2: "Semifinal", 3: "Quarterfinal", 4: "1/8 round", 5: "1/16 round", 6: "1/32 round", 7: "1/64 round" };
function brackets(e) {
  const out = [];
  for (const g of e.mgs || []) {
    const s = g.mrs || []; if (s.length < 4) continue;
    const at = (i) => s[i] || {}, first = 2 ** Math.floor(Math.log2(s.length / 2)), best = new Map(), ent = new Set();
    s.forEach((m, i) => { if (!m.aid) return; if (i >= first) ent.add(m.aid); if (!best.has(m.aid) || i < best.get(m.aid)) best.set(m.aid, i); });
    for (const i of best.values()) {
      const m = at(i), o = at(i ^ 1); let pl;
      if (i < 2) pl = m.sts === 1 ? "1st" : o.sts === 1 ? "2nd" : "In gold final"; else if (i < 4) pl = m.sts === 1 ? "3rd" : o.sts === 1 ? "4th" : "In bronze match";
      else { const k = Math.floor(Math.log2(i)); pl = `${o.sts === 1 && m.sts !== 1 ? "T-" + ord(2 ** (k - 1) + 1) : "Advancing"} · ${DEPTH[k] || "Eliminations"}`; }
      out.push(["Final placings (elimination brackets)", clean(`${m.fnm || ""} ${m.lnm || ""}`), clean(g.nm), pl, String(ent.size || best.size), "", "", "", "", "", ""]);
    }
  }
  return out;
}
export function beId(link) { const m = /^(?:https?:\/\/)?(?:www\.)?betweenends\.com\/tournament\/(\d+)/i.exec(link.trim()); return m && m[1]; }
export async function fromLink(link, say = () => {}) {
  const id = beId(link);
  if (!id) throw /betweenends\.com/i.test(link) ? "Open the tournament on BetweenEnds and copy that page's link. It looks like betweenends.com/tournament/1234." : "Only BetweenEnds links work right now. For other sites, upload a CSV.";
  const tour = await get(`/tournaments/${id}`), rows = [], evs = tour.events || [];
  for (const [i, ev] of evs.entries()) {
    say(`Reading ${i + 1} of ${evs.length} events…`);
    const e = await get(`/events/${ev.id}`);
    if (e.etp === "MatchEvent") { rows.push(...brackets(e)); continue; }
    if (!(e.cgs || []).length) continue;
    const sc = (await get(`/events/${ev.id}/scores`)).ars || {}, nR = Math.max(1, +e.rds || 1);
    for (const cg of e.cgs) {
      const field = cg.ars.map((a) => ({ a, r: e.rps[a.aid], s: arrows(sc[a.aid]) })).filter((x) => x.r);
      const rank = [...field].sort((p, q) => q.s.t - p.s.t || q.s.x - p.s.x || q.s.tens - p.s.tens);
      for (const x of field) {
        const str = sc[x.a.aid] || "", size = Math.round(str.length / nR), rs = [];
        for (let k = 0; k < nR; k++) { const p = arrows(str.slice(k * size, (k + 1) * size)); if (p.n) rs.push(p.t); }
        rows.push([clean(e.enm || ev.event_name), clean(`${x.r.fnm || ""} ${x.r.lnm || ""}`), clean(cg.nm), x.s.n ? ord(rank.indexOf(x) + 1) : "", String(field.length), x.s.n ? String(x.s.t) : "", String(x.s.x), String(x.s.tens), String(x.s.n), rs.join(" + "), size ? String(size * (x.s.el ? 11 : 10)) : ""]);
      }
    }
  }
  if (!rows.some((r) => r[5])) throw "There are no scores on that tournament yet.";
  const name = clean(tour.tournament_name), day = (v) => String(v || "").slice(0, 10);
  return [{ id: "b-" + id, name, start: day(tour.start_date), end: day(tour.end_date), location: clean(tour.location), setting: guess(name, day(tour.start_date)), source: "betweenends", link: `https://www.betweenends.com/tournament/${id}`, rows }];
}

/* ---------- Eyes on Score ---------- */
const EOS = "https://api.eyesonscore.online";
const eos = async (p) => {
  let r; try { r = await fetch(EOS + p); } catch { throw "Eyes on Score isn't answering MyArcher yet. They have to approve this website's address first."; }
  if (r.status === 404) throw "Eyes on Score says that tournament is private or isn't there."; if (!r.ok) throw `Eyes on Score answered with an error (${r.status}). Try again in a minute.`;
  const j = await r.json(); return j && j.success !== undefined && j.data ? j.data : j;
};
const ymdIn = (iso, tz) => { if (!iso) return ""; try { return tz ? new Date(iso).toLocaleDateString("en-CA", { timeZone: tz }) : String(iso).slice(0, 10); } catch { return String(iso).slice(0, 10); } };
// "50", "50 Meters" and "20 yds" become meters. Ranges, colors and numbers that aren't a usual distance are left out.
export function meters(v) {
  const m = /^\s*(\d{1,3})\s*(m|meters?|y|yds?|yards?)?\b\.?\s*(\(.*)?$/i.exec(String(v ?? "")); if (!m) return "";
  const n = +m[1], u = (m[2] || "").toLowerCase(), d = u.startsWith("y") ? Math.round(n * .9144) : u || [18, 25, 30, 40, 50, 60, 70, 90].includes(n) ? n : 0;
  return d >= 5 && d <= 100 ? String(d) : "";
}
const eosCache = new Map();
export async function eyesOnScore(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), term = words.filter((w) => /[a-z]/.test(w)).sort((a, b) => b.length - a.length)[0] || words[0];
  if (!eosCache.has(term)) {
    const seen = new Map();
    for (const st of ["completed", "live", "upcoming"]) for (let p = 1; p <= 5; p++) {
      const d = await eos(`/tournaments/public?status=${st}&search=${encodeURIComponent(term)}&page=${p}&limit=20`), l = d.items || [];
      for (const t of l) { const id = (t.source === "archive" ? "a-" : "e-") + t.id; if (!seen.has(id)) seen.set(id, { id, name: clean(t.tournamentName), start: ymdIn(t.startDate, t.source === "archive" ? "" : t.venueTimezone), location: clean(t.venue || t.clubName), phase: st }); }
      if (l.length < 20 || p * 20 >= (d.total || 0)) break;
    }
    eosCache.set(term, [...seen.values()].sort((a, b) => b.start.localeCompare(a.start)));
  }
  return eosCache.get(term);
}
const top = (f) => Math.max(1, ...Object.values((f && f.points) || {}).map(Number).filter((n) => n > 0));
const season = (name, start, rows) => { const d = rows.map((r) => +r[11]).filter(Boolean); return /outdoor/i.test(name) || d.some((x) => x >= 25) ? "Outdoor" : d.length ? "Indoor" : guess(name, start); };
async function eosArchive(id) {
  const d = await eos(`/archive/events/${id}/results`), ev = d.event || {}, f = ev.format || {}, days = (ev.days || []).map((x) => x.date).filter(Boolean).sort(), rows = [], hi = top(f);
  const each = (d.groups || []).flatMap((g) => g.entries || []), max = Math.max(0, ...each.flatMap((e) => (e.days || []).map((x) => x.total || 0)));
  // The archive keeps one total per day. A day can hold one round or all of them, so the scores decide which.
  const one = (f.endsPerRound || 0) * (f.arrowsPerEnd || 0) * hi, per = !one ? 0 : max <= one ? one : one * Math.max(f.rounds || 1, Math.ceil(max / one));
  for (const g of d.groups || []) for (const e of g.entries || []) {
    const name = clean(e.name), rs = (e.days || []).map((x) => x.total || 0).filter(Boolean), tc = Object.fromEntries((f.tiebreaks || []).map((t, i) => [t.key, (e.tieCounts || [])[i]])), of = String(g.archerCount || g.entries.length), dist = meters(g.distance);
    if (!name) continue;
    rows.push(["Qualification", name, clean(g.label), e.place && e.total ? ord(e.place) : "", of, e.total ? String(e.total) : "", tc.X == null ? "" : String(tc.X), tc["10"] == null ? "" : String(tc["10"]), per ? String(per / hi * rs.length) : "", rs.join(" + "), per ? String(per) : "", dist]);
    if (e.finalPlace) rows.push(["Final placings (elimination brackets)", name, clean(g.label), ord(e.finalPlace), "", "", "", "", "", "", "", dist]);
  }
  return { name: clean(ev.name), start: days[0] || "", end: days.at(-1) || "", location: clean(ev.venue), rows };
}
async function eosLive(id) {
  const d = await eos(`/tournaments/${id}/scoreboard`), t = d.tournament || {}, hi = top(t.scoring), rows = [], tz = t.venueTimezone;
  const all = (d.standings || []).flatMap((g) => g.archers || []), ends = new Map();
  for (const a of all) for (const e of a.ends || []) ends.set(e.round, Math.max(ends.get(e.round) || 0, e.end || 0));
  const per = Math.max(0, ...ends.values()) * (t.arrowsPerEnd || 0) * hi;
  for (const g of d.standings || []) {
    const cat = [g.division?.name, g.bowClass?.name, g.gender && g.gender !== "MIXED" ? g.gender[0] + g.gender.slice(1).toLowerCase() : ""].map(clean).filter(Boolean).join(" · ");
    for (const a of g.archers || []) {
      const r = new Map(); let n = 0; for (const e of a.ends || []) { r.set(e.round, (r.get(e.round) || 0) + (e.total || 0)); n += (e.arrows || []).length; }
      const name = clean(`${a.firstName || ""} ${a.lastName || ""}`); if (!name) continue;
      rows.push(["Qualification", name, cat, n && a.rank ? ord(a.rank) : "", String(g.archers.length), n ? String(a.totalScore || 0) : "", String(a.xCount ?? ""), String(a.tenCount ?? ""), String(n), [...r].sort((p, q) => p[0] - q[0]).map((x) => x[1]).join(" + "), per ? String(per) : "", meters(a.distance)]);
    }
  }
  const start = ymdIn(t.startDate, tz);
  return { name: clean(t.tournamentName), start, end: ymdIn(t.closeDate, tz) || start, location: clean(t.venue), rows, setting: /^(indoor|outdoor)$/i.test(t.gameType || "") ? t.gameType[0].toUpperCase() + t.gameType.slice(1).toLowerCase() : "" };
}
// Reads one tournament by its saved ID: b- BetweenEnds, e- Eyes on Score, a- Eyes on Score archive.
export async function fetchOne(id, say) {
  const n = id.slice(2); if (id[0] === "b") return fromLink(`https://www.betweenends.com/tournament/${n}`, say);
  const t = await (id[0] === "a" ? eosArchive(n) : eosLive(n));
  if (!t.rows.some((r) => r[5])) throw "There are no scores on that tournament yet."; if (!t.name || !t.start) throw "That tournament has no name or date, so it can't be saved.";
  return [{ ...t, id, setting: t.setting || season(t.name, t.start, t.rows), source: "eyesonscore", link: "" }];
}

// Every tournament BetweenEnds lists, newest first. Read once per visit.
let listed = null;
export async function betweenEnds() {
  if (!listed) listed = (await get("/tournaments")).filter((t) => t.id && t.tournament_name).map((t) => ({ id: "b-" + t.id, name: clean(t.tournament_name), start: String(t.start_date || "").slice(0, 10), location: clean(t.location) })).sort((a, b) => b.start.localeCompare(a.start));
  return listed;
}
// Every word has to be in the name, place or date.
export const matches = (t, q) => { const all = [t.name, t.location, t.start, t.start ? new Date(t.start + "T12:00").toLocaleDateString("en-US", { month: "long" }) : ""].join(" ").toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => all.includes(w)); };
export const savedAs = (t, have) => have.find((h) => h.id === t.id) || have.find((h) => norm(h.name) === norm(t.name) && h.start === t.start);

/* ---------- Building the lookup ---------- */
const isTeam = (r) => r[1].includes("["), namesIn = (r) => isTeam(r) ? r[1].replace(/^[^[]*\[|\].*$/gs, "").split("&") : [r[1]], repeat = (r) => /^final placings|finals rankings|team/i.test(r[0]);
// One archer's usable results in one tournament. Shoot-off arrows, repeats and rows without round scores are skipped.
export function usable(r) {
  const s = +r[5]; if (!r[5] || !(s >= 0) || isTeam(r) || repeat(r)) return null;
  const all = r[9].split("+").map((x) => x.trim()).filter(Boolean).map(Number), rs = []; let sum = 0;
  for (const v of all) { if (sum === s && rs.length) break; rs.push(v); sum += v; }
  if (!rs.length || sum !== s || rs.length > 6 || rs.some((v) => !(v >= 0))) return null;
  const n = +r[8], per = +r[10] || (n && n % all.length === 0 ? n / all.length * 10 : 300);
  if (per < 10 || per > 1440 || rs.some((v) => v > per)) return null;
  const num = (v) => /^\d+$/.test(v) ? Math.min(+v, 9999) : null, pl = /^(\d+)(st|nd|rd|th)$/.exec(r[3]);
  const d = +r[11];
  return { ...(d >= 5 && d <= 100 && { d }), c: r[2], s, rs, per, x: r[6] === "" ? null : num(r[6]) > 999 ? null : num(r[6]), p: pl ? +pl[1] : null, of: num(r[4]) };
}
export async function lookup(tours, skip = new Set()) {
  const keys = new Map(), out = new Map();
  for (const t of tours) for (const r of t.rows) {
    const x = usable(r); if (!x) continue;
    const n = norm(r[1]); if (!n) continue;
    if (!keys.has(n)) keys.set(n, await nameKey(n));
    const k = keys.get(n); if (skip.has(k)) continue;
    const m = out.get(k) || out.set(k, {}).get(k), l = m[t.id] ||= [];
    if (!l.some((y) => y.s === x.s && y.rs.join() === x.rs.join())) l.push(x);
  }
  return out;
}
export const summary = (t) => { const n = new Set(t.rows.map((r) => { const x = usable(r); return x && norm(r[1]) + x.s + "|" + x.rs; }).filter(Boolean)).size; return { rows: t.rows.length, people: new Set(t.rows.filter((r) => !isTeam(r)).map((r) => norm(r[1]))).size, usable: n, divisions: new Set(t.rows.map((r) => r[2])).size }; };

/* ---------- Saving ---------- */
const PART = 600000;
function split(rows) {
  const out = []; let cur = [], n = 0;
  for (const r of rows) { const l = new TextEncoder().encode(JSON.stringify(r)).length + 1; if (n + l > PART) { out.push(cur); cur = []; n = 0; } cur.push(r); n += l; }
  if (cur.length) out.push(cur);
  return out;
}
export const tournaments = async () => (await list(C("tournaments"))).sort((a, b) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name));
export async function rowsOf(tid) { const p = await list(C("tournaments", tid, "parts")); return p.sort((a, b) => a.id.localeCompare(b.id)).flatMap((x) => JSON.parse(x.rows)); }
export const optouts = async () => new Set((await list(C("optout"))).map((d) => d.id));
async function commitAll(ops, say, size = 250) {
  for (let i = 0; i < ops.length; i += size) { const b = fb.writeBatch(fb.db); ops.slice(i, i + size).forEach((f) => f(b)); await b.commit(); say(Math.min(i + size, ops.length), ops.length); }
}
// Saves tournaments. The lookup is written in order and its progress is kept, so a load that stops can be finished later.
export async function save(tours, have, say = () => {}) {
  const skip = await optouts(), load = `${Date.now()}`;
  for (const [n, t] of tours.entries()) {
    const same = have.find((h) => h.id === t.id) || have.find((h) => norm(h.name) === norm(t.name) && h.start === t.start);
    if (same) t.id = same.id;
    const keep = []; for (const r of t.rows) { let ok = true; if (skip.size) for (const n of namesIn(r)) if (skip.has(await nameKey(n))) ok = false; if (ok) keep.push(r); }
    t.rows = keep;
    const old = same ? await rowsOf(t.id) : [], parts = split(t.rows), s = summary(t);
    t.gone = old.length ? [...(await lookup([{ id: t.id, rows: old }])).keys()] : [];
    say(`Saving ${t.name}${tours.length > 1 ? ` (${n + 1} of ${tours.length})` : ""}… Keep this page open.`);
    await fb.setDoc(F("tournaments", t.id), { name: t.name, start: t.start, end: t.end, location: t.location, setting: t.setting, source: t.source, link: t.link, rows: s.rows, people: s.people, usable: s.usable, load, at: fb.serverTimestamp() });
    for (const [i, p] of parts.entries()) await fb.setDoc(F("tournaments", t.id, "parts", String(i).padStart(3, "0")), { rows: JSON.stringify(p) });
    for (const p of same ? await list(C("tournaments", t.id, "parts")) : []) if (+p.id >= parts.length) await fb.deleteDoc(F("tournaments", t.id, "parts", p.id));
  }
  const map = await lookup(tours, skip);
  const gone = tours.flatMap((t) => t.gone.filter((k) => !(map.get(k) || {})[t.id]).map((k) => (b) => b.update(F("results", k), { [`t.${t.id}`]: fb.deleteField() })));
  if (gone.length) await commitAll(gone, () => {});
  await writeLookup(map, load, 0, say);
  await finish(tours.map((t) => t.id));
}
async function writeLookup(map, load, from, say) {
  const keys = [...map.keys()].sort().slice(from), total = map.size;
  let done = from;
  for (let i = 0; i < keys.length; i += 250) {
    const b = fb.writeBatch(fb.db), part = keys.slice(i, i + 250);
    for (const k of part) b.set(F("results", k), { t: Object.fromEntries(Object.entries(map.get(k)).map(([t, l]) => [t, JSON.stringify(l)])) }, { merge: true });
    done += part.length;
    b.set(F("tournaments", "_load-" + load), { name: "", start: "", load: "", done, total });
    await b.commit(); say(`Saving names: ${done.toLocaleString()} of ${total.toLocaleString()}… Keep this page open.`);
  }
  await fb.deleteDoc(F("tournaments", "_load-" + load));
}
const finish = async (ids) => { for (const id of ids) await fb.updateDoc(F("tournaments", id), { load: "" }); };
export async function resume(all, load, say) {
  const ts = all.filter((t) => t.load === load && !t.id.startsWith("_")), mark = all.find((t) => t.id === "_load-" + load), tours = [];
  for (const t of ts) tours.push({ id: t.id, rows: await rowsOf(t.id) });
  await writeLookup(await lookup(tours, await optouts()), load, mark ? mark.done : 0, say);
  await finish(ts.map((t) => t.id));
}
export async function removeTournament(t, say) {
  const keys = [...(await lookup([{ id: t.id, rows: await rowsOf(t.id) }])).keys()], ops = [];
  const known = new Set((t.load ? await list(C("results")) : []).map((d) => d.id));
  for (const k of keys) if (!t.load || known.has(k)) ops.push((b) => b.set(F("results", k), { t: { [t.id]: fb.deleteField() } }, { merge: true }));
  await commitAll(ops, (n, all) => say(`Removing names: ${n.toLocaleString()} of ${all.toLocaleString()}…`));
  for (const p of await list(C("tournaments", t.id, "parts"))) await fb.deleteDoc(F("tournaments", t.id, "parts", p.id));
  await fb.deleteDoc(F("tournaments", t.id));
}
const cell = (v) => { v = String(v ?? ""); if (/^[=+@\t]|^-\D/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
export async function csvOf(ts, say = () => {}) {
  const out = [COLS.join(",")];
  for (const [i, t] of ts.entries()) { say(`Reading ${i + 1} of ${ts.length} tournaments…`); for (const r of await rowsOf(t.id)) out.push([t.name, t.start.slice(0, 4), t.start, t.end, t.location, ...r, ...Array(Math.max(0, 12 - r.length)).fill("")].map(cell).join(",")); }
  return "\uFEFF" + out.join("\n") + "\n";
}
// Finds a name in every saved tournament. Removing it also keeps it out of later files.
export async function findPerson(name, ts) {
  const n = norm(name), hit = [];
  for (const t of ts) { const c = (await rowsOf(t.id)).filter((r) => namesIn(r).some((x) => norm(x) === n)).length; if (c) hit.push({ t, c }); }
  return hit;
}
export async function removePerson(name, hits) {
  const n = norm(name), k = await nameKey(name);
  await fb.setDoc(F("optout", k), { at: fb.serverTimestamp() });
  await fb.deleteDoc(F("results", k));
  for (const { t } of hits) for (const p of await list(C("tournaments", t.id, "parts"))) {
    const rows = JSON.parse(p.rows), left = rows.filter((r) => !namesIn(r).some((x) => norm(x) === n));
    if (left.length !== rows.length) await fb.setDoc(F("tournaments", t.id, "parts", p.id), { rows: JSON.stringify(left) });
  }
}
