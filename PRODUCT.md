# Evo Lab: Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Adam: software engineer, MSc in Computer Science, thesis on particle swarm
optimization. Returning to evolutionary algorithms as a research interest,
not as coursework and not as a product for strangers. The interface can
assume fluency: inertia weights, crossover rates, and sigma need no tutorial,
but they do need to be fast to change and easy to compare.

## Product Purpose

Evo Lab is a personal research instrument for observing, comparing, and
extending evolutionary algorithms. A successful experiment can be inspected
as it runs and reproduced later.

## Positioning

Built-in and custom algorithms share the same benchmark landscapes and
readouts. A local model can draft a variant, but the researcher decides
what runs after reviewing the editable code.

## Operating Context

Operate a research instrument:

1. Run a simulation and watch the population move on the fitness landscape.
2. Compare algorithms (PSO, GA, DE, sep-CMA-ES) on classic benchmarks under
   the same seed, population, and dimensions.
3. Author a variant: describe it, have a local model draft the code, review
   the code by eye, then load it into the sandbox. Nothing AI-written runs
   unreviewed. That review step is a feature, not friction.
4. Save, export, and reload experiments so a result can be reproduced.

## Capabilities and Constraints

- Runs on Adam's own hardware and talks to his own Ollama. No accounts,
  analytics, or third-party calls.
- Experiments are stored in the browser and can be exported and reloaded.
- Custom algorithms run in a sandboxed Web Worker only after explicit
  review and loading. Editing the code invalidates the loaded version.

## Evidence on Hand

The runnable app includes seven benchmark functions (`src/benchmarks.ts`)
and an offline self-adaptive PSO example that demonstrates the custom
algorithm workflow without Ollama. `README.md` documents the workflows
and reproducibility controls.

## Product Principles

- **Make the search observable.** Watching the population move is central
  to understanding what an algorithm does.
- **Keep running experiments easy.** Run is the primary action. Best
  fitness, mean, diversity, and iteration are the essential live readouts.
- **Reproducibility over convenience.** Seed is always visible and editable.
  A run you cannot repeat is an anecdote.
- **Review before execution.** Generated code is shown, editable, and inert
  until explicitly loaded. The UI must never blur that line.
- **Keep research local.** Experiments and model-assisted authoring stay
  under the researcher's control.

## Non-goals

- Not a teaching tool for beginners; no onboarding tour, no explainers.
- Not a dashboard: no KPI cards, no vanity metrics, no activity feed.
- Not a marketing surface: no hero copy, no calls to action beyond Run.
