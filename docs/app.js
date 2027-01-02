import * as C from './core.js';
import * as P from './photo.js';
const $ = (s, r = document) => r.querySelector(s), main = $('#main');
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'html') n.innerHTML = v; else if (k in n && k !== 'list' && typeof v !== 'string') n[k] = v; else n.setAttribute(k === 'cls' ? 'class' : k, v); } n.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return n; };
const speak = t => { const s = $('#say'); s.textContent = ''; setTimeout(() => { s.textContent = t; }, 30); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const PAW = '<svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#ffc23c"><ellipse cx="13" cy="27" rx="6.500" ry="8.800" transform="rotate(-24 13 27)"/><ellipse cx="25" cy="14" rx="6.800" ry="9.600" transform="rotate(-7 25 14)"/><ellipse cx="40" cy="14" rx="6.800" ry="9.600" transform="rotate(9 40 14)"/><ellipse cx="52" cy="27" rx="6.500" ry="8.800" transform="rotate(26 52 27)"/><path d="M32 30c10 0 19 10.500 19 18.500 0 6-5.600 8.600-10.600 7.400-3.100-.7-5.600-1.500-8.400-1.500s-5.300.8-8.400 1.500C18.600 57.100 13 54.500 13 48.500 13 40.500 22 30 32 30z"/></g></svg>';
const embed = new URLSearchParams(location.search).get('embed'); if (embed !== null) document.body.classList.add('embed');

/* ---------- state ---------- */
const KEY = 'pawrelay-3', today = () => new Date().toLocaleDateString('en-CA');
let model, pets = [], results = null, custom = [];
const fresh = () => ({ rules: { ...C.RULES }, ledger: [], player: C.newPlayer(), legs: {}, own: {}, name: '', seed: Math.floor(Math.random() * 1e9) });
let S = fresh();
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.ledger) && s.rules && s.legs) { C.checkRules(s.rules); S = { ...fresh(), ...s, legs: Object.fromEntries(Object.entries(s.legs).map(([k, v]) => [k, Array.isArray(v) ? v : []])) }; } } catch { /* start fresh */ } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...S, legs: Object.fromEntries(Object.entries(S.legs).filter(([k]) => !k.startsWith('my-'))), ledger: S.ledger })); } catch { /* private mode: the game still works until the page closes */ } };
const all = () => [...pets, ...custom].sort((a, b) => b.wait - a.wait), petBy = id => all().find(p => p.id === id);
const legsOf = id => S.legs[id] || [], belief = p => C.beliefAfter(p.scores, model, legsOf(p.id));
const petName = id => id === 'platform' ? 'PetFinder.my' : petBy(id)?.name || 'A pet added earlier';
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
const ageText = m => m < 1 ? 'newborn' : m < 24 ? `${m}-month-old` : `${Math.floor(m / 12)}-year-old`;
let current = null;                                                // pet on screen

/* ---------- bowl ---------- */
const spots = (() => { const r = C.rng(4), o = []; for (let i = 0; i < 10; i++) { const row = i < 4 ? 0 : i < 7 ? 1 : i < 9 ? 2 : 3, k = i - [0, 4, 7, 9][row], n = [4, 3, 2, 1][row]; o.push([60 + (k - (n - 1) / 2) * 17 + (r() - .5) * 3, 33 - row * 9, (r() - .5) * 50]); } return o; })();
function bowl(p, dropNew = false) {
  const got = C.raisedFor(S.ledger, p.id), b = S.rules.bowl, full = Math.floor(got / b), part = Math.min(10, Math.round((got % b) / b * 10)), lvl = got && !(got % b) ? 10 : part, meals = Math.floor(got / b);
  const k = spots.slice(0, lvl).map(([x, y, a], i) => `<ellipse class="kib${dropNew && i === lvl - 1 ? ' new' : ''}" cx="${x}" cy="${y}" rx="8" ry="6" transform="rotate(${a} ${x} ${y})" fill="${i % 3 ? '#b4652c' : '#934d1d'}"/>`).join('');
  const left = lvl === 10 ? 0 : b - got % b, rounds = Math.ceil(left / S.rules.price);
  return el('div', { cls: 'bowl' }, el('div', { html: `<svg viewBox="0 -4 120 88" role="img" aria-label="Food bowl, ${lvl} of 10 full">${k}<path d="M8 42h104l-11 32a8 8 0 0 1-7.600 5.400H26.600A8 8 0 0 1 19 74z" fill="#d81e5b"/><rect x="4" y="37" width="112" height="10" rx="5" fill="#f0437b"/></svg>` }), el('div', {}, el('strong', {}, `${p.name}'s bowl: ${C.rm(got)}`), el('span', {}, left ? `${rounds} more round${rounds === 1 ? '' : 's'} fill${rounds === 1 ? 's' : ''} it${meals ? `. ${meals} meal${meals === 1 ? '' : 's'} already given` : ''}` : `Full. ${meals} meal${meals === 1 ? '' : 's'} given so far`)));
}
const face = (p, i = C.leader(belief(p))) => el('img', { src: p.photos[i], alt: '', width: 74, height: 74, loading: 'lazy' });

/* ---------- play ---------- */
let game = null, passed = null;
function play(p = current || petBy(embed) || all()[0]) {
  current = p; const b = belief(p), items = C.makeRound(b, (S.seed + S.ledger.length * 7919 + Date.now()) >>> 0, p.upright);
  game = { pet: p, items, sides: [], ms: [], at: 0, t: 0, busy: false, id: newId() };
  const q = el('ul', { cls: 'queue', 'aria-label': 'Pets, likely longest wait first' }, all().map(x => el('li', {}, el('button', { type: 'button', 'aria-pressed': String(x.id === p.id), onclick: () => play(x) }, face(x), x.name))));
  const shot = side => el('button', { type: 'button', cls: 'shot', 'aria-label': side ? 'Right photo' : 'Left photo', onclick: () => choose(side) }, el('canvas'), el('span', { cls: 'stamp', html: PAW }));
  main.replaceChildren(el('div', { cls: 'game' }, el('div', {}, passed ? el('div', { cls: 'note' }, el('p', {}, passed)) : null, q),
    el('div', { cls: 'ask' }, el('div', {}, el('h1', {}, `Which photo should be ${p.name}'s cover?`), el('p', {}, `${p.name} is ${/^(8|11|18)/.test(ageText(p.age)) ? 'an' : 'a'} ${ageText(p.age)} ${p.type === 1 ? 'dog' : 'cat'}. ${S.rules.price} sen of food for each round a real person plays.`))),
    el('div', { cls: 'pair' }, shot(0), shot(1)),
    el('div', { cls: 'under' }, el('div', {}, el('ol', { cls: 'dots', 'aria-hidden': 'true' }, Array.from({ length: C.PICKS }, () => el('li'))), el('p', { cls: 'sr', id: 'count' })), bowl(p), el('p', { cls: 'keys' }, el('kbd', {}, '←'), ' or ', el('kbd', {}, '→')))));
  passed = null; show();
}
async function show() {
  const g = game, it = g.items[g.at]; g.busy = true;
  const src = it.t === 'pick' ? [[it.l], [it.r]] : [0, 1].map(s => [it.p, [C.KINDS[it.k], s !== it.good]]);
  let ims; try { ims = await Promise.all(src.map(([i]) => P.loadImg(g.pet.photos[i]))); } catch (e) { main.replaceChildren(el('p', { cls: 'loading err' }, e.message)); return; }
  if (g !== game || !$('.pair')) return;
  document.querySelectorAll('.shot').forEach((s, i) => { s.classList.remove('won', 'lost'); P.paint($('canvas', s), ims[i], src[i][1], g.at); });
  document.querySelectorAll('.dots li').forEach((d, i) => d.classList.toggle('on', i < g.at)); $('#count').textContent = `Pair ${g.at + 1} of ${C.PICKS}`; g.t = performance.now(); g.busy = false;
}
async function choose(side) {
  const g = game; if (!g || g.busy) return; g.busy = true; g.sides.push(side); g.ms.push(Math.round(performance.now() - g.t));
  document.querySelectorAll('.shot').forEach((s, i) => s.classList.add(i === side ? 'won' : 'lost')); await wait(matchMedia('(prefers-reduced-motion:reduce)').matches ? 120 : 330);
  if (g !== game) return; g.at++; if (g.at < C.PICKS) return show(); finish();
}
addEventListener('keydown', e => { if (!game || !$('.pair') || $('#dlg').open || /input|select|textarea/i.test(e.target.tagName)) return; if (e.key === 'ArrowLeft') { e.preventDefault(); choose(0); } if (e.key === 'ArrowRight') { e.preventDefault(); choose(1); } });

function finish() {
  const g = game, p = g.pet; game = null;
  const answers = g.items.map((it, i) => C.checkResult(it, g.sides[i])).filter(x => x !== null), right = answers.filter(Boolean).length, leg = { id: g.id, items: g.items, sides: g.sides, ms: g.ms, name: S.name || 'You' };
  const pledgeLeft = Math.floor((S.rules.pledge - C.spent(S.ledger)) / S.rules.price), rules = { ...S.rules };
  const before = S.player.waiting, j = C.judge(S.player, answers, g.ms, rules, today()); S.player = j.player; let paid = 0;
  for (let i = 0; i < Math.min(j.release, pledgeLeft); i++) { S.ledger = C.post(S.ledger, { id: i ? `${g.id}-${i}` : g.id, kind: 'sponsor', pet: p.id, amount: S.rules.price, note: 'One verified round', when: Date.now() }, S.rules); paid++; }
  const trusted = right === C.CHECKS && j.verdict !== 'too fast'; if (trusted) S.legs[p.id] = [...legsOf(p.id), leg].slice(-C.MAX_LEGS);
  save();
  const say = !pledgeLeft && j.release ? ['The sponsor pledge is used up', 'Your picks still count for the cover. Raise the pledge on the Money page to go on.'] :
    { released: [`${C.rm(paid * S.rules.price)} for ${p.name}'s bowl`, before ? `All ${C.CHECKS} hidden checks were right this time, so your ${paid} waiting rounds are paid together.` : `Four of your ten pairs were hidden checks: a photo next to a spoiled copy of itself. You got all ${C.CHECKS} right, so the sponsor pays for this round.`],
      waiting: ['Nearly. This round is waiting', `${right} of the ${C.CHECKS} hidden checks were right, so the sponsor holds this one back. Get all ${C.CHECKS} right next time, and the waiting rounds are paid together.`],
      refused: ['This round does not count', `Only ${right} of the ${C.CHECKS} hidden checks were right. In those, one photo is a spoiled copy of the other, so take a moment with each pair.`],
      'too fast': ['That was faster than anyone can look', 'The round does not count. Take a moment with each pair and play again.'],
      stopped: ['No money for these rounds', 'Too many hidden checks were wrong, so this device earns nothing more today. You can still play for fun.'],
      paused: ['This round was for fun', 'This device has stopped earning for today, because too many checks were wrong earlier.'],
      'day cap': [`You have filled today's limit`, `One device can earn ${S.rules.dayCap} rounds a day. Pass the baton and a friend can go on.`] }[j.verdict];
  const b = belief(p), ch = C.chanceBest(b), top = C.leader(b), n = C.realPicks(legsOf(p.id));
  main.replaceChildren(el('div', { cls: 'done' },
    el('div', {}, el('h1', {}, say[0]), el('p', { cls: 'lead', style: 'margin-top:.5em' }, say[1]), bowl(p, paid > 0), el('div', { cls: 'row', style: 'margin-top:18px' }, el('button', { cls: 'btn', type: 'button', onclick: () => play(p) }, 'Play another round'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => gift(p) }, `Fill ${p.name}'s bowl yourself`)), custom.includes(p) ? el('p', { style: 'margin-top:18px' }, `${p.name}'s photos stay on this device, so this baton can't be sent as a link. Hand the phone to a friend instead.`) : passCard(p, trusted)),
    el('div', { cls: 'lean' }, el('h2', {}, `${p.name}'s next cover`), el('p', { style: 'margin:0' }, n ? `After ${n} trusted picks, photo ${top + 1} is ${Math.round(ch[top] * 100)}% likely to be the best of the ${p.photos.length}.` : 'Only rounds with every hidden check right move these bars.'), el('ul', {}, b.map((x, i) => el('li', { cls: i === top ? 'best' : '' }, el('img', { src: p.photos[i], alt: `Photo ${i + 1}` }), el('div', {}, el('b', {}, `Photo ${i + 1}`), i === 0 ? el('small', {}, ' · cover today') : null, el('div', { cls: 'bar' }, el('i', { style: `width:${Math.max(2, ch[i] * 100)}%` })), el('small', {}, `${Math.round(ch[i] * 100)}% likely best`))))))));
  speak(say[0] + '. ' + say[1]); $('h1', main).tabIndex = -1; $('h1', main).focus({ preventScroll: true }); scrollTo(0, 0);
}
const batonUrl = p => `${location.origin}${location.pathname}#b=${C.packBaton(p.id, legsOf(p.id))}`;
function passCard(p, trusted) {
  const n = legsOf(p.id).length; if (!n) return el('div', { cls: 'pass' }, el('h2', {}, 'Pass the baton'), el('p', {}, 'Get all four hidden checks right in one round, and you can pass it to a friend.'));
  const name = el('input', { id: 'nick', maxlength: 14, value: S.name, autocomplete: 'given-name', placeholder: 'First name' }), out = el('p', { role: 'status' });
  const stamp = () => { S.name = C.cleanName(name.value); const l = legsOf(p.id), mine = l[l.length - 1]; if (trusted && mine) mine.name = S.name || 'A friend'; save(); return batonUrl(p); };
  return el('div', { cls: 'pass' }, el('h2', {}, 'Pass the baton'), el('p', {}, `The link carries ${n} round${n === 1 ? '' : 's'} for ${p.name}. Your friend's page checks ${n === 1 ? 'it' : 'them'} again, then adds the next one. Ten rounds fill the bowl.`), el('label', { for: 'nick' }, 'Your first name, for your friend'), name,
    el('div', { cls: 'row' }, el('button', { cls: 'btn', type: 'button', onclick: async () => { const u = stamp(); try { await navigator.clipboard.writeText(u); out.textContent = 'Link copied. Paste it to a friend.'; } catch { out.replaceChildren('Copy this link: ', el('input', { value: u, readOnly: true, 'aria-label': 'Baton link', onfocus: e => e.target.select() })); } } }, 'Copy the link'), el('a', { cls: 'btn quiet', href: '#play', target: '_blank', rel: 'noopener', onclick: e => { e.currentTarget.href = 'https://wa.me/?text=' + encodeURIComponent(`Your turn for ${p.name}! Ten quick photo picks put food in the bowl: ${stamp()}`); } }, 'Send on WhatsApp')), out);
}
function receive(text) {
  const b = C.openBaton(text, pets.map(p => p.id)); if (!b) { passed = 'That baton link is broken or cut short. You can start a new relay here.'; return null; }
  const have = new Set(legsOf(b.pet).map(l => l.id)), add = b.legs.filter(l => !have.has(l.id)); S.legs[b.pet] = [...legsOf(b.pet), ...add].slice(-C.MAX_LEGS);
  for (const l of add) { try { S.ledger = C.post(S.ledger, { id: l.id, kind: 'sponsor', pet: b.pet, amount: S.rules.price, note: `Verified round by ${l.name}`, when: Date.now() }, S.rules); } catch { /* pledge used up or already counted */ } } save();
  const p = petBy(b.pet), last = b.legs.at(-1), n = b.legs.length; passed = n ? `${last.name} passed you ${p.name}'s baton with ${n} round${n === 1 ? '' : 's'} on it.${b.refused ? ` ${b.refused} more did not pass the checks and ${b.refused === 1 ? 'was' : 'were'} left out.` : ''} Your turn.` : 'None of the rounds on that baton passed the checks, so this relay starts with you.'; return p;
}

/* ---------- practice checkout ---------- */
function dialog(...kids) { const d = $('#dlg'); d.replaceChildren(...kids); d.showModal(); return d; }
function gift(p) {
  const err = el('p', { cls: 'err', role: 'alert' }), other = el('input', { inputmode: 'decimal', placeholder: 'Other amount', 'aria-label': 'Other amount in ringgit', style: 'border:2px solid var(--line);border-radius:12px;padding:10px 12px;width:150px', oninput: () => { document.querySelectorAll('#dlg [name=amt]').forEach(x => { x.checked = !other.value && x.value === '5'; }); } });
  dialog(el('h2', {}, `Food for ${p.name}`), el('p', { style: 'margin-top:.5em' }, `${C.rm(S.rules.bowl)} fills one bowl. All of your gift goes to ${p.name}'s rescuer.`), el('form', { onsubmit: e => { e.preventDefault(); try { const v = other.value || new FormData(e.target).get('amt'), n = C.sen(v); S.ledger = C.post(S.ledger, { id: newId(), kind: 'gift', pet: p.id, amount: n, note: 'Gift', when: Date.now() }, S.rules); save(); dialog(el('h2', {}, `Thank you. ${C.rm(n)} for ${p.name}`), el('div', { style: 'margin:14px 0' }, bowl(p, true)), el('p', {}, 'This was practice money. In real use this step is the payment page of the shelter or PetFinder.my.'), el('button', { cls: 'btn', type: 'button', onclick: () => { $('#dlg').close(); route(); } }, 'Back to the game')); } catch (x) { err.textContent = x.message; } } },
    el('div', { cls: 'amts' }, ['5', '10', '25'].map((v, i) => el('label', {}, el('input', { type: 'radio', name: 'amt', value: v, checked: !i }), el('span', {}, `RM ${v}`))), other), err, el('p', {}, 'Practice checkout. No card is asked for.'), el('div', { cls: 'row' }, el('button', { cls: 'btn', type: 'submit' }, 'Give'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => $('#dlg').close() }, 'Not now'))));
}

/* ---------- photos of your own ---------- */
function picker(onPhotos, n = 4) {
  const err = el('p', { cls: 'err', role: 'alert' }), input = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', multiple: true, onchange: e => take(e.target.files) });
  const take = async files => { err.textContent = ''; const list = [...files].slice(0, n); if (!list.length) return; const ok = [], bad = []; for (const f of list) { try { ok.push(await P.openFile(f)); } catch (x) { bad.push(x.message); } } if (files.length > n) bad.push(`The first ${n} photos were used.`); err.textContent = bad.join(' '); if (ok.length) onPhotos(ok); input.value = ''; };
  const zone = el('label', { cls: 'drop', ondragover: e => { e.preventDefault(); zone.classList.add('over'); }, ondragleave: () => zone.classList.remove('over'), ondrop: e => { e.preventDefault(); zone.classList.remove('over'); take(e.dataTransfer.files); } }, input, el('b', {}, `Choose 2 to ${n} photos of one pet`), el('span', {}, 'They stay on this device. Nothing is uploaded.'));
  const sample = async () => { err.textContent = ''; const p = pets[0], list = []; try { for (const [i, u] of p.photos.slice(0, 3).entries()) { const b = await (await fetch(u)).blob(); list.push(await P.openFile(new File([b], `example ${i + 1}`, { type: 'image/jpeg' }))); } onPhotos(list); } catch { err.textContent = 'The example photos could not be opened.'; } };
  return el('div', {}, zone, el('p', { style: 'margin:12px 0 0' }, 'No photos at hand? ', el('button', { type: 'button', cls: 'link', onclick: sample }, `Try it with three photos of ${pets[0].name}`)), err);
}
async function judgePhotos(list, box) {
  const bar = el('p', { cls: 'meter', role: 'status' }, 'Fetching the photo model, once (24 MB)…'); box.replaceChildren(bar);
  await P.ready(x => { bar.textContent = `Fetching the photo model, once (24 MB): ${x}%`; }); const out = [];
  for (const [i, c] of list.entries()) { bar.textContent = `Looking at photo ${i + 1} of ${list.length}…`; await wait(20); out.push({ c, url: P.toUrl(c), score: await P.score(c, model.head), tips: P.facts(c) }); } return out;
}
const photoList = (ph, best) => el('div', { cls: 'photos' }, ph.map((x, i) => { const pc = C.percentile(x.score, model.percentiles); return el('div', { cls: 'photo' + (i === best ? ' best' : '') }, el('img', { src: x.url, alt: `Your photo ${i + 1}` }), el('div', {}, el('h3', {}, i === best ? `Photo ${i + 1}: start with this one` : `Photo ${i + 1}`), el('div', { cls: 'bar' }, el('i', { style: `width:${pc}%` })), el('p', { style: 'margin:.35em 0 0' }, `More appealing than about ${pc}% of PetFinder.my photos`), x.tips.length ? el('ul', {}, x.tips.map(t => el('li', {}, t))) : null)); }));
const bestOf = ph => ph.reduce((b, x, i) => x.score > ph[b].score ? i : b, 0);

/* ---------- add a pet ---------- */
const opts = (name, label, list, v) => el('div', { cls: 'field' }, el('label', { for: 'f-' + name }, label), el('select', { id: 'f-' + name, name }, list.map(([k, t]) => el('option', { value: k, selected: k === v }, t))));
const num = (name, label, v, min, max) => el('div', { cls: 'field' }, el('label', { for: 'f-' + name }, label), el('input', { id: 'f-' + name, name, type: 'number', value: v, min, max, step: 1, required: true, inputmode: 'numeric' }));
function add() {
  let photos = null; const box = el('div'), res = el('div'), err = el('p', { cls: 'err', role: 'alert' });
  const form = el('form', { cls: 'grid', onsubmit: e => { e.preventDefault(); err.textContent = ''; try {
      const d = Object.fromEntries(new FormData(e.target)), name = C.cleanName(d.name); if (!name) throw Error('Give the pet a name.'); if (!photos || photos.length < 2) throw Error('Add at least 2 photos first, so that players have something to choose from.');
      const prof = { type: +d.type, age: +d.age, gender: +d.gender, size: +d.size, fur: +d.fur, vacc: +d.vacc, dew: +d.dew, ster: +d.ster, health: +d.health, fee: +d.fee, quantity: 1, photos: photos.length, breed: d.breed, color: +d.color, text: d.text, video: 0 }, b = bestOf(photos);
      const risk = C.waitRisk(C.profileRow(prof, photos[0].score), model), up = C.waitRisk(C.profileRow(prof, photos[b].score), model), p = { ...prof, id: 'my-' + newId(), name, wait: risk, scores: photos.map(x => x.score), photos: photos.map(x => x.url) };
      custom = custom.filter(c => c.name !== name); custom.push(p); const place = all().indexOf(p) + 1;
      res.replaceChildren(el('div', { cls: 'sum' }, el('h2', {}, `${name} is number ${place} of ${all().length} in the queue`), el('p', { style: 'margin-top:.5em' }, `Profiles like this one took over a month, or found no home in 100 days, ${Math.round(risk * 100)}% of the time. The longer the likely wait, the sooner players meet the pet.`), b && Math.abs(up - risk) >= .005 ? el('p', {}, `With photo ${b + 1} as the cover, the same estimate is ${Math.round(up * 100)}%. This is a pattern in past listings, not a promise.`) : null, el('div', { cls: 'row' }, el('button', { cls: 'btn', type: 'button', onclick: () => { current = p; location.hash = '#play'; } }, `Play ${name}'s first round`)))); res.scrollIntoView({ behavior: 'smooth', block: 'center' }); speak(`${name} is number ${place} in the queue`);
    } catch (x) { err.textContent = x.message; } } },
    el('div', { cls: 'field wide' }, el('label', { for: 'f-name' }, 'Name'), el('input', { id: 'f-name', name: 'name', maxlength: 14, required: true })),
    opts('type', 'Dog or cat', [['1', 'Dog'], ['2', 'Cat']], '2'), num('age', 'Age in months', 8, 0, 300), opts('breed', 'Breed', [['mixed', 'Mixed breed'], ['dsh', 'Domestic short hair'], ['dmh', 'Domestic medium hair'], ['other', 'Another breed']], 'dsh'), opts('color', 'Main colour', [['1', 'Black'], ['2', 'Brown'], ['3', 'Golden'], ['4', 'Yellow'], ['5', 'Cream'], ['6', 'Gray'], ['7', 'White']], '1'), opts('gender', 'Gender', [['1', 'Male'], ['2', 'Female']], '2'), opts('size', 'Size when grown', [['1', 'Small'], ['2', 'Medium'], ['3', 'Large'], ['4', 'Extra large']], '2'), opts('fur', 'Fur', [['1', 'Short'], ['2', 'Medium'], ['3', 'Long']], '1'), opts('health', 'Health', [['1', 'Healthy'], ['2', 'Minor injury'], ['3', 'Serious injury']], '1'), ...[['vacc', 'Vaccinated'], ['dew', 'Dewormed'], ['ster', 'Sterilised']].map(([k, t]) => opts(k, t, [['1', 'Yes'], ['2', 'No'], ['3', 'Not sure']], '1')), num('fee', 'Adoption fee (RM)', 0, 0, 10000),
    el('div', { cls: 'field wide' }, el('label', { for: 'f-text' }, 'Short description'), el('textarea', { id: 'f-text', name: 'text', maxlength: 1500 })), el('div', { cls: 'field wide' }, err, el('button', { cls: 'btn', type: 'submit' }, 'Put this pet in the queue')));
  main.replaceChildren(el('h1', {}, 'Add a pet that needs a home'), el('p', { cls: 'lede' }, 'Free for rescuers. The page rates the photos, estimates the wait from 14,993 past listings, and gives the pet its place in the game.'), el('div', { cls: 'cols' }, el('div', {}, picker(async list => { try { photos = await judgePhotos(list, box); box.replaceChildren(photoList(photos, bestOf(photos)), photos.length < 2 ? el('p', {}, 'Add one more photo, so that there is a choice.') : ''); } catch (e) { photos = null; box.replaceChildren(el('p', { cls: 'err' }, e.message)); } }), box), el('div', {}, form)), el('div', { style: 'margin-top:26px' }, res));
}

/* ---------- photo coach ---------- */
function coach() {
  let ph = null; const box = el('div'), more = el('div', { style: 'margin-top:44px' });
  const unlock = () => { const target = all()[0]; dialog(el('h2', {}, 'Photo coach, RM 5.00'), el('p', { style: 'margin-top:.5em' }, `You get a closer crop that suits the photo, a vote with friends on this phone, and a cover card to save. Half feeds ${target.name}, half keeps PetFinder.my running.`), el('p', {}, 'Practice checkout. No card is asked for.'), el('div', { cls: 'row' }, el('button', { cls: 'btn', type: 'button', onclick: () => { S.ledger = C.post(S.ledger, { id: newId(), kind: 'coach', pet: target.id, amount: 500, note: 'Photo coach pass', when: Date.now() }, S.rules); save(); $('#dlg').close(); paid(target); } }, 'Pay RM 5.00'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => $('#dlg').close() }, 'Not now'))); };
  async function paid(target) {
    $('.open', box)?.remove(); const b = bestOf(ph), msg = el('p', { cls: 'meter', role: 'status' }, 'Trying closer crops…'); more.replaceChildren(msg); const tries = [];
    for (const k of P.CROPS) { const c = P.crop(ph[b].c, k); await wait(15); tries.push({ k, c, s: await P.score(c, model.head) }); }
    const t = tries.reduce((a, x) => x.s > a.s ? x : a), gain = C.percentile(t.s, model.percentiles) - C.percentile(tries[0].s, model.percentiles), use = gain >= 3 ? t : tries[0]; let final = use.c;
    const name = el('input', { maxlength: 14, 'aria-label': "Your pet's name", placeholder: "Your pet's name", style: 'border:2px solid var(--line);border-radius:12px;padding:11px 14px;background:#fff' }), votes = el('div');
    more.replaceChildren(el('section', {}, el('h2', {}, use === tries[0] ? 'The whole photo is already the strongest crop' : `A ${use.k[0]} crop looks stronger`), use === tries[0] ? el('p', { style: 'margin-top:.5em' }, 'Four closer crops were tried and none was clearly better.') : el('div', { cls: 'before', style: 'margin-top:14px' }, [[tries[0], 'Before'], [use, 'After']].map(([x, l]) => el('figure', {}, el('img', { src: P.toUrl(x.c), alt: l }), el('figcaption', {}, `${l}: above ${C.percentile(x.s, model.percentiles)}% of photos`)))), el('p', { style: 'margin-top:14px' }, `Thank you. RM 2.50 went to ${target.name}'s bowl and RM 2.50 to PetFinder.my (practice money).`)),
      ph.length > 1 ? el('section', {}, el('h2', {}, 'Let friends vote on this phone'), el('p', { style: 'margin-top:.5em' }, 'Hand it round. Each friend picks six times.'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => vote(votes, ph, i => { final = i === b ? use.c : ph[i].c; }) }, 'Start a vote'), votes) : '',
      el('section', {}, el('h2', {}, 'Save the cover card'), el('div', { cls: 'row', style: 'margin-top:14px' }, name, el('button', { cls: 'btn', type: 'button', onclick: async () => { await document.fonts.ready; const d = P.card(final, C.cleanName(name.value) || 'Best photo', 'Best face forward'); d.toBlob(bl => { const a = el('a', { href: URL.createObjectURL(bl), download: 'pawrelay-cover.png' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }); } }, 'Save as a picture'))));
    more.scrollIntoView({ behavior: 'smooth' });
  }
  main.replaceChildren(el('h1', {}, 'Which photo of your pet is the one?'), el('p', { cls: 'lede' }, 'For any pet owner. See how your photos compare with thousands on PetFinder.my. The first look is free, and the full coach costs RM 5, which feeds a waiting pet.'), el('div', { cls: 'cols' }, el('div', {}, picker(async list => { more.replaceChildren(); try { ph = await judgePhotos(list, box); box.replaceChildren(photoList(ph, bestOf(ph)), el('button', { cls: 'btn open', type: 'button', onclick: unlock }, 'Open the full coach')); } catch (e) { box.replaceChildren(el('p', { cls: 'err' }, e.message)); } })), el('div', {}, box)), more);
}
function vote(box, ph, onBest) {
  let b = C.startBelief(ph.map(x => x.score), model.tau), n = 0, friends = 1; const r = C.rng(Date.now() >>> 0);
  const step = () => { if (n && n % 6 === 0 && !box.dataset.go) { const ch = C.chanceBest(b), t = C.leader(b); onBest(t); box.dataset.go = ''; box.replaceChildren(el('p', { style: 'margin-top:16px', role: 'status' }, `After ${friends} friend${friends === 1 ? '' : 's'}, photo ${t + 1} leads and is ${Math.round(ch[t] * 100)}% likely to be the best.`), el('img', { src: ph[t].url, alt: `Photo ${t + 1}`, style: 'width:min(260px,70%);border-radius:18px' }), el('div', { cls: 'row', style: 'margin-top:12px' }, el('button', { cls: 'btn quiet', type: 'button', onclick: () => { friends++; box.dataset.go = '1'; step(); } }, 'Next friend'))); return; }
    box.dataset.go = ''; const [l, q] = C.nextPair(b, r); box.replaceChildren(el('p', { style: 'margin-top:16px' }, `Friend ${friends}, pick ${n % 6 + 1} of 6`), el('div', { cls: 'pair', style: 'max-width:620px' }, [[l, q], [q, l]].map(([w, x]) => el('button', { type: 'button', cls: 'shot', 'aria-label': `Photo ${w + 1}`, onclick: () => { b = C.learn(b, w, x, model.sigma_vote); n++; step(); } }, el('img', { src: ph[w].url, alt: '', style: 'width:100%;height:100%;object-fit:cover' }))))); };
  step();
}

/* ---------- money ---------- */
function download(name, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const KIND = { sponsor: 'Sponsor', gift: 'Gift', coach: 'Photo coach' };
const A0 = { low: { rounds: 2, price: 1.5, giftRate: .5, coachRate: .2 }, middle: { rounds: 4, price: 5, giftRate: 1.5, coachRate: 1 }, high: { rounds: 8, price: 8, giftRate: 3, coachRate: 2 } }, AF = { users: 1000, verified: 90, gift: 1000, coach: 500, feePct: 3, feeFixed: 50, hosting: 200 };
let plan = { ...AF, ...A0.middle };
function money() {
  const sum = k => S.ledger.reduce((s, x) => s + (!k || x.kind === k ? x.amount : 0), 0), resc = S.ledger.reduce((s, x) => s + x.rescuer, 0), left = S.rules.pledge - C.spent(S.ledger), err = el('p', { cls: 'err', role: 'alert' });
  const by = {}; for (const x of S.ledger) { by[x.pet] = (by[x.pet] || 0) + x.rescuer; if (x.platform) by.platform = (by.platform || 0) + x.platform; }
  const set = (k, label, v, max) => el('div', { cls: 'field' }, el('label', { for: 's-' + k }, label), el('input', { id: 's-' + k, name: k, type: 'number', value: v, min: k === 'price' ? 1 : 0, max, step: 1, required: true }));
  let who = 'random', many = 1000; const out = el('p', { cls: 'out', role: 'status' });
  const runIt = () => { const a = C.attack(C.PLAYERS[who], many, 10, S.rules), paidShare = a.paidRounds / a.tried; out.textContent = { random: `${many.toLocaleString('en')} random clickers tried ${a.tried.toLocaleString('en')} rounds. ${a.paidRounds} were paid, so the attack cost the sponsor ${C.rm(a.cost)} instead of ${C.rm(a.tried * S.rules.price)}.`, person: `${many.toLocaleString('en')} careful people played 10 rounds each. ${Math.round(paidShare * 100)}% of their rounds were paid and ${a.stopped} of them were stopped by mistake.`, hurried: `${many.toLocaleString('en')} distracted people, right 88% of the time, played 10 rounds each. ${Math.round(paidShare * 100)}% of their rounds were paid and ${a.stopped} of them were stopped.` }[who]; };
  const tabs = el('div', { cls: 'row', style: 'margin:16px 0' }, [['random', 'Random clickers'], ['person', 'Careful people'], ['hurried', 'Distracted people']].map(([k, t]) => el('button', { cls: 'btn quiet', type: 'button', 'aria-pressed': String(k === who), onclick: e => { who = k; tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); runIt(); } }, t)));
  main.replaceChildren(el('h1', {}, 'Where the money goes'), el('ul', { cls: 'tot' }, [[C.rm(sum('sponsor')), 'from the sponsor'], [C.rm(sum('gift')), 'in gifts'], [C.rm(sum('coach')), 'from Photo coach'], [C.rm(resc), 'to rescuers'], [C.rm(sum() - resc), 'to PetFinder.my'], [C.rm(left), 'pledge left']].map(([a, b]) => el('li', {}, el('b', {}, a), el('span', {}, b)))),
    el('section', { style: 'margin-top:0' }, el('div', { cls: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['Pet', 'From', 'What for'].map(t => el('th', {}, t)), ['Paid', 'To rescuer', 'To PetFinder.my'].map(t => el('th', { cls: 'n' }, t)))), el('tbody', {}, S.ledger.length ? S.ledger.slice(-12).reverse().map(x => el('tr', {}, el('td', {}, petName(x.pet)), el('td', {}, KIND[x.kind]), el('td', {}, x.note), [x.amount, x.rescuer, x.platform].map(v => el('td', { cls: 'n' }, C.rm(v))))) : el('tr', {}, el('td', { colSpan: 6 }, 'Nothing yet. Play a round and it shows up here.'))))),
      el('div', { cls: 'row', style: 'margin-top:16px' }, el('button', { cls: 'btn quiet', type: 'button', disabled: !S.ledger.length, onclick: () => download('pawrelay-payouts.csv', C.csv([['Pay to', 'Amount (MYR)'], ...Object.entries(by).map(([k, v]) => [k === 'platform' ? 'PetFinder.my' : `Rescuer of ${petName(k)}`, (v / 100).toFixed(2)])])) }, 'Payout list (CSV)'), el('button', { cls: 'btn quiet', type: 'button', disabled: !S.ledger.length, onclick: () => download('pawrelay-ledger.csv', C.csv([['Id', 'Pet', 'From', 'What for', 'Amount (MYR)', 'To rescuer', 'To PetFinder.my'], ...S.ledger.map(x => [x.id, petName(x.pet), KIND[x.kind], x.note, ...[x.amount, x.rescuer, x.platform].map(v => (v / 100).toFixed(2))])])) }, 'Every payment (CSV)'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => dialog(el('h2', {}, 'Start again?'), el('p', { style: 'margin-top:.5em' }, 'This clears the rounds, batons and practice money on this device.'), el('div', { cls: 'row' }, el('button', { cls: 'btn', type: 'button', onclick: () => { S = fresh(); custom = []; current = null; save(); $('#dlg').close(); money(); } }, 'Clear everything'), el('button', { cls: 'btn quiet', type: 'button', onclick: () => $('#dlg').close() }, 'Keep it'))) }, 'Start again'))),
    el('section', { cls: 'cheat' }, el('h2', {}, 'Try to cheat the sponsor'), el('p', { style: 'margin-top:.5em' }, 'Send a crowd through the same person check that judged your own round. Everyone tries ten rounds.'), tabs, out),
    el('section', {}, el('h2', {}, 'The sponsor decides the limits'), el('p', { style: 'margin-top:.5em' }, 'A pet food brand, a clinic or a shop pledges a sum and pays only for verified rounds.'), el('form', { cls: 'grid', onsubmit: e => { e.preventDefault(); err.textContent = ''; try { const d = new FormData(e.target), n = { ...S.rules, price: +d.get('price'), pledge: +d.get('pledge') * 100, dayCap: +d.get('dayCap'), bowl: +d.get('bowl') }; C.checkRules(n); if (n.pledge < C.spent(S.ledger)) throw Error('The pledge cannot be less than what is already paid.'); S.rules = n; save(); money(); speak('Limits saved'); } catch (x) { err.textContent = x.message; } } }, set('price', 'Price of a verified round (sen)', S.rules.price, 1000), set('pledge', 'Total pledge (RM)', S.rules.pledge / 100, 1e6), set('dayCap', 'Paid rounds per device per day', S.rules.dayCap, 100), set('bowl', 'One bowl of food costs (sen)', S.rules.bowl, 10000), el('div', { cls: 'field wide' }, err, el('div', {}, el('button', { cls: 'btn', type: 'submit' }, 'Save limits'))))),
    calc()); runIt();
}
function calc() {
  const box = el('section'), draw = () => {
    const f = C.forecast(plan), sl = (k, label, min, max, step, fmt) => { const o = el('output', {}, fmt(plan[k])); return el('div', { cls: 'slide' }, el('label', { for: 'c-' + k }, label), o, el('input', { id: 'c-' + k, type: 'range', min, max, step, value: String(plan[k]), oninput: e => { plan[k] = +e.target.value; o.textContent = fmt(plan[k]); table(); } })); }, sum = el('div', { cls: 'sum' });
    const table = () => { const f = C.forecast(plan); sum.replaceChildren(el('h3', {}, 'A month with 1,000 active players'), el('table', { style: 'margin-top:8px' }, el('tbody', {}, [[`Sponsor, ${f.rounds.toLocaleString('en')} verified rounds`, f.sponsor], ['Gifts', f.gifts], ['Photo coach passes', f.coach], ['Payment fees', -f.fees], ['Hosting and model', -f.hosting], ['Left for the animals and PetFinder.my', f.net]].map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b < 0 ? '−' + C.rm(-b) : C.rm(b)))))), el('p', { style: 'margin:12px 0 0;font-size:.95rem' }, `That is ${Math.floor(Math.max(0, f.net) / S.rules.bowl).toLocaleString('en')} bowls. Nobody has measured these rates for PawRelay yet, so treat them as a plan to test.`)); };
    table(); box.replaceChildren(el('h2', {}, 'What could it raise?'), el('p', { style: 'margin-top:.5em' }, 'The site is a set of files and the photo model runs on the player\'s device, so there is no AI bill. RM 2 covers the downloads for 1,000 players at an ordinary price.'), el('div', { cls: 'row', style: 'margin:10px 0 20px' }, Object.keys(A0).map(k => el('button', { cls: 'btn quiet', type: 'button', onclick: () => { plan = { ...AF, ...A0[k] }; draw(); } }, { low: 'Careful guess', middle: 'Middle guess', high: 'Hopeful guess' }[k]))), el('div', { cls: 'cols' }, el('div', {}, sl('rounds', 'Rounds per player a month', 0, 20, 1, v => v), sl('price', 'Sponsor price per round', .5, 15, .5, v => v + ' sen'), sl('giftRate', 'Players who give RM 10', 0, 8, .1, v => v.toFixed(1) + '%'), sl('coachRate', 'Players who buy Photo coach', 0, 8, .1, v => v.toFixed(1) + '%')), sum)); };
  draw(); return box;
}

/* ---------- proof ---------- */
async function proof() { main.replaceChildren(el('p', { cls: 'loading' }, 'Opening the results…')); const m = await import('./proof.js'); m.render({ main, el, C, P, model, results }); }

/* ---------- start ---------- */
const pages = { play: () => play(), add, coach, money, proof };
function route() {
  const h = location.hash.slice(1); if (h.startsWith('b=')) { const p = receive(h.slice(2)); history.replaceState(null, '', location.pathname + location.search + '#play'); document.querySelectorAll('nav a').forEach(a => a.hash === '#play' ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); return play(p || undefined); }
  const k = pages[h] ? h : 'play'; game = null; document.querySelectorAll('nav a').forEach(a => { if (a.hash === '#' + k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); pages[k](); scrollTo(0, 0);
}
addEventListener('hashchange', route);
try {
  const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f); return r.json(); });
  [model, pets, results] = await Promise.all([get('data/model.json'), get('data/pets.json'), get('data/results.json')]); load(); route();
} catch (e) { console.error(e); main.replaceChildren(el('p', { cls: 'loading err' }, 'The pets could not be loaded. Check the connection and open the page again.')); }
