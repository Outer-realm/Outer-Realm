'use strict';
/* Battle-kind test — no browser, no network.
   Loads encNorm() out of js/encounter.js into a VM and checks that anything
   violent is routed to a real fight (HP, initiative, attack rolls) and only a
   scored sport or a race becomes a contest. That distinction is what stopped a
   one-off football session from turning every later battle into a scoreboard.

     node test/battlekind.test.js
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'js/encounter.js'), 'utf8');
const a = src.indexOf('function encNorm(x)');
const b = src.indexOf('\n}', a);
if (a < 0 || b < 0) throw new Error('encNorm not found in js/encounter.js');
const ctx = vm.createContext({ console });
vm.runInContext(`const arr = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);\n` +
  src.slice(a, b + 2) + '\n;globalThis.__k = x => encNorm(x).kind;', ctx, { filename: 'encounter.js' });
const kindOf = ctx.__k;

let pass = 0, fail = 0;
function is(name, got, want) {
  if (got === want) { pass++; console.log('PASS  ' + name); return; }
  fail++; console.log('FAIL  ' + name + '\n      got: ' + JSON.stringify(got) + '\n      want:' + JSON.stringify(want));
}

/* anything violent is a fight, whatever the GM called it */
is('a fight is a fight', kindOf({ kind: 'fight', title: 'Troll ambush' }), 'fight');
is('a battle is a fight', kindOf({ kind: 'battle', title: 'The gate' }), 'fight');
is('a duel is a fight, not a scored contest', kindOf({ kind: 'duel', foes: ['the champion'] }), 'fight');
is('a brawl called a match is still a fight', kindOf({ kind: 'match', title: 'Tavern brawl', foes: ['three drunks'] }), 'fight');
is('a contest of blades is a fight', kindOf({ kind: 'contest', title: 'Duel at the bridge' }), 'fight');
is('an ambush mislabelled a game is a fight', kindOf({ kind: 'game', title: 'Ambush on the road' }), 'fight');
is('violence in the foe list wins', kindOf({ kind: 'contest', foes: ['monster'] }), 'fight');
is('nothing named still defaults to a fight', kindOf({}), 'fight');

/* real scored events stay contests */
is('a football match is a contest', kindOf({ kind: 'match', title: 'Friday night football' }), 'contest');
is('a race is a contest', kindOf({ kind: 'race', title: 'The river race' }), 'contest');
is('a chase is a contest', kindOf({ kind: 'chase', title: 'Across the rooftops' }), 'contest');
is('a tournament is a contest', kindOf({ kind: 'tournament', title: 'The archery cup' }), 'contest');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
