// Loads Firebase. The sample profile uses made-up data in memory instead, and never touches the real site.
import { firebaseConfig } from "./firebase-config.js";
const V = "https://www.gstatic.com/firebasejs/13.5.1/";
export const SAMPLE = new URLSearchParams(location.search).has("sample");
export const READY = SAMPLE || !!firebaseConfig;
let mod = {};
if (SAMPLE) mod = await import("./sample.js");
else if (firebaseConfig) {
  const [app, auth, fs] = await Promise.all([import(V + "firebase-app.js"), import(V + "firebase-auth.js"), import(V + "firebase-firestore.js")]);
  const a = app.initializeApp(firebaseConfig);
  mod = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
}
export const fb = mod;
