import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { createRandom } from './layouts';

/** One box of a plant, measured in cubes of the landscape. */
interface Part {
  width: number;
  height: number;
  bottom: number;
  color: Color;
  x?: number;
  z?: number;
}

const part = (
  width: number,
  height: number,
  bottom: number,
  color: string,
  x = 0,
  z = 0
): Part => ({ width, height, bottom, color: new Color(color), x, z });

/** Every plant has the same number of parts, listed from the ground up. */
const PARTS = 4;

const PINE = [
  part(0.18, 0.5, 0, '#3a302b'),
  part(0.8, 0.55, 0.4, '#285840'),
  part(0.54, 0.55, 0.9, '#336c4e'),
  part(0.27, 0.55, 1.4, '#438460'),
];
const LEAFY = [
  part(0.16, 0.8, 0, '#43372f'),
  part(0.74, 0.4, 0.6, '#3c6a35'),
  part(1, 0.5, 0.85, '#487c3e'),
  part(0.62, 0.3, 1.35, '#5b944a'),
];
const BUSH = [
  part(0.5, 0.36, 0, '#2f6238', -0.14, 0.1),
  part(0.42, 0.28, 0, '#3c7740', 0.22, 0.2),
  part(0.36, 0.42, 0, '#356c3a', 0.14, -0.2),
  part(0.26, 0.16, 0.36, '#4d8d4a', -0.12, 0.08),
];
const FLOWERS = [
  part(0.4, 0.2, 0, '#35703c', -0.12, 0.08),
  part(0.28, 0.14, 0, '#437f45', 0.24, -0.12),
  part(0.1, 0.12, 0.2, '#eef3f7', -0.18, 0.14),
  part(0.1, 0.12, 0.14, '#ffd27a', 0.24, -0.1),
];
const REEDS = [
  part(0.07, 0.85, 0, '#5c7f45', -0.24, 0.12),
  part(0.07, 0.6, 0, '#6b8f4e', 0.02, 0.28),
  part(0.07, 1, 0, '#54763f', 0.16, -0.06),
  part(0.07, 0.7, 0, '#6b8f4e', 0.32, 0.18),
];

interface Plant {
  /** The cube it stands on. */
  cube: number;
  x: number;
  z: number;
  size: number;
  parts: Part[];
  ground: Ground;
  /** Only grows for the finale. */
  isLate: boolean;
  isShown: boolean;
}

interface Place {
  cube: number;
  x: number;
  z: number;
  /** The cube travels, so nothing can grow on it before the finale. */
  isActor: boolean;
}

/** How well a cube suits each kind of plant right now, from 0 to 1. */
export interface Soil {
  slope: Float32Array;
  meadow: Float32Array;
  shore: Float32Array;
}
type Ground = keyof Soil;

/** Trees, bushes and reeds made of cubes that grow out of the landscape. */
export class Plants {
  mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private plants: Plant[];
  /** Drawn once at the start, or the first plant would halt the page. */
  private isWarm = false;
  private position = new Vector3();
  private scale = new Vector3();
  private rotation = new Quaternion();
  private matrix = new Matrix4();

  constructor(places: Place[]) {
    this.plants = this.sow(places);
    this.mesh = new InstancedMesh(
      new BoxGeometry(1, 1, 1),
      new MeshStandardMaterial({ roughness: 0.95 }),
      this.plants.length * PARTS
    );
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.matrix.makeScale(0, 0, 0);
    this.plants.forEach(({ parts }, i) =>
      parts.forEach(({ color }, j) => {
        this.mesh.setColorAt(i * PARTS + j, color);
        this.mesh.setMatrixAt(i * PARTS + j, this.matrix);
      })
    );
  }

  private sow(places: Place[]): Plant[] {
    const random = createRandom(11);
    return places.flatMap(({ isActor, ...place }) => {
      const { x, z } = place;
      const grove = Math.sin(x * 0.55 + 1) + Math.cos(z * 0.45 + x * 0.12);
      const chance = 0.1 + Math.max(grove, 0) * 0.16;
      const [pick, size, kind] = [random(), random(), random()];
      const plants: Plant[] = [];
      const add = (parts: Part[], ground: Ground, isLate: boolean) =>
        plants.push({
          ...place,
          size: 0.8 + size * 0.6,
          parts,
          ground,
          isLate: isLate || isActor,
          isShown: false,
        });

      if (pick < chance) add(PINE, 'slope', false);
      else if (pick < chance + 0.16)
        add(kind < 0.45 ? LEAFY : PINE, 'slope', true);
      else if (pick < chance + 0.24) add(BUSH, 'meadow', false);
      else if (pick < chance + 0.48)
        add(kind < 0.25 ? FLOWERS : BUSH, 'meadow', true);
      if (kind > 0.45) add(REEDS, 'shore', true);
      return plants;
    });
  }

  /** `tops` and `soil` hold a value for every cube of the landscape. */
  update(time: number, tops: Float32Array, soil: Soil, finale: number) {
    let isVisible = !this.isWarm;
    this.isWarm = true;
    this.plants.forEach((plant, i) => {
      const { cube, x, z, size, parts, ground, isLate } = plant;
      const grown =
        soil[ground][cube] *
        size *
        (isLate ? finale * 1.25 : 1 + finale * 0.25);
      const isShown = grown > 0.01;
      if (isShown) isVisible = true;
      // Hidden before and still hidden, most plants most of the time.
      if (!isShown && !plant.isShown) return;
      plant.isShown = isShown;

      // Wind passes over the slopes and only bends the tips.
      const wind = Math.sin(time * 0.9 + x * 0.3 + z * 0.2) * 0.035;
      parts.forEach((box, j) => {
        const middle = box.bottom + box.height / 2;
        this.position.set(
          x + ((box.x ?? 0) + wind * middle * middle) * grown,
          tops[cube] + middle * grown,
          z + (box.z ?? 0) * grown
        );
        this.scale
          .set(box.width, box.height, box.width)
          .multiplyScalar(isShown ? grown : 0);
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.mesh.setMatrixAt(i * PARTS + j, this.matrix);
      });
    });
    if (isVisible || this.mesh.visible) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    this.mesh.visible = isVisible;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
