export type AlgorithmId = 'pso' | 'ga' | 'de' | 'cma' | 'custom';

export interface AlgoParams {
  // PSO
  inertia: number;
  c1: number;
  c2: number;
  // GA
  mutationRate: number;
  crossoverRate: number;
  // DE
  deF: number;
  deCR: number;
  // CMA-ES (sep / diagonal)
  sigma: number;
}

export interface ExperimentConfig {
  algorithm: AlgorithmId;
  benchmark: string;
  populationSize: number;
  dimensions: number;
  maxIterations: number;
  seed: number;
  params: AlgoParams;
}

export const DEFAULT_PARAMS: AlgoParams = {
  inertia: 0.72,
  c1: 1.49,
  c2: 1.49,
  mutationRate: 0.15,
  crossoverRate: 0.9,
  deF: 0.7,
  deCR: 0.9,
  sigma: 0.3,
};

export const DEFAULT_CONFIG: ExperimentConfig = {
  algorithm: 'pso',
  benchmark: 'rastrigin',
  populationSize: 40,
  dimensions: 2,
  maxIterations: 300,
  seed: 42,
  params: { ...DEFAULT_PARAMS },
};

export interface HistoryPoint {
  iteration: number;
  best: number;
  mean: number;
  diversity: number;
}
