'use strict';
/* =========================================================================
   The front door. A local sign-in for now: the username names the account,
   any password opens it, and nothing leaves the device. Real accounts and
   proper passwords can slot in behind these three functions later.
   ========================================================================= */
const ACCOUNT_KEY = 'iq.user';
function accountName() {
  const u = LS.get(ACCOUNT_KEY, null);
  if (typeof u === 'string') return u.trim();
  return u && typeof u === 'object' && u.name ? String(u.name).trim() : '';
}
const signedIn = () => !!accountName();

function renderGate(msg) {
  S.view = 'gate'; S.modal = null;
  const root = $('#modalRoot'); if (root) root.innerHTML = '';
  document.title = 'Sign in · ' + APP;
  const last = String(LS.get('iq.lastName', '') || '');
  app().innerHTML = `<div class="gate"><form class="gatebox" id="gateForm" novalidate>
    ${LOGO}
    <h1>Welcome back</h1>
    <p class="sub">Your stories stay on this device. Say who you are to open them.</p>
    <label class="f"><span>Username</span><input id="gateUser" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(last)}" placeholder="username"></label>
    <label class="f"><span>Password</span><input id="gatePass" name="password" type="password" autocomplete="current-password" placeholder="password"></label>
    ${msg ? `<p class="hint" style="color:var(--red)">${esc(msg)}</p>` : ''}
    <button class="btn gold wide" type="submit">${icon('play')} Enter the Realm</button>
    <p class="hint" style="margin-top:12px">For now this is a local sign-in: the username names your account and any password opens it. Don't reuse a password you care about — real security comes later.</p>
  </form></div>`;
  setTimeout(() => { const u = $('#gateUser'); if (u) { u.focus(); if (last) u.select(); } }, 70);
}

function signIn() {
  const u = String($('#gateUser')?.value || '').trim().slice(0, 40);
  const p = String($('#gatePass')?.value || '');
  if (!u) { toast('Type a username.'); return; }
  if (!p) { toast('Type a password — any password works for now.'); return; }
  LS.set(ACCOUNT_KEY, { name: u, at: Date.now() });
  LS.set('iq.lastName', u);
  document.title = APP;
  renderLibrary();
  toast(`Welcome, ${u}.`);
}

function signOut() {
  LS.set(ACCOUNT_KEY, null);
  renderGate();
}

document.addEventListener('submit', e => {
  if (e.target && e.target.id === 'gateForm') { e.preventDefault(); signIn(); }
});
