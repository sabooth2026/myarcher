// Trial load of a results CSV into the emulator: node load.js file.csv
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, setDoc, getDocs, collection } from "firebase/firestore";
import { fb } from "./fb.js"; import * as S from "./store.js"; import * as R from "./results.js"; import { norm } from "./util.js";
const env = await initializeTestEnvironment({ projectId: "demo-load", firestore: { rules: readFileSync("../../firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 } });
await env.clearFirestore(); await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "admins", "boss"), {}));
const dbs = {}, as = (u) => { fb.db = dbs[u] ||= env.authenticatedContext(u, { email: `${u}@example.com`, email_verified: true }).firestore(); return { uid: u, email: `${u}@example.com`, emailVerified: true }; };
let bad = 0; const t = (n, c) => { if (!c) bad++; console.log(c ? "PASS" : "FAIL", n); };
const text = readFileSync(process.argv[2], "utf8"); as("boss");
let T0 = Date.now(); const tours = await R.fromCsv(text); console.log("parsed", tours.length, "tournaments", tours.reduce((a, x) => a + x.rows.length, 0), "rows,", Date.now() - T0, "ms");
for (const x of tours) { const s = R.summary(x); console.log("  ", x.name.slice(0, 55), s.rows, "rows", s.people, "people", s.usable, "usable", x.setting); }
T0 = Date.now(); let last = ""; await R.save(tours, [], (m) => { last = m; }); console.log(last, Math.round((Date.now() - T0) / 1000) + "s");
let all = await R.tournaments(); t("16 saved, none stuck", all.length === 16 && all.every((x) => !x.load));
const n = (await getDocs(collection(fb.db, "results"))).size; console.log("lookup entries", n, "| daily writes needed about", n + 16 * 3 + 30);
const csv = await R.csvOf(all), back = await R.fromCsv(csv); t("download has every row back", back.reduce((a, x) => a + x.rows.length, 0) === tours.reduce((a, x) => a + x.rows.length, 0));
const sig = (l) => l.flatMap((x) => x.rows.map((r) => x.name + r.join("|"))).sort().join("\n"); t("download matches the file exactly", sig(back) === sig(tours));
// a family finds a youth archer (name taken from the file, never printed)
const y = tours.find((x) => /JOAD Target Nationals & JOAD U.S. Open/.test(x.name) && x.start > "2026").rows.find((r) => R.usable(r) && /U15/.test(r[2])), [first, ...rest] = y[1].split(" ");
const u = as("ann"); await S.createFamily(u, "Ann"); let f = await S.loadFamily(u, "ann"); await S.addArcher(u, f, { first, last: rest.join(" "), birthday: "2012-03-03", state: "Texas", bow: "Compound", nums: {} }); f = await S.loadFamily(u, "ann");
let l = await S.findResults(u, f, f.kids[0]); t(`family finds their archer (${l.length} results)`, l.some((x) => x.s === +y[5])); console.log("   divisions:", [...new Set(l.map((x) => x.c))].join(", "));
t("add them all", (await Promise.all(l.map((x) => S.addResult(u, "ann", f.kids[0].id, x)))).every(Boolean)); f = await S.loadFamily(u, "ann"); t("scores on profile", f.kids[0].scores.length === l.length); l = await S.findResults(u, f, f.kids[0]); t("shown as already added", l.every((x) => x.have));
// same name, older birthday: youth results hidden, and used results refused
const v = as("bob"); await S.createFamily(v, "Bob"); let g = await S.loadFamily(v, "bob"); await S.addArcher(v, g, { first, last: rest.join(" "), birthday: "1980-01-01", state: "Texas", bow: "Compound", nums: {} }); g = await S.loadFamily(v, "bob");
const l2 = await S.findResults(v, g, g.kids[0]); t("a 46-year-old with the same name sees no U15 results", !l2.some((x) => /U1\d/.test(x.c))); t("a used result can't be added again", (await S.addResult(v, "bob", g.kids[0].id, l[0])) === false);
await S.removeItem("ann", f.kids[0].id, "scores", f.kids[0].scores[0]).catch(() => {}); as("ann"); await S.removeItem("ann", f.kids[0].id, "scores", f.kids[0].scores[0]); f = await S.loadFamily(u, "ann"); t("deleting frees it", (await S.findResults(u, f, f.kids[0])).filter((x) => !x.have).length === 1);
// admin: re-save, opt out, remove, resume
as("boss"); all = await R.tournaments(); const small = tours.find((x) => /SoCal/.test(x.name)), copy = { ...small, rows: small.rows.filter((r) => norm(r[1]) !== norm(small.rows[0][1])) }, gone = small.rows[0][1];
await R.save([copy], all); all = await R.tournaments(); t("update replaces, still 16", all.length === 16); t("dropped archer is gone from that tournament", !(await R.findPerson(gone, all.filter((x) => x.id === small.id))).length);
const hits = await R.findPerson(y[1], all); await R.removePerson(y[1], hits); t("name removed everywhere", hits.length > 0 && !(await R.findPerson(y[1], all)).length); const again = tours.find((x) => /JOAD Target Nationals & JOAD U.S. Open/.test(x.name) && x.start > "2026"); await R.save([{ ...again, rows: [...again.rows, y] }], all); t("stays off when added again", !(await R.findPerson(y[1], await R.tournaments())).length);
const real = fb.writeBatch; let c = 0; fb.writeBatch = (d) => { if (++c > 2) throw Object.assign(Error("x"), { code: "resource-exhausted" }); return real(d); }; const tid = small.id; let threw = false; try { await R.save([{ ...small }], await R.tournaments()); } catch { threw = true; } fb.writeBatch = real; all = await R.tournaments(); const st = all.find((x) => x.id === tid); t("stopped load is flagged", threw && !!st.load); await R.resume(all, st.load, () => {}); all = await R.tournaments(); t("finish loading works", all.length === 16 && all.every((x) => !x.load));
await R.removeTournament(all.find((x) => x.id === tid), () => {}); all = await R.tournaments(); const docs = await getDocs(collection(fb.db, "results")); t("remove a tournament", all.length === 15 && !docs.docs.some((d) => d.data().t[tid]));
await env.cleanup(); console.log(bad ? bad + " FAILED" : "ALL PASSED"); process.exit(0);
