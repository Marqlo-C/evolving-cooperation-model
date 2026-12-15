// Browser port of the Java/MASON model in /java.
// Same rules, payoffs and defaults as Environment.java and Agent.java.

export const STRATEGIES = [
  { key: 'COOPERATOR',         label: 'Cooperator',            short: 'C',   moves: true,  memory: false },
  { key: 'DEFECTOR',           label: 'Defector',              short: 'D',   moves: true,  memory: false },
  { key: 'WALKAWAY_COOPERATOR',label: 'Walk-away cooperator',  short: 'WC',  moves: true,  memory: false },
  { key: 'WALKAWAY_DEFECTOR',  label: 'Walk-away defector',    short: 'WD',  moves: true,  memory: false },
  { key: 'TFT_MOBILE',         label: 'Tit-for-Tat (mobile)',  short: 'TFT', moves: true,  memory: true  },
  { key: 'TFT_STATIONARY',     label: 'Tit-for-Tat (stationary)', short: 'TFTs', moves: false, memory: true },
  { key: 'PAVLOV_MOBILE',      label: 'Pavlov (mobile)',       short: 'P',   moves: true,  memory: true  },
  { key: 'PAVLOV_STATIONARY',  label: 'Pavlov (stationary)',   short: 'Ps',  moves: false, memory: true  },
];
export const S = Object.fromEntries(STRATEGIES.map((s, i) => [s.key, i]));
const C = 'C', D = 'D';

export const DEFAULTS = {
  width: 100, height: 100,
  counts: { COOPERATOR: 500, DEFECTOR: 500 },
  memorySize: 3,
  active: 1.0,
  averageAge: 50, sdAge: 10,
  mutationRate: 0.0,
  resourcesToReproduce: 30,
  minResourcesStart: 0, maxResourcesStart: 30,
  carryingCapacity: 2000,
  searchRadius: 1,
  payoff: { CC: 3, DD: 0, CD: -1, DC: 5 }, // CD = I cooperate, you defect
  lowerBoundsSurvival: 0,
  seed: 1,
};

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Memory {
  constructor(size) { this.size = size; this.items = []; }
  store(opponentId, opponentMove, myMove) {
    this.items = this.items.filter(m => m.id !== opponentId);
    this.items.push({ id: opponentId, opponentMove, myMove });
    while (this.items.length >= this.size) this.items.shift(); // same as Memory.forget()
  }
  last(opponentId) { return this.items.find(m => m.id === opponentId) || null; }
}

export class Simulation {
  constructor(params = {}) {
    this.p = { ...DEFAULTS, ...params, payoff: { ...DEFAULTS.payoff, ...(params.payoff || {}) } };
    this.reset();
  }

  reset() {
    const p = this.p;
    this.rand = mulberry32(p.seed >>> 0);
    this.nextId = 0;
    this.steps = 0;
    this.grid = new Array(p.width * p.height).fill(null);
    this.agents = [];
    this.history = [];
    const total = Object.values(p.counts).reduce((a, b) => a + (b | 0), 0);
    if (total > p.width * p.height) throw new Error('Too many agents for the grid');
    this.mutationList = [];
    for (const s of STRATEGIES) {
      const n = p.counts[s.key] | 0;
      if (n > 0) this.mutationList.push(S[s.key]);
      for (let i = 0; i < n; i++) {
        const [x, y] = this.emptyXY();
        const res = (p.maxResourcesStart - p.minResourcesStart) * this.rand() + p.minResourcesStart;
        this.add(S[s.key], res, x, y, true);
      }
    }
    this.record();
  }

  // ---- helpers -------------------------------------------------------------
  int(n) { return Math.floor(this.rand() * n); }
  bool(p) { return this.rand() < p; }
  gauss() {
    let u = 0, v = 0;
    while (u === 0) u = this.rand();
    while (v === 0) v = this.rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  wrap(v, n) { return ((v % n) + n) % n; }
  idx(x, y) { return y * this.p.width + x; }
  emptyXY() {
    const { width, height } = this.p;
    let x, y;
    do { x = this.int(width); y = this.int(height); } while (this.grid[this.idx(x, y)]);
    return [x, y];
  }

  add(strategy, resources, x, y, startup) {
    const p = this.p;
    const a = {
      id: this.nextId++, strategy, resources, x, y,
      xdir: this.int(3) - 1, ydir: this.int(3) - 1,
      maxAge: Math.trunc(p.averageAge + this.gauss() * p.sdAge),
      age: startup ? this.int(Math.trunc(p.averageAge)) : 0,
      played: false, alive: true,
      memory: STRATEGIES[strategy].memory ? new Memory(p.memorySize) : null,
    };
    this.grid[this.idx(x, y)] = a;
    this.agents.push(a);
    return a;
  }

  remove(a) {
    a.alive = false;
    this.grid[this.idx(a.x, a.y)] = null;
  }

  neighbors(a) {
    const r = this.p.searchRadius, { width, height } = this.p, out = [];
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (!dx && !dy) continue;
        const b = this.grid[this.idx(this.wrap(a.x + dx, width), this.wrap(a.y + dy, height))];
        if (b) out.push(b);
      }
    return out;
  }

  move(a) {
    if (this.bool(this.p.active)) { a.xdir = this.int(3) - 1; a.ydir = this.int(3) - 1; }
    const nx = this.wrap(a.x + a.xdir, this.p.width), ny = this.wrap(a.y + a.ydir, this.p.height);
    if (!this.grid[this.idx(nx, ny)]) {
      this.grid[this.idx(a.x, a.y)] = null;
      a.x = nx; a.y = ny;
      this.grid[this.idx(nx, ny)] = a;
    }
  }

  // ---- the strategies (Agent.getStrategy / getStrategyTFT / getStrategyPAVLOV)
  moveAgainst(a, opp) {
    switch (STRATEGIES[a.strategy].key) {
      case 'COOPERATOR': case 'WALKAWAY_COOPERATOR': return C;
      case 'DEFECTOR': case 'WALKAWAY_DEFECTOR': return D;
      case 'TFT_MOBILE': case 'TFT_STATIONARY': {
        const m = a.memory.last(opp.id);
        return m ? m.opponentMove : C;           // copy their last move
      }
      case 'PAVLOV_MOBILE': case 'PAVLOV_STATIONARY': {
        const m = a.memory.last(opp.id);
        if (!m) return C;
        if (m.opponentMove === C) return m.myMove; // win: stay
        return m.myMove === C ? D : C;             // lose: shift
      }
    }
    return C;
  }

  payoff(mine, theirs) {
    const p = this.p.payoff;
    return mine === C ? (theirs === C ? p.CC : p.CD) : (theirs === C ? p.DC : p.DD);
  }

  // One simultaneous round between a and b.
  playPair(a, b) {
    const ma = this.moveAgainst(a, b), mb = this.moveAgainst(b, a);
    a.resources += this.payoff(ma, mb);
    b.resources += this.payoff(mb, ma);
    a.played = b.played = true;
    if (a.memory) a.memory.store(b.id, mb, ma);
    if (b.memory) b.memory.store(a.id, ma, mb);
    this.rounds++;
    if (ma === C && mb === C) this.mutualC++;
    return mb;
  }

  pick(list) { return list.length ? list[this.int(list.length)] : null; }

  play(a) {
    const key = STRATEGIES[a.strategy].key;
    let opps = this.neighbors(a);
    if (!STRATEGIES[a.strategy].moves) {           // stationaryStrategy
      if (opps.length) this.playPair(a, this.pick(opps));
      return;
    }
    if (!opps.length) { this.move(a); opps = this.neighbors(a); }
    const opp = this.pick(opps);
    if (!opp) return;
    const theirMove = this.playPair(a, opp);
    if ((key === 'WALKAWAY_COOPERATOR' || key === 'WALKAWAY_DEFECTOR') && theirMove === D) this.move(a);
  }

  mutate(strategy) {
    if (!this.bool(this.p.mutationRate)) return strategy;
    const list = this.mutationList;
    let s = list[this.int(list.length)];
    while (list.length > 1 && s === strategy) s = list[this.int(list.length)];
    return s;
  }

  replicate(a) {
    const p = this.p;
    const living = this.agents.length;
    a.resources = 0;
    if (living >= p.carryingCapacity || living >= p.width * p.height) return;
    const [x, y] = this.emptyXY();
    this.add(this.mutate(a.strategy), 0, x, y, false);
  }

  step() {
    const p = this.p;
    this.rounds = 0; this.mutualC = 0;
    const order = this.agents.slice();
    for (let i = order.length - 1; i > 0; i--) {   // MASON shuffles step order each tick
      const j = this.int(i + 1); [order[i], order[j]] = [order[j], order[i]];
    }
    for (const a of order) {
      if (!a.alive) continue;
      if (a.age > a.maxAge || a.resources < p.lowerBoundsSurvival) { this.remove(a); continue; }
      if (a.resources >= p.resourcesToReproduce) this.replicate(a);
      a.age++;
      if (a.played) continue;
      this.play(a);
    }
    this.agents = this.agents.filter(a => a.alive);
    for (const a of this.agents) a.played = false;   // Experimenter.upDatePopulation
    this.steps++;
    this.record();
  }

  counts() {
    const c = new Array(STRATEGIES.length).fill(0);
    for (const a of this.agents) c[a.strategy]++;
    return c;
  }

  record() {
    this.history.push({
      step: this.steps,
      counts: this.counts(),
      coopRate: this.rounds ? this.mutualC / this.rounds : null,
    });
  }
}

export const PRESETS = {
  'defectors-win': {
    chip: 'C vs. D',
    title: 'Cooperators vs. defectors',
    blurb: 'Defectors feed on cooperators, then starve when the cooperators run out. Boom, bust, and often nobody left.',
    counts: { COOPERATOR: 500, DEFECTOR: 500 },
  },
  'tft-vs-d': {
    chip: 'Tit-for-Tat vs. D',
    title: 'Tit-for-Tat vs. defectors',
    blurb: 'Tit-for-Tat cooperates first, then copies its partner. Defectors get one free hit per partner and nothing after.',
    counts: { TFT_MOBILE: 500, DEFECTOR: 500 },
  },
  'pavlov-vs-tft': {
    chip: 'Pavlov vs. TFT',
    title: 'Pavlov vs. Tit-for-Tat vs. defectors',
    blurb: 'Two memory strategies against the same threat. Both shut defectors out, then split the grid.',
    counts: { TFT_MOBILE: 340, PAVLOV_MOBILE: 330, DEFECTOR: 330 },
  },
  'mobile-vs-stationary': {
    chip: 'Mobile vs. stationary',
    title: 'Mobile vs. stationary memory',
    blurb: 'Same rules, but half the population never moves. Staying put means fewer partners, and the stationary half fades out.',
    counts: { TFT_MOBILE: 250, TFT_STATIONARY: 250, PAVLOV_MOBILE: 250, PAVLOV_STATIONARY: 250 },
  },
  'walkaway': {
    chip: 'Walk away',
    title: 'Walk away from defectors',
    blurb: 'No memory, just distance. Walk-away cooperators leave after being cheated and the two sides cycle instead of one winning.',
    counts: { WALKAWAY_COOPERATOR: 500, DEFECTOR: 500 },
  },
};
