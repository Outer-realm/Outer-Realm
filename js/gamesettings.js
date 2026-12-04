'use strict';
/* ---------- Game Settings: everything about how play feels (dice, sound, flow, this story) ---------- */
const seg = (path, opts) => {   /* a row of buttons; opts: [[value, label, small]] */
  const curV = getPath(S.settings, path);
  return `<div class="gseg">${opts.map(([v, l, sub]) => `<button class="segbtn ${curV === v ? 'on' : ''}" data-act="gset" data-path="${path}" data-v='${esc(JSON.stringify(v))}'><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
};
const slider = (path, label, min, max, step, show, dflt) => { const raw = getPath(S.settings, path); const v = Number(raw == null && dflt != null ? dflt : raw); return `<label class="f"><span>${label} <i class="sval">${show(v)}</i></span><input type="range" min="${min}" max="${max}" step="${step}" data-bind="${path}" value="${v}" style="width:100%;accent-color:var(--gold)"></label>`; };
const pct = v => Math.round(v * 100) + '%';
/* a volume slider with a Test button: music and ambience only otherwise play during a game, so the level
   could never be heard while it was being set. The preview follows the slider as it moves. */
const volRow = (path, label, kind, btn = 'Test', dflt) => `<div class="volrow">${slider(path, label, 0, 1, 0.01, pct, dflt)}<button class="btn sm ghost voltest" data-act="soundtest" data-k="${kind}">${icon('speaker')} ${btn}</button></div>`;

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
    const partyMix = arr(c && c.party).filter(p => p && p.name && p.id);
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
      <p class="hint">Four faders, one for each sound in a scene: the <b>music</b>, the <b>ambience</b>, the <b>narrator</b> reading, and the <b>characters</b> speaking. Test plays one on its own; Play the mix runs a short scene with all four, and the music dips while voices speak.</p>
      ${volRow('ui.musicVol', 'Music', 'music')}
      ${volRow('ui.ambVol', 'Ambience', 'amb')}
      ${volRow('ui.voiceVol', 'Narrator', 'narr')}
      ${volRow('ui.charVol', 'Characters', 'chars')}
      ${partyMix.length ? `<div class="charmix">
        ${partyMix.map(p => volRow(`ui.charVols.${charKey(p)}`, esc(p.name), 'char:' + p.id, 'Test', 1)).join('\n        ')}
      </div>
      <p class="hint" style="margin-top:0">One fader per party member. Each one trims that character on its own; the Characters fader above still moves them all together.</p>` : ''}
      <button class="btn" data-act="soundtest" data-k="mix">${icon('speaker')} Play the mix</button>
      <button class="btn sm ghost" data-act="soundtest" data-k="stop">Stop</button>
      <p class="hint" id="soundTestNow" style="display:none;color:var(--ink)"></p>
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
