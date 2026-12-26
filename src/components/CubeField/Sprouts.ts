import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { clamp01, createRandom, smooth } from './layouts';

/** Plants that can be alive at the same time. */
const PLANTS = 170;
/** Boxes of one plant, simple ones leave some of them out. */
const BOXES = 40;
const SHAPES = 14;
/** Roughly the height of the tallest shape. */
const TALLEST = 1.4;
/** How far the light of the cursor reaches, in cubes. */
const REACH = 3.2;
const GROW_SECONDS = 0.9;
const WITHER_SECONDS = 4.5;

/** From the ground to the tips, made of the same stuff as the slabs. */
const PALE = ['#2a3550', '#8fa3c8', '#f4f8fc'].map((color) => new Color(color));
const PETAL = new Color('#ffffff');

interface Box {
  /** Three axes including the size, then the position. */
  values: number[];
  /** Position between the ground (0) and the tip (1). */
  order: number;
  isPetal: boolean;
}

interface Plant {
  cube: number;
  life: number;
  shape: Box[];
}

/** Something that lets plants grow around it. */
export interface Warmth {
  x: number;
  z: number;
}

interface UpdateOptions {
  time: number;
  delta: number;
  warmth: Warmth[];
  /** Upper side of every cube of the landscape. */
  tops: Float32Array;
  /** 0..1, lets everything shrink while the cubes are busy elsewhere. */
  strength: number;
  canGrow: (cube: number) => boolean;
  /** Free height above a cube, plants stay below it. */
  headroom: (cube: number) => number;
}

/**
 * Small plants that follow the light of the cursor. The longer it stays, the
 * taller they get, and without it they wither again.
 */
export class Sprouts {
  mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private slots: (Plant | null)[] = new Array(PLANTS).fill(null);
  private slotOf = new Map<number, number>();
  private shapes: Box[][] = [];
  private looks: { shape: number; x: number; z: number; size: number }[];
  private color = new Color();
  /** Drawn once at the start, or the first plant would halt the page. */
  private isWarm = false;

  constructor(
    private gridX: Float32Array,
    private gridZ: Float32Array
  ) {
    const random = createRandom(17);
    for (let i = 0; i < SHAPES; i++) this.shapes.push(createShape(i, random));
    this.looks = Array.from(gridX, () => ({
      shape: Math.floor(random() * SHAPES),
      x: (random() - 0.5) * 0.6,
      z: (random() - 0.5) * 0.6,
      size: 0.65 + random() * 0.65,
    }));

    this.mesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshStandardMaterial({ roughness: 0.8 }),
      PLANTS * BOXES
    );
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceMatrix.array.fill(0);
    this.mesh.setColorAt(0, PETAL);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
  }

  update(options: UpdateOptions) {
    const { time, delta, warmth, tops, strength, canGrow, headroom } = options;
    const { gridX, gridZ, looks, slots } = this;

    if (strength > 0) {
      for (let cube = 0; cube < gridX.length; cube++) {
        const heat = this.heatAt(gridX[cube], gridZ[cube], warmth);
        if (heat < 0.05 || !canGrow(cube)) continue;
        const plant = this.find(cube);
        // Further out they stay small.
        if (plant && plant.life < heat) {
          plant.life = Math.min(
            plant.life + delta * (1 / GROW_SECONDS + 1 / WITHER_SECONDS),
            heat + delta
          );
        }
      }
    }

    const target = this.mesh.instanceMatrix.array;
    let isVisible = !this.isWarm;
    this.isWarm = true;
    slots.forEach((plant, slot) => {
      if (!plant) return;
      const first = slot * BOXES * 16;
      plant.life = clamp01(plant.life - delta / WITHER_SECONDS);
      if (plant.life === 0 || strength === 0) {
        target.fill(0, first, first + BOXES * 16);
        this.slotOf.delete(plant.cube);
        slots[slot] = null;
        return;
      }
      isVisible = true;

      const { x, z, size } = looks[plant.cube];
      const rootX = gridX[plant.cube] + x;
      const rootZ = gridZ[plant.cube] + z;
      const full = size * strength * (0.35 + smooth(plant.life) * 0.65);
      const grown = Math.min(full, headroom(plant.cube) / TALLEST);
      const wind = Math.sin(time * 1.4 + rootX * 0.6 + rootZ * 0.4) * 0.05;
      plant.shape.forEach(({ values, order }, i) => {
        const to = first + i * 16;
        // Unfolds from the ground up.
        const open = grown * smooth(plant.life * 2.2 - order * 1.2);
        for (let column = 0; column < 3; column++) {
          for (let row = 0; row < 3; row++) {
            target[to + column * 4 + row] = values[column * 3 + row] * open;
          }
        }
        const tall = values[10];
        target[to + 12] = rootX + (values[9] + wind * tall * tall) * grown;
        target[to + 13] = tops[plant.cube] - 0.02 + tall * grown;
        target[to + 14] = rootZ + values[11] * grown;
        target[to + 15] = 1;
      });
    });
    if (isVisible || this.mesh.visible) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    this.mesh.visible = isVisible;
  }

  private heatAt(x: number, z: number, warmth: Warmth[]) {
    let heat = 0;
    for (const source of warmth) {
      const distance = Math.hypot(x - source.x, z - source.z);
      heat = Math.max(heat, 1 - distance / REACH);
    }
    return smooth(heat * 1.3);
  }

  /** The plant on this cube, or a new one while there is room. */
  private find(cube: number) {
    const known = this.slotOf.get(cube);
    if (known !== undefined) return this.slots[known];
    const slot = this.slots.indexOf(null);
    if (slot < 0) return null;

    const plant = { cube, life: 0, shape: this.shapes[this.looks[cube].shape] };
    this.slots[slot] = plant;
    this.slotOf.set(cube, slot);
    plant.shape.forEach(({ order, isPetal }, i) => {
      const { color } = this;
      if (isPetal) color.copy(PETAL);
      else {
        const [from, to] = order < 0.5 ? [0, 1] : [1, 2];
        const t = (order * 2) % 1;
        color.copy(PALE[from]).lerp(PALE[to], t);
      }
      this.mesh.setColorAt(slot * BOXES + i, color);
    });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return plant;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/** Mostly grass, some small ferns and now and then a flower. */
function createShape(index: number, random: () => number) {
  const boxes: Box[] = [];
  const turn = random() * Math.PI * 2;
  if (index % 7 === 0) {
    const tall = 0.95 + random() * 0.3;
    addBlade(boxes, { turn, pitch: 1.5, droop: 0, length: tall, width: 0.045 });
    for (let i = 0; i < 3; i++) {
      addBlade(boxes, {
        turn: turn + i * 2.1,
        pitch: 1.1,
        droop: 0.3,
        length: 0.5,
        width: 0.08,
      });
    }
    for (let i = 0; i < 5; i++) {
      addBlade(boxes, {
        y: tall,
        turn: (i / 5) * Math.PI * 2,
        pitch: 0.75,
        droop: 0.6,
        length: 0.2,
        width: 0.1,
        segments: 2,
        isPetal: true,
      });
    }
    return boxes;
  }
  const isFern = index % 3 === 0;
  for (let i = 0; i < 8; i++) {
    addBlade(boxes, {
      turn: turn + i * 2.4,
      pitch: isFern ? 1.2 : 1.5 - random() * 0.25,
      droop: isFern ? 0.32 : 0.06 + random() * 0.16,
      length: isFern ? 0.8 + random() * 0.3 : 0.6 + random() * 0.75,
      width: isFern ? 0.12 : 0.05,
      segments: 5,
    });
  }
  return boxes;
}

interface Blade {
  y?: number;
  /** Direction on the ground and angle above it. */
  turn: number;
  pitch: number;
  /** How much the angle sinks from one segment to the next. */
  droop: number;
  length: number;
  width: number;
  segments?: number;
  isPetal?: boolean;
}

/** A leaf made of several boxes that bends down towards its tip. */
function addBlade(boxes: Box[], blade: Blade) {
  const { turn, droop, length, width, segments = 4, isPetal = false } = blade;
  let { pitch } = blade;
  const place = new Vector3(0, blade.y ?? 0, 0);
  const across = new Vector3(-Math.sin(turn), 0, Math.cos(turn));
  const along = new Vector3();
  const out = new Vector3();
  const matrix = new Matrix4();
  const part = length / segments;
  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    along.set(
      Math.cos(turn) * Math.cos(pitch),
      Math.sin(pitch),
      Math.sin(turn) * Math.cos(pitch)
    );
    out.crossVectors(across, along);
    // Narrow at both ends.
    const wide = width * Math.sin(Math.PI * (0.2 + t * 0.7));
    matrix
      .makeBasis(across, along, out)
      .scale(new Vector3(wide, part * 1.1, 0.025));
    const { elements: e } = matrix;
    const middle = place.clone().addScaledVector(along, part / 2);
    boxes.push({
      values: [
        ...[e[0], e[1], e[2]],
        ...[e[4], e[5], e[6]],
        ...[e[8], e[9], e[10]],
        ...middle.toArray(),
      ],
      order: isPetal ? 0.9 : t,
      isPetal,
    });
    place.addScaledVector(along, part);
    pitch -= droop;
  }
}
