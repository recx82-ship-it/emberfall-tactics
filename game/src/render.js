// Emberfall Tactics — all art drawn in code: dusk terrain, distinct class
// silhouettes with weapons, HP bars, panels and banners. No image files.
export function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function text(c, s, x, y, size = 14, color = '#f3e9d2', align = 'left', bold = false) {
  c.fillStyle = color; c.font = `${bold ? '700 ' : ''}${size}px Georgia, 'Times New Roman', serif`;
  c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y);
}
function hash(x, y, n) { let h = (x * 374761393 + y * 668265263 + n * 974634211) | 0; h = Math.imul(h ^ (h >> 13), 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

const GRASS = ['#4a6b3a', '#52753f', '#45653a', '#587a42'];
export function drawTile(c, ch, x, y, s, t) {
  const px = x * s, py = y * s;
  c.fillStyle = GRASS[Math.floor(hash(x, y, 1) * 4)]; c.fillRect(px, py, s, s);
  // grass tufts + ember flecks
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hash(x, y, i + 2) * (s - 12), gy = py + 8 + hash(x, y, i + 9) * (s - 14);
    c.strokeStyle = 'rgba(140,190,100,0.5)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx - 2, gy - 5); c.moveTo(gx + 3, gy); c.lineTo(gx + 5, gy - 6); c.stroke();
  }
  if (hash(x, y, 20) > 0.72) { c.fillStyle = 'rgba(255,150,60,0.55)'; c.beginPath();
    c.arc(px + 10 + hash(x, y, 21) * (s - 20), py + 10 + hash(x, y, 22) * (s - 20), 1.8, 0, 7); c.fill(); }
  if (ch === 'r') { c.fillStyle = '#8a7350'; c.fillRect(px, py + s * 0.18, s, s * 0.64);
    c.fillStyle = 'rgba(60,45,28,0.35)'; for (let i = 0; i < 4; i++) c.fillRect(px + hash(x,y,i+30)*s, py + s*0.25 + hash(x,y,i+40)*s*0.5, 7, 3); }
  if (ch === 'w') {
    const g = c.createLinearGradient(px, py, px, py + s);
    g.addColorStop(0, '#1d4e6e'); g.addColorStop(1, '#2a6b8f'); c.fillStyle = g; c.fillRect(px, py, s, s);
    c.strokeStyle = 'rgba(180,225,255,0.55)'; c.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const wy = py + 14 + i * 20 + Math.sin(t / 700 + x + i) * 2;
      c.beginPath(); c.moveTo(px + 8, wy); c.quadraticCurveTo(px + s / 2, wy - 5, px + s - 8, wy); c.stroke(); }
    c.fillStyle = 'rgba(255,170,80,0.35)'; c.fillRect(px + s * 0.42, py + 4, 5, s - 8);
  }
  if (ch === 'b') { c.fillStyle = '#2a6b8f'; c.fillRect(px, py, s, s);
    c.fillStyle = '#9a7448'; c.fillRect(px, py + s * 0.14, s, s * 0.72);
    c.strokeStyle = '#6e5230'; c.lineWidth = 2;
    for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(px + i * s / 5, py + s * 0.14); c.lineTo(px + i * s / 5, py + s * 0.86); c.stroke(); }
    c.fillStyle = '#7d5c36'; c.fillRect(px, py + s * 0.14, s, 5); c.fillRect(px, py + s * 0.86 - 5, s, 5); }
  if (ch === 'f') for (let i = 0; i < 3; i++) {
    const tx = px + s * (0.28 + 0.24 * i) + (hash(x, y, i + 50) - 0.5) * 8, ty = py + s * (0.62 - 0.1 * (i % 2));
    c.fillStyle = '#5a4028'; c.fillRect(tx - 3, ty, 6, 14);
    for (let j = 0; j < 3; j++) { c.fillStyle = ['#2e5d33', '#37703c', '#42854a'][j];
      c.beginPath(); c.moveTo(tx, ty - 34 + j * 11); c.lineTo(tx - 15 + j * 3, ty + 2 - j * 2); c.lineTo(tx + 15 - j * 3, ty + 2 - j * 2); c.closePath(); c.fill(); }
    c.fillStyle = 'rgba(255,140,50,0.8)'; c.beginPath(); c.arc(tx + 6, ty - 16, 2, 0, 7); c.fill();
  }
  if (ch === 'm') {
    c.fillStyle = '#6d6a72'; c.beginPath(); c.moveTo(px + 4, py + s - 6); c.lineTo(px + s * 0.5, py + 6); c.lineTo(px + s - 4, py + s - 6); c.closePath(); c.fill();
    c.fillStyle = '#85828c'; c.beginPath(); c.moveTo(px + s * 0.5, py + 6); c.lineTo(px + s - 4, py + s - 6); c.lineTo(px + s * 0.5, py + s - 6); c.closePath(); c.fill();
    c.fillStyle = '#f4f0e6'; c.beginPath(); c.moveTo(px + s * 0.5, py + 6); c.lineTo(px + s * 0.38, py + 22); c.lineTo(px + s * 0.46, py + 18);
    c.lineTo(px + s * 0.54, py + 24); c.lineTo(px + s * 0.62, py + 22); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,120,40,0.75)'; c.lineWidth = 2; c.beginPath();
    c.moveTo(px + s * 0.5, py + 26); c.lineTo(px + s * 0.44, py + 42); c.lineTo(px + s * 0.52, py + s - 8); c.stroke();
  }
  if (ch === 't') {
    c.fillStyle = '#7a7568'; rr(c, px + 7, py + 16, s - 14, s - 24, 4); c.fill();
    c.fillStyle = '#8f897a'; for (let i = 0; i < 4; i++) c.fillRect(px + 9 + i * (s - 18) / 4, py + 8, (s - 26) / 4, 12);
    c.fillStyle = '#4c463c'; rr(c, px + s / 2 - 8, py + s - 34, 16, 26, 7); c.fill();
    c.fillStyle = '#c33d2e'; c.beginPath(); c.moveTo(px + s / 2, py + 2); c.lineTo(px + s / 2 + 15, py + 8); c.lineTo(px + s / 2, py + 14); c.closePath(); c.fill();
    c.strokeStyle = '#3a352c'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + s / 2, py + 2); c.lineTo(px + s / 2, py + 18); c.stroke();
    c.fillStyle = '#ffd98a'; c.fillRect(px + 14, py + 30, 6, 8); c.fillRect(px + s - 20, py + 30, 6, 8);
  }
  if (ch === 'e') {
    c.fillStyle = '#3d2c26'; c.beginPath(); c.ellipse(px + s / 2, py + s / 2, s * 0.4, s * 0.32, 0, 0, 7); c.fill();
    const pulse = 0.65 + 0.35 * Math.sin(t / 300 + x * 2 + y);
    c.strokeStyle = `rgba(255,${Math.floor(110 + 60 * pulse)},30,0.95)`; c.lineWidth = 3;
    c.beginPath(); c.moveTo(px + 12, py + s - 14); c.lineTo(px + s * 0.4, py + s * 0.55); c.lineTo(px + s * 0.55, py + s * 0.7); c.lineTo(px + s - 12, py + 14); c.stroke();
    c.fillStyle = `rgba(255,190,70,${0.5 + 0.4 * pulse})`;
    c.beginPath(); c.ellipse(px + s / 2, py + s / 2, 9, 6, 0, 0, 7); c.fill();
  }
  c.strokeStyle = 'rgba(20,26,16,0.35)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

const PALETTES = {
  hero: { cloak: '#1f6f6b', cloak2: '#17514e', trim: '#e8b64c', skin: '#f0c297' },
  foe:  { cloak: '#7e2434', cloak2: '#5c1826', trim: '#d8d2c4', skin: '#d9a37e' },
};
export function drawUnit(c, u, cx, cy, s, t, opts = {}) {
  const p = PALETTES[u.side], k = (u.boss ? 1.22 : 1) * s / 70;
  const bob = Math.sin(t / 420 + u.id * 1.7) * 1.6;
  c.save(); c.translate(cx, cy + bob); if (u.acted && u.side === 'hero') c.globalAlpha = 0.55;
  // shadow + selection ring handled by caller; soft shadow here
  c.fillStyle = 'rgba(0,0,0,0.32)'; c.beginPath(); c.ellipse(0, 26 * k, 17 * k, 6 * k, 0, 0, 7); c.fill();
  if (u.fly) { // wings
    c.fillStyle = u.side === 'hero' ? 'rgba(190,230,240,0.9)' : 'rgba(120,90,140,0.9)';
    for (const dir of [-1, 1]) { c.beginPath(); c.moveTo(dir * 6 * k, -6 * k);
      c.quadraticCurveTo(dir * 30 * k, -26 * k, dir * 34 * k, -4 * k);
      c.quadraticCurveTo(dir * 20 * k, 2 * k, dir * 7 * k, 6 * k); c.closePath(); c.fill(); }
  }
  // cloak body
  const g = c.createLinearGradient(0, -22 * k, 0, 26 * k);
  g.addColorStop(0, p.cloak); g.addColorStop(1, p.cloak2); c.fillStyle = g;
  c.beginPath(); c.moveTo(-13 * k, 26 * k); c.quadraticCurveTo(-15 * k, -8 * k, -7 * k, -16 * k);
  c.lineTo(7 * k, -16 * k); c.quadraticCurveTo(15 * k, -8 * k, 13 * k, 26 * k); c.closePath(); c.fill();
  c.fillStyle = p.trim; c.fillRect(-13 * k, 20 * k, 26 * k, 3.5 * k);
  c.fillRect(-2 * k, -14 * k, 4 * k, 34 * k);
  // head + class headgear
  c.fillStyle = p.skin; c.beginPath(); c.arc(0, -22 * k, 8.5 * k, 0, 7); c.fill();
  c.fillStyle = '#2b2118'; c.beginPath(); c.arc(-3 * k, -22 * k, 1.4 * k, 0, 7); c.arc(3 * k, -22 * k, 1.4 * k, 0, 7); c.fill();
  if (u.glyph === 'sword') { // helm with plume
    c.fillStyle = '#b9c2cc'; c.beginPath(); c.arc(0, -24 * k, 9.5 * k, Math.PI, 0); c.fill(); c.fillRect(-9.5 * k, -25 * k, 19 * k, 3 * k);
    c.fillStyle = u.boss ? '#ff7a30' : '#e8b64c'; c.beginPath(); c.moveTo(0, -34 * k);
    c.quadraticCurveTo(10 * k, -40 * k, 13 * k, -30 * k); c.quadraticCurveTo(6 * k, -31 * k, 0, -30 * k); c.closePath(); c.fill();
  } else if (u.glyph === 'staff') { // pointed hat
    c.fillStyle = u.side === 'hero' ? '#4b3a7a' : '#33244d';
    c.beginPath(); c.moveTo(0, -46 * k); c.lineTo(-11 * k, -27 * k); c.lineTo(11 * k, -27 * k); c.closePath(); c.fill();
    c.fillRect(-13 * k, -29 * k, 26 * k, 3.5 * k);
    c.fillStyle = '#ffb347'; c.beginPath(); c.arc(0, -44 * k, 2.6 * k, 0, 7); c.fill();
  } else if (u.glyph === 'bow') { // hood
    c.fillStyle = p.cloak2; c.beginPath(); c.arc(0, -23 * k, 10.5 * k, Math.PI * 0.95, Math.PI * 2.05); c.lineTo(8 * k, -14 * k); c.lineTo(-8 * k, -14 * k); c.closePath(); c.fill();
  } else if (u.glyph === 'mace') { // circlet + halo leaf
    c.strokeStyle = '#8fd07a'; c.lineWidth = 2.4 * k; c.beginPath(); c.ellipse(0, -33 * k, 8 * k, 3 * k, 0, 0, 7); c.stroke();
    c.fillStyle = '#e8b64c'; c.fillRect(-8 * k, -28 * k, 16 * k, 3 * k);
  } else if (u.glyph === 'hammer') { // horned helm
    c.fillStyle = '#8d929c'; c.beginPath(); c.arc(0, -24 * k, 9.5 * k, Math.PI, 0); c.fill();
    c.strokeStyle = '#e6dcc4'; c.lineWidth = 3.4 * k;
    for (const dir of [-1, 1]) { c.beginPath(); c.moveTo(dir * 8 * k, -27 * k);
      c.quadraticCurveTo(dir * 17 * k, -30 * k, dir * 16 * k, -19 * k); c.stroke(); }
  } else if (u.glyph === 'axe') {
    c.fillStyle = '#4a3421'; c.beginPath(); c.arc(0, -25 * k, 9.5 * k, Math.PI, 0); c.fill(); c.fillRect(-9.5 * k, -26 * k, 19 * k, 3 * k);
  } else if (u.glyph === 'spear') {
    c.fillStyle = '#c8d4dc'; c.beginPath(); c.arc(0, -24 * k, 9 * k, Math.PI, 0); c.fill();
    c.fillStyle = '#7fd4e8'; c.beginPath(); c.moveTo(0, -38 * k); c.lineTo(4 * k, -28 * k); c.lineTo(-4 * k, -28 * k); c.closePath(); c.fill();
  }
  // weapon in right hand
  c.save(); c.translate(14 * k, -2 * k); c.rotate(opts.swing ? -0.9 + opts.swing * 1.6 : 0.25);
  c.strokeStyle = '#6e5230'; c.fillStyle = '#d7dee6'; c.lineWidth = 3 * k;
  if (u.glyph === 'sword') { c.fillRect(-1.6 * k, -26 * k, 3.2 * k, 24 * k);
    c.beginPath(); c.moveTo(-1.6 * k, -26 * k); c.lineTo(0, -32 * k); c.lineTo(1.6 * k, -26 * k); c.fill();
    c.fillStyle = '#e8b64c'; c.fillRect(-6 * k, -3 * k, 12 * k, 3 * k); }
  else if (u.glyph === 'bow') { c.strokeStyle = '#7d5c36'; c.lineWidth = 3 * k;
    c.beginPath(); c.arc(2 * k, -8 * k, 17 * k, -1.25, 1.25); c.stroke();
    c.strokeStyle = 'rgba(240,240,230,0.85)'; c.lineWidth = 1.2 * k;
    c.beginPath(); c.moveTo(2 * k + Math.cos(-1.25) * 17 * k, -8 * k + Math.sin(-1.25) * 17 * k);
    c.lineTo(2 * k + Math.cos(1.25) * 17 * k, -8 * k + Math.sin(1.25) * 17 * k); c.stroke(); }
  else if (u.glyph === 'staff') { c.strokeStyle = '#5a4028'; c.beginPath(); c.moveTo(0, 16 * k); c.lineTo(0, -30 * k); c.stroke();
    const glow = 0.6 + 0.4 * Math.sin(t / 240 + u.id);
    c.fillStyle = `rgba(255,${Math.floor(140 + 60 * glow)},60,0.95)`;
    c.beginPath(); c.arc(0, -34 * k, 5.5 * k, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,220,150,0.9)'; c.beginPath(); c.arc(0, -34 * k, 2.4 * k, 0, 7); c.fill(); }
  else if (u.glyph === 'mace') { c.beginPath(); c.moveTo(0, 12 * k); c.lineTo(0, -16 * k); c.stroke();
    c.fillStyle = '#a8d88a'; c.beginPath(); c.arc(0, -20 * k, 6 * k, 0, 7); c.fill();
    c.fillStyle = '#eaffea'; c.beginPath(); c.arc(-2 * k, -22 * k, 2 * k, 0, 7); c.fill(); }
  else if (u.glyph === 'spear') { c.strokeStyle = '#6e5230'; c.beginPath(); c.moveTo(0, 20 * k); c.lineTo(0, -30 * k); c.stroke();
    c.fillStyle = '#d7dee6'; c.beginPath(); c.moveTo(-4 * k, -28 * k); c.lineTo(0, -40 * k); c.lineTo(4 * k, -28 * k); c.closePath(); c.fill(); }
  else if (u.glyph === 'hammer') { c.beginPath(); c.moveTo(0, 14 * k); c.lineTo(0, -20 * k); c.stroke();
    c.fillStyle = '#9aa2ac'; rr(c, -10 * k, -30 * k, 20 * k, 12 * k, 3 * k); c.fill();
    c.fillStyle = '#c8cfd8'; c.fillRect(-10 * k, -30 * k, 20 * k, 4 * k); }
  else if (u.glyph === 'axe') { c.beginPath(); c.moveTo(0, 14 * k); c.lineTo(0, -22 * k); c.stroke();
    c.fillStyle = '#c3ccd6'; c.beginPath(); c.moveTo(0, -24 * k);
    c.quadraticCurveTo(16 * k, -20 * k, 14 * k, -6 * k); c.quadraticCurveTo(6 * k, -10 * k, 0, -10 * k); c.closePath(); c.fill(); }
  c.restore();
  if (u.glyph === 'sword' || u.glyph === 'hammer') { // shield
    c.fillStyle = u.side === 'hero' ? '#2a8a84' : '#93303f';
    c.beginPath(); c.moveTo(-20 * k, -12 * k); c.lineTo(-8 * k, -12 * k); c.lineTo(-8 * k, 6 * k);
    c.quadraticCurveTo(-14 * k, 14 * k, -20 * k, 6 * k); c.closePath(); c.fill();
    c.strokeStyle = p.trim; c.lineWidth = 2 * k; c.stroke();
    c.fillStyle = p.trim; c.beginPath(); c.arc(-14 * k, -2 * k, 3 * k, 0, 7); c.fill();
  }
  if (u.leader) { c.fillStyle = '#ffd94d'; c.font = `${15 * k}px Georgia, serif`; c.textAlign = 'center'; c.fillText('♛', -16 * k, -30 * k); }
  if (u.boss) { c.fillStyle = '#ff8a3d'; c.font = `700 ${13 * k}px Georgia, serif`; c.textAlign = 'center'; c.fillText('★ BOSS', 0, -52 * k); }
  if (u.status && u.status.burn) { c.font = `${14 * k}px Georgia, serif`; c.textAlign = 'center'; c.fillText('🔥', 18 * k, -28 * k); }
  if (u.status && u.status.stun) { c.font = `${14 * k}px Georgia, serif`; c.textAlign = 'center'; c.fillText('💫', 18 * k, -28 * k); }
  c.restore();
  // HP bar (never dimmed)
  const bw = 46 * (s / 70), bx = cx - bw / 2, by = cy + 30 * (s / 70);
  c.fillStyle = 'rgba(10,10,14,0.75)'; rr(c, bx - 1, by - 1, bw + 2, 9, 3); c.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  c.fillStyle = frac > 0.5 ? '#5ec95e' : frac > 0.25 ? '#e8b64c' : '#e04a3a';
  if (frac > 0) { rr(c, bx, by, bw * frac, 7, 3); c.fill(); }
  text(c, `${u.hp}`, cx, by + 3.5, 10, '#fff', 'center', true);
}
export function panel(c, x, y, w, h, title) {
  c.fillStyle = 'rgba(24,20,32,0.92)'; rr(c, x, y, w, h, 12); c.fill();
  c.strokeStyle = 'rgba(232,182,76,0.55)'; c.lineWidth = 1.5; rr(c, x, y, w, h, 12); c.stroke();
  if (title) text(c, title, x + 14, y + 17, 13, '#e8b64c', 'left', true);
}
export function button(c, x, y, w, h, label, opts = {}) {
  const { hot = false, disabled = false, danger = false } = opts;
  c.fillStyle = disabled ? 'rgba(70,66,80,0.7)' : danger ? (hot ? '#a83226' : '#7e2434') : hot ? '#2a8a84' : '#1f4f4c';
  rr(c, x, y, w, h, 9); c.fill();
  c.strokeStyle = disabled ? 'rgba(255,255,255,0.15)' : 'rgba(232,182,76,0.8)'; c.lineWidth = 1.5; rr(c, x, y, w, h, 9); c.stroke();
  text(c, label, x + w / 2, y + h / 2 + 1, opts.size || 15, disabled ? '#9a94a8' : '#fff6e0', 'center', true);
  return { x, y, w, h };
}
