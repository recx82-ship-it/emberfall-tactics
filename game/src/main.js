// Emberfall Tactics — game state, turn phases, input, enemy AI turns, campaign
// progression, effects and the ?shot= staging used for screenshots.
import { COLS, ROWS, TERRAIN, CLASSES, MISSIONS } from './data.js';
import { makeRng, key, dist, unitAt, reachable, pathTo, threatTiles, targetsFrom,
         forecast, strike, abilityRange, abilityTiles, planEnemy, terrainAt } from './tactics.js';
import { rr, text, drawTile, drawUnit, panel, button } from './render.js';
import { audioInit, toggleMute, isMuted, sfx } from './audio.js';

const W = 1280, H = 720, TILE = 68, OX = 18, OY = 96;
const canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '12', 10) || 12;
let rng = makeRng(seed);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let screen = 'title';           // title | battle
let help = false, paused = false;
let missionIdx = 0, mode = 'campaign', map = MISSIONS[0].map, missionTitle = '', objective = '';
let units = [], turn = 1, phase = 'player', busy = false, over = null; // over: 'win'|'lose'
let selected = null, selMode = 'idle';  // idle|move|menu|attack|ability
let reach = null, hover = { x: 0, y: 0 }, cursor = { x: 1, y: 3 };
let logLines = [], floaters = [], effects = [], banner = null, buttons = [];
let showThreat = false, stats = { kills: 0, losses: 0, damage: 0 };
let carry = {};                 // hero name -> {level, xp, atk, def, hp}
let nextId = 1, shake = 0, mouse = { x: 0, y: 0 };
const tileCenter = (x, y) => ({ x: OX + x * TILE + TILE / 2, y: OY + y * TILE + TILE / 2 });
function log(s) { logLines.unshift(s); logLines = logLines.slice(0, 5); }
function showBanner(s, sub = '', color = '#e8b64c', ttl = 1600) { banner = { s, sub, color, until: performance.now() + ttl }; }
function floater(x, y, s, color = '#fff', size = 22) {
  const c = tileCenter(x, y); floaters.push({ x: c.x, y: c.y - 34, s, color, size, t: 0, ttl: 1300 });
}

function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls], saved = side === 'hero' ? carry[name] : null;
  const u = { id: nextId++, cls, name, side, x, y, px: 0, py: 0, swing: 0,
    className: c.name, glyph: c.glyph, affinity: c.affinity, weapon: c.weapon,
    ability: c.ability, blurb: c.blurb, fly: !!c.fly, boss: !!c.boss,
    maxHp: c.hp + (saved ? saved.hp : 0), atk: c.atk + (saved ? saved.atk : 0),
    def: c.def + (saved ? saved.def : 0), spd: c.spd, mov: c.mov, rng: c.rng,
    hit: c.hit, crit: c.crit, level: saved ? saved.level : 1, xp: saved ? saved.xp : 0,
    cd: 0, acted: false, status: {}, leader: name === 'Ser Alden' };
  u.hp = u.maxHp; const ctr = tileCenter(x, y); u.px = ctr.x; u.py = ctr.y;
  return u;
}
function skirmishSetup() {
  const r = makeRng(seed * 7919 + turn);
  const rows = [];
  for (let y = 0; y < ROWS; y++) { let row = '';
    for (let x = 0; x < COLS; x++) { const v = r();
      row += (x < 3 || x > 8) ? (v < 0.18 ? 'f' : '.')
        : v < 0.2 ? 'f' : v < 0.28 ? 'm' : v < 0.36 ? 'w' : v < 0.42 ? 'e' : v < 0.47 ? 't' : '.'; }
    rows.push(row); }
  map = rows; missionTitle = 'Skirmish — Seed ' + seed; objective = 'Rout the enemy force. Same seed, same battlefield.';
  const heroCls = ['knight','archer','mage','cleric','lancer','warden'];
  const names = ['Ser Alden','Lyra','Pell','Sister Wren','Kite','Bramm'];
  units = heroCls.map((c, i) => makeUnit(c, names[i], 'hero', 1, i + 1));
  const foeCls = ['raider','gloomer','hexer','brute','wraith','raider','gloomer'];
  units.push(...foeCls.map((c, i) => makeUnit(c, CLASSES[c].name, 'foe', 10 - (i % 2), i + (i > 5 ? -1 : 0))));
}
function startBattle(idx = 0, gameMode = 'campaign') {
  mode = gameMode; missionIdx = idx; rng = makeRng(seed + idx * 131);
  nextId = 1; turn = 1; phase = 'player'; over = null; busy = false;
  selected = null; selMode = 'idle'; reach = null; floaters = []; effects = [];
  stats = { kills: 0, losses: 0, damage: 0 }; logLines = [];
  if (gameMode === 'skirmish') skirmishSetup();
  else {
    const m = MISSIONS[idx]; map = m.map; missionTitle = m.title; objective = m.objective;
    units = [...m.heroes.map(([c, n, x, y]) => makeUnit(c, n, 'hero', x, y)),
             ...m.foes.map(([c, n, x, y]) => makeUnit(c, n, 'foe', x, y))];
  }
  screen = 'battle'; help = false; paused = false;
  log(objective); showBanner(phase === 'player' ? 'PLAYER PHASE' : '', missionTitle, '#7fe0d4', 1700);
  sfx.turn();
}
const heroes = () => units.filter(u => u.side === 'hero' && u.hp > 0);
const foes = () => units.filter(u => u.side === 'foe' && u.hp > 0);
function checkEnd() {
  if (over) return true;
  const boss = units.find(u => u.boss);
  if (foes().length === 0 || (boss && boss.hp <= 0)) {
    over = 'win'; sfx.win(); showBanner('VICTORY!', '', '#ffd94d', 4000);
    for (const h of heroes()) carry[h.name] = { level: h.level, xp: h.xp,
      atk: h.atk - CLASSES[h.cls].atk, def: h.def - CLASSES[h.cls].def, hp: h.maxHp - CLASSES[h.cls].hp };
    log('The field is yours. Emberfall endures.');
    return true;
  }
  if (heroes().length === 0 || !units.find(u => u.leader && u.hp > 0)) {
    over = 'lose'; sfx.lose(); showBanner('DEFEAT', 'Ser Alden has fallen…', '#e04a3a', 4000);
    return true;
  }
  return false;
}
function gainXp(u, amount) {
  if (u.side !== 'hero' || u.hp <= 0) return;
  u.xp += amount;
  while (u.xp >= 100) { u.xp -= 100; u.level++; u.maxHp += 3; u.hp = Math.min(u.maxHp, u.hp + 8);
    u.atk += 1; if (u.level % 2 === 0) u.def += 1;
    floater(u.x, u.y, 'LEVEL UP!', '#ffd94d', 24); log(`${u.name} reached level ${u.level}!`); sfx.level(); }
}
async function animatePath(u, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (const step of path.slice(1)) {
    const from = { x: u.px, y: u.py }, to = tileCenter(step.x, step.y), t0 = performance.now();
    u.x = step.x; u.y = step.y;
    while (performance.now() - t0 < 150) {
      const k = (performance.now() - t0) / 150;
      u.px = from.x + (to.x - from.x) * k; u.py = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * 7;
      await sleep(16);
    }
    u.px = to.x; u.py = to.y;
  }
}
async function strikeAnim(atk, def, mult = 1, label = '') {
  if (def.hp <= 0 || atk.hp <= 0) return;
  const s = strike(map, atk, def, mult);
  atk.swing = 0.01;
  if (atk.rng[1] > 1 || dist(atk, def) > 1) {
    if (atk.glyph === 'bow') sfx.bow(); else sfx.magic();
    effects.push({ kind: 'proj', x1: atk.px, y1: atk.py - 18, x2: def.px, y2: def.py - 14,
      color: atk.glyph === 'bow' ? '#ffe9b0' : '#ff9a3d', t: 0, ttl: 300 });
    await sleep(300);
  } else { sfx.swing(); await sleep(200); }
  atk.swing = 0;
  const roll = rng() * 100;
  if (roll > s.hit) { floater(def.x, def.y, 'MISS', '#cfd6e4', 20); log(`${atk.name} missed ${def.name} (${s.hit}% to hit).`); sfx.miss(); await sleep(420); return; }
  const crit = rng() * 100 < s.crit;
  const dmg = crit ? Math.round(s.dmg * 1.6) : s.dmg;
  def.hp = Math.max(0, def.hp - dmg); shake = crit ? 7 : 3;
  if (atk.side === 'hero') stats.damage += dmg;
  floater(def.x, def.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd94d' : '#ff6b57', crit ? 30 : 24);
  if (label) floater(atk.x, atk.y, label, '#ffb347', 17);
  effects.push({ kind: 'burst', x: def.px, y: def.py - 14, color: crit ? '#ffd94d' : '#ff8a5c', t: 0, ttl: 420 });
  crit ? sfx.crit() : sfx.hit();
  log(`${atk.name} hit ${def.name} for ${dmg}${crit ? ' (critical!)' : ''}.`);
  gainXp(atk, def.hp <= 0 ? 55 : 22);
  if (def.hp <= 0) { sfx.death(); floater(def.x, def.y, 'FALLEN', '#e04a3a', 22);
    log(`${def.name} has fallen!`);
    if (def.side === 'foe') stats.kills++; else stats.losses++; }
  await sleep(520);
}
async function doAttack(atk, def) {
  const f = forecast(map, atk, def);
  await strikeAnim(atk, def);
  if (checkEnd()) return;
  if (f.counter && def.hp > 0 && atk.hp > 0) { log(`${def.name} counterattacks!`); await strikeAnim(def, atk); }
  if (checkEnd()) return;
  if (f.doubles && def.hp > 0 && atk.hp > 0) { floater(atk.x, atk.y, 'FOLLOW-UP!', '#7fe0d4', 18); await strikeAnim(atk, def); }
  else if (f.counterDoubles && def.hp > 0 && atk.hp > 0) await strikeAnim(def, atk);
  checkEnd();
}
async function doAbility(u, tx, ty) {
  const name = u.ability.name;
  u.cd = u.ability.cd;
  log(`${u.name} uses ${name}!`);
  if (name === 'Mend') {
    const ally = unitAt(units, tx, ty); if (!ally) return;
    const healed = Math.min(14, ally.maxHp - ally.hp); ally.hp += healed;
    floater(ally.x, ally.y, '+' + healed + ' HP', '#8fd07a', 24); sfx.heal();
    effects.push({ kind: 'ring', x: ally.px, y: ally.py, color: '#8fd07a', t: 0, ttl: 700 });
    gainXp(u, 30); await sleep(650); return;
  }
  if (name === 'Sky Dive') {
    const foe = unitAt(units, tx, ty); if (!foe) return;
    floater(u.x, u.y, 'SKY DIVE!', '#7fd4e8', 20);
    await strikeAnim(u, foe, 1.5, 'SKY DIVE');
    if (foe.hp > 0) { const dx = Math.sign(foe.x - u.x), dy = Math.sign(foe.y - u.y);
      const nx = foe.x + dx, ny = foe.y + dy;
      if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !unitAt(units, nx, ny) && map[ny][nx] !== 'w') {
        foe.x = nx; foe.y = ny; const c = tileCenter(nx, ny); foe.px = c.x; foe.py = c.y;
        floater(nx, ny, 'KNOCKED BACK', '#cfd6e4', 16); } }
    checkEnd(); return;
  }
  // Area abilities: Cleave / Quake centre on the user, Volley / Nova on a tile.
  const cx = (name === 'Cleave' || name === 'Quake') ? u.x : tx;
  const cy = (name === 'Cleave' || name === 'Quake') ? u.y : ty;
  const mult = name === 'Cleave' ? 0.7 : name === 'Quake' ? 0.6 : name === 'Volley' ? 0.6 : 0.8;
  const ctr = tileCenter(cx, cy);
  effects.push({ kind: name === 'Volley' ? 'volley' : 'boom', x: ctr.x, y: ctr.y, color: '#ff9a3d', t: 0, ttl: 800 });
  name === 'Volley' ? sfx.bow() : sfx.boom(); shake = 6;
  await sleep(430);
  const victims = abilityTiles(u, cx, cy).map(t => unitAt(units, t.x, t.y))
    .filter(v => v && v.side !== u.side);
  for (const v of victims) {
    const wasAlive = v.hp > 0;
    await strikeAnim(u, v, mult, name.toUpperCase());
    if (wasAlive && v.hp > 0 && name === 'Ember Nova') { v.status.burn = 2; floater(v.x, v.y, 'BURNING 🔥', '#ff9a3d', 16); }
    if (wasAlive && v.hp > 0 && name === 'Quake') { v.status.stun = 1; floater(v.x, v.y, 'STUNNED 💫', '#ffd94d', 16); }
    if (checkEnd()) return;
  }
  if (!victims.length) log(`${name} found no targets.`);
}
function finishUnit(u) {
  u.acted = true; selected = null; selMode = 'idle'; reach = null;
  if (phase === 'player' && heroes().every(h => h.acted) && !over) log('All heroes have acted — End Turn (E).');
}
function selectUnit(u) {
  selected = u; selMode = 'move'; reach = reachable(map, units, u);
  u.homeX = u.x; u.homeY = u.y; cursor = { x: u.x, y: u.y }; sfx.select();
}
async function playerMoveTo(x, y) {
  if (!selected || busy) return;
  const path = pathTo(reach, x, y); if (!path) return;
  busy = true; await animatePath(selected, path); busy = false;
  selMode = 'menu'; sfx.confirm();
}
async function playerAction(kind, tx, ty) {
  if (!selected || busy) return;
  const u = selected; busy = true; selMode = 'idle';
  if (kind === 'attack') { const foe = unitAt(units, tx, ty); if (foe) await doAttack(u, foe); }
  else if (kind === 'ability') await doAbility(u, tx, ty);
  busy = false; finishUnit(u);
}
async function endPlayerTurn() {
  if (phase !== 'player' || busy || over) return;
  selected = null; selMode = 'idle'; reach = null; phase = 'enemy'; busy = true;
  showBanner('ENEMY PHASE', 'The ash host moves…', '#ff6b57'); sfx.enemyTurn();
  await sleep(950);
  const order = foes().sort((a, b) => b.spd - a.spd);
  for (const foe of order) {
    if (over || foe.hp <= 0) continue;
    if (foe.status.stun) { foe.status.stun = 0; floater(foe.x, foe.y, 'STUNNED 💫', '#ffd94d', 18); log(`${foe.name} is stunned and loses its turn.`); await sleep(650); continue; }
    if (foe.status.burn) { foe.status.burn--; foe.hp = Math.max(0, foe.hp - 4);
      floater(foe.x, foe.y, '🔥 -4', '#ff9a3d', 20); log(`${foe.name} burns for 4.`); await sleep(500);
      if (foe.hp <= 0) { stats.kills++; log(`${foe.name} burned away!`); if (checkEnd()) break; continue; } }
    selected = foe;
    const plan = planEnemy(map, units, foe, rng);
    if (plan) {
      await animatePath(foe, plan.path);
      if (plan.kind === 'attack' && plan.target && plan.target.hp > 0) await doAttack(foe, plan.target);
      else if (plan.kind === 'ability') await doAbility(foe, plan.tx, plan.ty);
      else await sleep(240);
    }
    foe.acted = true;
    if (checkEnd()) break;
    await sleep(200);
  }
  selected = null; busy = false;
  if (over) return;
  turn++; phase = 'player';
  for (const u of units) { u.acted = false; if (u.cd > 0) u.cd--; }
  for (const h of heroes()) {
    if (map[h.y][h.x] === 't' && h.hp < h.maxHp) { h.hp = Math.min(h.maxHp, h.hp + 6);
      floater(h.x, h.y, 'FORT +6 HP', '#8fd07a', 17); }
    if (h.status.burn) { h.status.burn--; h.hp = Math.max(1, h.hp - 4); floater(h.x, h.y, '🔥 -4', '#ff9a3d', 20); }
    if (h.status.stun) { h.status.stun = 0; h.acted = true; floater(h.x, h.y, 'STUNNED 💫', '#ffd94d', 18); }
  }
  showBanner('PLAYER PHASE', 'Turn ' + turn + ' — ' + objective, '#7fe0d4'); sfx.turn();
  log('— Turn ' + turn + ' —');
}

// ---------- drawing ----------
function drawBackdrop(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#241a33'); g.addColorStop(0.45, '#3a2438'); g.addColorStop(1, '#1c1626');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f7e3b0'; ctx.beginPath(); ctx.arc(1190, 52, 26, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(36,26,51,0.85)'; ctx.beginPath(); ctx.arc(1202, 44, 22, 0, 7); ctx.fill();
  for (let i = 0; i < 46; i++) {
    const x = (i * 173 + Math.sin(t / 900 + i) * 14 + W) % W, y = (i * 97 + t / (26 + i % 7)) % H;
    ctx.fillStyle = `rgba(255,${140 + (i % 5) * 18},60,${0.25 + 0.35 * Math.abs(Math.sin(t / 500 + i))})`;
    ctx.beginPath(); ctx.arc(x, H - y, 1.6 + (i % 3), 0, 7); ctx.fill();
  }
}
function drawBoard(t) {
  ctx.save(); ctx.translate(OX, OY);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, -6, -4, COLS * TILE + 12, ROWS * TILE + 14, 14); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, map[y][x], x, y, TILE, t);
  // threat overlay
  if (showThreat && screen === 'battle') {
    ctx.fillStyle = 'rgba(224,74,58,0.20)';
    const seen = new Set();
    for (const f of foes()) for (const k of threatTiles(map, units, f)) {
      if (seen.has(k)) continue; seen.add(k);
      const [x, y] = k.split(',').map(Number); ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // movement range + attack reach from selected
  if (selected && selMode === 'move' && reach) {
    for (const node of reach.values()) {
      ctx.fillStyle = 'rgba(70,160,255,0.38)'; ctx.fillRect(node.x * TILE + 2, node.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,210,255,0.8)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(node.x * TILE + 2.5, node.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    const atk = new Set();
    for (const node of reach.values()) for (const f of targetsFrom(units, selected, node.x, node.y)) atk.add(key(f.x, f.y));
    ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
    for (const k of atk) { const [x, y] = k.split(',').map(Number); ctx.strokeRect(x * TILE + 4, y * TILE + 4, TILE - 8, TILE - 8); }
    // path preview to hover
    const path = pathTo(reach, hover.x, hover.y);
    if (path && path.length > 1) {
      ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 4; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
      ctx.beginPath(); path.forEach((p, i) => { const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
        i ? ctx.lineTo(cx, cy) : ctx.moveTo(cx, cy); }); ctx.stroke(); ctx.setLineDash([]);
      const last = path[path.length - 1];
      ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(last.x * TILE + TILE / 2, last.y * TILE + TILE / 2, 6, 0, 7); ctx.fill();
    }
  }
  // targeting overlays
  if (selected && (selMode === 'attack' || selMode === 'ability')) {
    const range = selMode === 'attack' ? selected.rng : abilityRange(selected);
    const pulse = 0.5 + 0.3 * Math.sin(t / 160);
    for (const u of units) {
      if (u.hp <= 0) continue;
      const want = selMode === 'ability' && selected.ability.name === 'Mend' ? u.side === selected.side : u.side !== selected.side;
      const d = dist(selected, u);
      if (want && d >= range[0] && d <= range[1]) {
        ctx.fillStyle = `rgba(255,60,40,${pulse * 0.45})`; ctx.fillRect(u.x * TILE + 2, u.y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3; ctx.strokeRect(u.x * TILE + 4, u.y * TILE + 4, TILE - 8, TILE - 8);
      }
    }
    if (selMode === 'ability' && ['Volley', 'Ember Nova'].includes(selected.ability.name)) {
      ctx.fillStyle = 'rgba(255,150,50,0.4)';
      for (const tl of abilityTiles(selected, hover.x, hover.y)) ctx.fillRect(tl.x * TILE + 2, tl.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  // cursor + hover
  ctx.strokeStyle = 'rgba(255,233,176,0.95)'; ctx.lineWidth = 2.5;
  ctx.strokeRect(cursor.x * TILE + 3, cursor.y * TILE + 3, TILE - 6, TILE - 6);
  ctx.restore();
  // units (sorted by row for depth)
  for (const u of [...units].filter(u => u.hp > 0).sort((a, b) => a.py - b.py)) {
    if (selected === u) {
      ctx.strokeStyle = u.side === 'hero' ? '#7fe0d4' : '#ff6b57'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(u.px, u.py + 26, 27 + Math.sin(t / 200) * 2, 10, 0, 0, 7); ctx.stroke();
    }
    drawUnit(ctx, u, u.px, u.py, TILE, t, { swing: u.swing ? Math.min(1, u.swing += 0.06) : 0 });
    if (u.side === 'hero' && !u.acted && phase === 'player' && !over) {
      ctx.fillStyle = '#ffd94d'; ctx.beginPath();
      const bobY = u.py - 52 + Math.sin(t / 240 + u.id) * 3;
      ctx.moveTo(u.px - 6, bobY); ctx.lineTo(u.px + 6, bobY); ctx.lineTo(u.px, bobY + 8); ctx.closePath(); ctx.fill();
    }
  }
}
function drawEffects(dt) {
  for (const e of effects) {
    e.t += dt; const k = e.t / e.ttl; if (k > 1) continue;
    if (e.kind === 'proj') {
      const x = e.x1 + (e.x2 - e.x1) * k, y = e.y1 + (e.y2 - e.y1) * k - Math.sin(k * Math.PI) * 42;
      ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
      ctx.strokeStyle = e.color; ctx.lineWidth = 2.5; ctx.beginPath();
      ctx.moveTo(x - (e.x2 - e.x1) * 0.09, y - (e.y2 - e.y1) * 0.09 + 8); ctx.lineTo(x, y); ctx.stroke();
    } else if (e.kind === 'burst' || e.kind === 'boom' || e.kind === 'volley') {
      const R = (e.kind === 'burst' ? 34 : 138) * Math.min(1, k * 1.6);
      const g = ctx.createRadialGradient(e.x, e.y, 4, e.x, e.y, R);
      g.addColorStop(0, 'rgba(255,240,190,' + (0.95 - k * 0.8) + ')');
      g.addColorStop(0.55, 'rgba(255,130,40,' + (0.8 - k * 0.65) + ')');
      g.addColorStop(1, 'rgba(200,50,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, R, 0, 7); ctx.fill();
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + e.x;
        ctx.fillStyle = 'rgba(255,190,80,' + (1 - k) + ')';
        ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * R * (0.5 + (i % 4) * 0.16),
          e.y + Math.sin(a) * R * 0.7 - k * 26, 3.2, 0, 7); ctx.fill(); }
      if (e.kind === 'volley') for (let i = 0; i < 9; i++) {
        ctx.strokeStyle = 'rgba(255,233,176,' + (1 - k) + ')'; ctx.lineWidth = 2.5;
        const ax = e.x - 70 + i * 17, ay = e.y - 110 + k * 110 + (i % 3) * 12;
        ctx.beginPath(); ctx.moveTo(ax - 12, ay - 26); ctx.lineTo(ax, ay); ctx.stroke(); }
    } else if (e.kind === 'ring') {
      ctx.strokeStyle = e.color; ctx.lineWidth = 3.5; ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 22, 12 + k * 34, 5 + k * 13, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  effects = effects.filter(e => e.t < e.ttl);
  for (const f of floaters) {
    f.t += dt; const k = f.t / f.ttl; if (k > 1) continue;
    ctx.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
    ctx.font = `800 ${f.size}px Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(16,12,20,0.9)';
    const y = f.y - k * 44; ctx.strokeText(f.s, f.x, y); ctx.fillStyle = f.color; ctx.fillText(f.s, f.x, y);
    ctx.globalAlpha = 1;
  }
  floaters = floaters.filter(f => f.t < f.ttl);
}
function affIcon(a) { return a === 'Ember' ? '🔥 Ember' : a === 'Verdant' ? '🌿 Verdant' : '🪨 Stone'; }
function drawUnitCard(u, x, y, w) {
  panel(ctx, x, y, w, 198, (u.side === 'hero' ? '◆ ' : '✦ ') + u.name.toUpperCase() + '  ·  Lv ' + u.level);
  drawUnit(ctx, { ...u, acted: false }, x + 52, y + 86, 84, performance.now());
  text(ctx, u.className, x + 104, y + 46, 19, '#fff6e0', 'left', true);
  text(ctx, affIcon(u.affinity) + '  ·  ' + u.weapon, x + 104, y + 70, 13.5, '#cfc4ae');
  const bw = w - 126;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x + 104, y + 84, bw, 13, 6); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#5ec95e' : u.hp / u.maxHp > 0.25 ? '#e8b64c' : '#e04a3a';
  rr(ctx, x + 104, y + 84, bw * Math.max(0, u.hp / u.maxHp), 13, 6); ctx.fill();
  text(ctx, `HP ${u.hp}/${u.maxHp}`, x + 104 + bw / 2, y + 91, 12, '#fff', 'center', true);
  const statsLine = `ATK ${u.atk}  DEF ${u.def}  SPD ${u.spd}  MOV ${u.mov}  RNG ${u.rng[0]}${u.rng[1] > u.rng[0] ? '–' + u.rng[1] : ''}`;
  text(ctx, statsLine, x + 104, y + 116, 13.5, '#f3e9d2', 'left', true);
  if (u.side === 'hero') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr(ctx, x + 104, y + 128, bw, 8, 4); ctx.fill();
    ctx.fillStyle = '#e8b64c'; rr(ctx, x + 104, y + 128, bw * u.xp / 100, 8, 4); ctx.fill();
    text(ctx, `XP ${u.xp}/100`, x + 104 + bw - 2, y + 132, 11, '#e8b64c', 'right', true);
  }
  const abEnd = wrapText(`✦ ${u.ability.name}${u.cd > 0 ? ' (ready in ' + u.cd + ')' : ' (ready)'} — ${u.ability.desc}`,
    x + 16, y + 150, w - 32, 13, u.cd > 0 ? '#9a94a8' : '#ffb347');
  const terr = terrainAt(map, u.x, u.y);
  text(ctx, `Terrain: ${terr.name} — ${terr.desc}`, x + 16, Math.max(y + 176, abEnd + 19), 12.5, '#a8e0d8');
}
function drawForecast(atk, def, x, y, w) {
  const f = forecast(map, atk, def);
  panel(ctx, x, y, w, 134, '⚔  COMBAT FORECAST');
  const col = (u, cx, title) => {
    text(ctx, title, cx, y + 42, 12, '#9a94a8', 'center', true);
    text(ctx, u.name, cx, y + 62, 16, '#fff6e0', 'center', true);
    text(ctx, `HP ${u.hp}/${u.maxHp}`, cx, y + 84, 13.5, '#cfc4ae', 'center');
  };
  col(atk, x + w * 0.25, 'ATTACKER'); col(def, x + w * 0.75, 'DEFENDER');
  text(ctx, '➤', x + w / 2, y + 62, 22, '#e8b64c', 'center', true);
  const affTxt = f.main.aff > 0 ? '  ·  affinity advantage!' : f.main.aff < 0 ? '  ·  affinity disadvantage' : '';
  text(ctx, `${atk.name}: ${f.main.dmg} dmg ×${f.doubles ? 2 : 1} · ${f.main.hit}% hit · ${f.main.crit}% crit${affTxt}`,
    x + w / 2, y + 108, 14.5, f.lethal ? '#ffd94d' : '#f3e9d2', 'center', true);
  text(ctx, f.counter ? `${def.name} counters: ${f.counter.dmg} dmg ×${f.counterDoubles ? 2 : 1} · ${f.counter.hit}% hit`
      : `${def.name} cannot counter from this range`,
    x + w / 2, y + 130, 13.5, f.counterLethal ? '#ff6b57' : '#a8e0d8', 'center', f.counterLethal);
  if (f.lethal) text(ctx, '☠ LETHAL — this should finish them!', x + w / 2, y + 148 - 14, 13, '#ffd94d', 'center', true);
}
function drawSidePanel(t) {
  const x = 850, w = 412;
  // turn order ribbon
  panel(ctx, x, 86, w, 88, 'TURN ORDER  ·  fastest first');
  const order = units.filter(u => u.hp > 0).sort((a, b) => b.spd - a.spd || a.id - b.id);
  order.forEach((u, i) => {
    const cx = x + 30 + (i % 8) * 49, cy = 86 + 44 + Math.floor(i / 8) * 0 + (i >= 8 ? 0 : 0);
    const row = Math.floor(i / 8), cyy = 86 + 40 + row * 34;
    ctx.globalAlpha = u.acted ? 0.35 : 1;
    ctx.fillStyle = u.side === 'hero' ? '#1f6f6b' : '#7e2434';
    ctx.beginPath(); ctx.arc(cx, cyy, 15, 0, 7); ctx.fill();
    ctx.strokeStyle = selected === u ? '#ffd94d' : 'rgba(232,182,76,0.7)'; ctx.lineWidth = selected === u ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(cx, cyy, 15, 0, 7); ctx.stroke();
    text(ctx, u.name.replace('Ser ', '').replace('Sister ', '')[0], cx, cyy - 3, 13, '#fff', 'center', true);
    text(ctx, '' + u.spd, cx, cyy + 9, 9.5, '#ffe9b0', 'center', true);
    ctx.globalAlpha = 1;
  });
  // context panel
  const hoverUnit = unitAt(units, hover.x, hover.y);
  let py = 184;
  if (selected && (selMode === 'attack') && hoverUnit && hoverUnit.side !== selected.side) {
    drawForecast(selected, hoverUnit, x, py, w); py += 142;
    drawUnitCard(selected, x, py, w); py += 206;
  } else if (selected) { drawUnitCard(selected, x, py, w); py += 206; }
  else if (hoverUnit) { drawUnitCard(hoverUnit, x, py, w); py += 206; }
  else {
    panel(ctx, x, py, w, 150, 'OBJECTIVE');
    wrapText(objective, x + 16, py + 48, w - 32, 16, '#f3e9d2');
    text(ctx, `Heroes standing: ${heroes().length}    Foes remaining: ${foes().length}`, x + 16, py + 104, 15, '#a8e0d8', 'left', true);
    text(ctx, 'Click a hero (gold ▼ = ready). Blue = move, red outline = can strike.', x + 16, py + 128, 13, '#cfc4ae');
    py += 160;
  }
  // action menu / hints
  if (selected && selMode === 'menu' && phase === 'player' && !busy) {
    const targets = targetsFrom(units, selected, selected.x, selected.y);
    const abRange = abilityRange(selected);
    const abTargets = selected.ability.name === 'Mend'
      ? heroes().filter(h => dist(selected, h) <= 2 && h.hp < h.maxHp)
      : units.filter(u => u.hp > 0 && u.side !== selected.side && dist(selected, u) >= abRange[0] && dist(selected, u) <= abRange[1] + 1);
    const bw2 = (w - 24) / 2;
    buttons.push({ ...button(ctx, x, py, bw2, 44, `⚔ Attack${targets.length ? ' (' + targets.length + ')' : ''}`,
      { disabled: !targets.length, hot: mouseIn(x, py, bw2, 44) }), id: 'attack' });
    buttons.push({ ...button(ctx, x + bw2 + 12, py, bw2, 44, `✦ ${selected.ability.name}${selected.cd ? ' (' + selected.cd + ')' : ''}`,
      { disabled: selected.cd > 0 || !abTargets.length, hot: mouseIn(x + bw2 + 12, py, bw2, 44) }), id: 'ability' });
    buttons.push({ ...button(ctx, x, py + 54, bw2, 40, '↩ Undo move', { hot: mouseIn(x, py + 54, bw2, 40) }), id: 'undo' });
    buttons.push({ ...button(ctx, x + bw2 + 12, py + 54, bw2, 40, '⏳ Wait', { hot: mouseIn(x + bw2 + 12, py + 54, bw2, 40) }), id: 'wait' });
    py += 106;
  } else if (selected && (selMode === 'attack' || selMode === 'ability') && py < 455) {
    panel(ctx, x, py, w, 52);
    text(ctx, selMode === 'attack' ? 'Choose a highlighted foe — forecast above. Esc to go back.'
      : `✦ ${selected.ability.name}: ${selected.ability.desc}`, x + w / 2, py + 26, 13.5, '#ffb347', 'center', true);
    py += 62;
  } else if (selected && selMode === 'move') {
    panel(ctx, x, py, w, 52);
    text(ctx, `Blue tiles: ${selected.name} can move ${selected.mov}. Click one (or stay & act).`,
      x + w / 2, py + 26, 13.5, '#a8d8ff', 'center', true);
    py += 62;
  }
  // log + end turn pinned to bottom of panel column
  panel(ctx, x, 520, w, 78, 'BATTLE LOG');
  logLines.slice(0, 3).forEach((s, i) => text(ctx, '· ' + s, x + 14, 520 + 36 + i * 16, 12.5, i ? '#b8ae98' : '#f3e9d2'));
  const canEnd = phase === 'player' && !busy && !over;
  buttons.push({ ...button(ctx, x, 606, 250, 48, phase === 'enemy' ? '⏳ Enemy phase…' : '⏭  END TURN  (E)',
    { disabled: !canEnd, hot: canEnd && mouseIn(x, 606, 250, 48), size: 17 }), id: 'endturn' });
  buttons.push({ ...button(ctx, x + 262, 606, 150, 48, showThreat ? '👁 Threat ON' : '👁 Threat',
    { hot: mouseIn(x + 262, 606, 150, 48), size: 14 }), id: 'threat' });
}
function wrapText(s, x, y, maxW, size, color) {
  ctx.font = `${size}px Georgia, serif`; const words = s.split(' '); let line = '', yy = y;
  for (const word of words) { if (ctx.measureText(line + word).width > maxW) { text(ctx, line, x, yy, size, color); line = ''; yy += size + 5; } line += word + ' '; }
  if (line) text(ctx, line, x, yy, size, color);
  return yy;
}
const mouseIn = (x, y, w, h) => mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
function drawTopBar() {
  ctx.fillStyle = 'rgba(20,16,28,0.88)'; ctx.fillRect(0, 0, W, 76);
  ctx.strokeStyle = 'rgba(232,182,76,0.5)'; ctx.beginPath(); ctx.moveTo(0, 76); ctx.lineTo(W, 76); ctx.stroke();
  text(ctx, '🔥 EMBERFALL TACTICS', 20, 30, 25, '#ffd94d', 'left', true);
  text(ctx, missionTitle, 20, 58, 14, '#cfc4ae');
  const phaseTxt = over ? (over === 'win' ? 'VICTORY' : 'DEFEAT') : phase === 'player' ? '◆ PLAYER PHASE' : '✦ ENEMY PHASE';
  ctx.fillStyle = phase === 'player' ? 'rgba(31,111,107,0.9)' : 'rgba(126,36,52,0.9)';
  rr(ctx, 520, 14, 240, 48, 12); ctx.fill();
  text(ctx, phaseTxt, 640, 30, 18, '#fff', 'center', true);
  text(ctx, 'Turn ' + turn + '  ·  foes left ' + foes().length, 640, 52, 12.5, '#ffe9b0', 'center');
  const icons = [['help', '❓ Help'], ['pause', paused ? '▶ Resume' : '⏸ Pause'],
                 ['mute', isMuted() ? '🔇 Muted' : '🔊 Sound'], ['restart', '↻ Restart']];
  icons.forEach(([id, label], i) => {
    const bx = 850 + i * 104;
    buttons.push({ ...button(ctx, bx, 16, 98, 44, label, { hot: mouseIn(bx, 16, 98, 44), size: 13.5 }), id });
  });
  text(ctx, 'Click hero → blue move → Attack / Ability / Wait · Tab next hero · E end turn · T threat · H help',
    18, 688, 13.5, '#9a94a8');
  const terr = terrainAt(map, hover.x, hover.y);
  text(ctx, `Tile: ${terr.name} — ${terr.desc}`, 1262, 688, 13.5, '#a8e0d8', 'right');
}
function drawBanner(t) {
  if (!banner || t > banner.until) return;
  const remain = banner.until - t, a = Math.min(1, remain / 350);
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(18,14,26,0.82)'; rr(ctx, W / 2 - 330, 250, 660, banner.sub ? 96 : 72, 16); ctx.fill();
  ctx.strokeStyle = banner.color; ctx.lineWidth = 2; rr(ctx, W / 2 - 330, 250, 660, banner.sub ? 96 : 72, 16); ctx.stroke();
  text(ctx, banner.s, W / 2, banner.sub ? 284 : 286, 40, banner.color, 'center', true);
  if (banner.sub) text(ctx, banner.sub, W / 2, 320, 16, '#f3e9d2', 'center');
  ctx.globalAlpha = 1;
}
function drawEndOverlay() {
  if (!over) return;
  ctx.fillStyle = 'rgba(14,10,20,0.66)'; ctx.fillRect(0, 76, W, H - 76);
  const x = W / 2 - 300, y = 168, w = 600, h = 380;
  panel(ctx, x, y, w, h);
  const win = over === 'win';
  text(ctx, win ? '🏆 VICTORY!' : '💀 DEFEAT', W / 2, y + 56, 46, win ? '#ffd94d' : '#ff6b57', 'center', true);
  const stars = win ? (stats.losses === 0 ? 3 : stats.losses === 1 ? 2 : 1) : 0;
  text(ctx, win ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'The embers gutter…', W / 2, y + 104, 34, '#ffd94d', 'center');
  text(ctx, win ? (mode === 'campaign' && missionIdx < 2 ? 'The road to Emberfall opens further.' :
      mode === 'campaign' ? 'Vesskar has fallen. The realm breathes again!' : 'Skirmish won. Try another seed!')
    : 'Ser Alden has fallen. Regroup and try again.', W / 2, y + 142, 16, '#f3e9d2', 'center');
  const rows = [['Turns taken', turn], ['Foes defeated', stats.kills], ['Heroes fallen', stats.losses],
    ['Damage dealt', stats.damage], ['Heroes standing', heroes().length + ' / 6']];
  rows.forEach(([k, v], i) => {
    text(ctx, k, x + 150, y + 186 + i * 30, 16, '#cfc4ae');
    text(ctx, '' + v, x + w - 150, y + 186 + i * 30, 16, '#fff6e0', 'right', true);
  });
  if (win && mode === 'campaign' && missionIdx < 2)
    buttons.push({ ...button(ctx, W / 2 - 250, y + h - 64, 240, 48, '➤ Next Mission', { hot: mouseIn(W / 2 - 250, y + h - 64, 240, 48), size: 17 }), id: 'next' });
  buttons.push({ ...button(ctx, win && mode === 'campaign' && missionIdx < 2 ? W / 2 + 10 : W / 2 - 120,
    y + h - 64, 240, 48, win ? '↻ Play Again' : '↻ Retry Mission',
    { hot: mouseIn(W / 2 + 10, y + h - 64, 240, 48), size: 17 }), id: 'again' });
}
function drawHelp() {
  if (!help) return;
  ctx.fillStyle = 'rgba(12,9,18,0.78)'; ctx.fillRect(0, 0, W, H);
  const x = 190, y = 60, w = 900, h = 600;
  panel(ctx, x, y, w, h, 'HOW TO PLAY — EMBERFALL TACTICS');
  const lines = [
    ['Goal', 'Rout the enemy force (Mission III: defeat Warlord Vesskar). If Ser Alden ♛ falls, you lose.'],
    ['Your turn', 'Click a hero with a gold ▼. Blue tiles are movement (terrain costs apply); red outlines are foes you could strike after moving. Click a tile, then Attack, use your ✦ Ability, Undo, or Wait.'],
    ['Forecast', 'Hovering a foe while targeting shows damage, hit %, crit % and the counterattack — check it before you commit. Faster units (SPD +4) strike twice.'],
    ['Terrain', 'Cinderwood +2 DEF/+15 avoid · Ashpeak +3 DEF · Fort +3 DEF and heals 6/turn · Ember Vent +3 ATK · Glasswater blocks all but flyers.'],
    ['Affinity', '🔥 Ember beats 🌿 Verdant beats 🪨 Stone beats 🔥 Ember: +2 ATK, +10 hit, +5 crit.'],
    ['Abilities', 'Cleave, Volley, Ember Nova (Burning), Mend, Sky Dive (knockback), Quake (Stun) — each on its own cooldown.'],
    ['Growth', 'Heroes earn XP for fighting and level up; levels carry through the 3-mission campaign.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · Esc back · Tab next hero · E end turn · T enemy threat · M mute · P pause · R restart.'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, x + 28, y + 66 + i * 62, 16, '#e8b64c', 'left', true);
    wrapText(v, x + 150, y + 66 + i * 62, w - 185, 15, '#f3e9d2');
  });
  buttons.push({ ...button(ctx, W / 2 - 110, y + h - 62, 220, 46, 'Close  (H)', { hot: mouseIn(W / 2 - 110, y + h - 62, 220, 46), size: 16 }), id: 'closehelp' });
}
function drawTitle(t) {
  // living backdrop: mission I board, dimmed
  if (!units.length) { map = MISSIONS[0].map;
    units = [...MISSIONS[0].heroes.map(([c, n, x, y]) => makeUnit(c, n, 'hero', x, y)),
             ...MISSIONS[0].foes.map(([c, n, x, y]) => makeUnit(c, n, 'foe', x, y))]; }
  drawBoard(t);
  ctx.fillStyle = 'rgba(16,11,24,0.62)'; ctx.fillRect(0, 0, W, H);
  text(ctx, '🔥', W / 2, 96, 44, '#ffb347', 'center');
  ctx.font = '800 76px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(30,10,10,0.9)'; ctx.strokeText('EMBERFALL TACTICS', W / 2, 162);
  const g = ctx.createLinearGradient(0, 120, 0, 205);
  g.addColorStop(0, '#ffe9b0'); g.addColorStop(0.55, '#ffb347'); g.addColorStop(1, '#e05a2b');
  ctx.fillStyle = g; ctx.fillText('EMBERFALL TACTICS', W / 2, 162);
  text(ctx, 'Six heroes. Three battlefields. One ember tyrant.', W / 2, 218, 20, '#f3e9d2', 'center');
  text(ctx, 'Turn-based tactics: movement ranges, combat forecasts, terrain, abilities, affinities and a thinking enemy AI.',
    W / 2, 248, 15, '#cfc4ae', 'center');
  const bx = W / 2 - 190;
  buttons.push({ ...button(ctx, bx, 286, 380, 56, '⚔  CAMPAIGN — 3 Missions', { hot: mouseIn(bx, 286, 380, 56), size: 19 }), id: 'campaign' });
  buttons.push({ ...button(ctx, bx, 356, 380, 50, '🎲  SKIRMISH — Seed ' + seed, { hot: mouseIn(bx, 356, 380, 50), size: 17 }), id: 'skirmish' });
  buttons.push({ ...button(ctx, bx, 418, 380, 50, '❓  HOW TO PLAY', { hot: mouseIn(bx, 418, 380, 50), size: 17 }), id: 'help' });
  // roster strip
  panel(ctx, 140, 508, 1000, 168, 'YOUR COMPANY');
  ['knight','archer','mage','cleric','lancer','warden'].forEach((cls, i) => {
    const cx = 140 + 92 + i * 164;
    const demo = makeUnit(cls, '', 'hero', 0, 0);
    drawUnit(ctx, demo, cx, 584, 76, t + i * 300);
    text(ctx, CLASSES[cls].name, cx, 634, 14.5, '#fff6e0', 'center', true);
    text(ctx, '✦ ' + CLASSES[cls].ability.name, cx, 654, 12.5, '#ffb347', 'center');
  });
}
let lastT = performance.now();
function frame(t) {
  const dt = Math.min(50, t - lastT); lastT = t;
  buttons = [];
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.82; if (shake < 0.3) shake = 0; }
  drawBackdrop(t);
  if (screen === 'title') drawTitle(t);
  else { drawBoard(t); drawSidePanel(t); drawTopBar(); }
  drawEffects(dt);
  if (screen === 'battle') { drawBanner(t); drawEndOverlay(); }
  if (paused && screen === 'battle') {
    ctx.fillStyle = 'rgba(12,9,18,0.7)'; ctx.fillRect(0, 0, W, H);
    text(ctx, '⏸ PAUSED', W / 2, H / 2 - 20, 48, '#ffd94d', 'center', true);
    text(ctx, 'Press P or click Resume to continue.', W / 2, H / 2 + 34, 17, '#f3e9d2', 'center');
  }
  drawHelp();
  ctx.restore();
  requestAnimationFrame(frame);
}

// ---------- input ----------
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  mouse = { x: mx, y: my };
  const x = Math.floor((mx - OX) / TILE), y = Math.floor((my - OY) / TILE);
  if (x >= 0 && y >= 0 && x < COLS && y < ROWS) { hover = { x, y }; cursor = { x, y }; }
  return { mx, my };
}
async function clickTile(x, y) {
  if (screen !== 'battle' || busy || over || paused || help || phase !== 'player') return;
  const u = unitAt(units, x, y);
  if (selMode === 'move' && selected) {
    if (u === selected) { selMode = 'menu'; sfx.confirm(); return; }
    if (reach && reach.has(key(x, y))) { await playerMoveTo(x, y); return; }
    if (u && u.side === 'hero' && !u.acted) { selectUnit(u); return; }
    selected = null; selMode = 'idle'; reach = null; return;
  }
  if (selMode === 'attack' && selected) {
    if (u && u.side === 'foe' && dist(selected, u) >= selected.rng[0] && dist(selected, u) <= selected.rng[1]) {
      await playerAction('attack', x, y); return;
    }
    sfx.cancel(); return;
  }
  if (selMode === 'ability' && selected) {
    const [lo, hi] = abilityRange(selected), d = dist(selected, { x, y });
    const ok = selected.ability.name === 'Mend'
      ? (u && u.side === 'hero' && d <= hi)
      : (d >= lo && d <= hi && (['Volley', 'Ember Nova'].includes(selected.ability.name) || (u && u.side === 'foe')));
    if (ok) { await playerAction('ability', x, y); return; }
    sfx.cancel(); return;
  }
  if (selMode === 'idle' && u && u.side === 'hero' && !u.acted) selectUnit(u);
  else if (selMode === 'idle' && u) { selected = u; selMode = 'idle'; reach = null; sfx.select(); }
}
function pressButton(id) {
  audioInit();
  if (id === 'campaign') { carry = {}; startBattle(0, 'campaign'); }
  else if (id === 'skirmish') startBattle(0, 'skirmish');
  else if (id === 'help') help = true;
  else if (id === 'closehelp') help = false;
  else if (id === 'pause') paused = !paused;
  else if (id === 'mute') toggleMute();
  else if (id === 'restart') { if (mode === 'campaign' && missionIdx === 0) carry = {}; startBattle(missionIdx, mode); }
  else if (id === 'endturn') endPlayerTurn();
  else if (id === 'threat') { showThreat = !showThreat; sfx.select(); }
  else if (id === 'attack' && selected) { selMode = 'attack'; sfx.select();
    const t0 = targetsFrom(units, selected, selected.x, selected.y)[0];
    if (t0) { hover = { x: t0.x, y: t0.y }; cursor = { ...hover }; } }
  else if (id === 'ability' && selected) {
    if (['Cleave', 'Quake'].includes(selected.ability.name)) playerAction('ability', selected.x, selected.y);
    else { selMode = 'ability'; sfx.select(); }
  }
  else if (id === 'wait' && selected) { log(selected.name + ' waits.'); finishUnit(selected); sfx.confirm(); }
  else if (id === 'undo' && selected) {
    selected.x = selected.homeX; selected.y = selected.homeY;
    const c = tileCenter(selected.x, selected.y); selected.px = c.x; selected.py = c.y;
    reach = reachable(map, units, selected); selMode = 'move'; sfx.cancel();
  }
  else if (id === 'next') startBattle(missionIdx + 1, 'campaign');
  else if (id === 'again') startBattle(missionIdx, mode);
}
canvas.addEventListener('mousemove', tileFromEvent);
canvas.addEventListener('mousedown', e => {
  audioInit();
  const { mx, my } = tileFromEvent(e);
  const b = [...buttons].reverse().find(b => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
  if (b) { pressButton(b.id); return; }
  if (screen === 'battle' && mx >= OX && my >= OY && mx < OX + COLS * TILE && my < OY + ROWS * TILE)
    clickTile(hover.x, hover.y);
});
window.addEventListener('keydown', e => {
  audioInit();
  const k = e.key.toLowerCase();
  if (k === 'h') { help = !help; return; }
  if (k === 'm') { toggleMute(); return; }
  if (screen === 'title') { if (k === 'enter' || k === ' ') { carry = {}; startBattle(0, 'campaign'); } return; }
  if (k === 'p') { paused = !paused; return; }
  if (k === 'r') { pressButton('restart'); return; }
  if (paused || help) return;
  if (k === 'e') { endPlayerTurn(); return; }
  if (k === 't') { showThreat = !showThreat; return; }
  if (k === 'tab') { e.preventDefault();
    const ready = heroes().filter(h => !h.acted);
    if (ready.length) { const i = ready.indexOf(selected); selectUnit(ready[(i + 1) % ready.length]); } return; }
  if (k === 'escape') {
    if (selMode === 'attack' || selMode === 'ability') selMode = 'menu';
    else if (selMode === 'menu' || selMode === 'move') { selected = null; selMode = 'idle'; reach = null; }
    sfx.cancel(); return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) { e.preventDefault();
    cursor = { x: Math.max(0, Math.min(COLS - 1, cursor.x + dirs[k][0])),
               y: Math.max(0, Math.min(ROWS - 1, cursor.y + dirs[k][1])) };
    hover = { ...cursor }; return; }
  if (k === 'enter' || k === ' ') { e.preventDefault(); clickTile(cursor.x, cursor.y); }
});

// ---------- screenshot staging: real mid-game states ----------
function stageShot(n) {
  if (n === 1) {           // cover: Cinderwood, mage movement range + path, turn 3
    startBattle(1, 'campaign'); turn = 3;
    const place = (name, x, y, hp) => { const u = units.find(u => u.name === name);
      u.x = x; u.y = y; u.hp = hp; const c = tileCenter(x, y); u.px = c.x; u.py = c.y; return u; };
    place('Ser Alden', 4, 3, 27); place('Lyra', 3, 2, 24); place('Sister Wren', 3, 5, 26);
    place('Kite', 5, 1, 21); place('Bramm', 4, 6, 36);
    const pell = place('Pell', 3, 4, 19); pell.level = 2; pell.xp = 45;
    place('Ember Wraith', 7, 2, 18); place('Crag Brute', 7, 5, 31);
    units.find(u => u.cls === 'hexer').hp = 15;
    selectUnit(pell); hover = { x: 5, y: 4 }; cursor = { ...hover };
    log('Lyra hit Gloom Archer for 9.'); log('Ser Alden holds the Cinderwood (+2 DEF).');
    log('— Turn 3 —'); banner = null;
  } else if (n === 2) {    // forecast: knight vs the Warlord
    startBattle(2, 'campaign'); turn = 4;
    const place = (name, x, y, hp) => { const u = units.find(u => u.name === name);
      u.x = x; u.y = y; if (hp) u.hp = hp; const c = tileCenter(x, y); u.px = c.x; u.py = c.y; return u; };
    const alden = place('Ser Alden', 8, 3, 26); alden.level = 3; alden.atk += 2; alden.xp = 70;
    place('Lyra', 6, 2, 24); place('Pell', 6, 5, 22); place('Sister Wren', 5, 6, 26);
    place('Kite', 7, 1, 20); place('Bramm', 7, 5, 33);
    const boss = units.find(u => u.boss); boss.hp = 31;
    selected = alden; selMode = 'attack'; hover = { x: boss.x, y: boss.y }; cursor = { ...hover };
    log('Bramm stunned the Crag Brute with Quake!'); log('— Turn 4 —'); banner = null;
  } else if (n === 3) {    // enemy phase: hexer nova explodes among heroes
    startBattle(1, 'campaign'); turn = 3; phase = 'enemy';
    const place = (name, x, y, hp) => { const u = units.find(u => u.name === name);
      u.x = x; u.y = y; if (hp) u.hp = hp; const c = tileCenter(x, y); u.px = c.x; u.py = c.y; return u; };
    place('Ser Alden', 5, 3, 24); place('Lyra', 4, 3, 15); place('Pell', 5, 4, 13);
    place('Sister Wren', 3, 5, 26); place('Kite', 6, 1, 21); place('Bramm', 4, 6, 36);
    const hexer = units.find(u => u.cls === 'hexer'); place(hexer.name, 7, 4, 21);
    selected = hexer; selMode = 'idle';
    const ctr = tileCenter(5, 3);
    effects.push({ kind: 'boom', x: ctr.x, y: ctr.y, color: '#ff9a3d', t: 2600, ttl: 9000 });
    floater(5, 3, '-11', '#ff6b57', 26); floater(4, 3, '-9', '#ff6b57', 24);
    floater(5, 4, 'BURNING 🔥', '#ff9a3d', 18); floater(7, 4, 'EMBER NOVA', '#ffb347', 18);
    log('Hex Acolyte uses Ember Nova!'); log('Pell is Burning 🔥');
    banner = null; for (const f of floaters) f.ttl = 9000;
  } else if (n === 4) {    // victory over Vesskar
    startBattle(2, 'campaign'); turn = 6;
    const place = (name, x, y, hp) => { const u = units.find(u => u.name === name);
      u.x = x; u.y = y; if (hp) u.hp = hp; const c = tileCenter(x, y); u.px = c.x; u.py = c.y; return u; };
    const alden = place('Ser Alden', 8, 3, 19); alden.level = 3;
    place('Lyra', 6, 2, 18); place('Pell', 6, 5, 14); place('Sister Wren', 7, 6, 26);
    place('Kite', 9, 2, 16); place('Bramm', 8, 5, 28);
    for (const f of foes()) f.hp = 0;
    stats = { kills: 7, losses: 0, damage: 148 };
    selected = alden; log('Warlord Vesskar has fallen!'); banner = null;
    over = 'win';
  }
}
const shot = parseInt(params.get('shot') || '0', 10);
if (shot >= 1 && shot <= 4) stageShot(shot);
window.__ember = { get screen() { return screen; }, get units() { return units; },
  get phase() { return phase; }, get over() { return over; }, get busy() { return busy; },
  get selected() { return selected; }, get selMode() { return selMode; }, get turn() { return turn; },
  startBattle, clickTile, pressButton, endPlayerTurn, tileCenter, OX, OY, TILE };
requestAnimationFrame(frame);
