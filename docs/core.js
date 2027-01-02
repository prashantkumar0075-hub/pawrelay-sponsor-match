// PawRelay core: every rule the site runs, with no page code in it, so that Node can test all of it.
// The same formulas are checked against real data in the Kaggle notebook.

export const KINDS = ['blur', 'grain', 'copier', 'washed', 'flip', 'corner'];      // how a check pair spoils its copy. Each round has the photocopy and three of the other five.
export const PICKS = 10, CHECKS = 4, MAX_LEGS = 30, MIN_MS = 350;
export const TRUST = Math.log(0.95 / 0.5) * 4;                     // four right answers: 13 to 1 that this is a person
export const STOP = -Math.log(120);                                // 120 to 1 that it is not

/* ---------- small maths ---------- */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const pdf = t => Math.exp(-t * t / 2) / 2.5066282746310002;
export function cdf(t) {                                           // Abramowitz and Stegun 7.1.26 on erfc, good to 1.5e-7
  const x = Math.abs(t) / Math.SQRT2, k = 1 / (1 + 0.3275911 * x);
  const e = k * (0.254829592 + k * (-0.284496736 + k * (1.421413741 + k * (-1.453152027 + k * 1.061405429)))) * Math.exp(-x * x);
  return t >= 0 ? 1 - e / 2 : e / 2;
}
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

/* ---------- beliefs about a pet's photos ---------- */
export const startBelief = (scores, tau) => scores.map(s => ({ m: s, v: tau * tau }));
export function learn(belief, win, lose, sigma) {                  // one pick: the winner goes up, the loser goes down, both get more certain
  const a = belief[win], b = belief[lose], c = Math.sqrt(a.v + b.v + sigma * sigma), t = (a.m - b.m) / c;
  const v = t < -6 ? -t : pdf(t) / cdf(t), w = clamp(v * (v + t), 0, 1), out = belief.map(x => ({ ...x }));
  out[win] = { m: a.m + a.v / c * v, v: a.v * (1 - a.v / (c * c) * w) };
  out[lose] = { m: b.m - b.v / c * v, v: b.v * (1 - b.v / (c * c) * w) };
  return out;
}
export function chanceBest(belief, draws = 3000, seed = 11) {
  const r = rng(seed), n = belief.map(() => 0);
  for (let d = 0; d < draws; d++) { let bi = 0, bv = -1e9; belief.forEach((x, i) => { const s = x.m + gauss(r) * Math.sqrt(x.v); if (s > bv) { bv = s; bi = i; } }); n[bi]++; }
  return n.map(x => x / draws);
}
export const leader = belief => belief.reduce((b, x, i) => x.m > belief[b].m ? i : b, 0);
export function nextPair(belief, r, avoid) {                       // the two photos that could both still be the best
  for (let t = 0; ; t++) {
    const s = belief.map((x, i) => [x.m + gauss(r) * Math.sqrt(x.v), i]).sort((p, q) => q[0] - p[0]), p = [s[0][1], s[1][1]];
    if (t > 7 || !avoid || !avoid.includes(Math.min(...p) * 10 + Math.max(...p)) || belief.length < 3) return r() < 0.5 ? p : [p[1], p[0]];
  }
}

/* ---------- a round ---------- */
// item: {t:'pick', l, r} compares photos l and r.  {t:'check', p, k, good} shows photo p next to its spoiled copy; good = 0 when the real photo is on the left.
export function makeRound(belief, seed, upright) {                  // upright: photos where up is clear, so that a cat asleep on its back is never the one turned over
  const r = rng(seed), spots = [], mix = a => a.map(k => [r(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]), kinds = mix(['copier', ...mix(KINDS.filter(k => k !== 'copier')).slice(0, 3)]), items = [], last = [];
  const order = Array.from({ length: PICKS - 1 }, (_, i) => [r(), i + 1]).sort((a, b) => a[0] - b[0]);      // never the first pair
  for (let i = 0; i < CHECKS; i++) spots.push(order[i][1]);
  for (let i = 0; i < PICKS; i++) {
    const c = spots.indexOf(i);
    if (c >= 0) { const from = kinds[c] === 'flip' && upright?.length ? upright : belief.map((_, j) => j); items.push({ t: 'check', p: from[Math.floor(r() * from.length)], k: KINDS.indexOf(kinds[c]), good: r() < 0.5 ? 0 : 1 }); }
    else { const [l, q] = nextPair(belief, r, last.slice(-2)); last.push(Math.min(l, q) * 10 + Math.max(l, q)); items.push({ t: 'pick', l, r: q }); }
  }
  return items;
}
export const checkResult = (item, side) => item.t === 'check' ? item.good === side : null;
export const evidence = ok => ok ? Math.log(0.95 / 0.5) : Math.log(0.05 / 0.5);

// One device's record. A round with all four checks right is paid at once. With one wrong it waits for the next perfect round. With more wrong it is refused.
// Every check also moves a running score, and a device whose score says "guesser" earns nothing more that day.
export const newPlayer = () => ({ e: 0, waiting: 0, paidToday: 0, day: '', paused: false });
export function judge(player, answers, ms, rules, day) {
  const p = { ...player }; if (p.day !== day) { p.day = day; p.paidToday = 0; p.paused = false; p.e = Math.max(p.e, 0); }
  if (p.paused) return { player: p, release: 0, verdict: 'paused' };
  if (ms.filter(x => x < MIN_MS).length > 2) return { player: p, release: 0, verdict: 'too fast' };
  const checks = answers.filter(a => a !== null); for (const a of checks) p.e = Math.min(TRUST, p.e + evidence(a));
  if (p.e <= STOP) { p.paused = true; p.waiting = 0; p.e = 0; return { player: p, release: 0, verdict: 'stopped' }; }
  if (checks.length < CHECKS || checks.filter(a => !a).length > 1) return { player: p, release: 0, verdict: 'refused' };
  p.waiting++;
  if (checks.includes(false)) return { player: p, release: 0, verdict: 'waiting' };
  const release = Math.max(0, Math.min(p.waiting, rules.dayCap - p.paidToday)); p.paidToday += release; p.waiting = 0;
  return { player: p, release, verdict: release ? 'released' : 'day cap' };
}

/* ---------- money, always in whole sen ---------- */
// 5 sen a round, RM500 pledged, 10 paid rounds a day, 50 sen fills a bowl (about 30 g of dry food at RM16 a kilo), half of a Photo coach pass goes to the pet
export const RULES = { price: 5, pledge: 50000, dayCap: 10, bowl: 50, coachShare: 50 };
export function checkRules(r) { if (!isInt(r.price, 1, 1000) || !isInt(r.pledge, 0, 1e8) || !isInt(r.dayCap, 1, 100) || !isInt(r.bowl, 1, 1e6) || !isInt(r.coachShare, 0, 100)) throw Error('One of the sponsor settings is out of range.'); return r; }
export const spent = ledger => ledger.reduce((s, x) => s + (x.kind === 'sponsor' ? x.amount : 0), 0);
export const raisedFor = (ledger, pet) => ledger.reduce((s, x) => s + (x.pet === pet ? x.rescuer : 0), 0);
export function post(ledger, entry, rules) {
  const { id, kind, pet, amount } = entry;
  if (!id || ledger.some(x => x.id === id)) throw Error('This payment is already in the ledger.');
  if (!['sponsor', 'gift', 'coach'].includes(kind) || !pet || !isInt(amount, 1, 1e7)) throw Error('This payment is not valid.');
  if (kind === 'sponsor' && spent(ledger) + amount > rules.pledge) throw Error('The sponsor pledge is used up.');
  const rescuer = kind === 'coach' ? Math.round(amount * rules.coachShare / 100) : amount;
  return [...ledger, { ...entry, rescuer, platform: amount - rescuer }];
}
export function sen(text) { const t = String(text).trim(); if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) throw Error('Type an amount such as 5 or 7.50.'); const [a, b = ''] = t.split('.'), n = +a * 100 + +b.padEnd(2, '0'); if (n < 100) throw Error('The smallest gift is RM 1.'); return n; }
export const rm = n => 'RM\u00a0' + (n / 100).toFixed(2);
export const csv = rows => rows.map(r => r.map(c => { let s = String(c); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');

/* ---------- the baton: a link that carries the picks themselves, so nothing has to be stored on a server ---------- */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', PAIRS = []; for (let l = 0; l < 4; l++) for (let r = 0; r < 4; r++) if (l !== r) PAIRS.push([l, r]);
export const cleanName = s => String(s || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
export function packLeg(leg) {
  const body = leg.items.map((it, i) => { const code = it.t === 'pick' ? PAIRS.findIndex(p => p[0] === it.l && p[1] === it.r) : 12 + it.p * 12 + it.k * 2 + it.good; return B64[code] + B64[(leg.sides[i] ? 32 : 0) + clamp(Math.round(leg.ms[i] / 250), 0, 31)]; }).join('');
  return `${leg.id}.${body}.${encodeURIComponent(cleanName(leg.name) || 'Friend')}`;
}
export function unpackLeg(s) {
  const [id, body, name] = s.split('.'); if (!/^[a-z0-9]{6}$/.test(id) || !body || body.length !== PICKS * 2) throw Error('bad leg');
  const items = [], sides = [], ms = [];
  for (let i = 0; i < PICKS; i++) {
    const a = B64.indexOf(body[2 * i]), b = B64.indexOf(body[2 * i + 1]); if (a < 0 || b < 0 || a >= 60) throw Error('bad leg');
    items.push(a < 12 ? { t: 'pick', l: PAIRS[a][0], r: PAIRS[a][1] } : { t: 'check', p: Math.floor((a - 12) / 12), k: Math.floor((a - 12) % 12 / 2), good: (a - 12) & 1 }); sides.push(b >= 32 ? 1 : 0); ms.push((b & 31) * 250);
  }
  let n = 'Friend'; try { n = cleanName(decodeURIComponent(name)) || n; } catch { /* keep Friend */ }
  return { id, items, sides, ms, name: n };
}
export const packBaton = (pet, legs) => `b1~${pet}~${legs.slice(0, MAX_LEGS).map(packLeg).join('~')}`;
export function openBaton(text, pets) {                            // replays every leg. A leg that fails its own checks is dropped, whatever the link claims.
  const [v, pet, ...rest] = String(text).split('~'); if (v !== 'b1' || !pets.includes(pet)) return null;
  const legs = [], seen = new Set(); let refused = 0;
  for (const s of rest.slice(0, MAX_LEGS)) {
    try {
      const leg = unpackLeg(s), checks = leg.items.filter(i => i.t === 'check');
      const fine = checks.length === CHECKS && new Set(checks.map(c => c.k)).size === 4 && checks.some(c => KINDS[c.k] === 'copier') && !seen.has(leg.id) && leg.ms.filter(x => x < 250).length <= 2;
      const right = leg.items.filter((it, i) => checkResult(it, leg.sides[i])).length;
      seen.add(leg.id); if (fine && right === CHECKS) legs.push(leg); else refused++;
    } catch { refused++; }
  }
  return { pet, legs, refused };
}
export function beliefAfter(scores, model, legs) {
  let b = startBelief(scores, model.tau);
  for (const leg of legs) leg.items.forEach((it, i) => { if (it.t === 'pick') b = leg.sides[i] ? learn(b, it.r, it.l, model.sigma_vote) : learn(b, it.l, it.r, model.sigma_vote); });
  return b;
}
export const realPicks = legs => legs.reduce((n, l) => n + l.items.filter(i => i.t === 'pick').length, 0);

/* ---------- attack the check yourself ---------- */
export const PLAYERS = { person: 0.95, hurried: 0.88, random: 0.5 };
export function attack(pRight, players, roundsEach, rules, seed = 5) {
  const r = rng(seed); let paid = 0, stopped = 0, rounds = 0, ever = 0;
  for (let n = 0; n < players; n++) {
    let p = newPlayer(), got = 0;
    for (let k = 0; k < roundsEach && !p.paused; k++) { rounds++; const j = judge(p, Array.from({ length: CHECKS }, () => r() < pRight), [999], rules, 'd'); p = j.player; got += j.release; }
    paid += got; if (got) ever++; if (p.paused) stopped++;
  }
  return { players, rounds, tried: players * roundsEach, paidRounds: paid, cost: paid * rules.price, stopped, everPaid: ever };
}

/* ---------- photo model ---------- */
export const SIZE = 224, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
function axis(n, m) {                                              // area averaging weights from n source pixels to m
  const f = n / m, out = []; for (let i = 0; i < m; i++) { const a = i * f, b = Math.min(n, (i + 1) * f), w = []; for (let x = Math.floor(a); x < b - 1e-9; x++) w.push([x, (Math.min(b, x + 1) - Math.max(a, x)) / (b - a)]); out.push(w); } return out;
}
export function resizeArea(src, w, h, W, H) {                      // src: RGB, 3 values a pixel
  const X = axis(w, W), Y = axis(h, H), mid = new Float32Array(W * h * 3), out = new Uint8ClampedArray(W * H * 3);
  for (let y = 0; y < h; y++) for (let i = 0; i < W; i++) for (const [x, k] of X[i]) { const s = (y * w + x) * 3, d = (y * W + i) * 3; mid[d] += src[s] * k; mid[d + 1] += src[s + 1] * k; mid[d + 2] += src[s + 2] * k; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let a = 0, b = 0, c = 0; for (const [y, k] of Y[j]) { const s = (y * W + i) * 3; a += mid[s] * k; b += mid[s + 1] * k; c += mid[s + 2] * k; } const d = (j * W + i) * 3; out[d] = a; out[d + 1] = b; out[d + 2] = c; }
  return out;
}
export function resizeLinear(src, w, h, W, H) {
  const out = new Uint8ClampedArray(W * H * 3), at = (i, n, m) => { const f = clamp((i + 0.5) * n / m - 0.5, 0, n - 1), a = Math.floor(f); return [a, Math.min(n - 1, a + 1), f - a]; };
  for (let j = 0; j < H; j++) { const [y0, y1, fy] = at(j, h, H); for (let i = 0; i < W; i++) { const [x0, x1, fx] = at(i, w, W); for (let c = 0; c < 3; c++) out[(j * W + i) * 3 + c] = (src[(y0 * w + x0) * 3 + c] * (1 - fx) + src[(y0 * w + x1) * 3 + c] * fx) * (1 - fy) + (src[(y1 * w + x0) * 3 + c] * (1 - fx) + src[(y1 * w + x1) * 3 + c] * fx) * fy; } }
  return out;
}
export function toSquare(rgb, w, h) {                              // the same two steps as the notebook: longest side to 640, then squeeze to 224 by 224
  const s = 640 / Math.max(w, h); if (s < 1) { const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s)); rgb = resizeArea(rgb, w, h, W, H); w = W; h = H; }
  return Math.min(w, h) >= SIZE ? resizeArea(rgb, w, h, SIZE, SIZE) : resizeLinear(rgb, w, h, SIZE, SIZE);
}
export function toTensor(sq) { const n = SIZE * SIZE, t = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) t[c * n + i] = (sq[i * 3 + c] / 255 - MEAN[c]) / STD[c]; return t; }
export function appeal(hidden, head) {                             // hidden: 257 tokens of 384. Summary token plus the average of the 256 patches.
  const D = 384, T = hidden.length / D; if (!isInt(T, 2, 5000)) throw Error('The photo model gave an unexpected answer.');
  let s = head.b; for (let d = 0; d < D; d++) { s += hidden[d] * head.w[d]; let m = 0; for (let t = 1; t < T; t++) m += hidden[t * D + d]; s += m / (T - 1) * head.w[D + d]; }
  return clamp(s, 1, 100);
}
export function percentile(score, table) { const n = table.length - 1; if (score <= table[0]) return 1; for (let i = 1; i <= n; i++) if (score <= table[i]) return clamp(Math.round(100 / n * (i - 1 + (score - table[i - 1]) / Math.max(1e-9, table[i] - table[i - 1]))), 1, 99); return 99; }
export function pixels(rgb, w, h) {                                // plain facts about a photo, for tips in words
  const g = new Float32Array(w * h); let m = 0, dark = 0, white = 0; for (let i = 0; i < w * h; i++) { const v = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]; g[i] = v; m += v; if (v < 25) dark++; if (v > 240) white++; }
  m /= w * h; let lap = 0, lm = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, v = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i]; lap += v * v; lm += v; n++; }
  return { mean: m, dark: dark / (w * h), white: white / (w * h), sharp: n ? lap / n - (lm / n) ** 2 : 0 };
}
export function tips(px, w, h) { const t = []; if (Math.min(w, h) < 320) t.push('This file is small, so it will look soft on a listing. Use the original photo.'); if (px.mean < 70) t.push('It is quite dark. Move the pet near a window or go outside.'); if (px.white > 0.35) t.push('Large parts are washed out. Turn away from the bright background.'); if (px.sharp < 45) t.push('It looks soft. Hold still, tap the eyes to focus, and take three in a row.'); return t; }

/* ---------- wait model ---------- */
export function profileRow(p, cover) {
  const bad = !isInt(p.type, 1, 2) || !isInt(p.age, 0, 300) || !isInt(p.gender, 1, 3) || !isInt(p.size, 1, 4) || !isInt(p.fur, 1, 3) || ![p.vacc, p.dew, p.ster].every(v => isInt(v, 1, 3)) || !isInt(p.health, 1, 3) || !(p.fee >= 0 && p.fee <= 10000) || !isInt(p.quantity, 1, 50) || !isInt(p.photos, 0, 50) || !isInt(p.color, 1, 7);
  if (bad) throw Error('Check the profile: one of the answers is out of range.');
  const words = String(p.text || '').trim().split(/\s+/).filter(Boolean).length;
  return { cat: +(p.type === 2), log_age: Math.log1p(p.age), log_qty: Math.log1p(p.quantity), health: p.health, vacc: +(p.vacc === 1), dew: +(p.dew === 1), ster: +(p.ster === 1), log_fee: Math.log1p(p.fee), log_photos: Math.log1p(p.photos), video: p.video ? 1 : 0, size: p.size, fur: p.fur, mixed: p.breed === 'mixed' ? 1 : 0, female: +(p.gender === 2), words: Math.log1p(words), breed1: p.breed === 'mixed' ? 1 : p.breed === 'dsh' ? 2 : p.breed === 'dmh' ? 3 : 0, color1: p.color, cover: cover ?? NaN };
}
export function waitRisk(row, model) {
  const x = model.features.map(f => row[f]); let z = 0;
  for (let t of model.trees) { while (Array.isArray(t)) { const v = x[t[0]]; t = (Number.isNaN(v) || v === undefined ? t[2] === 1 : v <= t[1]) ? t[3] : t[4]; } z += t; }
  return 1 / (1 + Math.exp(-z));
}

/* ---------- what 1,000 monthly users could bring in ---------- */
export function forecast(a) {
  const rounds = a.users * a.rounds * a.verified / 100, sponsor = Math.round(rounds * a.price), gifts = Math.round(a.users * a.giftRate / 100 * a.gift), coach = Math.round(a.users * a.coachRate / 100 * a.coach);
  const gross = sponsor + gifts + coach, payments = a.users * (a.giftRate + a.coachRate) / 100, fees = Math.round((gifts + coach) * a.feePct / 100 + payments * a.feeFixed);
  return { rounds: Math.round(rounds), sponsor, gifts, coach, gross, fees, hosting: a.hosting, net: gross - fees - a.hosting };
}
