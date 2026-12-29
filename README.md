# Evo Lab

A self-hosted evolutionary algorithms laboratory. Watch PSO, a genetic
algorithm, differential evolution, and sep-CMA-ES move across classic
benchmark landscapes, then describe a variant in plain language and have a
local Ollama model write it for you. Generated code is reviewed by you first,
then run in a sandboxed Web Worker and visualized exactly like the built-ins.

Dark indigo, amber, and teal. Full-viewport, pinned controls, no accounts,
no tracking, everything stored in your browser.

## Quick start

Local development (Node 24):

```sh
npm install
npm run dev        # http://localhost:5173
```

Production build and preview:

```sh
npm run build
npm run preview    # http://localhost:8080
```

Tests:

```sh
npm test
```

Docker (standalone):

```sh
docker compose up --build
# http://localhost:8080
```

The image is a multi-stage build: Node compiles the static site, nginx
serves it on port 8080. The bundled `nginx.conf` also provides a same-origin
`/ollama/` proxy to `http://192.168.0.200:11434`, and the app defaults to
that proxy path, so AI authoring works out of the box with no CORS setup
(edit the upstream in `nginx.conf` if your Ollama lives elsewhere, or
delete that block). The Vite dev and preview servers proxy `/ollama` the
same way; edit the target in `vite.config.ts` if needed.

## Features

### Simulations

- Algorithms: Particle Swarm Optimization (PSO), real-coded Genetic
  Algorithm (GA), Differential Evolution (DE/rand/1/bin), sep-CMA-ES
  (diagonal covariance CMA-ES, labelled as such in the UI), plus custom
  AI-authored algorithms.
- Configurable: benchmark, population size (4 to 500), dimensions (2 to 30),
  max iterations, seed, and per-algorithm parameters:
  - PSO: inertia `w`, cognitive `c1`, social `c2`.
  - GA: mutation rate (per gene), crossover rate.
  - DE: scale `F`, crossover `CR`.
  - sep-CMA-ES: initial `sigma` as a fraction of the benchmark range.
- Transport: Run, Pause, Step, Reset, and a log-scale speed control
  (1 to 300 generations per second).
- Every run is seeded (mulberry32) and fully reproducible: same config and
  seed, same trajectory.

### Benchmarks

Sphere, Rosenbrock, Rastrigin, Ackley, Griewank, Schwefel, and Levy. All are
minimization problems with known optimum value 0 (Schwefel is shifted so this
holds at its optimum near 420.97 per coordinate). Bounds are the conventional
ones for each function and are shown in the benchmark picker.

### Visualization

- Canvas landscape: log-fitness heatmap with contour lines. Amber is low
  fitness, teal is mid slope, deep indigo is high ground. A cross marks the
  known optimum in the x1/x2 plane and an amber diamond marks the best point
  found so far.
- Set **Dimensions** to **3** to see the live population and trails in the
  x1/x2/x3 search volume. Drag with mouse or touch, or focus the canvas and
  use the arrow keys to rotate it. **Reset angle** restores the initial
  view. Point color shows relative log fitness in the current population:
  teal is lower and lavender is higher.
- Turn **3D view** off to inspect the x1/x2 fitness slice without restarting
  the experiment. For 4D and up, only the slice is shown. Slices fix the
  remaining coordinates at the best-so-far point.
- Population points with fading trails, a convergence chart (best and mean
  fitness, log scale), and live stats: iteration, best fitness, mean
  fitness, population diversity (mean distance to centroid, normalized by
  the search-space diagonal), and the best point coordinates.
- Resize and devicePixelRatio aware.

### AI-assisted authoring (Ollama)

Describe a variant, for example "PSO where inertia adapts to swarm
diversity, with opposition-based jumps for the worst particles", and the app
asks Ollama to write it. The generated code lands in an editable code view.
Nothing executes until you review it and press "Reviewed: load into
sandbox". Editing the code after review invalidates the load, so what runs
is always what you last approved.

Settings (base URL and model) live in the Ollama Settings panel and persist
in `localStorage`:

- Default base URL: `/ollama` (same-origin proxy to Ollama, see below)
- Default model: `muse-glimmer-1.5:30b`

Settings saved by an earlier build that still hold the old direct default
`http://192.168.0.200:11434` are migrated to `/ollama` automatically on
first load. Any other saved base URL is left alone.

There is a Test connection button that lists installed models and warns if
the configured model is missing. If Ollama is unreachable, the app says so
plainly and points at the likely causes. A built-in example (self-adaptive
PSO with stagnation restarts) is available via "Load example", so the whole
sandbox flow is demoable offline.

#### CORS and the proxy (the default)

The default base URL is `/ollama`, a same-origin path that the bundled
nginx config (production) and Vite (dev and preview) proxy to Ollama at
`http://192.168.0.200:11434`. Because the browser only ever talks to the
app origin, CORS never enters the picture and no Ollama configuration is
needed. One detail matters: Ollama checks the request `Origin` header
against its `OLLAMA_ORIGINS` allowlist and answers `403 Forbidden` for
origins it does not know, and browsers always send `Origin` on these
requests. The bundled proxies therefore strip `Origin` (and `Referer`)
before forwarding, so Ollama sees a plain local request. If you put your
own proxy in front of the app, it needs to do the same, or the app will
report a 403. Note that anyone who can reach the app can then reach
Ollama through the proxy, so keep the app on a trusted network.

If you instead point the base URL directly at Ollama on another origin
(for example `http://192.168.0.200:11434`), browsers enforce CORS and
Ollama must allow the app origin. Start Ollama with `OLLAMA_ORIGINS` set,
for example:

```sh
OLLAMA_ORIGINS="http://localhost:8080,http://192.168.0.200:8800" ollama serve
```

Use `OLLAMA_ORIGINS="*"` only on a trusted network.

### Save, load, export, import

- Named experiments (full config, plus custom code when applicable) save to
  `localStorage` and can be loaded or deleted from the Experiments panel.
- Export results as JSON (config, custom code, best point, best fitness,
  full history) or history as CSV (`iteration,best,mean,diversity`).
- Import an exported JSON file to restore its config. Imported custom code
  goes through the same mandatory review as generated code.

## Custom algorithm interface

Custom code is plain JavaScript, no imports, and must define one function:

```js
function step(population, fitness, bounds, rng, iteration) {
  // population: number[][]  current points, shape [popSize][dimensions]
  // fitness:    number[]    fitness per point, lower is better
  // bounds:     { min, max, lower: number[], upper: number[] }
  // rng:        () => number in [0, 1), seeded and reproducible
  // iteration:  number, 1 on the first call, +1 per generation
  // Return the next population: number[][], same shape.
  // Returning { population: number[][] } is also accepted.
  return population;
}
```

Rules and guarantees:

- Use `rng()` for all randomness. `Math.random` would break reproducibility
  (the authoring prompt tells the model this too).
- Top-level variables persist between `step` calls for one run, so stateful
  algorithms can keep velocities or personal bests at top level. Initialize
  that state lazily on the first call. Reset creates a fresh worker, so
  state starts clean.
- The algorithm must work for any population size and dimension count. Do not
  hard-code them.
- Execution is sandboxed in a Blob Web Worker. Before your code is
  evaluated, `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, and
  `importScripts` are stubbed to throw, so the worker has no network access.
  There is no DOM access in a worker.
- The host validates every returned population (shape, finite numbers) and
  clamps points into bounds. Invalid output stops the run with a clear
  error.
- Each generation has a 5 second timeout. On timeout the worker is
  terminated and the run stops, so an infinite loop cannot hang the page.
- The authoring prompt sent to Ollama contains this same contract and asks
  for code only, no markdown, no explanation.

## Architecture

Vite plus TypeScript, vanilla DOM (no framework), zero runtime dependencies.

| File | Role |
| --- | --- |
| `src/main.ts` | UI layout, state, transport loop, wiring |
| `src/style.css` | Indigo/amber/teal theme, full-viewport grid |
| `src/benchmarks.ts` | Benchmark functions, bounds, optima |
| `src/algorithms.ts` | PSO, GA, DE, sep-CMA-ES optimizers |
| `src/custom.ts` | Worker sandbox, validation, built-in example |
| `src/ollama.ts` | Ollama client, settings, authoring prompt |
| `src/viz.ts` | Landscape heatmap/contours, trails, convergence chart |
| `src/storage.ts` | Saved experiments, export/import |
| `src/rng.ts` | Seeded mulberry32 RNG, gaussian sampling |
| `src/types.ts` | Shared config types and defaults |
| `tests/evo.test.ts` | Vitest suite |
| `Dockerfile`, `nginx.conf`, `docker-compose.yml` | Self-hosting |

Optimizer notes:

- PSO: global-best topology, velocity clamped to 20 percent of range,
  position clamped to bounds with velocity zeroed on impact.
- GA: tournament selection (size 3), per-gene blend crossover (BLX-0.5
  style), gaussian mutation, elitism of 2.
- DE: DE/rand/1/bin with binomial crossover and greedy selection.
- sep-CMA-ES: diagonal covariance CMA-ES with weighted recombination,
  evolution paths, rank-one plus rank-mu diagonal updates, and CSA step-size
  control. It learns per-coordinate scales but no rotations, so expect it to
  trail full CMA-ES on correlated problems like Rosenbrock. It is strong on
  separable problems (Sphere, Ackley, Levy).

## Tests

`npm test` runs Vitest over the algorithm modules:

- Every benchmark is 0 at its known optimum and positive away from it.
- Seeded RNG reproducibility, and whole-run reproducibility.
- PSO improves on Sphere (to below 1e-4) and substantially on Rastrigin.
- GA, DE, and sep-CMA-ES improve on their test problems.
- History shape and monotonic best fitness, bounds respected at 30D.
- Custom contract: population validation/clamping, the built-in example
  improving on Sphere when driven exactly like the worker drives it, and
  code extraction from fenced model replies.

## Known limitations

- sep-CMA-ES is diagonal only, by design and labelled. Full CMA-ES with
  eigendecomposition is future work.
- The 3D view shows sampled points and trails, not a continuous fitness
  surface. Experiments above 3D use the x1/x2 slice.
- Custom algorithms run one generation per worker round trip, so very high
  speed settings are effectively capped by message latency for custom code.
  Built-ins batch up to 240 generations per frame.
- Experiments and settings are per-browser `localStorage`. Use export/import
  to move them.
- Ollama generation quality depends on the model. The review step is the
  safety net: read the code before loading it.

## Research and design docs

- [Research summary, 2011 to 2026](docs/research-summary.md): what changed
  in evolutionary algorithms while neural networks took the spotlight, with
  sources.
- [Morning presentation](docs/presentation.md): the overnight build in nine
  slides, plus first experiments.
- [PRODUCT.md](PRODUCT.md) and [DESIGN.md](DESIGN.md): product context and
  design system, recorded following Impeccable (impeccable.style) method:
  anti-slop checks, typeset, layout, distill, clarify. Impeccable is a
  method here, not a dependency; nothing was installed.
