// Ollama client for AI-assisted algorithm authoring.
// Base URL is configurable: a direct LAN address such as
// http://192.168.0.200:11434, or a same-origin proxy path such as /ollama
// when the deployment provides one (the bundled nginx config does).

export interface OllamaSettings {
  baseUrl: string;
  model: string;
}

export const DEFAULT_OLLAMA: OllamaSettings = {
  baseUrl: 'http://192.168.0.200:11434',
  model: 'muse-glimmer-1.5:30b',
};

const STORAGE_KEY = 'evo-lab.ollama';

export function loadOllamaSettings(): OllamaSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OllamaSettings>;
      return {
        baseUrl: parsed.baseUrl || DEFAULT_OLLAMA.baseUrl,
        model: parsed.model || DEFAULT_OLLAMA.model,
      };
    }
  } catch {
    // Corrupt storage falls back to defaults.
  }
  return { ...DEFAULT_OLLAMA };
}

export function saveOllamaSettings(settings: OllamaSettings): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

function endpoint(settings: OllamaSettings, path: string): string {
  return settings.baseUrl.replace(/\/+$/, '') + path;
}

export async function testOllamaConnection(
  settings: OllamaSettings,
): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch(endpoint(settings, '/api/tags'), {
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    throw new Error(unreachableMessage(settings, err));
  }
  if (!response.ok) {
    throw new Error(`Ollama responded ${response.status} ${response.statusText}.`);
  }
  const data = (await response.json()) as {
    models?: Array<{ name: string }>;
  };
  return (data.models ?? []).map((m) => m.name);
}

function unreachableMessage(settings: OllamaSettings, err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err);
  return (
    `Could not reach Ollama at ${settings.baseUrl} (${detail}). ` +
    'Check that Ollama is running and reachable from this browser. ' +
    'If the app is served from a different origin than Ollama, Ollama also ' +
    'needs OLLAMA_ORIGINS set to allow this origin, or use the same-origin ' +
    '/ollama proxy path as the base URL. See README.md.'
  );
}

export function buildAuthoringPrompt(
  description: string,
  context: { benchmark: string; dimensions: number; populationSize: number },
): { system: string; user: string } {
  const system = [
    'You write evolutionary optimization algorithms in plain JavaScript.',
    'Output ONLY JavaScript code. No markdown fences, no explanation before or after.',
    'No imports, no require, no network, no DOM. Plain JavaScript only.',
    '',
    'The code MUST define exactly this function:',
    'function step(population, fitness, bounds, rng, iteration) { ... }',
    '',
    'Contract:',
    '- population: number[][], the current points, shape [popSize][dimensions].',
    '- fitness: number[], fitness of each point. Lower is better. Minimization.',
    '- bounds: { min, max, lower: number[], upper: number[] }. Keep points inside bounds.',
    '- rng: function returning a number in [0, 1). Use rng() for ALL randomness. Never use Math.random.',
    '- iteration: number, 1 on the first call, increasing by 1 each generation.',
    '- Return the next population as number[][] with the exact same shape.',
    '- Top-level variables persist between step calls for one run, so stateful',
    '  algorithms can keep velocities or personal bests in top-level variables.',
    '  Initialize that state lazily on the first call (check for null).',
    '- The algorithm must work for any population size and any dimension count.',
    '- Keep the code under 120 lines. Add brief comments explaining the idea.',
    '',
    `Context: it will run on the ${context.benchmark} benchmark with ` +
      `${context.dimensions} dimensions and population size ${context.populationSize}, ` +
      'but it should not hard-code those values.',
  ].join('\n');
  return { system, user: `Write this algorithm: ${description}` };
}

export function extractCode(text: string): string {
  const fence = text.match(/```(?:javascript|js)?\s*\n([\s\S]*?)```/);
  const code = (fence ? fence[1] : text).trim();
  if (!code.includes('function step')) {
    throw new Error(
      'The model reply did not contain a step function. Try again or rephrase the description.',
    );
  }
  return code;
}

export async function generateAlgorithmCode(
  settings: OllamaSettings,
  description: string,
  context: { benchmark: string; dimensions: number; populationSize: number },
): Promise<string> {
  const { system, user } = buildAuthoringPrompt(description, context);
  let response: Response;
  try {
    response = await fetch(endpoint(settings, '/api/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: settings.model,
        stream: false,
        // Glimmer is a thinking model; without this it can spend minutes
        // thinking and return empty content. Generous token budget because
        // some thinking trace still eats into it.
        think: false,
        options: { num_predict: 4096 },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(600000),
    });
  } catch (err) {
    throw new Error(unreachableMessage(settings, err));
  }
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Ollama responded ${response.status} ${response.statusText}. ${body.slice(0, 300)}`,
    );
  }
  const data = (await response.json()) as {
    message?: { content?: string };
    response?: string;
  };
  const text = data.message?.content ?? data.response ?? '';
  if (!text) throw new Error('Ollama returned an empty reply.');
  return extractCode(text);
}
