// Custom (AI-authored or hand-written) algorithms.
//
// Interface contract, also documented in README.md and sent to the model:
//   function step(population, fitness, bounds, rng, iteration)
//     population: number[][]  current points, shape [popSize][dimensions]
//     fitness:    number[]    fitness per point, lower is better
//     bounds:     { min, max, lower: number[], upper: number[] }
//     rng:        () => number in [0, 1), seeded and reproducible
//     iteration:  number, starting at 1 for the first step call
//   returns: number[][] the next population, same shape. Returning
//            { population: number[][] } is also accepted.
// Top-level variables in the code persist between step calls for one run,
// so stateful algorithms (velocities, personal bests) can keep state there.
// No imports. Plain JavaScript only.
//
// Execution: the code runs in a Blob Web Worker. Network entry points are
// stubbed to throw before the user code is evaluated, the host validates and
// clamps every returned point, and each generation has a hard timeout after
// which the worker is terminated.

import type { Benchmark } from './benchmarks';
import { computeDiversity } from './algorithms';
import { clamp, mulberry32 } from './rng';
import type { ExperimentConfig, HistoryPoint } from './types';

export const CUSTOM_STEP_TIMEOUT_MS = 5000;

const WORKER_BOOTSTRAP = `
'use strict';
// Remove network access before any user code runs.
const blocked = function () { throw new Error('Network access is disabled in the Evo Lab sandbox.'); };
try { self.fetch = blocked; } catch (e) {}
try { self.XMLHttpRequest = blocked; } catch (e) {}
try { self.WebSocket = blocked; } catch (e) {}
try { self.importScripts = blocked; } catch (e) {}
try { self.EventSource = blocked; } catch (e) {}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let stepFn = null;
let rng = null;

self.onmessage = function (event) {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      rng = mulberry32(msg.seed);
      const factory = new Function(msg.code + '\\n;return step;');
      stepFn = factory();
      if (typeof stepFn !== 'function') {
        throw new Error('Code must define function step(population, fitness, bounds, rng, iteration).');
      }
      self.postMessage({ type: 'ready' });
    } else if (msg.type === 'step') {
      if (!stepFn) throw new Error('Custom algorithm is not initialized.');
      const result = stepFn(msg.population, msg.fitness, msg.bounds, rng, msg.iteration);
      const population = Array.isArray(result) ? result : result && result.population;
      self.postMessage({ type: 'population', population: population });
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err && err.message ? err.message : err) });
  }
};
`;

export function validatePopulation(
  value: unknown,
  popSize: number,
  dimensions: number,
  lower: number,
  upper: number,
): number[][] {
  if (!Array.isArray(value) || value.length !== popSize) {
    throw new Error(
      `Custom step must return ${popSize} points, got ${Array.isArray(value) ? value.length : typeof value}.`,
    );
  }
  return value.map((point, i) => {
    if (!Array.isArray(point) || point.length !== dimensions) {
      throw new Error(`Point ${i} must have ${dimensions} coordinates.`);
    }
    return point.map((v, d) => {
      const num = Number(v);
      if (!Number.isFinite(num)) {
        throw new Error(`Point ${i} coordinate ${d} is not a finite number.`);
      }
      return clamp(num, lower, upper);
    });
  });
}

export class CustomOptimizer {
  pop: number[][] = [];
  fitness: number[] = [];
  iteration = 0;
  best: number[] = [];
  bestFitness = Infinity;
  history: HistoryPoint[] = [];

  private worker: Worker | null = null;
  private bench: Benchmark;
  private config: ExperimentConfig;
  private code: string;
  private pending: {
    resolve: (value: unknown) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;

  constructor(config: ExperimentConfig, bench: Benchmark, code: string) {
    this.config = config;
    this.bench = bench;
    this.code = code;
    const rng = mulberry32(config.seed);
    this.pop = Array.from({ length: config.populationSize }, () =>
      Array.from(
        { length: config.dimensions },
        () => bench.lower + rng() * (bench.upper - bench.lower),
      ),
    );
    this.fitness = this.pop.map((x) => bench.fn(x));
    this.record();
  }

  diversity(): number {
    return computeDiversity(this.pop, this.bench.upper - this.bench.lower);
  }

  private record(): void {
    let idx = 0;
    for (let i = 1; i < this.fitness.length; i++) {
      if (this.fitness[i] < this.fitness[idx]) idx = i;
    }
    if (this.fitness[idx] < this.bestFitness) {
      this.bestFitness = this.fitness[idx];
      this.best = [...this.pop[idx]];
    }
    const mean =
      this.fitness.reduce((s, v) => s + v, 0) / Math.max(1, this.fitness.length);
    this.history.push({
      iteration: this.iteration,
      best: this.bestFitness,
      mean,
      diversity: this.diversity(),
    });
  }

  private spawnWorker(): Worker {
    const blob = new Blob([WORKER_BOOTSTRAP], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as { type: string; population?: unknown; message?: string };
      if (!this.pending) return;
      const pending = this.pending;
      this.pending = null;
      clearTimeout(pending.timer);
      if (msg.type === 'error') pending.reject(new Error(msg.message ?? 'Custom algorithm error.'));
      else if (msg.type === 'ready') pending.resolve(true);
      else if (msg.type === 'population') pending.resolve(msg.population);
      else pending.reject(new Error(`Unexpected worker message: ${msg.type}`));
    };
    worker.onerror = (event: ErrorEvent) => {
      if (!this.pending) return;
      const pending = this.pending;
      this.pending = null;
      clearTimeout(pending.timer);
      pending.reject(new Error(event.message || 'Custom algorithm worker crashed.'));
    };
    return worker;
  }

  private request(message: unknown, timeoutMs: number): Promise<unknown> {
    if (!this.worker) this.worker = this.spawnWorker();
    const worker = this.worker;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null;
        this.dispose();
        reject(
          new Error(
            `Custom algorithm timed out after ${timeoutMs} ms. Worker terminated. Check for infinite loops.`,
          ),
        );
      }, timeoutMs);
      this.pending = { resolve, reject, timer };
      worker.postMessage(message);
    });
  }

  /** Compile the code inside the worker. Does not run a generation. */
  async init(): Promise<void> {
    this.dispose();
    await this.request(
      { type: 'init', code: this.code, seed: this.config.seed ^ 0x9e3779b9 },
      CUSTOM_STEP_TIMEOUT_MS,
    );
  }

  async step(): Promise<void> {
    const dims = this.config.dimensions;
    const bounds = {
      min: this.bench.lower,
      max: this.bench.upper,
      lower: new Array(dims).fill(this.bench.lower),
      upper: new Array(dims).fill(this.bench.upper),
    };
    const raw = await this.request(
      {
        type: 'step',
        population: this.pop,
        fitness: this.fitness,
        bounds,
        iteration: this.iteration + 1,
      },
      CUSTOM_STEP_TIMEOUT_MS,
    );
    this.pop = validatePopulation(
      raw,
      this.config.populationSize,
      dims,
      this.bench.lower,
      this.bench.upper,
    );
    this.fitness = this.pop.map((x) => this.bench.fn(x));
    this.iteration++;
    this.record();
  }

  dispose(): void {
    if (this.pending) {
      clearTimeout(this.pending.timer);
      this.pending = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

export const EXAMPLE_CUSTOM_CODE = `// Self-adaptive PSO. Inertia decays over time and any particle that
// stagnates for 15 iterations gets a random restart kick.
// Top-level state persists between step calls for one run.
let velocity = null;
let pbest = null;
let pbestFitness = null;
let stale = null;

function step(population, fitness, bounds, rng, iteration) {
  const n = population.length;
  const dims = population[0].length;
  const range = bounds.max - bounds.min;
  const vmax = 0.2 * range;

  if (!velocity || velocity.length !== n) {
    velocity = population.map(() =>
      Array.from({ length: dims }, () => (rng() * 2 - 1) * vmax));
    pbest = population.map((x) => x.slice());
    pbestFitness = fitness.slice();
    stale = new Array(n).fill(0);
  }

  let g = 0;
  for (let i = 1; i < n; i++) if (fitness[i] < fitness[g]) g = i;
  const gbest = population[g];
  const w = Math.max(0.35, 0.9 - iteration * 0.002);
  const c1 = 1.5;
  const c2 = 1.5;

  const next = population.map((x, i) => {
    if (fitness[i] < pbestFitness[i]) {
      pbestFitness[i] = fitness[i];
      pbest[i] = x.slice();
      stale[i] = 0;
    } else {
      stale[i]++;
    }
    if (stale[i] >= 15 && i !== g) {
      stale[i] = 0;
      pbestFitness[i] = Infinity;
      return Array.from({ length: dims },
        () => bounds.min + rng() * range);
    }
    return x.map((xi, d) => {
      let v = w * velocity[i][d]
        + c1 * rng() * (pbest[i][d] - xi)
        + c2 * rng() * (gbest[d] - xi);
      v = Math.max(-vmax, Math.min(vmax, v));
      velocity[i][d] = v;
      return Math.max(bounds.min, Math.min(bounds.max, xi + v));
    });
  });
  return next;
}`;
