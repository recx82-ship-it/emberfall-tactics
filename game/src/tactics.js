// Emberfall Tactics — pure tactics logic: seeded RNG, movement ranges, combat
// forecasts (damage / hit / crit / counter), abilities and the enemy AI planner.
import { COLS, ROWS, TERRAIN, BEATS } from './data.js';

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export function terrainAt(map, x, y) { return TERRAIN[map[y][x]] || TERRAIN['.']; }
export function unitAt(units, x, y) { return units.find(u => u.hp > 0 && u.x === x && u.y === y) || null; }

// Dijkstra over terrain costs. Allies can be passed through, foes block,
// nobody may stop on an occupied tile. Returns Map key -> {x,y,cost,prev}.
export function reachable(map, units, unit) {
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  const seen = new Map([[key(unit.x, unit.y), start]]);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(map, x, y);
      const step = unit.fly ? 1 : t.move;
      if (step > 20) continue;
      const occ = unitAt(units, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const k = key(x, y), old = seen.get(k);
      if (!old || cost < old.cost) { const node = { x, y, cost, prev: cur }; seen.set(k, node); queue.push(node); }
    }
  }
  for (const [k, node] of [...seen]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) seen.delete(k);
  }
  return seen;
}
export function pathTo(reach, x, y) {
  let node = reach.get(key(x, y)); if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}
// Every tile a unit could attack after moving (for the red threat overlay).
export function threatTiles(map, units, unit) {
  const out = new Set();
  for (const node of reachable(map, units, unit).values())
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - node.x) + Math.abs(y - node.y);
      if (d >= unit.rng[0] && d <= unit.rng[1]) out.add(key(x, y));
    }
  return out;
}
export function targetsFrom(units, unit, x, y, range = unit.rng) {
  return units.filter(u => u.hp > 0 && u.side !== unit.side &&
    Math.abs(u.x - x) + Math.abs(u.y - y) >= range[0] &&
    Math.abs(u.x - x) + Math.abs(u.y - y) <= range[1]);
}
export function affinityMod(atk, def) {
  if (BEATS[atk.affinity] === def.affinity) return 1;
  if (BEATS[def.affinity] === atk.affinity) return -1;
  return 0;
}
// One strike's numbers. Mage-type tomes ignore half of DEF; ember vents add ATK.
export function strike(map, atk, def, mult = 1) {
  const vent = map[atk.y][atk.x] === 'e' ? 3 : 0;
  const aff = affinityMod(atk, def);
  const pierce = (atk.glyph === 'staff') ? Math.floor(def.def / 2) : def.def;
  const cover = terrainAt(map, def.x, def.y);
  const raw = (atk.atk + vent + aff * 2 - pierce - cover.def) * mult;
  const dmg = Math.max(1, Math.round(raw));
  const hit = Math.max(35, Math.min(99, atk.hit + aff * 10 - cover.avo - Math.max(0, def.spd - atk.spd) * 2));
  const crit = Math.max(0, Math.min(60, atk.crit + aff * 5));
  return { dmg, hit, crit, aff, cover: cover.name };
}
export function forecast(map, atk, def) {
  const main = strike(map, atk, def);
  const d = dist(atk, def);
  const canCounter = def.hp > 0 && d >= def.rng[0] && d <= def.rng[1];
  const counter = canCounter ? strike(map, def, atk) : null;
  const doubles = atk.spd >= def.spd + 4;
  const counterDoubles = canCounter && def.spd >= atk.spd + 4;
  return { main, counter, doubles, counterDoubles,
    lethal: main.dmg * (doubles ? 2 : 1) >= def.hp,
    counterLethal: !!counter && counter.dmg * (counterDoubles ? 2 : 1) >= atk.hp };
}
export function abilityRange(unit) {
  switch (unit.ability.name) {
    case 'Volley': return [2, 3];
    case 'Ember Nova': return [1, 2];
    case 'Mend': return [0, 2];
    default: return [1, 1];
  }
}
export function abilityTiles(unit, tx, ty) {
  const tiles = [{ x: tx, y: ty }];
  if (['Volley', 'Ember Nova', 'Quake', 'Cleave'].includes(unit.ability.name))
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]])
      if (inBounds(tx + dx, ty + dy)) tiles.push({ x: tx + dx, y: ty + dy });
  return tiles;
}
// Enemy AI: score every (destination, action) pair — expected damage, kills,
// healing, terrain safety, focus fire on the wounded, and not ending adjacent
// to a healthy knight for free. Returns {path, kind, target, tx, ty}.
export function planEnemy(map, units, unit, rng) {
  const reach = reachable(map, units, unit);
  const foes = units.filter(u => u.hp > 0 && u.side !== unit.side);
  const allies = units.filter(u => u.hp > 0 && u.side === unit.side);
  let best = null;
  const consider = (score, plan) => { score += rng() * 2; if (!best || score > best.score) best = { score, ...plan }; };
  for (const node of reach.values()) {
    const ghost = { ...unit, x: node.x, y: node.y };
    const cover = terrainAt(map, node.x, node.y);
    let safety = cover.def * 1.6 + cover.avo * 0.08;
    for (const f of foes) if (dist(ghost, f) <= f.mov + f.rng[1]) safety -= 1.2;
    // Basic attacks.
    for (const foe of targetsFrom(units, ghost, node.x, node.y)) {
      const f = forecast(map, ghost, foe);
      let s = f.main.dmg * f.main.hit / 100 * (f.doubles ? 1.7 : 1) + safety;
      if (f.lethal) s += 26;
      s += (1 - foe.hp / foe.maxHp) * 7;               // finish the wounded
      if (foe.glyph === 'mace' || foe.glyph === 'staff') s += 4; // hunt support
      if (f.counter) s -= f.counter.dmg * f.counter.hit / 100 * 0.55;
      if (f.counterLethal) s -= 18;
      consider(s, { path: pathTo(reach, node.x, node.y), kind: 'attack', target: foe, tx: foe.x, ty: foe.y });
    }
    // Abilities when off cooldown.
    if (unit.cd <= 0) {
      const [lo, hi] = abilityRange(unit);
      if (unit.ability.name === 'Mend') {
        for (const a of allies) {
          const d = Math.abs(a.x - node.x) + Math.abs(a.y - node.y);
          if (d >= lo && d <= hi && a.hp < a.maxHp - 4)
            consider(14 + (a.maxHp - a.hp) * 0.7 + safety,
              { path: pathTo(reach, node.x, node.y), kind: 'ability', target: a, tx: a.x, ty: a.y });
        }
      } else if (unit.ability.name === 'Cleave' || unit.ability.name === 'Quake') {
        const adj = foes.filter(f => Math.abs(f.x - node.x) + Math.abs(f.y - node.y) === 1);
        if (adj.length >= 2 || (adj.length === 1 && unit.ability.name === 'Quake'))
          consider(adj.length * 9 + safety, { path: pathTo(reach, node.x, node.y), kind: 'ability', target: adj[0], tx: node.x, ty: node.y });
      } else {
        for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
          const d = Math.abs(x - node.x) + Math.abs(y - node.y);
          if (d < lo || d > hi) continue;
          const hitFoes = abilityTiles(unit, x, y)
            .map(t => unitAt(units, t.x, t.y)).filter(u => u && u.side !== unit.side);
          if (hitFoes.length >= 2 || (hitFoes.length === 1 && unit.ability.name === 'Sky Dive'))
            consider(hitFoes.length * 10 + safety, { path: pathTo(reach, node.x, node.y), kind: 'ability', target: hitFoes[0], tx: x, ty: y });
        }
      }
    }
    // Advance toward the nearest foe if nothing better (keeps pressure on).
    const nearest = Math.min(...foes.map(f => dist(ghost, f)));
    consider(safety - nearest * 1.5 - node.cost * 0.1,
      { path: pathTo(reach, node.x, node.y), kind: 'wait', target: null, tx: node.x, ty: node.y });
  }
  return best;
}
