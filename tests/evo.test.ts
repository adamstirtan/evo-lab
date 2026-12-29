import { afterEach, describe, expect, it, vi } from 'vitest';
import { BENCHMARKS, getBenchmark } from '../src/benchmarks';
import { createOptimizer } from '../src/algorithms';
import { EXAMPLE_CUSTOM_CODE, validatePopulation } from '../src/custom';
import {
  defaultOllamaBaseUrl,
  extractCode,
  httpErrorMessage,
  LEGACY_DEFAULT_OLLAMA_BASE_URL,
  resolveOllamaSettings,
  testOllamaConnection,
} from '../src/ollama';
import { mulberry32 } from '../src/rng';
import { DEFAULT_CONFIG, type AlgorithmId, type ExperimentConfig } from '../src/types';
import { createProjection, DEFAULT_ORBIT, rotateOrbit } from '../src/viz';

function config(
  algorithm: AlgorithmId,
  benchmark: string,
  overrides: Partial<ExperimentConfig> = {},
): ExperimentConfig {
  return {
    ...structuredClone(DEFAULT_CONFIG),
    algorithm,
    benchmark,
    populationSize: 40,
    dimensions: 5,
    maxIterations: 200,
    seed: 42,
    ...overrides,
  };
}

function run(algorithm: AlgorithmId, benchmark: string, iterations: number) {
  const cfg = config(algorithm, benchmark);
  const opt = createOptimizer(cfg, getBenchmark(benchmark));
  const initial = opt.bestFitness;
  for (let i = 0; i < iterations; i++) opt.step();
  return { initial, final: opt.bestFitness, opt };
}

describe('3D search-space projection', () => {
  it('reveals points separated only on x3 when the camera orbits', () => {
    const front = { yaw: 0, pitch: 0 };
    const straight = createProjection(front, 40, 100, 80);
    expect(straight(0, 0, 1).x).toBe(straight(0, 0, -1).x);
    expect(straight(0, 0, 1).depth).toBeGreaterThan(straight(0, 0, -1).depth);

    const side = createProjection(rotateOrbit(front, Math.PI / 2, 0), 40, 100, 80);
    expect(side(0, 0, 1).x).toBeCloseTo(60);
    expect(side(0, 0, -1).x).toBeCloseTo(140);
  });

  it('keeps upward coordinates above downward coordinates after a large orbit drag', () => {
    for (const delta of [-100, 100]) {
      const projection = createProjection(rotateOrbit(DEFAULT_ORBIT, 20, delta), 40, 100, 80);
      expect(projection(0, 1, 0).y).toBeLessThan(projection(0, -1, 0).y);
    }
  });
});

describe('benchmarks', () => {
  it('are all zero at their known optimum', () => {
    for (const bench of BENCHMARKS) {
      for (const dims of [2, 5, 10]) {
        const value = bench.fn(bench.optimum(dims));
        expect(Math.abs(value - bench.optimumValue), bench.id).toBeLessThan(1e-6);
      }
    }
  });

  it('are positive away from the optimum', () => {
    for (const bench of BENCHMARKS) {
      const point = bench.optimum(4).map((v) => v + 0.7);
      expect(bench.fn(point), bench.id).toBeGreaterThan(0);
    }
  });
});

describe('seeded RNG', () => {
  it('is reproducible for the same seed and differs across seeds', () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    const c = mulberry32(124);
    const seqA = Array.from({ length: 20 }, () => a());
    const seqB = Array.from({ length: 20 }, () => b());
    const seqC = Array.from({ length: 20 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('makes optimizer runs reproducible', () => {
    const one = run('pso', 'rastrigin', 60);
    const two = run('pso', 'rastrigin', 60);
    expect(one.final).toBe(two.final);
    expect(one.opt.best).toEqual(two.opt.best);
  });
});

describe('optimizers improve', () => {
  it('PSO improves on Sphere and gets close', () => {
    const { initial, final } = run('pso', 'sphere', 200);
    expect(final).toBeLessThan(initial);
    expect(final).toBeLessThan(1e-4);
  });

  it('PSO improves substantially on Rastrigin', () => {
    const { initial, final } = run('pso', 'rastrigin', 300);
    expect(final).toBeLessThan(initial * 0.2);
  });

  it('GA improves on Sphere', () => {
    const { initial, final } = run('ga', 'sphere', 200);
    expect(final).toBeLessThan(initial * 0.05);
  });

  it('DE improves on Sphere and Rastrigin', () => {
    const sphere = run('de', 'sphere', 200);
    expect(sphere.final).toBeLessThan(1e-6);
    const rastrigin = run('de', 'rastrigin', 300);
    expect(rastrigin.final).toBeLessThan(rastrigin.initial * 0.2);
  });

  it('sep-CMA-ES improves on Sphere and Ackley', () => {
    const sphere = run('cma', 'sphere', 200);
    expect(sphere.final).toBeLessThan(sphere.initial * 0.01);
    const ackley = run('cma', 'ackley', 300);
    expect(ackley.final).toBeLessThan(ackley.initial);
  });

  it('history is monotonic in best fitness and complete', () => {
    const { opt } = run('de', 'ackley', 50);
    expect(opt.history).toHaveLength(51);
    for (let i = 1; i < opt.history.length; i++) {
      expect(opt.history[i].best).toBeLessThanOrEqual(opt.history[i - 1].best);
      expect(opt.history[i].iteration).toBe(i);
    }
  });

  it('keeps the population inside bounds in 30 dimensions', () => {
    const cfg = config('ga', 'griewank', { dimensions: 30, populationSize: 30 });
    const bench = getBenchmark('griewank');
    const opt = createOptimizer(cfg, bench);
    for (let i = 0; i < 30; i++) opt.step();
    for (const point of opt.pop) {
      expect(point).toHaveLength(30);
      for (const v of point) {
        expect(v).toBeGreaterThanOrEqual(bench.lower);
        expect(v).toBeLessThanOrEqual(bench.upper);
      }
    }
  });
});

describe('custom algorithm contract', () => {
  it('validates and clamps returned populations', () => {
    const pop = validatePopulation([[999, -999], [0.5, 0.5]], 2, 2, -5, 5);
    expect(pop).toEqual([[5, -5], [0.5, 0.5]]);
    expect(() => validatePopulation([[0, 0]], 2, 2, -5, 5)).toThrow();
    expect(() => validatePopulation([[0, Number.NaN], [0, 0]], 2, 2, -5, 5)).toThrow();
    expect(() => validatePopulation('nope', 2, 2, -5, 5)).toThrow();
  });

  it('built-in example code improves on Sphere when driven like the worker does', () => {
    const bench = getBenchmark('sphere');
    const rng = mulberry32(7);
    const factory = new Function(`${EXAMPLE_CUSTOM_CODE}\n;return step;`) as () => (
      population: number[][],
      fitness: number[],
      bounds: object,
      rngFn: () => number,
      iteration: number,
    ) => number[][];
    const step = factory();
    let pop = Array.from({ length: 30 }, () =>
      Array.from({ length: 4 }, () => bench.lower + rng() * (bench.upper - bench.lower)),
    );
    const bounds = {
      min: bench.lower,
      max: bench.upper,
      lower: new Array(4).fill(bench.lower),
      upper: new Array(4).fill(bench.upper),
    };
    const bestOf = (p: number[][]) => Math.min(...p.map((x) => bench.fn(x)));
    const initial = bestOf(pop);
    let best = initial;
    for (let iteration = 1; iteration <= 150; iteration++) {
      const fitness = pop.map((x) => bench.fn(x));
      pop = validatePopulation(
        step(pop, fitness, bounds, rng, iteration),
        30,
        4,
        bench.lower,
        bench.upper,
      );
      best = Math.min(best, bestOf(pop));
    }
    expect(best).toBeLessThan(initial * 0.05);
  });

  it('extracts code from fenced model replies and rejects prose', () => {
    const fenced = 'Here you go:\n```javascript\nfunction step(p, f, b, rng, i) { return p; }\n```';
    expect(extractCode(fenced)).toContain('function step');
    expect(extractCode('function step(p) { return p; }')).toContain('function step');
    expect(() => extractCode('I cannot do that.')).toThrow();
  });
});

describe('Ollama settings defaults and migration', () => {
  it('defaults to the same-origin proxy when served over http(s)', () => {
    expect(defaultOllamaBaseUrl('http:')).toBe('/ollama');
    expect(defaultOllamaBaseUrl('https:')).toBe('/ollama');
    expect(resolveOllamaSettings(null, 'http:').settings.baseUrl).toBe('/ollama');
  });

  it('migrates the stale pre-fix direct default to /ollama once', () => {
    const stale = resolveOllamaSettings(
      { baseUrl: LEGACY_DEFAULT_OLLAMA_BASE_URL, model: 'muse-glimmer-1.5:30b' },
      'http:',
    );
    expect(stale.migrated).toBe(true);
    expect(stale.settings.baseUrl).toBe('/ollama');

    const staleSlash = resolveOllamaSettings(
      { baseUrl: `${LEGACY_DEFAULT_OLLAMA_BASE_URL}/` },
      'http:',
    );
    expect(staleSlash.settings.baseUrl).toBe('/ollama');
  });

  it('respects custom and explicitly re-saved base URLs', () => {
    const custom = resolveOllamaSettings(
      { baseUrl: 'http://localhost:11434', model: 'other:7b' },
      'http:',
    );
    expect(custom.migrated).toBe(false);
    expect(custom.settings).toEqual({
      baseUrl: 'http://localhost:11434',
      model: 'other:7b',
    });

    const resaved = resolveOllamaSettings(
      { baseUrl: LEGACY_DEFAULT_OLLAMA_BASE_URL, version: 2 },
      'http:',
    );
    expect(resaved.migrated).toBe(false);
    expect(resaved.settings.baseUrl).toBe(LEGACY_DEFAULT_OLLAMA_BASE_URL);
  });
});

describe('Ollama HTTP error path', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('explains a 403 through the proxy as an Origin rejection', () => {
    const message = httpErrorMessage(
      { baseUrl: '/ollama', model: 'muse-glimmer-1.5:30b' },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(message).toContain('403 Forbidden');
    expect(message).toContain('Origin');
    expect(message).toContain('OLLAMA_ORIGINS');
  });

  it('explains a 403 on a direct URL and points at the proxy default', () => {
    const message = httpErrorMessage(
      { baseUrl: 'http://192.168.0.200:11434', model: 'muse-glimmer-1.5:30b' },
      { status: 403, statusText: 'Forbidden' },
    );
    expect(message).toContain('/ollama');
  });

  it('surfaces the 403 explanation from testOllamaConnection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 403, statusText: 'Forbidden' })),
    );
    await expect(
      testOllamaConnection({ baseUrl: '/ollama', model: 'muse-glimmer-1.5:30b' }),
    ).rejects.toThrow(/403 Forbidden.*Origin/s);
  });

  it('lists models on a 200 from /api/tags', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ models: [{ name: 'muse-glimmer-1.5:30b' }] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    );
    await expect(
      testOllamaConnection({ baseUrl: '/ollama', model: 'muse-glimmer-1.5:30b' }),
    ).resolves.toEqual(['muse-glimmer-1.5:30b']);
  });
});
