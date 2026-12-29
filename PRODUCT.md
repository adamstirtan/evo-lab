# Evo Lab: Product

## Who it is for

Adam: software engineer, MSc in Computer Science, thesis on particle swarm
optimization. Returning to evolutionary algorithms as a research interest,
not as coursework and not as a product for strangers. The interface can
assume fluency: inertia weights, crossover rates, and sigma need no tutorial,
but they do need to be fast to change and easy to compare.

## The job

Operate a research instrument:

1. Run a simulation and watch the population move on the fitness landscape.
2. Compare algorithms (PSO, GA, DE, sep-CMA-ES) on classic benchmarks under
   the same seed, population, and dimensions.
3. Author a variant: describe it, have a local model draft the code, review
   the code by eye, then load it into the sandbox. Nothing AI-written runs
   unreviewed. That review step is a feature, not friction.
4. Save, export, and reload experiments so a result can be reproduced.

## Principles

- **The landscape is the hero.** It gets the center and the most space.
  Controls serve it from the left; readouts and authoring serve it from the
  right. Nothing decorative competes with the population moving.
- **One primary action.** Run. Everything else is quieter, in proportion to
  how often it is used during a session.
- **Numbers are the interface.** Best fitness, mean, diversity, iteration:
  tabular figures, stable widths, no jitter while a run is live.
- **Reproducibility over convenience.** Seed is always visible and editable.
  A run you cannot repeat is an anecdote.
- **Review before execution.** Generated code is shown, editable, and inert
  until explicitly loaded. The UI must never blur that line.
- **Local and self-hosted.** Runs on Adam's own hardware, talks to his own
  Ollama. No accounts, no analytics, no third-party calls.

## Non-goals

- Not a teaching tool for beginners; no onboarding tour, no explainers.
- Not a dashboard: no KPI cards, no vanity metrics, no activity feed.
- Not a marketing surface: no hero copy, no calls to action beyond Run.
