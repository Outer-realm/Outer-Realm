'use strict';
/* Shop test — no browser, no network.
   Loads js/shop.js into a VM with the app's helpers stubbed and checks that
   gold leaves the purse, the item lands in gear, and nothing can be bought
   twice or without enough coin.

     node test/shop.test.js
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js/shop.js'), 'utf8');

const ctx = vm.createContext({ console });
vm.runInContext(`
  const arr = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const num = v => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : 0; };
  const TIERS = ['D','C','B','A','S'];
  const normGear = g => ({ id: 'g' + Math.random().toString(36).slice(2, 6), name: String(g.name || 'Item'), desc: String(g.desc || ''), tier: g.tier || '' });
  const icon = () => '';
  const esc = s => String(s ?? '');
  let toasts = [];
  const toast = m => { toasts.push(m); };
  const touched = { n: 0 };
  const touch = () => { touched.n++; };
  const scheduleSync = () => {};
  const renderLog = () => {}; const renderHUD = () => {};
  ${src}
  ;globalThis.__shop = { shopNorm, shopBuy, shopSold, shopHTML, toasts: () => toasts, touched };
`, ctx, { filename: 'shop.js' });
const S = ctx.__shop;

let pass = 0, fail = 0;
function is(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('PASS  ' + name); return; }
  fail++; console.log('FAIL  ' + name + '\n      got: ' + JSON.stringify(got) + '\n      want:' + JSON.stringify(want));
}

/* ---------- stock ---------- */
{
  const s = S.shopNorm({ name: 'Harrow & Sons, Smiths', keeper: 'Harrow, soot-stained', greeting: 'Blades, hinges, horseshoes.',
    items: [{ name: 'Iron dagger', desc: 'Plain but honest', price: '4', tier: 'd' }, { desc: 'no name' }, { name: 'Hand axe', price: 12.6, tier: 'Z' }] });
  is('the shop keeps its name', s.name, 'Harrow & Sons, Smiths');
  is('unnamed stock is dropped', s.items.length, 2);
  is('prices are whole gold', s.items[0].price, 4);
  is('tiers are read in caps, junk tiers dropped', [s.items[0].tier, s.items[1].tier], ['D', '']);
  is('prices round to whole gold', s.items[1].price, 13);
  is('a shop with no real stock is not a shop', S.shopNorm({ name: 'Empty stall', items: [] }), null);
  is('a shop with no items at all is not a shop', S.shopNorm({}), null);
  is('too much stock is capped', S.shopNorm({ items: Array.from({ length: 20 }, (_, i) => ({ name: 'Item ' + i, price: 1 })) }).items.length, 8);
}

/* ---------- buying ---------- */
function camp(gold = 20, gear = []) {
  return { character: { name: 'Wren', gold, gear }, messages: [{ id: 'm1', role: 'gm', text: 'The smith looks up.', notes: [] }] };
}
function stock() { return S.shopNorm({ name: 'Harrow & Sons', items: [{ name: 'Iron dagger', price: 8 }, { name: 'Fine mail', price: 60 }] }); }
{
  const c = camp(20); c.messages[0].shop = stock();
  S.shopBuy(c, 'm1', 0);
  is('the price leaves the purse', c.character.gold, 12);
  is('the item lands in gear', c.character.gear.map(g => g.name), ['Iron dagger']);
  is('the shop remembers what was bought', c.messages[0].shop.bought, ['Iron dagger']);
  is('the scene notes the purchase', c.messages[0].notes.some(n => /Iron dagger/.test(n.t)), true);

  S.shopBuy(c, 'm1', 0);
  is('the same item cannot be bought twice', c.character.gold, 12);
  is('and gear does not double up', c.character.gear.length, 1);

  const before = c.character.gold;
  S.shopBuy(c, 'm1', 1);
  is('a shop item too dear is refused', c.character.gold, before);
  is('and nothing joins the gear', c.character.gear.length, 1);
  is('the refusal says why', /Not enough gold/.test(S.toasts().slice(-1)[0] || ''), true);
}

/* ---------- buying from a scene that has no shop is harmless ---------- */
{
  const c = camp(20);
  S.shopBuy(c, 'm1', 0);
  is('no shop means no charge', c.character.gold, 20);
  S.shopBuy(c, 'nope', 0);
  is('an unknown scene is ignored', c.character.gold, 20);
}

/* ---------- the card ---------- */
{
  const c = camp(10); c.messages[0].shop = stock();
  const html = S.shopHTML(c.messages[0], c);
  is('the card names the shop', /Harrow & Sons/.test(html), true);
  is('the purse is shown', /Your purse: <b>10 gold<\/b>/.test(html), true);
  is('a dear item cannot be bought from the card', /data-act="shopbuy"[^>]*disabled/.test(html), true);
  is('a sold item shows as bought', (() => { c.messages[0].shop.bought = ['Iron dagger']; return /bought/.test(S.shopHTML(c.messages[0], c)); })(), true);
  is('closing the counter hides it', (() => { c.messages[0].shopClosed = true; return S.shopHTML(c.messages[0], c) === ''; })(), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
