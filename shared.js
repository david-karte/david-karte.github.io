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
  const lab = () => {
    b.setAttribute('aria-label', DE ? 'Ton' : 'Sound'); b.setAttribute('aria-pressed', an);
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5v5h3l4 3.5V4L6 7.5z"/>' + (an ? '<path d="M13 7.5q1.6 2.5 0 5M15.5 5.5q3 4.5 0 9"/>' : '<path d="M13.5 8l4 4M17.5 8l-4 4"/>') + '</svg>';
  };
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
/* Text als Raster. Alle Zeilen haben dieselbe Schriftgröße und werden nie verzerrt.
   Kürzere Zeilen werden gesperrt, höchstens um .42 em, und sitzen auf der Mittelachse. */
function raster(lines, cols, rows) {
  const Q = 8, c = document.createElement('canvas'); c.width = cols * Q; c.height = rows * Q;
  const x = c.getContext('2d', { willReadFrequently: true }), E = 200;
  x.font = '500 200px "Avenir Next","Open Sans","Noto Sans",Roboto,"Helvetica Neue",Arial,sans-serif';
  const m = lines.map(l => {
    const z = Array.from(l), links = x.measureText(z[0]).actualBoundingBoxLeft, vor = z.map((_, i) => x.measureText(z.slice(0, i).join('')).width);
    return { z, links, vor, roh: links + vor[z.length - 1] + x.measureText(z[z.length - 1]).actualBoundingBoxRight, oben: x.measureText(l).actualBoundingBoxAscent };
  });
  const breit = Math.max(...m.map(k => k.roh + E * .12 * (k.z.length - 1))), kap = x.measureText('H').actualBoundingBoxAscent, zeile = kap * 1.52;
  const hoch = kap + zeile * (m.length - 1), f = Math.min(c.width / breit, c.width * .3 / kap, c.height * .8 / hoch);
  const y0 = (c.height - hoch * f) / 2 + kap * f;
  m.forEach((k, i) => {
    const n = k.z.length - 1, luft = n ? Math.min(E * .42, (breit - k.roh) / n) : 0, w = (k.roh + luft * n) * f;
    x.setTransform(f, 0, 0, f, (c.width - w) / 2 + k.links * f, y0 + i * zeile * f);
    k.z.forEach((b, j) => x.fillText(b, k.vor[j] + luft * j, 0));
  });
  const d = x.getImageData(0, 0, c.width, c.height).data, out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    let a = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) a += d[((r * Q + j) * c.width + q * Q + i) * 4 + 3];
    out[r * cols + q] = a / (Q * Q) > 75 ? 1 : 0;
  }
  out.anteil = hoch * f / c.height; /* sichtbare Höhe ohne Leerraum */
  out.ueber = Math.max(0, m[0].oben - kap * 1.04) * f / c.height; /* Platz für Umlautpunkte */
  out.bild = farbe => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in'; const v = x.createLinearGradient(0, 0, c.width * .25, c.height); farbe.forEach((f, i) => v.addColorStop(i / (farbe.length - 1), f)); x.fillStyle = v; x.fillRect(0, 0, c.width, c.height); return c; };
  return out;
}
const rasterBreite = ls => clamp(Math.max(...ls.map(l => Array.from(l).length)) * 15, 132, 180);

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

/* Gemeinsames Layout beider Karten: eine Mittelachse, eine Breite, Abstände im 8er-Raster */
const breiteVon = (W, H) => Math.min(W - 64, H * .72, 440);
