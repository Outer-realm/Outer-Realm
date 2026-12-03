'use strict';
/* =========================================================================
   THE CAMPAIGN ARC: a whole campaign's shape, levels 1 to 20.
   The plot roadmap already says which acts the story runs through; this puts
   a level band on each act so a long game keeps pace instead of drifting.
   - Each act owns a band of levels (four acts = 1-5, 6-10, 11-15, 16-20).
   - The GM is told where the player sits in the band and when the act should
     reach its crisis, so level-ups land at act ends instead of at random.
   - When an act closes below its level target the app raises the level-up
     itself, so a model that forgets cannot leave the player under-levelled.
   ========================================================================= */
const ARC_MAX_LEVEL = 20;
/* contiguous bands over 1..20, one per act, the last act always ending at 20 */
function arcBands(n) {
  const acts = clamp(Math.round(num(n)) || 1, 1, ARC_MAX_LEVEL);
  const out = []; let from = 1;
  for (let i = 0; i < acts; i++) {
    const to = i === acts - 1 ? ARC_MAX_LEVEL : Math.max(from, Math.floor((i + 1) * ARC_MAX_LEVEL / acts));
    out.push({ from, to }); from = to + 1;
  }
  return out;
}
function arcPlan(c) {
  const acts = typeof parseRoadmap === 'function' ? parseRoadmap(c?.roadmap) : [];
  if (!acts.length) return null;
  const bands = arcBands(acts.length);
  const i = clamp(num(c.rmAct), 0, acts.length - 1);
  const finished = num(c.rmAct) >= acts.length;
  const level = clamp(num(c.character?.level) || 1, 1, ARC_MAX_LEVEL);
  return { acts, bands, i, finished, level, act: acts[i], band: bands[i], done: new Set(arr(c.rmDone).map(typeof beatKey === 'function' ? beatKey : (x => String(x).toLowerCase()))) };
}
function arcLeft(c, plan) {
  const p = plan || arcPlan(c); if (!p || p.finished) return [];
  return p.act.beats.filter(b => !p.done.has(typeof beatKey === 'function' ? beatKey(b) : String(b).toLowerCase()));
}
/* what the GM is told about the shape of the campaign */
function arcPrompt(c) {
  const p = arcPlan(c); if (!p) return '';
  const band = p.band; const level = p.level;
  if (p.finished) return [`CAMPAIGN ARC: all ${p.acts.length} acts are complete (the arc runs levels 1-${ARC_MAX_LEVEL}). Play the ending: gather the threads, let what the player built decide how it closes, and stop rather than opening a new act.`].join('\n');
  const left = arcLeft(c, p);
  const room = Math.max(0, band.to - level);
  const lines = [
    `CAMPAIGN ARC (hidden): the campaign is a ${p.acts.length}-act story running from level 1 to ${ARC_MAX_LEVEL}. This act owns levels ${band.from}-${band.to}; the player is level ${level}.`,
    `Steer this act toward its crisis as the player works through it${left.length ? ` (${left.length} beat${left.length === 1 ? '' : 's'} still to come)` : ' (its beats are done)'}, and let the act end around level ${band.to}.`,
    room > 0
      ? `LEVEL PACING: this act carries the player from level ${band.from} to ${band.to} — room for ${room} more level${room === 1 ? '' : 's'} in it. Raise "level_up" when a win, a discovery or a costly scene has earned it, at most one every few scenes and never in the middle of a fight. At level ${band.to} stop: the rest of the climb belongs to the act that follows. Never hand out a level just because the player asked.`
      : `LEVEL PACING: this act's band is full at level ${band.to}. Give no more level-ups until the story opens the next act; keep the dangers and the opposition matched to the player instead.`
  ];
  if (level > band.to + 1) lines.push(`The player is ahead of this act's band (level ${level} in a ${band.from}-${band.to} act): make the opposition and the stakes match, do not rush the act.`);
  if (p.band.from > level + 2) lines.push(`The player is behind this act's band: give them ground to win, so a level-up lands before the band tops out.`);
  return lines.join('\n');
}
/* the bookkeeper's one-line version, so it knows when to set level_up */
function arcBookkeepLine(c) {
  const p = arcPlan(c); if (!p || p.finished) return '';
  const room = Math.max(0, p.band.to - p.level);
  return `LEVEL TARGET: this act (${p.act.title || 'act ' + (p.i + 1)}) runs levels ${p.band.from}-${p.band.to} and the player is level ${p.level}${room > 0 ? `, with room for ${room} more in it` : ' — the band is full, so no level-ups until the next act'}. Set "level_up": true only when this scene has earned it, never twice in a row and never mid-fight.`;
}
/* ---------- level pacing inside an act ----------
   An act's band is the limit, not a single level: a 6-10 act can carry the player
   from 6 up to 10, one level at a time and never two in the same breath. The gap
   stops a burst of level-ups in one scene; the band top stops the act overshooting
   into the next act's levels. */
const ARC_LU_GAP = 3;                       // scenes between level-ups inside an act
function arcLevelRoom(c) {
  const p = arcPlan(c); if (!p) return Infinity;
  return Math.max(0, p.band.to - p.level);
}
function arcLevelGap(c) {
  const p = arcPlan(c); if (!p) return 0;
  const log = arr(c.luLog).filter(x => x && typeof x === 'object' && num(x.act) === num(c.rmAct));
  const at = log.length ? num(log[log.length - 1].at) : null;
  if (at == null) return 0;
  return Math.max(0, ARC_LU_GAP - (arr(c.messages).length - at));
}
function arcLevelWhy(c) {
  const p = arcPlan(c); if (!p) return '';
  if (arcLevelRoom(c) <= 0) return `this act's band ends at level ${p.band.to} and the player is already there`;
  const gap = arcLevelGap(c);
  if (gap > 0) return `too soon after the last level (${gap} more scene${gap === 1 ? '' : 's'} in this act first)`;
  return '';
}
function arcLevelAllowed(c) { return !arcLevelWhy(c); }
function arcLevelTaken(c) { arcLevelLogged(c, num(c.rmAct)); }
function arcLevelLogged(c, actIndex) {
  c.luLog = arr(c.luLog).filter(x => x && typeof x === 'object');
  c.luLog.push({ act: clamp(num(actIndex), 0, 99), at: arr(c.messages).length, level: num(c.character?.level) || 1 });
  if (c.luLog.length > 60) c.luLog = c.luLog.slice(-60);
}
/* an act closed below its level target: raise the level-up here, not never */
function arcActMilestone(c, actIndex) {
  const p = arcPlan(c); if (!p) return null;
  const band = p.bands[clamp(num(actIndex), 0, p.bands.length - 1)]; if (!band) return null;
  if (p.level >= band.to) return null;
  if (c.levelPending) return null;
  c.levelPending = true;
  arcLevelLogged(c, actIndex);
  return { t: `📜 Chapter complete at level ${p.level} — a level-up is waiting (the act runs to ${band.to})`, k: 'gold' };
}
/* moving the act by hand (Campaign tools → Next act / Previous act) takes the
   same milestone path the bookkeeper's act_done takes, so a hand-advanced act
   cannot close below its band without the level-up being raised. */
function arcManualAdvance(c, dir) {
  const acts = typeof parseRoadmap === 'function' ? parseRoadmap(c.roadmap) : [];
  const n = acts.length; if (!n) return null;
  const from = clamp(num(c.rmAct), 0, n);
  const to = clamp(from + (num(dir) < 0 ? -1 : 1), 0, n);
  c.rmAct = to;
  if (to > from && typeof arcActMilestone === 'function') return arcActMilestone(c, from);
  return null;
}
const arcActLabel = b => `Lv ${b.from}–${b.to}`;
/* the Campaign tools card */
function arcHTML(c) {
  const p = arcPlan(c);
  if (!p) return `<div class="card"><b>Campaign arc</b><p class="hint">Add a plot roadmap (<i>Act 1: Title | goal</i>, then its beats) and the app lays it over levels 1–${ARC_MAX_LEVEL} here, so the whole campaign keeps its shape.</p></div>`;
  const pct = Math.round((p.level - 1) / (ARC_MAX_LEVEL - 1) * 100);
  return `<div class="card"><b>Campaign arc</b><p class="hint" style="margin:4px 0 10px">${p.acts.length} act${p.acts.length === 1 ? '' : 's'} spread over levels 1–${ARC_MAX_LEVEL}. The GM is told to end each act around the top of its band.</p>
    <div class="hpbar" title="Level ${p.level} of ${ARC_MAX_LEVEL}"><i style="width:${pct}%"></i></div>
    <p class="hint" style="margin:6px 0 10px">Level <b>${p.level}</b> of ${ARC_MAX_LEVEL}${p.finished ? ' · every act complete' : ` · now in act ${p.i + 1} (${arcActLabel(p.band)})`}</p>
    ${p.acts.map((a, i) => {
      const b = p.bands[i]; const on = !p.finished && i === p.i; const done = i < num(c.rmAct);
      const beats = a.beats.length; const got = a.beats.filter(x => p.done.has(typeof beatKey === 'function' ? beatKey(x) : String(x).toLowerCase())).length;
      return `<div class="quest${on ? ' on' : ''}" style="${on ? 'border-left:3px solid var(--gold)' : ''};opacity:${done ? .55 : 1}">
        <div class="grow"><b>${esc(a.title || 'Act ' + (i + 1))}</b> <span class="pill">${arcActLabel(b)}</span>${done ? ' <span class="note good">done</span>' : on ? ' <span class="note">now</span>' : ''}
        ${a.goal ? `<div class="hint" style="margin:2px 0 0">${esc(a.goal)}</div>` : ''}${beats ? `<div class="hint" style="margin:2px 0 0">${got}/${beats} beats</div>` : ''}</div></div>`;
    }).join('')}
    <p class="hint" style="margin-top:10px">${p.finished ? 'The arc is complete: the GM is steering toward the ending.' : `This act can take the player from level ${p.band.from} to ${p.band.to} — ${Math.max(0, p.band.to - p.level)} left in it — paced a scene or two apart, and never past the band. If the act closes below level ${p.band.to} the app raises a level-up by itself, so a forgetful model cannot leave the campaign short.`}</p></div>`;
}
