'use strict';
/* ---------- Stable Diffusion on your own PC (Forge / AUTOMATIC1111 API) ---------- */
const FORGE_PRESETS = {
  lightning: { label:'SDXL Lightning — realistic and fast (recommended)', base:'xl', steps:6, cfg:1.5, sampler:'DPM++ SDE', scheduler:'Karras' },
  sdxl:      { label:'SDXL standard — most detail, slow', base:'xl', steps:25, cfg:6, sampler:'DPM++ 2M', scheduler:'Karras' },
  sd15:      { label:'SD 1.5 — fastest, smaller pictures', base:'15', steps:25, cfg:6, sampler:'DPM++ 2M', scheduler:'Karras' }
};
/* SDXL-native 1-megapixel shapes: a portrait by default, no square crop of a tall picture */
const FORGE_SIZES = { xl: { portrait:[896,1152], square:[1024,1024], sq896:[896,896], tall:[832,1216], landscape:[1216,832], wide:[1344,768] }, '15': { portrait:[512,768], square:[512,512], sq896:[512,512], tall:[512,768], landscape:[768,512], wide:[896,512] } };
/* Forge keeps the sampling method and the schedule type in two separate boxes, and the panel does the same:
   the method is the sampler (DPM++ SDE), the schedule is how the steps are spaced (Karras). */
const FORGE_SCHEDULES = [
  ['automatic', 'Automatic'], ['uniform', 'Uniform'], ['karras', 'Karras'], ['exponential', 'Exponential'],
  ['polyexponential', 'Polyexponential'], ['sgm_uniform', 'SGM Uniform'], ['kl_optimal', 'KL Optimal'],
  ['align_your_steps', 'Align Your Steps'], ['simple', 'Simple'], ['normal', 'Normal'], ['ddim', 'DDIM'],
  ['beta', 'Beta'], ['turbo', 'Turbo']
];
const FORGE_SAMPLER_NAMES = ['DPM++ 2M SDE Heun', 'DPM++ 2M SDE', 'DPM++ 2M', 'DPM++ SDE', 'DPM++ 2S a', 'DPM++ 3M SDE', 'DPM2 a', 'DPM2', 'DPM fast', 'DPM adaptive', 'Euler a', 'Euler', 'LMS', 'Heun', 'HeunPP2', 'IPNDM_V', 'IPNDM', 'DEIS', 'DDIM CFG++', 'DDIM', 'PLMS', 'UniPC', 'LCM', 'DDPM', 'Restart'];
function forgeScheduleKey(name) {
  const n = String(name || '').trim().toLowerCase();
  const hit = FORGE_SCHEDULES.find(([k, l]) => k === n || l.toLowerCase() === n);
  return hit ? hit[0] : '';
}
const forgeScheduleLabel = key => (FORGE_SCHEDULES.find(([k]) => k === String(key || '').toLowerCase()) || FORGE_SCHEDULES[0])[1];
/* "DPM++ 2M SDE Karras" (an older saved panel) -> method "DPM++ 2M SDE" + schedule "karras" */
function forgeSamplerSplit(value, fallback = 'DPM++ 2M') {
  const v = String(value || '').trim();
  const name = FORGE_SAMPLER_NAMES.slice().sort((a, b) => b.length - a.length).find(n => v.toLowerCase().startsWith(n.toLowerCase()));
  if (!name) return { sampler: v || fallback, scheduler: '' };
  return { sampler: name, scheduler: forgeScheduleKey(v.slice(name.length).trim()) };
}
const FORGE_NEG = 'cartoon, anime, illustration, painting, drawing, sketch, 3d render, cgi, plastic skin, airbrushed, deformed, disfigured, extra fingers, bad hands, bad anatomy, blurry, lowres, watermark, text, logo, signature, jpeg artifacts';
/* the two content modes, as prompt and negative additions (JS/safety words never reach the NSFW negative) */
const POS_SAFE = 'candid photo, natural lighting, detailed skin texture, 8k uhd';
const POS_NSFW = 'uncensored, raw photo, realistic anatomy, detailed skin texture, natural lighting';
const NEG_QUALITY = '(worst quality, low quality, blurry:1.2), (bad anatomy, bad hands, fused fingers, extra fingers:1.1), deformed eyes, deformed face, watermark, text, signature';
const SPEED_LORA = { xl: '<lora:dmd2_sdxl_4step_lora:1>', '15': '<lora:sdxl_lightning_4step_lora:1>' };
const FORGE_FAST_MODEL = /lightning|turbo|hyper|dmd|lcm/i;
/* an adult checkpoint, read from its file name, so the panel can paint it as what it is */
const NSFW_NAME = /porn|nsfw|lust|xxx|hentai|sex|nude|naked|erot|lewd|adult|r18|18\+/i;
const modelKind = m => NSFW_NAME.test(m) ? 'nsfw' : 'sfw';
/* the standing additions from Settings → Images, on every picture */
function picLook() { return String(S.settings.image.look || '').replace(/\s+/g, ' ').trim().slice(0, 300); }
function picAvoid() { return String(S.settings.image.avoid || '').replace(/\s+/g, ' ').trim().slice(0, 400); }
/* what is actually sent to the painter (our own cache key stays based on the picture's own prompt) */
function forgeBodyPrompt(prompt) { return [prompt, picLook()].filter(Boolean).join(', '); }
function forgeBodyNeg(neg, safe) {
  const s = S.settings.image;
  return [(s.forgeNeg || '').trim() || FORGE_NEG, neg, picAvoid(), safe ? SAFE_NEG : ''].filter(Boolean).join(', ');
}
/* ---------- settings that suit each kind of model ----------
   A 6-step Lightning model and a 25-step SDXL model want different steps and CFG, so each model keeps its own
   numbers. These are the starting values; whatever the player changes becomes that model's own. */
const FORGE_MODEL_TUNING = [
  { re: /flux/i, steps: 20, cfg: 1, sampler: 'Euler', scheduler: 'Simple' },
  { re: /lightning|turbo|hyper|dmd|lcm|sdxl[-_ ]?light/i, steps: 6, cfg: 1.5, sampler: 'DPM++ SDE', scheduler: 'Karras' },
  /* Big Love XL is a 12-step build: the numbers its own Forge window paints well with, square as in Forge */
  { re: /big.?love/i, steps: 12, cfg: 3, sampler: 'DPM++ SDE', scheduler: 'Karras', shape: 'sq896', hires: false },
  { re: /pony/i, steps: 25, cfg: 7, sampler: 'DPM++ 2M', scheduler: 'Karras' },
  /* PornMaster's own numbers, the ones that paint properly in Forge's window */
  { re: /porn.?master/i, steps: 30, cfg: 5.7, sampler: 'DPM++ 2M SDE', scheduler: 'Karras' },
  { re: /sd[-_ ]?1\.?5|sd15|v1-5|realistic[-_ ]?vision|epicrealism|dreamshaper(?!.*xl)/i, steps: 25, cfg: 5.5, sampler: 'DPM++ 2M', scheduler: 'Karras' },
  { re: /./, steps: 25, cfg: 6, sampler: 'DPM++ 2M', scheduler: 'Karras' }
];
function forgeModelTuning(model) {
  const m = String(model === undefined || model === null || model === '' ? picCheckpoint() : model);
  return FORGE_MODEL_TUNING.find(x => x.re.test(m)) || FORGE_MODEL_TUNING[FORGE_MODEL_TUNING.length - 1];
}
function forgeModelDefaults(model) {
  const hit = forgeModelTuning(model);
  const out = { steps: hit.steps, cfg: hit.cfg, sampler: hit.sampler, scheduler: hit.scheduler };
  if (hit.shape) out.shape = hit.shape;   /* Big Love opens square, like its own window */
  if (hit.hires !== undefined) out.hires = hit.hires;
  return out;
}
/* The numbers in force for a model, written down. A tuning saved under different numbers is
   stale and gives way to the current ones, so changing a row above is all it takes: there is
   no version to remember to bump. */
function forgeModelRev(model) {
  const d = forgeModelDefaults(model);
  return [d.steps, d.cfg, d.sampler, d.scheduler, d.shape || '', d.hires === undefined ? '' : (d.hires ? 'hires' : 'no-hires')].join('|');
}
/* A saved tuning only counts while it was made under these numbers; one saved by an older build
   is replaced instead of masking the new numbers, so nothing has to be cleared by hand. */
function forgeTuningMerge(model, saved) {
  const keep = saved && typeof saved === 'object' && String(saved.rev || '') === forgeModelRev(model);
  const out = { ...forgeModelDefaults(model), ...(keep ? saved : {}) };
  delete out.rev;   /* the stamp belongs to the stored tuning, not to the panel's settings */
  if (!forgeScheduleKey(out.scheduler)) {
    const split = forgeSamplerSplit(out.sampler);
    out.sampler = split.sampler;
    if (split.scheduler) out.scheduler = split.scheduler;
  }
  return out;
}

/* ---------- prompts kept for later ---------- */
function promptLibraryName(prompt) {
  const w = String(prompt || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 6).join(' ');
  return (w || 'Untitled').slice(0, 48);
}
/* newest first, one entry per name: saving the same words again replaces it */
function promptLibraryAdd(list, entry, max = 60) {
  const name = String(entry?.name || '').trim().slice(0, 48) || promptLibraryName(entry?.prompt);
  const fresh = { name, prompt: String(entry?.prompt || '').slice(0, 1200), neg: String(entry?.neg || '').slice(0, 600), at: Number(entry?.at) || Date.now() };
  return [fresh, ...arr(list).filter(x => x && x.name !== name)].slice(0, Math.max(1, num(max) || 60));
}
function promptLibraryRemove(list, name) {
  const key = String(name || '');
  return arr(list).filter(x => x && x.name !== key);
}

/* ---------- the Forge tab's own controls (prompt, negative, steps, CFG, sampler, shape, seed) ---------- */
function forgePanelDefault() {
  const P = FORGE_PRESETS[forgePresetKey()] || FORGE_PRESETS.lightning;
  return { neg: '', model: '', steps: P.steps, cfg: P.cfg, sampler: P.sampler, scheduler: P.scheduler, shape: 'portrait', seed: '', batch: 1, hires: false };
}
/* builds exactly what /sdapi/v1/txt2img receives, with the player's negative prompt folded into the app's own */
function forgePaintBody(cfg, prompt) {
  const c = cfg && typeof cfg === 'object' ? cfg : forgePanelDefault();
  const chosen = String(c.model || '').trim();
  const P = FORGE_PRESETS[forgePresetKey(chosen || undefined)] || FORGE_PRESETS.lightning;
  const SIZES = FORGE_SIZES[P.base] || FORGE_SIZES.xl;
  const [W, H] = SIZES[c.shape] || SIZES.portrait;
  const seed = String(c.seed ?? '').trim();
  /* sampling method and schedule type are two boxes here, exactly as in Forge's own window */
  const split = forgeSamplerSplit(c.sampler || P.sampler, P.sampler);
  const sampler = split.sampler;
  const scheduler = forgeScheduleKey(c.scheduler) || split.scheduler || forgeScheduleKey(P.scheduler) || 'automatic';
  /* the model picked in the panel wins; otherwise the story's own picture model */
  const model = chosen || picCheckpoint();
  /* Straight through, exactly as typed and nothing else: this panel is Forge's own prompt boxes.
     The app's standing look words, avoid list and content negatives belong to the story's pictures, not here. */
  const body = {
    prompt: String(prompt || '').trim(),
    negative_prompt: String(c.neg || '').trim(),
    seed: /^\d{1,12}$/.test(seed) ? Number(seed) : d(999999),
    width: W, height: H,
    steps: clamp(Math.round(Number(c.steps) || P.steps), 1, 150),
    cfg_scale: clamp(Number(c.cfg) || P.cfg, 1, 30),
    sampler_name: sampler,
    scheduler,
    batch_size: 1,
    n_iter: clamp(Math.round(Number(c.batch) || 1), 1, 8),
    send_images: true, save_images: false,
    /* Hires fix: paint at the chosen size, then enlarge 1.5× and repaint at low denoise for clean detail.
       hr_additional_modules must be a list: Forge asks `'Use same choices' not in hr_additional_modules` and
       dies with "argument of type 'NoneType' is not iterable" when the field is missing. */
    enable_hr: !!c.hires,
    hr_scale: 1.5,
    hr_upscaler: 'Latent',
    denoising_strength: 0.5,
    hr_second_pass_steps: 0,
    hr_additional_modules: []
  };
  if (model) { body.override_settings = { sd_model_checkpoint: model }; body.override_settings_restore_afterwards = false; }
  return body;
}
const PHOTO_STYLE = 'photorealistic, cinematic film still, 35mm photograph, natural lighting, detailed skin texture, shallow depth of field, sharp focus';
/* ---------- portraits in the character builder ---------- */
const draftCtx = D => ({ rating: D.rating, artStyle: D.art, character: { storyRole: D.storyRole, appearance: lookOf(D), backstory: D.backstory } });
function draftPortraitHTML(D) {
  if (S.settings.image.mode === 'off') return '<p class="hint">Turn on pictures in Settings → Images to paint a portrait here.</p>';
  const p = D.portrait;
  return `<div class="dport">${p ? `<img class="port xl" src="${esc(imageUrl(p, draftCtx(D)))}" alt="Portrait">` : `<div class="port xl ph2">${esc((D.name || '?')[0])}</div>`}
    <div><div class="hint" style="margin:0 0 8px">${p ? 'Your character\'s portrait. Change the appearance and paint again until it looks right.' : 'Paint your character from the appearance above.'}${S.settings.image.mode === 'local' ? ' On your PC this takes 20 seconds to 2 minutes.' : ''}</div>
    <div class="row"><button class="btn sm gold" data-act="draftport">${icon('image')} ${p ? 'Paint again' : 'Paint portrait'}</button>${(() => { const per = myPersona(); return per?.portrait ? `<button class="btn sm ghost" data-act="draftpersonaport">Use ${esc(per.name)}'s photo</button>` : ''; })()}${p ? '<button class="btn sm ghost" data-act="draftportdel">Remove</button>' : ''}</div></div></div>`;
}
/* ---------- safe and adult picture models ----------
   The default checkpoint paints safe pictures; the adult slot paints M-rated pictures of adults. Models are
   described in words, never by bare file name. An adventure only uses the adult checkpoint when it is rated
   M (Mature) AND nothing about the player character suggests they are under 16. Any single picture whose
   description mentions a child or teen goes to the safe model with sexual content blocked, whatever the rating. */
/* Whether a picture may use the explicit model is decided in js/ageguard.js (AGE.imageAllowed),
   the same rule that decides what the story text may contain. */
const SAFE_NEG = '(nsfw, nude, naked, explicit:1.3), (nudity, nipples, topless, lingerie, sexual:1.2)';
const BOTH_NAME = /big.?love|big.?asp|realvis.*lightning/i;
function modelLabel(m) {
  if (!m) return 'Whatever Forge has loaded';
  const all = [...new Set([...(S.forgeModels || []), S.settings.image.forgeModelSfw, S.settings.image.forgeModelNsfw].filter(Boolean))];
  const same = all.filter(x => modelKind(x) === modelKind(m)); const n = same.indexOf(m);
  return (BOTH_NAME.test(String(m)) ? 'SFW + NSFW' : modelKind(m) === 'nsfw' ? 'NSFW' : 'SFW') + (same.length > 1 ? ' ' + (n + 1) : '');
}
/* The default and adult slots can differ; Forge only reloads 6.5 GB when the actual checkpoint changes. Every
   loaded model is available in either slot, described in words rather than by bare file name. */
const CP_LABELS = [
  [/realvis.*lightning|lightning/i, 'RealVisXL V5.0 Lightning — safe and uncensored, ~15 s (recommended)'],
  [/big.?love/i, 'Big Love XL — candid photorealism, safe or adult (4-step LoRA automatic)'],
  [/pornmaster/i, 'PornMaster Pro — dedicated explicit (4-step LoRA automatic)']
];
function checkpointLabel(m) { const hit = CP_LABELS.find(([re]) => re.test(String(m || ''))); return hit ? hit[1] : modelLabel(m); }
const picCheckpoint = () => String(S.settings.image.forgeCheckpoint || S.settings.image.forgeModelSfw || S.settings.image.forgeModel || '').trim();
function autoAssignModels() {
  const im = S.settings.image; const all = S.forgeModels || [];
  if (!im.forgeModelSfw && im.forgeModel && modelKind(im.forgeModel) === 'sfw') im.forgeModelSfw = im.forgeModel;
  if (!im.forgeModelNsfw && im.forgeModel && modelKind(im.forgeModel) === 'nsfw') im.forgeModelNsfw = im.forgeModel;
  /* the all-in-one Lightning build is preferred; a checkpoint the player picked is kept while Forge still has it */
  const keep = String(im.forgeCheckpoint || '').trim();
  if (!keep || (all.length && !all.includes(keep))) {
    im.forgeCheckpoint = all.find(m => /realvis.*lightning/i.test(m)) || all.find(m => /lightning|turbo|hyper|dmd|lcm/i.test(m)) || (all.includes(im.forgeModelSfw) ? im.forgeModelSfw : '') || all[0] || keep;
  }
  if (im.forgeCheckpoint) im.forgeModelSfw = im.forgeCheckpoint;
  if (forgePresetNeedsAuto(im.forgeCheckpoint || im.forgeModelSfw)) im.forgePreset = 'auto';
  saveSettings();
}
/* Distilled builds paint in a handful of steps; a standard SDXL build gets the usual 25. The speed LoRA
   turns a backup checkpoint into a 4-step model, so it borrows the same fast numbers (Big Love XL always does). */
function forgeTune(model, base, speedLora) {
  const m = String(model || '');
  if (base !== 'xl') return { steps: 25, cfg: 6, sampler: 'DPM++ 2M', scheduler: 'Karras', lora: '' };
  if (/lightning|turbo|hyper|dmd|lcm/i.test(m)) return { steps: 6, cfg: 1.5, sampler: 'DPM++ SDE', scheduler: 'Karras', lora: '' };
  const big = /big.?love/i.test(m);
  /* PornMaster is a 4-step build too: it gets its LoRA whichever slot picked it, so using it as the
     adult model does not fall back to 25 slow steps just because the main checkpoint is Lightning. */
  const fast = big || /pornmaster/i.test(m) || !!speedLora;
  if (fast) return { steps: 6, cfg: 1.5, sampler: big ? 'LCM' : 'DPM++ SDE', scheduler: big ? 'Exponential' : 'Karras', lora: SPEED_LORA[base] };
  return { steps: 25, cfg: 6, sampler: 'DPM++ 2M', scheduler: 'Karras', lora: '' };
}
function pickForgeModel(c, prompt, subject = null, wanted = '') {
  const im = S.settings.image;
  const guard = AGE.imageAllowed({ prompt, campaign: c, subject });
  const unsafe = !guard.allowed;
  const adult = normRating(c?.rating) === 'M' && !unsafe;
  /* a model chosen on the picture wins, but never past the age guard: a minor always gets the safe model.
     Otherwise an M-rated picture of adults uses the adult checkpoint when one is chosen. */
  const want = unsafe ? '' : String(wanted || '').trim();
  const adultModel = unsafe ? '' : String(im.forgeModelNsfw || '').trim();
  const model = want || (adult ? adultModel : '') || picCheckpoint();
  /* the picture's own content decides the label: a checkpoint that paints adult scenes still paints a
     safe one, and the M-rated picture is labelled (and hidden in the Gallery) as such */
  return { model, safe: !adult, kind: adult ? 'nsfw' : 'sfw' };
}
/* "Auto" reads the model's file name: Lightning/Turbo/Hyper/DMD/LCM models need few steps; anything else gets the standard SDXL settings */
function forgePresetKey(model, ignoreManual = false) {
  const s = S.settings.image; const k = s.forgePreset || 'auto';
  if (!ignoreManual && k !== 'auto' && FORGE_PRESETS[k]) return k;
  const m = String(model ?? picCheckpoint());
  if (FORGE_FAST_MODEL.test(m)) return 'lightning';
  if (/sd[-_ ]?1\.?5|sd15|v1-5|realistic[-_ ]?vision/i.test(m)) return 'sd15';
  return m ? 'sdxl' : 'lightning';
}
/* A saved Lightning preset stops being valid when a standard SDXL checkpoint is selected. Switch it to Auto
   so Settings shows the preset that is actually used (and the next picture gets the right steps and LoRA). */
function forgePresetNeedsAuto(model = picCheckpoint()) {
  return (S.settings.image.forgePreset || 'auto') === 'lightning' && !!String(model || '').trim() && !FORGE_FAST_MODEL.test(String(model));
}
function normalizeForgePreset(save = true) {
  if (!forgePresetNeedsAuto()) return false;
  S.settings.image.forgePreset = 'auto';
  if (save) saveSettings(false);
  return true;
}
const forgeUrl = () => String(LS.get('iq.forgeUrl', '') || 'http://localhost:7861').trim().replace(/\/+$/, '');
/* Forge names a loaded checkpoint without the "[hash]" its model list adds, so compare the plain file name */
const sameForgeModel = (a, b) => String(a || '').replace(/\s*\[[^\]]*\]$/, '').trim().toLowerCase() === String(b || '').replace(/\s*\[[^\]]*\]$/, '').trim().toLowerCase();
/* ---------- restarting the picture engine from another device (phone) ----------
   The helper on the PC takes a token-guarded POST /iq/restart (it closes Forge and starts it again, which
   hands the whole graphics card back), then answers /iq/status until Forge is up. The token stays on this
   device only: it is never written into the synced settings file. */
const bridgeToken = () => String(LS.get('iq.bridgeToken', '') || '').trim();
let enginePoll = null;
let engineRecoveredAt = 0;   /* only announce a bridge-recovered picture once a minute */
async function forgeStatus() {
  try {
    const r = await fetch(forgeUrl() + '/iq/status', { signal: AbortSignal.timeout ? AbortSignal.timeout(2500) : undefined });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/* what the picture placeholder says while Forge recovers. Only a real restart counts: a merely busy
   Forge keeps painting and must never be announced as crashed. */
function forgeWaitText(st, crashed) {
  if (st && (st.state === 'starting' || st.restarting)) return 'Forge crashed and is restarting…';
  if (!crashed) return '';
  return st && st.state === 'up' ? 'Forge is back — finishing your picture…' : 'Forge crashed and is restarting…';
}
function engineStatus(msg) {
  S.engineStatus = msg;
  const el = document.getElementById('engineStatus');
  if (el) el.textContent = msg;
}
async function restartEngine() {
  const token = bridgeToken();
  if (!token) { engineStatus('Paste the restart token first — the picture helper window on the PC prints it.'); return; }
  if (enginePoll) { clearInterval(enginePoll); enginePoll = null; }
  engineStatus('Asking the PC to close and start Forge again…');
  try {
    const r = await fetch(forgeUrl() + '/iq/restart', { method: 'POST', headers: { 'X-Ironquill-Token': token }, signal: AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined });
    if (r.status === 403) { engineStatus('That token was refused. Copy it again from the helper window.'); return; }
    if (r.status === 404) { engineStatus('The helper on the PC is out of date. Close its window and run Start Outer Realm.bat, then try again.'); return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { engineStatus('The helper said: ' + (j.error || ('HTTP ' + r.status))); return; }
  } catch {
    engineStatus("Couldn't reach the picture helper. Is it running on the PC?");
    return;
  }
  const t0 = Date.now();
  let sawDown = false;   /* the old Forge answers for a second or two before it is killed: wait for it to go */
  const tick = async () => {
    if (!enginePoll) return;
    const secs = Math.round((Date.now() - t0) / 1000);
    const st = await forgeStatus();
    if (!st || !st.forge) sawDown = true;
    if (st && st.forge && (sawDown || secs >= 20)) {
      clearInterval(enginePoll); enginePoll = null;
      LS.set('iq.forgeLoaded', '');   /* a fresh Forge has its own default checkpoint loaded */
      engineStatus(`✓ Back up after ${secs} s.`);
      toast(`The picture engine is back after ${secs} seconds.`, 5000);
      return;
    }
    if (secs > 240) { clearInterval(enginePoll); enginePoll = null; engineStatus('Not back after 4 minutes. Look at the Forge window on the PC.'); return; }
    engineStatus(`Restarting… ${secs} s${sawDown ? '' : ' (stopping)'}`);
  };
  enginePoll = setInterval(tick, 2500);
  tick();
}
const LOCAL = { url: {}, fail: {}, jobs: {}, queue: [], running: false, found: false };
/* picture key -> the picture itself, so an upload can mark it as saved (bounded: only the recent ones matter) */
const PIC_SPECS = new Map();
const PIC_SPEC_MAX = 200;
function picRemember(k, img) {
  if (!k || !img) return;
  PIC_SPECS.delete(k); PIC_SPECS.set(k, img);
  while (PIC_SPECS.size > PIC_SPEC_MAX) PIC_SPECS.delete(PIC_SPECS.keys().next().value);
}
function hashStr(s) { let h1 = 0x811c9dc5, h2 = 0x9e3779b1; for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 16777619); h2 = Math.imul(h2 ^ ch, 2246822507); } return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16); }
/* ---------- no picture is kept on this device ----------
   Every picture belongs in Drive, sealed with the vault like the rest. This device holds the last few in
   memory only, so the picture you just painted stays on screen; anything older is fetched from Drive when
   it is shown again. Nothing reaches a disk until you download it.
   Pictures an older build left in this browser's IndexedDB are read once, sent up to Drive, and then
   deleted from the browser. */
const IDB = {
  mem: new Map(), legacy: null, legacyTried: false,
  async legacyDb() {
    if (this.legacyTried) return this.legacy;
    this.legacyTried = true;
    try {
      const names = indexedDB.databases ? await indexedDB.databases() : null;
      if (names && !names.some(d => d.name === 'ironquill-images')) return (this.legacy = null);
      this.legacy = await new Promise(res => {
        const r = indexedDB.open('ironquill-images', 1);
        r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} };   /* never create the store again */
        r.onsuccess = () => res(r.result); r.onerror = () => res(null);
      });
    } catch { this.legacy = null; }
    return this.legacy;
  },
  async legacyGet(k) {
    const db = await this.legacyDb(); if (!db || !db.objectStoreNames.contains('img')) return null;
    try { return await new Promise(res => { const q = db.transaction('img').objectStore('img').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch { return null; }
  },
  async get(k) {
    const held = this.mem.get(k); if (held) return held;
    const old = await this.legacyGet(k); if (!old) return null;
    this.put(k, old);
    /* it only ever existed on this device: send it up, and take it off the disk once Drive has it */
    try { if (S.settings.image.driveSave !== false && Drive.configured()) DriveImg.queue(k); } catch {}
    return old;
  },
  async put(k, v) { if (!k || !v) return; this.mem.delete(k); this.mem.set(k, v); while (this.mem.size > 80) this.mem.delete(this.mem.keys().next().value); },
  async dropLegacy(k) {
    try {
      const db = await this.legacyDb(); if (!db || !db.objectStoreNames.contains('img')) return;
      await new Promise(res => { const t = db.transaction('img', 'readwrite'); t.objectStore('img').delete(k); t.oncomplete = res; t.onerror = res; });
    } catch {}
  }
};
function forgeJob(prompt, seed, c, neg = '', ref = null, subject = null, model = '', forced = '') {
  const s = S.settings.image; const pick = pickForgeModel(c, prompt, subject, model);
  /* A saved "Lightning" preset can outlive the Lightning checkpoint it was picked for. Running a standard
     SDXL build at 6 steps / CFG 1.5 turns it into colour noise (often a red static frame), so fall back to
     the model's own settings instead of trusting a stale preset. */
  const staleLightning = forgePresetNeedsAuto(pick.model);
  const autoKey = forgePresetKey(pick.model, true); const pk = staleLightning ? autoKey : forgePresetKey(pick.model); const P = FORGE_PRESETS[pk];
  /* Auto follows the checkpoint: Lightning and the 4-step LoRA builds paint in six steps, a standard SDXL
     build gets the usual 25. A preset picked by hand in Settings still wins, unless it is the stale
     Lightning preset above. */
  const useTune = (s.forgePreset || 'auto') === 'auto' || staleLightning;
  const T = useTune ? forgeTune(pick.model, P.base, s.speedLora) : { steps: P.steps, cfg: P.cfg, sampler: P.sampler, scheduler: P.scheduler, lora: '' };
  const lora = T.lora, steps = T.steps, cfg = T.cfg;
  const [FW, FH] = FORGE_SIZES[P.base][s.size || 'portrait'] || FORGE_SIZES[P.base].square;
  /* "Fast" draws SDXL pictures at 3/4 size: about half the pixels, so roughly twice as quick on smaller cards */
  const small = [Math.round(FW * 0.75 / 64) * 64, Math.round(FH * 0.75 / 64) * 64];
  const fast = P.base === 'xl' && (s.forgeRes || 'fast') === 'fast';
  const [W, H] = fast ? small : [FW, FH];
  const keyOf = (w, h) => 'k' + hashStr([prompt, seed, w, h, pk, pick.model, pick.safe, lora, s.forgeNeg, ...(neg ? [neg] : []), ...(ref ? ['ref:' + ref.key + ':' + (Number(s.refWeight) || 0.7)] : [])].join('|'));
  /* a picture already painted at the other size is reused instead of painted again */
  const alt = P.base === 'xl' ? (fast ? keyOf(FW, FH) : keyOf(small[0], small[1])) : '';
  return { prompt, seed, W, H, P, steps, cfg, lora, sampler: T.sampler, scheduler: T.scheduler, model: pick.model, safe: pick.safe, k: forced || keyOf(W, H), alt, neg, ref };
}
const localPH = k => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"><desc>${k}</desc></svg>`);
const localFailURL = k => 'data:,fail-' + k;
function localImageUrl(prompt, seed, c, neg = '', ref = null, subject = null, model = '', forced = '', spec = null) {
  const job = forgeJob(prompt, seed, c, neg, ref, subject, model, forced);
  job.spec = spec || null;   /* the picture itself, so its saved flag can be set once it is safely in Drive */
  /* which game this picture belongs to, so Drive can file it in that game's own Photos folder */
  job.ctx = c && c.id ? { id: c.id, folder: c.driveFolder || '', title: c.title || 'Adventure' } : null;
  if (LOCAL.url[job.k]) return LOCAL.url[job.k];
  if (LOCAL.fail[job.k] && Date.now() - (LOCAL.failAt?.[job.k] || 0) < 30000) return localFailURL(job.k);
  if (LOCAL.fail[job.k]) delete LOCAL.fail[job.k];
  if (!LOCAL.jobs[job.k]) {
    LOCAL.jobs[job.k] = job; LOCAL.queue.push(job); paintHudUpdate(); setTimeout(pumpLocal, 0);
    /* pictures paint in the background, one at a time, so the story never waits on the graphics card */
    if (LOCAL.queue.length > 1 && Date.now() - (LOCAL.saidQueueAt || 0) > 20000) {
      LOCAL.saidQueueAt = Date.now();
      toast(`Painting in the background — ${LOCAL.queue.length} pictures waiting. The story keeps going.`, 3500);
    }
  }
  return localPH(job.k);
}
/* ---------- how the background pictures are going ----------
   Forge gives no progress for a job waiting in the queue, so the card counts finished pictures and
   learns how long one takes here: that is enough for a percentage and an honest-ish ETA. */
const PAINT = { total: 0, done: 0, secs: [], hide: null };
function paintHudUpdate() {
  let el = $('#paintHud');
  if (!el) {
    el = document.createElement('div'); el.id = 'paintHud'; el.className = 'paintHud'; el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const left = LOCAL.queue.length + (LOCAL.cur ? 1 : 0);
  PAINT.total = Math.max(PAINT.total, PAINT.done + left);
  clearTimeout(PAINT.hide);
  el.classList.toggle('on', left > 0);
  if (!left) { PAINT.hide = setTimeout(() => { PAINT.total = 0; PAINT.done = 0; PAINT.secs = []; }, 1200); return; }
  const total = Math.max(PAINT.total, 1);
  const pct = clamp(Math.round(PAINT.done / total * 100), 0, 99);
  const avg = PAINT.secs.length ? PAINT.secs.reduce((a, b) => a + b, 0) / PAINT.secs.length : 24;
  const secs = Math.max(2, Math.round(avg * Math.max(0.5, left - 0.5)));
  const eta = secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`;
  el.innerHTML = `<div class="phTop"><span class="phDot"></span><b>Painting pictures</b><span class="phPct">${pct}%</span></div>
    <div class="phBar"><i style="width:${Math.max(6, pct)}%"></i></div>
    <div class="phMeta">${left} left · about ${eta} to go</div>`;
}
/* One wait per page load. A page that has just been opened may not have its Drive token back yet, and
   looking before that would paint a second copy of a picture Drive already holds. */
let driveWaited = 0;
async function onceWaitForDrive() {
  if (driveWaited) return; driveWaited = Date.now();
  if (S.settings.image.driveSave === false || !Drive.configured() || Drive.valid()) return;
  Drive.init();   /* the token is handed back from this device's storage when the app starts */
  for (let i = 0; i < 6 && !Drive.valid(); i++) await new Promise(r => setTimeout(r, 1000));
}
/* Drive is set up, but this device is not signed in: the picture is probably in Drive already, so hold it and
   ask for the sign-in instead of painting a different one. */
const driveHold = () => S.settings.image.driveSave !== false && Drive.configured() && !Drive.valid();
/* a sign-in means the pictures that were waiting for Drive can be looked up now */
function driveResume() {
  try {
    for (const k of Object.keys(LOCAL.fail)) if (/Google Drive/.test(LOCAL.fail[k])) delete LOCAL.fail[k];
    if (S.view === 'library' && typeof renderLibrary === 'function') renderLibrary();
    else if (S.view === 'game' && typeof renderGame === 'function') renderGame();
  } catch {}
}
async function pumpLocal() {
  if (LOCAL.running) return; LOCAL.running = true;
  try {
    while (LOCAL.queue.length) {
      /* never paint while the story AI is mid-turn: they'd fight over the graphics card (low-memory warnings, slow turns) */
      for (let w = 0; S.busy && S.settings.image.forgeShare !== false && w < 600; w++) await new Promise(r => setTimeout(r, 1000));
      const job = LOCAL.queue.pop();   /* newest first: the scene you're looking at paints before old thumbnails */
      LOCAL.cur = job; const t0 = Date.now(); paintHudUpdate();
      try {
        let blob = await IDB.get(job.k);
        if (!blob) { blob = await DriveImg.get(job.k); if (blob) { IDB.put(job.k, blob); if (job.spec) job.spec.kd = true; } }
        if (!blob && job.alt) { blob = await IDB.get(job.alt) || await DriveImg.get(job.alt); if (blob) { IDB.put(job.k, blob); if (job.spec) job.spec.kd = true; } }
        if (!blob) {
          /* Before painting a second copy, give a freshly opened page the moment it needs to get its Drive
             token back, then look again: the copy in Drive is the picture. */
          await onceWaitForDrive();
          blob = (await DriveImg.get(job.k)) || (job.alt ? await DriveImg.get(job.alt) : null);
          if (blob) { IDB.put(job.k, blob); if (job.spec) job.spec.kd = true; }
        }
        /* Only a picture that was saved before is held while Drive is signed out. A brand-new one is painted:
           nothing else could show it, and it uploads as soon as the sign-in comes back. */
        if (!blob && driveHold() && (!job.spec || job.spec.kd)) {
          /* never paint a second copy over one that is already in Drive */
          LOCAL.fail[job.k] = 'Saved in Google Drive. Sign in to Drive (Sync) to see this picture.';
          (LOCAL.failAt = LOCAL.failAt || {})[job.k] = Date.now();
        } else if (!blob && await DriveImg.has(job.k)) {
          /* it is in Drive, sealed, and this device has not unlocked the vault that holds the key: never
             paint over the stored picture, say what to do instead */
          LOCAL.fail[job.k] = 'Saved in Google Drive, sealed. Unlock the vault to see it.';
          (LOCAL.failAt = LOCAL.failAt || {})[job.k] = Date.now();
        } else if (!blob) {
          blob = await forgeGenerate(job); await IDB.put(job.k, blob);
          if (S.settings.image.driveSave !== false && Drive.configured()) {
            DriveImg.queue(job.k, job.ctx);
            if (String(job.ctx?.id || '').startsWith('pal_')) { if (window.palPicsChanged) window.palPicsChanged(String(job.ctx.id).slice(4)); scheduleSync(); }
          }
        }
        if (blob) LOCAL.url[job.k] = URL.createObjectURL(blob);
      } catch (e) { LOCAL.fail[job.k] = e.message || String(e); (LOCAL.failAt = LOCAL.failAt || {})[job.k] = Date.now(); }
      /* only real painting counts towards the ETA; a cached picture is instant */
      const took = (Date.now() - t0) / 1000;
      if (took > 1) { PAINT.done++; PAINT.secs.push(took); if (PAINT.secs.length > 6) PAINT.secs.shift(); }
      LOCAL.cur = null; delete LOCAL.jobs[job.k]; swapLocal(job.k); paintHudUpdate();
      LOCAL.forgeNote = ''; LOCAL.forgeCrashed = false; LOCAL.statusAt = 0; LOCAL.statusBusy = false;
    }
  } finally { LOCAL.running = false; }
}
let libRefresh = null;
function swapLocal(k) {
  const ph = localPH(k); const nu = LOCAL.url[k] || localFailURL(k);
  document.querySelectorAll('img').forEach(im => { if (im.getAttribute('src') === ph) im.src = nu; });
  if (S.view === 'library' && LOCAL.url[k]) { clearTimeout(libRefresh); libRefresh = setTimeout(() => { if (S.view === 'library' && !S.modal) renderLibrary(); }, 400); }
}
async function freeOllamaVRAM() {
  if (S.busy) return;   /* never pull the story AI out from under a turn that's running */
  for (const cn of conns()) {
    if (cn.preset !== 'ollama' || !cn.model) continue;
    try { await fetch(cn.baseUrl.replace(/\/v1\/?$/, '') + '/api/generate', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ model: cn.model, keep_alive: 0 }) }); } catch {}
  }
}
/* ---------- the VRAM bump ----------
   When replies or pictures start crawling, something is sitting in the graphics card's memory that
   isn't needed right now. The helper on the PC knows how to unload both engines (Ollama models and
   Forge's checkpoint); this asks it to. It never pulls a model out from under a reply that is writing. */
/* No fixed trigger: a 12B model on a 1070 Ti takes far longer than a cloud model on a good day, so
   "normal" is learned per model (the middle of the last few timings) and the bump waits for about two
   and a half times that. A model with no history yet gets two minutes. */
const BUMP_MIN = 45000;          /* never before this, however fast the model is */
const BUMP_SLOW = 2.5;           /* this many times normal counts as crawling */
const BUMP_COLD = 120000;        /* no timings for this model yet: two minutes */
const BUMP_KEEP = 12;            /* timings that make "normal" */
const BUMP_MAX_SAMPLE = 300000;  /* a tab left open isn't a real timing */
const bumpTimes = LS.get('iq.bumpTimes', null) || {};
let bumpBusy = false, bumpAt = 0;
const bumpOn = () => S.settings.ai.bump !== false;
/* the helper version that knows how to free memory; an older one answers /iq/health but not /iq/bump */
const HELPER_BUMP = 4;
let helperV = null, helperVAt = 0;
async function helperVersion(force) {
  if (!force && helperV !== null && Date.now() - helperVAt < 60000) return helperV;
  try {
    /* health also probes Forge and SearXNG, so give it room: 4 s + 5 s when neither is up yet */
    const r = await fetch(forgeUrl() + '/iq/health', { signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined });
    helperV = r.ok ? (num((await r.json().catch(() => ({}))).helper) || 0) : 0;   /* 0: answering, but not the helper */
  } catch { helperV = -1; }   /* -1: nothing answering at that address */
  helperVAt = Date.now();
  return helperV;
}
/* one plain sentence for why a bump did nothing, instead of failing silently */
function bumpProblem(v) {
  if (v <= 0) return `Couldn't reach the picture helper at ${forgeUrl()}. If its window is already open, close it and run Start Outer Realm.bat (freeing VRAM needs the updated helper); otherwise start it.`;
  if (v < HELPER_BUMP) return `The picture helper running now is v${v}; freeing VRAM needs v${HELPER_BUMP}. Close its window and run Start Outer Realm.bat, then try again.`;
  return 'The helper answered but could not free memory this time. Its window says why.';
}
/* shown in Settings → Images, so an out-of-date helper is visible before you click anything */
function helperNoteHTML() {
  if (helperV === null) {
    helperVersion().then(() => { if (S.modal === 'settings') renderModal(); });
    return '<p class="hint">Checking the picture helper…</p>';
  }
  if (helperV <= 0) return `<p class="hint">✗ No picture helper answering at <code>${esc(forgeUrl())}</code>: Free VRAM needs it running next to Forge.</p>`;
  if (helperV < HELPER_BUMP) return `<p class="hint">✗ The helper running now is v${helperV}; Free VRAM needs v${HELPER_BUMP}. Restart it: close its window and run <b>Start Outer Realm.bat</b>.</p>`;
  return `<p class="hint">✓ Helper v${helperV}: Free VRAM is ready.</p>`;
}
function bumpKey(kind) {
  if (kind === 'picture') { const im = S.settings.image; return `picture|${picCheckpoint() || 'auto'}|${im.forgePreset || 'auto'}|${im.speedLora ? 'lora' : ''}`; }
  const cn = typeof activeConn === 'function' ? activeConn() : null;
  return `reply|${cn?.preset || ''}|${cn?.model || ''}`;
}
/* the middle timing, so one slow reply (or one quick one) doesn't move the line */
function bumpNormal(kind) {
  const list = bumpTimes[bumpKey(kind)];
  const xs = (Array.isArray(list) ? list : []).slice(-BUMP_KEEP).sort((a, b) => a - b);
  return xs.length >= 3 ? xs[Math.floor(xs.length / 2)] : 0;
}
function bumpWait(kind) {
  const normal = bumpNormal(kind);
  return normal ? Math.max(BUMP_MIN, normal * BUMP_SLOW) : BUMP_COLD;
}
function bumpNote(kind, ms) {
  if (!(ms >= 3000)) return;   /* stopped, cancelled or failed instantly: not a real timing */
  const k = bumpKey(kind);
  bumpTimes[k] = [...(Array.isArray(bumpTimes[k]) ? bumpTimes[k] : []), Math.round(Math.min(ms, BUMP_MAX_SAMPLE))].slice(-BUMP_KEEP);
  LS.set('iq.bumpTimes', bumpTimes);
}
async function bumpVRAM(target = 'both') {
  if (!bumpOn() || bumpBusy) return false;
  const doForge = target !== 'ollama';
  const doOllama = target !== 'forge' && !S.busy && !S.palBusy;   /* never mid-reply */
  if (!doForge && !doOllama) return false;
  bumpBusy = true;
  try {
    const r = await fetch(forgeUrl() + '/iq/bump', { method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ ollama: doOllama, forge: doForge }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined });
    if (!r.ok) { toast(bumpProblem(await helperVersion(true)), 9000); return false; }
    const j = await r.json().catch(() => ({}));
    bumpAt = Date.now(); helperV = HELPER_BUMP; helperVAt = Date.now();
    const freed = [String(j.ollama || '').startsWith('unloaded') ? 'story AI' : '', j.forge === 'unloaded' ? 'picture model' : ''].filter(Boolean);
    if (freed.length) toast(`Freed graphics memory: ${freed.join(' + ')}.`);
    return true;
  } catch { toast(bumpProblem(await helperVersion(true)), 9000); return false; }
  finally { bumpBusy = false; }
}
/* Fires once if this step runs far past normal for this model; call what it returns when the step ends,
   so the timing feeds the next "normal" (kind is 'reply' or 'picture'). */
function slowBump(kind = 'reply') {
  if (!bumpOn()) return () => {};
  const wait = bumpWait(kind), t0 = Date.now();
  const t = setTimeout(() => bumpVRAM(kind === 'picture' ? 'ollama' : 'forge'), wait);
  return () => { clearTimeout(t); bumpNote(kind, Date.now() - t0); };
}
/* is there an IP-Adapter face model in Forge? (asked once, then every few minutes) */
async function cnFind(force) {
  if (!force && LOCAL.cn !== undefined && Date.now() - (LOCAL.cnAt || 0) < 300000) return LOCAL.cn;
  LOCAL.cnAt = Date.now();
  try {
    const get = async p => { const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 5000); try { const r = await fetch(forgeUrl() + p, { signal: ctl.signal }); return r.ok ? await r.json() : null; } finally { clearTimeout(tm); } };
    const [m, p] = await Promise.all([get('/controlnet/model_list'), get('/controlnet/module_list')]);
    if (!m || !p) { LOCAL.cn = null; S.cnStatus = '✗ Forge\'s ControlNet isn\'t answering, so reference photos are off. Pictures still use the saved look.'; return null; }
    const xl = FORGE_PRESETS[forgePresetKey()].base === 'xl';
    const all = arr(m.model_list).filter(x => /ip.?adapter/i.test(x) && !/instant/i.test(x)); const fit = all.filter(x => xl ? /xl/i.test(x) : !/xl/i.test(x)); const pool = fit.length ? fit : all;
    const model = pool.find(x => /plus.?face/i.test(x)) || pool.find(x => /face/i.test(x) && !/faceid/i.test(x)) || pool.find(x => /face/i.test(x)) || pool[0];
    const mods = arr(p.module_list);
    const want = !model ? [] : /faceid/i.test(model) ? [/insightface.*clip/i, /face_?id_?plus/i, /face_?id/i] : /vit-?g|bigg/i.test(model) ? [/bigg|clip_g\b|clip-vit-g/i] : [/clip-?vit-?h|clip_h\b|vit-?h|clip_sdxl_plus_vith/i];
    const module = model && (want.map(r => mods.find(x => r.test(x))).find(Boolean) || mods.find(x => /ip-adapter-auto/i.test(x)) || mods.find(x => /ip.?adapter/i.test(x)));
    if (!model || !module) { LOCAL.cn = null; S.cnStatus = '✗ No IP-Adapter face model found in Forge, so reference photos are off. Pictures still use the saved look.'; return null; }
    LOCAL.cn = { model, module }; S.cnStatus = `✓ Reference photos ready (${model.replace(/\s*\[[^\]]*\]$/, '')})`;
  } catch (e) { LOCAL.cn = null; S.cnStatus = '✗ Couldn\'t ask Forge about reference photos: ' + (e.message || e); }
  return LOCAL.cn;
}
async function forgeGenerate(job, retried = false, noRef = false) {
  const s = S.settings.image;
  LOCAL.forgeCrashed = false; LOCAL.forgeNote = ''; LOCAL.statusAt = 0;   /* a fresh picture starts with a clean status */
  if (s.forgeShare !== false) await freeOllamaVRAM();
  /* the character's reference photo keeps the face: sent to Forge's IP-Adapter, and skipped (never fails the picture) when that isn't set up */
  let unit = null;
  if (job.ref && !noRef && s.refPhotos !== false) {
    try { const cn = await cnFind(); const b64 = cn ? await job.ref.get() : null;
      if (cn && b64) unit = { enabled: true, image: String(b64).replace(/^data:[^,]+,/, ''), module: cn.module, model: cn.model, weight: clamp(Number(s.refWeight) || 0.7, 0.2, 1.2), resize_mode: 'Crop and Resize', processor_res: 512, guidance_start: 0, guidance_end: 1, control_mode: 'Balanced', pixel_perfect: false };
    } catch (e) { console.warn('Reference photo skipped', e); }
  }
  /* the content mode rides along on every prompt: SFW gets safe framing and a hard safety negative,
     NSFW gets the uncensored photorealism tags and a quality-only negative */
  const pos = [forgeBodyPrompt(job.prompt), job.safe ? POS_SAFE : POS_NSFW, job.lora || ''].filter(Boolean).join(', ');
  const neg = [forgeBodyNeg(job.neg, job.safe), NEG_QUALITY].filter(Boolean).join(', ');
  const body = { prompt: pos, negative_prompt: neg, seed: job.seed, width: job.W, height: job.H, steps: job.steps ?? job.P.steps, cfg_scale: job.cfg ?? job.P.cfg,
    sampler_name: job.sampler || job.P.sampler, scheduler: job.scheduler || job.P.scheduler, batch_size: 1, n_iter: 1, send_images: true, save_images: false };
  /* one checkpoint for both kinds of picture: only ask Forge to load one when the wanted model really
     changed (the player picked another one in Settings), so a SFW picture and an NSFW one never flush
     6.5 GB of VRAM between them */
  if (job.model && !sameForgeModel(job.model, LS.get('iq.forgeLoaded', ''))) { body.override_settings = { sd_model_checkpoint: job.model }; body.override_settings_restore_afterwards = false; }
  if (unit) body.alwayson_scripts = { ControlNet: { args: [unit] } };
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 360000);
  LOCAL.cur = { k: job.k, ctl, t: Date.now() };
  const doneBump = slowBump('picture');   /* slow picture: free the story AI's models if they are parked in the card */
  let r;
  try { r = await fetch(forgeUrl() + '/sdapi/v1/txt2img', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(body), signal: ctl.signal }); }
  catch (e) {
    clearTimeout(tm); doneBump();
    if (e.name === 'AbortError') throw new Error(LOCAL.cancelled === job.k ? 'Cancelled.' : 'Your PC took more than 6 minutes on one picture. Try the SDXL Lightning or SD 1.5 preset.');
    if (!retried && await forgeFind(true)) return forgeGenerate(job, true, noRef);
    const st = await forgeStatus();
    if (st && st.state === 'starting') throw new Error('Forge crashed and is starting again on your PC. This picture was not finished — try it again in a minute.');
    if (st && st.state === 'down') throw new Error('Forge is closed on your PC and could not be started. Check the Forge window, then try again.');
    throw new Error(`Couldn't reach Stable Diffusion at ${forgeUrl()}. Make sure Forge is running on your PC (with the --api and --cors-allow-origins settings from the guide).`);
  }
  clearTimeout(tm); doneBump();
  /* the bridge restarted Forge after a crash and finished this picture on the retry */
  if (r.headers.get('X-Ironquill-Recovered') === '1') {
    LS.set('iq.forgeLoaded', job.model || LS.get('iq.forgeLoaded', ''));
    engineStatus('✓ Forge had crashed. It restarted itself and finished this picture.');
    if (!engineRecoveredAt || Date.now() - engineRecoveredAt > 60000) {
      engineRecoveredAt = Date.now();
      toast('Forge crashed on your PC. It restarted itself and finished the picture.', 6500);
    }
  }
  if (!r.ok && unit) { const t = await r.text().catch(() => ''); console.warn('Forge refused the reference photo, painting without it', r.status, t.slice(0, 200)); LOCAL.cn = null; LOCAL.cnAt = Date.now(); S.cnStatus = `✗ Forge refused the reference photo (error ${r.status}), so it is off for a few minutes. Pictures still use the saved look.`; return forgeGenerate(job, retried, true); }
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    if (r.status === 502) {
      const st = await forgeStatus();
      if (st && st.state === 'starting') throw new Error('Forge crashed and is starting again on your PC. This picture was not finished — try it again in a minute.');
      if (st && st.state === 'down') throw new Error('Forge is closed on your PC and could not be started. Check the Forge window, then try again.');
    }
    throw new Error(`Stable Diffusion error ${r.status}${r.status === 404 ? ' (the API is off: add --api to Forge\'s settings)' : ''}: ${t.slice(0, 160)}`);
  }
  const j = await r.json(); const b64 = j.images?.[0]; if (!b64) throw new Error('Stable Diffusion sent back no picture.');
  if (job.model) LS.set('iq.forgeLoaded', job.model);   /* what Forge now has loaded, so the next picture skips the reload */
  const img = new Image(); img.src = 'data:image/png;base64,' + String(b64).replace(/^data:[^,]+,/, ''); await img.decode();
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; cv.getContext('2d').drawImage(img, 0, 0);
  return await new Promise(res => cv.toBlob(b => res(b), 'image/jpeg', 0.9));
}
async function forgeFind(silent) {
  /* 7861 is the Ironquill picture bridge (adds the CORS header Forge leaves out); 7860 is Forge itself */
  const cands = [LS.get('iq.forgeUrl', ''), 'http://localhost:7861', 'http://127.0.0.1:7861', 'http://localhost:7860', 'http://127.0.0.1:7860'];
  for (const cn of conns()) { const m = String(cn.baseUrl || '').match(/^https:\/\/[^/:]+\.ts\.net/); if (m) cands.push(m[0] + ':8443'); }
  if (!silent) { S.forgeStatus = 'Looking for Stable Diffusion…'; renderModal(); }
  for (const u of [...new Set(cands.filter(Boolean).map(x => String(x).replace(/\/+$/, '')))]) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 5000);
      const r = await fetch(u + '/sdapi/v1/sd-models', { signal: ctl.signal }); clearTimeout(tm);
      if (!r.ok) continue;
      S.forgeModels = (await r.json()).map(x => x.title || x.model_name).filter(Boolean);
      /* Forge may have been restarted since the last picture, so ask what it really has loaded: a stale
         note here would keep the next picture on the wrong checkpoint without ever asking for the right one */
      try { const o = await (await fetch(u + '/sdapi/v1/options', { signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined })).json(); if (o && o.sd_model_checkpoint) LS.set('iq.forgeLoaded', o.sd_model_checkpoint); } catch {}
      LS.set('iq.forgeUrl', u); LOCAL.found = true; autoAssignModels(); cnFind(true).then(() => { if (S.modal === 'settings') renderModal(); });
      S.forgeStatus = `✓ Found Stable Diffusion at ${u} · ${S.forgeModels.length} model${S.forgeModels.length === 1 ? '' : 's'} (${S.forgeModels.map(modelLabel).join(', ')})`;
      if (!silent || S.modal === 'settings') renderModal();
      return true;
    } catch {}
  }
  if (!silent) { S.forgeStatus = '✗ Couldn\'t find it. Are Forge and the picture helper window running on your PC? On your phone, is Tailscale connected and the 8443 line pointing to 7861?'; renderModal(); }
  return false;
}
function forgeSettingsHTML() {
  const im = S.settings.image; const models = S.forgeModels || [];
  return `<p class="hint" style="color:var(--ink)">Pictures are painted by Stable Diffusion (Forge) running on your PC: free, no limits, no filter, and the most realistic option. See the README section "Realistic pictures on your PC" to install it.</p>
    <label class="f"><span>Forge address on this device</span><input type="text" id="forgeUrlIn" value="${esc(forgeUrl())}" placeholder="http://localhost:7861"></label>
    <p class="hint">On the PC: <code>http://localhost:7861</code> (the picture bridge). On your phone: your Tailscale address with <code>:8443</code> (e.g. <code>https://michael.tailfc0cb4.ts.net:8443</code>). <b>Find it</b> tries both.</p>
    <div class="row"><button class="btn sm gold" data-act="forgefind">Find it &amp; load models</button><button class="btn sm" data-act="enginerestart">Restart Forge</button></div>
    ${S.forgeStatus ? `<p class="hint">${esc(S.forgeStatus)}</p>` : ''}
    <p class="hint" id="engineStatus">${esc(S.engineStatus || '')}</p>
    <label class="f"><span>Restart token (printed in the picture helper window on the PC)</span><input type="text" id="bridgeTokenIn" value="${esc(LS.get('iq.bridgeToken', ''))}" placeholder="paste it once on this device" autocomplete="off"></label>
    <p class="hint"><b>Restart Forge</b> asks the picture helper to close Forge and start it again, then keeps checking until Forge answers ("✓ Back up after 42 s") — so it works from your phone too. Use it when the card stays bogged down: a fresh Forge gives all of the graphics memory back, where freeing it can leave some behind. Paste the token once on each device; it is not saved in the synced settings file.</p>
        ${(() => { const all = [...new Set([...models, picCheckpoint(), im.forgeModelSfw, im.forgeModelNsfw].filter(Boolean))];
      const opts = all.map(m => `<option value="${esc(m)}" ${picCheckpoint() === m ? 'selected' : ''}>${esc(checkpointLabel(m))}</option>`).join('');
      const nsfw = String(im.forgeModelNsfw || '').trim();
      const adultOpts = all.map(m => `<option value="${esc(m)}" ${nsfw === m ? 'selected' : ''}>${esc(checkpointLabel(m))}</option>`).join('');
      return `<label class="f"><span>Picture model — default for safe pictures</span><select data-bind="image.forgeCheckpoint">${all.length ? opts : '<option value="">Tap "Find it" to load models</option>'}</select></label>
      <label class="f"><span>Adult pictures use</span><select data-bind="image.forgeModelNsfw"><option value="" ${nsfw ? '' : 'selected'}>Same as the picture model (no reload)</option>${all.length ? adultOpts : ''}</select></label>
      <p class="hint">Any loaded checkpoint can be picked in either slot: Big Love XL and PornMaster Pro are both adult-capable, and RealVisXL Lightning does both too. A different adult checkpoint makes Forge reload the model when you switch between safe and explicit pictures, so “Same” is faster. The 4-step speed LoRA is applied automatically to Big Love XL and PornMaster Pro. A picture that involves a child or teen is always painted with adult content blocked, whatever is chosen here.</p>
      ${all.length ? `<details style="margin-top:6px"><summary class="hint" style="cursor:pointer">Show file names</summary><p class="hint">${all.map(m => `${esc(checkpointLabel(m))}: ${esc(m)}`).join('<br>')}</p></details>` : ''}`; })()}
    <label class="f"><span>Quality preset</span><select data-bind="image.forgePreset"><option value="auto" ${(im.forgePreset || 'auto') === 'auto' ? 'selected' : ''}>Auto: match each model</option>${Object.entries(FORGE_PRESETS).map(([k, v]) => `<option value="${k}" ${im.forgePreset === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    <p class="hint">Auto picks the right settings for each checkpoint: 6 steps, CFG 1.5, DPM++ SDE and Karras for Lightning and the 4-step LoRA builds (LCM and Exponential for Big Love XL); 25 steps, CFG 6 and DPM++ 2M for a standard SDXL build.</p>
    ${bindCheck('image.speedLora', 'Use the 4-step speed LoRA (DMD2) → 6 steps, CFG 1.5 instead of 25 steps, CFG 6. Switched on automatically for Big Love XL and PornMaster Pro; ignored for Lightning builds.')}
    <div class="sect" style="font-size:18px">Reference photos (keep the same face)</div>
    ${bindCheck('image.refPhotos', 'Use each character\'s reference photo when painting them, so their face stays the same')}
    ${slider('image.refWeight', 'How closely to follow the reference photo', 0.3, 1, 0.05, v => Math.round(v * 100) + '%')}
    <p class="hint">${esc(S.cnStatus || 'Not checked yet.')} <button class="link" data-act="cnfind">Check again</button></p>
    <p class="hint">Needs an IP-Adapter face model in Forge's ControlNet models folder (for SDXL, for example <code>ip-adapter-plus-face_sdxl_vit-h</code>), then restart Forge. Pick a reference by opening any picture of a character large and tapping "Use this picture as … reference". Without the model, pictures use the saved look only. Higher follows the face more closely but leaves less room for the pose you ask for.</p>
    ${bindCheck('image.driveSave', 'Save pictures to Google Drive (your phone and PC share them, and the phone can show them even when Forge isn\'t reachable)')}
    ${bindCheck('image.forgeShare', 'Pictures and the story AI share one graphics card (pictures wait for the GM\'s turn and free the story AI\'s memory first). Turn this OFF if Forge runs on its own second graphics card.')}
    ${bindCheck('ai.bump', 'Free VRAM automatically when a reply or a picture starts taking a long time')}
    <div class="row" style="margin:-2px 0 8px"><button class="btn sm ghost" data-act="vrambump">Free VRAM now</button></div>
    <p class="hint">The bump asks the picture helper to unload the story AI's loaded models and Forge's painting model from the graphics card, then carries on. It learns how long your model normally takes here and only fires once something runs about two and a half times longer than that (never before 45 seconds; two minutes for a model it hasn't timed yet), so a slow model on a normal day doesn't trigger it. It never interrupts a reply that is being written.${bumpAt ? ` Last freed ${esc(ago(bumpAt))}.` : ''}</p>
    ${helperNoteHTML()}
    ${bindInput('image.forgeNeg', 'Things to avoid (negative prompt)', { ph: FORGE_NEG.slice(0, 60) + '…', hint:'Leave empty for the built-in list, which steers away from cartoons and bad hands.' })}
    ${bindArea('image.look', 'Always add to the picture prompt', { ph: 'soft diffused lighting, clean natural skin texture, detailed photograph', hint: 'Added to every picture, on your PC and with the online services. Clear it to send prompts exactly as written.' })}
    ${bindArea('image.avoid', 'Always add to the negative prompt', { ph: 'film grain, noise, gritty texture…', hint: 'Kept out of every picture, alongside the list above.' })}
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="photostyle">Make ${cur() ? 'this adventure' : 'the default style'} photo-realistic</button></div>
    <p class="hint">Sets the art style to "${esc(PHOTO_STYLE)}". Pictures are saved on each device; the same scene repaints identically on another device.</p>`;
}

/* before a picture is painted: a small confirm so you can flag it NSFW up front. Flagged pictures stay
   out of the Gallery until you switch its NSFW filter on. */
/* the shared model chooser for pictures made from a prompt: '' = the usual model for this adventure.
   Hidden with online services, which pick their own model. */
function modelPickHTML(key, cur = '', label = 'Model for this picture', elId = 'model_' + key) {
  const s = S.settings.image;
  if (s.mode !== 'local') return '';
  const all = [...new Set([...(S.forgeModels || []), picCheckpoint(), s.forgeModelSfw, s.forgeModelNsfw].filter(Boolean))];
  const val = String(cur || '');
  const adult = String(s.forgeModelNsfw || '').trim();
  const short = m => checkpointLabel(m).split(' — ')[0];
  const usual = picCheckpoint() ? (adult && adult !== picCheckpoint()
    ? `Usual one (${short(picCheckpoint())} safe · ${short(adult)} adult)`
    : `Usual one (${short(picCheckpoint())})`) : 'Usual one';
  return `<label class="f"><span>${esc(label)}</span><select id="${elId}" data-pmodel="${key}"><option value="">${esc(usual)}</option>${all.map(m => `<option value="${esc(m)}" ${m === val ? 'selected' : ''}>${esc(checkpointLabel(m))}</option>`).join('')}</select></label>
    ${all.length ? '<p class="hint" style="margin-top:-4px">Safe and adult pictures use their own usual models; every loaded model is available here. If the picture involves a minor, the safe model is used whichever one you pick.</p>' : '<p class="hint">Tap "Find it" in Settings → Images to load the models from your PC.</p>'}`;
}

/* ask for the prompt (and which model) before painting: scene illustrations, portraits, persona photos */
function askPicPrompt(o, then) {
  const el = document.createElement('div');
  el.setAttribute('role', 'dialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.62);display:grid;place-items:center;padding:20px';
  el.innerHTML = `<div class="card" style="max-width:520px;width:100%;padding:18px;max-height:92vh;overflow:auto">
      <b style="font-size:18px">${esc(o.title || 'Paint a picture')}</b>
      <label class="f"><span>Prompt</span><textarea id="askPromptText" rows="${num(o.rows) || 4}">${esc(o.prompt || '')}</textarea></label>
      ${modelPickHTML('ask', o.model || '')}
      <p class="hint" id="askGuard" style="display:none;margin-top:-4px;color:var(--red)"></p>
      <label class="chk"><input type="checkbox" id="askNsfwFlag" ${o.nsfw ? 'checked' : ''}> <span>Mark it NSFW — gore, explicit, or anything you'd rather keep hidden</span></label>
      <div class="row" style="margin-top:12px;justify-content:flex-end;gap:8px"><button class="btn ghost sm" data-ask="no">Cancel</button><button class="btn gold sm" data-ask="yes">Paint it</button></div></div>`;
  /* the age guard always wins: as the prompt is typed, a blocked picture loses the model choice and says why */
  const guardWhy = () => {
    if (!o.guard) return '';
    try {
      const g = AGE.imageAllowed({ prompt: el.querySelector('#askPromptText')?.value || '', campaign: o.guard.campaign || null, subject: o.guard.subject || null });
      return g.allowed ? '' : (g.why || 'a minor or protected character');
    } catch { return ''; }
  };
  const syncGuard = () => {
    const why = guardWhy();
    const sel = el.querySelector('#model_ask');
    if (sel) { sel.disabled = !!why; if (why) sel.value = ''; }
    const note = el.querySelector('#askGuard');
    if (note) { note.style.display = why ? '' : 'none'; note.textContent = why ? `Safe model only: ${why}. The model choice is ignored.` : ''; }
    return why;
  };
  const done = ok => {
    const prompt = (el.querySelector('#askPromptText')?.value || '').replace(/\s+/g, ' ').trim().slice(0, 2800);
    const why = syncGuard();
    const model = why ? '' : (el.querySelector('#model_ask')?.value || '');
    const nsfw = !!el.querySelector('#askNsfwFlag')?.checked;
    el.remove(); document.removeEventListener('keydown', onKey);
    if (!ok) return;
    if (!prompt) return toast('Write what the picture should show.');
    if (why) toast(`Safe model used: ${why}. The model choice is ignored for this picture.`, 5000);
    then({ prompt, model, nsfw, blocked: !!why, why });
  };
  const onKey = e => { if (e.key === 'Escape') done(false); };
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-ask]')?.dataset.ask;
    if (a === 'yes') done(true); else if (a === 'no' || e.target === el) done(false);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
  syncGuard();   /* a prefilled prompt can already be blocked (a portrait of a minor, say) */
  el.querySelector('#askPromptText')?.addEventListener('input', syncGuard);
  setTimeout(() => el.querySelector('#askPromptText')?.focus(), 40);
}

function askPicNsfw(then, what = 'this picture', pre = false) {
  const el = document.createElement('div');
  el.setAttribute('role', 'dialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.62);display:grid;place-items:center;padding:20px';
  el.innerHTML = `<div class="card" style="max-width:440px;width:100%;padding:18px">
      <b style="font-size:18px">Paint ${esc(what)}?</b>
      <p class="hint" style="color:var(--ink);margin:8px 0 10px">You can flag it now: flagged pictures stay out of the Gallery until you show NSFW there.</p>
      <label class="chk"><input type="checkbox" id="picNsfwFlag" ${pre ? 'checked' : ''}> <span>Mark it NSFW — gore, explicit, or anything you'd rather keep hidden</span></label>
      <div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px"><button class="btn ghost sm" data-pic="no">Cancel</button><button class="btn gold sm" data-pic="yes">Paint it</button></div></div>`;
  const done = ok => {
    const flag = !!ok && !!el.querySelector('#picNsfwFlag')?.checked;
    el.remove(); document.removeEventListener('keydown', onKey); if (ok) then(flag);
  };
  const onKey = e => { if (e.key === 'Escape') done(false); };
  el.addEventListener('click', e => {
    const a = e.target.closest('[data-pic]')?.dataset.pic;
    if (a === 'yes') done(true); else if (a === 'no' || e.target === el) done(false);
  });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(el);
}

/* the store key a picture is painted under on this device: the same key imageUrl/forgeJob use */
function localKeyFor(img, c, subject = null, ref = null) {
  /* a picture keeps the key it was created with, even if a model or reference setting changes later */
  if (img?.k) return img.k;
  const s = S.settings.image;
  const style = ((c && c.artStyle) || s.style || '').trim();
  const prompt = (img.prompt + (style ? ', ' + style : '')).replace(/\s+/g, ' ').slice(0, 3600);
  const neg = String(img.neg || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  return forgeJob(prompt, img.seed || 1, c, neg, ref, subject, img.model).k;
}
/* What a picture's key is made from: the words, the seed, the negative and the model. */
const picSig = img => hashStr([img.prompt || '', img.seed || 1, img.neg || '', img.model || '', img.subj ? JSON.stringify(img.subj) : ''].join('|'));
/* The store key a picture is painted under, pinned on the picture itself the first time it is asked for, so
   every device and every later change of model or art style looks for the same file in Drive. The pin only
   lasts while the picture's own words, seed, negative and model stay the same: editing a prompt or re-rolling
   a seed clears it, which is what makes a new picture instead of handing back the old one. */
function picKey(img, c, subject = null, ref = null) {
  const sig = picSig(img);
  let wrote = false;
  if (img.k && img.ksig && img.ksig !== sig) { img.k = ''; delete img.kd; wrote = true; }   /* edited or re-rolled */
  if (!img.k) { img.k = localKeyFor(img, c, subject, ref); wrote = true; }
  else if (!img.ksig) { img.kd = true; wrote = true; }   /* a key from an older build: that picture was saved before */
  if (img.ksig !== sig) { img.ksig = sig; wrote = true; }
  picRemember(img.k, img);
  /* The pin is written down the moment it is made, so a reload after changing the model or the art style still
     looks for this picture instead of painting a new one. */
  if (wrote) {
    try {
      if (c && S.campaigns && S.campaigns[c.id] === c) touch(c); else if (typeof saveCampaigns === 'function') saveCampaigns();
      if (typeof savePals === 'function') savePals(false);
      if (typeof scheduleSync === 'function') scheduleSync();
    } catch {}
  }
  return img.k;
}
function imageUrl(img, c) {
  const s = S.settings.image;
  const style = ((c && c.artStyle) || s.style || '').trim();
  const prompt = (img.prompt + (style ? ', ' + style : '')).replace(/\s+/g, ' ').slice(0, 3600);
  const neg = String(img.neg || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  /* who this picture is of, when the app knows: a companion, the player, a party member or an NPC */
  const subject = img.subj && typeof subjChar === 'function' ? subjChar(img.subj) : null;
  const ref = s.refPhotos !== false && img.subj && typeof subjRef === 'function' ? subjRef(img.subj) : null;
  /* A picture's key is fixed the first time it is shown, and then kept on the picture itself (and so in the
     saved game). Every device, and every later change of model, steps or art style, looks for the same file in
     Drive instead of painting a second one. Editing this picture's prompt or re-rolling its seed clears the
     pin, so that really does make a new picture. */
  if (s.mode === 'local') picKey(img, c, subject, ref);
  /* the local painter adds the standing extra itself, so the picture store key stays tied to the picture's own prompt */
  if (s.mode === 'local') return localImageUrl(prompt, img.seed || 1, c, neg, ref, subject, img.model, img.k, img);
  /* online services take the standing additions in the request itself */
  const fullPrompt = img.prompt && picLook() ? `${prompt}, ${picLook()}`.slice(0, 2000) : prompt;
  const fullNeg = [neg, picAvoid()].filter(Boolean).join(', ').slice(0, 700);
  const [W, H] = SIZES[s.size] || SIZES.landscape; const seed = img.seed || 1; const p = encodeURIComponent(fullPrompt);
  if (s.mode === 'template' && s.template.trim()) return s.template.trim().replaceAll('{prompt}', p).replaceAll('{seed}', seed).replaceAll('{width}', W).replaceAll('{height}', H);
  const model = encodeURIComponent(s.polliModel || 'flux');
  const safe = (pickForgeModel(c, img.prompt, subject).safe ? '&safe=true' : '') + (fullNeg ? '&negative_prompt=' + encodeURIComponent(fullNeg) : '');
  if (s.polliKey.trim()) return `https://gen.pollinations.ai/image/${p}?model=${model}&width=${W}&height=${H}&seed=${seed}&nologo=true${safe}&key=${encodeURIComponent(s.polliKey.trim())}`;
  return `https://image.pollinations.ai/prompt/${p}?model=${model}&width=${W}&height=${H}&seed=${seed}&nologo=true${safe}`;
}
function sceneHTML(m, c) {
  if (!m.image || S.settings.image.mode === 'off') return '';
  const local = S.settings.image.mode === 'local';
  const shape = S.settings.image.size || 'portrait';
  const idle = local ? 'Painting on your PC… (usually 20 seconds to 2 minutes)' : 'Painting the scene…';
  return `<div class="scene sh-${shape}"><div class="ph"><div class="spin"></div><div class="forgenote" data-idle="${esc(idle)}">${esc(idle)}</div></div>
    <img ${local ? '' : 'loading="lazy"'} alt="${esc(m.image.prompt)}" src="${esc(imageUrl(m.image, c))}" onload="if(this.src.indexOf('data:image/svg')){this.classList.add('ld');this.previousElementSibling.style.display='none'}" onerror="imgFail(this)">
    <div class="sbtn"><button data-act="newimg" data-mid="${m.id}">New image</button></div></div>`;
}
window.imgFail = el => { const ph = el.previousElementSibling; if (!ph) return;
  const k = (el.getAttribute('src') || '').split('fail-')[1];
  const why = S.settings.image.mode === 'local' ? (LOCAL.fail[k] || 'Stable Diffusion on your PC didn\'t answer.') : 'The image didn\'t load (free image services allow about one image every 15 seconds without a key).';
  ph.style.display = ''; ph.innerHTML = `<div>${esc(why)}</div><button class="btn sm" data-act="retryimg">Try again</button>`; };
function illustrate(mid) {
  const c = cur(); const m = c?.messages.find(x => x.id === mid); if (!m) return;
  if (S.settings.image.mode === 'off') return toast('Images are turned off in Settings.');
  const def = m.image?.prompt || (m.text.replace(/["“”]/g, '').split(/\n+/)[0].slice(0, 300) + ', illustration of the scene, no text');
  askPicPrompt({ title: 'Illustrate this moment', prompt: def, model: m.image?.model || '', nsfw: !!m.image?.nsfw, rows: 5, guard: { campaign: c, subject: null } }, ({ prompt, model, nsfw }) => {
    m.image = { prompt, seed: d(999999), ...(model ? { model } : {}), ...(nsfw ? { nsfw: true } : {}) };
    touch(c); renderLog(); scheduleSync();
  });
}

/* =========================================================================
   Google Drive — one folder you choose; one subfolder per adventure
   ========================================================================= */
const qs = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const Drive = {
  token: null, exp: 0, files: {},
  init() { const t = LS.get('iq.drivetoken', null); if (t && t.exp > Date.now() + 60000) { this.token = t.token; this.exp = t.exp; } },
  valid() { return !!this.token && this.exp > Date.now() + 60000; },
  configured() { return !!S.settings.drive.clientId.trim() && !!folderIdFrom(S.settings.drive.folder); },
  root() { return folderIdFrom(S.settings.drive.folder); },
  loadGIS() { return new Promise((res, rej) => { if (window.google?.accounts?.oauth2) return res(); const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error('Could not load Google sign-in.')); document.head.appendChild(s); }); },
  async connect(interactive) {
    if (this.valid()) return this.token;
    const cid = S.settings.drive.clientId.trim();
    if (!cid) throw new Error('Add your Google OAuth Client ID in Settings → Google Drive.');
    if (!this.root()) throw new Error('Add your Drive folder link in Settings → Google Drive.');
    if (!/^https?:/.test(location.protocol)) throw new Error('Google Drive needs the app opened from a web address (https:// or http://localhost), not as a local file.');
    if (!interactive) throw new Error('Drive needs you to reconnect — tap Sync.');
    await this.loadGIS();
    return new Promise((res, rej) => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: cid, scope: 'https://www.googleapis.com/auth/drive',
        callback: r => { if (r.error) return rej(new Error(r.error_description || r.error)); this.token = r.access_token; this.exp = Date.now() + (num(r.expires_in) || 3600) * 1000; LS.set('iq.drivetoken', { token: this.token, exp: this.exp }); LS.set('iq.driveok', true); this.who(); if (typeof driveResume === 'function') driveResume(); res(this.token); },
        error_callback: e => rej(new Error(e?.type === 'popup_closed' ? 'Google sign-in was closed.' : (e?.message || 'Google sign-in failed — allow pop-ups for this site.')))
      });
      client.requestAccessToken({ prompt: LS.get('iq.driveok', false) ? '' : 'consent' });
    });
  },
  /* which Google account this session belongs to, so a permissions error can name it */
  async who() {
    if (!this.valid()) return S.driveAs || '';
    try {
      const r = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(this.token));
      if (!r.ok) return S.driveAs || '';
      const j = await r.json(); if (j.email) S.driveAs = j.email;
      return S.driveAs || '';
    } catch { return S.driveAs || ''; }
  },
  disconnect() { try { if (this.token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(this.token, () => {}); } catch {} this.token = null; this.exp = 0; this.files = {}; localStorage.removeItem('iq.drivetoken'); localStorage.removeItem('iq.driveok'); },
  async api(url, opts = {}) {
    const r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + this.token } });
    if (r.status === 401) { this.token = null; localStorage.removeItem('iq.drivetoken'); throw new Error('Drive session expired — tap Sync to reconnect.'); }
    if (r.status === 404) throw new Error('Drive folder not found — check the folder link in Settings and that it belongs to the account you signed in with.');
    if (r.status === 403) {
      let t = ''; try { t = await r.text(); } catch {}
      let reason = ''; try { reason = JSON.parse(t)?.error?.errors?.[0]?.reason || ''; } catch {}
      const denied = /insufficientPermissions|forbidden|notAuthorized|appNotAuthorized/i.test(reason + ' ' + t);
      const hint = denied ? ' Google will not let this account edit that item: the folder, or a file inside it, probably belongs to another Google account, or was shared with you as Viewer instead of Editor.' : '';
      const who = S.driveAs ? ` Signed in as ${S.driveAs}.` : '';
      throw new Error(`Drive refused that change (403${reason ? ' ' + reason : ''}).${hint}${who} Sign in with the folder's owner, or paste a link to a folder you own, then tap Sync.`);
    }
    if (!r.ok) { let t = ''; try { t = await r.text(); } catch {} throw new Error(`Drive error ${r.status}: ${t.slice(0, 200)}`); }
    return r;
  },
  async list(q) {
    let out = [], pageToken = '';
    do {
      const p = new URLSearchParams({ q, fields:'nextPageToken,files(id,name,mimeType,appProperties,modifiedTime,parents,hasThumbnail)', pageSize:'200', supportsAllDrives:'true', includeItemsFromAllDrives:'true' });
      if (pageToken) p.set('pageToken', pageToken);
      const j = await (await this.api('https://www.googleapis.com/drive/v3/files?' + p)).json();
      out = out.concat(j.files || []); pageToken = j.nextPageToken || '';
    } while (pageToken);
    return out;
  },
  async createFolder(name, parent, appProperties) {
    const r = await this.api('https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true', { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents:[parent], appProperties }) });
    const id = (await r.json()).id; this.files[parent + '/' + name] = id; return id;
  },
  /* find a folder by name, or make it */
  async folder(parent, name, appProperties) {
    const key = 'dir:' + parent + '/' + name; if (this.files[key]) return this.files[key];
    const f = await this.list(`name='${qs(name)}' and '${parent}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`);
    return (this.files[key] = f[0]?.id || await this.createFolder(name, parent, appProperties));
  },
  /* move a file or folder to a new parent (used to tidy old saves into Games) */
  async move(id, to, from) {
    const p = new URLSearchParams({ addParents: to, removeParents: from, supportsAllDrives:'true', fields:'id,parents' });
    await this.api(`https://www.googleapis.com/drive/v3/files/${id}?` + p, { method:'PATCH' });
  },
  async patch(id, meta) { await this.api(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify(meta) }); },
  async fileId(parent, name) {
    const key = parent + '/' + name; if (this.files[key]) return this.files[key];
    const f = await this.list(`name='${qs(name)}' and '${parent}' in parents and trashed=false`);
    return (this.files[key] = f[0]?.id || null);
  },
  async put(parent, name, content, mime) {
    const id = await this.fileId(parent, name);
    if (id) { await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type': mime }, body: content }); return id; }
    const b = 'iq_' + uid();
    const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents:[parent], mimeType: mime })}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n${content}\r\n--${b}--`;
    const r = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true', { method:'POST', headers:{ 'Content-Type':'multipart/related; boundary=' + b }, body });
    return (this.files[parent + '/' + name] = (await r.json()).id);
  },
  /* write a file from binary (a picture), creating it or replacing it */
  async putFile(parent, name, blob, mime) {
    /* Sealed bytes are not an image any more. If Drive is told otherwise it keeps the preview it
       rendered while the file was plain, and serves that picture to anyone the folder is shared with. */
    const opaque = await sealedBlobIs(blob);
    if (opaque) mime = OPAQUE_MIME;
    const id = await this.fileId(parent, name);
    if (id) {
      await this.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type': mime }, body: blob });
      if (opaque) await hideDrivePreview(id);
      return id;
    }
    const b = 'iq_' + uid(); const meta = JSON.stringify({ name, parents:[parent], mimeType: mime });
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${mime}\r\n\r\n`, blob, `\r\n--${b}--`]);
    const r = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true', { method:'POST', headers:{ 'Content-Type':'multipart/related; boundary=' + b }, body });
    return (this.files[parent + '/' + name] = (await r.json()).id);
  },
  /* a brand-new file, even if one of that name already exists: a new id is the only way to be sure
     Drive has no preview cached for it */
  async createOpaque(parent, name, blob) {
    const b = 'iq_' + uid();
    const meta = JSON.stringify({ name, parents:[parent], mimeType: OPAQUE_MIME });
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${OPAQUE_MIME}\r\n\r\n`, blob, `\r\n--${b}--`]);
    const r = await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true', { method:'POST', headers:{ 'Content-Type':'multipart/related; boundary=' + b }, body });
    return (await r.json()).id;
  },
  async getJSON(id) { const r = await this.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`); try { return await r.json(); } catch { return null; } },
  async getText(id) { const r = await this.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`); return r.text(); }
};
/* Drive keeps a rendered preview of every file it believes is a picture, and serves it even after the
   bytes have been sealed. Marking a sealed file as opaque stops Drive treating it as an image at all. */
const OPAQUE_MIME = 'application/octet-stream';
async function hideDrivePreview(id) {
  try {
    await Drive.api(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mimeType: OPAQUE_MIME })
    });
    return true;
  } catch (e) { console.warn('Could not hide the Drive preview for', id, e); return false; }
}
/* ---------- pictures painted on the PC are kept in Drive → "Ironquill pictures", so every device shares them ---------- */
const DriveImg = {
  folder: null, index: null, loading: null, busy: false, sealing: false,
  ready() { return S.settings.image.driveSave !== false && Drive.configured() && Drive.valid(); },
  async ensure() {
    if (this.index) return;
    if (!this.loading) this.loading = (async () => {
      const root = Drive.root();
      const f = await Drive.list(`name='Ironquill pictures' and '${root}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`);
      this.folder = f[0]?.id || await Drive.createFolder('Ironquill pictures', root);
      const files = await Drive.list(`'${this.folder}' in parents and trashed=false`);
      const idx = {}; for (const x of files) idx[String(x.name).replace(/\.jpg$/i, '')] = x.id; this.index = idx;
    })().catch(e => { this.loading = null; throw e; });
    await this.loading;
  },
  async get(k) {
    if (!this.ready()) return null;
    try {
      await this.ensure();
      let id = this.index[k];
      if (!id) { await this.scanPhotos(); id = this.index[k]; }   /* not in the old shared folder: look in the games' and companions' own Photos folders */
      if (!id) return null;
      const r = await Drive.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`); const b = await r.blob(); if (!b.size) return null;
      const plain = !(await sealedBlobIs(b));
      const out = await Sealed.openBlob(b);
      if (out && plain && Sealed.ready()) this.reseal(id, b);   /* pictures saved before sealing become sealed when first opened */
      return out;
    }
    catch (e) { console.warn('Drive picture read failed', e); return null; }
  },
  /* is this picture already in Drive? (a sealed one cannot be opened here until the vault is unlocked) */
  async has(k) {
    if (!this.ready()) return false;
    try { await this.ensure(); if (this.index[k]) return true; await this.scanPhotos(); return !!this.index[k]; } catch { return false; }
  },
  /* the folder for one companion (Companions/<name>), found by its hidden iqPal tag */
  async companionFolder(palId) {
    this.palDirs = this.palDirs || {};
    if (Object.prototype.hasOwnProperty.call(this.palDirs, palId)) return this.palDirs[palId];
    const root = Drive.root();
    const comps = (await Drive.list(`name='Companions' and '${root}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))[0];
    if (!comps) return null;
    const folders = await Drive.list(`'${comps.id}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`);
    const id = (folders.find(f => f.appProperties?.iqPal === palId) || {}).id || null;
    if (id) this.palDirs[palId] = id;   /* a folder made later by sync is looked up again, not cached as missing */
    return id;
  },
  /* a companion portrait or one chat photo, by its stable file name. This is the fallback for pictures
     written before the hash-key lookup existed, or when this device computes a different key. */
  async getCompanionFile(palId, name) {
    if (!this.ready()) return null;
    try {
      const dir = await this.companionFolder(palId); if (!dir) return null;
      const id = await Drive.fileId(dir, name); if (!id) return null;
      const r = await Drive.api(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`);
      const b = await r.blob(); return b.size ? await Sealed.openBlob(b) : null;
    } catch (e) { return null; }
  },
  /* the one folder every game's pictures live in: <game folder>/Photos */
  async photosOf(parent, key) {
    this.dirs = this.dirs || {}; if (this.dirs[key]) return this.dirs[key];
    return (this.dirs[key] = await Drive.folder(parent, 'Photos'));
  },
  /* one slow pass over the Pictures folders of every game and companion, only when a picture isn't found */
  async scanPhotos() {
    if (this.scanned) return; if (this.scanning) return this.scanning;
    this.scanning = (async () => {
      const root = Drive.root();
      const add = list => { for (const x of list) this.index[String(x.name).replace(/\.jpg$/i, '')] = x.id; };
      const games = await Drive.folder(root, 'Games', { iqGames: '1' });
      for (const g of await Drive.list(`'${games}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`)) {
        if (!g.appProperties?.iqCampaign) continue;
        const p = (await Drive.list(`name='Photos' and '${g.id}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))[0];
        if (p) add(await Drive.list(`'${p.id}' in parents and trashed=false`));
      }
      const comps = (await Drive.list(`name='Companions' and '${root}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))[0];
      if (comps) for (const pal of await Drive.list(`'${comps.id}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`)) {
        const p = (await Drive.list(`name='Photos' and '${pal.id}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))[0];
        if (p) add(await Drive.list(`'${p.id}' in parents and trashed=false`));
        /* pictures saved straight into the companion folder by an older version */
        add((await Drive.list(`'${pal.id}' in parents and trashed=false`)).filter(x => /\.jpg$/i.test(x.name)));
      }
      this.scanned = true;
    })().catch(e => console.warn('Picture folders', e)).finally(() => { this.scanning = null; });
    return this.scanning;
  },
  async upload(k, blob, ctx) {
    await this.ensure(); if (this.index[k]) return;
    let dir = this.folder;
    if (ctx && ctx.folder) { try { dir = await this.photosOf(ctx.folder, 'camp:' + (ctx.id || ctx.folder)); } catch (e) { console.warn('Game Photos folder', e); } }
    const body = await Sealed.blobFor(blob);
    this.index[k] = await Drive.putFile(dir, k + '.jpg', body, body.type || 'image/jpeg');
  },
  /* replace a plain picture with its sealed bytes, keeping the same file id and name */
  async reseal(id, blob) {
    try {
      const body = await Sealed.blobFor(blob); if (body === blob) return;
      await Drive.api(`https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media&supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type': body.type || 'application/octet-stream' }, body });
    } catch (e) { console.warn('Picture could not be sealed', e); }
  },
  /* One-time sweep: seal every picture already in Drive, in place. Covers the shared "Ironquill pictures"
     folder, each game's Photos, companion portraits and Photos, and persona portraits. Returns counts so
     the settings can say exactly what happened. */
  async sealAll(progress) {
    if (this.sealing) return null;
    if (!Drive.configured() || !Drive.valid()) throw new Error('Connect Google Drive first.');
    if (!Sealed.ready() && Vault.get()) { try { await Vault.pull({ quiet: true }); } catch {} }
    if (!Sealed.ready()) throw new Error('Unlock the vault first — pictures are sealed with its key.');
    this.sealing = true;
    const say = t => { try { progress && progress(t); } catch {} };
    const files = new Map();
    const add = list => arr(list).forEach(f => {
      if (f && f.id && f.mimeType !== FOLDER_MIME && /\.(jpe?g|png|webp|gif)$/i.test(String(f.name || ''))) files.set(f.id, f);
    });
    const child = async (parent, name) => (await Drive.list(`name='${qs(name)}' and '${parent}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))[0] || null;
    try {
      await this.ensure();
      add(await Drive.list(`'${this.folder}' in parents and trashed=false`));
      const root = Drive.root();
      const games = await Drive.folder(root, 'Games', { iqGames: '1' });
      for (const g of await Drive.list(`'${games}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`)) {
        const p = await child(g.id, 'Photos'); if (p) add(await Drive.list(`'${p.id}' in parents and trashed=false`));
      }
      for (const top of ['Companions', 'Personas']) {
        const box = await child(root, top); if (!box) continue;
        for (const item of await Drive.list(`'${box.id}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`)) {
          add(await Drive.list(`'${item.id}' in parents and trashed=false`));
          const p = await child(item.id, 'Photos'); if (p) add(await Drive.list(`'${p.id}' in parents and trashed=false`));
        }
      }
      const list = [...files.values()]; const total = list.length;
      let i = 0, sealed = 0, already = 0, rebuilt = 0; const failed = [];
      for (const f of list) {
        i++; say(`Checking picture ${i} of ${total}…`);
        try {
          const r = await Drive.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`);
          const b = await r.blob(); if (!b.size) throw new Error('empty file');
          const wasSealed = await sealedBlobIs(b);
          let body = b;
          if (wasSealed) {
            if (!(await Sealed.openBlob(b))) throw new Error('sealed with a key this vault does not hold');
            already++;
          } else {
            body = await Sealed.blobFor(b);
            sealed++; say(`Sealed ${sealed + already} of ${total}: ${f.name}`);
          }
          /* Drive keeps a preview per file id and will not drop one on request, and hasThumbnail is not
             a reliable way to find the survivors. So every sealed picture gets a fresh id here (the old
             file goes to the bin): with no preview possible for a new id, none can be left behind.
             The bytes just read are uploaded once, straight to the new file — nothing is written back to
             the old one, and nothing is downloaded twice. */
          if (await this.rebuildOne(f, body)) { rebuilt++; say(`Re-created ${rebuilt} of ${total} with a new file id…`); }
          else {
            /* the new copy could not be made: keep the old file as safe as it can be instead */
            if (!wasSealed) await Drive.api(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media&supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type': body.type || OPAQUE_MIME }, body });
            await hideDrivePreview(f.id);
          }
        } catch (e) { failed.push(`${f.name}: ${e.message || e}`); console.warn('Picture seal failed', f.name, e); }
      }
      const msg = `Checked ${total} picture${total === 1 ? '' : 's'}: ${sealed} newly sealed, ${already} already sealed${rebuilt ? `, ${rebuilt} re-created` : ''}${failed.length ? `, ${failed.length} failed` : ''}. Every sealed picture has a new file id, so Drive has no preview to show; the old copies are in Drive's bin.`;
      return { total, sealed, already, rebuilt, failed, msg };
    } finally { this.sealing = false; }
  },
  /* sealed bytes -> a new Drive file with a new id, old file into the bin. Ciphertext is copied as-is:
     nothing is decrypted, and the picture key stays the same. `known` is the blob the sweep already
     read, so a file is never downloaded twice. */
  async rebuildOne(f, known = null) {
    try {
      const parent = arr(f.parents)[0] || this.folder;
      let blob = known;
      if (!blob) { const r = await Drive.api(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`); blob = await r.blob(); }
      if (!blob.size || !(await sealedBlobIs(blob))) return false;   /* never re-upload anything readable */
      const id = await Drive.createOpaque(parent, String(f.name), blob);
      Drive.files[parent + '/' + f.name] = id;   /* the name now belongs to the new file, not the binned one */
      await Drive.api(`https://www.googleapis.com/drive/v3/files/${f.id}?supportsAllDrives=true`, { method:'PATCH', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ trashed: true }) });
      const k = String(f.name || '').replace(/\.jpg$/i, '');
      if (this.index) this.index[k] = id;
      return true;
    } catch (e) { console.warn('Could not re-create picture', f.name, e); return false; }
  },
  /* remember what still needs uploading (the picture itself waits in this device's storage) */
  pending() { return arr(LS.get('iq.imgPending', [])); },
  queue(k, ctx) {
    const p = this.pending();
    const same = x => (typeof x === 'string' ? x : x.k) === k && (!ctx?.folder || (typeof x === 'object' && x.ctx?.folder === ctx.folder));
    if (!p.some(same)) { p.push(ctx && ctx.folder ? { k, ctx: { id: ctx.id, folder: ctx.folder, title: ctx.title } } : k); LS.set('iq.imgPending', p.slice(-500)); }
    this.flush();
  },
  async flush() {
    if (this.busy || !this.ready() || !this.pending().length) return; this.busy = true;
    try {
      for (const item of this.pending()) {
        const k = typeof item === 'string' ? item : item.k; const ctx = typeof item === 'string' ? null : item.ctx;
        const blob = await IDB.get(k);
        if (blob) { try { await this.upload(k, blob, ctx); const sp = PIC_SPECS.get(k); if (sp) sp.kd = true; await IDB.dropLegacy(k); } catch (e) { console.warn('Drive picture upload failed', e); break; } }
        LS.set('iq.imgPending', this.pending().filter(x => x !== item));
      }
    } finally { this.busy = false; }
  }
};
/* Any file in the Ironquill folder whose name starts with "ironquill-keys" (.json, .txt, .env)
   or a Google Doc named that way is read as a keys file. */
async function pullKeysFromDrive(root) {
  const files = (await Drive.list(`'${root}' in parents and trashed=false and name contains 'ironquill-keys'`))
    .filter(f => f.mimeType !== FOLDER_MIME).sort((a, b) => String(b.modifiedTime).localeCompare(String(a.modifiedTime)));
  const seen = LS.get('iq.keysSeen', {}); let added = 0;
  for (const f of files) {
    if (seen[f.id] === f.modifiedTime) continue;
    const text = f.mimeType === 'application/vnd.google-apps.document'
      ? await (await Drive.api(`https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/plain`)).text()
      : await Drive.getText(f.id);
    added += (await importKeys(text, { quiet: true })).length;
    seen[f.id] = f.modifiedTime;
  }
  LS.set('iq.keysSeen', seen);
  if (added) toast(`Loaded ${added} AI key${added > 1 ? 's' : ''} from your Drive folder.`, 4500);
}
/* the keys always leave this device sealed: see js/vault.js */
async function saveKeysToDrive() { await Vault.push(); }
/* one-time picture sweep from Settings → Google Drive */
async function sealPicturesFromUI() {
  if (DriveImg.sealing) return toast('Pictures are already being sealed.');
  if (!Drive.valid()) return toast('Connect Google Drive first, then run this.');
  if (!Sealed.ready() && Vault.get()) { try { await Vault.pull({ quiet: true }); } catch {} }
  if (!Sealed.ready()) { toast('Unlock the vault first: type its passphrase and tap Unlock & load keys.', 7000); $('#vaultPass')?.focus(); return; }
  if (!confirm('Encrypt every picture already in Drive?\n\nScene images, game Photos, companion portraits and chat photos are sealed, then each one is copied to a NEW file and the old file is moved to Drive\'s bin. That is what clears the previews Google already made.\n\nThe old copies stay in the bin for about 30 days, then Google deletes them. Other devices will need the vault passphrase to view the pictures, and older versions of the app will no longer show them.')) return;
  S.picSealStatus = 'Looking through your Drive picture folders…'; renderModal();
  try {
    const r = await DriveImg.sealAll(t => { S.picSealStatus = t; const el = $('#picSealStatus'); if (el) el.textContent = t; });
    S.picSealStatus = r.msg + (r.failed.length ? ' Failed: ' + r.failed.slice(0, 4).join(' · ') + (r.failed.length > 4 ? ' …' : '') : '');
    renderModal();
    toast(r.failed.length ? `Sealed ${r.sealed}; ${r.failed.length} picture${r.failed.length > 1 ? 's' : ''} could not be sealed.` : `Pictures sealed: ${r.sealed} new, ${r.already} already sealed.`, 9000);
  } catch (e) {
    S.picSealStatus = 'Stopped: ' + (e.message || e); renderModal();
    toast('Could not seal pictures: ' + (e.message || e), 8000);
  }
}

const safeName = s => String(s || 'Adventure').replace(/[\\/:*?"<>|#%]/g, '').trim().slice(0, 80) || 'Adventure';
function characterMD(c) {
  const ch = c.character; const tl = t => `- **${t.name}** [${t.tier}, ${t.polarity === '-' ? '−' : '+'}${TV[t.tier]}]${t.trigger ? ` — ${t.trigger}` : ''}${t.effects?.length ? `\n  - ${t.effects.join('\n  - ')}` : ''}`;
  return [`# ${ch.name}`, ch.storyRole ? `*${ch.storyRole}*` : '', '',
    `**Level** ${ch.level} · **HP** ${ch.hp}/${ch.maxHp} · **EP** ${ch.ep} · **TP** ${ch.tp} · **Gold** ${ch.gold}`, '',
    '## Stats', '| ' + STATS.map(SN).join(' | ') + ' |', '|' + STATS.map(() => ' --- ').join('|') + '|', '| ' + STATS.map(k => `${ch.stats[k]} (${fmt(mod(ch.stats[k]))})`).join(' | ') + ' |', '',
    '## Positive traits', ...(ch.traits.filter(t => t.polarity === '+').map(tl)), '',
    '## Negative traits', ...(ch.traits.filter(t => t.polarity === '-').map(tl)), '',
    ch.injuries.length ? '## Injuries\n' + ch.injuries.map(i => `- ${i.name}: ${i.effect}`).join('\n') + '\n' : '',
    '## Gear', ...ch.gear.map(g => `- ${g.name}${g.tier ? ` [${g.tier}]` : ''}${g.desc ? ` — ${g.desc}` : ''}`), '',
    ch.signatures.length ? '## Signatures\n' + ch.signatures.map(s => `- ${s.name}${s.desc ? ` — ${s.desc}` : ''}`).join('\n') + '\n' : '',
    '## Appearance', lookOf(ch) || '—', '', '## Backstory', ch.backstory || '—'].join('\n');
}
function storyMD(c) {
  const lines = [`# ${c.title}`, '', `*${c.genre || ''}*`, '', c.premise, '', '---', ''];
  for (const m of c.messages) {
    if (m.hidden || m.role === 'err' || m.streaming || m.warn) continue;
    if (m.role === 'gm') lines.push(stripSpeakerTags(m.text), '');
    else if (m.role === 'player') lines.push(`> **${c.character.name}:** ${m.text}`, '');
    else if (m.role === 'roll') lines.push(`*🎲 ${m.text}*`, '');
    else if (m.role === 'sys') lines.push(`**${m.text}**`, '');
  }
  if (c.summary) lines.push('---', '## Story so far (summary)', c.summary);
  return lines.join('\n');
}
/* Settings without secrets (keys travel only in the keys file) */
function publicSettings() { const s = deep(S.settings); delete s.ai; s.image.polliKey = ''; return s; }
function exportData() { return { app: APP, version: 2, savedAt: Date.now(), settings: publicSettings(), campaigns: S.campaigns, deleted: S.deleted }; }
function mergeSettings(rs) {
  if (!rs || (rs.updatedAt || 0) <= (S.settings.updatedAt || 0)) return false;
  const keep = { ai: S.settings.ai, polliKey: S.settings.image.polliKey, clientId: S.settings.drive.clientId, folder: S.settings.drive.folder };
  S.settings = mergeDefaults({ ...rs, ai: keep.ai }, DEFAULT_SETTINGS);
  S.settings.image.polliKey = keep.polliKey;
  S.settings.drive.clientId = keep.clientId || S.settings.drive.clientId; S.settings.drive.folder = keep.folder;
  saveSettings(false); return true;
}
function mergeIn(remote) {   /* backup files */
  if (!remote || typeof remote !== 'object') return 0;
  let changed = 0; const tomb = { ...S.deleted };
  for (const [id, t] of Object.entries(remote.deleted || {})) tomb[id] = Math.max(tomb[id] || 0, t);
  for (const [id, rc] of Object.entries(remote.campaigns || {})) {
    if (tomb[id] && tomb[id] >= (rc.updatedAt || 0)) continue;
    const lc = S.campaigns[id];
    if (!lc || (rc.updatedAt || 0) > (lc.updatedAt || 0)) { if (!(S.busy && id === S.activeId)) { S.campaigns[id] = migrate(rc); changed++; } }
  }
  for (const id of Object.keys(tomb)) if (S.campaigns[id] && (S.campaigns[id].updatedAt || 0) <= tomb[id]) { delete S.campaigns[id]; changed++; }
  S.deleted = tomb; if (mergeSettings(remote.settings)) changed++;
  saveCampaigns(); return changed;
}

async function syncNow(interactive) {
  if (S.syncing) { S.resync = true; return; }
  if (!Drive.configured()) { if (interactive) { toast('Add your Google Client ID and folder link first.'); openModal('settings', 'drive'); } return; }
  S.syncing = true; setSync('Syncing…'); Drive.who();
  try {
    await Drive.connect(interactive);
    const root = Drive.root();
    let changed = 0;
    /* A save in Drive that cannot be read must never be written over: this device's copy may well be
       the older one. Unreadable saves are remembered by folder id, held back, and the sync says so
       instead of looking finished. */
    const unreadable = new Map();
    const LOCKED = 'it is sealed, and this device has not unlocked the vault that holds the key';
    const readSave = async f => {
      const fid = await Drive.fileId(f.id, 'campaign.json');
      if (!fid) return { bad: 'there is no campaign.json in its folder' };
      let text;
      try { text = await Drive.getText(fid); } catch (e) { return { bad: e.message || 'campaign.json could not be read' }; }
      /* sealed saves (and plain ones from an older version) both arrive here */
      if (Sealed.is(text)) {
        if (!Sealed.ready()) { S.savesLocked = true; return { locked: true, bad: LOCKED }; }
        try { text = await Sealed.read(text); } catch { return { bad: 'campaign.json is sealed with a key this device does not have' }; }
      }
      let data = null; try { data = JSON.parse(text); } catch {}
      return data ? { data } : { bad: 'campaign.json is empty or not valid JSON' };
    };
    /* keys first: the encrypted vault if there is one, otherwise any old plaintext keys file */
    try { await Vault.pull({ quiet: !interactive }); if (!S.vaultFound) await pullKeysFromDrive(root); } catch (e) { console.warn('Keys', e); }
    /* 1. index: settings + deletions */
    const idxId = await Drive.fileId(root, INDEX_FILE);
    const idx = idxId ? await Drive.getJSON(idxId) : null;
    if (idx) { for (const [id, t] of Object.entries(idx.deleted || {})) S.deleted[id] = Math.max(S.deleted[id] || 0, t); if (mergeSettings(idx.settings)) changed++; }
    /* 2. adventure folders: every game lives in Games/<game name>, with its own Photos folder inside */
    const gamesRoot = await Drive.folder(root, 'Games', { iqGames: '1' });
    const looseFolders = await Drive.list(`'${root}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`);
    /* saves from before the Games folder are tidied into it once */
    for (const f of looseFolders) if (f.appProperties?.iqCampaign) { try { await Drive.move(f.id, gamesRoot, root); } catch (e) { console.warn('Could not move an old save into Games', f.name, e); } }
    const allFolders = (await Drive.list(`'${gamesRoot}' in parents and mimeType='${FOLDER_MIME}' and trashed=false`))
      .concat(looseFolders.filter(f => !f.appProperties?.iqCampaign && !['Games', 'Companions', 'Personas', 'Ironquill pictures'].includes(f.name)));
    /* adventure folders copied or uploaded from another Drive lose their hidden tag: find their campaign.json and tag them again */
    const seen = LS.get('iq.adoptSeen', {});
    for (const f of allFolders) {
      if (f.appProperties?.iqCampaign || seen[f.id]) continue;
      seen[f.id] = 1;
      try {
        const got = await readSave(f);
        if (got.data && got.data.id) { f.appProperties = { iqCampaign: got.data.id, iqUpdated: String(got.data.updatedAt || 0) }; await Drive.patch(f.id, { appProperties: f.appProperties }); }
        else if (got.bad && got.bad !== 'there is no campaign.json in its folder') { unreadable.set(f.id, { name: f.name, why: got.bad, locked: !!got.locked }); delete seen[f.id]; }   /* look again next sync */
      } catch (e) { console.warn('Could not read folder', f.name, e); unreadable.set(f.id, { name: f.name, why: e.message }); delete seen[f.id]; }
    }
    LS.set('iq.adoptSeen', seen);
    const folders = allFolders.filter(f => f.appProperties?.iqCampaign);
    const remote = {}; for (const f of folders) remote[f.appProperties.iqCampaign] = f;
    for (const [id, f] of Object.entries(remote)) {
      const rUpd = num(f.appProperties.iqUpdated);
      if (S.deleted[id] && S.deleted[id] >= rUpd) { await Drive.patch(f.id, { trashed: true }); delete remote[id]; continue; }
      const lc = S.campaigns[id];
      if ((!lc || rUpd > (lc.updatedAt || 0)) && !(S.busy && id === S.activeId)) {
        const got = await readSave(f);
        if (got.data && got.data.id === id) { S.campaigns[id] = migrate(got.data); changed++; }
        else {
          const why = got.data ? 'campaign.json names a different adventure' : got.bad;
          unreadable.set(f.id, { id, name: f.name, why, locked: !!got.locked });
          console.warn('Save in Drive could not be read —', f.name, '—', why);
        }
      }
    }
    /* remember where each game lives, so a picture painted later is filed in that game's Photos folder */
    for (const [id, f] of Object.entries(remote)) if (S.campaigns[id]) S.campaigns[id].driveFolder = f.id;
    for (const id of Object.keys(S.campaigns)) if (S.deleted[id] && S.deleted[id] >= (S.campaigns[id].updatedAt || 0)) { delete S.campaigns[id]; changed++; }
    /* 2b. Story Docs: pick up anything edited in Google Docs */
    let docs = {};
    try { docs = await StoryDoc.listAll(); changed += await StoryDoc.pullEdits(docs, id => remote[id]?.id); } catch (e) { console.warn('Story Docs', e); }
    saveCampaigns();
    /* 3. push local adventures that are newer — but never over a save in Drive this device cannot read */
    for (const c of Object.values(S.campaigns)) {
      const f = remote[c.id]; const rUpd = num(f?.appProperties?.iqUpdated);
      if (!Sealed.ready() && S.savesLocked) continue;   /* the folder is sealed: never add a readable save to it */
      if (f && rUpd >= (c.updatedAt || 0)) { if (!docs[f.id]) try { await StoryDoc.write(c, f.id, null); saveCampaigns(); } catch (e) { console.warn('Story Doc', e); } continue; }
      /* about to replace the save in Drive, so read it first: this device's copy may be the older one */
      if (f && !unreadable.has(f.id)) {
        const got = await readSave(f);
        if (!got.data) unreadable.set(f.id, { id: c.id, name: f.name, why: got.bad, locked: !!got.locked });
        else if (got.data.id !== c.id) unreadable.set(f.id, { id: c.id, name: f.name, why: 'campaign.json names a different adventure' });
      }
      if (f && unreadable.has(f.id)) continue;   /* the save in Drive stays exactly as it is */
      const name = safeName(c.title);
      let folderId = f?.id;
      if (!folderId) folderId = await Drive.createFolder(name, gamesRoot, { iqCampaign: c.id, iqUpdated: String(c.updatedAt || 0) });
      if (c.driveFolder !== folderId) { c.driveFolder = folderId; }   /* so a picture painted now lands in this game's own Photos folder */
      try { await StoryDoc.write(c, folderId, docs[folderId] || (c.storyDoc?.folder === folderId ? c.storyDoc : null)); } catch (e) { console.warn('Story Doc', e); }
      await Drive.put(folderId, 'campaign.json', await Sealed.file('campaign.json', JSON.stringify(c)), 'application/json');
      await Drive.put(folderId, 'Character Sheet.md', await Sealed.file('Character Sheet.md', characterMD(c)), 'application/json');
      await Drive.put(folderId, 'Story Log.md', await Sealed.file('Story Log.md', storyMD(c)), 'application/json');
      await Drive.patch(folderId, { name, appProperties: { iqCampaign: c.id, iqUpdated: String(c.updatedAt || 0) } });
    }
    saveCampaigns();
    /* 3b. companions and personas */
    try { changed += await syncPals(root); } catch (e) { console.warn('Companions sync', e); }
    if (S.palsLocked) unreadable.set('companions', { name: 'companions', why: LOCKED, locked: true });   /* sealed cards this device cannot open */
    /* 4. index */
    await Drive.put(root, INDEX_FILE, JSON.stringify({ app: APP, version: 2, savedAt: Date.now(), settings: publicSettings(), deleted: S.deleted }), 'application/json');
    const unread = [...unreadable.values()];
    const seenLocked = unread.filter(u => u.locked);
    if (seenLocked.length) S.savesLocked = true;
    if (unread.length) {
      const who = [...new Set(unread.map(u => (u.id && S.campaigns[u.id]?.title) || u.name))];
      const what = who.length === 1 ? `“${who[0]}”` : `${who.length} adventures`;
      if (seenLocked.length === unread.length) {
        setSync('Locked — the saves in Drive are sealed; unlock your vault to read them, and nothing was written over them');
        if (interactive) toast(`The saves in Drive are sealed with your vault key. Unlock the vault in Settings → Google Drive to read ${what} — nothing was written over them.`, 9000);
        else console.warn('Saves locked:', unread);
      } else {
        setSync(`Not synced — could not read the save for ${what} in Drive, so nothing was written over it`);
        const first = unread.find(u => !u.locked) || unread[0];
        const detail = `${first.why}. Your copy was kept, and the save in Drive was left untouched.`;
        if (interactive) toast(`Could not read the save for ${what} in Drive — ${detail}`, 9000); else console.warn('Saves not synced:', unread);
      }
    } else {
      S.savesLocked = false;
      setSync('Synced with Google Drive · ' + new Date().toLocaleTimeString([], { hour:'numeric', minute:'2-digit' }));
    }
    DriveImg.flush();
    if ((changed || S.view === 'setup') && !S.busy) rerender();
    if (interactive && !unread.length) toast(changed ? 'Synced — pulled newer saves from Drive.' : 'Synced with Google Drive.');
  } catch (e) { setSync('Not synced — ' + e.message); if (interactive) toast(e.message, 5000); }
  finally { S.syncing = false; if (S.resync) { S.resync = false; setTimeout(() => syncNow(false), 200); } }
}
/* After 20 quiet minutes, sync anyway: picks up what another device saved while this one sat idle.
   Any activity (pointer, typing, scrolling) pushes the 20 minutes back, so it only runs when you've stepped away. */
let idleTimer = null, idleMark = 0;
/* Settings → Google Drive: off, 5, 20 or 60 minutes */
const idleMinutes = () => Math.max(0, num(S.settings.drive.idleSync));
function armIdleSync() {
  clearTimeout(idleTimer); idleTimer = null; idleMark = Date.now();
  const m = idleMinutes(); if (!m) return;   /* off: nothing armed */
  idleTimer = setTimeout(idleTick, m * 60 * 1000);
}
function idleTick() {
  idleTimer = null;
  if (idleMinutes() && S.settings.drive.autoSync && Drive.configured() && Drive.valid() && !S.busy && !S.syncing) syncNow(false);
  armIdleSync();
}
function noteActivity() { if (idleMinutes() && Date.now() - idleMark > 30000) armIdleSync(); }
let syncTimer;
function scheduleSync() { if (!S.settings.drive.autoSync || !Drive.configured() || !Drive.valid()) return; clearTimeout(syncTimer); syncTimer = setTimeout(() => { syncTimer = null; if (!S.busy) syncNow(false); else scheduleSync(); }, 3000); }
function setSync(t) { S.syncStatus = t; const a = $('#syncline'); if (a) a.textContent = t; const b = $('#driveStatus'); if (b) b.textContent = t; }

/* =========================================================================
   Character builder
   ========================================================================= */
function newDraft(sc = SCENARIOS[0]) {
  return { scenario: sc.id, title: sc.title, genre: sc.genre, premise: sc.premise, tone: sc.tone, art: sc.art, rating: sc.rating || 'PG-13', magicCost: sc.magic || 'gm', gmNotes:'',
    worldPrompt:'', world: sc.world || '', secrets: sc.secrets || '', plan: sc.plan || '', roadmap: sc.roadmap || '', threats: (sc.threats || []).map(t => ({ ...t })), factions: (sc.factions || []).map(f => ({ ...f })),
    people: (sc.people || []).map(p => ({ ...p })), pinned: [...(sc.pinned || [])], cards: [], gmPreset:'storyteller', gmName:'', gmStyle:'',
    concept:'', name:'', sex:'', pronouns:'', storyRole:'', appearance:'', backstory:'', profile:{},
    stats: Object.fromEntries(STATS.map(k => [k, 8])), traits: [], gear: (sc.gear || []).map(normGear), signatures: [], tpToEp: 0, tpToStats: 0, gold: START_GOLD };
}
function draftBudget(D) {
  let pos = 0, neg = 0, gear = 0, sig = 0;
  for (const t of D.traits) { if (t.polarity === '-') neg += NEG_BUILD[t.tier]; else pos += POS_COST[t.tier]; }
  for (const g of D.gear) if (g.tier) gear += GEAR_COST[g.tier] || 0;
  for (const s of D.signatures) sig += clamp(num(s.cost) || 8, 8, 15);
  const conv = Math.max(0, num(D.tpToEp)) * 2;
  const extra = Math.max(0, num(D.tpToStats)); const statTP = extra * 2;
  return { pos, neg, gear, sig, conv, statTP, extra, cap: STAT_BUDGET + extra, left: START_TP + neg - pos - gear - sig - conv - statTP, points: statPoints(D.stats) };
}
const BUILDER_RULES = `You help a player build a character for IRONQUILL, a solo tabletop RPG run by an AI Game Master. Turn their concept into a complete, playable build that fits the setting.

RULES
- Six stats STR DEX CON INT WIS CHA, each 8-20, bought with 35 points. Cost of a score: 8=0 9=1 10=2 11=3 12=4 13=5 14=7 15=9 16=10 17=11 18=12 19=13 20=15. Spend 32-35 points; the total must not exceed 35.
- Traits are both skills and weaknesses, rated by tier: D (±1), C (±2), B (±3), A (±4), S (±5). Positive traits ("polarity":"+") cost Trait Points: D2 C4 B6 A8 S10. Negative traits ("polarity":"-") give TP back: D1 C3 B5 A7 S9. The budget is 10 TP plus whatever negatives give back; spend all but 0-3 TP.
- Each trait has a short name, a narrow trigger (exactly when it applies: "brewing potions", "spells that must be spoken aloud", "running or climbing"), and story effects: 1 at D or C, 2 at B or A, 3 at S. Positive effects are things the character can do ("brews in 2 days instead of 3"); negative effects are real restrictions ("can't sprint").
- Draw negatives from the concept and make them matter; never pointless filler.
- Gear: 3-6 ordinary items that fit, each with a one-line desc and "tier":"" (free). Add at most one special item with a tier (costs D1 C2 B3 A4 S5 TP) only if the concept clearly calls for it.
- story_role: a label that fits the world (a school house, rank, guild, post) — not a game class.
- backstory: two short paragraphs of character history ending with one unresolved hook. appearance: one vivid sentence.

Reply with ONLY this JSON:
{"name":"","gender":"male|female","story_role":"","appearance":"","backstory":"","stats":{"STR":10,"DEX":10,"CON":10,"INT":10,"WIS":10,"CHA":10},"traits":[{"name":"","polarity":"+","tier":"B","trigger":"","effects":[""]}],"gear":[{"name":"","desc":"","tier":""}]}`;

const WORLD_RULES = `You are a veteran tabletop RPG designer building the setting for a solo game run by an AI Game Master. Turn the player's short idea into a world that is rich, specific and ready to play tonight.
- If the idea names an existing fictional world (a book, film, show or game), set the adventure inside that world: use its real places, factions, rules and well-known characters, and keep its tone and lore. Place the player's story in a gap where an original character fits.
- Otherwise invent an original world. Make it feel lived-in: concrete names, smells, sounds, local customs, what things cost, what people fear.
QUALITY BAR
- Specific beats generic. Not "a dark forest" but "the Hushwood, where birds stopped singing three winters ago". Avoid stock clichés (chosen ones, ancient evil simply awakening, the dark lord) unless you give them a fresh twist.
- Everything connects: every secret involves at least one named person and one named place; factions want things that clash with each other; every key person wants something, hides something, and has a distinct way of talking.
- The opening premise drops the player into an immediate situation with stakes and a clear first problem in the first scene, not a long backstory. Describe the world and situation only: never decide what the player character does, thinks or feels.
- The roadmap escalates: each act raises the stakes and its beats name people, places and factions from this world.
FIELDS
- world: 10-16 short bullet lines ("- "): the starting place and 3-4 other key places (each with a sensory detail), factions or houses, how magic or technology works and what it costs, daily life, current tensions.
- secrets: 4-6 bullet lines of hidden truths the GM reveals only through play (a traitor, a hidden cause, a coming threat, a lie everyone believes).
- magic_cost: "free" where casters use magic freely (e.g. wizarding schools), "strain" where magic is costly or rare, "none" where the player has no magic.
- art_style: a short phrase for an illustrator matching the world's look.
- plan: 4-6 sentences of hidden campaign direction: likely twists, how the story will test the character, and a possible ending or two.
- roadmap: the plot in 4-6 acts, as text. A campaign runs from level 1 to 20 and each act owns a band of roughly 4-5 levels, so write enough acts to fill that arc and make the last one a real ending. Each act on its own line as "Act 1: Short title | the act's goal", followed by 3-4 beats, each on a line starting "- ". Beats are things that can happen in the world (discoveries, arrivals, reveals, dangers), never things the player character must decide or do.
- people: 5-7 key characters: {"name","text":"two sentences: who they are, what they want and what they hide, and how they talk","where","sex":"male|female","feel":"friendly|neutral|wary|hostile"}. Adults only. Include at least one ally, one rival and one who is not what they seem.
- threats: 2-3 dangers that advance over time if ignored, each with max 4-8 and what happens when it fills.
- factions: 3-5 groups with a one-line description of what they want.
Reply with ONLY this JSON:
{"title":"","genre":"","premise":"","tone":"","art_style":"","magic_cost":"free","world":"- ...","secrets":"- ...","plan":"","roadmap":"Act 1: ... | ...\n- ...","threats":[{"name":"","max":6,"effect":""}],"factions":[{"name":"","desc":""}],"people":[{"name":"","text":"","where":"","sex":"","feel":""}]}`;
/* a live timer on the Build button, so a long build visibly is still working */
function buildTimer() {
  clearInterval(buildTimer.t);
  buildTimer.t = setInterval(() => {
    const st = S.worlding || S.drafting || S.palBuilding; if (!st) return clearInterval(buildTimer.t);
    document.querySelectorAll('.buildsecs').forEach(el => { el.textContent = Math.round((Date.now() - st) / 1000) + 's'; });
  }, 1000);
}
async function worldWithAI() {
  const D = S.draft; if (!D || S.worlding) return;
  if (!textReady()) { toast('Set up your Story AI first.'); return openModal('settings', 'ai'); }
  if (!D.worldPrompt.trim()) { toast('Describe the world you want first.'); return $('[data-dpath="worldPrompt"]')?.focus(); }
  S.worlding = Date.now(); renderNew(true); buildTimer();
  try {
    const raw = await chat([{ role:'system', content: WORLD_RULES }, { role:'user', content: `PLAYER'S IDEA: ${D.worldPrompt}\n\nReturn the JSON.` }], { build:true, stream:false, maxTokens:4000, temperature:0.85, json:true });
    const j = tryJSON(stripThink(raw));
    if (!j || !(j.premise || j.world)) throw new Error('The AI\'s reply wasn\'t a usable world. Try again, or reword your idea.');
    const list = v => Array.isArray(v) ? v.map(x => '- ' + String(x).replace(/^[-*•]\s*/, '')).join('\n') : String(v || '');
    D.title = String(j.title || D.title || '').slice(0, 80); D.genre = String(j.genre || '').slice(0, 120);
    D.premise = String(j.premise || '').slice(0, 1500); D.tone = String(j.tone || '').slice(0, 120);
    D.art = String(j.art_style || j.artStyle || D.art || '').slice(0, 200);
    if (['free','strain','none'].includes(j.magic_cost)) D.magicCost = j.magic_cost;
    D.world = list(j.world).slice(0, 3000); D.secrets = list(j.secrets).slice(0, 1500);
    D.plan = String(j.plan || '').slice(0, 2000); D.threats = arr(j.threats).slice(0, 5); D.factions = arr(j.factions).slice(0, 8);
    D.roadmap = (Array.isArray(j.roadmap) ? j.roadmap.map(a => typeof a === 'string' ? a : `Act ${a.act || ''}: ${a.title || ''} | ${a.goal || ''}\n${arr(a.beats).map(b => '- ' + b).join('\n')}`).join('\n') : String(j.roadmap || '')).slice(0, 3000);
    if (arr(j.people).length) D.people = arr(j.people).slice(0, 8).filter(p => p?.name);
    D.scenario = 'custom';
    toast('World ready — read it over and change anything. GM secrets stay hidden unless you open them.', 5000);
  } catch (e) { toast(e.message, 6000); }
  finally { S.worlding = false; renderNew(true); }
}
async function draftWithAI(convert = false) {
  const D = S.draft; if (!D || S.drafting) return;
  if (!textReady()) { toast('Set up your Story AI first.'); return openModal('settings', 'ai'); }
  if (!D.concept.trim()) { toast(convert ? 'Paste your character into the box first.' : 'Describe your character first.'); return $('[data-dpath="concept"]')?.focus(); }
  S.drafting = Date.now(); renderNew(true); buildTimer();
  try {
    const raw = await chat([{ role:'system', content: BUILDER_RULES },
      { role:'user', content:`SETTING\nTitle: ${D.title}\nGenre: ${D.genre}\nPremise: ${D.premise}\nTone: ${D.tone}${D.world ? `\nWorld:\n${D.world}` : ''}\n\n${convert ? 'AN EXISTING CHARACTER TO CONVERT (keep everything it says: name, gender, role, looks, history, personality, abilities, items; turn abilities and flaws into traits and items into gear; only fill in what is missing and fit the numbers to the rules)' : 'PLAYER\'S CHARACTER CONCEPT'}\n${D.concept}${D.name ? `\nName: ${D.name}` : ''}\n\nReturn the JSON build.` }],
      { build:true, stream:false, maxTokens:3200, temperature:0.75, json:true });
    const j = tryJSON(stripThink(raw));
    if (!j || !j.stats) throw new Error('The AI\'s reply wasn\'t a usable build. Try again, or pick a larger model.');
    if ((convert || !D.name.trim()) && j.name) D.name = String(j.name).slice(0, 60);
    { const g = String(j.gender || j.sex || '').toLowerCase(); if ((convert || !D.sex) && /^(f|m)/.test(g)) D.sex = g[0] === 'f' ? 'female' : 'male'; }
    D.storyRole = String(j.story_role || j.storyRole || D.storyRole || '').slice(0, 60);
    { profSeed(D); const ap = String(j.appearance || profOf(D).appearance || '').slice(0, 500); if (ap) profOf(D).appearance = ap; profSync(D); }
    D.backstory = String(j.backstory || D.backstory || '').slice(0, 2000);
    for (const k of STATS) D.stats[k] = clamp(num(j.stats[k]) || 10, 8, 20);
    let guard = 0; while (statPoints(D.stats) > draftBudget(D).cap && guard++ < 60) { const k = STATS.reduce((a, b) => D.stats[a] >= D.stats[b] ? a : b); D.stats[k]--; }
    D.traits = arr(j.traits).map(t => normTrait(t)).filter(t => t.name !== 'Unnamed trait').slice(0, 12);
    const ag = arr(j.gear).map(normGear).filter(g => g.name !== 'Item');
    if (ag.length) D.gear = ag.slice(0, 8);
    toast(convert ? 'Your character is sorted into the sheet. Check it over.' : 'Draft ready — change anything you like.');
  } catch (e) { toast(e.message, 6000); }
  finally { S.drafting = false; renderNew(true); }
}

function createCampaign(s0 = false) {
  const D = S.draft; const b = draftBudget(D);
  if (!D.name.trim()) { toast('Give your character a name.'); return $('[data-dpath="name"]')?.focus(); }
  if (!D.premise.trim()) { toast('Add a premise so the GM knows the story.'); return $('[data-dpath="premise"]')?.focus(); }
  if (b.points > b.cap) return toast(`Stats use ${b.points} of ${b.cap} points — lower some scores, or buy more stat points with TP under Bank & convert.`);
  if (b.left < 0) return toast(`You're ${-b.left} TP over budget — drop a positive or add a negative.`);
  if (D.traits.some(t => !t.name.trim() || t.name === 'Unnamed trait')) return toast('Every trait needs a name.');
  const maxHp = Math.max(1, 10 + mod(D.stats.CON));
  const id = uid();
  const c = {
    id, rules: 2, title: D.title.trim() || D.name.trim() + '\'s Tale', genre: D.genre.trim(), premise: D.premise.trim(), tone: D.tone.trim(), rating: D.rating,
    artStyle: D.art.trim(), gmNotes: D.gmNotes.trim(), magicCost: D.magicCost, world: (D.world || '').trim(), secrets: (D.secrets || '').trim(),
    gm: { preset: D.gmPreset || 'storyteller', name: (D.gmName || '').trim() || 'The Narrator', style: (D.gmStyle || '').trim() }, pinned: [], saves: [], tableTalk: [],
    plan: (D.plan || '').trim(), roadmap: (D.roadmap || '').trim(), rmAct: 0, rmDone: [], threats: [], factions: [], phase: s0 ? 'session0' : 'play', session0: [], createdAt: Date.now(), updatedAt: Date.now(),
    character: { name: D.name.trim(), sex: D.sex || '', storyRole: D.storyRole.trim(), appearance: lookOf(D), backstory: D.backstory.trim(), profile: deep(D.profile || {}), ...(num(D.age) > 0 ? { age: num(D.age) } : {}),
      stats: { ...D.stats }, level: 1, hp: maxHp, maxHp, ep: Math.max(0, num(D.tpToEp)), tp: b.left, gold: num(D.gold),
      traits: D.traits.map(t => ({ ...t, source:'build' })), gear: D.gear.filter(g => g.name.trim()), signatures: D.signatures.filter(s => s.name.trim()), injuries: [], momentum: 0, strain: 0 },
    location:'', quests: [], memory: [], summary:'', summarizedUpTo: 0, pendingRoll: null, combat: false, levelPending: false,
    messages: [{ id: uid(), role:'player', hidden:true, t: Date.now(), text:'Begin the adventure. Open with a specific scene that shows where my character is, what is happening around them and who is present, using the world and their backstory, and introduces a hook. Describe ONLY the surroundings and other characters: my character does not move, speak, decide, think or feel anything in this scene. Stop at the moment I decide what to do. Include an image_prompt for this opening scene.' }]
  };
  c.mode = D.mode === 'companion' || D.mode === 'mp' ? D.mode : 'solo';
  if (c.mode === 'companion') {
    c.magicCost = 'gm'; c.style = COMP_STYLES[D.compStyle] ? D.compStyle : 'chat';
    c.messages[0].text = c.style === 'chat' ? 'Start our chat: send me a first message in character, the way you would text someone you know, short and natural. Mention something specific about your day or about us.' : 'Begin the story. Open with a specific scene that shows where I am, what is happening around me and who is present, bringing in my cast naturally. Show only what I perceive; I don\'t act or speak yet.';
  }
  if (c.mode === 'mp' && !S.addingPlayer) { c.players = [c.character]; c.activeP = 0; }
  if (S.addingPlayer && S.campaigns[S.addingPlayer]) {
    const t = S.campaigns[S.addingPlayer]; S.addingPlayer = null; relinkPlayers(t); syncPlayers(t);
    const nc = c.character; if (D.portrait) { nc.portrait = { ...D.portrait }; t.gallery = arr(t.gallery); t.gallery.unshift({ id: uid(), kind:'character', name: nc.name, prompt: D.portrait.prompt, seed: D.portrait.seed, day: worldOf(t).time.day, t: Date.now() }); }
    t.mode = 'mp'; t.players = arr(t.players).length ? t.players : [t.character]; t.players.push(nc); t.activeP = t.players.length - 1; t.character = nc;
    t.messages.push({ id: uid(), role:'sys', text:`${nc.name} joins the table.` });
    t.messages.push({ id: uid(), role:'player', hidden:true, t: Date.now(), text:`(A new player character joins the group: ${nc.name}${nc.storyRole ? ', ' + nc.storyRole : ''}. ${nc.appearance ? 'Looks: ' + nc.appearance + '. ' : ''}${nc.backstory || ''} Bring them into the current scene in a natural way. Describe only what they perceive; they don't act yet.)` });
    touch(t); saveCampaigns(); S.draft = null; openGame(t.id); gmTurn(); return;
  }
  if (S.replacing && S.campaigns[S.replacing]) {
    const old = S.campaigns[S.replacing]; S.replacing = null; worldOf(old);
    old.fallen = arr(old.fallen).concat([{ name: old.character.name, day: old.time.day }]);
    const was = old.character.name; old.character = c.character; if (D.portrait) { old.character.portrait = { ...D.portrait }; old.gallery = arr(old.gallery); old.gallery.unshift({ id: uid(), kind:'character', name: c.character.name, prompt: D.portrait.prompt, seed: D.portrait.seed, day: worldOf(old).time.day, t: Date.now() }); } old.deathPending = false; old.ended = false; old.pendingRoll = null; old.combat = false;
    old.messages.push({ id: uid(), role:'sys', text:`${was} is gone. ${c.character.name} enters the story.` });
    old.messages.push({ id: uid(), role:'player', hidden:true, t: Date.now(), text:`(${was} has died. The player now plays a new character, ${c.character.name}: ${c.character.storyRole || ''}. ${c.character.backstory || ''} Bring them into the story in a natural way, near where events stand. Describe only what they perceive; they do not act yet.)` });
    touch(old); saveCampaigns(); S.draft = null; openGame(old.id); gmTurn(); return;
  }
  worldOf(c); addThreats(c, D.threats); addFactions(c, D.factions);
  c.research = { topic: D.research?.topic || '', auto: true, sources: arr(D.research?.sources) };
  if (arr(D.pinned).length) c.pinned = [...new Set([...arr(c.pinned), ...D.pinned])];
  if (arr(D.people).length) { c.codex = arr(c.codex); upsertPeople(c, D.people.map(x => ({ ...x, madeBy: 'research' }))); }
  if (arr(D.cards).length) c.cards = D.cards.map(x => ({ ...x }));
  if (D.portrait) { c.character.portrait = { ...D.portrait }; c.gallery = [{ id: uid(), kind:'character', name: c.character.name, prompt: D.portrait.prompt, seed: D.portrait.seed, day: 1, t: Date.now() }]; }
  S.campaigns[id] = c; delete S.deleted[id]; saveCampaigns();
  ensureCover(c);   /* one cover for this game, fixed now and kept with the campaign */
  const cast = c.mode === 'companion' ? String(D.castText || '').split('\n').map(x => x.replace(/^\s*[-*•\d.)]+\s*/, '').trim()).filter(Boolean).slice(0, 8) : [];
  S.draft = null; openGame(id);
  if (autoPortraitsOn()) peopleOf(c).filter(e => e.madeBy === 'research').slice(0, 4).forEach(e => npcPortrait(c, e.name, true));
  if (cast.length) { S.busy = true; renderDock(); buildCast(c, cast).finally(() => { S.busy = false; renderGame(); if (s0) session0Say(''); else gmTurn(); }); return; }
  if (s0) session0Say(''); else gmTurn();
}
function deleteCampaign(id) {
  const c = S.campaigns[id]; if (!c) return;
  if (!confirm(`Delete "${c.title}"? This removes it from this device${Drive.configured() ? ' and moves its Drive folder to the trash on next sync' : ''}.`)) return;
  /* tombstone is never older than the copy being deleted, so a small clock difference between devices can't revive it */
  S.deleted[id] = Math.max(Date.now(), (c.updatedAt || 0) + 1);
  delete S.campaigns[id]; saveCampaigns(); renderLibrary();
  if (Drive.configured() && Drive.valid()) syncNow(false);
}

/* =========================================================================
   Level up
   ========================================================================= */
function openLevelUp() {
  const c = cur(); if (!c?.levelPending) return;
  S.lu = { orig: deep(c.character), ch: deep(c.character), hp: null, conv: 0, removed: [] };
  openModal('levelup');
}
function luCompute() {
  const L = S.lu, o = L.orig, ch = L.ch;
  let ep = 0; for (const k of STATS) for (let s = o.stats[k] + 1; s <= ch.stats[k]; s++) ep += epCostTo(s);
  let tp = 0;
  for (const t of ch.traits) { const ot = o.traits.find(x => x.id === t.id); if (!ot) tp += POS_COST[t.tier]; else if (t.polarity === '+' && t.tier !== ot.tier) tp += POS_COST[t.tier] - POS_COST[ot.tier]; }
  for (const id of L.removed) { const ot = o.traits.find(x => x.id === id); if (ot) tp += POS_COST[ot.tier]; }
  const epAvail = o.ep + 5 + L.conv, tpAvail = o.tp + 2 - 2 * L.conv;
  return { epSpent: ep, tpSpent: tp, epLeft: epAvail - ep, tpLeft: tpAvail - tp, epAvail, tpAvail };
}
function finishLevelUp() {
  const c = cur(); const L = S.lu; if (!c || !L) return;
  const b = luCompute();
  if (L.hp == null) return toast('Roll your HP first.');
  if (b.epLeft < 0 || b.tpLeft < 0) return toast('You\'ve spent more than you have.');
  const ch = L.ch;
  ch.traits = ch.traits.filter(t => !L.removed.includes(t.id));
  ch.ep = b.epLeft; ch.tp = b.tpLeft; ch.level = L.orig.level + 1; ch.maxHp = L.orig.maxHp + L.hp; ch.hp = Math.min(ch.maxHp, L.orig.hp + L.hp);
  c.character = ch; c.levelPending = false;
  c.messages.push({ id: uid(), role:'sys', text:`Level ${ch.level}! +${L.hp} max HP.` });
  const grew = [];
  for (const p of activeParty(c)) { const g = Math.max(1, d(8) + mod(p.stats.CON)); p.level += 1; p.maxHp += g; p.hp = Math.min(p.maxHp, p.hp + g); const k = STATS.slice().sort((a, b) => p.stats[b] - p.stats[a])[d(3) - 1]; p.stats[k] = Math.min(20, p.stats[k] + 1); grew.push(`${p.name} (+${g} HP, +1 ${k})`); }
  if (grew.length) c.messages.push({ id: uid(), role:'sys', text:'The party grows too: ' + grew.join(', ') + '.' });
  S.lu = null; touch(c); closeModal(); renderGame(); scheduleSync();
}

/* =========================================================================
   Rendering
   ========================================================================= */
const app = () => $('#app');
function rerender() { if (S.view === 'palchat') renderPalChat(); else if (S.view === 'paledit') renderPalEditor(); else if (S.view === 'game' && cur()) renderGame(); else if (S.view === 'new') renderNew(true); else if (S.view === 'setup') renderSetup(); else renderLibrary(); if (S.modal) renderModal(); }
function openGame(id) { relinkPlayers(S.campaigns[id]); S.activeId = id; S.view = 'game'; LS.set('iq.active', id); S.rollResult = null; S.invokeOpen = false; S.editing = null; if (S.recap && S.recap.id !== id) S.recap = null; renderGame(); makeRecap(S.campaigns[id], false); }


