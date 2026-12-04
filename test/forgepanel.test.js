'use strict';
/* Forge panel test — no Forge, no network.
   Loads the request builder behind the Forge tab from js/images.js and checks
   that the prompt, negative prompt, steps, CFG, sampler, shape and seed the
   player sets are exactly what /sdapi/v1/txt2img receives.

     node test/forgepanel.test.js
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js/images.js'), 'utf8');
const slice = (from, to) => {
  const a = src.indexOf(from); const b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('slice not found: ' + from);
  return src.slice(a, b);
};
const APP = [
  slice('const FORGE_PRESETS', 'const PHOTO_STYLE'),
  slice('function forgePresetKey', '/* A saved Lightning preset'),
  ';globalThis.__fp = { forgePaintBody, forgePanelDefault, forgeModelDefaults, forgeModelRev, forgeTuningMerge, forgeSamplerSplit, promptLibraryName, promptLibraryAdd, promptLibraryRemove };'
].join('\n');

const ctx = vm.createContext({
  console,
  S: { settings: { image: { look: 'soft light', avoid: 'modern cars', forgeNeg: '' } } },
  clamp: (n, a, b) => Math.max(a, Math.min(b, n)),
  arr: v => Array.isArray(v) ? v : (v == null ? [] : [v]),
  num: v => { const n = Number(v); return Number.isFinite(n) ? n : 0; },
  SAFE_NEG: 'nsfw, child, teen',
  d: n => 424242,
  picCheckpoint: () => 'PornMaster-Pro-SDXL-V8-VAE.safetensors'
});
vm.runInContext(APP, ctx, { filename: 'images.js' });
const { forgePaintBody, forgePanelDefault, forgeModelDefaults, forgeModelRev, forgeTuningMerge, forgeSamplerSplit, promptLibraryName, promptLibraryAdd, promptLibraryRemove } = ctx.__fp;

let pass = 0, fail = 0;
function is(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('PASS  ' + name); return; }
  fail++; console.log('FAIL  ' + name + '\n      got: ' + JSON.stringify(got) + '\n      want:' + JSON.stringify(want));
}
const cfg = over => ({ ...forgePanelDefault(), ...over });

/* ---------- defaults come from the preset ---------- */
{
  const d = forgePanelDefault();
  is('a fresh panel follows the SDXL preset', [d.steps, d.cfg, d.sampler, d.scheduler], [25, 6, 'DPM++ 2M', 'Karras']);
  is('and starts as a portrait', d.shape, 'portrait');
  is('with a random seed', d.seed, '');
  is('and one picture per press', d.batch, 1);
}

/* ---------- the four things the player controls ---------- */
{
  const b = forgePaintBody(cfg({ shape: 'landscape', steps: 12, cfg: 4.5, sampler: 'Euler a', seed: '777' }), 'a lantern-lit bridge');
  is('the prompt is sent', /a lantern-lit bridge/.test(b.prompt), true);
  is('and nothing the app likes is glued on', b.prompt, 'a lantern-lit bridge');
  is('the seed is honoured', b.seed, 777);
  is('one picture by default', forgePaintBody(cfg(), 'p').n_iter, 1);
  is('a batch count is passed to Forge', forgePaintBody(cfg({ batch: 4 }), 'p').n_iter, 4);
  is('an absurd batch count is kept sane', forgePaintBody(cfg({ batch: 99 }), 'p').n_iter, 8);
  is('and zero still means one', forgePaintBody(cfg({ batch: 0 }), 'p').n_iter, 1);
  is('steps are honoured', b.steps, 12);
  is('CFG is honoured', b.cfg_scale, 4.5);
  is('the sampler is honoured', b.sampler_name, 'Euler a');
  is('the schedule goes in its own field, as in Forge', b.scheduler, 'karras');
  is('the shape sets the size', [b.width, b.height], [1216, 832]);
  is('one picture, returned inline', [b.batch_size, b.n_iter, b.send_images], [1, 1, true]);
}

/* ---------- the negative prompt ---------- */
{
  const b = forgePaintBody(cfg({ neg: 'daylight, modern clothing, crowds' }), 'a market');
  is('the negative prompt is sent exactly as typed', b.negative_prompt, 'daylight, modern clothing, crowds');
  is('no app negative base is added', /cartoon/.test(b.negative_prompt), false);
  is('no standing avoid words are added', /modern cars/.test(b.negative_prompt), false);
  const long = forgePaintBody(cfg({ neg: 'x'.repeat(900) }), 'p');
  is('a long negative prompt is sent whole', long.negative_prompt.length, 900);
  is('an empty negative stays empty', forgePaintBody(cfg({ neg: '' }), 'a market').negative_prompt, '');
}

/* ---------- the numbers stay sane ---------- */
{
  is('steps of 0 fall back to the preset', forgePaintBody(cfg({ steps: 0 }), 'p').steps, 25);
  is('wild steps are clamped', forgePaintBody(cfg({ steps: 5000 }), 'p').steps, 150);
  is('steps are whole', forgePaintBody(cfg({ steps: '9.6' }), 'p').steps, 10);
  is('CFG of 0 falls back', forgePaintBody(cfg({ cfg: 0 }), 'p').cfg_scale, 6);
  is('wild CFG is clamped', forgePaintBody(cfg({ cfg: 99 }), 'p').cfg_scale, 30);
  is('a junk seed becomes random', forgePaintBody(cfg({ seed: 'abc' }), 'p').seed, 424242);
  is('an empty seed stays random', forgePaintBody(cfg({ seed: '' }), 'p').seed, 424242);
  is('a seed of 0 is a real seed', forgePaintBody(cfg({ seed: '0' }), 'p').seed, 0);
  is('an unknown shape falls back to portrait', [forgePaintBody(cfg({ shape: 'nope' }), 'p').width, forgePaintBody(cfg({ shape: 'nope' }), 'p').height], [896, 1152]);
  is('no panel config at all still builds a request', forgePaintBody(null, 'a door').steps, 25);
}

/* ---------- hires fix ---------- */
{
  const off = forgePaintBody(cfg({ hires: false }), 'a gate');
  is('hires is off unless asked', off.enable_hr, false);
  is('a fresh panel starts with hires off', forgePanelDefault().hires, false);
  const on = forgePaintBody(cfg({ hires: true }), 'a gate');
  is('hires turns on the second pass', on.enable_hr, true);
  is('it enlarges 1.5 times', on.hr_scale, 1.5);
  is('with a light repaint', on.denoising_strength, 0.5);
  is('keeping the same first-pass size', [on.width, on.height], [896, 1152]);
  is('and a checkbox of 1 is still on', forgePaintBody(cfg({ hires: 1 }), 'p').enable_hr, true);
  /* Forge crashes on hires when this is missing: "argument of type 'NoneType' is not iterable" */
  is('the hires module list is always sent as a list', Array.isArray(on.hr_additional_modules), true);
  is('and it is empty, so the same modules are reused', on.hr_additional_modules, []);
  is('it is sent even when hires is off', forgePaintBody(cfg({ hires: false }), 'p').hr_additional_modules, []);
}

/* ---------- the model itself ---------- */
{
  const b = forgePaintBody(cfg({ model: 'BigLovePhoto5.safetensors [2779d9cf63]' }), 'a doorway');
  is('the chosen model is the one loaded for this picture', b.override_settings.sd_model_checkpoint, 'BigLovePhoto5.safetensors [2779d9cf63]');
  is('the story\'s own model is left alone afterwards', b.override_settings_restore_afterwards, false);
  is('no model picked uses the story model', forgePaintBody(cfg({ model: '' }), 'p').override_settings.sd_model_checkpoint, 'PornMaster-Pro-SDXL-V8-VAE.safetensors');
  is('a model the panel does not know still works', forgePaintBody(cfg({ model: 'brand-new.safetensors' }), 'p').override_settings.sd_model_checkpoint, 'brand-new.safetensors');
}

/* ---------- settings that suit each model ---------- */
{
  const light = forgeModelDefaults('RealVisXL_V5.0_Lightning_fp16.safetensors');
  is('a Lightning model gets few steps and low CFG', [light.steps, light.cfg], [6, 1.5]);
  is('with a sampler that suits it', [light.sampler, light.scheduler], ['DPM++ SDE', 'Karras']);
  is('turbo models count as fast too', forgeModelDefaults('sdxl_turbo.safetensors').steps, 6);
  is('so do dmd models', forgeModelDefaults('model_dmd2.safetensors').cfg, 1.5);
  const pony = forgeModelDefaults('ponyDiffusionV6XL.safetensors');
  is('Pony wants its high CFG', [pony.steps, pony.cfg], [25, 7]);
  const pm = forgeModelDefaults('PornMaster-Pro-SDXL-V8-VAE.safetensors');
  is('PornMaster gets the numbers that work in Forge itself', [pm.steps, pm.cfg, pm.sampler, pm.scheduler], [30, 5.7, 'DPM++ 2M SDE', 'Karras']);
  /* Big Love XL: the settings its own Forge window uses — 12 steps, CFG 3, square */
  const bl = forgeModelDefaults('BigLovePhoto5.safetensors [2779d9cf63]');
  is('Big Love gets Forge\'s own numbers', [bl.steps, bl.cfg, bl.sampler, bl.scheduler], [12, 3, 'DPM++ SDE', 'Karras']);
  is('and opens square', bl.shape, 'sq896');
  is('with hires off', bl.hires, false);
  const blBody = forgePaintBody({ ...cfg(), ...bl, model: 'BigLovePhoto5.safetensors [2779d9cf63]' }, 'a doorway');
  is('so the picture is 896×896, no hires', [blBody.width, blBody.height, blBody.enable_hr], [896, 896, false]);
  is('painted with DPM++ SDE and Karras', [blBody.sampler_name, blBody.scheduler], ['DPM++ SDE', 'karras']);
  const flux = forgeModelDefaults('flux1-dev.safetensors');
  is('Flux runs at CFG 1', [flux.steps, flux.cfg], [20, 1]);
  is('SD 1.5 realistic models get a milder CFG', forgeModelDefaults('Realistic_Vision_V5.1.safetensors').cfg, 5.5);
  is('a plain SDXL model gets the standard numbers', forgeModelDefaults('SDXL_base_1.0.safetensors').cfg, 6);
  is('no model named falls back to the story model, numbers and all', forgeModelDefaults(''), pm);
  is('a model brings its own steps when the panel has none', forgePaintBody(cfg({ model: 'x_Lightning.safetensors', steps: 0, cfg: 0 }), 'p').steps, 6);
  is('and its own CFG', forgePaintBody(cfg({ model: 'x_Lightning.safetensors', steps: 0, cfg: 0 }), 'p').cfg_scale, 1.5);
}

/* ---------- updated defaults replace a tuning saved by an older build ---------- */
{
  const BIG = 'BigLovePhoto5.safetensors [2779d9cf63]';
  const old = { steps: 25, cfg: 6, sampler: 'DPM++ 2M', scheduler: 'Karras' };
  const merged = forgeTuningMerge(BIG, old);
  is('an old saved Big Love tuning is replaced by the new numbers', [merged.steps, merged.cfg, merged.sampler, merged.scheduler], [12, 3, 'DPM++ SDE', 'Karras']);
  is('and it opens square 896 with hires off', [merged.shape, merged.hires], ['sq896', false]);
  is('a tuning made under the current defaults is kept', forgeTuningMerge(BIG, { rev: forgeModelRev(BIG), steps: 15 }).steps, 15);
  is('a tuning without a revision is treated as stale', forgeTuningMerge('ponyDiffusionV6XL.safetensors', { steps: 40, cfg: 9 }).steps, 25);
  const pmName = 'PornMaster-Pro-SDXL-V8-VAE.safetensors';
  const pmTweak = { rev: forgeModelRev(pmName), steps: 33, cfg: 5, sampler: 'Euler', scheduler: 'Simple' };
  is('a deliberate tweak on another model survives', [forgeTuningMerge(pmName, pmTweak).steps, forgeTuningMerge(pmName, pmTweak).sampler], [33, 'Euler']);
  is('the revision belongs to the stored tuning, not the returned settings', forgeTuningMerge(BIG, pmTweak).rev, undefined);
  const split = forgeTuningMerge('SDXL_base_1.0.safetensors', { rev: forgeModelRev('SDXL_base_1.0.safetensors'), sampler: 'DPM++ 2M SDE Karras', scheduler: '' });
  is('a kept tuning still has its old one-name sampler split apart', [split.sampler, split.scheduler], ['DPM++ 2M SDE', 'karras']);
}

/* ---------- sampling method and schedule type are two boxes, like Forge ---------- */
{
  const b = forgePaintBody(cfg({ sampler: 'DPM++ SDE', scheduler: 'karras' }), 'p');
  is('method and schedule are sent separately', [b.sampler_name, b.scheduler], ['DPM++ SDE', 'karras']);
  const expo = forgePaintBody(cfg({ sampler: 'DPM++ 2M SDE', scheduler: 'exponential' }), 'p');
  is('another pair goes through as picked', [expo.sampler_name, expo.scheduler], ['DPM++ 2M SDE', 'exponential']);
  const old = forgePaintBody(cfg({ sampler: 'DPM++ 2M SDE Karras', scheduler: '' }), 'p');
  is('an older one-name sampler is split apart', [old.sampler_name, old.scheduler], ['DPM++ 2M SDE', 'karras']);
  const split = forgeSamplerSplit('DPM++ 2M SDE Heun Karras');
  is('the longest method name wins when splitting', [split.sampler, split.scheduler], ['DPM++ 2M SDE Heun', 'karras']);
  is('Automatic is passed as its own choice', forgePaintBody(cfg({ sampler: 'Euler', scheduler: 'automatic' }), 'p').scheduler, 'automatic');
  is('an empty schedule falls back to the preset\'s Karras', forgePaintBody(cfg({ sampler: 'Euler', scheduler: '' }), 'p').scheduler, 'karras');
}

/* ---------- the panel is Forge's own prompt boxes: nothing added, nothing cut ---------- */
{
  const adult = forgePaintBody(cfg({ model: 'PornMaster-Pro-SDXL-V8-VAE.safetensors [31ffa9f94d]' }), 'a woman standing in a bedroom');
  is('an adult model gets no added prompt words', adult.prompt, 'a woman standing in a bedroom');
  is('and no "no nudity" negative', /nsfw, child, teen/.test(adult.negative_prompt), false);
  const safePic = forgePaintBody(cfg({ model: 'BigLovePhoto5.safetensors [2779d9cf63]' }), 'a market');
  is('a safe model is not dressed up either', safePic.prompt, 'a market');
  is('and keeps an empty negative empty', safePic.negative_prompt, '');
  const typed = forgePaintBody(cfg({ model: '', neg: 'daylight' }), 'a door');
  is('the prompt and negative go through untouched', [typed.prompt, typed.negative_prompt], ['a door', 'daylight']);
  is('a very long prompt is not chopped', forgePaintBody(cfg(), 'y'.repeat(1500)).prompt.length, 1500);
}

/* ---------- prompts kept for later ---------- */
{
  is('a saved prompt is named after its first words', promptLibraryName('a rain-soaked market street at dusk, lanterns, people'), 'a rain-soaked market street at dusk,');
  is('an empty prompt still gets a name', promptLibraryName('   '), 'Untitled');
  is('a very long name is cut', promptLibraryName('x'.repeat(200)).length, 48);

  const one = promptLibraryAdd([], { prompt: 'a stone bridge', neg: 'daylight' });
  is('saving keeps the prompt and its negative', [one.length, one[0].prompt, one[0].neg], [1, 'a stone bridge', 'daylight']);
  is('the newest prompt is first', promptLibraryAdd(one, { prompt: 'a tavern' })[0].prompt, 'a tavern');
  const twice = promptLibraryAdd(promptLibraryAdd([], { prompt: 'a stone bridge', neg: 'old' }), { prompt: 'a stone bridge', neg: 'new' });
  is('saving the same words again replaces it', [twice.length, twice[0].neg], [1, 'new']);
  is('the library stops growing at 60', promptLibraryAdd(Array.from({ length: 80 }, (_, i) => ({ name: 'keep ' + i, prompt: 'p' })), { prompt: 'fresh' }).length, 60);
  is('a saved prompt can be removed', promptLibraryRemove(one, one[0].name).length, 0);
  is('removing something that is not there changes nothing', promptLibraryRemove(one, 'nope').length, 1);
  is('a junk library is survivable', promptLibraryAdd(null, { prompt: 'p' }).length, 1);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
