// Ollama client for AI-assisted algorithm authoring.
// Base URL is configurable. When the app is served over http(s), the
// default is the same-origin /ollama proxy path provided by the bundled
// nginx config (and by the Vite dev/preview proxy). That avoids browser
// CORS entirely: a direct cross-origin call to Ollama on another port is
// blocked unless Ollama is started with OLLAMA_ORIGINS allowing the app
// origin. A direct address such as http://192.168.0.200:11434 can still
// be entered in settings if that is really what you want.

export interface OllamaSettings {
  baseUrl: string;
  model: string;
}

// The pre-fix default. Browsers that saved settings before the proxy
// became the default may still hold this exact value in localStorage,
// where CORS blocks it. It is migrated once, on first load after the fix.
export const LEGACY_DEFAULT_OLLAMA_BASE_URL = 'http://192.168.0.200:11434';

export function defaultOllamaBaseUrl(
  protocol: string =
    typeof location !== 'undefined' ? location.protocol : '',
): string {
  return protocol === 'http:' || protocol === 'https:'
    ? '/ollama'
    : LEGACY_DEFAULT_OLLAMA_BASE_URL;
}

export const DEFAULT_OLLAMA: OllamaSettings = {
  baseUrl: '/ollama',
  model: 'muse-glimmer-1.5:30b',
};

const STORAGE_KEY = 'evo-lab.ollama';
// Version 2 marks settings saved after the /ollama default landed, so an
// explicitly re-entered legacy URL is respected instead of re-migrated.
const STORAGE_VERSION = 2;

interface StoredOllamaSettings extends Partial<OllamaSettings> {
  version?: number;
}

export function resolveOllamaSettings(
  stored: StoredOllamaSettings | null | undefined,
  protocol?: string,
): { settings: OllamaSettings; migrated: boolean } {
  const fallbackBaseUrl = defaultOllamaBaseUrl(protocol);
  const storedBaseUrl = stored?.baseUrl?.trim().replace(/\/+$/, '');
  const isLegacyDefault = storedBaseUrl === LEGACY_DEFAULT_OLLAMA_BASE_URL;
  const migrated =
    isLegacyDefault &&
    (stored?.version ?? 1) < STORAGE_VERSION &&
    fallbackBaseUrl === '/ollama';
  return {
    settings: {
      baseUrl: migrated
        ? '/ollama'
        : storedBaseUrl || fallbackBaseUrl,
      model: stored?.model?.trim() || DEFAULT_OLLAMA.model,
    },
    migrated,
  };
}

export function loadOllamaSettings(): OllamaSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredOllamaSettings;
      const { settings, migrated } = resolveOllamaSettings(parsed);
      if (migrated) saveOllamaSettings(settings);
      return settings;
    }
  } catch {
    // Corrupt storage falls back to defaults.
  }
  return { baseUrl: defaultOllamaBaseUrl(), model: DEFAULT_OLLAMA.model };
}

export function saveOllamaSettings(settings: OllamaSettings): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...settings, version: STORAGE_VERSION }),
  );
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
    throw new Error(httpErrorMessage(settings, response));
  }
  const data = (await response.json()) as {
    models?: Array<{ name: string }>;
  };
  return (data.models ?? []).map((m) => m.name);
}

// Ollama answers 403 when the request Origin is not in its
// OLLAMA_ORIGINS allowlist. The bundled /ollama proxy strips Origin, so
// a 403 through the proxy means the proxy in front of the app is not
// doing that; a 403 on a direct URL means OLLAMA_ORIGINS needs the app
// origin added (or just use the /ollama default).
export function httpErrorMessage(
  settings: OllamaSettings,
  response: Pick<Response, 'status' | 'statusText'>,
): string {
  const base = `Ollama responded ${response.status} ${response.statusText}.`;
  if (response.status !== 403) return base;
  const hint = settings.baseUrl.startsWith('/')
    ? 'That usually means Ollama rejected the request Origin. The ' +
      'bundled proxy strips Origin, so check the proxy config in front ' +
      'of the app (see README.md), or add this origin to OLLAMA_ORIGINS.'
    : 'That usually means Ollama rejected this origin. Add it to ' +
      'OLLAMA_ORIGINS on Ollama, or use the same-origin /ollama proxy ' +
      'path (the default) instead. See README.md.';
  return `${base} ${hint}`;
}

function unreachableMessage(settings: OllamaSettings, err: unknown): string {
  const detail = err instanceof Error ? err.message : String(err);
  const hint = settings.baseUrl.startsWith('/')
    ? 'Check that Ollama is running and that the server proxy for ' +
      `${settings.baseUrl} points at it. See README.md.`
    : 'Check that Ollama is running and reachable from this browser. ' +
      'A direct cross-origin URL also needs OLLAMA_ORIGINS set on Ollama ' +
      'to allow this origin; the same-origin /ollama proxy path (the ' +
      'default) avoids that. See README.md.';
  return `Could not reach Ollama at ${settings.baseUrl} (${detail}). ${hint}`;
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
      `${httpErrorMessage(settings, response)} ${body.slice(0, 300)}`.trim(),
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
