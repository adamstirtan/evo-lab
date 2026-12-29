// Built-in optimizers: PSO, real-coded GA, DE/rand/1/bin, and sep-CMA-ES
// (diagonal covariance variant of CMA-ES, labelled as such in the UI).
// All minimize. All are driven by a seeded RNG for reproducibility.

import type { Benchmark } from './benchmarks';
import { clamp, gaussian, mulberry32, uniform, type Rng } from './rng';
import type { ExperimentConfig, HistoryPoint } from './types';

export interface Optimizer {
  pop: number[][];
  fitness: number[];
  iteration: number;
  best: number[];
  bestFitness: number;
  history: HistoryPoint[];
  step: () => void;
  diversity: () => number;
}

function evaluateAll(bench: Benchmark, pop: number[][]): number[] {
  return pop.map((x) => bench.fn(x));
}

function argmin(values: number[]): number {
  let idx = 0;
  for (let i = 1; i < values.length; i++) if (values[i] < values[idx]) idx = i;
  return idx;
}

function mean(values: number[]): number {
  return values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
}

export function computeDiversity(pop: number[][], range: number): number {
  if (pop.length === 0) return 0;
  const dims = pop[0].length;
  const centroid = new Array(dims).fill(0);
  for (const x of pop) for (let d = 0; d < dims; d++) centroid[d] += x[d] / pop.length;
  let total = 0;
  for (const x of pop) {
    let sq = 0;
    for (let d = 0; d < dims; d++) sq += (x[d] - centroid[d]) ** 2;
    total += Math.sqrt(sq);
  }
  const diag = range * Math.sqrt(dims);
  return diag === 0 ? 0 : total / pop.length / diag;
}

abstract class BaseOptimizer implements Optimizer {
  pop: number[][] = [];
  fitness: number[] = [];
  iteration = 0;
  best: number[] = [];
  bestFitness = Infinity;
  history: HistoryPoint[] = [];
  protected rng: Rng;
  protected bench: Benchmark;
  protected config: ExperimentConfig;
  protected range: number;

  constructor(config: ExperimentConfig, bench: Benchmark) {
    this.config = config;
    this.bench = bench;
    this.rng = mulberry32(config.seed);
    this.range = bench.upper - bench.lower;
  }

  protected randomPop(): number[][] {
    const { populationSize, dimensions } = this.config;
    return Array.from({ length: populationSize }, () =>
      Array.from({ length: dimensions }, () =>
        uniform(this.rng, this.bench.lower, this.bench.upper),
      ),
    );
  }

  protected clampPoint(x: number[]): number[] {
    return x.map((v) => clamp(v, this.bench.lower, this.bench.upper));
  }

  protected record(): void {
    const idx = argmin(this.fitness);
    if (this.fitness[idx] < this.bestFitness) {
      this.bestFitness = this.fitness[idx];
      this.best = [...this.pop[idx]];
    }
    this.history.push({
      iteration: this.iteration,
      best: this.bestFitness,
      mean: mean(this.fitness),
      diversity: this.diversity(),
    });
  }

  diversity(): number {
    return computeDiversity(this.pop, this.range);
  }

  abstract step(): void;
}

// ---------------------------------------------------------------- PSO

class PsoOptimizer extends BaseOptimizer {
  private velocity: number[][] = [];
  private pbest: number[][] = [];
  private pbestFitness: number[] = [];

  constructor(config: ExperimentConfig, bench: Benchmark) {
    super(config, bench);
    this.pop = this.randomPop();
    const vmax = 0.2 * this.range;
    this.velocity = this.pop.map((x) =>
      x.map(() => uniform(this.rng, -vmax, vmax)),
    );
    this.fitness = evaluateAll(bench, this.pop);
    this.pbest = this.pop.map((x) => [...x]);
    this.pbestFitness = [...this.fitness];
    this.record();
  }

  step(): void {
    const { inertia: w, c1, c2 } = this.config.params;
    const vmax = 0.2 * this.range;
    const gbest = this.best;
    for (let i = 0; i < this.pop.length; i++) {
      for (let d = 0; d < this.pop[i].length; d++) {
        const r1 = this.rng();
        const r2 = this.rng();
        let v =
          w * this.velocity[i][d] +
          c1 * r1 * (this.pbest[i][d] - this.pop[i][d]) +
          c2 * r2 * (gbest[d] - this.pop[i][d]);
        v = clamp(v, -vmax, vmax);
        this.velocity[i][d] = v;
        let x = this.pop[i][d] + v;
        if (x < this.bench.lower || x > this.bench.upper) {
          x = clamp(x, this.bench.lower, this.bench.upper);
          this.velocity[i][d] = 0;
        }
        this.pop[i][d] = x;
      }
    }
    this.fitness = evaluateAll(this.bench, this.pop);
    for (let i = 0; i < this.pop.length; i++) {
      if (this.fitness[i] < this.pbestFitness[i]) {
        this.pbestFitness[i] = this.fitness[i];
        this.pbest[i] = [...this.pop[i]];
      }
    }
    this.iteration++;
    this.record();
  }
}

// ---------------------------------------------------------------- GA

class GaOptimizer extends BaseOptimizer {
  constructor(config: ExperimentConfig, bench: Benchmark) {
    super(config, bench);
    this.pop = this.randomPop();
    this.fitness = evaluateAll(bench, this.pop);
    this.record();
  }

  private tournament(): number {
    let winner = Math.floor(this.rng() * this.pop.length);
    for (let k = 1; k < 3; k++) {
      const cand = Math.floor(this.rng() * this.pop.length);
      if (this.fitness[cand] < this.fitness[winner]) winner = cand;
    }
    return winner;
  }

  step(): void {
    const { mutationRate, crossoverRate } = this.config.params;
    const n = this.pop.length;
    const dims = this.config.dimensions;
    const sorted = this.pop
      .map((x, i) => ({ x, f: this.fitness[i] }))
      .sort((a, b) => a.f - b.f);
    const eliteCount = Math.min(2, n);
    const next: number[][] = sorted.slice(0, eliteCount).map((e) => [...e.x]);
    const mutationSigma = 0.08 * this.range;
    while (next.length < n) {
      const p1 = this.pop[this.tournament()];
      const p2 = this.pop[this.tournament()];
      const child = new Array(dims).fill(0);
      const doCross = this.rng() < crossoverRate;
      for (let d = 0; d < dims; d++) {
        if (doCross) {
          // Blend crossover (BLX-0.5 style, per gene).
          const lo = Math.min(p1[d], p2[d]);
          const hi = Math.max(p1[d], p2[d]);
          const span = hi - lo;
          child[d] = uniform(this.rng, lo - 0.5 * span, hi + 0.5 * span);
        } else {
          child[d] = p1[d];
        }
        if (this.rng() < mutationRate) {
          child[d] += gaussian(this.rng) * mutationSigma;
        }
      }
      next.push(this.clampPoint(child));
    }
    this.pop = next;
    this.fitness = evaluateAll(this.bench, this.pop);
    this.iteration++;
    this.record();
  }
}

// ---------------------------------------------------------------- DE

class DeOptimizer extends BaseOptimizer {
  constructor(config: ExperimentConfig, bench: Benchmark) {
    super(config, bench);
    this.pop = this.randomPop();
    this.fitness = evaluateAll(bench, this.pop);
    this.record();
  }

  step(): void {
    const { deF: F, deCR: CR } = this.config.params;
    const n = this.pop.length;
    const dims = this.config.dimensions;
    const nextPop = this.pop.map((x) => [...x]);
    const nextFitness = [...this.fitness];
    const pickDistinct = (exclude: number): number => {
      let idx = Math.floor(this.rng() * n);
      while (idx === exclude) idx = Math.floor(this.rng() * n);
      return idx;
    };
    for (let i = 0; i < n; i++) {
      const a = pickDistinct(i);
      let b = pickDistinct(i);
      while (b === a) b = pickDistinct(i);
      let c = pickDistinct(i);
      while (c === a || c === b) c = pickDistinct(i);
      const jrand = Math.floor(this.rng() * dims);
      const trial = new Array(dims).fill(0);
      for (let d = 0; d < dims; d++) {
        const mutant = this.pop[a][d] + F * (this.pop[b][d] - this.pop[c][d]);
        trial[d] =
          this.rng() < CR || d === jrand ? mutant : this.pop[i][d];
      }
      const clamped = this.clampPoint(trial);
      const f = this.bench.fn(clamped);
      if (f <= this.fitness[i]) {
        nextPop[i] = clamped;
        nextFitness[i] = f;
      }
    }
    this.pop = nextPop;
    this.fitness = nextFitness;
    this.iteration++;
    this.record();
  }
}

// ---------------------------------------------------------------- sep-CMA-ES
// Diagonal covariance CMA-ES (sep-CMA-ES, Ros and Hansen 2008 style updates).
// Learns per-coordinate step sizes but no rotations, so it is weaker than full
// CMA-ES on rotated or strongly correlated problems such as Rosenbrock.

class SepCmaOptimizer extends BaseOptimizer {
  private meanVec: number[];
  private sigma: number;
  private diag: number[]; // sqrt of diagonal covariance entries
  private pc: number[];
  private ps: number[];
  private weights: number[];
  private mu: number;
  private mueff: number;
  private cc: number;
  private cs: number;
  private c1: number;
  private cmu: number;
  private damps: number;
  private chiN: number;

  constructor(config: ExperimentConfig, bench: Benchmark) {
    super(config, bench);
    const n = config.dimensions;
    const lambda = config.populationSize;
    this.meanVec = Array.from({ length: n }, () =>
      uniform(this.rng, bench.lower, bench.upper),
    );
    this.sigma = Math.max(1e-12, config.params.sigma * this.range);
    this.diag = new Array(n).fill(1);
    this.pc = new Array(n).fill(0);
    this.ps = new Array(n).fill(0);

    this.mu = Math.max(1, Math.floor(lambda / 2));
    const raw = Array.from({ length: this.mu }, (_, i) =>
      Math.log(this.mu + 0.5) - Math.log(i + 1),
    );
    const sum = raw.reduce((s, v) => s + v, 0);
    this.weights = raw.map((v) => v / sum);
    this.mueff = 1 / this.weights.reduce((s, v) => s + v * v, 0);

    this.cc = (4 + this.mueff / n) / (n + 4 + (2 * this.mueff) / n);
    this.cs = (this.mueff + 2) / (n + this.mueff + 5);
    this.c1 = 2 / ((n + 1.3) ** 2 + this.mueff);
    this.cmu = Math.min(
      1 - this.c1,
      (2 * (this.mueff - 2 + 1 / this.mueff)) / ((n + 2) ** 2 + this.mueff),
    );
    this.damps =
      1 +
      2 * Math.max(0, Math.sqrt((this.mueff - 1) / (n + 1)) - 1) +
      this.cs;
    this.chiN = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));

    this.sample();
    this.record();
  }

  private lastZ: number[][] = [];

  private sample(): void {
    const lambda = this.config.populationSize;
    const n = this.config.dimensions;
    this.lastZ = [];
    this.pop = [];
    for (let i = 0; i < lambda; i++) {
      const z = Array.from({ length: n }, () => gaussian(this.rng));
      this.lastZ.push(z);
      const x = this.meanVec.map(
        (m, d) => m + this.sigma * this.diag[d] * z[d],
      );
      this.pop.push(this.clampPoint(x));
    }
    this.fitness = evaluateAll(this.bench, this.pop);
  }

  step(): void {
    const n = this.config.dimensions;
    const order = this.fitness
      .map((f, i) => ({ f, i }))
      .sort((a, b) => a.f - b.f)
      .slice(0, this.mu)
      .map((e) => e.i);

    // Weighted recombination in z space.
    const zW = new Array(n).fill(0);
    for (let k = 0; k < this.mu; k++) {
      const z = this.lastZ[order[k]];
      for (let d = 0; d < n; d++) zW[d] += this.weights[k] * z[d];
    }
    const yW = zW.map((v, d) => this.diag[d] * v);
    for (let d = 0; d < n; d++) this.meanVec[d] += this.sigma * yW[d];
    this.meanVec = this.clampPoint(this.meanVec);

    // Evolution path for step size (in whitened coordinates, so zW is right).
    const csFactor = Math.sqrt(this.cs * (2 - this.cs) * this.mueff);
    for (let d = 0; d < n; d++) {
      this.ps[d] = (1 - this.cs) * this.ps[d] + csFactor * zW[d];
    }
    const psNorm = Math.sqrt(this.ps.reduce((s, v) => s + v * v, 0));
    const gen = this.iteration + 1;
    const hsig =
      psNorm / Math.sqrt(1 - (1 - this.cs) ** (2 * gen)) <
      (1.4 + 2 / (n + 1)) * this.chiN
        ? 1
        : 0;

    // Evolution path for covariance.
    const ccFactor = Math.sqrt(this.cc * (2 - this.cc) * this.mueff);
    for (let d = 0; d < n; d++) {
      this.pc[d] = (1 - this.cc) * this.pc[d] + hsig * ccFactor * yW[d];
    }

    // Diagonal covariance update: rank-one plus rank-mu.
    const deltaHsig = (1 - hsig) * this.cc * (2 - this.cc);
    for (let d = 0; d < n; d++) {
      let rankMu = 0;
      for (let k = 0; k < this.mu; k++) {
        const y = this.diag[d] * this.lastZ[order[k]][d];
        rankMu += this.weights[k] * y * y;
      }
      const variance =
        (1 - this.c1 - this.cmu) * this.diag[d] ** 2 +
        this.c1 * (this.pc[d] ** 2 + deltaHsig * this.diag[d] ** 2) +
        this.cmu * rankMu;
      this.diag[d] = clamp(Math.sqrt(Math.max(variance, 1e-24)), 1e-12, 1e6);
    }

    // Step size adaptation (CSA).
    this.sigma *= Math.exp(
      (this.cs / this.damps) * (psNorm / this.chiN - 1),
    );
    this.sigma = clamp(this.sigma, 1e-14, this.range);

    this.iteration++;
    this.sample();
    this.record();
  }
}

export function createOptimizer(
  config: ExperimentConfig,
  bench: Benchmark,
): Optimizer {
  switch (config.algorithm) {
    case 'pso':
      return new PsoOptimizer(config, bench);
    case 'ga':
      return new GaOptimizer(config, bench);
    case 'de':
      return new DeOptimizer(config, bench);
    case 'cma':
      return new SepCmaOptimizer(config, bench);
    default:
      throw new Error(`No built-in optimizer for: ${config.algorithm}`);
  }
}
