'use strict';
/* ---------- background music & ambience ----------
   Tracks live in /music (free CC-BY 4.0 music, credits in music/CREDITS.md and in Game Settings).
   The bookkeeper tags each scene with a "music" mood; the app falls back to combat, tension,
   the place and the genre. Two <audio> players crossfade; music dips while voices speak.
   Ambience (rain, wind, fire, sea, night) is made in the browser from noise: no files needed. */
const MOODS = {
  calm:    { label:'Calm / exploring', tracks:['th-the-forest-awakes','th-daybreak','th-wild-waters','gt-magical-forest'] },
  town:    { label:'Town & tavern',    tracks:['gt-historic-village','th-home','gt-cats-eye-waltz'] },
  travel:  { label:'Journey',          tracks:['gt-long-road','th-lost-islands','th-the-journey-kroc-s-theme'] },
  mystic:  { label:'Magic & wonder',   tracks:['gt-magical-forest','th-a-memory-away','th-fate'] },
  tense:   { label:'Tense / sneaking', tracks:['th-surreptitious','th-ominosity','gt-dark-backstory-march'] },
  battle:  { label:'Battle',           tracks:['th-assault-on-mist-castle','th-reign-of-anarchy','th-now-or-never','gt-rhythm-battle'] },
  dread:   { label:'Dread & horror',   tracks:['th-the-haunting','th-halls-of-despair','th-purgatory-s-mansion','gt-ominous-overworld-drone'] },
  sad:     { label:'Sad / loss',       tracks:['th-hidden-tears','th-remember','gt-moody-and-sad'] },
  triumph: { label:'Victory',          tracks:['gt-the-sky-clears','th-fate'] },
  scifi:   { label:'Sci-fi',           tracks:['th-syntheticity','th-unknown'] }
};
const MOOD_KEYS = Object.keys(MOODS);
const MUSIC_CREDITS = [
  { who:'Tanner Helland', url:'https://github.com/tannerhelland/free-music', lic:'CC BY 4.0', prefix:'th-' },
  { who:'0xabad1dea (Glorytales)', url:'https://github.com/0xabad1dea/glorytales', lic:'CC BY 4.0', prefix:'gt-' }
];
const trackTitle = id => id.replace(/^(th|gt)-/, '').replace(/-s-/g, '\'s ').replace(/-/g, ' ').replace(/\b\w/g, m => m.toUpperCase());
const trackBy = id => (MUSIC_CREDITS.find(c => id.startsWith(c.prefix)) || MUSIC_CREDITS[0]).who;

const MUSIC = { a: null, b: null, front: null, mood: '', track: '', unlocked: false, duck: false, fadeT: null, last: {}, amb: null };
/* sliders are squared before use: ears hear loudness on a curve, so 10% on the slider is truly quiet and 0 is silent */
const volCurve = v => Math.pow(clamp(Number(v) || 0, 0, 1), 2);
/* headroom: the tracks are mastered hot, so even 35% was loud in headphones. The top of the slider is now
   a loud room rather than clipping, and the quiet end is genuinely quiet. */
const MUSIC_HEAD = 0.7;
/* the noise ambience is generated far below a music track, so at its old levels it could barely be heard
   under the music at all. Lift it to a usable range and cap it so the top of the slider cannot roar. */
const AMB_BOOST = 3;
const musicBase = () => volCurve(S.settings.ui.musicVol ?? 0.35) * MUSIC_HEAD;
/* how far voices push the bed down: one setting, with the ambience moving about half as far */
const duckAmt = () => clamp(Number(S.settings.ui.duck ?? 0.65), 0, 1);
const musicVol = () => (soundMuted() ? 0 : musicBase() * (MUSIC.duck ? 1 - duckAmt() : 1));
const ambBase = () => Math.min(1, volCurve(S.settings.ui.ambVol ?? 0.25) * AMB_BOOST);
const ambVol = () => (soundMuted() ? 0 : ambBase() * (MUSIC.duck ? 1 - duckAmt() * 0.75 : 1));
const musicOn = () => S.settings.ui.music !== false;

/* pick the mood for the current scene */
function musicMood(c) {
  if (!c) return '';
  const fixed = S.settings.ui.musicMood; if (fixed && fixed !== 'auto' && MOODS[fixed]) return fixed;
  const g = `${c.scenario || ''} ${c.genre || ''}`.toLowerCase();
  const scifi = /sci|space|star|cyber|derelict|salvage|future/.test(g), horror = /horror|haunt|eldritch|cosmic/.test(g);
  if (c.combat) return 'battle';
  let m = MOODS[c.mood] ? c.mood : '';
  if (!m) {
    const t = arr(c.tensionLog).slice(-1)[0] ?? 0; const loc = String(c.location || '').toLowerCase();
    if (t >= 7) m = horror ? 'dread' : 'tense';
    else if (/crypt|tomb|catacomb|dungeon|cellar|ruin|grave|swamp|marsh|haunt/.test(loc)) m = 'dread';
    else if (/town|village|inn|tavern|market|city|square|hall|keep|castle|academy|dorm/.test(loc)) m = 'town';
    else if (/road|path|trail|sea|ship|river|pass|wilds|plains|journey/.test(loc)) m = 'travel';
    else m = horror ? 'tense' : 'calm';
  }
  if (scifi && ['calm','town','travel','mystic'].includes(m)) m = 'scifi';
  return m;
}
function nextTrack(mood) {
  const list = MOODS[mood]?.tracks || MOODS.calm.tracks;
  const last = MUSIC.last[mood];
  const pool = list.length > 1 ? list.filter(t => t !== last) : list;
  const t = pool[Math.floor(Math.random() * pool.length)]; MUSIC.last[mood] = t; return t;
}
function musicPlayers() {
  if (!MUSIC.a) for (const k of ['a', 'b']) { const el = new Audio(); el.preload = 'auto'; el.loop = false; el.volume = 0; el.onended = () => { if (el === MUSIC.front) playMusic(MUSIC.mood, true); }; MUSIC[k] = el; }
  return [MUSIC.a, MUSIC.b];
}
/* ---------- the music bus ----------
   Two albums, mastered differently: one Music fader used to mean a different loudness on every track.
   Each player runs through a trim gain levelled against the tracks measured so far, then a compressor
   that keeps peaks under a ceiling.

   The bus is strictly optional. createMediaElementSource cannot be undone, and a tapped <audio> is only
   ever heard through its context, so an element is tapped only on a context we have just seen running.
   A context that will not start or resume, a browser without Web Audio, or any exception while building
   the graph leaves the players untouched, and a tap that goes bad is swapped for a plain player: music
   may lose its trim, but it can never be left silent by the graph. */
const MBUS = { ctx: null, nodes: new WeakMap(), tapped: new WeakSet(), plain: new WeakSet(), failed: false, busy: new WeakSet() };
const trackRms = () => { try { return LS.get('iq.trackRms', {}) || {}; } catch { return {}; } };
function trackTrimFor(id) {
  const all = trackRms(); const mine = Number(all[id]);
  const list = Object.values(all).map(Number).filter(v => Number.isFinite(v) && v > 0);
  if (!id || !Number.isFinite(mine) || mine <= 0 || !list.length) return 1;
  const ref = list.reduce((a, b) => a + b, 0) / list.length;
  /* about 3 dB either way: this evens the tracks out, it does not re-master the game */
  return +clamp(ref / mine, 0.7, 1.4).toFixed(3);
}
function musicBus() {
  if (MBUS.failed) return null;
  try {
    if (!MBUS.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) { MBUS.failed = true; return null; }
      MBUS.ctx = new Ctx();
    }
    if (MBUS.ctx.state !== 'running') {
      /* resume() settles later, and a blocked autoplay policy makes it reject: neither may be waited on */
      try { const p = MBUS.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch {}
    }
    return MBUS.ctx.state === 'running' ? MBUS.ctx : null;
  } catch { MBUS.failed = true; return null; }
}
function busFor(el) {
  if (!el || MBUS.failed || MBUS.plain.has(el)) return null;
  const had = MBUS.nodes.get(el); if (had) return had;
  const ctx = musicBus(); if (!ctx) return null;
  let src = null;
  try {
    src = ctx.createMediaElementSource(el);
    MBUS.tapped.add(el);   /* from here the element can only be heard through this context */
    const gain = ctx.createGain(), limit = ctx.createDynamicsCompressor(), meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    limit.threshold.value = -4; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.004; limit.release.value = 0.25;
    src.connect(meter); src.connect(gain); gain.connect(limit); limit.connect(ctx.destination);
    const node = { gain, meter };
    MBUS.nodes.set(el, node);
    if (el.dataset.track) gain.gain.value = trackTrimFor(el.dataset.track);
    return node;
  } catch {
    /* the tap cannot be undone, so rather than leave a bound-but-silent element, bypass the trim
       and the limiter and let the source reach the speakers directly */
    MBUS.plain.add(el);
    if (src) { try { src.disconnect(); } catch {} try { src.connect(ctx.destination); } catch {} }
    return null;
  }
}
function busAll() {
  try { if (MBUS.ctx && MBUS.ctx.state === 'running') for (const el of [MUSIC.a, MUSIC.b]) if (el) busFor(el); } catch {}
}
/* a tapped player has no way back to plain playback, so when the context is unusable the players are
   replaced with fresh untapped ones: the track restarts, but the next play is never silent */
function busUntap() {
  let lost = false;
  for (const k of ['a', 'b']) {
    const el = MUSIC[k];
    if (!el || !MBUS.tapped.has(el)) continue;
    try { el.pause(); } catch {}
    MUSIC[k] = null; lost = true;
  }
  if (lost) { MUSIC.front = null; MBUS.tapped = new WeakSet(); MBUS.nodes = new WeakMap(); MBUS.plain = new WeakSet(); }
  return lost;
}
function applyTrackTrim(el) {
  const node = el && MBUS.nodes.get(el); if (!node || !MBUS.ctx) return;
  const want = trackTrimFor(el.dataset.track || '');
  try { node.gain.gain.setTargetAtTime(want, MBUS.ctx.currentTime, 1.2); } catch {}
}
/* listen to the first ten seconds of a track once, so its trim can be set against the others */
function measureTrack(el) {
  const node = el && MBUS.nodes.get(el); const id = el && el.dataset.track;
  if (!node || !id || MBUS.busy.has(el)) return;
  if (Number(trackRms()[id]) > 0) return;
  MBUS.busy.add(el);
  const buf = new Float32Array(node.meter.fftSize), samples = []; let n = 0;
  const stop = () => { clearInterval(tick); MBUS.busy.delete(el); };
  const tick = setInterval(() => {
    if (el.paused || el.dataset.track !== id) return stop();
    if (MUSIC.duck || el.volume < 0.02) return;   /* a duck or a fade would read as a quiet track */
    try { node.meter.getFloatTimeDomainData(buf); } catch { return stop(); }
    let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    /* the meter sits after the element's own volume, so divide it back out:
       a track sampled at 40% must compare with one sampled at 80% */
    const rms = Math.sqrt(sum / buf.length) / el.volume;
    if (rms > 1e-4) samples.push(rms);
    if (++n < 25) return;
    stop();
    if (!samples.length) return;
    samples.sort((a, b) => a - b);
    const mine = samples[Math.floor(samples.length / 2)];
    const all = trackRms(); all[id] = +mine.toFixed(5);
    try { LS.set('iq.trackRms', all); } catch {}
    for (const p of [MUSIC.a, MUSIC.b]) if (p) applyTrackTrim(p);
  }, 400);
}
function fadeTo(el, target, ms, then) {
  const start = el.volume, t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / ms); try { el.volume = clamp(start + (target - start) * k, 0, 1); } catch {} if (k < 1) el._raf = requestAnimationFrame(step); else then?.(); };
  cancelAnimationFrame(el._raf); el._raf = requestAnimationFrame(step);
}
function playMusic(mood, force = false) {
  if (!musicOn() || !MUSIC.unlocked || !mood) return;
  /* the graph is an extra, never a prerequisite: if the context is not usable, tapped players are
     already silent, so they are swapped for plain ones before anything decides to keep the old track */
  try { if (!musicBus()) busUntap(); } catch { busUntap(); }
  if (mood === MUSIC.mood && !force && MUSIC.front && !MUSIC.front.paused) return;
  const [a, b] = musicPlayers(); const old = MUSIC.front; const nu = old === a ? b : a;
  MUSIC.mood = mood; MUSIC.track = nextTrack(mood);
  nu.dataset.track = MUSIC.track;
  busFor(nu);   /* wakes the bus; the tap that started the game is the gesture that allows it */
  nu.src = `music/${MUSIC.track}.mp3`; nu.volume = 0;
  applyTrackTrim(nu);
  nu.play().then(() => { fadeTo(nu, musicVol(), 2500); try { measureTrack(nu); } catch {} }).catch(() => {});
  MUSIC.front = nu;
  if (old && !old.paused) fadeTo(old, 0, 2500, () => { try { old.pause(); } catch {} });
  renderMusicNow();
}
function stopMusic(ms = 1500) {
  MUSIC.mood = ''; MUSIC.track = '';
  for (const el of [MUSIC.a, MUSIC.b]) if (el && !el.paused) fadeTo(el, 0, ms, () => { try { el.pause(); } catch {} });
  renderMusicNow();
}
function musicLevel() { if (MUSIC.mood && MUSIC.front && !MUSIC.front.paused) fadeTo(MUSIC.front, musicVol(), 600); ambLevel(); }
function musicDuck(on) { if (MUSIC.duck === !!on) return; MUSIC.duck = !!on; musicLevel(); soundTestLevel(); }   /* a running preview dips too, so the mix test shows the real balance */
function unlockMusic() {
  if (MUSIC.unlocked) return; MUSIC.unlocked = true;
  musicBus();   /* first tap: start the context here, while a gesture is still attached */
  musicPlayers().forEach(el => { try { el.src = SILENT; el.play().then(() => el.pause()).catch(() => {}); } catch {} });
  setTimeout(() => musicScene(cur() && S.view === 'game' ? cur() : null), 50);
}
/* called whenever the scene may have changed */
function musicScene(c) {
  if (!c || S.view !== 'game') { stopMusic(); ambScene(null); return; }
  if (musicOn()) playMusic(musicMood(c)); else stopMusic(600);
  ambScene(c);
}
function musicSkip() { if (MUSIC.mood) playMusic(MUSIC.mood, true); }

/* ---------- hearing the levels: previews for the Sound settings ----------
   Music only plays inside a game, and ambience depends on the scene, so neither could be heard while the
   slider was being set. These play the real thing at the level you have chosen; dragging the slider while a
   preview runs changes it live, so the numbers finally mean something. */
const TEST = { music: null, amb: null, ambKind: '', tMusic: null, tAmb: null, spoke: false, active: false };
const AMB_ORDER = ['rain', 'wind', 'sea', 'fire', 'night'];
const muteNote = () => (soundMuted() ? ' All sound is muted.' : '');
function soundTestNote(text) {
  document.querySelectorAll('#soundTestNow').forEach(el => { el.textContent = text || ''; el.style.display = text ? '' : 'none'; });
}
function stopTestMusic() {
  clearTimeout(TEST.tMusic); TEST.tMusic = null;
  if (TEST.music && !TEST.music.paused) { try { TEST.music.pause(); } catch {} }
}
function stopTestAmb() {
  clearTimeout(TEST.tAmb); TEST.tAmb = null;
  const n = TEST.amb; TEST.amb = null;
  if (!n) return;
  try { n.out.gain.setTargetAtTime(0, AMB.ctx?.currentTime || 0, 0.1); } catch {}
  setTimeout(() => n.stop(), 500);
}
function soundTestStop(all) {
  stopTestMusic(); stopTestAmb();
  if (all && TEST.spoke && typeof stopVoice === 'function') { try { stopVoice(); } catch {} }
  TEST.spoke = false; TEST.active = false; soundTestNote('');
}
function soundTestMusic(sec = 14) {
  stopTestMusic();
  /* inside a game the real music is already playing at exactly this level, so there is nothing to fake */
  if (musicOn() && MUSIC.front && !MUSIC.front.paused) { musicLevel(); soundTestNote('The game music is already playing. Drag the slider to hear the change.'); return; }
  const el = TEST.music || (TEST.music = new Audio());
  el.loop = true;
  if (!el.getAttribute('src')) { const pool = MOODS[MUSIC.mood]?.tracks || MOODS.calm.tracks; el.src = `music/${pool[0]}.mp3`; }
  el.volume = 0;
  el.play().then(() => fadeTo(el, musicVol(), 350)).catch(() => toast('The browser blocked the sound. Tap the page once, then try again.', 4000));
  TEST.tMusic = setTimeout(() => { stopTestMusic(); if (!TEST.amb) soundTestNote(''); }, Math.max(2, sec) * 1000);
  soundTestNote(soundMuted() ? 'The mix is muted, so this is silence. Unmute all sound to hear it.'
    : musicBase() > 0 ? 'Music is playing. Drag the slider to hear the change.'
    : 'The music slider is at 0%, so this is silence. Drag it up.');
}
function ambTest(sec = 14) {
  stopTestAmb();
  /* inside a game the scene already owns one ambience, so preview the next one instead of stacking two */
  const kind = AMB_ORDER[(AMB_ORDER.indexOf(TEST.ambKind || AMB.kind) + 1) % AMB_ORDER.length];
  try { AMB.ctx = AMB.ctx || new (window.AudioContext || window.webkitAudioContext)(); AMB.ctx.resume?.(); } catch { toast('This browser cannot play ambience.', 4000); return; }
  const nodes = ambBuild(kind); TEST.amb = nodes; TEST.ambKind = kind;
  try { nodes.out.gain.setTargetAtTime(ambVol(), AMB.ctx.currentTime, 0.3); } catch {}
  TEST.tAmb = setTimeout(() => { stopTestAmb(); if (!TEST.tMusic) soundTestNote(''); }, Math.max(2, sec) * 1000);
  soundTestNote(soundMuted() ? 'The mix is muted, so this is silence. Unmute all sound to hear it.'
    : `${AMB_LABEL[kind] || kind} is playing. Drag the slider to hear the change.`);
}
/* called while a level slider moves, so a running preview follows it immediately */
function soundTestLevel() {
  if (TEST.music && !TEST.music.paused) { try { TEST.music.volume = musicVol(); } catch {} }
  if (TEST.amb && AMB.ctx) { try { TEST.amb.out.gain.setTargetAtTime(ambVol(), AMB.ctx.currentTime, 0.12); } catch {} }
}
/* a second voice, so a character line is never read in the narrator's voice */
function charTestVoice() {
  const narr = narratorVoice();
  const pool = engine() === 'pc' ? ['am_michael', 'af_nova', 'bm_george', 'af_bella'] : ttsVoices().filter(v => /^en/i.test(v.lang)).map(v => v.name);
  return pool.find(v => v !== narr) || narr;
}
/* anyone a fader can belong to: you, the party, or a named person in the story */
function findVoice(id) {
  const c = cur(); if (!c || !id) return null;
  const hit = x => x && (x.id === id || charKey(x) === id);
  return (c.character && hit(c.character) ? c.character : null) || arr(c.party).find(hit) || arr(c.codex).find(hit) || null;
}
/* the two voice faders on their own: one line from the narrator, one from a character.
   At 0% the line plays as silence, so the note says so instead of leaving the test looking broken. */
function soundTestNarrator() {
  const off = S.settings.ui.voice === 'off' ? ' Narration is off for play; this is only the test.' : '';
  soundTestNote((voiceVol() > 0 ? 'The narrator, at the level you set for narration.' : 'The narrator slider is at 0%, so this is silence. Drag it up.') + off + voiceTestSuffix() + muteNote());
  speak('The rain drums on the tavern roof, and the door swings open.');
}
/* with an id, that one reads at their own level in their own voice; alone it is any character */
function soundTestChar(id) {
  const c = cur(); const p = id && c ? findVoice(id) : null;
  if (!p) {
    soundTestNote((charVol() > 0 ? 'A character, at the level you set for characters.' : 'The Characters slider is at 0%, so this is silence. Drag it up.') + voiceTestSuffix() + muteNote());
    speak('You took your time. Sit down before the ale freezes.', charTestVoice(), false, true); return;
  }
  /* a member carries their own fader under the Characters one, so either of the two can be the silence */
  const own = charVolOf(charKey(p.id || p.name));
  soundTestNote((charVol() > 0 ? (own > 0 ? `${p.name}, at the level you set for them.` : `${p.name}'s fader is at 0%, so this is silence. Drag it up.`)
    : 'The Characters slider is at 0%, so this is silence. Drag it up.') + voiceTestSuffix() + muteNote());
  speak(`${p.name} here. This is how loud I sound.`, voiceOf(c, p, p.name) || charTestVoice(), false, p.id || p.name);
}
/* a tiny scene rather than one flat sentence: narration, a character with their own voice, narration again */
function soundTestScene() {
  const narr = narratorVoice(), other = charTestVoice(), c = cur();
  const pick = S.settings.ui.mixWho;
  const p = (pick && arr(c && c.party).find(x => x && x.id === pick)) || arr(c && c.party).find(x => x && x.name);   /* a real party member, so their own fader is heard in the mix */
  [['Rain drums on the tavern roof. The door swings open, and cold air rolls across the floor.', narr, false],
   ['You took your time. Sit down before the ale freezes.', p ? voiceOf(c, p, p.name) || other : other, p ? (p.id || p.name) : true],
   ['She slides a chipped tankard across the table, and waits.', narr, false]]
    .forEach(([text, voice, char], i) => speak(text, voice, i > 0, char));
}
/* music + ambience + the voices, so the balance between them can be judged in one go */
function soundTestMix() {
  soundTestStop(); TEST.active = true;
  soundTestMusic(16);
  ambTest(14);
  soundTestNote('Playing a short scene: music, ambience, a narrator and a character. Drag any fader to rebalance them.' + voiceTestSuffix() + muteNote());
  if (typeof TTS !== 'undefined' && (TTS || VOICE.pc)) setTimeout(() => { if (!TEST.active) return; TEST.spoke = true; soundTestScene(); }, 2200);
}
function renderMusicNow() { const n = document.getElementById('musicNow'); if (n) n.innerHTML = musicNowHTML(); }
function musicNowHTML() {
  if (!musicOn()) return 'Music is off.';
  if (!MUSIC.unlocked) return 'Music starts when you tap anything in a game.';
  if (!MUSIC.track) return S.view === 'game' ? 'Waiting for the next scene…' : 'Music plays during games.';
  return `Now playing: <b>${esc(trackTitle(MUSIC.track))}</b> by ${esc(trackBy(MUSIC.track))} · <i>${esc(MOODS[MUSIC.mood]?.label || '')}</i> <button class="link" data-act="musicskip">Next track</button>`;
}

/* ---------- ambience, made from noise ---------- */
const AMB = { ctx: null, nodes: {}, kind: '' };
const ambOn = () => S.settings.ui.ambience !== false;
function ambKind(c) {
  if (!c) return '';
  const w = String(c.time?.weather || '').toLowerCase(), loc = String(c.location || '').toLowerCase(), part = String(c.time?.part || '');
  if (/storm|rain|drizzle|downpour|shower/.test(w)) return 'rain';
  if (/sea|ship|coast|harbor|harbour|beach|dock|shore|pier/.test(loc)) return 'sea';
  if (/wind|gale|blizzard|snow|gust/.test(w) || /peak|mountain|cliff|tower top|tundra|pass\b/.test(loc)) return 'wind';
  if (/campfire|camp|hearth|fireplace|tavern|inn\b/.test(loc)) return 'fire';
  if (/night/.test(part) && !/city|town|station|ship/.test(loc)) return 'night';
  return '';
}
function noiseBuffer(ctx, brown) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
  return buf;
}
/* every ambience is made from noise through a different filter, so some came out much louder than others
   (rain loud, fire and crickets nearly inaudible). The bed is mixed on a bus first and a meter there, before
   the volume slider, keeps pulling the trim until every kind sits at the same level. */
const AMB_TARGET = 0.16;
function ambNormalize(node) {
  if (!node || !node.meter || !AMB.ctx) return;
  const buf = new Float32Array(node.meter.fftSize); let first = true, peak = 0;
  node._norm = setInterval(() => {
    node.meter.getFloatTimeDomainData(buf);
    let sum = 0, pk = 0;
    for (let i = 0; i < buf.length; i++) { const v = buf[i]; sum += v * v; const a = v < 0 ? -v : v; if (a > pk) pk = a; }
    const rms = Math.sqrt(sum / buf.length);
    peak = Math.max(pk, peak * 0.9);   /* a crackle or chirp between windows still counts */
    if (rms < 1e-4 && peak < 1e-3) return;   /* still silent: nothing to measure yet */
    const want = clamp(AMB_TARGET / Math.max(rms, 1e-4), 0.15, 16);
    /* never push a transient (fire pops, crickets) into clipping just to lift a quiet bed */
    const safe = peak > 0 ? Math.min(want, 0.85 / peak) : want;
    /* the first correction is quick but still ramped, so the opening fade never steps in volume */
    try { if (first) { node.trim.gain.setTargetAtTime(safe, AMB.ctx.currentTime, 0.12); first = false; } else node.trim.gain.setTargetAtTime(safe, AMB.ctx.currentTime, 2); } catch {}
  }, 300);
}
function ambBuild(kind) {
  const ctx = AMB.ctx; const out = ctx.createGain(); out.gain.value = 0;
  const bus = ctx.createGain(), trim = ctx.createGain(), meter = ctx.createAnalyser(), weight = ctx.createBiquadFilter();
  /* a ceiling after the fader, so several sounds at the top cannot clip the output */
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6; limiter.knee.value = 6; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.2;
  meter.fftSize = 2048;
  /* heard loudness, not raw RMS: low rumbles (fire, night) need more gain than hissy rain to sound equal */
  weight.type = 'lowshelf'; weight.frequency.value = 600; weight.gain.value = -12;
  bus.connect(out); bus.connect(weight); weight.connect(meter); out.connect(trim); trim.connect(limiter); limiter.connect(ctx.destination);
  const src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, kind !== 'rain'); src.loop = true;
  const f = ctx.createBiquadFilter(); const lfo = ctx.createOscillator(); const lfoG = ctx.createGain(); const stops = [src, lfo];
  if (kind === 'rain')  { f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.4; lfo.frequency.value = 0.07; lfoG.gain.value = 250; lfoG.connect(f.frequency); }
  if (kind === 'wind')  { f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 4; lfo.frequency.value = 0.11; lfoG.gain.value = 320; lfoG.connect(f.frequency); }
  if (kind === 'sea')   { f.type = 'lowpass'; f.frequency.value = 700; lfo.frequency.value = 0.09; lfoG.gain.value = 0.5; const sw = ctx.createGain(); sw.gain.value = 0.6; lfoG.connect(sw.gain); f.connect(sw); sw.connect(bus); }
  if (kind === 'fire' || kind === 'night') { f.type = 'lowpass'; f.frequency.value = kind === 'fire' ? 300 : 180; lfo.frequency.value = 0.05; lfoG.gain.value = 40; lfoG.connect(f.frequency); }
  lfo.connect(lfoG); src.connect(f); if (kind !== 'sea') f.connect(bus);
  let timer = null;
  if (kind === 'fire') timer = setInterval(() => { if (Math.random() < 0.55) ambPop(ctx, bus, 1800 + Math.random() * 2500, 0.012, 0.5); }, 140);
  if (kind === 'night') timer = setInterval(() => { if (Math.random() < 0.5) ambChirp(ctx, bus); }, 900);
  src.start(); lfo.start();
  const node = { out, trim, meter, kind, stop: () => {
    clearInterval(timer); clearInterval(node._norm);
    stops.forEach(n => { try { n.stop(); } catch {} });
    setTimeout(() => [out, bus, trim, meter, weight, limiter].forEach(n => { try { n.disconnect(); } catch {} }), 50);
  } };
  ambNormalize(node);
  return node;
}
function ambPop(ctx, out, freq, dur, vol) {
  const o = ctx.createBufferSource(); o.buffer = noiseBuffer.cache || (noiseBuffer.cache = noiseBuffer(ctx, false));
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 3;
  const g = ctx.createGain(); const t = ctx.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(bp); bp.connect(g); g.connect(out); o.start(t, Math.random() * 3, dur + 0.02);
}
function ambChirp(ctx, out) {   /* crickets */
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 4200 + Math.random() * 600;
  g.gain.value = 0; o.connect(g); g.connect(out);
  for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(0.06, t + i * 0.06); g.gain.setValueAtTime(0, t + i * 0.06 + 0.03); }
  o.start(t); o.stop(t + 0.2);
}
function ambScene(c) {
  const kind = ambOn() && MUSIC.unlocked ? ambKind(c) : '';
  if (kind === AMB.kind) return;
  const old = AMB.nodes; AMB.kind = kind; AMB.nodes = {};
  if (old.out) { const g = old.out.gain; try { g.setTargetAtTime(0, AMB.ctx.currentTime, 0.6); } catch {} setTimeout(() => old.stop(), 2500); }
  if (!kind) return;
  try { AMB.ctx = AMB.ctx || new (window.AudioContext || window.webkitAudioContext)(); AMB.ctx.resume?.(); } catch { return; }
  AMB.nodes = ambBuild(kind); ambLevel();
}
function ambLevel() { if (AMB.nodes.out && AMB.ctx) try { AMB.nodes.out.gain.setTargetAtTime(ambVol(), AMB.ctx.currentTime, 0.8); } catch {} }
const AMB_LABEL = { rain:'Rain', wind:'Wind', sea:'Waves', fire:'Fire crackle', night:'Night crickets' };
