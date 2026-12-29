// Canvas rendering: benchmark landscape (heatmap plus contours), population
// with trails, best marker, and the convergence chart. DPR aware.

import type { Benchmark } from './benchmarks';
import type { HistoryPoint } from './types';

type Rgb = [number, number, number];
type TrailPoint = [number, number, number];
export type Trails = TrailPoint[][];

// Low fitness glows amber, mid slopes run teal, high ground sinks to indigo.
const COLOR_STOPS: Array<{ t: number; rgb: Rgb }> = [
  { t: 0, rgb: [251, 191, 36] },
  { t: 0.18, rgb: [45, 212, 191] },
  { t: 0.45, rgb: [56, 89, 199] },
  { t: 0.75, rgb: [30, 27, 75] },
  { t: 1, rgb: [10, 13, 36] },
];

function colorAt(t: number): Rgb {
  const clamped = Math.max(0, Math.min(1, t));
  for (let i = 1; i < COLOR_STOPS.length; i++) {
    if (clamped <= COLOR_STOPS[i].t) {
      const a = COLOR_STOPS[i - 1];
      const b = COLOR_STOPS[i];
      const f = (clamped - a.t) / (b.t - a.t || 1);
      return [
        Math.round(a.rgb[0] + f * (b.rgb[0] - a.rgb[0])),
        Math.round(a.rgb[1] + f * (b.rgb[1] - a.rgb[1])),
        Math.round(a.rgb[2] + f * (b.rgb[2] - a.rgb[2])),
      ];
    }
  }
  return COLOR_STOPS[COLOR_STOPS.length - 1].rgb;
}

export function fitCanvas(canvas: HTMLCanvasElement): {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
} {
  const dpr = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const targetW = Math.max(1, Math.round(width * dpr));
  const targetH = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width, height };
}

const GRID = 190;

export class Landscape {
  private bench: Benchmark;
  private dimensions: number;
  private fixed: number[]; // values for dims 3+ (best-so-far, or 0 at start)
  private grid = new Float64Array(GRID * GRID);
  private minLog = 0;
  private maxLog = 1;
  private heatmap: HTMLCanvasElement | null = null;
  private dirty = true;

  constructor(bench: Benchmark, dimensions: number, fixed: number[]) {
    this.bench = bench;
    this.dimensions = dimensions;
    this.fixed = fixed;
  }

  setFixed(fixed: number[]): void {
    // Only recompute when the slice actually moved.
    let moved = fixed.length !== this.fixed.length;
    if (!moved) {
      const range = this.bench.upper - this.bench.lower;
      for (let i = 2; i < fixed.length; i++) {
        if (Math.abs(fixed[i] - this.fixed[i]) > range * 0.01) moved = true;
      }
    }
    if (moved) {
      this.fixed = [...fixed];
      this.dirty = true;
    }
  }

  private compute(): void {
    const { lower, upper } = this.bench;
    const point = new Array(this.dimensions).fill(0);
    for (let i = 2; i < this.dimensions; i++) point[i] = this.fixed[i] ?? 0;
    let min = Infinity;
    let max = -Infinity;
    for (let iy = 0; iy < GRID; iy++) {
      const y = upper - (iy / (GRID - 1)) * (upper - lower);
      point[1] = this.dimensions > 1 ? y : 0;
      for (let ix = 0; ix < GRID; ix++) {
        const x = lower + (ix / (GRID - 1)) * (upper - lower);
        point[0] = x;
        const value = Math.log10(Math.max(this.bench.fn(point), 1e-16));
        this.grid[iy * GRID + ix] = value;
        if (value < min) min = value;
        if (value > max) max = value;
      }
    }
    this.minLog = min;
    this.maxLog = max === min ? min + 1 : max;

    const off = document.createElement('canvas');
    off.width = GRID;
    off.height = GRID;
    const ctx = off.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(GRID, GRID);
    for (let i = 0; i < GRID * GRID; i++) {
      const t = (this.grid[i] - min) / (this.maxLog - min);
      const [r, g, b] = colorAt(Math.pow(t, 0.72));
      image.data[i * 4] = r;
      image.data[i * 4 + 1] = g;
      image.data[i * 4 + 2] = b;
      image.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    this.heatmap = off;
    this.dirty = false;
  }

  draw(
    canvas: HTMLCanvasElement,
    pop: number[][],
    trails: Trails,
    best: number[] | null,
  ): void {
    if (this.dirty) this.compute();
    const { ctx, width, height } = fitCanvas(canvas);
    ctx.fillStyle = '#070a1c';
    ctx.fillRect(0, 0, width, height);

    const side = Math.min(width, height);
    const ox = (width - side) / 2;
    const oy = (height - side) / 2;
    const { lower, upper } = this.bench;
    const toPx = (x: number, y: number): [number, number] => [
      ox + ((x - lower) / (upper - lower)) * side,
      oy + (1 - (y - lower) / (upper - lower)) * side,
    ];

    if (this.heatmap) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.heatmap, ox, oy, side, side);
    }
    this.drawContours(ctx, ox, oy, side);

    // Trails.
    ctx.lineWidth = 1;
    for (const trail of trails) {
      if (trail.length < 2) continue;
      ctx.beginPath();
      trail.forEach(([x, y], i) => {
        const [px, py] = toPx(x, y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
      ctx.stroke();
    }

    // Population.
    for (const point of pop) {
      const [px, py] = toPx(point[0], point[1] ?? 0);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(240, 253, 250, 0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(13, 148, 136, 0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Known optimum (first two dims).
    const optimum = this.bench.optimum(Math.max(2, this.dimensions));
    const [optX, optY] = toPx(optimum[0], optimum[1]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(optX - 6, optY);
    ctx.lineTo(optX + 6, optY);
    ctx.moveTo(optX, optY - 6);
    ctx.lineTo(optX, optY + 6);
    ctx.stroke();

    // Best-so-far marker: amber diamond in a ring.
    if (best && best.length >= 1) {
      const [bx, by] = toPx(best[0], best[1] ?? 0);
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx, by - 6);
      ctx.lineTo(bx + 5, by);
      ctx.lineTo(bx, by + 6);
      ctx.lineTo(bx - 5, by);
      ctx.closePath();
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    }

    // Corner bound labels.
    ctx.fillStyle = 'rgba(226, 232, 255, 0.72)';
    ctx.font = getComputedStyle(canvas).font;
    ctx.textAlign = 'left';
    ctx.fillText(formatBound(lower), ox + 8, oy + side - 8);
    ctx.textAlign = 'right';
    ctx.fillText(formatBound(upper), ox + side - 8, oy + side - 8);
    ctx.fillText(formatBound(upper), ox + side - 8, oy + 16);
    ctx.textAlign = 'left';
    ctx.fillText('x1', ox + side / 2, oy + side - 8);
    ctx.fillText('x2', ox + 8, oy + 16);
  }

  private drawContours(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    side: number,
  ): void {
    const levels = 11;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.lineWidth = 1;
    const step = side / (GRID - 1);
    for (let l = 1; l <= levels; l++) {
      const level = this.minLog + (l / (levels + 1)) * (this.maxLog - this.minLog);
      ctx.beginPath();
      for (let iy = 0; iy < GRID - 1; iy++) {
        for (let ix = 0; ix < GRID - 1; ix++) {
          const a = this.grid[iy * GRID + ix];
          const b = this.grid[iy * GRID + ix + 1];
          const c = this.grid[(iy + 1) * GRID + ix + 1];
          const d = this.grid[(iy + 1) * GRID + ix];
          // Marching squares, linear interpolation on each edge.
          const corners: Array<[number, number, number]> = [
            [a, ix, iy],
            [b, ix + 1, iy],
            [c, ix + 1, iy + 1],
            [d, ix, iy + 1],
          ];
          const crossings: Array<[number, number]> = [];
          for (let e = 0; e < 4; e++) {
            const [v1, x1, y1] = corners[e];
            const [v2, x2, y2] = corners[(e + 1) % 4];
            if ((v1 < level && v2 >= level) || (v1 >= level && v2 < level)) {
              const f = (level - v1) / (v2 - v1 || 1);
              crossings.push([x1 + f * (x2 - x1), y1 + f * (y2 - y1)]);
            }
          }
          if (crossings.length >= 2) {
            ctx.moveTo(ox + crossings[0][0] * step, oy + crossings[0][1] * step);
            ctx.lineTo(ox + crossings[1][0] * step, oy + crossings[1][1] * step);
            if (crossings.length === 4) {
              ctx.moveTo(ox + crossings[2][0] * step, oy + crossings[2][1] * step);
              ctx.lineTo(ox + crossings[3][0] * step, oy + crossings[3][1] * step);
            }
          }
        }
      }
      ctx.stroke();
    }
  }
}

function formatBound(v: number): string {
  return Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2);
}

export interface Orbit {
  yaw: number;
  pitch: number;
}

export const DEFAULT_ORBIT: Readonly<Orbit> = { yaw: -0.62, pitch: 0.45 };

export function rotateOrbit(orbit: Orbit, yaw: number, pitch: number): Orbit {
  const limit = Math.PI / 2 - 0.05;
  return {
    yaw: (orbit.yaw + yaw) % (Math.PI * 2),
    pitch: Math.max(-limit, Math.min(limit, orbit.pitch + pitch)),
  };
}

export function createProjection(orbit: Orbit, scale: number, cx: number, cy: number) {
  const sinYaw = Math.sin(orbit.yaw), cosYaw = Math.cos(orbit.yaw);
  const sinPitch = Math.sin(orbit.pitch), cosPitch = Math.cos(orbit.pitch);
  return (x: number, y: number, z: number) => {
    const horizontal = x * cosYaw - z * sinYaw;
    const forward = x * sinYaw + z * cosYaw;
    return {
      x: cx + horizontal * scale,
      y: cy - (y * cosPitch - forward * sinPitch) * scale,
      depth: y * sinPitch + forward * cosPitch,
    };
  };
}

const BOX_CORNERS = Array.from({ length: 8 }, (_, i) => [
  i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1,
] as const);

export function drawSearchSpace(
  canvas: HTMLCanvasElement,
  bench: Benchmark,
  orbit: Orbit,
  pop: number[][],
  fitness: number[],
  trails: Trails,
  best: number[] | null,
  padding: { top: number; bottom: number },
): void {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.fillStyle = '#070a1c';
  ctx.fillRect(0, 0, width, height);

  const available = height - padding.top - padding.bottom;
  if (available <= 0 || width <= 0) return;
  const scale = Math.min(width, available) * 0.25;
  const project = createProjection(orbit, scale, width / 2, padding.top + available / 2);
  const { lower, upper } = bench;
  const normalize = (n: number) => 2 * (n - lower) / (upper - lower) - 1;
  const projectPoint = (point: number[]) =>
    project(normalize(point[0]), normalize(point[1]), normalize(point[2]));

  const corners = BOX_CORNERS.map((corner) => project(...corner));
  const edge = (a: number, b: number) => {
    ctx.moveTo(corners[a].x, corners[a].y);
    ctx.lineTo(corners[b].x, corners[b].y);
  };
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(148, 163, 255, 0.32)';
  ctx.beginPath();
  for (let i = 1; i < corners.length; i++) {
    for (const bit of [1, 2, 4]) {
      if (!(i & bit)) edge(i, i | bit);
    }
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(203, 213, 255, 0.75)';
  ctx.beginPath();
  for (const bit of [1, 2, 4]) edge(0, bit);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
  ctx.beginPath();
  for (const trail of trails) {
    if (trail.length < 2) continue;
    trail.forEach((point, i) => {
      const { x, y } = projectPoint(point);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  ctx.stroke();

  const logFitness = fitness.map((value) => Math.log10(Math.max(value, 1e-16)));
  const low = Math.min(...logFitness), high = Math.max(...logFitness);
  const points = pop.map((point, i) => ({
    ...projectPoint(point),
    t: high > low ? (logFitness[i] - low) / (high - low) : 0.5,
  })).sort((a, b) => a.depth - b.depth);
  for (const { x, y, depth, t } of points) {
    ctx.beginPath();
    ctx.arc(x, y, 3.2 + 0.55 * depth, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${45 + 125 * t}, ${212 - 34 * t}, ${191 + 45 * t})`;
    ctx.fill();
    ctx.strokeStyle = '#070a1c';
    ctx.stroke();
  }

  const optimum = projectPoint(bench.optimum(3));
  ctx.strokeStyle = '#eef1ff';
  ctx.beginPath();
  ctx.moveTo(optimum.x - 5, optimum.y);
  ctx.lineTo(optimum.x + 5, optimum.y);
  ctx.moveTo(optimum.x, optimum.y - 5);
  ctx.lineTo(optimum.x, optimum.y + 5);
  ctx.stroke();

  if (best) {
    const { x, y } = projectPoint(best);
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x - 6, y);
    ctx.closePath();
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.strokeStyle = '#070a1c';
    ctx.stroke();
  }

  ctx.font = getComputedStyle(canvas).font;
  ctx.fillStyle = '#eef1ff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  [1, 2, 4].forEach((bit, i) => {
    const { x, y } = project(...BOX_CORNERS[bit]);
    const dx = x - corners[0].x, dy = y - corners[0].y;
    const length = Math.hypot(dx, dy) || 1;
    ctx.fillText(`x${i + 1}`, x + 12 * dx / length, y + 12 * dy / length);
  });
  ctx.textBaseline = 'alphabetic';
}

export function drawConvergence(
  canvas: HTMLCanvasElement,
  history: HistoryPoint[],
  maxIterations: number,
): void {
  const { ctx, width, height } = fitCanvas(canvas);
  ctx.clearRect(0, 0, width, height);
  const type = getComputedStyle(canvas);
  ctx.font = type.font;
  const lineHeight = Math.ceil(parseFloat(type.fontSize)) + 4;
  if (history.length === 0) {
    ctx.fillStyle = 'rgba(203, 213, 255, 0.6)';
    ctx.textAlign = 'left';
    ctx.fillText('No run yet', 12, lineHeight + 4);
    return;
  }

  const logOf = (v: number) => Math.log10(Math.max(v, 1e-16));
  let maxLog = -Infinity;
  let minLog = Infinity;
  for (const h of history) {
    maxLog = Math.max(maxLog, logOf(h.mean), logOf(h.best));
    minLog = Math.min(minLog, logOf(h.best));
  }
  minLog = Math.floor(minLog);
  maxLog = Math.ceil(maxLog);
  if (maxLog - minLog < 2) maxLog = minLog + 2;
  const xMax = Math.max(maxIterations, history[history.length - 1].iteration, 1);
  const padL = Math.ceil(Math.max(ctx.measureText(`1e${minLog}`).width, ctx.measureText(`1e${maxLog}`).width)) + 10;
  const padR = 10;
  const padT = lineHeight + 6;
  const padB = lineHeight * 2 + 6;
  const plotW = Math.max(10, width - padL - padR);
  const plotH = Math.max(10, height - padT - padB);

  const x = (iteration: number) => padL + (iteration / xMax) * plotW;
  const y = (logValue: number) =>
    padT + (1 - (logValue - minLog) / (maxLog - minLog)) * plotH;

  // Keep decade labels legible when the log range is wide or text is enlarged.
  const decadeStep = Math.max(1, Math.ceil((maxLog - minLog) * lineHeight / plotH));
  ctx.textAlign = 'right';
  ctx.lineWidth = 1;
  for (let decade = minLog; decade <= maxLog; decade += decadeStep) {
    const gy = y(decade);
    ctx.strokeStyle = 'rgba(148, 163, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(padL, gy);
    ctx.lineTo(padL + plotW, gy);
    ctx.stroke();
    ctx.fillStyle = 'rgba(203, 213, 255, 0.65)';
    ctx.fillText(`1e${decade}`, padL - 5, gy + 3);
  }
  ctx.textAlign = 'center';
  ctx.fillText('0', x(0), height - 8 - lineHeight);
  ctx.fillText('iteration', padL + plotW / 2, height - 8);
  ctx.textAlign = 'right';
  ctx.fillText(String(xMax), x(xMax), height - 8 - lineHeight);

  const series = (
    pick: (h: HistoryPoint) => number,
    color: string,
    lineWidth: number,
    dash: number[],
  ) => {
    ctx.beginPath();
    history.forEach((h, i) => {
      const px = x(h.iteration);
      const py = y(logOf(pick(h)));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.stroke();
  };
  const bestColor = '#fbbf24';
  const meanColor = '#2dd4bf';
  const meanDash = [4, 3];
  series((h) => h.mean, meanColor, 1.4, meanDash);
  series((h) => h.best, bestColor, 2, []);

  ctx.textAlign = 'left';
  const key = (label: string, left: number, color: string, dash: number[]) => {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(left, lineHeight - 4);
    ctx.lineTo(left + 14, lineHeight - 4);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(label, left + 20, lineHeight);
  };
  key('best', padL, bestColor, []);
  key('mean', padL + ctx.measureText('best').width + 32, meanColor, meanDash);
  ctx.setLineDash([]);
}
