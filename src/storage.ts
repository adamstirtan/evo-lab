// Saved experiments in localStorage plus JSON/CSV export and JSON import.

import type { ExperimentConfig, HistoryPoint } from './types';

export interface SavedExperiment {
  name: string;
  savedAt: string;
  config: ExperimentConfig;
  customCode: string | null;
}

const STORAGE_KEY = 'evo-lab.experiments';

export function listExperiments(): SavedExperiment[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedExperiment[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveExperiment(exp: SavedExperiment): SavedExperiment[] {
  const all = listExperiments().filter((e) => e.name !== exp.name);
  all.unshift(exp);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  return all;
}

export function deleteExperiment(name: string): SavedExperiment[] {
  const all = listExperiments().filter((e) => e.name !== name);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  return all;
}

export function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function resultsJson(payload: {
  config: ExperimentConfig;
  customCode: string | null;
  best: number[];
  bestFitness: number;
  history: HistoryPoint[];
}): string {
  return JSON.stringify(
    { app: 'evo-lab', exportedAt: new Date().toISOString(), ...payload },
    null,
    2,
  );
}

export function historyCsv(history: HistoryPoint[]): string {
  const rows = ['iteration,best,mean,diversity'];
  for (const h of history) {
    rows.push(`${h.iteration},${h.best},${h.mean},${h.diversity}`);
  }
  return rows.join('\n') + '\n';
}

/** Parse an exported results JSON or a bare config object. */
export function parseImportedExperiment(text: string): SavedExperiment {
  const data = JSON.parse(text) as Record<string, unknown>;
  const config = (data.config ?? data) as ExperimentConfig;
  if (!config || typeof config !== 'object' || !('algorithm' in config)) {
    throw new Error('Import file does not contain an Evo Lab config.');
  }
  return {
    name: typeof data.name === 'string' ? data.name : 'Imported experiment',
    savedAt: new Date().toISOString(),
    config,
    customCode:
      typeof data.customCode === 'string' ? data.customCode : null,
  };
}
