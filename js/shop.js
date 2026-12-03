'use strict';
/* =========================================================================
   SHOPS: somewhere to spend gold.
   - The bookkeeper adds a "shop" to the scene when the player walks into a
     market, smithy, inn, apothecary or trading post (or asks to buy).
   - The shop renders under that scene as a stock list with prices.
   - Buying takes the price off the player's gold and puts the item in their
     gear, so the sheet, the GM prompt and the story all agree.
   - The stock and what has been bought live on the message, so it survives a
     reload, an undo and a Drive sync.
   ========================================================================= */
const SHOP_MAX = 8;
function shopNorm(x) {
  if (!x || typeof x !== 'object') return null;
  const items = arr(x.items).map(it => {
    if (!it) return null;
    const o = typeof it === 'object' ? it : { name: String(it) };
    const name = String(o.name || '').trim().slice(0, 60);
    if (!name) return null;
    return { name, desc: String(o.desc || o.description || '').trim().slice(0, 180), price: clamp(num(o.price), 1, 5000),
      tier: TIERS.includes(String(o.tier || '').toUpperCase()) ? String(o.tier).toUpperCase() : '' };
  }).filter(Boolean).slice(0, SHOP_MAX);
  if (!items.length) return null;
  return { name: String(x.name || 'The shop').trim().slice(0, 60), keeper: String(x.keeper || '').trim().slice(0, 80),
    greeting: String(x.greeting || '').trim().slice(0, 240), items };
}
const shopSold = (shop, name) => arr(shop?.bought).some(n => String(n).toLowerCase() === String(name).toLowerCase());

function shopHTML(m, c) {
  const shop = m?.shop; if (!shop || !arr(shop.items).length || m.shopClosed || !c) return '';
  const gold = num(c.character.gold);
  return `<div class="shopcard"><div class="h">${icon('scroll')} ${esc(shop.name)}${shop.keeper ? `<small>${esc(shop.keeper)}</small>` : ''}</div>
    ${shop.greeting ? `<p class="shopgreet">“${esc(shop.greeting)}”</p>` : ''}
    <div class="shopgold">Your purse: <b>${gold} gold</b></div>
    <div class="shoplist">${arr(shop.items).map((it, i) => {
      const sold = shopSold(shop, it.name); const afford = gold >= num(it.price);
      return `<div class="shopitem${sold ? ' sold' : ''}"><div class="grow"><b>${esc(it.name)}${it.tier ? ` <span class="tb ${it.tier}">${it.tier}</span>` : ''}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</div>
        <div class="shopbuy">${sold ? '<span class="hint" style="margin:0">bought</span>' : `<span class="price">${num(it.price)}g</span><button class="btn sm ${afford ? 'gold' : 'ghost'}" data-act="shopbuy" data-mid="${m.id}" data-i="${i}" ${afford ? '' : 'disabled'} title="${afford ? 'Buy it' : 'Not enough gold'}">Buy</button>`}</div></div>`;
    }).join('')}</div>
    <button class="link" data-act="shopclose" data-mid="${m.id}">Leave the counter</button></div>`;
}

function shopBuy(c, msgId, idx) {
  const m = arr(c?.messages).find(x => x.id === msgId); const shop = m?.shop;
  const it = arr(shop?.items)[num(idx)];
  if (!it) return;
  if (shopSold(shop, it.name)) { toast(`${it.name} is already in your pack.`); return; }
  const ch = c.character; const price = num(it.price);
  if (num(ch.gold) < price) { toast(`Not enough gold: that costs ${price} and you have ${num(ch.gold)}.`, 4000); return; }
  ch.gold -= price;
  ch.gear.push(normGear({ name: it.name, desc: it.desc, tier: it.tier }));
  shop.bought = [...arr(shop.bought), it.name];
  m.notes = arr(m.notes); m.notes.push({ t: `−${price} gold · + ${it.name}`, k: 'gold' });
  touch(c); scheduleSync();
  renderLog(); renderHUD();
  toast(`Bought ${it.name} for ${price} gold.`, 3000);
}

function shopAction(act, el, c) {
  if (!c) return false;
  switch (act) {
    case 'shopbuy': shopBuy(c, el.dataset.mid, el.dataset.i); return true;
    case 'shopclose': { const m = arr(c.messages).find(x => x.id === el.dataset.mid); if (m) { m.shopClosed = true; touch(c); renderLog(); } return true; }
  }
  return false;
}
