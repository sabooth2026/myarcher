# MyArcher.live
Private archery profiles for families. Static pages, with Firebase for sign-in and data.

- `index.html` home page, `app.html` family app, `admin.html` review page, `contact.html`
- `js/store.js` every read and write. `firestore.rules` what each person is allowed to do.
- `app.html?sample` and `admin.html?sample=admin` run on made-up data and never touch the real site.
- Rules tests: `tests/rules.test.mjs`, run with the Firestore emulator.

Never commit real names, scores, exports, or private keys to this repo.
