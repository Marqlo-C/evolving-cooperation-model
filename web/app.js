import { Simulation, STRATEGIES, PRESETS } from './sim.js';

// Categorical colors, validated for the dark stage (adjacent CVD + normal-vision checks).
export const COLORS = ['#338ced', '#eb6263', '#00a888', '#e76624', '#9887ef', '#0aac23', '#e24d8b', '#d28e05'];
const INK = { bg: '#12110f', grid: 'rgba(238,234,225,.07)', axis: '#756f66', text: '#c8c4bc', cross: 'rgba(238,234,225,.35)' };
const MONO = '"DM Mono", ui-monospace, Menlo, monospace';

const $ = id => document.getElementById(id);
const grid = $('grid'), gctx = grid.getContext('2d');
const chart = $('chart'), cctx = chart.getContext('2d');
const tip = $('tip');
const MAX_STEPS = 1500;

let sim, preset = 'tft-vs-d', running = false, hoverStep = null, lastFrame = 0;

// ---- setup ------------------------------------------------------------------
for (const [key, p] of Object.entries(PRESETS)) {
  const b = document.createElement('button');
  b.className = 'chip'; b.dataset.preset = key; b.textContent = p.chip;
  b.onclick = () => { preset = key; setRunning(false); reset(); };
  $('presets').append(b);
}

function params() {
  const num = id => Number($(id).value);
  return {
    counts: PRESETS[preset].counts,
    memorySize: Math.max(2, num('memorySize') || 3),
    mutationRate: Math.min(1, Math.max(0, num('mutationRate') || 0)),
    payoff: { CC: num('pCC'), DD: num('pDD'), CD: num('pCD'), DC: num('pDC') },
    seed: Math.max(1, num('seed') || 1),
  };
}

function active() {
  const seen = new Set();
  for (const h of sim.history) h.counts.forEach((n, i) => n && seen.add(i));
  return [...seen].sort((a, b) => a - b);
}

function reset() {
  sim = new Simulation(params());
  hoverStep = null; tip.hidden = true;
  for (const b of $('presets').children) b.classList.toggle('on', b.dataset.preset === preset);
  $('blurb').textContent = PRESETS[preset].blurb;
  buildLegend();
  draw();
}

function buildLegend() {
  const ul = $('legend');
  ul.innerHTML = '';
  for (const i of active()) {
    const li = document.createElement('li');
    li.dataset.s = i;
    li.innerHTML = `<span class="sw" style="background:${COLORS[i]}"></span><span>${STRATEGIES[i].label}</span><span class="n"></span>`;
    ul.append(li);
  }
}

// ---- drawing ------------------------------------------------------------------
function fit(c) {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

function drawGrid() {
  const { w, h, dpr } = fit(grid);
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  gctx.fillStyle = INK.bg;
  gctx.fillRect(0, 0, w, h);
  const size = Math.min(w, h), ox = (w - size) / 2, oy = (h - size) / 2;
  const cell = size / sim.p.width, r = Math.max(1.1, cell * 0.4);
  for (let s = 0; s < STRATEGIES.length; s++) {
    gctx.fillStyle = COLORS[s];
    gctx.beginPath();
    for (const a of sim.agents) {
      if (a.strategy !== s) continue;
      const cx = ox + (a.x + 0.5) * cell, cy = oy + (a.y + 0.5) * cell;
      gctx.moveTo(cx + r, cy);
      gctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    gctx.fill();
  }
}

function drawChart() {
  const { w, h, dpr } = fit(chart);
  cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cctx.clearRect(0, 0, w, h);
  const pad = { l: 38, r: 58, t: 8, b: 22 };
  const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
  const hist = sim.history;
  const xMax = Math.max(200, Math.ceil((hist.length - 1) / 100) * 100);
  const yMax = Math.max(500, Math.ceil(Math.max(...hist.flatMap(r => r.counts)) / 500) * 500);
  const X = s => pad.l + (s / xMax) * pw, Y = v => pad.t + ph - (v / yMax) * ph;

  cctx.font = `400 10.5px ${MONO}`;
  cctx.lineWidth = 1;
  cctx.textAlign = 'right'; cctx.textBaseline = 'middle';
  for (let k = 0; k <= 4; k++) {
    const v = (yMax / 4) * k;
    cctx.strokeStyle = INK.grid;
    cctx.beginPath(); cctx.moveTo(pad.l, Math.round(Y(v)) + .5); cctx.lineTo(pad.l + pw, Math.round(Y(v)) + .5); cctx.stroke();
    cctx.fillStyle = INK.axis; cctx.fillText(Math.round(v), pad.l - 8, Y(v));
  }
  cctx.textAlign = 'center'; cctx.textBaseline = 'top';
  const xt = xMax <= 400 ? 100 : xMax <= 1000 ? 250 : 500;
  for (let s = 0; s <= xMax; s += xt) cctx.fillText(s, X(s), pad.t + ph + 7);

  const ids = active();
  cctx.lineWidth = 2; cctx.lineJoin = 'round';
  for (const i of ids) {
    cctx.strokeStyle = COLORS[i];
    cctx.beginPath();
    hist.forEach((r, k) => k ? cctx.lineTo(X(r.step), Y(r.counts[i])) : cctx.moveTo(X(r.step), Y(r.counts[i])));
    cctx.stroke();
  }

  // direct labels at the line ends, nudged apart
  const last = hist[hist.length - 1];
  const labels = ids.map(i => ({ i, y: Y(last.counts[i]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) labels[k].y = Math.max(labels[k].y, labels[k - 1].y + 13);
  const over = labels.length ? labels[labels.length - 1].y - (pad.t + ph) : 0;
  if (over > 0) labels.forEach(l => (l.y -= over));
  cctx.textAlign = 'left'; cctx.textBaseline = 'middle'; cctx.font = `400 10.5px ${MONO}`;
  for (const l of labels) {
    const x = X(last.step) + 7;
    cctx.fillStyle = COLORS[l.i];
    cctx.beginPath(); cctx.arc(x + 3, l.y, 3, 0, Math.PI * 2); cctx.fill();
    cctx.fillStyle = INK.text;
    cctx.fillText(STRATEGIES[l.i].short, x + 10, l.y);
  }

  if (hoverStep != null && hoverStep < hist.length) {
    const r = hist[hoverStep], x = X(r.step);
    cctx.strokeStyle = INK.cross; cctx.lineWidth = 1;
    cctx.beginPath(); cctx.moveTo(Math.round(x) + .5, pad.t); cctx.lineTo(Math.round(x) + .5, pad.t + ph); cctx.stroke();
    for (const i of ids) {
      cctx.fillStyle = COLORS[i]; cctx.strokeStyle = INK.bg; cctx.lineWidth = 2;
      cctx.beginPath(); cctx.arc(x, Y(r.counts[i]), 4, 0, Math.PI * 2); cctx.fill(); cctx.stroke();
    }
  }
  chart._geo = { pad, pw, xMax };
}

function updateText() {
  const c = sim.history[sim.history.length - 1].counts;
  if (active().length !== $('legend').children.length) buildLegend();
  for (const li of $('legend').children) {
    const n = c[li.dataset.s];
    li.querySelector('.n').textContent = n;
    li.classList.toggle('gone', n === 0);
  }
  const rate = sim.history[sim.history.length - 1].coopRate;
  $('stats').innerHTML =
    `<span class="k">step   </span>${sim.steps}\n` +
    `<span class="k">agents </span>${sim.agents.length}\n` +
    `<span class="k">mutual C </span>${rate == null ? '–' : Math.round(rate * 100) + '%'}`;
}

function draw() { drawGrid(); drawChart(); updateText(); }

// ---- loop -----------------------------------------------------------------------
function setRunning(on) {
  running = on && sim.agents.length > 0 && sim.steps < MAX_STEPS;
  $('play').textContent = running ? '❚❚' : '▶';
  $('play').setAttribute('aria-label', running ? 'Pause' : 'Play');
  if (running) requestAnimationFrame(loop);
}

function loop(t) {
  if (!running) return;
  const spd = Number($('speed').value);
  const perFrame = spd > 10 ? spd - 9 : 1;     // above 10, several steps per frame
  const interval = spd > 10 ? 0 : 400 / spd;    // at 10 and below, throttle
  if (t - lastFrame >= interval) {
    for (let k = 0; k < perFrame && sim.agents.length && sim.steps < MAX_STEPS; k++) sim.step();
    lastFrame = t;
    draw();
    if (!sim.agents.length || sim.steps >= MAX_STEPS) return setRunning(false);
  }
  requestAnimationFrame(loop);
}

const step = () => { setRunning(false); if (sim.agents.length) { sim.step(); draw(); } };
$('play').onclick = () => setRunning(!running);
$('stepBtn').onclick = step;
$('reset').onclick = () => { setRunning(false); reset(); };
$('speed').oninput = e => { $('speed-v').textContent = e.target.value; };
$('tuneBtn').onclick = () => {
  const open = $('tune').hidden;
  $('tune').hidden = !open;
  $('tuneBtn').classList.toggle('on', open);
  $('tuneBtn').setAttribute('aria-pressed', String(open));
  draw();
};
document.addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); setRunning(!running); }
  else if (e.key === 'ArrowRight') step();
  else if (e.key === 'r' || e.key === 'R') { setRunning(false); reset(); }
});

chart.addEventListener('pointermove', e => {
  const g = chart._geo; if (!g) return;
  const rect = chart.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const s = Math.round(((px - g.pad.l) / g.pw) * g.xMax);
  if (s < 0 || s >= sim.history.length) { hoverStep = null; tip.hidden = true; drawChart(); return; }
  hoverStep = s;
  const r = sim.history[s];
  tip.innerHTML = `<div><span>Step</span><b>${r.step}</b></div>` +
    active().map(i => `<div><span><i style="background:${COLORS[i]}"></i>${STRATEGIES[i].label}</span><b>${r.counts[i]}</b></div>`).join('');
  tip.hidden = false;
  tip.style.left = `${px + 14 + tip.offsetWidth > rect.width ? px - 14 - tip.offsetWidth : px + 14}px`;
  drawChart();
});
chart.addEventListener('pointerleave', () => { hoverStep = null; tip.hidden = true; drawChart(); });
new ResizeObserver(() => draw()).observe(document.querySelector('.lab-stage'));
document.fonts?.ready.then(() => draw());

// URL params: ?preset=tft-vs-d&steps=150&seed=2&autoplay=1
const q = new URLSearchParams(location.search);
if (PRESETS[q.get('preset')]) preset = q.get('preset');
if (q.get('seed')) $('seed').value = q.get('seed');
reset();
const pre = Math.min(MAX_STEPS, Number(q.get('steps') || 0));
for (let k = 0; k < pre && sim.agents.length; k++) sim.step();
draw();
if (q.get('autoplay') === '1') setRunning(true);
