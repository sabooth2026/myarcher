// Every read and write to the database goes through here.
import { fb } from "./fb.js";
import { norm, claimKey, nameKey } from "./util.js";
const F = (...p) => fb.doc(fb.db, ...p), C = (...p) => fb.collection(fb.db, ...p);
const list = async (q) => (await fb.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
const one = async (ref) => { const s = await fb.getDoc(ref); return s.exists() ? { id: s.id, ...s.data() } : null; };
const denied = (e) => e && (e.code === "permission-denied" || e.code === "firestore/permission-denied");
export const CONSENT = "2026-12";
export const mail = (u) => String(u.email || "").toLowerCase();

export async function invitesFor(user) { return user.emailVerified ? list(fb.query(C("invites"), fb.where("email", "==", mail(user)))) : []; }

export async function myFamilies(user) {
  const u = await one(F("users", user.uid));
  const ids = [...new Set([...((u && u.fids) || []), user.uid])], fams = [];
  for (const id of ids) {
    try { const f = await one(F("families", id)); if (f) fams.push(f); } catch (e) { if (!denied(e)) throw e; }
  }
  return fams;
}
export async function createFamily(user, name) {
  const b = fb.writeBatch(fb.db), t = fb.serverTimestamp();
  b.set(F("families", user.uid), { ownerName: name, ownerEmail: mail(user), status: "ok", lastKeys: [], note: "", adminMsg: "", consentAt: t, consentVersion: CONSENT, createdAt: t });
  b.set(F("families", user.uid, "members", user.uid), { name, email: mail(user), role: "owner", archerId: "", inviteId: "", joinedAt: t });
  await b.commit();
  await remember(user, user.uid);
}
async function remember(user, fid) {
  const u = await one(F("users", user.uid));
  await fb.setDoc(F("users", user.uid), { fids: [...new Set([...((u && u.fids) || []), fid])].slice(-10) });
}
export async function loadFamily(user, fid) {
  const f = await one(F("families", fid)), me = await one(F("families", fid, "members", user.uid));
  const kids = me.role === "archer" ? [await one(F("families", fid, "archers", me.archerId))].filter(Boolean) : await list(C("families", fid, "archers"));
  kids.sort((a, b) => a.birthday.localeCompare(b.birthday));
  await Promise.all(kids.map(async (k) => {
    [k.scores, k.pins] = await Promise.all([list(C("families", fid, "archers", k.id, "scores")), list(C("families", fid, "archers", k.id, "pins"))]);
    for (const x of [k.scores, k.pins]) x.sort((a, b) => b.date.localeCompare(a.date));
  }));
  const members = await list(C("families", fid, "members"));
  const invites = me.role === "owner" ? await list(fb.query(C("invites"), fb.where("fid", "==", user.uid))) : [];
  return { ...f, me, kids, members, invites };
}
// Adds an archer, or puts them on hold for review. Returns "ok" or "hold".
export async function addArcher(user, fam, a) {
  const lk = norm(a.last), key = await claimKey(a.first, a.last, a.birthday), ref = fb.doc(C("families", fam.id, "archers"));
  const base = { first: a.first, last: a.last, birthday: a.birthday, state: a.state, bow: a.bow, nums: a.nums, goal: {}, claimKey: key, createdAt: fb.serverTimestamp() };
  if (!fam.lastKeys.length || fam.lastKeys.includes(lk)) {
    try {
      const b = fb.writeBatch(fb.db);
      b.set(ref, { ...base, status: "ok", holdReason: "" });
      b.set(F("claims", key), { fid: fam.id, aid: ref.id });
      if (!fam.lastKeys.length) b.update(F("families", fam.id), { lastKeys: [lk] });
      await b.commit();
      return "ok";
    } catch (e) { if (!denied(e)) throw e; }
  }
  const b = fb.writeBatch(fb.db), other = fam.lastKeys.length && !fam.lastKeys.includes(lk);
  b.set(ref, { ...base, status: "hold", holdReason: other ? "name" : "claimed" });
  b.update(F("families", fam.id), { status: "review", flaggedAt: fb.serverTimestamp() });
  await b.commit();
  return "hold";
}
export const saveArcher = (fid, id, v) => fb.updateDoc(F("families", fid, "archers", id), v);
async function clearArcher(fid, id) {
  for (const s of ["scores", "pins"]) for (const x of await list(C("families", fid, "archers", id, s))) await dropItem(fid, id, s, x);
}
// A score that came from the saved results frees that result when it is deleted.
async function dropItem(fid, aid, kind, x) {
  const ref = F("families", fid, "archers", aid, kind, x.id);
  if (!x.src) return fb.deleteDoc(ref);
  const b = fb.writeBatch(fb.db);
  b.delete(ref); b.delete(F("taken", x.src));
  await b.commit();
}
export async function removeArcher(fam, k) {
  await clearArcher(fam.id, k.id);
  const b = fb.writeBatch(fb.db);
  b.delete(F("families", fam.id, "archers", k.id));
  if (k.status === "ok") b.delete(F("claims", k.claimKey));
  await b.commit();
}
const stamp = (user, v) => ({ ...v, by: user.uid, at: fb.serverTimestamp() });
export const saveScore = (user, fid, aid, v, id) => fb.setDoc(id ? F("families", fid, "archers", aid, "scores", id) : fb.doc(C("families", fid, "archers", aid, "scores")), stamp(user, v));
export const savePin = (user, fid, aid, v) => fb.setDoc(fb.doc(C("families", fid, "archers", aid, "pins")), stamp(user, v));
export const removeItem = (fid, aid, kind, item) => dropItem(fid, aid, kind, item);
export const invite = (user, fam, v) => fb.setDoc(fb.doc(C("invites")), { fid: user.uid, familyName: fam.ownerName, createdAt: fb.serverTimestamp(), ...v });
export const cancelInvite = (id) => fb.deleteDoc(F("invites", id));
export async function acceptInvite(user, i, name) {
  const b = fb.writeBatch(fb.db);
  b.set(F("families", i.fid, "members", user.uid), { name, email: mail(user), role: i.role, archerId: i.archerId, inviteId: i.id, joinedAt: fb.serverTimestamp() });
  b.delete(F("invites", i.id));
  await b.commit();
  await remember(user, i.fid);
}
export const removeMember = (fid, uid) => fb.deleteDoc(F("families", fid, "members", uid));
export const sendNote = (fid, note) => fb.updateDoc(F("families", fid), { note });
export async function deleteFamily(user, fam) {
  for (const k of fam.kids) await removeArcher(fam, k);
  for (const i of fam.invites) await cancelInvite(i.id);
  for (const m of fam.members) if (m.id !== user.uid) await removeMember(fam.id, m.id);
  await fb.deleteDoc(F("families", fam.id));
  await removeMember(fam.id, user.uid);
  await fb.deleteDoc(F("users", user.uid));
}
export const sendContact = (user, v) => fb.setDoc(fb.doc(C("contact")), { ...v, uid: user ? user.uid : "", done: false, at: fb.serverTimestamp() });

// Find my tournaments: looks one archer up in the saved results. Never goes out to a results site.
export async function findResults(user, fam, k) {
  const u = await one(F("users", user.uid));
  await fb.setDoc(F("users", user.uid), { fids: (u && u.fids) || [fam.id], look: { fid: fam.id, aid: k.id } });
  const rk = await nameKey(k.first + k.last), r = await one(F("results", rk)), have = new Set(k.scores.map((s) => s.src).filter(Boolean)), out = [];
  for (const [tid, json] of Object.entries((r && r.t) || {})) {
    const t = await one(F("tournaments", tid));
    if (!t) continue;
    for (const x of JSON.parse(json)) {
      const src = `${tid}_${rk.slice(0, 24)}_${x.s}_${norm(x.c).slice(0, 40).replace(/[^a-z0-9]/g, "")}`;
      if (fitsAge(x.c, +t.start.slice(0, 4) - +k.birthday.slice(0, 4))) out.push({ ...x, src, have: have.has(src), name: t.name, date: t.start, setting: t.setting, link: t.link || "" });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
// Archers can shoot up an age group, but not down.
export function fitsAge(cat, age) {
  const u = [...cat.matchAll(/\bU(\d+)/g)].map((m) => +m[1]), over = /\b(\d0)\+/.exec(cat);
  if (u.length) return age < Math.max(...u);
  if (over) return age >= +over[1];
  if (/\bcub\b/i.test(cat)) return age <= 12;
  if (/young adult/i.test(cat)) return age <= 18;
  if (/\byouth\b/i.test(cat)) return age <= 15;
  return true;
}
// Returns false when somebody already added this result.
export async function addResult(user, fid, aid, x) {
  const b = fb.writeBatch(fb.db);
  b.set(F("taken", x.src), { fid, aid });
  b.set(F("families", fid, "archers", aid, "scores", x.src), stamp(user, { kind: "tournament", name: x.name.slice(0, 120), date: x.date, division: x.c.slice(0, 60), setting: x.setting, per: x.per, rounds: x.rs, total: x.s, xs: x.x, place: x.p, of: x.of, link: x.link, src: x.src, ...(x.d && x.setting === "Outdoor" && { dist: x.d }) }));
  try { await b.commit(); return true; } catch (e) { if (denied(e)) return false; throw e; }
}

// Admin page
export async function amAdmin(user) { try { return !!(await one(F("admins", user.uid))); } catch (e) { if (denied(e)) return false; throw e; } }
export async function reviews() {
  const fams = await list(fb.query(C("families"), fb.where("status", "==", "review")));
  for (const f of fams) {
    f.kids = await list(C("families", f.id, "archers"));
    for (const k of f.kids) if (k.status === "hold") {
      const c = await one(F("claims", k.claimKey));
      if (c && !(c.fid === f.id && c.aid === k.id)) { k.claim = c; k.other = await one(F("families", c.fid)); }
    }
  }
  return fams;
}
export const messages = () => list(C("contact"));
export const markMessage = (id, done) => fb.updateDoc(F("contact", id), { done });
export const removeMessage = (id) => fb.deleteDoc(F("contact", id));
export const askProof = (fid, adminMsg) => fb.updateDoc(F("families", fid), { adminMsg });
// Clears a family. Archers on hold are approved, or moved from the family that had them first when take is true.
export async function approve(f, take) {
  const held = f.kids.filter((k) => k.status === "hold");
  if (!take && held.some((k) => k.claim)) throw new Error("claimed");
  for (const k of held) if (k.claim) await clearArcher(k.claim.fid, k.claim.aid);
  const b = fb.writeBatch(fb.db);
  for (const k of held) {
    if (k.claim) {
      b.delete(F("families", k.claim.fid, "archers", k.claim.aid));
      if (k.other) b.update(F("families", k.claim.fid), { adminMsg: `${k.first} ${k.last} was moved to another family after a review. Contact us if you think that is wrong.` });
    }
    b.set(F("claims", k.claimKey), { fid: f.id, aid: k.id });
    b.update(F("families", f.id, "archers", k.id), { status: "ok", holdReason: "" });
  }
  b.update(F("families", f.id), { status: "ok", adminMsg: "", note: "", lastKeys: [...new Set([...f.lastKeys, ...held.map((k) => norm(k.last))])] });
  await b.commit();
}
export async function turnDown(f) {
  const held = f.kids.filter((k) => k.status === "hold"), b = fb.writeBatch(fb.db);
  for (const k of held) b.delete(F("families", f.id, "archers", k.id));
  b.update(F("families", f.id), { status: "ok", note: "", adminMsg: `We couldn't approve ${held.map((k) => k.first).join(" and ") || "that archer"}. Contact us if you think that is wrong.` });
  await b.commit();
}
