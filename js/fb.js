// Loads Firebase. The sample profile uses made-up data in memory instead, and never touches the real site.
import { firebaseConfig, OPEN } from "./firebase-config.js";
const V = "https://www.gstatic.com/firebasejs/13.5.1/";
export const SAMPLE = new URLSearchParams(location.search).has("sample");
let preview = new URLSearchParams(location.search).has("preview");
try { if (preview) sessionStorage.setItem("preview", "1"); else preview = sessionStorage.getItem("preview") === "1"; } catch { /* private window */ }
export const READY = SAMPLE || (!!firebaseConfig && (OPEN || preview));
let mod = {};
if (SAMPLE) mod = await import("./sample.js");
else if (READY) {
  const [app, auth, fs] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-firestore.js")]);
  const a = app.initializeApp(firebaseConfig);
  mod = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
}
export const fb = mod;
