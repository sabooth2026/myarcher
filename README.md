# MyArcher.live
Private archery profiles for families. Static pages, with Firebase for sign-in and data.

- `index.html` home page, `app.html` family app, `admin.html` review page, `contact.html`
- `js/store.js` every read and write. `firestore.rules` what each person is allowed to do.
- `app.html?sample` and `admin.html?sample=admin` run on made-up data and never touch the real site.
- Tests: with the Firestore emulator on port 8080, run `node tests/rules.test.mjs`, then copy `js/store.js`, `js/util.js` and `js/results.js` into `tests/flow/` and run `node run.js` (and `node load.js file.csv`) there. Needs `firebase` and `@firebase/rules-unit-testing`.

Never commit real names, scores, exports, or private keys to this repo.
