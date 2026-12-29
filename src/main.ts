import './style.css';
import { BENCHMARKS, getBenchmark } from './benchmarks';
import { createOptimizer, type Optimizer } from './algorithms';
import { CustomOptimizer, EXAMPLE_CUSTOM_CODE } from './custom';
import {
  generateAlgorithmCode,
  loadOllamaSettings,
  saveOllamaSettings,
  testOllamaConnection,
  type OllamaSettings,
} from './ollama';
import {
  deleteExperiment,
  download,
  historyCsv,
  listExperiments,
  parseImportedExperiment,
  resultsJson,
  saveExperiment,
} from './storage';
import { DEFAULT_CONFIG, type AlgorithmId, type ExperimentConfig } from './types';
import {
  DEFAULT_ORBIT, drawConvergence, drawSearchSpace, Landscape, rotateOrbit, type Trails,
} from './viz';

const ALGORITHM_LABELS: Record<AlgorithmId, string> = {
  pso: 'Particle Swarm (PSO)',
  ga: 'Genetic Algorithm (GA)',
  de: 'Differential Evolution (DE)',
  cma: 'CMA-ES (sep / diagonal)',
  custom: 'Custom (AI-authored)',
};

const app = document.getElementById('app');
if (!app) throw new Error('Missing #app element.');

app.innerHTML = `
<header>
  <svg class="orbit" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="5" fill="#fbbf24"/>
    <ellipse cx="20" cy="20" rx="17" ry="7.5" fill="none" stroke="#818cf8" stroke-width="1.6" transform="rotate(-24 20 20)"/>
    <circle cx="34" cy="13" r="3" fill="#2dd4bf"/>
  </svg>
  <h1>Evo <span>Lab</span></h1>
  <div id="status" role="status"></div>
</header>
<main>
  <div class="stage">
    <canvas id="landscape" role="img" aria-label="Fitness landscape" aria-describedby="slice-note"></canvas>
    <div class="chips" id="stage-chips">
      <div class="chip">Iteration <b id="chip-iteration">0</b></div>
      <div class="chip">Best <b id="chip-best">-</b></div>
      <div class="chip">Diversity <span class="teal" id="chip-diversity">-</span></div>
    </div>
    <div class="stage-caption" id="stage-caption">
      <div class="view-controls hidden" id="view-controls">
        <button id="btn-3d" class="small" aria-pressed="false">3D view</button>
        <button id="btn-reset-view" class="small" aria-label="Reset 3D view angle">Reset angle</button>
      </div>
      <div class="slice-note" id="slice-note"></div>
      <div class="legend" id="slice-legend">
        <span><span class="dot" style="background:#f0fdfa"></span>population</span>
        <span><span class="dot" style="background:#fbbf24"></span>best</span>
        <span>+ optimum</span>
      </div>
    </div>
  </div>

  <aside class="left" aria-label="Experiment controls">
    <section>
      <h2>Transport</h2>
      <div class="transport">
        <button id="btn-run" class="primary">Run</button>
        <button id="btn-pause">Pause</button>
        <button id="btn-step">Step</button>
        <button id="btn-reset">Reset</button>
      </div>
      <div class="speed-control">
        <div class="speed-caption">
          <label for="speed">Speed</label>
          <span id="speed-label"></span>
        </div>
        <input id="speed" type="range" min="0" max="100" value="55" aria-describedby="speed-label" />
      </div>
    </section>
    <section>
      <h2>Algorithm</h2>
      <div class="field wide">
        <select id="algorithm" aria-label="Algorithm">
          ${Object.entries(ALGORITHM_LABELS)
            .map(([id, label]) => `<option value="${id}">${label}</option>`)
            .join('')}
        </select>
      </div>
      <div id="params-pso">
        <div class="field"><label for="p-inertia">Inertia w</label><input id="p-inertia" type="number" step="0.01" min="0" max="1.5"></div>
        <div class="field"><label for="p-c1">Cognitive c1</label><input id="p-c1" type="number" step="0.01" min="0" max="4"></div>
        <div class="field"><label for="p-c2">Social c2</label><input id="p-c2" type="number" step="0.01" min="0" max="4"></div>
      </div>
      <div id="params-ga" class="hidden">
        <div class="field"><label for="p-mutation">Mutation rate<span class="hint">per gene</span></label><input id="p-mutation" type="number" step="0.01" min="0" max="1"></div>
        <div class="field"><label for="p-crossover">Crossover rate</label><input id="p-crossover" type="number" step="0.01" min="0" max="1"></div>
      </div>
      <div id="params-de" class="hidden">
        <div class="field"><label for="p-deF">Scale F</label><input id="p-deF" type="number" step="0.05" min="0" max="2"></div>
        <div class="field"><label for="p-deCR">Crossover CR</label><input id="p-deCR" type="number" step="0.01" min="0" max="1"></div>
      </div>
      <div id="params-cma" class="hidden">
        <div class="field"><label for="p-sigma">Sigma<span class="hint">fraction of range</span></label><input id="p-sigma" type="number" step="0.01" min="0.001" max="1"></div>
        <p class="note">Diagonal covariance variant (sep-CMA-ES). Learns per-coordinate step sizes, no rotations.</p>
      </div>
      <div id="params-custom" class="hidden">
        <p class="note">Review and load your code in <a id="open-ai-author" href="#ai-author-summary">AI Author</a>.</p>
      </div>
    </section>
    <section>
      <h2>Benchmark</h2>
      <div class="field wide">
        <select id="benchmark" aria-label="Benchmark">
          ${BENCHMARKS.map((b) => `<option value="${b.id}">${b.name} [${b.lower}, ${b.upper}]</option>`).join('')}
        </select>
      </div>
      <p class="blurb" id="benchmark-blurb"></p>
      <div class="field"><label for="population">Population</label><input id="population" type="number" min="4" max="500" step="1"></div>
      <div class="field"><label for="dimensions">Dimensions<span class="hint">3 enables 3D view</span></label><input id="dimensions" type="number" min="2" max="30" step="1"></div>
      <div class="field"><label for="iterations">Max iterations</label><input id="iterations" type="number" min="1" max="100000" step="10"></div>
      <div class="field"><label for="seed">Seed</label><input id="seed" type="number" step="1"></div>
      <div class="button-row">
        <button id="btn-random-seed" class="small">Random seed</button>
      </div>
    </section>
    <section>
      <h2>Experiments</h2>
      <div class="field wide"><input id="exp-name" type="text" placeholder="Experiment name" aria-label="Experiment name"></div>
      <div class="button-row">
        <button id="btn-save-exp" class="small">Save</button>
        <button id="btn-export-json" class="small">Export JSON</button>
        <button id="btn-export-csv" class="small">Export CSV</button>
      </div>
      <div class="button-row" style="margin-top:8px">
        <button id="btn-import" class="small">Import JSON</button>
        <input id="import-file" type="file" accept="application/json,.json" class="hidden">
      </div>
      <div class="exp-list" id="exp-list"></div>
    </section>
  </aside>

  <aside class="right" aria-label="Results and authoring">
    <section>
      <h2>Convergence (log scale)</h2>
      <canvas id="chart" role="img" aria-label="Best and mean fitness by iteration, log scale"></canvas>
      <div class="stats">
        <div class="stat"><div class="k">Iteration</div><div class="v" id="stat-iteration">0</div></div>
        <div class="stat"><div class="k">Best fitness</div><div class="v amber" id="stat-best">-</div></div>
        <div class="stat"><div class="k">Mean fitness</div><div class="v" id="stat-mean">-</div></div>
        <div class="stat"><div class="k">Diversity</div><div class="v" id="stat-diversity">-</div></div>
        <div class="stat" style="grid-column:1 / -1"><div class="k">Best point</div><div class="v" id="stat-point">-</div></div>
      </div>
    </section>

    <details class="disclosure" id="ai-author">
      <summary id="ai-author-summary">AI Author</summary>
      <div class="disclosure-content">
        <div class="field wide">
          <label for="ai-description">Describe a variant</label>
          <textarea id="ai-description" rows="3" placeholder="Example: PSO where inertia adapts to swarm diversity, with occasional opposition-based jumps for the worst particles"></textarea>
        </div>
        <div class="button-row">
          <button id="btn-generate">Generate with Ollama</button>
          <button id="btn-example">Load example</button>
        </div>
        <p class="note" id="ai-status" role="status">Generated code runs only after you review and load it.</p>
        <div class="field wide code-field">
          <label for="custom-code">Custom algorithm code <span class="hint">plain JavaScript, defines step(population, fitness, bounds, rng, iteration)</span></label>
          <textarea id="custom-code" class="code" spellcheck="false" placeholder="// Write code here, or generate a draft above."></textarea>
        </div>
        <div class="button-row">
          <button id="btn-load-custom" class="teal" disabled>Reviewed: load into sandbox</button>
        </div>
        <p class="note">Runs in a Web Worker with network access stubbed out, a 5 second timeout per generation, and host-side validation and clamping of every point.</p>
      </div>
    </details>

    <details class="disclosure">
      <summary>Ollama Settings</summary>
      <div class="disclosure-content">
        <div class="field wide"><label for="ollama-url">Base URL</label><input id="ollama-url" type="text" spellcheck="false"></div>
        <div class="field wide"><label for="ollama-model">Model</label><input id="ollama-model" type="text" spellcheck="false"></div>
        <div class="button-row">
          <button id="btn-ollama-save" class="small">Save settings</button>
          <button id="btn-ollama-test" class="small">Test connection</button>
        </div>
        <p class="note">Default base URL is <code class="inline">/ollama</code>, the same-origin proxy to the Rack Ollama, so no CORS setup is needed. Only change it if your Ollama lives elsewhere; a direct cross-origin URL needs <code class="inline">OLLAMA_ORIGINS</code> set on Ollama. Details in README.md.</p>
      </div>
    </details>
  </aside>
</main>`;

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const statusEl = el('status');
function setStatus(message: string, tone: 'neutral' | 'live' | 'error' = 'neutral'): void {
  statusEl.textContent = message;
  statusEl.dataset.tone = tone;
}

let config: ExperimentConfig = structuredClone(DEFAULT_CONFIG);
let ollama: OllamaSettings = loadOllamaSettings();
let optimizer: Optimizer | CustomOptimizer | null = null;
let landscape: Landscape | null = null;
let trails: Trails = [];
let show3D = true;
let orbit = DEFAULT_ORBIT;
let drag: { id: number; x: number; y: number } | null = null;
let running = false;
let customLoaded = false;
let customBusy = false;
let accumulator = 0;
let lastFrame = performance.now();

const landscapeCanvas = el<HTMLCanvasElement>('landscape');
const chartCanvas = el<HTMLCanvasElement>('chart');
const stageChips = el('stage-chips');
const stageCaption = el('stage-caption');
const sliceNote = el('slice-note');

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (value !== 0 && (Math.abs(value) < 1e-4 || Math.abs(value) >= 1e6)) {
    return value.toExponential(3);
  }
  return value.toPrecision(6).replace(/\.?0+$/, '');
}

function speedPerSecond(): number {
  const slider = Number(el<HTMLInputElement>('speed').value);
  // Log scale from 1 to 300 generations per second.
  return Math.max(1, Math.round(Math.exp((slider / 100) * Math.log(300))));
}

function readConfigFromControls(): ExperimentConfig {
  const num = (id: string, fallback: number) => {
    const value = Number(el<HTMLInputElement>(id).value);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    algorithm: el<HTMLSelectElement>('algorithm').value as AlgorithmId,
    benchmark: el<HTMLSelectElement>('benchmark').value,
    populationSize: Math.max(4, Math.min(500, Math.round(num('population', 40)))),
    dimensions: Math.max(2, Math.min(30, Math.round(num('dimensions', 2)))),
    maxIterations: Math.max(1, Math.round(num('iterations', 300))),
    seed: Math.round(num('seed', 42)),
    params: {
      inertia: num('p-inertia', DEFAULT_CONFIG.params.inertia),
      c1: num('p-c1', DEFAULT_CONFIG.params.c1),
      c2: num('p-c2', DEFAULT_CONFIG.params.c2),
      mutationRate: num('p-mutation', DEFAULT_CONFIG.params.mutationRate),
      crossoverRate: num('p-crossover', DEFAULT_CONFIG.params.crossoverRate),
      deF: num('p-deF', DEFAULT_CONFIG.params.deF),
      deCR: num('p-deCR', DEFAULT_CONFIG.params.deCR),
      sigma: num('p-sigma', DEFAULT_CONFIG.params.sigma),
    },
  };
}

function writeConfigToControls(cfg: ExperimentConfig): void {
  el<HTMLSelectElement>('algorithm').value = cfg.algorithm;
  el<HTMLSelectElement>('benchmark').value = cfg.benchmark;
  el<HTMLInputElement>('population').value = String(cfg.populationSize);
  el<HTMLInputElement>('dimensions').value = String(cfg.dimensions);
  el<HTMLInputElement>('iterations').value = String(cfg.maxIterations);
  el<HTMLInputElement>('seed').value = String(cfg.seed);
  el<HTMLInputElement>('p-inertia').value = String(cfg.params.inertia);
  el<HTMLInputElement>('p-c1').value = String(cfg.params.c1);
  el<HTMLInputElement>('p-c2').value = String(cfg.params.c2);
  el<HTMLInputElement>('p-mutation').value = String(cfg.params.mutationRate);
  el<HTMLInputElement>('p-crossover').value = String(cfg.params.crossoverRate);
  el<HTMLInputElement>('p-deF').value = String(cfg.params.deF);
  el<HTMLInputElement>('p-deCR').value = String(cfg.params.deCR);
  el<HTMLInputElement>('p-sigma').value = String(cfg.params.sigma);
  syncParamPanels();
  syncBenchmarkBlurb();
  if (cfg.algorithm === 'custom') el<HTMLDetailsElement>('ai-author').open = true;
}

function syncParamPanels(): void {
  const algo = el<HTMLSelectElement>('algorithm').value;
  for (const id of ['pso', 'ga', 'de', 'cma', 'custom']) {
    el(`params-${id}`).classList.toggle('hidden', id !== algo);
  }
}

function syncBenchmarkBlurb(): void {
  const bench = getBenchmark(el<HTMLSelectElement>('benchmark').value);
  el('benchmark-blurb').textContent =
    `${bench.blurb} Optimum value 0 at (${bench.optimum(2).join(', ')}, ...).`;
}

function pushTrails(): void {
  if (!optimizer) return;
  if (trails.length !== optimizer.pop.length) {
    trails = optimizer.pop.map(() => []);
  }
  optimizer.pop.forEach((point, i) => {
    trails[i].push([point[0], point[1], point[2] ?? 0]);
    if (trails[i].length > 42) trails[i].shift();
  });
}

async function resetRun(): Promise<void> {
  running = false;
  accumulator = 0;
  const nextConfig = readConfigFromControls();
  if (config.dimensions !== nextConfig.dimensions) {
    show3D = true;
    orbit = DEFAULT_ORBIT;
  }
  config = nextConfig;
  const bench = getBenchmark(config.benchmark);
  if (optimizer instanceof CustomOptimizer) optimizer.dispose();
  trails = [];

  if (config.algorithm === 'custom') {
    const code = el<HTMLTextAreaElement>('custom-code').value.trim();
    if (!customLoaded || !code) {
      optimizer = null;
      landscape = new Landscape(
        bench,
        config.dimensions,
        new Array(config.dimensions).fill(0),
      );
      setStatus('Custom algorithm selected. Generate or write code, review it, then load it into the sandbox.');
      render();
      return;
    }
    const custom = new CustomOptimizer(config, bench, code);
    optimizer = custom;
    landscape = new Landscape(bench, config.dimensions, [...custom.best]);
    pushTrails();
    try {
      await custom.init();
      setStatus('Custom algorithm loaded in sandbox. Press Run.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : String(err), 'error');
      optimizer = null;
    }
    render();
    return;
  }

  optimizer = createOptimizer(config, bench);
  landscape = new Landscape(bench, config.dimensions, [...optimizer.best]);
  pushTrails();
  setStatus(
    `${ALGORITHM_LABELS[config.algorithm]} on ${bench.name}, seed ${config.seed}. Press Run.`,
  );
  render();
}

function in3D(): boolean {
  return config.dimensions === 3 && show3D;
}

function renderLandscape(): void {
  if (in3D()) {
    drawSearchSpace(
      landscapeCanvas, getBenchmark(config.benchmark), orbit, optimizer?.pop ?? [],
      optimizer?.fitness ?? [], trails, optimizer?.best ?? null,
      {
        top: stageChips.offsetTop + stageChips.offsetHeight,
        bottom: landscapeCanvas.clientHeight - stageCaption.offsetTop,
      },
    );
  } else if (landscape) {
    if (optimizer) landscape.setFixed(optimizer.best);
    landscape.draw(landscapeCanvas, optimizer?.pop ?? [], trails, optimizer?.best ?? null);
  }
}

function render(): void {
  const bench = getBenchmark(config.benchmark);
  const rotating = in3D();
  el('view-controls').classList.toggle('hidden', config.dimensions !== 3);
  el('btn-3d').setAttribute('aria-pressed', String(rotating));
  el('btn-reset-view').classList.toggle('hidden', !rotating);
  el('slice-legend').classList.toggle('hidden', rotating);
  landscapeCanvas.classList.toggle('rotatable', rotating);
  if (rotating) landscapeCanvas.tabIndex = 0;
  else landscapeCanvas.removeAttribute('tabindex');
  landscapeCanvas.setAttribute('aria-label', rotating ? '3D search space' : 'Fitness landscape');
  if (!rotating && drag) {
    if (landscapeCanvas.hasPointerCapture(drag.id)) landscapeCanvas.releasePointerCapture(drag.id);
    drag = null;
  }
  sliceNote.textContent = rotating
    ? `${bench.name} x1/x2/x3. Drag or use arrow keys to rotate. Teal: lower fitness. Lavender: higher. Amber: best. + optimum.`
    : config.dimensions > 2
      ? `${bench.name} slice: x1/x2 plane, dims 3 to ${config.dimensions} fixed at best-so-far`
      : `${bench.name} landscape, log fitness. Amber is low.`;
  drawConvergence(chartCanvas, optimizer?.history ?? [], config.maxIterations);

  const iteration = optimizer?.iteration ?? 0;
  const best = optimizer?.bestFitness ?? NaN;
  const last = optimizer?.history[optimizer.history.length - 1];
  el('chip-iteration').textContent = `${iteration} / ${config.maxIterations}`;
  el('chip-best').textContent = fmt(best);
  el('chip-diversity').textContent = last ? last.diversity.toFixed(3) : '-';
  el('stat-iteration').textContent = String(iteration);
  el('stat-best').textContent = fmt(best);
  el('stat-mean').textContent = last ? fmt(last.mean) : '-';
  el('stat-diversity').textContent = last ? last.diversity.toFixed(4) : '-';
  el('stat-point').textContent = optimizer
    ? optimizer.best.map((v) => fmt(v)).join(', ')
    : '-';
  renderLandscape();
  el('speed-label').textContent = `${speedPerSecond()} generations/sec`;
  el<HTMLButtonElement>('btn-run').disabled = running || !optimizer;
  el<HTMLButtonElement>('btn-pause').disabled = !running;
  el<HTMLButtonElement>('btn-step').disabled = running || !optimizer;
}

async function stepOnce(): Promise<boolean> {
  if (!optimizer) return false;
  if (optimizer.iteration >= config.maxIterations) {
    running = false;
    setStatus(`Done at iteration ${optimizer.iteration}. Best fitness ${fmt(optimizer.bestFitness)}.`);
    render();
    return false;
  }
  try {
    if (optimizer instanceof CustomOptimizer) {
      if (customBusy) return true;
      customBusy = true;
      try {
        await optimizer.step();
      } finally {
        customBusy = false;
      }
    } else {
      optimizer.step();
    }
  } catch (err) {
    running = false;
    setStatus(err instanceof Error ? err.message : String(err), 'error');
    render();
    return false;
  }
  pushTrails();
  if (optimizer.iteration >= config.maxIterations) {
    running = false;
    setStatus(`Done at iteration ${optimizer.iteration}. Best fitness ${fmt(optimizer.bestFitness)}.`);
  }
  return true;
}

function frame(now: number): void {
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  if (running && optimizer) {
    accumulator += dt * speedPerSecond();
    let steps = Math.min(240, Math.floor(accumulator));
    accumulator -= steps;
    if (optimizer instanceof CustomOptimizer) {
      if (steps >= 1 && !customBusy) {
        void stepOnce().then(render);
      }
    } else {
      const runSteps = async () => {
        while (steps > 0 && running) {
          steps--;
          const ok = await stepOnce();
          if (!ok) break;
        }
        render();
      };
      if (steps > 0) void runSteps();
    }
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------- wiring

el('btn-3d').addEventListener('click', () => {
  show3D = !show3D;
  render();
});
el('btn-reset-view').addEventListener('click', () => {
  orbit = DEFAULT_ORBIT;
  renderLandscape();
});
landscapeCanvas.addEventListener('pointerdown', (event) => {
  if (!in3D() || drag || !event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  landscapeCanvas.setPointerCapture(event.pointerId);
});
landscapeCanvas.addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.id) return;
  orbit = rotateOrbit(orbit, (event.clientX - drag.x) * 0.012, (event.clientY - drag.y) * 0.012);
  drag = { id: drag.id, x: event.clientX, y: event.clientY };
  renderLandscape();
});
landscapeCanvas.addEventListener('lostpointercapture', (event) => {
  if (drag?.id === event.pointerId) drag = null;
});
landscapeCanvas.addEventListener('keydown', (event) => {
  if (!in3D()) return;
  switch (event.key) {
    case 'ArrowLeft': orbit = rotateOrbit(orbit, -0.12, 0); break;
    case 'ArrowRight': orbit = rotateOrbit(orbit, 0.12, 0); break;
    case 'ArrowUp': orbit = rotateOrbit(orbit, 0, -0.12); break;
    case 'ArrowDown': orbit = rotateOrbit(orbit, 0, 0.12); break;
    default: return;
  }
  event.preventDefault();
  renderLandscape();
});

el('btn-run').addEventListener('click', () => {
  if (!optimizer) return;
  if (optimizer.iteration >= config.maxIterations) {
    void resetRun().then(() => {
      running = true;
      render();
    });
    return;
  }
  running = true;
  setStatus('Running.', 'live');
  render();
});
el('btn-pause').addEventListener('click', () => {
  running = false;
  setStatus('Paused.');
  render();
});
el('btn-step').addEventListener('click', () => {
  void stepOnce().then(render);
});
el('btn-reset').addEventListener('click', () => void resetRun());
el('speed').addEventListener('input', render);
el('btn-random-seed').addEventListener('click', () => {
  el<HTMLInputElement>('seed').value = String(
    Math.floor(Math.random() * 1_000_000),
  );
  void resetRun();
});

const resetOnChange = [
  'algorithm', 'benchmark', 'population', 'dimensions', 'seed',
  'p-inertia', 'p-c1', 'p-c2', 'p-mutation', 'p-crossover',
  'p-deF', 'p-deCR', 'p-sigma',
];
for (const id of resetOnChange) {
  el(id).addEventListener('change', () => {
    syncParamPanels();
    syncBenchmarkBlurb();
    if (id === 'algorithm' && el<HTMLSelectElement>(id).value === 'custom') {
      el<HTMLDetailsElement>('ai-author').open = true;
    }
    void resetRun();
  });
}
el('iterations').addEventListener('change', () => {
  config = readConfigFromControls();
  render();
});

// ------------------------------------------------------------- AI author

const codeEl = el<HTMLTextAreaElement>('custom-code');
const loadCustomBtn = el<HTMLButtonElement>('btn-load-custom');
el('open-ai-author').addEventListener('click', () => {
  el<HTMLDetailsElement>('ai-author').open = true;
});
codeEl.addEventListener('input', () => {
  // Any edit invalidates the previously reviewed code.
  customLoaded = false;
  loadCustomBtn.disabled = codeEl.value.trim().length === 0;
  if (config.algorithm === 'custom') {
    setStatus('Code edited. Review it, then load it into the sandbox again.');
  }
});

el('btn-example').addEventListener('click', () => {
  codeEl.value = EXAMPLE_CUSTOM_CODE;
  customLoaded = false;
  loadCustomBtn.disabled = false;
  el('ai-status').textContent =
    'Built-in example loaded for review: self-adaptive PSO with stagnation restarts. Works offline. Load it into the sandbox when ready.';
  codeEl.focus();
});

el('btn-generate').addEventListener('click', async () => {
  const description = el<HTMLTextAreaElement>('ai-description').value.trim();
  if (!description) {
    el('ai-status').textContent = 'Describe the variant first.';
    return;
  }
  const btn = el<HTMLButtonElement>('btn-generate');
  btn.disabled = true;
  el('ai-status').textContent = `Asking ${ollama.model} at ${ollama.baseUrl}. Local models can take a while.`;
  try {
    const cfg = readConfigFromControls();
    const code = await generateAlgorithmCode(ollama, description, {
      benchmark: getBenchmark(cfg.benchmark).name,
      dimensions: cfg.dimensions,
      populationSize: cfg.populationSize,
    });
    codeEl.value = code;
    customLoaded = false;
    loadCustomBtn.disabled = false;
    el('ai-status').textContent =
      'Code generated. Review and edit it below, then load it into the sandbox. It has not run.';
  } catch (err) {
    el('ai-status').textContent =
      (err instanceof Error ? err.message : String(err)) +
      ' You can still use Load example to demo the sandbox offline.';
  } finally {
    btn.disabled = false;
  }
});

loadCustomBtn.addEventListener('click', () => {
  if (!codeEl.value.trim()) return;
  customLoaded = true;
  el<HTMLSelectElement>('algorithm').value = 'custom';
  syncParamPanels();
  void resetRun();
});

// ------------------------------------------------------------- Ollama settings

el<HTMLInputElement>('ollama-url').value = ollama.baseUrl;
el<HTMLInputElement>('ollama-model').value = ollama.model;
el('btn-ollama-save').addEventListener('click', () => {
  ollama = {
    baseUrl: el<HTMLInputElement>('ollama-url').value.trim() || ollama.baseUrl,
    model: el<HTMLInputElement>('ollama-model').value.trim() || ollama.model,
  };
  saveOllamaSettings(ollama);
  setStatus(`Ollama settings saved: ${ollama.model} at ${ollama.baseUrl}.`);
});
el('btn-ollama-test').addEventListener('click', async () => {
  ollama = {
    baseUrl: el<HTMLInputElement>('ollama-url').value.trim() || ollama.baseUrl,
    model: el<HTMLInputElement>('ollama-model').value.trim() || ollama.model,
  };
  saveOllamaSettings(ollama);
  setStatus(`Testing ${ollama.baseUrl} ...`);
  try {
    const models = await testOllamaConnection(ollama);
    const has = models.includes(ollama.model);
    setStatus(
      `Ollama reachable. ${models.length} model(s) installed.` +
        (has ? ` ${ollama.model} is available.` : ` Warning: ${ollama.model} is not in the list.`),
      has ? 'neutral' : 'error',
    );
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), 'error');
  }
});

// ------------------------------------------------------------- experiments

function renderExperiments(): void {
  const list = el('exp-list');
  const experiments = listExperiments();
  if (experiments.length === 0) {
    list.innerHTML = '<div class="exp-empty">No saved experiments yet.</div>';
    return;
  }
  list.innerHTML = '';
  for (const exp of experiments) {
    const item = document.createElement('div');
    item.className = 'exp-item';
    const name = document.createElement('div');
    name.className = 'name';
    const title = document.createElement('b');
    title.textContent = exp.name;
    const sub = document.createElement('span');
    sub.textContent = `${ALGORITHM_LABELS[exp.config.algorithm]} on ${exp.config.benchmark}, ${exp.config.dimensions}D, seed ${exp.config.seed}`;
    name.append(title, sub);
    const load = document.createElement('button');
    load.className = 'small';
    load.textContent = 'Load';
    load.addEventListener('click', () => {
      writeConfigToControls(exp.config);
      if (exp.customCode) {
        codeEl.value = exp.customCode;
        customLoaded = false;
        loadCustomBtn.disabled = false;
        el('ai-status').textContent =
          'Saved custom code restored for review. Load it into the sandbox to run it.';
      }
      void resetRun();
      setStatus(`Loaded experiment "${exp.name}".`);
    });
    const del = document.createElement('button');
    del.className = 'small';
    del.textContent = 'Delete';
    del.addEventListener('click', () => {
      deleteExperiment(exp.name);
      renderExperiments();
    });
    item.append(name, load, del);
    list.append(item);
  }
}

el('btn-save-exp').addEventListener('click', () => {
  const cfg = readConfigFromControls();
  const name =
    el<HTMLInputElement>('exp-name').value.trim() ||
    `${ALGORITHM_LABELS[cfg.algorithm]} on ${cfg.benchmark} ${new Date().toLocaleTimeString()}`;
  saveExperiment({
    name,
    savedAt: new Date().toISOString(),
    config: cfg,
    customCode: cfg.algorithm === 'custom' ? codeEl.value : null,
  });
  renderExperiments();
  setStatus(`Saved experiment "${name}".`);
});

function exportStem(): string {
  return `evo-lab-${config.algorithm}-${config.benchmark}-seed${config.seed}`;
}
el('btn-export-json').addEventListener('click', () => {
  if (!optimizer) return;
  download(
    `${exportStem()}.json`,
    resultsJson({
      config,
      customCode: config.algorithm === 'custom' ? codeEl.value : null,
      best: optimizer.best,
      bestFitness: optimizer.bestFitness,
      history: optimizer.history,
    }),
    'application/json',
  );
});
el('btn-export-csv').addEventListener('click', () => {
  if (!optimizer) return;
  download(`${exportStem()}.csv`, historyCsv(optimizer.history), 'text/csv');
});
el('btn-import').addEventListener('click', () => {
  el<HTMLInputElement>('import-file').click();
});
el<HTMLInputElement>('import-file').addEventListener('change', async (event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const exp = parseImportedExperiment(await file.text());
    writeConfigToControls({ ...DEFAULT_CONFIG, ...exp.config, params: { ...DEFAULT_CONFIG.params, ...exp.config.params } });
    if (exp.customCode) {
      codeEl.value = exp.customCode;
      customLoaded = false;
      loadCustomBtn.disabled = false;
    }
    await resetRun();
    setStatus(`Imported "${exp.name}".`);
  } catch (err) {
    setStatus(err instanceof Error ? err.message : String(err), 'error');
  }
});

// ------------------------------------------------------------- boot

writeConfigToControls(config);
renderExperiments();
void resetRun();
new ResizeObserver(() => render()).observe(landscapeCanvas);
new ResizeObserver(() => render()).observe(chartCanvas);
requestAnimationFrame(frame);
