# Evo Lab: Morning Presentation

For Adam, December 29, 2026. Overnight build: research summary, simulation app, local deployment.

---

## Slide 1: The question

You asked to pick up evolutionary algorithms where academia left them, after the field jumped ship for neural networks.

Short answer: the field did not die. It specialised, and then in 2024 it did something genuinely new.

Full detail: `docs/research-summary.md` (46 sources, 2011 to 2026).

---

## Slide 2: What changed in 15 years

- **Adaptation won.** JADE, SHADE, L-SHADE: differential evolution learned its own parameters from success history and dominated CEC competitions for a decade.
- **CMA-ES became the continuous black-box default.** Covariance learning, invariance properties, few sensitive knobs. xNES showed it is close to a natural gradient method.
- **The output changed.** Novelty search, MAP-Elites, quality-diversity, POET: from one optimum to a repertoire, an archive, an endless curriculum.
- **Neuroevolution survived by scaling and hybridising**, not by beating backprop. ES for RL had its loud 2017 moment, then folded into the toolbox.
- **2024 to 2026: LLMs became the mutation operator.** FunSearch, EoH, AlphaEvolve, OpenEvolve, ShinkaEvolve. Genome is an idea plus code, evaluator is selection.

---

## Slide 3: What happened to PSO

Your algorithm is respected, pedagogically superb, alive in applications, and no longer frontier on rotated, ill-conditioned benchmarks. Coordinate bias and diversity collapse are the charges.

That is a thesis-shaped opening, not a eulogy:

- Success-history adaptation for PSO parameters, SHADE-style. DE got this in 2013. PSO largely did not.
- Rotation-invariant swarm updates.
- Quality-diversity PSO: archive the swarm's behaviours, not just its best.

Evo Lab exists to test claims like these visually, with honest budgets.

---

## Slide 4: The app

Evo Lab, self-hosted on the Rack mini, LAN only.

- Algorithms: PSO, GA, DE/rand/1/bin, sep-CMA-ES (diagonal, labelled honestly).
- Benchmarks: Sphere, Rosenbrock, Rastrigin, Ackley, Griewank, Schwefel, Levy.
- Landscape heatmap with contours, population trails, best marker, convergence chart, diversity readout.
- Seeded and reproducible. Population, dimensions, iterations, algorithm parameters all configurable.
- Save experiments, export JSON and CSV.

Design pass applied Impeccable principles by hand (typeset, layout, distill, clarify, anti-slop checks). See `PRODUCT.md` and `DESIGN.md`. The Impeccable installer itself was not run; see the report note.

---

## Slide 5: AI-assisted authoring

Describe a variant in plain language. Example: "self-adaptive PSO where inertia adapts per particle based on recent improvement, with stagnation restarts."

- The app asks your local Ollama (muse-glimmer-1.5:30b on the Rack) for JavaScript implementing one small interface: `step(population, fitness, bounds, rng, iteration)`.
- Code lands in an editable view. Nothing runs until you review it and press load. Edits invalidate the load.
- Execution is a Web Worker sandbox: no network, timeouts, shape and bounds validation.
- A built-in self-adaptive PSO example works even if Ollama is offline.

This is EoH in miniature, running on your own hardware: thought plus code, evaluator as selection.

---

## Slide 6: Your first 20 minutes

1. Open the app (URL in the morning report). AI authoring needs no setup: the Ollama base URL defaults to the same-origin `/ollama` proxy.
2. PSO on Rastrigin, 2D, population 40. Watch diversity collapse. Then DE, same seed, same budget. Compare convergence curves.
3. Rosenbrock, 10D: PSO versus sep-CMA-ES. Feel the conditioning problem.
4. AI Author panel: load the built-in self-adaptive PSO example, run it on Rastrigin, export the history.
5. Then describe your own variant and let Glimmer draft it. Review like a supervisor, because you are one.

---

## Slide 7: Suggested first experiments

From the research summary, in order:

1. **Rotation test:** PSO vs DE vs sep-CMA-ES on rotated Rastrigin-style problems. Watch coordinate bias happen.
2. **Success-history PSO:** use AI authoring to draft SHADE-style parameter memory for inertia and acceleration. Compare against canonical PSO across seeds.
3. **Diversity accounting:** plot diversity against best fitness; find when collapse predicts stagnation.
4. **Budget honesty:** same evaluations, not same generations, across algorithms. CEC culture in one chart.
5. **LLM mutation loop:** iterate describe, generate, review, run, refine. Log which prompts produce working variants. That log is data.
6. **QD sketch:** archive best-per-region on a 2D behaviour grid. MAP-Elites in an afternoon.

---

## Slide 8: Honest limitations

- sep-CMA-ES is diagonal only. No rotation learning. Full CMA-ES is the obvious next build.
- Above 2D, the landscape is a slice through best-so-far, labelled on canvas.
- Custom algorithms pay a worker round trip per generation.
- Experiments live in browser localStorage. Export what matters.
- GitHub: public repo creation was blocked by integration permissions overnight. Code is committed locally and ready to push the moment the empty repo exists. Exact steps in the morning report.

---

## Slide 9: Where this could go

- Full CMA-ES with covariance ellipse visualisation.
- MAP-Elites archive view.
- Multi-run comparison mode with evaluation budgets and ECDF plots, COCO style.
- EoH loop: population of thoughts plus code, Glimmer as mutation, benchmark suite as evaluator, overnight runs on the Rack.
- A collaborative blog piece when there is something to show. Ad-hoc, as agreed.

Welcome back to the field, Adam. It kept your seat.
