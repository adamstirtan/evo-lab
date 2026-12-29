// Classic continuous optimization benchmarks. All are minimization problems
// with a known global optimum value of 0 (Schwefel is shifted so this holds).

export interface Benchmark {
  id: string;
  name: string;
  /** Symmetric-ish box bounds applied to every dimension. */
  lower: number;
  upper: number;
  /** Global optimum location for a given dimension count. */
  optimum: (dims: number) => number[];
  optimumValue: number;
  fn: (x: number[]) => number;
  blurb: string;
}

const sphere: Benchmark = {
  id: 'sphere',
  name: 'Sphere',
  lower: -5.12,
  upper: 5.12,
  optimum: (d) => new Array(d).fill(0),
  optimumValue: 0,
  fn: (x) => x.reduce((s, v) => s + v * v, 0),
  blurb: 'Smooth convex bowl. The sanity check.',
};

const rosenbrock: Benchmark = {
  id: 'rosenbrock',
  name: 'Rosenbrock',
  lower: -2.048,
  upper: 2.048,
  optimum: (d) => new Array(d).fill(1),
  optimumValue: 0,
  fn: (x) => {
    let s = 0;
    for (let i = 0; i < x.length - 1; i++) {
      const a = x[i + 1] - x[i] * x[i];
      const b = 1 - x[i];
      s += 100 * a * a + b * b;
    }
    return s;
  },
  blurb: 'Narrow curved valley. Easy to find, hard to follow.',
};

const rastrigin: Benchmark = {
  id: 'rastrigin',
  name: 'Rastrigin',
  lower: -5.12,
  upper: 5.12,
  optimum: (d) => new Array(d).fill(0),
  optimumValue: 0,
  fn: (x) =>
    10 * x.length +
    x.reduce((s, v) => s + v * v - 10 * Math.cos(2 * Math.PI * v), 0),
  blurb: 'Regular grid of local minima. Tests global search.',
};

const ackley: Benchmark = {
  id: 'ackley',
  name: 'Ackley',
  lower: -32.768,
  upper: 32.768,
  optimum: (d) => new Array(d).fill(0),
  optimumValue: 0,
  fn: (x) => {
    const d = x.length;
    const sumSq = x.reduce((s, v) => s + v * v, 0);
    const sumCos = x.reduce((s, v) => s + Math.cos(2 * Math.PI * v), 0);
    return (
      -20 * Math.exp(-0.2 * Math.sqrt(sumSq / d)) -
      Math.exp(sumCos / d) +
      20 +
      Math.E
    );
  },
  blurb: 'Nearly flat outer region, deep central hole.',
};

const griewank: Benchmark = {
  id: 'griewank',
  name: 'Griewank',
  lower: -600,
  upper: 600,
  optimum: (d) => new Array(d).fill(0),
  optimumValue: 0,
  fn: (x) => {
    const sumSq = x.reduce((s, v) => s + v * v, 0);
    let prod = 1;
    for (let i = 0; i < x.length; i++) prod *= Math.cos(x[i] / Math.sqrt(i + 1));
    return sumSq / 4000 - prod + 1;
  },
  blurb: 'Product term creates many shallow local minima.',
};

const schwefel: Benchmark = {
  id: 'schwefel',
  name: 'Schwefel',
  lower: -500,
  upper: 500,
  optimum: (d) => new Array(d).fill(420.9687),
  optimumValue: 0,
  fn: (x) => {
    // Shifted so the global optimum value is 0 at x_i = 420.9687.
    const d = x.length;
    const s = x.reduce((acc, v) => acc + v * Math.sin(Math.sqrt(Math.abs(v))), 0);
    return 418.9828872724339 * d - s;
  },
  blurb: 'Optimum far from the second best basin. Deceptive.',
};

const levy: Benchmark = {
  id: 'levy',
  name: 'Levy',
  lower: -10,
  upper: 10,
  optimum: (d) => new Array(d).fill(1),
  optimumValue: 0,
  fn: (x) => {
    const w = x.map((v) => 1 + (v - 1) / 4);
    const d = x.length;
    let s = Math.sin(Math.PI * w[0]) ** 2;
    for (let i = 0; i < d - 1; i++) {
      s += (w[i] - 1) ** 2 * (1 + 10 * Math.sin(Math.PI * w[i] + 1) ** 2);
    }
    s += (w[d - 1] - 1) ** 2 * (1 + Math.sin(2 * Math.PI * w[d - 1]) ** 2);
    return s;
  },
  blurb: 'Wavy surface with a single global minimum at ones.',
};

export const BENCHMARKS: Benchmark[] = [
  sphere,
  rosenbrock,
  rastrigin,
  ackley,
  griewank,
  schwefel,
  levy,
];

export function getBenchmark(id: string): Benchmark {
  const b = BENCHMARKS.find((item) => item.id === id);
  if (!b) throw new Error(`Unknown benchmark: ${id}`);
  return b;
}
