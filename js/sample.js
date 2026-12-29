// Made-up data for the sample profile, kept in memory. Works like the few Firebase calls the site uses.
// Every name here is invented.
import { claimKey, nameKey } from "./util.js";
const T = new Map(), q0 = new URLSearchParams(location.search), mode = q0.get("sample");
const TS = () => ({ seconds: Math.floor(Date.now() / 1000), toDate: () => new Date() });
const snap = (path) => ({ id: path.split("/").pop(), exists: () => T.has(path), data: () => structuredClone(strip(T.get(path))) });
const strip = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v && v.toDate ? { seconds: v.seconds } : v]));
const newId = () => Math.random().toString(36).slice(2, 12);
export const db = {}, auth = { currentUser: null };
export const doc = (r, ...p) => ({ path: r.path ? [r.path, ...(p.length ? p : [newId()])].join("/") : p.join("/"), get id() { return this.path.split("/").pop(); } });
export const collection = (_, ...p) => ({ path: p.join("/") });
export const query = (c, ...w) => ({ path: c.path, w });
export const where = (f, _, v) => (d) => d[f] === v;
export const serverTimestamp = TS;
export const getDoc = async (r) => snap(r.path);
export const getDocs = async (c) => ({ docs: [...T.keys()].filter((k) => k.startsWith(c.path + "/") && k.split("/").length === c.path.split("/").length + 1).filter((k) => (c.w || []).every((f) => f(T.get(k)))).map(snap) });
const DEL = Symbol("delete");
export const deleteField = () => DEL;
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) { if (v === DEL) delete o[k]; else o[k] = v && typeof v === "object" && !Array.isArray(v) && !v.toDate ? merge(o[k] || {}, v) : v; } return o; };
export const setDoc = async (r, v, o) => { T.set(r.path, o && o.merge ? merge(T.get(r.path) || {}, v) : v); };
export const updateDoc = async (r, v) => { if (!T.has(r.path)) throw { code: "not-found" }; const o = structuredClone(strip(T.get(r.path))); for (const [k, x] of Object.entries(v)) { const p = k.split("."); let t = o; while (p.length > 1) t = t[p.shift()] ||= {}; if (x === DEL) delete t[p[0]]; else t[p[0]] = x; } T.set(r.path, o); };
export const deleteDoc = async (r) => { T.delete(r.path); };
export const writeBatch = () => {
  const ops = [];
  return {
    set: (r, v, o) => ops.push(["s", r, v, o]), update: (r, v) => ops.push(["u", r, v]), delete: (r) => ops.push(["d", r]),
    commit: async () => {
      if (mode !== "admin" && ops.some(([o, r]) => o === "s" && /^(claims|taken)\//.test(r.path) && T.has(r.path))) throw { code: "permission-denied" };
      for (const [o, r, v, x] of ops) await (o === "s" ? setDoc(r, v, x) : o === "u" ? updateDoc(r, v) : deleteDoc(r));
    }
  };
};
const alex = { uid: "alex", email: "alex@example.com", emailVerified: true, displayName: "Alex Sample" };
let cb = () => {};
const go = (u) => { auth.currentUser = u; cb(u); };
export const onAuthStateChanged = (_, f) => { cb = f; f(auth.currentUser); };
export const createUserWithEmailAndPassword = async (_, email) => { const u = { uid: "new", email, emailVerified: false, reload: async () => { u.emailVerified = true; }, getIdToken: async () => "" }; go(u); return { user: u }; };
export const signInWithEmailAndPassword = async () => go(alex);
export class GoogleAuthProvider {}
export const signInWithPopup = async () => go(alex);
export const sendEmailVerification = async () => {}, sendPasswordResetEmail = async () => {}, updateProfile = async (u, p) => Object.assign(u, p), deleteUser = async () => go(null);
export const signOut = async () => { location.href = "index.html"; };

const kid = async (fid, id, first, last, birthday, bow, x = {}) => {
  const key = await claimKey(first, last, birthday);
  T.set(`families/${fid}/archers/${id}`, { first, last, birthday, state: "Texas", bow, nums: {}, goal: {}, status: "ok", holdReason: "", claimKey: key, createdAt: TS(), ...x });
  if (!x.status) T.set(`claims/${key}`, { fid, aid: id });
};
const fam = (id, ownerName, x = {}) => T.set(`families/${id}`, { ownerName, ownerEmail: `${id}@example.com`, status: "ok", lastKeys: ["sample"], note: "", adminMsg: "", createdAt: TS(), ...x });
const Y = new Date().getFullYear(), kidYear = Y - 13;
if (mode !== "fresh") {
  auth.currentUser = alex;
  fam("alex", "Alex Sample", { ownerEmail: "alex@example.com" });
  T.set("families/alex/members/alex", { name: "Alex Sample", email: "alex@example.com", role: "owner", archerId: "" });
  T.set("families/alex/members/jamie", { name: "Jamie Sample", email: "jamie@example.com", role: "parent", archerId: "" });
  await kid("alex", "riley", "Riley", "Sample", `${kidYear}-01-14`, "Compound", { goal: { score: 290, per: 300 }, nums: {} });
  await kid("alex", "robin", "Robin", "Sample", `${kidYear + 3}-06-02`, "Recurve");
  const S = [["tournament", "Sample Spring Indoor", `${Y}-03-07`, [285, 286], 41, 2, 18], ["practice", "Practice", `${Y}-02-18`, [283], 24], ["tournament", "Sample State Indoor", `${Y}-01-24`, [279, 279], 30, 5, 22], ["tournament", "Example Winter Open", `${Y - 1}-12-06`, [270, 270], 22, 4, 16], ["practice", "Practice", `${Y - 1}-11-15`, [271], 12], ["practice", "Practice", `${Y - 1}-10-11`, [268], 11], ["practice", "Practice", `${Y - 1}-09-20`, [262], 9]];
  S.forEach(([kind, name, date, rounds, xs, place = null, of = null], i) => T.set(`families/alex/archers/riley/scores/s${i}`, { kind, name, date, rounds, total: rounds.reduce((a, b) => a + b, 0), xs, place, of, division: "U15 compound", setting: "Indoor", per: 300, link: "", by: "alex" }));
  [["Red star", "Indoor", `${Y - 1}-11-15`], ["Blue star", "Outdoor", `${Y - 1}-06-08`], ["White star", "Indoor", `${Y - 1}-03-02`]].forEach(([pin, setting, date], i) => T.set(`families/alex/archers/riley/pins/p${i}`, { pin, setting, date, by: "alex" }));
}
{
  const X = [["Sample Target Nationals", `${Y}-07-22`, "Outdoor", "Compound U15 Men", [330, 332], 662, 11, 9, 64], ["Sample Indoor Nationals", `${Y}-01-02`, "Indoor", "Compound U15 Men", [284, 286, 285, 287], 1142, 60, 12, 88], ["Example Winter Classic", `${Y}-03-25`, "Indoor", "Compound Youth Male", [287, 288, 289], 864, 44, 21, 130], ["Example Old Classic", `${Y - 1}-01-10`, "Indoor", "Recurve U15 Men", [240, 248], 488, 5, 30, 41], ["Example Kids Cup", `${Y}-02-10`, "Indoor", "Compound U13 Men", [200, 210], 410, 2, 3, 9]], t = {};
  X.forEach(([name, start, setting, c, rs, s, x, p, of], i) => { T.set(`tournaments/s${i}`, { name, start, end: start, location: "Sample City", setting, source: "file", link: "", rows: 1, people: 1, usable: 1, load: "" }); T.set(`tournaments/s${i}/parts/000`, { rows: JSON.stringify([["Qualification", "Riley Sample", c, `${p}th`, String(of), String(s), String(x), "", "", rs.join(" + "), setting === "Indoor" ? "300" : "360"]]) }); t[`s${i}`] = JSON.stringify([{ c, s, rs, per: setting === "Indoor" ? 300 : 360, x, p, of }]); });
  T.set(`results/${await nameKey("Riley Sample")}`, { t });
}
await kid("drew0", "casey0", "Casey", "Placeholder", "2012-03-04", "Recurve"); fam("drew0", "Kim Example", { lastKeys: ["placeholder"] });
if (mode === "admin") {
  T.set("admins/alex", {});
  fam("pat", "Pat Sample", { status: "review", note: "Robin is my stepson.", flaggedAt: TS() });
  await kid("pat", "p1", "Taylor", "Sample", "2012-05-14", "Compound"); await kid("pat", "p2", "Robin", "Example", "2014-02-01", "Recurve", { status: "hold", holdReason: "name" });
  fam("drew", "Drew Placeholder", { status: "review", lastKeys: [], note: "I am his dad. Someone else added him.", flaggedAt: TS() });
  await kid("drew", "d1", "Casey", "Placeholder", "2012-03-04", "Recurve", { status: "hold", holdReason: "claimed" });
  T.set("contact/m1", { name: "Jamie Sample", email: "jamie@example.com", topic: "Something is not working", message: "I can't save a score from our state shoot.", uid: "", done: false, at: TS() });
  T.set("contact/m2", { name: "Morgan Example", email: "morgan@example.com", topic: "Something else", message: "Can grandparents have their own login?", uid: "", done: false, at: TS() });
}
