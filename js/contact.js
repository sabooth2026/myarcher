import { fb, READY } from "./fb.js";
import { sendContact } from "./store.js";
import { $, html, clean, field, TOPICS } from "./util.js";
const root = $("#app"); let sending = false;
const draw = (u) => { root.innerHTML = html`<h1>Contact us</h1><p class="lead">Send us a message and we will reply by email.</p><form novalidate>${field("name", "Your name", { value: (u && u.displayName) || "", attrs: 'autocomplete="name" maxlength="80"' })}${field("email", "Your email", { type: "email", value: (u && u.email) || "", attrs: 'autocomplete="email" maxlength="120"' })}${field("topic", "What is it about?", { opts: TOPICS })}${field("message", "Your message", { type: "textarea", attrs: 'rows="6" maxlength="3000"', hint: "Please leave out member numbers and birthdays. We will ask if we need them." })}<p class="error" role="alert" hidden></p><button class="btn gold wide">Send message</button></form>`; };
if (!READY) root.innerHTML = html`<h1>Contact us</h1><p class="lead">Messages open when the site does. Please check back soon.</p>`;
else { let shown = false; fb.onAuthStateChanged(fb.auth, (u) => { if (!shown || (u && !$("#f-message")?.value)) { draw(u); shown = true; } }); }
root.addEventListener("submit", async (e) => {
  e.preventDefault(); if (sending) return;
  const v = e.target.elements, p = $(".error", e.target), bad = (m) => { p.textContent = m; p.hidden = false; }, d = { name: clean(v.name.value), email: clean(v.email.value).toLowerCase(), topic: v.topic.value, message: v.message.value.trim() };
  if (!d.name) return bad("Enter your name."); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return bad("Enter your email address."); if (!d.message) return bad("Write a message first.");
  sending = true;
  try { await sendContact(fb.auth.currentUser, d); root.innerHTML = html`<h1>Message sent</h1><p class="lead">Thanks, ${d.name.split(" ")[0]}. We'll reply to ${d.email}.</p><a class="btn gold" href="index.html">Home page</a>`; }
  catch (x) { console.error(x); bad("That didn't send. Check your internet and try again."); }
  sending = false;
});
