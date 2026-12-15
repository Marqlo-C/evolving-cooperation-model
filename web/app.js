import { Simulation, STRATEGIES, PRESETS } from './sim.js';

// Categorical colors, validated for the dark surface (adjacent CVD + normal-vision checks).
export const COLORS = ['#338ced', '#eb6263', '#00a888', '#e76624', '#9887ef', '#0aac23', '#e24d8b', '#d28e05'];

const $ = id => document.getElementById(id);
const grid = $('grid'), gctx = grid.getContext('2d');
const chart = $('chart'), cctx = chart.getContext('2d');
const tip = $('tip');

let sim, running = false, hoverStep = null, lastFrame = 0;
const MAX_STEPS = 1500;

// ---- setup ------------------------------------------------------------------
for (const [key, p] of Object.entries(PRESETS)) {
  const o = document.createElement('option');
  o.value = key; o.textContent = p.title;
  $('preset').append(o);
}

function params() {
  const preset = PRESETS[$('preset').value];
  const num = id => Number($(id).value);
  return {
    counts: preset.counts,
    memorySize: Math.max(2, num('memorySize')),
    mutationRate: Math.min(1, Math.max(0, num('mutationRate'))),
    payoff: { CC: num('pCC'), DD: num('pDD'), CD: num('pCD'), DC: num('pDC') },
    seed: Math.max(1, num('seed')),
  };
}

function active() {
  // strategies in this run: started with agents, or appeared through mutation
  const seen = new Set();
  for (const h of sim.history) h.counts.forEach((n, i) => n && seen.add(i));
  return [...seen].sort((a, b) => a - b);
}

function reset() {
  sim = new Simulation(params());
  $('blurb').textContent = PRESETS[$('preset').value].blurb;
  buildLegend();
  draw();
}

function buildLegend() {
  const ul = $('legend');
  ul.innerHTML = '';
  for (const i of active()) {
    const li = document.createElement('li');
    li.dataset.s = i;
    li.innerHTML = `<span class="dot" style="background:${COLORS[i]}"></span><span>${STRATEGIES[i].label}</span><span class="n"></span>`;
    ul.append(li);
  }
}

// ---- drawing ------------------------------------------------------------------
function sizeCanvas(c, cssH) {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = cssH ?? c.clientHeight;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  }
  return { w, h, dpr };
}

function drawGrid() {
  const { w, dpr } = sizeCanvas(grid, grid.clientWidth);
  gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  gctx.fillStyle = '#14161a';
  gctx.fillRect(0, 0, w, w);
  const cell = w / sim.p.width, r = Math.max(1.2, cell * 0.42);
  for (let s = 0; s < STRATEGIES.length; s++) {
    gctx.fillStyle = COLORS[s];
    gctx.beginPath();
    for (const a of sim.agents) {
      if (a.strategy !== s) continue;
      const cx = (a.x + 0.5) * cell, cy = (a.y + 0.5) * cell;
      gctx.moveTo(cx + r, cy);
      gctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
    gctx.fill();
  }
}

function drawChart() {
  const { w, h, dpr } = sizeCanvas(chart, 220);
  cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cctx.clearRect(0, 0, w, h);
  const pad = { l: 44, r: 150, t: 10, b: 24 };
  const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
  const hist = sim.history;
  const xMax = Math.max(200, hist.length - 1);
  const yMax = Math.max(500, Math.ceil(Math.max(...hist.flatMap(h => h.counts)) / 500) * 500);
  const X = s => pad.l + (s / xMax) * pw, Y = v => pad.t + ph - (v / yMax) * ph;

  // grid + axes
  cctx.font = '11px ui-monospace, Menlo, monospace';
  cctx.fillStyle = '#9ba1aa'; cctx.strokeStyle = '#24272d'; cctx.lineWidth = 1;
  cctx.textAlign = 'right'; cctx.textBaseline = 'middle';
  for (let v = 0; v <= yMax; v += yMax / 4) {
    cctx.beginPath(); cctx.moveTo(pad.l, Y(v) + .5); cctx.lineTo(pad.l + pw, Y(v) + .5); cctx.stroke();
    cctx.fillText(Math.round(v), pad.l - 8, Y(v));
  }
  cctx.textAlign = 'center'; cctx.textBaseline = 'top';
  const xt = xMax <= 400 ? 50 : xMax <= 1000 ? 100 : 250;
  for (let s = 0; s <= xMax; s += xt) cctx.fillText(s, X(s), pad.t + ph + 6);

  // lines
  const ids = active();
  cctx.lineWidth = 2; cctx.lineJoin = 'round';
  for (const i of ids) {
    cctx.strokeStyle = COLORS[i];
    cctx.beginPath();
    hist.forEach((hh, k) => k ? cctx.lineTo(X(hh.step), Y(hh.counts[i])) : cctx.moveTo(X(hh.step), Y(hh.counts[i])));
    cctx.stroke();
  }

  // direct labels at line ends, nudged apart
  const last = hist[hist.length - 1];
  const labels = ids.map(i => ({ i, y: Y(last.counts[i]) })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < labels.length; k++) labels[k].y = Math.max(labels[k].y, labels[k - 1].y + 14);
  const overflow = labels.length ? labels[labels.length - 1].y - (pad.t + ph) : 0;
  if (overflow > 0) labels.forEach(l => (l.y -= overflow));
  cctx.textAlign = 'left'; cctx.textBaseline = 'middle'; cctx.font = '12px Inter, system-ui, sans-serif';
  for (const l of labels) {
    const x = X(last.step) + 8;
    cctx.fillStyle = COLORS[l.i];
    cctx.beginPath(); cctx.arc(x + 3, l.y, 3.5, 0, Math.PI * 2); cctx.fill();
    cctx.fillStyle = '#ececec';
    cctx.fillText(`${STRATEGIES[l.i].short}  ${last.counts[l.i]}`, x + 12, l.y);
  }

  // crosshair
  if (hoverStep != null && hoverStep < hist.length) {
    const hh = hist[hoverStep], x = X(hh.step);
    cctx.strokeStyle = '#6b7079'; cctx.lineWidth = 1;
    cctx.beginPath(); cctx.moveTo(x + .5, pad.t); cctx.lineTo(x + .5, pad.t + ph); cctx.stroke();
    for (const i of ids) {
      cctx.fillStyle = COLORS[i]; cctx.strokeStyle = '#14161a'; cctx.lineWidth = 2;
      cctx.beginPath(); cctx.arc(x, Y(hh.counts[i]), 4, 0, Math.PI * 2); cctx.fill(); cctx.stroke();
    }
  }
  chart._geo = { X, pad, pw, xMax };
}

function updateLegend() {
  const c = sim.history[sim.history.length - 1].counts;
  for (const li of $('legend').children) {
    const n = c[li.dataset.s];
    li.querySelector('.n').textContent = n;
    li.classList.toggle('gone', n === 0);
  }
  if (active().length !== $('legend').children.length) buildLegend();
  $('stepLabel').textContent = `step ${sim.steps}`;
  $('popLabel').textContent = `${sim.agents.length} agents`;
}

function draw() { drawGrid(); drawChart(); updateLegend(); }

// ---- loop -----------------------------------------------------------------------
function setRunning(on) {
  running = on && sim.agents.length > 0 && sim.steps < MAX_STEPS;
  $('play').textContent = running ? 'Pause' : 'Play';
  if (running) requestAnimationFrame(loop);
}

function loop(t) {
  if (!running) return;
  const spd = Number($('speed').value);
  const perFrame = spd > 10 ? spd - 9 : 1;            // above 10, run several steps per frame
  const interval = spd > 10 ? 0 : 400 / spd;           // below 10, throttle
  if (t - lastFrame >= interval) {
    for (let k = 0; k < perFrame && sim.agents.length && sim.steps < MAX_STEPS; k++) sim.step();
    lastFrame = t;
    draw();
    if (!sim.agents.length || sim.steps >= MAX_STEPS) return setRunning(false);
  }
  requestAnimationFrame(loop);
}

$('play').onclick = () => setRunning(!running);
$('stepBtn').onclick = () => { setRunning(false); if (sim.agents.length) { sim.step(); draw(); } };
$('reset').onclick = () => { setRunning(false); reset(); };
$('preset').onchange = () => { setRunning(false); reset(); };

chart.addEventListener('mousemove', e => {
  const g = chart._geo; if (!g) return;
  const rect = chart.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const s = Math.round(((px - g.pad.l) / g.pw) * g.xMax);
  if (s < 0 || s >= sim.history.length) { hoverStep = null; tip.hidden = true; drawChart(); return; }
  hoverStep = s;
  const hh = sim.history[s];
  tip.innerHTML = `<div><span>Step</span><b>${hh.step}</b></div>` +
    active().map(i => `<div><span><i style="background:${COLORS[i]}"></i>${STRATEGIES[i].label}</span><b>${hh.counts[i]}</b></div>`).join('');
  tip.hidden = false;
  const left = px + 16 + 220 > rect.width ? px - 16 - tip.offsetWidth : px + 16;
  tip.style.left = `${left}px`;
  drawChart();
});
chart.addEventListener('mouseleave', () => { hoverStep = null; tip.hidden = true; drawChart(); });
window.addEventListener('resize', draw);

// URL params: ?preset=tft-vs-d&steps=150&seed=2  (handy for screenshots and sharing)
const q = new URLSearchParams(location.search);
if (q.get('preset') && PRESETS[q.get('preset')]) $('preset').value = q.get('preset');
if (q.get('seed')) $('seed').value = q.get('seed');
reset();
const pre = Math.min(MAX_STEPS, Number(q.get('steps') || 0));
for (let k = 0; k < pre && sim.agents.length; k++) sim.step();
draw();
if (q.get('autoplay') === '1') setRunning(true);
