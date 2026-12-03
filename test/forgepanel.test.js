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
  ';globalThis.__fp = { forgePaintBody, forgePanelDefault, forgeModelDefaults, promptLibraryName, promptLibraryAdd, promptLibraryRemove };'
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
const { forgePaintBody, forgePanelDefault, forgeModelDefaults, promptLibraryName, promptLibraryAdd, promptLibraryRemove } = ctx.__fp;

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
  is('a fresh panel follows the SDXL preset', [d.steps, d.cfg, d.sampler], [25, 6, 'DPM++ 2M Karras']);
  is('and starts as a portrait', d.shape, 'portrait');
  is('with a random seed', d.seed, '');
}

/* ---------- the four things the player controls ---------- */
{
  const b = forgePaintBody(cfg({ shape: 'landscape', steps: 12, cfg: 4.5, sampler: 'Euler a', seed: '777' }), 'a lantern-lit bridge');
  is('the prompt is sent', /a lantern-lit bridge/.test(b.prompt), true);
  is('with the standing look words kept', /soft light/.test(b.prompt), true);
  is('the seed is honoured', b.seed, 777);
  is('steps are honoured', b.steps, 12);
  is('CFG is honoured', b.cfg_scale, 4.5);
  is('the sampler is honoured', b.sampler_name, 'Euler a');
  is('the shape sets the size', [b.width, b.height], [1216, 832]);
  is('one picture, returned inline', [b.batch_size, b.n_iter, b.send_images], [1, 1, true]);
}

/* ---------- the negative prompt ---------- */
{
  const b = forgePaintBody(cfg({ neg: 'daylight, modern clothing,   crowds' }), 'a market');
  is('the player\'s negative prompt is sent', /daylight, modern clothing, crowds/.test(b.negative_prompt), true);
  is('the app\'s own negative base is still there', /cartoon/.test(b.negative_prompt), true);
  is('and the standing avoid words', /modern cars/.test(b.negative_prompt), true);
  is('the negative is tidied', /\s{2,}/.test(b.negative_prompt), false);
  const long = forgePaintBody(cfg({ neg: 'x'.repeat(900) }), 'p');
  is('an absurd negative prompt is cut to 600', /x{600}(?!x)/.test(long.negative_prompt), true);
  const none = forgePaintBody(cfg({ neg: '' }), 'a market');
  is('no negative prompt still blocks the app\'s junk terms', /bad anatomy/.test(none.negative_prompt), true);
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
  is('with a sampler that suits it', light.sampler, 'DPM++ SDE Karras');
  is('turbo models count as fast too', forgeModelDefaults('sdxl_turbo.safetensors').steps, 6);
  is('so do dmd models', forgeModelDefaults('model_dmd2.safetensors').cfg, 1.5);
  const pony = forgeModelDefaults('ponyDiffusionV6XL.safetensors');
  is('Pony wants its high CFG', [pony.steps, pony.cfg], [25, 7]);
  const pm = forgeModelDefaults('PornMaster-Pro-SDXL-V8-VAE.safetensors');
  is('PornMaster gets the numbers that work in Forge itself', [pm.steps, pm.cfg, pm.sampler], [30, 5.7, 'DPM++ 2M SDE Karras']);
  const flux = forgeModelDefaults('flux1-dev.safetensors');
  is('Flux runs at CFG 1', [flux.steps, flux.cfg], [20, 1]);
  is('SD 1.5 realistic models get a milder CFG', forgeModelDefaults('Realistic_Vision_V5.1.safetensors').cfg, 5.5);
  is('a plain SDXL model gets the standard numbers', forgeModelDefaults('SDXL_base_1.0.safetensors').cfg, 6);
  is('no model named falls back to the story model, numbers and all', forgeModelDefaults(''), pm);
  is('a model brings its own steps when the panel has none', forgePaintBody(cfg({ model: 'x_Lightning.safetensors', steps: 0, cfg: 0 }), 'p').steps, 6);
  is('and its own CFG', forgePaintBody(cfg({ model: 'x_Lightning.safetensors', steps: 0, cfg: 0 }), 'p').cfg_scale, 1.5);
}

/* ---------- an adult model is not fought with its own negative ---------- */
{
  const adult = forgePaintBody(cfg({ model: 'PornMaster-Pro-SDXL-V8-VAE.safetensors [31ffa9f94d]' }), 'a woman standing in a bedroom');
  is('an adult model gets no "no nudity" negative', /nsfw, child, teen/.test(adult.negative_prompt), false);
  is('and is asked for an uncensored photo instead', /uncensored/.test(adult.prompt), true);
  is('its own negative prompt is still sent', /daylight/.test(forgePaintBody(cfg({ model: 'PornMaster-Pro-SDXL-V8-VAE.safetensors', neg: 'daylight' }), 'p').negative_prompt), true);
  const safePic = forgePaintBody(cfg({ model: 'BigLovePhoto5.safetensors [2779d9cf63]' }), 'a market');
  is('a safe model still blocks nudity', /nsfw, child, teen/.test(safePic.negative_prompt), true);
  is('with the candid photo tags', /candid photo/.test(safePic.prompt), true);
  is('a story model that is adult is painted as adult', /nsfw, child, teen/.test(forgePaintBody(cfg({ model: '' }), 'p').negative_prompt), false);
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
