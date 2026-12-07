'use strict';
/* =========================================================================
   Home screens: top menu, My Games, Discover Campaigns, Characters, Gallery
   ========================================================================= */
Object.assign(ICON, {
  play: '<path d="M7 5v14l11-7z" fill="currentColor" stroke="none"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  swords: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5L18 3h3v3l-3.5 8.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z"/>'
});
const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="16" cy="16" rx="13" ry="5" fill="none" stroke="currentColor" stroke-width="1.6" transform="rotate(-24 16 16)"/><circle cx="16" cy="16" r="4.5" fill="currentColor"/><circle cx="26.5" cy="10" r="1.8" fill="currentColor"/></svg>`;
const HOME_TABS = { games: ['swords', 'Games'], pals: ['heart', 'Companions'], discover: ['compass', 'Campaigns'], chars: ['person', 'Characters'], gallery: ['image', 'Gallery'], forge: ['panel', 'Forge'] };

/* The bar stays tiny and the menu button carries everything else: on a narrow desktop the old row of
   tabs ran off the edge with no way to scroll it, and the phone had the same trouble. */
function openDrawer(on) {
  const w = $('#drawerWrap'); if (!w) return;
  w.classList.toggle('on', !!on); w.setAttribute('aria-hidden', on ? 'false' : 'true');
  const b = $('.menubtn'); if (b) b.setAttribute('aria-expanded', on ? 'true' : 'false');
  if (on) setTimeout(() => w.querySelector('.drawer button')?.focus(), 130);
}
function topNavHTML(active) {
  const me = typeof accountName === 'function' ? accountName() : '';
  const theme = typeof themePref === 'function' ? themePref() : 'dark';
  const item = (k, ic, label) => `<button class="${active === k ? 'on' : ''}" data-act="htab" data-t="${k}">${icon(ic)}<span>${label}</span><span class="dchev">›</span></button>`;
  return `<header class="topnav">
    <button class="brandmark" data-act="htab" data-t="games" aria-label="${APP} home">${LOGO}<span>${APP.toUpperCase()}</span></button>
    <div class="navend">
      <button class="iconbtn" data-act="themetoggle" aria-label="Switch between light and dark" title="Light or dark">${icon(theme === 'light' ? 'moon' : 'sun')}</button>
      <button class="iconbtn" data-act="sync" aria-label="Sync with Google Drive" title="Sync with Google Drive">${icon('cloud')}</button>
      <button class="btn gold sm" data-act="new">${icon('play')}<span>New game</span></button>
      <button class="iconbtn menubtn" data-act="menuopen" aria-label="Open the menu" aria-expanded="false">${icon('menu')}</button>
    </div></header>
    <div class="drawerwrap" id="drawerWrap" aria-hidden="true">
      <div class="scrim" data-act="menuclose"></div>
      <aside class="drawer" role="dialog" aria-label="Menu" aria-modal="true">
        <div class="dhead">${LOGO}<div class="grow"><b>${APP}</b><small>${me ? 'Signed in as ' + esc(me) : 'Not signed in'}</small></div><button class="iconbtn" data-act="menuclose" aria-label="Close the menu">${icon('x')}</button></div>
        <nav class="dnav">${Object.entries(HOME_TABS).map(([k, [ic, label]]) => item(k, ic, label)).join('')}</nav>
        <div class="dsep"></div>
        <div class="dtheme">
          <button class="${theme === 'dark' ? 'on' : ''}" data-act="theme" data-v="dark">${icon('moon')} Dark</button>
          <button class="${theme === 'light' ? 'on' : ''}" data-act="theme" data-v="light">${icon('sun')} Light</button>
        </div>
        <nav class="dnav">
          <button data-act="settings">${icon('gear')}<span>All settings</span><span class="dchev">›</span></button>
          ${cur() ? `<button data-act="gamesettings">${icon('gear')}<span>This game's settings</span><span class="dchev">›</span></button>` : ''}
          <button data-act="setup">${icon('spark')}<span>Setup</span><span class="dchev">›</span></button>
          <button data-act="check">${icon('shield')}<span>System check</span><span class="dchev">›</span></button>
          <button data-act="guide">${icon('help')}<span>Rules &amp; guide</span><span class="dchev">›</span></button>
        </nav>
        <div class="dsep"></div>
        <div class="dmini">
          <button class="btn sm" data-act="export">${icon('download')} Backup</button>
          <button class="btn sm" data-act="import">${icon('upload')} Restore</button>
        </div>
        <div class="dfoot"><p class="name">${me ? esc(me) : 'Guest'}</p><button class="btn danger wide" data-act="signout">${icon('person')} Sign out</button></div>
      </aside>
    </div>`;
}
const allGames = () => Object.values(S.campaigns).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
const gameKind = c => c.mode === 'companion' ? 'Companion' : c.mode === 'mp' ? 'Multiplayer' : 'Single player';
const turnsOf = c => arr(c.messages).filter(m => m.role === 'player' && !m.hidden).length;
/* One cover per game, fixed the first time the game is seen and kept in the campaign itself, so every device
   shows the same picture and no page load ever asks for a new one. A game that already has pictures keeps
   its newest one as the cover; a brand-new game gets an establishing shot of its setting. */
function ensureCover(c) {
  if (!c || S.settings.image.mode === 'off' || c.mode === 'companion') return null;
  if (c.cover && c.cover.prompt) return c.cover;
  const m = [...arr(c.messages)].reverse().find(x => x.image);
  const g = arr(c.gallery).find(x => x.kind === 'place') || arr(c.gallery)[0];
  const src = m?.image || g;
  if (src && src.prompt) {
    c.cover = { ...src, kind: 'cover' };   /* the picture it already has, frozen as it is */
  } else {
    const seed = 10000 + (parseInt(hashStr(String(c.id || c.title || 'cover')).slice(0, 6), 16) % 90000);
    const shot = String(c.premise || '').split('.')[0].slice(0, 220);
    c.cover = { prompt: [c.title, c.genre, shot, 'wide establishing shot of the setting, no people in the foreground, no text'].filter(Boolean).join(', ').slice(0, 900), seed, kind: 'cover' };
  }
  /* the key it was painted under, or one worked out now, pinned on the cover */
  const subj = c.cover.subj && typeof subjChar === 'function' ? subjChar(c.cover.subj) : null;
  const ref = S.settings.image.refPhotos !== false && c.cover.subj && typeof subjRef === 'function' ? subjRef(c.cover.subj) : null;
  picKey(c.cover, c, subj, ref);
  touch(c); scheduleSync();
  return c.cover;
}
function coverOf(c) {
  if (S.settings.image.mode === 'off') return '';
  const cover = ensureCover(c);
  return cover ? imageUrl(cover, c) : '';
}
const portraitOf = (ch, c) => ch?.portrait && S.settings.image.mode !== 'off' ? imageUrl(ch.portrait, c) : '';
const imgTag = (src, cls = '', alt = '') => src ? `<img class="${cls}" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" onerror="this.style.display='none'">` : '';
const initial = s => esc((String(s || '?').trim()[0] || '?').toUpperCase());

/* the latest story text, for the "current situation" preview */
function situationOf(c) {
  const m = [...arr(c.messages)].reverse().find(x => x.role === 'gm' && String(x.text || x.raw || '').trim()) || [...arr(c.messages)].reverse().find(x => x.role === 'comp');
  const t = String(m?.text || m?.raw || '').replace(/\[[^\]]*\]/g, '').replace(/[*_#>]/g, '').trim();
  return t ? t.split(/\n{2,}/).slice(0, 2).join('\n\n') : c.premise || '';
}

function renderLibrary() {
  S.view = 'library'; musicScene(null);
  const tab = HOME_TABS[S.homeTab] ? S.homeTab : 'games';
  const body = tab === 'pals' ? palsHomeHTML() : tab === 'discover' ? discoverHTML() : tab === 'chars' ? charsHTML() : tab === 'gallery' ? homeGalleryHTML() : tab === 'forge' ? forgeHTML() : gamesHTML();
  app().innerHTML = `<div class="home">${topNavHTML(tab)}<main class="hmain">
    ${!textReady() ? `<div class="card notice"><b>Welcome to ${APP}! Let's get you set up.</b><p class="hint" style="color:var(--ink)">About five minutes: connect your AI (your own PC with Ollama, or a free key), and optionally Google Drive.</p><div class="row" style="margin-top:12px"><button class="btn white" data-act="setup">${icon('spark')} Start setup</button>${Drive.configured() && /^https?:/.test(location.protocol) ? `<button class="btn" data-act="sync">${icon('cloud')} I've set up before: connect Drive</button>` : ''}</div></div>` : ''}
    ${body}
    <footer class="hfoot">
      <div class="row wrap">
        <button class="btn sm ghost" data-act="setup">${icon('spark')} Setup</button>
        <button class="btn sm ghost" data-act="export">${icon('download')} Backup</button>
        <button class="btn sm ghost" data-act="import">${icon('upload')} Restore</button>
        <button class="btn sm ghost" data-act="guide">${icon('help')} Rules &amp; guide</button>
      </div>
      <div class="syncline" id="syncline">${esc(S.syncStatus || (Drive.configured() ? 'Google Drive ready: tap the cloud to sync' : 'Saved on this device'))}</div>
    </footer></main></div>`;
}

/* ---------- My Games ---------- */
/* when the mode tab, the rating filter and the search between them hide every game, say which ones did it */
function emptyGamesMsg(filt, rf, q) {
  const mode = { solo: 'Single player', mp: 'Multiplayer', companion: 'Companion' }[filt] || '';
  let msg = 'No';
  if (rf !== 'all') msg += ` ${rf}`;
  msg += ' games';
  if (q) msg += ` match "${esc(q)}"`;
  if (mode) msg += ` in ${mode} mode`;
  return msg + '.';
}
/* one sort control for the three lists that hold a lot of things */
function sortedBy(list, mode, nameOf, timeOf) {
  const l = list.slice(); const s = String(mode || 'recent');
  if (s === 'az' || s === 'za') return l.sort((a, b) => String(nameOf(a) || '').localeCompare(String(nameOf(b) || '')) * (s === 'za' ? -1 : 1));
  if (s === 'oldest') return l.sort((a, b) => (timeOf(a) || 0) - (timeOf(b) || 0));
  return l.sort((a, b) => (timeOf(b) || 0) - (timeOf(a) || 0));
}
function sortSelect(id, val, label = 'Sort') {
  return `<select id="${id}" aria-label="${label}" style="width:auto">${[['recent', 'Newest first'], ['oldest', 'Oldest first'], ['az', 'A–Z'], ['za', 'Z–A']].map(([v, l]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
}

function gamesHTML() {
  const filt = S.gameFilter || 'all';
  const q = String(S.gameQ || '').toLowerCase();
  const all = allGames();
  const sort = S.gameSort || 'recent';
  if (!all.length) return `<section class="hero">
      <h1>Your story starts with a single choice.</h1>
      <p>Pick a ready-made world or build your own. Your Game Master runs on your own AI: no turn limits, no filters.</p>
      <div class="row center"><button class="btn white lg" data-act="new">${icon('play')} Start new game</button><button class="btn lg" data-act="htab" data-t="discover">${icon('compass')} Browse campaigns</button></div></section>`;
  const rf = S.ratingFilter && RATINGS.includes(S.ratingFilter) ? S.ratingFilter : 'all';
  const list = sortedBy(all.filter(c => (filt === 'all' || (filt === 'solo' ? !c.mode || c.mode === 'solo' : c.mode === filt))
    && (rf === 'all' || normRating(c.rating) === rf)
    && (!q || `${c.title} ${c.character?.name} ${normRating(c.rating)} ${RATING_LABEL[normRating(c.rating)]} ${RATING_BLURB[normRating(c.rating)]}`.toLowerCase().includes(q))), sort, c => c.title, c => c.updatedAt);
  const sel = S.campaigns[S.gameSel] && list.includes(S.campaigns[S.gameSel]) ? S.campaigns[S.gameSel] : list[0];
  return `<div class="hhead"><h1>My Games</h1>
      <div class="row wrap" style="gap:8px;align-items:center">
        <select id="ratingFilter" aria-label="Filter by content rating" style="width:auto" title="Show only one content rating">${[['all', 'All ratings'], ...RATINGS.map(r => [r, RATING_LABEL[r]])].map(([v, l]) => `<option value="${v}" ${rf === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${sortSelect('gameSort', sort)}
        <div class="seg">${[['all', 'All'], ['solo', 'Single player'], ['mp', 'Multiplayer'], ['companion', 'Companion']].map(([k, l]) => `<button class="${filt === k ? 'on' : ''}" data-act="gfilter" data-k="${k}">${l}</button>`).join('')}</div>
      </div></div>
    <div class="gamesplit">
      <div class="glist panelbox">
        <label class="search">${icon('search')}<input type="search" id="gameQ" placeholder="Search" value="${esc(S.gameQ || '')}"></label>
        ${list.length ? list.map(c => `<button class="gamerow ${c === sel ? 'on' : ''}" data-act="gsel" data-id="${c.id}">
            <span class="gthumb">${imgTag(coverOf(c)) || initial(c.title)}</span>
            <span class="grow"><b>${esc(c.title)}${c.character?.name && c.mode !== 'companion' ? ', ' + esc(c.character.name) : ''}</b><small>${gameKind(c)} · ${esc(normRating(c.rating))} · played ${esc(ago(c.updatedAt))}</small></span>
            <span class="chev">›</span></button>`).join('') : `<p class="empty">${emptyGamesMsg(filt, rf, q)}</p>`}
      </div>
      ${sel ? gamePreviewHTML(sel) : '<div class="gprev panelbox"></div>'}
    </div>`;
}
function gamePreviewHTML(c) {
  const ch = c.character || {}; const pic = portraitOf(ch, c);
  const party = c.mode === 'mp' && arr(c.players).length > 1 ? c.players : [ch];
  return `<div class="gprev panelbox">
    <h2>${esc(c.title)}</h2>
    <p class="hint" style="margin:2px 0 10px">${esc(ratingTag(c))} · ${esc(RATING_BLURB[normRating(c.rating)])}</p>
    <div class="lbl">${icon('scroll')} Current situation</div>
    <div class="situ">${esc(situationOf(c)).replace(/\n\n/g, '</p><p>').replace(/^/, '<p>') + '</p>'}</div>
    <div class="lbl">${icon('person')} ${c.mode === 'companion' ? 'You' : party.length > 1 ? 'Characters' : 'Character'}</div>
    <div class="row wrap">${party.map(p => `<div class="charchip">${imgTag(portraitOf(p, c), 'cp') || `<span class="cp ph">${initial(p.name)}</span>`}<span><b>${esc(p.name)}</b><small>${esc(p.storyRole || gameKind(c))}</small>${c.mode === 'companion' ? '' : `<em>Lvl ${p.level || 1}</em>`}</span></div>`).join('')}</div>
    <div class="lbl">${icon('redo')} ${turnsOf(c)} turn${turnsOf(c) === 1 ? '' : 's'} played${arr(c.party).length ? ` · ${c.mode === 'companion' ? 'Cast' : 'Party'}: ${esc(activeParty(c).map(p => p.name).join(', ') || 'none')}` : ''}</div>
    <div class="gpfoot"><button class="link danger" data-act="del" data-id="${c.id}">${icon('trash')} Delete game</button>
      <button class="btn white" data-act="open" data-id="${c.id}">${icon('play')} Continue</button></div></div>`;
}

/* ---------- Discover Campaigns ---------- */
const scenCover = sc => S.settings.image.mode === 'off' ? '' : imageUrl({ prompt: `${sc.title}, ${sc.genre}. ${sc.premise.split('.')[0]}. Wide establishing shot of the setting, no text`, seed: 4242 + sc.id.length * 31 }, { artStyle: sc.art, rating: 'PG-13' });
function discoverHTML() {
  const all = SCENARIOS.filter(s => s.id !== 'custom');
  const custom = SCENARIOS.find(s => s.id === 'custom');
  const rf = S.scenRating && RATINGS.includes(S.scenRating) ? S.scenRating : 'all';
  const q = String(S.scenQ || '').trim(); const ql = q.toLowerCase();
  const list = all.filter(sc => (rf === 'all' || normRating(sc.rating) === rf)
    && (!ql || `${sc.title} ${sc.genre} ${sc.tone} ${sc.premise} ${ratingShort(sc)} ${ratingTag(sc)}`.toLowerCase().includes(ql)));
  const card = sc => `<article class="camcard">
        <div class="cimg" style="--h:${(sc.id.length * 47) % 360}">${imgTag(scenCover(sc), '', sc.title)}</div>
        <div class="cbody"><h3>${esc(sc.title)}</h3><div class="cgenre">${esc(sc.genre)} ${ratingChip(sc)}</div><p>${esc(sc.premise)}</p>
          <div class="cfoot"><span class="tagline">${esc(sc.tone)}</span><button class="btn sm" data-act="scenplay" data-id="${sc.id}">${icon('play')} Play</button></div></div></article>`;
  const customCard = custom ? `<article class="camcard make" data-act="scenplay" data-id="custom"><div class="cimg mk">${icon('plus')}</div><div class="cbody"><h3>Create your own</h3><p>Pick a world, tell the story, play. Or type a real place or a book, show or game world and press Research.</p><div class="cfoot"><span></span><button class="btn sm white" data-act="scenplay" data-id="custom">${icon('plus')} Create</button></div></div></article>` : '';
  return `<div class="hhead"><h1>Discover Campaigns <span class="count">${list.length}</span></h1>
    <div class="row wrap" style="gap:8px;align-items:center">
      <label class="search" style="min-width:220px">${icon('search')}<input type="search" id="scenQ" placeholder="Search campaigns" value="${esc(q)}"></label>
      <select id="scenRating" aria-label="Filter by content rating" style="width:auto" title="Show only campaigns at one content rating">${[['all', 'All ratings'], ...RATINGS.map(r => [r, RATING_LABEL[r]])].map(([v, l]) => `<option value="${v}" ${rf === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div></div>
    <div class="lbl">${icon('spark')} Ready-made worlds</div>
    ${list.length ? '' : `<p class="empty">No ${rf === 'all' ? '' : esc(rf) + ' '}campaigns${q ? ` match "${esc(q)}"` : ''}.</p>`}
    <div class="ccards">${list.map(card).join('')}${customCard}</div>`;
}

/* ---------- Forge (the picture engine's own page, mirrored) ---------- */
/* 7860 is Forge itself; 7861 is the helper in front of it, so a saved helper address becomes the page behind it. */
function forgeUiUrl() {
  const saved = String(LS.get('iq.forgeUi', '') || '').trim().replace(/\/+$/, '');
  if (saved) return saved.replace(/^(https?:\/\/)?localhost/i, 'http://127.0.0.1');
  const helper = String(LS.get('iq.forgeUrl', '') || '').trim().replace(/\/+$/, '');
  const local = /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:\d+)?$/i.test(helper);
  /* Forge listens on 127.0.0.1, so send the frame there directly: "localhost" can resolve to ::1 and hang */
  if (local) return helper.replace(/^(https?:\/\/)?localhost/i, 'http://127.0.0.1').replace(/:7861$/, ':7860');
  return helper.replace(/:7861(\/|$)/, ':7860$1') || 'http://127.0.0.1:7860';
}
/* ---------- painting straight through the helper (works on a phone too) ---------- */
const FORGE_PAINT = { busy: false, pct: 0, img: '', err: '', prompt: '', drive: null, used: null, cfg: null, samplers: null, samplersAsked: false, schedulers: null, models: null, modelsAsked: false };
/* "RealVisXL_V5.0_Lightning_fp16.safetensors [a1b2c3d4]" -> the part a person reads */
const shortModel = n => String(n || '').replace(/\s*\[[^\]]*\]\s*$/, '').replace(/\.(safetensors|ckpt|pt|pth)$/i, '');
const FORGE_SAMPLERS_FALLBACK = FORGE_SAMPLER_NAMES;
/* the panel's settings, remembered between visits (prompt and negative included) */
function forgeCfg() {
  if (!FORGE_PAINT.cfg) {
    /* LS.get already parses the JSON it stored; parsing it twice silently threw the saved panel away */
    const saved = LS.get('iq.forgeCfg', null);
    const cfg = { ...forgePanelDefault(), ...(saved && typeof saved === 'object' ? saved : {}) };
    /* an older panel kept the sampler and the schedule as one name: split it into Forge's two boxes */
    if (!forgeScheduleKey(cfg.scheduler)) {
      const split = forgeSamplerSplit(cfg.sampler, forgePanelDefault().sampler);
      cfg.sampler = split.sampler;
      if (split.scheduler) cfg.scheduler = split.scheduler;
    }
    /* A model the player has not tuned yet starts from the numbers that suit it, so a freshly
       picked checkpoint is not painted with the previous model's steps and CFG. Numbers saved by
       an older build of the app give way to the current defaults instead of hiding them. */
    const key = String(cfg.model || '').trim();
    if (key && String(cfg.tuningRev || '') !== forgeModelRev(key)) Object.assign(cfg, forgeModelCfg(key));
    cfg.tuningRev = key ? forgeModelRev(key) : undefined;
    FORGE_PAINT.cfg = cfg;
  }
  return FORGE_PAINT.cfg;
}
function forgeCfgSave() { try { LS.set('iq.forgeCfg', JSON.stringify(forgeCfg())); } catch {} }
/* each model keeps its own steps, CFG and sampler (synced with your settings, so the phone has them too) */
function forgeTuningStore() {
  const im = S.settings.image;
  if (!im.modelTuning || typeof im.modelTuning !== 'object') im.modelTuning = {};
  return im.modelTuning;
}
function forgeModelCfg(model) {
  const key = String(model || '').trim();
  return forgeTuningMerge(key, key ? forgeTuningStore()[key] : null);
}
/* tunings saved by an older build are rewritten with the current numbers, so the next visit
   already shows them (the phone picks the same change up through settings sync) */
function forgeTuningMigrate() {
  const store = forgeTuningStore();
  let changed = false;
  Object.keys(store).forEach(k => {
    if (String(store[k] && store[k].rev || '') !== forgeModelRev(k)) { store[k] = { ...forgeTuningMerge(k, store[k]), rev: forgeModelRev(k) }; changed = true; }
  });
  return changed;
}
/* prompts kept for later (saved with your settings, so the phone has them too) */
function savedPrompts() {
  const im = S.settings.image;
  if (!Array.isArray(im.savedPrompts)) im.savedPrompts = [];
  return im.savedPrompts;
}
function savedPromptOptions() {
  const list = savedPrompts(); const cur = FORGE_PAINT.savedPick || '';
  return `<option value="">Saved prompts${list.length ? ' (' + list.length + ')' : ''}</option>`
    + list.map(x => `<option value="${esc(x.name)}" ${x.name === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
}
function forgeModelCfgSave(model, cfg) {
  const key = String(model || '').trim(); if (!key) return;
  const t = forgeTuningStore();
  t[key] = { steps: cfg.steps, cfg: cfg.cfg, sampler: cfg.sampler, scheduler: cfg.scheduler, shape: cfg.shape, hires: !!cfg.hires, rev: forgeModelRev(key) };
  saveSettings(false);
}
function forgeSamplerList() { return arr(FORGE_PAINT.samplers).length ? FORGE_PAINT.samplers : FORGE_SAMPLERS_FALLBACK; }
function forgeModelOptions() {
  const cur = String(forgeCfg().model || '');
  const story = picCheckpoint();
  const names = arr(FORGE_PAINT.models).map(x => String(x?.title || x?.model_name || '')).filter(Boolean);
  if (cur && !names.includes(cur)) names.unshift(cur);
  return [`<option value="" ${cur ? '' : 'selected'}>Story model${story ? ' — ' + esc(shortModel(story).slice(0, 34)) : ''}</option>`]
    .concat(names.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(shortModel(n).slice(0, 48))}</option>`)).join('');
}
/* every checkpoint this Forge install can load */
async function forgeLoadModels() {
  if (FORGE_PAINT.modelsAsked) return;
  FORGE_PAINT.modelsAsked = true;
  try {
    const r = await fetch(forgeUrl() + '/sdapi/v1/sd-models');
    if (!r.ok) return;
    const list = arr(await r.json()).filter(x => x && (x.title || x.model_name));
    if (!list.length) return;
    FORGE_PAINT.models = list;
    const sel = $('#forgePaintModel'); if (sel) sel.innerHTML = forgeModelOptions();
  } catch { FORGE_PAINT.modelsAsked = false; }
}
function forgeSamplerOptions() {
  const split = forgeSamplerSplit(forgeCfg().sampler, forgePanelDefault().sampler);
  const cur = split.sampler;
  const list = forgeSamplerList().slice();
  if (cur && !list.includes(cur)) list.unshift(cur);
  return list.map(n => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
}
function forgeSchedulerOptions() {
  const cur = forgeScheduleKey(forgeCfg().scheduler) || 'automatic';
  const list = arr(FORGE_PAINT.schedulers).length ? FORGE_PAINT.schedulers : FORGE_SCHEDULES;
  return list.map(([k, l]) => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
}
/* Forge's own sampler and schedule lists, so the panel offers exactly what this install can paint with */
async function forgeLoadSamplers() {
  if (FORGE_PAINT.samplersAsked) return;
  FORGE_PAINT.samplersAsked = true;
  try {
    const r = await fetch(forgeUrl() + '/sdapi/v1/samplers');
    if (r.ok) {
      const list = arr(await r.json()).map(x => String(x?.name || '')).filter(Boolean);
      if (list.length) { FORGE_PAINT.samplers = list; const sel = $('#forgePaintSampler'); if (sel) sel.innerHTML = forgeSamplerOptions(); }
    }
    const rs = await fetch(forgeUrl() + '/sdapi/v1/schedulers');
    if (rs.ok) {
      const list = arr(await rs.json()).map(x => [String(x?.name || ''), String(x?.label || x?.name || '')]).filter(([k]) => k);
      if (list.length) { FORGE_PAINT.schedulers = list; const sel = $('#forgePaintScheduler'); if (sel) sel.innerHTML = forgeSchedulerOptions(); }
    }
  } catch { FORGE_PAINT.samplersAsked = false; }
}
function forgePaintOutHTML() {
  if (FORGE_PAINT.err) return `<p class="hint" style="color:var(--red);margin-top:10px">${esc(FORGE_PAINT.err)}</p>`;
  if (FORGE_PAINT.busy) return `<div style="margin-top:12px"><div class="hpbar"><i style="width:${Math.round((FORGE_PAINT.pct || 0) * 100)}%"></i></div><p class="hint">${Math.round((FORGE_PAINT.pct || 0) * 100)}% — Forge is painting on your PC.</p></div>`;
  if (FORGE_PAINT.img) {
    const u = FORGE_PAINT.used || {};
    return `<div style="margin-top:12px"><img src="${esc(FORGE_PAINT.img)}" alt="Painted picture" style="max-width:100%;border-radius:12px">
      <p class="hint">${u.model ? esc(shortModel(u.model)) + ' · ' : ''}seed ${esc(String(u.seed ?? '?'))} · ${esc(String(u.steps ?? '?'))} steps · CFG ${esc(String(u.cfg ?? '?'))} · ${esc(String(u.sampler || '') + (u.scheduler ? ' · ' + u.scheduler : ''))} · ${esc(String(u.width ?? '?'))}×${esc(String(u.height ?? '?'))}${u.hires ? ' · hires ×1.5' : ''}</p>
      ${FORGE_PAINT.drive?.off ? `<p class="hint">Google Drive is off, so this picture lives only in this tab. Download it, or turn on Settings → Images → Save pictures to Google Drive, to keep it.</p>` : FORGE_PAINT.drive?.sent ? `<p class="hint">Saved to Google Drive, sealed with your vault.${FORGE_PAINT.count > 1 ? ` All ${FORGE_PAINT.drive.sent} of them.` : ''}</p>` : ''}
      ${FORGE_PAINT.count > 1 ? `<p class="hint">${FORGE_PAINT.count} pictures — the first one is shown; every one goes to Drive.</p>` : ''}
      <p class="hint"><a href="${esc(FORGE_PAINT.img)}" download="forge-picture.png">Download this picture</a></p></div>`;
  }
  return '';
}
function forgePaintHTML() {
  forgeLoadSamplers(); forgeLoadModels();
  const cfg = forgeCfg();
  return `<div class="card" id="forgePaintCard" style="max-width:760px;margin-top:16px">
    <b>Paint a picture from here</b>
    <p class="hint" style="color:var(--ink)">Prompt, negative prompt and settings, sent straight to Forge through the helper on your PC — so the same panel works from your phone over Tailscale and when Forge's own window is buried. Every picture is saved to Google Drive, sealed like the rest; nothing is kept on your PC or phone. Helper: <code>${esc(forgeUrl())}</code></p>
    <label class="f"><span>Prompt — what should it show?</span><textarea id="forgePaintPrompt" rows="3" placeholder="e.g. a rain-soaked market street at dusk, lanterns, people in cloaks">${esc(FORGE_PAINT.prompt)}</textarea></label>
    <label class="f"><span>Negative prompt — what to keep out</span><textarea id="forgePaintNeg" rows="2" placeholder="e.g. daylight, modern clothing, crowds">${esc(cfg.neg)}</textarea></label>
    <div class="row wrap" style="gap:8px;align-items:center;margin-bottom:4px">
      <select id="forgeSavedPrompt" aria-label="Saved prompts" style="width:auto;min-width:200px">${savedPromptOptions()}</select>
      <button class="btn sm" data-act="forgesaveprompt">Save this prompt</button>
      ${FORGE_PAINT.savedPick ? `<button class="btn sm ghost" data-act="forgedelprompt">Delete saved</button>` : ''}
    </div>
    <div class="row wrap" style="gap:10px;align-items:flex-end">
      <label class="f" style="min-width:240px;flex:1"><span>Model</span><select id="forgePaintModel">${forgeModelOptions()}</select></label>
      <span class="hint" style="margin:0 0 6px;flex:none">Each model keeps its own steps, CFG and sampler.</span>
    </div>
    <div class="row wrap" style="gap:10px;align-items:flex-end">
      <label class="f" style="min-width:180px;flex:1"><span>Sampling method</span><select id="forgePaintSampler">${forgeSamplerOptions()}</select></label>
      <label class="f" style="min-width:150px;flex:1"><span>Schedule type</span><select id="forgePaintScheduler">${forgeSchedulerOptions()}</select></label>
      <label class="f" style="width:96px"><span>Steps</span><input type="number" id="forgePaintSteps" min="1" max="150" value="${esc(String(cfg.steps))}"></label>
      <label class="f" style="width:96px"><span>CFG</span><input type="number" id="forgePaintCfg" min="1" max="30" step="0.5" value="${esc(String(cfg.cfg))}"></label>
    </div>
    <div class="row wrap" style="gap:10px;align-items:flex-end">
      <label class="f" style="width:148px"><span>Shape</span><select id="forgePaintShape">${[['portrait','Portrait 896×1152'],['square','Square 1024'],['sq896','Square 896'],['landscape','Landscape'],['wide','Wide']].map(([v, l]) => `<option value="${v}" ${cfg.shape === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="f" style="width:120px"><span>Seed</span><input type="text" id="forgePaintSeed" inputmode="numeric" placeholder="random" value="${esc(String(cfg.seed || ''))}"></label>
      <label class="f" style="width:110px"><span>Batch count</span><input type="number" id="forgePaintBatch" min="1" max="8" value="${esc(String(cfg.batch || 1))}"></label>
    </div>
    <label class="check" style="margin-top:10px"><input type="checkbox" id="forgePaintHires" ${cfg.hires ? 'checked' : ''}><span>Hires fix — paint again 1.5× larger for clean detail (about twice as slow)</span></label>
    <p class="hint" style="margin:2px 0 0">Batch count paints that many pictures in a row; every one is saved to Drive, the first is shown here.</p>
    <div class="row wrap" style="gap:8px;align-items:center;margin-top:10px">
      <button class="btn gold" data-act="forgepaint" ${FORGE_PAINT.busy ? 'disabled' : ''}>${FORGE_PAINT.busy ? 'Painting…' : 'Paint'}</button>
      ${FORGE_PAINT.img ? `<button class="btn sm ghost" data-act="forgepaintclear">Clear</button>` : ''}
      <span class="hint" style="margin:0">${esc(FORGE_PRESETS[forgePresetKey(cfg.model || undefined)]?.label?.split(' — ')[0] || 'Forge preset')}${(cfg.model || picCheckpoint()) ? ' · ' + esc(shortModel(cfg.model || picCheckpoint()).slice(0, 28)) : ''} · seed ${cfg.seed ? esc(String(cfg.seed)) : 'random'}</span>
    </div>
    <div id="forgePaintOut">${forgePaintOutHTML()}</div></div>`;
}
async function forgePaint() {
  if (FORGE_PAINT.busy) return;
  const prompt = String($('#forgePaintPrompt')?.value || '').trim();
  if (!prompt) { toast('Say what the picture should show.'); return; }
  const cfg = forgeCfg();
  cfg.neg = String($('#forgePaintNeg')?.value || '').trim();
  cfg.steps = Number($('#forgePaintSteps')?.value) || cfg.steps;
  cfg.cfg = Number($('#forgePaintCfg')?.value) || cfg.cfg;
  cfg.sampler = $('#forgePaintSampler')?.value || cfg.sampler;
  cfg.scheduler = $('#forgePaintScheduler')?.value || cfg.scheduler;
  cfg.shape = $('#forgePaintShape')?.value || 'portrait';
  cfg.seed = String($('#forgePaintSeed')?.value || '').trim();
  cfg.batch = clamp(Math.round(Number($('#forgePaintBatch')?.value) || 1), 1, 8);
  cfg.model = $('#forgePaintModel')?.value || '';
  cfg.hires = !!$('#forgePaintHires')?.checked;
  forgeCfgSave();
  if (cfg.model) forgeModelCfgSave(cfg.model, cfg);   /* these numbers stay with this model */
  const body = forgePaintBody(cfg, prompt);
  FORGE_PAINT.used = { seed: body.seed, steps: body.steps, cfg: body.cfg_scale, sampler: body.sampler_name, scheduler: forgeScheduleLabel(body.scheduler), width: body.width, height: body.height, model: body.override_settings?.sd_model_checkpoint || '', batch: body.n_iter, hires: !!body.enable_hr };
  FORGE_PAINT.count = 0;
  FORGE_PAINT.busy = true; FORGE_PAINT.pct = 0; FORGE_PAINT.err = ''; FORGE_PAINT.prompt = prompt; FORGE_PAINT.drive = null;
  const redraw = () => { const c = $('#forgePaintCard'); if (c) c.outerHTML = forgePaintHTML(); };
  redraw();
  const poll = setInterval(async () => {
    try {
      const r = await fetch(forgeUrl() + '/sdapi/v1/progress?skip_current_image=true');
      if (!r.ok) return;
      FORGE_PAINT.pct = Number((await r.json()).progress) || 0;
      const out = $('#forgePaintOut'); if (out) out.innerHTML = forgePaintOutHTML();
    } catch {}
  }, 1500);
  try {
    const r = await fetch(forgeUrl() + '/sdapi/v1/txt2img', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`Forge answered ${r.status}: ${(await r.text().catch(() => '')).slice(0, 160)}`);
    const j = await r.json();
    const pics = arr(j.images).filter(x => typeof x === 'string' && x);
    if (!pics.length) throw new Error('Forge sent the picture back empty.');
    FORGE_PAINT.count = pics.length;
    FORGE_PAINT.img = pics[0].startsWith('data:') ? pics[0] : 'data:image/png;base64,' + pics[0];
    /* Every picture goes to Drive, sealed with the vault like the story's own pictures; none is written to
       this device, so while the upload is in flight this tab is the only place holding it. */
    const place = S.settings.image.driveSave !== false && Drive.configured();
    FORGE_PAINT.drive = { sent: 0, off: !place };
    for (let i = 0; i < pics.length; i++) {
      const blob = dataUrlBlob(pics[i].startsWith('data:') ? pics[i] : 'data:image/png;base64,' + pics[i]);
      if (!blob) continue;
      const k = 'forge-' + hashStr([prompt, body.negative_prompt || '', body.seed, body.width, body.height, body.steps, body.cfg_scale, body.sampler_name, body.override_settings?.sd_model_checkpoint || '', i].join('|'));
      await IDB.put(k, blob);
      if (place) { DriveImg.queue(k); FORGE_PAINT.drive.sent++; }
    }
  } catch (e) {
    FORGE_PAINT.err = /Failed to fetch|NetworkError|load failed/i.test(String(e.message))
      ? `Couldn't reach the helper at ${forgeUrl()}. Is the Outer Realm helper window open on the PC?`
      : (e.message || String(e));
  } finally { clearInterval(poll); FORGE_PAINT.busy = false; redraw(); }
}
function forgeHTML() {
  const url = forgeUiUrl();
  return `<div class="hhead"><h1>Forge <span class="count">pictures</span></h1>
    <div class="row wrap" style="gap:8px;align-items:center">
      <label class="search" style="min-width:240px">${icon('globe')}<input type="text" id="forgeUiUrl" value="${esc(url)}" placeholder="http://127.0.0.1:7860" spellcheck="false"></label>
      <button class="btn sm" data-act="forgeopen">${icon('image')} Open Forge's own window</button>
    </div></div>
    <p class="hint" style="margin:0 0 10px">Forge's full page can't be shown inside another site — Chrome blocks its own calls from a public page, so an embedded copy sits on "Loading…" forever. That is why this tab paints <b>through</b> the helper on your PC instead: same engine, same models, and it works from your phone over Tailscale. For the whole Forge window, use the button above.</p>
    ${forgePaintHTML()}`;
}

/* ---------- Characters (everyone you've played) ---------- */
function charsHTML() {
  const rows = [];
  for (const c of allGames()) for (const p of (c.mode === 'mp' && arr(c.players).length ? c.players : [c.character])) if (p?.name) rows.push({ p, c });
  const rf = S.ratingFilter && RATINGS.includes(S.ratingFilter) ? S.ratingFilter : 'all';
  const pf = S.protFilter === 'protected' || S.protFilter === 'open' ? S.protFilter : 'all';
  const sort = S.charSort || 'recent';
  const list = sortedBy((rf === 'all' ? rows : rows.filter(r => normRating(r.c.rating) === rf))
    .filter(r => pf === 'all' || (pf === 'protected' ? AGE.isProtected(r.p) : !AGE.isProtected(r.p))), sort, r => r.p.name, r => r.c.updatedAt);
  const emptyMsg = rows.length ? `No ${pf !== 'all' ? (pf === 'protected' ? 'protected' : 'open') + ' ' : ''}characters${rf !== 'all' ? ' at ' + rf : ''}.` : 'Characters you play show up here.';
  return `<div class="hhead"><h1>My Characters <span class="count">${list.length}</span></h1>
    <div class="row wrap" style="gap:8px;align-items:center">
      <select id="ratingFilter" aria-label="Filter by content rating" style="width:auto" title="Show only characters from games with one content rating">${[['all', 'All ratings'], ...RATINGS.map(r => [r, RATING_LABEL[r]])].map(([v, l]) => `<option value="${v}" ${rf === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select id="protFilter" aria-label="Filter by protection" style="width:auto" title="Show only protected or open characters">${[['all', 'All characters'], ['protected', '🔒 Protected only'], ['open', 'Open only']].map(([v, l]) => `<option value="${v}" ${pf === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${sortSelect('charSort', sort)}
      <button class="btn" data-act="new">${icon('plus')} Create character</button>
    </div></div>
    ${list.length ? `<div class="pcards">${list.map(({ p, c }) => { const pct = p.maxHp ? Math.round(p.hp / p.maxHp * 100) : 0; return `<button class="pcard" data-act="open" data-id="${c.id}">
        <div class="pimg">${imgTag(portraitOf(p, c), '', p.name) || `<span class="ph">${initial(p.name)}</span>`}</div>
        <div class="pbody"><b>${esc(p.name)}</b><small>${esc(p.storyRole || '')}</small>
          ${c.mode === 'companion' ? '' : `<div class="stats"><span>Lvl ${p.level || 1}</span><span>${icon('heart')} ${p.hp}/${p.maxHp}</span><span>${p.gold ?? 0} gold</span></div><div class="bar"><i style="width:${pct}%"></i></div>`}
          <div class="in">in ${esc(c.title)} · ${esc(normRating(c.rating))}${AGE.isProtected(p) ? ` · 🔒 ${AGE.isMinor(p) ? 'Under 16' : 'Protected'}` : ' · Open'}</div></div></button>`; }).join('')}</div>` : `<p class="empty">${emptyMsg}</p>`}`;
}

/* the Gallery (grouped by story or chat) and the large picture view are in pics.js */

/* ---------- home actions (called from the main click handler) ---------- */
function homeAction(act, el) {
  switch (act) {
    case 'menuopen': openDrawer(true); return true;
    case 'menuclose': openDrawer(false); return true;
    case 'theme': setTheme(el.dataset.v); if (S.modal) renderModal(); else if (S.view === 'library') renderLibrary(); return true;
    case 'themetoggle': setTheme(themePref() === 'light' ? 'dark' : 'light'); if (S.modal) renderModal(); else if (S.view === 'library') renderLibrary(); return true;
    case 'signout': openDrawer(false); if (typeof signOut === 'function') signOut(); return true;
    case 'setjump': { const sec = document.getElementById('set-' + el.dataset.k); if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
    case 'htab': if (S.view === 'paledit' && typeof palLeaveOk === 'function' && !palLeaveOk()) return true; S.palDraft = null; S.palDraftAt = undefined; S.homeTab = el.dataset.t; S.view = 'library'; openDrawer(false); renderLibrary(); window.scrollTo?.(0, 0); return true;
    case 'gfilter': S.gameFilter = el.dataset.k; renderLibrary(); return true;
    case 'gsel': S.gameSel = el.dataset.id; renderLibrary(); if (innerWidth < 760) $('.gprev')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true;
    case 'scenplay': { const sc = SCENARIOS.find(s => s.id === el.dataset.id) || SCENARIOS[0]; S.draft = newDraft(sc); S.draft.mode = 'solo'; S.addingPlayer = null; S.replacing = null; renderNew(); return true; }
    case 'lightbox': { let ref = null; try { ref = el.dataset.ref ? JSON.parse(el.dataset.ref) : null; } catch {} openLightbox(el.dataset.src, el.dataset.cap, ref); return true; }
    case 'galsel': S.galSel = el.dataset.k || ''; renderLibrary(); return true;
    case 'forgepaint': forgePaint(); return true;
    case 'forgesaveprompt': {
      const prompt = String($('#forgePaintPrompt')?.value || '').replace(/\s+/g, ' ').trim().slice(0, 1200);
      if (!prompt) { toast('Type a prompt first, then save it.'); return true; }
      const neg = String($('#forgePaintNeg')?.value || '').replace(/\s+/g, ' ').trim().slice(0, 600);
      const name = promptLibraryName(prompt);
      S.settings.image.savedPrompts = promptLibraryAdd(savedPrompts(), { prompt, neg });
      saveSettings(false);
      FORGE_PAINT.prompt = prompt; forgeCfg().neg = neg; FORGE_PAINT.savedPick = name;
      { const card = $('#forgePaintCard'); if (card) card.outerHTML = forgePaintHTML(); }
      toast(`Saved “${name}”.`);
      return true;
    }
    case 'forgedelprompt': {
      const name = FORGE_PAINT.savedPick; if (!name) return true;
      S.settings.image.savedPrompts = promptLibraryRemove(savedPrompts(), name);
      saveSettings(false);
      FORGE_PAINT.savedPick = '';
      { const card = $('#forgePaintCard'); if (card) card.outerHTML = forgePaintHTML(); }
      toast(`Removed “${name}”.`);
      return true;
    }
    case 'forgepaintclear': FORGE_PAINT.img = ''; FORGE_PAINT.err = ''; { const c = $('#forgePaintCard'); if (c) c.outerHTML = forgePaintHTML(); } return true;
    case 'forgeopen': window.open(forgeUiUrl(), '_blank', 'noopener'); return true;
    case 'galnsfw': S.galNsfw = !S.galNsfw; renderLibrary(); return true;
  }
  return false;
}
document.addEventListener('change', e => {
  if (e.target.id !== 'forgeUiUrl') return;
  LS.set('iq.forgeUi', e.target.value.trim());
  const f = $('#forgeFrame'); if (f) f.src = forgeUiUrl();
});
document.addEventListener('input', e => {
  if (e.target.id === 'gameQ') { S.gameQ = e.target.value; const pos = e.target.selectionStart; renderLibrary(); const i = $('#gameQ'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  else if (e.target.id === 'ratingFilter') { S.ratingFilter = e.target.value; renderLibrary(); }
  else if (e.target.id === 'protFilter') { S.protFilter = e.target.value; renderLibrary(); }
  else if (e.target.id === 'scenQ') { S.scenQ = e.target.value; const pos = e.target.selectionStart; renderLibrary(); const i = $('#scenQ'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
  else if (e.target.id === 'scenRating') { S.scenRating = e.target.value; renderLibrary(); }
  else if (e.target.id === 'gameSort') { S.gameSort = e.target.value; renderLibrary(); }
  else if (e.target.id === 'charSort') { S.charSort = e.target.value; renderLibrary(); }
  else if (e.target.id === 'palSort') { S.palSort = e.target.value; renderLibrary(); }
  else if (e.target.id === 'forgeUiUrl') { LS.set('iq.forgeUi', e.target.value.trim()); }
});
