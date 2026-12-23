'use strict';
/* Hier trägst du ein, wohin der Antwortknopf führt. Solange beides leer ist,
   öffnet er WhatsApp mit freier Chat-Auswahl. */
const CONFIG = { absender: 'David', whatsapp: '', instagram: '' };

/* Personendaten stehen nur hinter dem # und erreichen nie den Server.
   n=Vorname  l=de|en  a=du|sie  t=persönlicher Satz  c=w|i (Antwortkanal) */
const P = (() => {
  let q = new URLSearchParams(location.hash.slice(1));
  /* k = dieselben Angaben, verpackt, damit Name und Satz im Chat nicht im Link lesbar sind */
  if (q.get('k')) try { q = new URLSearchParams(new TextDecoder().decode(Uint8Array.from(atob(q.get('k').replace(/-/g, '+').replace(/\./g, '/')), c => c.charCodeAt(0)))); } catch (e) {}
  const clean = (s, n) => Array.from((s || '').normalize('NFC').replace(/[\u0000-\u001f<>{}]/g, '').replace(/\s+/g, ' ').trim()).slice(0, n).join('');
  const l = (q.get('l') || '').toLowerCase();
  return {
    name: clean(q.get('n'), 26),
    lang: l === 'en' || l === 'de' ? l : ((navigator.language || 'de').toLowerCase().startsWith('de') ? 'de' : 'en'),
    sie: q.get('a') === 'sie', satz: clean(q.get('t'), 180), kanal: q.get('c') === 'i' ? 'i' : 'w'
  };
})();
addEventListener('hashchange', () => location.reload());
document.documentElement.lang = P.lang;
const DE = P.lang === 'de';
const T = (du, sie, en) => DE ? (P.sie ? sie : du) : en;
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const RUHIG = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Ton: wird erst durch eine Berührung freigeschaltet, alles live erzeugt. */
const Ton = (() => {
  let ac, out, an = true;
  const wake = () => {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        out = ac.createGain(); out.gain.value = .5;
        const d = ac.createDelay(1), f = ac.createGain(), w = ac.createGain();
        d.delayTime.value = .27; f.gain.value = .35; w.gain.value = .3;
        out.connect(ac.destination); out.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(ac.destination);
      }
      if (ac.state !== 'running') ac.resume();
    } catch (e) { an = false; }
  };
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(e => addEventListener(e, wake, { passive: true }));
  const note = (f, dur = .5, vol = .2, type = 'sine', at = 0) => {
    if (!an || !ac || ac.state !== 'running') return;
    const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
  };
  const noise = (dur = .3, vol = .2, freq = 1500, at = 0) => {
    if (!an || !ac || ac.state !== 'running') return;
    const n = ac.sampleRate * dur | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(ac.currentTime + at);
  };
  const b = document.createElement('button'); b.id = 'ton';
  const lab = () => { b.textContent = DE ? (an ? 'Ton an' : 'Ton aus') : (an ? 'Sound on' : 'Sound off'); b.setAttribute('aria-pressed', an); };
  b.onclick = e => { e.stopPropagation(); an = !an; lab(); }; lab();
  document.addEventListener('DOMContentLoaded', () => document.body.append(b));
  return { note, noise, akkord: (fs, step = .07, dur = 1.8, vol = .13) => fs.forEach((f, i) => { note(f, dur, vol, 'triangle', i * step); note(f * 2, dur * .6, vol * .3, 'sine', i * step); }) };
})();
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* Name in ein bis zwei Zeilen teilen: erst am Bindestrich/Leerzeichen, sonst gar nicht. */
function zeilen(name) {
  const u = name.toLocaleUpperCase(P.lang);
  if (Array.from(u).length > 9) {
    const m = [...u.matchAll(/[-\s]/g)].map(x => x.index).sort((a, b) => Math.abs(a - u.length / 2) - Math.abs(b - u.length / 2))[0];
    if (m > 0) return [u.slice(0, m + 1).trim(), u.slice(m + 1).trim()].filter(Boolean);
  }
  return [u];
}
/* Text als Raster. Jede Zeile füllt die Breite, kurze Namen werden nicht verzerrt breit. */
function raster(lines, cols, rows) {
  const Q = 8, c = document.createElement('canvas'); c.width = cols * Q; c.height = rows * Q;
  const x = c.getContext('2d', { willReadFrequently: true }), gap = 5 * Q;
  x.font = '500 200px "Avenir Next","Open Sans","Noto Sans",Roboto,"Helvetica Neue",Arial,sans-serif';
  /* Buchstaben einzeln setzen, mit etwas Luft dazwischen wie im Logo */
  const m = lines.map(l => {
    const z = Array.from(l), t = x.measureText(l), luft = 200 * (z.length > 7 ? .08 : .13), pos = []; let q = 0;
    z.forEach((c, i) => { pos.push(q); q = x.measureText(z.slice(0, i + 1).join('')).width + luft * (i + 1); });
    const L = x.measureText(z[0]).actualBoundingBoxLeft, A = t.actualBoundingBoxAscent;
    return { z, pos, L, A, w: L + pos[pos.length - 1] + x.measureText(z[z.length - 1]).actualBoundingBoxRight || 1, h: A + t.actualBoundingBoxDescent || 1 };
  });
  const raw = m.map(k => clamp(k.h / k.w, .12, .7)), sum = raw.reduce((a, b) => a + b, 0), H = c.height - gap * (lines.length - 1);
  /* Höchstens 1,45-fach gestreckt, damit die Schrift klar bleibt */
  const hs = m.map((k, i) => Math.min(H * raw[i] / sum, k.h * c.width / k.w * 1.45));
  let y = (H - hs.reduce((a, b) => a + b, 0)) / 2;
  m.forEach((k, i) => {
    const h = hs[i], sy = h / k.h, sx = Math.min(c.width / k.w, sy * 1.15), w = k.w * sx;
    x.setTransform(sx, 0, 0, sy, (c.width - w) / 2 + k.L * sx, y + k.A * sy); k.z.forEach((b, j) => x.fillText(b, k.pos[j], 0)); y += h + gap;
  });
  const d = x.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    let a = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) a += d[((r * Q + j) * c.width + q * Q + i) * 4 + 3];
    out[r * cols + q] = a / (Q * Q) > 100 ? 1 : 0;
  }
  out.bild = farbe => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; const v = x.createLinearGradient(0, 0, c.width * .25, c.height); farbe.forEach((f, i) => v.addColorStop(i / (farbe.length - 1), f)); x.fillStyle = v; x.fillRect(0, 0, c.width, c.height); return c; };
  return out;
}
const rasterBreite = ls => clamp(Math.max(...ls.map(l => Array.from(l).length)) * 12, 104, 140);

function antwortLink(el) {
  const txt = encodeURIComponent(DE ? 'Deine Karte ist angekommen. ' : 'Your card made it here. ');
  el.textContent = DE ? CONFIG.absender + ' antworten' : 'Reply to ' + CONFIG.absender;
  const ig = CONFIG.instagram && (P.kanal === 'i' || !CONFIG.whatsapp);
  el.href = ig ? 'https://ig.me/m/' + CONFIG.instagram : 'https://wa.me/' + CONFIG.whatsapp + '?text=' + txt;
  el.rel = 'noopener';
}
const schlusssatz = () => P.satz || T(
  'Von allen Seiten betrachtet: schön, dass es dich gibt.',
  'Von allen Seiten betrachtet: schön, dass wir uns kennen.',
  P.sie ? 'Looked at from every angle: I’m glad we know each other.' : 'I checked from every angle. Still very glad you exist.');
