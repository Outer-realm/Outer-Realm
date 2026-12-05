'use strict';
/* ---------- Game Settings: everything about how play feels (dice, sound, flow, this story) ---------- */
const seg = (path, opts) => {   /* a row of buttons; opts: [[value, label, small]] */
  const curV = getPath(S.settings, path);
  return `<div class="gseg">${opts.map(([v, l, sub]) => `<button class="segbtn ${curV === v ? 'on' : ''}" data-act="gset" data-path="${path}" data-v='${esc(JSON.stringify(v))}'><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
};
const slider = (path, label, min, max, step, show, dflt, after) => { const raw = getPath(S.settings, path); const v = Number(raw == null && dflt != null ? dflt : raw); return `<label class="f"><span>${label} <i class="sval">${show(v)}</i>${after || ''}</span><input type="range" min="${min}" max="${max}" step="${step}" data-bind="${path}" value="${v}" style="width:100%;accent-color:var(--gold)"></label>`; };
const pct = v => Math.round(v * 100) + '%';
/* a volume slider with a Test button: music and ambience only otherwise play during a game, so the level
   could never be heard while it was being set. The preview follows the slider as it moves. */
/* eff adds the level a voice really plays at (the Characters fader times its own) and a way back to 100% */
const volRow = (path, label, kind, btn = 'Test', dflt, eff) => `<div class="volrow"${eff ? ` data-char="${eff.key}"` : ''}>${slider(path, label, 0, 1, 0.01, pct, dflt, eff ? ` <i class="seff">· ${eff.text}</i>` : '')}${eff ? `<button class="link mixreset" data-act="mixreset" data-k="${eff.key}" aria-label="Reset ${esc(eff.name)} to 100%" title="Back to 100%">↺</button>` : ''}<button class="btn sm ghost voltest" data-act="soundtest" data-k="${kind}">${icon('speaker')} ${btn}</button></div>`;

/* everyone who can end up speaking in this story: you, the party, then the other named people.
   Their lines already ride the Characters fader, so each one only needs a row of its own. */
function mixCast(c) {
  const main = [], others = [], seen = new Set();
  const add = (ent, label, into) => { if (!ent || !ent.name) return; const k = charKey(ent.id || ent.name); if (!k || seen.has(k)) return; seen.add(k); into.push({ key: k, id: ent.id || '', name: ent.name, label }); };
  if (c) { add(c.character, c.character && c.character.name ? `You (${c.character.name})` : '', main); arr(c.party).forEach(x => add(x, x.name, main)); }
  for (const e of arr(c && c.codex).filter(x => x && x.name && x.kind === 'person')) add(e, e.name, others);
  return { main, others };
}
const mixEff = p => ({ key: p.key, name: p.name, text: soundMuted() ? 'muted' : pct(charVol() * charVolOf(p.key)) + ' now' });
const mixRowHTML = p => volRow(`ui.charVols.${p.key}`, esc(p.label), 'char:' + (p.id || p.name), 'Test', 1, mixEff(p));
function mixPeopleHTML(c) {
  const { main, others } = mixCast(c);
  if (!main.length) return '';
  return `<div class="charmix">
    ${main.map(mixRowHTML).join('\n    ')}
  </div>
  ${others.length ? `<details class="charmix mixmore"><summary>${others.length} other ${others.length === 1 ? 'person' : 'people'} who speak</summary>${others.map(mixRowHTML).join('\n')}</details>` : ''}
  <p class="hint" style="margin-top:0">One fader per voice. Each trims that person alone; the <b>Characters</b> fader still moves them all together. “now” is the level they really play at.</p>`;
}
function mixDuckHTML() {
  return `${slider('ui.duck', 'Ducking while voices speak', 0, 1, 0.01, v => Number(v) === 0 ? 'Off' : Math.round(v * 100) + '% quieter')}
    <p class="hint">While the narrator or a character speaks, the music drops by this much; the ambience dips about half as far. Off keeps a flat bed under the voices.</p>`;
}
function mixSceneHTML(c) {
  const list = arr(c && c.party).filter(p => p && p.name && p.id);
  if (list.length < 2) return '';
  return `<label class="f"><span>Play the mix with</span><select data-bind="ui.mixWho"><option value="" ${S.settings.ui.mixWho ? '' : 'selected'}>First in the party</option>${list.map(p => `<option value="${esc(p.id)}" ${S.settings.ui.mixWho === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`;
}
function mixButtonsHTML() {
  return `<div class="mixbtns">
    <button class="btn" data-act="soundtest" data-k="mix">${icon('speaker')} Play the mix</button>
    <button class="btn sm ghost" data-act="soundtest" data-k="stop">Stop</button>
    <button class="btn sm ghost" data-act="mixresetall">Reset the mix</button>
    <button class="btn sm ghost" data-act="muteall">${icon(soundMuted() ? 'volumeOff' : 'speaker')} ${soundMuted() ? 'Unmute all sound' : 'Mute all sound'}</button>
  </div>
  <p class="hint" id="soundTestNow" style="display:none;color:var(--ink)"></p>`;
}
function mixBoardHTML() {
  const c = cur();
  return `${volRow('ui.musicVol', 'Music', 'music')}
    ${volRow('ui.ambVol', 'Ambience', 'amb')}
    ${volRow('ui.voiceVol', 'Narrator', 'narr')}
    ${volRow('ui.charVol', 'Characters', 'chars')}
    ${mixPeopleHTML(c)}
    ${mixSceneHTML(c)}
    ${mixDuckHTML()}
    ${mixButtonsHTML()}`;
}
/* the same board, reachable from inside a game */
function mixModalHTML() {
  return `<p class="hint" style="margin-top:0">The same faders as Game Settings → Sound, here so a voice can be fixed without leaving the scene.${soundMuted() ? ' <b>All sound is muted.</b>' : ''}</p>
    ${mixBoardHTML()}`;
}
/* the "now" numbers follow the Characters fader as it moves */
function mixEffUpdate() {
  document.querySelectorAll('.volrow[data-char]').forEach(r => {
    const el = r.querySelector('.seff'); if (!el) return;
    el.textContent = '· ' + (soundMuted() ? 'muted' : pct(charVol() * charVolOf(r.dataset.char)) + ' now');
  });
}

function gameSettingsHTML() {
  const c = cur(); const tabsList = [['dice', '🎲 Dice'], ['sound', '🔊 Sound'], ['flow', '📖 Game flow']];
  if (c) tabsList.push(['story', '⚖ This story']);
  const tab = tabsList.some(t => t[0] === S.modalTab) ? S.modalTab : 'dice';
  const tabs = tabsList.map(([id, l]) => tabBtn(id, l, tab)).join('');
  const ui = S.settings.ui; let body = '';
  if (tab === 'dice') {
    body = `<div class="sect" style="font-size:18px;margin-top:0">Who rolls the dice</div>
      ${seg('ui.physicalDice', [[false, 'The app rolls', 'Tap Roll and the app throws a d20'], [true, 'My own dice', 'Roll real dice, then type the number you got']])}
      <div class="sect" style="font-size:18px">How often the GM asks for a roll</div>
      ${seg('ai.dice', [['less', 'Fewer', 'Only for danger and big moments'], ['normal', 'Normal', 'When it\'s uncertain and matters'], ['more', 'More', 'Whenever there\'s any doubt']])}
      <p class="hint">Want a roll for one action anyway? Add <b>(roll)</b> to what you write, e.g. "I try to talk the guard down (roll)".</p>
      <div class="sect" style="font-size:18px">Roll results</div>
      ${seg('ui.diceMath', [[true, 'Show the math', 'Die + bonuses = total vs DC'], [false, 'Just the result', 'Total and success or failure']])}
      <p class="hint">How rolls work: d20 + your stat bonus + any trait bonuses. Meet or beat the DC to succeed. A natural 20 is a critical success, a natural 1 a critical failure. In a fight, successes build Momentum (spend it for +3 or a reroll).</p>`;
  } else if (tab === 'sound') {
    body = `<div class="sect" style="font-size:18px;margin-top:0">Background music</div>
      ${seg('ui.music', [[true, 'On', 'Changes with the scene'], [false, 'Off', '']])}
      ${ui.music !== false ? `<label class="f"><span>What plays</span><select data-bind="ui.musicMood"><option value="auto" ${(ui.musicMood || 'auto') === 'auto' ? 'selected' : ''}>Automatic: follows the scene (calm, town, battle, dread…)</option>${MOOD_KEYS.map(k => `<option value="${k}" ${ui.musicMood === k ? 'selected' : ''}>Always: ${esc(MOODS[k].label)}</option>`).join('')}</select></label>
      <p class="hint" id="musicNow">${musicNowHTML()}</p>
      <p class="hint">Music gets quieter while voices read, and switches when a fight starts or the mood changes.</p>` : ''}
      <div class="sect" style="font-size:18px">Ambient sounds</div>
      ${seg('ui.ambience', [[true, 'On', 'Rain, wind, waves, fire, night'], [false, 'Off', '']])}
      ${ui.ambience !== false ? `<p class="hint">Made from the weather and the place in the story${AMB.kind ? `: now <b>${AMB_LABEL[AMB.kind]}</b>` : ''}. Test plays rain, then wind, waves, fire and crickets on each press. Every kind is levelled to the same loudness, so a scene change is never a jump in volume. A quiet town scene has no ambience at all.</p>` : ''}
      <div class="sect" style="font-size:18px">Voices</div>
      ${voiceSettingsHTML()}
      <div class="sect" style="font-size:18px">The mix</div>
      <p class="hint">Four faders, one for each sound in a scene: the <b>music</b>, the <b>ambience</b>, the <b>narrator</b> reading, and the <b>characters</b> speaking. Everything here is live: drag a fader while a test plays and you hear the change.</p>
      ${mixBoardHTML()}
      <div class="sect" style="font-size:18px">Music credits</div>
      <p class="hint">Free music under the <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> license. ${MUSIC_CREDITS.map(m => `Music by <b>${esc(m.who)}</b> (<a href="${m.url}" target="_blank" rel="noopener">${esc(m.url.replace('https://', ''))}</a>)`).join('; ')}. Tracks were re-encoded to load faster; nothing else was changed.</p>`;
  } else if (tab === 'flow') {
    const im = S.settings.image;
    body = `${slider('ui.narr', 'Text size (stories and companion chats)', 14, 24, 1, v => v + 'px')}
      <label class="f"><span>Scene length</span><select data-bind="text.length">${Object.entries(SCENE_LEN).map(([k, v]) => `<option value="${k}" ${(S.settings.text.length || 'short') === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <p class="hint">Short scenes keep things moving: the GM shows one moment, then hands it back to you.</p>
      <div class="sect" style="font-size:18px;margin-top:0">"The world shifts" box under scenes</div>
      ${seg('ui.shifts', [['big', 'Only big changes', 'Items, gold, quests, wounds, level ups'], ['all', 'Everything', 'Also EP, rumors, time, trust, fixes'], ['off', 'Never', 'Check the Panel instead']])}
      ${bindCheck('ui.showChoices', 'Suggested actions: show 3 ideas for what to do next under each scene')}
      ${bindCheck('ui.quick', 'Quick buttons: Make camp, Look around, Talk to the party')}
      ${bindCheck('ui.compTurns', 'Companions speak up and act on their own when it fits')}
      ${im.mode !== 'off' ? bindCheck('image.scenes', 'Paint scene pictures automatically at new places and big moments') : ''}
      ${S.settings.net?.on !== false ? bindCheck('net.auto', 'Let the GM look up real facts online by itself when the story needs them') : ''}
      <div class="sect" style="font-size:18px">Speed</div>
      ${speedHTML()}
      <div class="sect" style="font-size:18px">Writing your turn</div>
      ${typingSettingsHTML()}`;
  } else if (tab === 'story' && c) {
    const comp = isCompanion(c); const g = c.gm || {};
    body = `<p class="hint" style="margin-top:0;color:var(--ink)">Only for <b>${esc(c.title)}</b>. Changes apply from the next turn.</p>
      <label class="f"><span>Content rating</span><select data-cbind="rating">${RATINGS.map(r => `<option value="${r}" ${normRating(c.rating) === r ? 'selected' : ''}>${RATING_LABEL[r]}</option>`).join('')}</select></label>
      <p class="hint">${esc(RATING_BLURB[normRating(c.rating)] || '')}</p>
      <div class="sect" style="font-size:18px">Who is protected in this story</div>
      ${(() => { const all = [...AGE.subjectsOf(c), ...arr(c.codex).filter(e => e.kind === 'person')]; const prot = all.filter(x => AGE.isProtected(x)); const open = all.length - prot.length; return `<p class="hint" style="color:var(--ink)"><b>${prot.length} protected</b>${prot.length ? ': ' + prot.map(x => esc(x.name) + (AGE.guardMinor(x) ? ' (under 16)' : '')).join(', ') : ''} · <b>${open} open</b></p>`; })()}
      <p class="hint">Protected characters are never written into sexual or romantic content and never get explicit pictures, whatever the rating. Anyone under 16 is always protected.</p>
      <label class="f"><span>${comp ? 'Narrator' : 'Game Master'} personality</span><select data-cbind="gm.preset">${Object.entries(GM_PRESETS).map(([k, v]) => `<option value="${k}" ${(g.preset || 'storyteller') === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      ${g.preset === 'custom' ? `<label class="f"><span>Describe your GM</span><textarea rows="2" data-cbind="gm.style" placeholder="A gravel-voiced old mercenary who narrates like he was there…">${esc(g.style || '')}</textarea></label>` : `<p class="hint">${esc(GM_PRESETS[g.preset || 'storyteller']?.style || '')}</p>`}
      ${!comp ? `<label class="f"><span>Magic</span><select data-cbind="magicCost">${Object.entries(MAGIC_LABEL).map(([k, v]) => `<option value="${k}" ${(c.magicCost || 'gm') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="f"><span>Encounter difficulty (fights and contests in this story)</span><select data-cbind="encDiff">${Object.entries(ENC_DIFF).map(([k, v]) => `<option value="${k}" ${(c.encDiff || 'normal') === k ? 'selected' : ''}>${v.l}</option>`).join('')}</select></label>
      <p class="hint">Applies to the next encounter you start. It scales enemy health and Defense, and the DCs of your moves.</p>` : ''}
      <label class="f"><span>Standing requests for the ${comp ? 'narrator' : 'GM'}</span><textarea rows="4" data-cbind="gmNotes" placeholder="More puzzles, less combat, keep scenes short…">${esc(c.gmNotes || '')}</textarea></label>
      <p class="hint">One request per line. The GM follows these every turn. "Ask the GM" and the Story Doc add to this list too.</p>`;
  }
  return [tabs, body];
}

/* how long the last turn took, step by step, plus the one setting that matters most on an 8 GB card */
function speedHTML() {
  const c = cur(); const m = c && [...arr(c.messages)].reverse().find(x => x.role === 'gm' && x.timing && Object.keys(x.timing).length);
  let line = '<p class="hint">Play a turn to see how long each step takes.</p>';
  if (m) {
    const T = m.timing; const steps = [['referee', 'Roll check'], ['lookup', 'Web look-up'], ['writer', 'Story'], ['checks', 'Records & checks']];
    let prev = 0; const parts = [];
    for (const [k, l] of steps) if (T[k] != null) { parts.push(`${l} <b>${Math.max(0, T[k] - prev).toFixed(1)}s</b>`); prev = T[k]; }
    line = `<p class="hint" style="color:var(--ink)">Last turn: ${parts.join(' → ')} · total <b>${prev.toFixed(1)}s</b></p>`;
  }
  const a = activeConn(); const h = (S.settings.ai.helperModel || '').trim();
  const swap = a && (a.preset === 'ollama' || a.preset === 'custom') && h && h !== a.model;
  return line + (swap ? `<p class="hint">Your helper model (<b>${esc(h)}</b>) is different from your story model (<b>${esc(a.model)}</b>). On an 8 GB card they can't both stay loaded, so Ollama swaps them in and out about twice every turn, and each swap also throws away the cache that makes the next scene start fast.</p>
      <button class="btn sm" data-act="helpersame">Use ${esc(a.model.split(':')[0])} for everything</button>` : '')
    + `<p class="hint">Also faster: Short scenes, Fast or Balanced turn quality (Settings → Story AI), and fewer dice rolls.</p>`;
}
