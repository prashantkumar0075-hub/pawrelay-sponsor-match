// Photos on the visitor's own device: reading, spoiling for check pairs, and scoring with the photo model. Nothing is uploaded.
import * as C from './core.js';
export const ENCODER = 'https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx';      // Apache 2.0, 24.5 MB, kept by the browser after the first visit

export const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error('This photo could not be opened.')); i.src = src; });
const sizeOf = i => [i.naturalWidth || i.width, i.naturalHeight || i.height];
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });

export async function openFile(file) {
  if (!/^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)) throw Error(`${file.name || 'This file'} is not a photo this page can open. Use JPG, PNG or WebP.`);
  if (file.size > 25e6) throw Error(`${file.name || 'This photo'} is over 25 MB. Use a smaller copy.`);
  const url = URL.createObjectURL(file);
  try { const im = await loadImg(url), [w, h] = sizeOf(im); if (w < 80 || h < 80) throw Error('This photo is too small to judge.'); const s = Math.min(1, 1600 / Math.max(w, h)), c = sheet(w * s, h * s); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); c.small = Math.min(w, h); return c; }
  finally { URL.revokeObjectURL(url); }
}
export const toUrl = (c, max = 900) => { const s = Math.min(1, max / Math.max(c.width, c.height)), d = sheet(c.width * s, c.height * s); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); return d.toDataURL('image/jpeg', 0.86); };

// Both sides of a pair are painted here and then look alike to the page code. side: undefined for a normal photo, or [kind, isSpoiled].
const noise = (() => { let c; return () => { if (c) return c; c = sheet(224, 224); const x = c.getContext('2d'), d = x.createImageData(224, 224); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 256; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; }; })();
function altered(img, kind, spoiled, corner) {
  let [w, h] = sizeOf(img); const s = Math.min(1, 900 / Math.max(w, h)); w = Math.round(w * s); h = Math.round(h * s);
  const out = sheet(w, h), x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; const k448 = Math.max(w, h) / 448;
  const soft = k => { const t = sheet(w / k448 / k, h / k448 / k), y = t.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(img, 0, 0, t.width, t.height); x.drawImage(t, 0, 0, w, h); }, veil = c => { x.fillStyle = c; x.fillRect(0, 0, w, h); };
  if (!spoiled) { if (kind === 'flip' || kind === 'corner' || kind === 'copier') soft(3); else x.drawImage(img, 0, 0, w, h); if (kind === 'corner') veil('rgba(0,0,0,.2)'); return out; }
  if (kind === 'blur') soft(14);
  if (kind === 'grain') { x.drawImage(img, 0, 0, w, h); x.globalAlpha = .55; x.imageSmoothingEnabled = false; x.drawImage(noise(), 0, 0, w / k448 / 2, h / k448 / 2, 0, 0, w, h); }
  if (kind === 'washed') { x.drawImage(img, 0, 0, w, h); veil('rgba(255,255,255,.78)'); }
  if (kind === 'copier') { x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), a = d.data, g = i => a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; let m = 0; for (let i = 0; i < a.length; i += 4) m += g(i); m /= a.length / 4; for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = g(i) > m ? 245 : 10; x.putImageData(d, 0, 0); }      // harsh black and white: more contrast and sharper edges than the good photo
  if (kind === 'flip') { x.translate(0, h); x.scale(1, -1); x.drawImage(img, 0, 0, w, h); }
  if (kind === 'corner') { const [W, H] = sizeOf(img), a = W * .28, b = H * .28; x.drawImage(img, corner & 1 ? W - a : 0, corner & 2 ? H - b : 0, a, b, 0, 0, w, h); }
  return out;
}
export function paint(canvas, img, side, corner = 0) {
  const src = side ? altered(img, side[0], side[1], corner) : img, [w, h] = sizeOf(src);
  const d = Math.min(2, devicePixelRatio || 1), A = canvas.width = Math.min(1000, Math.round((canvas.clientWidth || 420) * d)), B = canvas.height = Math.min(1000, Math.round((canvas.clientHeight || 420) * d)), g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high';
  const t = sheet(20, 20), fill = Math.max(A / w, B / h); t.getContext('2d').drawImage(src, 0, 0, 20, 20); g.globalAlpha = .55; g.drawImage(t, (A - w * fill) / 2, (B - h * fill) / 2, w * fill, h * fill); g.globalAlpha = 1;
  const r = w / h, cut = Math.max(.72, Math.min(1.3, r)), cw = r > cut ? h * cut : w, ch = r > cut ? h : w / cut, k = Math.min(A / cw, B / ch), W = cw * k, H = ch * k;      // trims only very long photos
  g.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, (A - W) / 2, (B - H) / 2, W, H);
}

export function rgbOf(c) { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, out = new Uint8ClampedArray(n * 3); for (let i = 0; i < n; i++) { out[i * 3] = d[i * 4]; out[i * 3 + 1] = d[i * 4 + 1]; out[i * 3 + 2] = d[i * 4 + 2]; } return out; }
export function facts(c) { const s = Math.min(1, 448 / Math.max(c.width, c.height)), d = sheet(c.width * s, c.height * s), x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.height); const px = C.pixels(rgbOf(d), d.width, d.height); return C.tips(px, c.small || c.width, c.small || c.height); }

let session = null, ort = null;
export async function ready(onProgress = () => {}) {
  if (session) return session;
  session = (async () => {
    ort = await import('./vendor/ort.wasm.min.mjs'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
    const bytes = await download(window.PAWRELAY_ENCODER || ENCODER, onProgress);
    return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })();
  try { return await session; } catch (e) { session = null; console.warn(e); throw Error('The photo model could not be downloaded. Check the connection and try again.'); }
}
async function download(url, onProgress) {
  const keep = 'caches' in window ? await caches.open('pawrelay-model').catch(() => null) : null; let res = keep && await keep.match(url).catch(() => null);
  if (!res) { res = await fetch(url); if (!res.ok) throw Error('HTTP ' + res.status); if (keep) keep.put(url, res.clone()).catch(() => {}); }
  const total = +res.headers.get('content-length') || 24.5e6, reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onProgress(Math.min(99, Math.round(100 * n / total))); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
export async function scoreSquare(sq, head) { const s = await ready(), t = new ort.Tensor('float32', C.toTensor(sq), [1, 3, C.SIZE, C.SIZE]), o = await s.run({ [s.inputNames[0]]: t }); return C.appeal(Object.values(o).find(v => v.dims.length === 3).data, head); }
export const score = (canvas, head) => scoreSquare(C.toSquare(rgbOf(canvas), canvas.width, canvas.height), head);
// The same test picture as in the notebook: the page can prove that it computes the same number.
export function testPicture() { const o = new Uint8ClampedArray(224 * 224 * 3); for (let y = 0; y < 224; y++) for (let x = 0; x < 224; x++) { const i = (y * 224 + x) * 3; o[i] = Math.floor(x * 255 / 223); o[i + 1] = Math.floor(y * 255 / 223); o[i + 2] = Math.floor((x + y) * 255 / 446); } return o; }

export const CROPS = [['whole photo', 0, 0, 1, 1], ['closer, centre', .12, .12, .76, .76], ['closer, upper half', .1, .02, .8, .74], ['closer, left', 0, .1, .78, .78], ['closer, right', .22, .1, .78, .78]];
export const crop = (c, [, x, y, w, h]) => { const d = sheet(c.width * w, c.height * h); d.getContext('2d').drawImage(c, c.width * x, c.height * y, d.width, d.height, 0, 0, d.width, d.height); d.small = Math.min(d.width, d.height); return d; };

export function card(c, name, line) {                              // the cover card an owner can save and share
  const d = sheet(1080, 1350), g = d.getContext('2d'); g.fillStyle = '#0e3f46'; g.fillRect(0, 0, 1080, 1350);
  const s = 960, k = Math.max(s / c.width, s / c.height), w = s / k, h = s / k; g.save(); g.beginPath(); g.roundRect(60, 60, s, s, 48); g.clip(); g.drawImage(c, (c.width - w) / 2, (c.height - h) / 2, w, h, 60, 60, s, s); g.restore();
  g.fillStyle = '#ffc23c'; let f = 104; do g.font = `800 ${f}px Baloo, sans-serif`; while (g.measureText(name).width > 960 && (f -= 4) > 40); g.fillText(name, 60, 1160); g.fillStyle = '#fff'; g.font = '600 38px Hanken, sans-serif'; g.fillText(line, 60, 1228); g.globalAlpha = .8; g.font = '400 30px Hanken, sans-serif'; g.fillText('Cover chosen with PawRelay', 60, 1290); return d;
}
