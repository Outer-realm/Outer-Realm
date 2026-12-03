'use strict';
/* Campaign arc test — no browser, no network.
   Loads js/arc.js with the roadmap parser from js/storydoc.js and checks that
   the acts cover levels 1-20 without gaps, that the GM is told the band, and
   that an act closing below its band raises exactly one level-up.

     node test/arc.test.js
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const storydoc = fs.readFileSync(path.join(ROOT, 'js/storydoc.js'), 'utf8');
const parser = storydoc.slice(storydoc.indexOf('function parseRoadmap'), storydoc.indexOf('function roadmapState'));
const arcSrc = fs.readFileSync(path.join(ROOT, 'js/arc.js'), 'utf8');

const ctx = vm.createContext({ console });
vm.runInContext(`
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const arr = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);
  const esc = s => String(s ?? '');
  ${parser}
  ${arcSrc}
  ;globalThis.__arc = { arcBands, arcPlan, arcLeft, arcPrompt, arcBookkeepLine, arcActMilestone, arcManualAdvance, arcLevelAllowed, arcLevelTaken, arcLevelRoom, arcLevelGap, arcLevelWhy, arcHTML, ARC_MAX_LEVEL, ARC_LU_GAP };
`, ctx, { filename: 'arc.js' });
const A = ctx.__arc;

let pass = 0, fail = 0;
function is(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('PASS  ' + name); return; }
  fail++; console.log('FAIL  ' + name + '\n      got: ' + JSON.stringify(got) + '\n      want:' + JSON.stringify(want));
}
const flat = bs => bs.map(b => `${b.from}-${b.to}`);
const contiguous = bs => bs.every((b, i) => b.from === (i ? bs[i - 1].to + 1 : 1) && b.to >= b.from) && bs[bs.length - 1].to === 20;

/* ---------- the bands cover 1-20 ---------- */
{
  is('four acts: 1-5, 6-10, 11-15, 16-20', flat(A.arcBands(4)), ['1-5', '6-10', '11-15', '16-20']);
  is('three acts: 1-6, 7-13, 14-20', flat(A.arcBands(3)), ['1-6', '7-13', '14-20']);
  is('one act runs the whole arc', flat(A.arcBands(1)), ['1-20']);
  is('five acts cover 1-20', flat(A.arcBands(5)).join(' '), '1-4 5-8 9-12 13-16 17-20');
  is('seven acts still cover 1-20', contiguous(A.arcBands(7)), true);
  is('twenty acts are one level each', flat(A.arcBands(20)).join(' '), Array.from({ length: 20 }, (_, i) => `${i + 1}-${i + 1}`).join(' '));
  is('a silly act count is still a whole arc', contiguous(A.arcBands(0)), true);
}

/* ---------- reading a campaign ---------- */
const ROADMAP = ['Act 1: The Ashen Road | find the caravan master',
  '- the caravan is late', '- a burned waystation',
  'Act 2: The Hollow Court | win the court over',
  '- a masked ball', '- the chancellor lies',
  'Act 3: Ashfall | stop the burning', '- the mountain wakes',
  'Act 4: What Remains | choose what to rebuild', '- the last vote'].join('\n');
const camp = (over = {}) => ({ roadmap: ROADMAP, rmAct: 1, rmDone: [], character: { level: 7 }, ...over });

{
  const p = A.arcPlan(camp());
  is('the plan has as many bands as acts', p.bands.length, 4);
  is('it knows the act you are in', p.act.title, 'The Hollow Court');
  is('it knows that act band', [p.band.from, p.band.to], [6, 10]);
  is('it carries the level', p.level, 7);
  is('it counts the beats left', A.arcLeft(camp(), p).length, 2);
  is('done beats leave the count', A.arcLeft(camp({ rmDone: ['a masked ball'] })).length, 1);
  is('no roadmap means no arc', A.arcPlan({ character: { level: 3 } }), null);
  is('a level over 20 is capped', A.arcPlan(camp({ character: { level: 44 } })).level, 20);
  is('a missing level reads as 1', A.arcPlan(camp({ character: {} })).level, 1);
  is('past the last act the arc is finished', A.arcPlan(camp({ rmAct: 4 })).finished, true);
}

/* ---------- what the GM is told ---------- */
{
  const t = A.arcPrompt(camp());
  is('the prompt names the act band', /levels 6-10/.test(t), true);
  is('the prompt names the player level', /you are level 7|the player is level 7/.test(t), true);
  is('the prompt names the arc length', /4-act story running from level 1 to 20/.test(t), true);
  is('the prompt bans mid-fight levels', /never in the middle of a fight/.test(t), true);
  is('the prompt counts the beats left', /2 beats still to come/.test(t), true);
  is('a finished arc asks for the ending', /Play the ending/.test(A.arcPrompt(camp({ rmAct: 4 }))), true);
  is('the bookkeeper line names the target', /levels 6-10/.test(A.arcBookkeepLine(camp())), true);
  is('no roadmap, no prompt', A.arcPrompt({ character: { level: 2 } }), '');
}

/* ---------- the milestone guard ---------- */
{
  const c = camp({ rmAct: 0, character: { level: 4 } });
  const note = A.arcActMilestone(c, 0);
  is('closing act 1 under level 5 raises a level-up', [c.levelPending, !!note], [true, true]);
  is('and the note says where it stands', /level 4.*runs to 5/.test(note.t), true);
  const again = A.arcActMilestone(c, 0);
  is('it does not stack a second level-up', [!!again, c.levelPending], [false, true]);

  const caught = camp({ rmAct: 0, character: { level: 6 } });
  is('closing an act at its target raises nothing', A.arcActMilestone(caught, 0), null);
  is('and leaves no pending level', !!caught.levelPending, false);
}

/* ---------- levels paced through the act's band ---------- */
const scenes = (c, n) => { for (let i = 0; i < n; i++) c.messages.push({ id: 's' + i, role: 'gm' }); return c; };
{
  const c = scenes(camp({ rmAct: 1, character: { level: 7 }, messages: [] }), 4);
  is('a 6-10 act at level 7 has room for three', A.arcLevelRoom(c), 3);
  is('the first level-up of an act is allowed', A.arcLevelAllowed(c), true);
  is('and there is nothing to wait for', A.arcLevelGap(c), 0);

  A.arcLevelTaken(c);
  is('the act can level again — not spent', A.arcLevelRoom(c), 3);
  is('but not in the very next scene', A.arcLevelAllowed(c), false);
  is('the refusal explains itself', /too soon/.test(A.arcLevelWhy(c)), true);
  is('the record holds one level, with its act', [c.luLog.length, c.luLog[0].act, c.luLog[0].level], [1, 1, 7]);

  scenes(c, A.ARC_LU_GAP - 1);
  is('one scene short is still too soon', A.arcLevelAllowed(c), false);
  scenes(c, 1);
  is('a few scenes later it is allowed again', A.arcLevelAllowed(c), true);

  const top = scenes(camp({ rmAct: 1, character: { level: 10 }, messages: [] }), 5);
  is('at the top of the band there is no room', A.arcLevelRoom(top), 0);
  is('and no level-up goes past the band', A.arcLevelAllowed(top), false);
  is('the refusal names the band', /band ends at level 10/.test(A.arcLevelWhy(top)), true);

  is('no roadmap means no limit', A.arcLevelAllowed({ character: { level: 4 }, messages: [] }), true);
  is('a campaign with no roadmap has endless room', A.arcLevelRoom({ character: { level: 4 } }), Infinity);

  const closed = camp({ rmAct: 0, character: { level: 3 }, messages: [] });
  A.arcActMilestone(closed, 0);
  is('an act that closes itself records the level', closed.luLog.map(x => x.act), [0]);
}

/* ---------- advancing the act by hand takes the same milestone path ---------- */
{
  const c = camp({ rmAct: 0, character: { level: 3 }, messages: [{ id: 'm', role: 'gm', notes: [] }] });
  const note = A.arcManualAdvance(c, 1);
  is('Next act moves the act on', c.rmAct, 1);
  is('and raises the level-up the button used to skip', [!!note, c.levelPending], [true, true]);
  is('the note says which band was closed', /runs to 5/.test(note.t), true);
  is('the level is logged against the closed act', c.luLog.map(x => x.act), [0]);

  const back = camp({ rmAct: 1, character: { level: 7 }, messages: [] });
  is('Previous act gives no milestone', A.arcManualAdvance(back, -1), null);
  is('and moves back an act', back.rmAct, 0);
  is('going back raises no level', !!back.levelPending, false);

  const caughtUp = camp({ rmAct: 0, character: { level: 5 }, messages: [] });
  is('a hand-advanced act already at its target raises nothing', A.arcManualAdvance(caughtUp, 1), null);
  is('but still advances', caughtUp.rmAct, 1);

  const last = camp({ rmAct: 4, character: { level: 20 }, messages: [] });
  is('past the last act there is nowhere to go', [A.arcManualAdvance(last, 1), last.rmAct], [null, 4]);
  is('with no roadmap nothing happens', A.arcManualAdvance({ character: { level: 2 } }, 1), null);
}

/* ---------- a four-act campaign really climbs to 20 ---------- */
{
  const c = { roadmap: ROADMAP, rmAct: 0, rmDone: [], character: { level: 1 }, messages: [], luLog: [] };
  const seen = [];
  for (let i = 0; i < 600 && num(c.character.level) < 20; i++) {
    c.messages.push({ id: 't' + i, role: 'gm' });
    if (A.arcLevelAllowed(c)) { c.character.level++; A.arcLevelTaken(c); seen.push([A.arcPlan(c).i, c.character.level]); }
    const p = A.arcPlan(c);
    if (!p.finished && A.arcLevelRoom(c) === 0) c.rmAct = p.i + 1;   // act's band full: on to the next act
  }
  function num(v) { return Number(v) || 0; }
  is('the climb ends at level 20', c.character.level, 20);
  is('every level from 2 to 20 was granted', seen.map(x => x[1]).join(','), Array.from({ length: 19 }, (_, i) => i + 2).join(','));
  is('act 1 gave four levels (1→5)', seen.filter(x => x[0] === 0).length, 4);
  is('act 2 gave five levels (5→10)', seen.filter(x => x[0] === 1).length, 5);
  is('no level landed outside its act band', seen.every(([act, lvl]) => { const b = A.arcBands(4)[act]; return lvl >= b.from && lvl <= b.to; }), true);
  const log = c.luLog.filter((x, i, a) => i && a[i - 1].act === x.act);
  is('levels inside one act keep the gap', log.every((x, i, a) => i === 0 || x.at - a[i - 1].at >= A.ARC_LU_GAP), true);
}

/* ---------- the card ---------- */
{
  const html = A.arcHTML(camp());
  is('the card lists every act band', ['Lv 1–5', 'Lv 6–10', 'Lv 11–15', 'Lv 16–20'].every(b => html.includes(b)), true);
  is('the card marks the act you are in', /now in act 2/.test(html), true);
  is('the card shows level progress', /Level <b>7<\/b> of 20/.test(html), true);
  is('the card explains the safety net', /raises a level-up by itself/.test(html), true);
  is('no roadmap explains how to get one', /Add a plot roadmap/.test(A.arcHTML({})), true);
  const fin = A.arcHTML(camp({ rmAct: 4 }));
  is('a finished card says so', /every act complete|steering toward the ending/.test(fin), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
