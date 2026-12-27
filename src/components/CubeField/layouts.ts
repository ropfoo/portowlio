import { OWL_PATH, OWL_VIEWBOX } from '../icons/Owl/owlShape';

export const TERRAIN = { cols: 68, rows: 42, nearZ: 11 };
export const WALL = { cols: 40, rows: 25 };

const OWL_COLS = 46;
/** Pupil centres in the logo's own coordinates. */
const PUPILS = [
  { x: 57.5, y: 57.3 },
  { x: 131.3, y: 57.3 },
];

export interface OwlCell {
  /** Centre of the cell in cells, relative to the middle of the owl. */
  x: number;
  y: number;
  /** How far the cube sticks out, in cells. */
  depth: number;
  /** Pupils glow, follow the cursor and blink. */
  isPupil: boolean;
  /** Vertical distance from the pupil centre, in cells. */
  pupilY: number;
}

export function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

export function smooth(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/** Small deterministic random generator, so every visit gets the same landscape. */
export function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const top = hash(ix, iy) * (1 - fx) + hash(ix + 1, iy) * fx;
  const bottom = hash(ix, iy + 1) * (1 - fx) + hash(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

/** Roughly 0..1, long hills that flow into each other. */
export function ridge(x: number, z: number) {
  const base = valueNoise(x * 0.11 + 7.3, z * 0.11 + 2.1);
  const detail = valueNoise(x * 0.31 + 1.7, z * 0.31 + 9.2);
  const block = hash(x, z);
  return Math.pow(base, 1.6) * 0.86 + detail * 0.16 + block * 0.035;
}

/** Turns the owl logo into cells by rasterising it on a tiny canvas. */
export function sampleOwl(): OwlCell[] {
  const cell = OWL_VIEWBOX.width / OWL_COLS;
  const rows = Math.ceil(OWL_VIEWBOX.height / cell);
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return [];

  const path = new Path2D(OWL_PATH);
  const isInside = (col: number, row: number) =>
    context.isPointInPath(path, (col + 0.5) * cell, (row + 0.5) * cell);

  const cells: OwlCell[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < OWL_COLS; col++) {
      if (!isInside(col, row)) continue;

      const px = (col + 0.5) * cell;
      const py = (row + 0.5) * cell;
      const pupil = PUPILS.find(
        ({ x, y }) => Math.abs(px - x) < 11 && Math.abs(py - y) < 17
      );

      // The further from the outline, the more the cube sticks out.
      let inset = 1;
      while (
        inset < 6 &&
        isInside(col - inset, row) &&
        isInside(col + inset, row) &&
        isInside(col, row - inset) &&
        isInside(col, row + inset)
      ) {
        inset++;
      }

      cells.push({
        x: col + 0.5 - OWL_COLS / 2,
        y: rows / 2 - row - 0.5,
        depth: pupil ? 3 : 1 + inset * 0.7,
        isPupil: !!pupil,
        pupilY: pupil ? (pupil.y - py) / cell : 0,
      });
    }
  }
  return cells;
}

export const OWL_SIZE = {
  cols: OWL_COLS,
  rows: Math.ceil(OWL_VIEWBOX.height / (OWL_VIEWBOX.width / OWL_COLS)),
};
