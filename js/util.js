export const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const out = (v) => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join("") : v === false || v == null ? "" : esc(v);
// html`...` escapes everything that is put in it, except other html`...` pieces.
export const html = (t, ...v) => new Raw(t.reduce((a, s, i) => a + s + (i < v.length ? out(v[i]) : ""), ""));
// Ignores capitals, accents, spaces and punctuation. Must match norm() in firestore.rules.
const FOLD = {"a": "ÀÁÂÃÄÅĀĂĄàáâãäåāăą", "c": "ÇĆČçćč", "d": "ĎĐďđ", "e": "ÈÉÊËĒĖĘĚèéêëēėęě", "g": "ĞğĢģ", "i": "ÌÍÎÏĪĮİìíîïīįı", "l": "ŁłĽľ", "n": "ÑŃŇñńň", "o": "ÒÓÔÕÖØŌŐòóôõöøōő", "r": "ŘřŔŕ", "s": "ŚŠŞȘśšşș", "t": "ŤŢȚťţț", "u": "ÙÚÛÜŪŮŰùúûüūůű", "y": "ÝŸýÿ", "z": "ŹŻŽźżž"};
export const norm = (s) => Object.entries(FOLD).reduce((t, [to, from]) => t.replace(new RegExp(`[${from}]`, "g"), to), String(s)).replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/[\s\p{P}]+/gu, "");
export const clean = (s) => String(s ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
export async function claimKey(first, last, birthday) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${norm(first)}|${norm(last)}|${birthday}`));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
// Names in the saved results are stored under this scrambled key. Must match the rule for /results.
export async function nameKey(name) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm(name)));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
export const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const nice = (s, o = { month: "short", day: "numeric", year: "numeric" }) => s ? parse(s).toLocaleDateString("en-US", o) : "";
export const ageOn = (b, on = today()) => Math.floor((+on.replaceAll("-", "") - +b.replaceAll("-", "")) / 10000);
export function ageClass(b) {
  const a = new Date().getFullYear() - +b.slice(0, 4);
  return a <= 12 ? "U13" : a <= 14 ? "U15" : a <= 17 ? "U18" : a <= 20 ? "U21" : a >= 70 ? "70+" : a >= 60 ? "60+" : a >= 50 ? "50+" : "Senior";
}
export const divisionOf = (a) => `${ageClass(a.birthday)} ${a.bow.toLowerCase()}`;
// Outdoor distance in meters from USA Archery's published table (age class and bow). U13 and U15 changed in 2024.
// Returns 0 when it isn't certain: indoor, practice, other organizations' rounds, or a division it doesn't know.
export function distanceOf(s) {
  if (s.setting !== "Outdoor") return 0;
  if (s.dist) return s.dist;
  const d = String(s.division || ""), old = +s.date.slice(0, 4) < 2024;
  if (s.kind === "practice" || ![360, 720].includes(s.per) || /\b(nfaa|s3da|asa|ifaa|tfaa|4-?h|3-?d|field|clout|900|1080|1440|flint)\b/i.test(s.name) || /basic|yeoman|explorer|eagle|traditional|longbow|bowhunter/i.test(d)) return 0;
  const bow = /fixed/i.test(d) || /compound|\bw1\b/i.test(d) ? "c" : /recurve/i.test(d) ? "r" : /barebow/i.test(d) ? "b" : "";
  const u = /\bU ?(13|15|18|21)\b/i.exec(d), age = u ? +u[1] : /bowman/i.test(d) ? 13 : /\bcub\b/i.test(d) ? 15 : /cadet/i.test(d) ? 18 : /junior/i.test(d) ? 21 : /\b[5-8]0\+|master/i.test(d) ? 50 : /youth|kid/i.test(d) ? 0 : 99;
  if (!bow || !age) return 0;
  if (age === 13) return bow === "c" && old ? 25 : 30;
  if (age === 15) return bow === "b" ? 30 : bow === "c" ? (old ? 30 : 40) : old ? 50 : 40;
  if (bow !== "r") return 50;
  return age === 18 || age === 50 ? 60 : 70;
}
export const place = (n) => { const v = n % 100; return n + (["th", "st", "nd", "rd"][(v - 20) % 10] || ["th", "st", "nd", "rd"][v] || "th") + " place"; };
export const STATES = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,District of Columbia,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,Outside the US".split(",");
export const BOWS = ["Compound", "Recurve", "Barebow", "Bowhunter", "Longbow"];
export const PINS = [["Green star", "#1E7B3A"], ["Purple star", "#6B2D8F"], ["Grey star", "#8A959E"], ["White star", "#FFFFFF"], ["Black star", "#111111"], ["Blue star", "#3F9BE0"], ["Red star", "#D3122F"], ["Yellow star", "#F5D90A"], ["6 Gold", "#E9B400"], ["Indoor 300", "#0A5FA8"], ["Bronze", "#B87345"], ["Silver", "#BFC5CA"], ["Gold", "#D4A72C"]];
export const TOPICS = ["Someone else added my archer", "My account is under review", "A name or birthday is wrong", "Something is not working", "Remove my information", "Something else"];
export const options = (list, cur) => list.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return html`<option value="${v}"${String(v) === String(cur) ? new Raw(" selected") : ""}>${l}</option>`; });
export function field(name, label, { type = "text", value = "", hint = "", attrs = "", opts } = {}) {
  const id = "f-" + name;
  return html`<div class="field"><label for="${id}">${label}</label>${opts ? html`<select id="${id}" name="${name}">${options(opts, value)}</select>`
    : type === "textarea" ? html`<textarea id="${id}" name="${name}" ${new Raw(attrs)}>${value}</textarea>`
    : html`<input id="${id}" name="${name}" type="${type}" value="${value}" ${new Raw(attrs)}>`}${hint && html`<p class="hint">${hint}</p>`}</div>`;
}
export const raw = (s) => new Raw(s);
