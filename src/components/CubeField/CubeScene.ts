import {
  AmbientLight,
  BoxGeometry,
  Color,
  DirectionalLight,
  DynamicDrawUsage,
  Fog,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshStandardMaterial,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { Glow } from './Glow';
import {
  clamp01,
  createRandom,
  OWL_SIZE,
  OwlCell,
  ridge,
  sampleOwl,
  smooth,
  TERRAIN,
  WALL,
} from './layouts';
import { Plants, Soil } from './Plants';
import { Slab } from './Slab';
import { Sprouts } from './Sprouts';
import { Stars } from './Stars';

const COUNT = TERRAIN.cols * TERRAIN.rows;
const WALL_COUNT = WALL.cols * WALL.rows;

/** Distance from the camera at which the owl and the wall float. */
const FORMATION_DISTANCE = 13;
/** Thickness of the resting wall in cells. */
const WALL_DEPTH = 3;
/** Size of a cube that leaves a fine gap to the next one. */
const GAP = 0.94;
const INTRO_SECONDS = 3.4;
const RIPPLE_SECONDS = 2.6;

const NIGHTOWL = new Color('#08080a');
const SNOWOWL = new Color('#eef3f7');
const JEANS = new Color('#0085ff');
/** Hangs over the lake at the end and separates the shores. */
const MIST = new Color('#0a2338');

// What the plain cubes turn into, kept dark so the text stays in front.
const WATER = new Color('#08202f');
const WATER_CREST = new Color('#2a5068');
const MOSS = new Color('#214a47');
const GRASS = new Color('#265a50');
const ROCK = new Color('#525e70');

export interface CubeSceneElements {
  /** Each of these becomes a white column in the landscape. */
  slabs: HTMLElement[];
  /** Text of the intro, no plants grow behind it. */
  intro: HTMLElement | null;
  /** The owl is fitted into this element. */
  owl: HTMLElement | null;
  /** The project wall is fitted into this element. Hidden on small screens. */
  wall: HTMLElement | null;
  /** Holds the steps the wall flips through. */
  projects: HTMLElement | null;
  steps: HTMLElement[];
  /** Sharp versions of the images, shown while the wall rests. */
  shots: HTMLElement[];
  contact: HTMLElement | null;
}

interface CubeSceneOptions {
  canvas: HTMLCanvasElement;
  images: string[];
  elements: CubeSceneElements;
  /** Renders a single calm landscape instead of animating. */
  isStatic: boolean;
}

/** Where a formation floats: its centre, its axes and the size of one cell. */
interface Frame {
  center: Vector3;
  x: Vector3;
  y: Vector3;
  z: Vector3;
  rotation: Quaternion;
  cell: number;
}

const createFrame = (): Frame => ({
  center: new Vector3(),
  x: new Vector3(),
  y: new Vector3(),
  z: new Vector3(),
  rotation: new Quaternion(),
  cell: 0,
});

/** Lets a shared progress reach every cube at a slightly different time. */
const stagger = (progress: number, delay: number, spread: number) =>
  smooth(progress * (1 + spread) - delay * spread);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Seconds the cubes take from one formation to the next. */
const MORPH_SECONDS = 1.5;
const FLIP_SECONDS = 1.1;
/** Highest resolution first, slow devices step down until it runs smoothly. */
const PIXEL_RATIOS = [1.75, 1.5, 1.25];
/** Frames that take longer than this on average are too slow. */
const SLOW_FRAME = 1 / 45;
/** Seconds a swipe takes to reach the owl on touch screens. */
const FOLLOW_SECONDS = 0.06;
/** Screens per second, faster than this somebody is only passing by. */
const JUMP_SPEED = 3;

/** Moves with constant speed, the stagger already eases every cube. */
const approach = (value: number, target: number, step: number) =>
  value + Math.min(Math.max(target - value, -step), step);

/**
 * Scrolling only decides when a formation changes, not how far it got.
 * Otherwise cubes hang in mid-air for as long as somebody scrolls slowly.
 */
const isPast = (progress: number, wasPast: boolean, start = 0.5) =>
  progress > (wasPast ? start - 0.15 : start);

/**
 * One field of cubes that plays every part on the home page: the landscape
 * in the intro, the owl, the wall of screenshots and the landscape again.
 * Scrolling decides which part it is playing.
 */
export class CubeScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private fog = new Fog(NIGHTOWL, 24, 62);
  private camera = new PerspectiveCamera(35, 1, 0.1, 120);
  private mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private sun = new DirectionalLight('#ffffff', 4.6);
  private rim = new DirectionalLight('#3d7bff', 1.6);
  private frontLight = new DirectionalLight('#dfeaff', 0);
  private cursorLight = new PointLight('#0085ff', 0, 14, 1.6);
  private eyeLight = new PointLight('#0085ff', 0, 16, 1.4);
  /** Colour of the mood light, every project brings its own. */
  private accent = JEANS.clone();
  /** Hangs behind the mountains and turns them into silhouettes. */
  private horizon = new Glow(this.accent);
  private stars = new Stars(Math.min(window.devicePixelRatio, 2));
  private eyes = [new Glow(JEANS, true), new Glow(JEANS, true)];
  private accents: Color[] = [];
  /** The white slabs shine on the floor in front of them. */
  private slabLight = new PointLight('#e6efff', 0, 26, 1.5);
  private reveal: InstancedBufferAttribute;
  /** How much a cube shines by itself. */
  private shine: InstancedBufferAttribute;
  /** Which cubes are part of the lake. */
  private wet: InstancedBufferAttribute;
  private textures: Texture[] = [];
  private uniforms = {
    uFront: { value: null as Texture | null },
    uBack: { value: null as Texture | null },
    uFloor: { value: 0 },
    uGaps: { value: 0 },
    uAccent: { value: this.accent },
    uShine: { value: JEANS },
  };

  // Per cube data that never changes
  private gridX = new Float32Array(COUNT);
  private gridZ = new Float32Array(COUNT);
  private ridges = new Float32Array(COUNT);
  private delays = new Float32Array(COUNT);
  /** When a cube leaves for the next formation, roughly from left to right. */
  private turns = new Float32Array(COUNT);
  private swirls = new Float32Array(COUNT * 3);
  private owlCells: (OwlCell | null)[] = new Array(COUNT).fill(null);
  private wallCells: ({ col: number; row: number } | null)[] = new Array(
    COUNT
  ).fill(null);
  private spares = new Uint8Array(COUNT);
  /** Too far outside of a narrow screen to be seen, not even its shadow. */
  private unseen = new Uint8Array(COUNT);
  private tops = new Float32Array(COUNT);
  private soil: Soil = {
    slope: new Float32Array(COUNT),
    meadow: new Float32Array(COUNT),
    shore: new Float32Array(COUNT),
  };
  private plants: Plants;
  /** Grow where the cursor or a tap warms the ground. */
  private sprouts: Sprouts;

  // Animated state
  private past = { owl: false, wall: false, end: false };
  private stop = 0;
  private scrollY = 0;
  private scrollSpeed = 0;
  /** Trails behind the page, see `followScroll`. */
  private easedScroll = window.scrollY;
  private isTouch = window.matchMedia('(pointer: coarse)').matches;
  private size = { width: 0, height: 0 };
  private quality = 0;
  /** Average seconds per frame. */
  private frameTime = 1 / 60;
  private toOwl = 0;
  private toWall = 0;
  private toEnd = 0;
  private sink = 0;
  private outro = 0;
  /** From plain cubes to a landscape with water, trees and snow. */
  private world = 0;
  private project = 0;
  private pointer = new Vector2();
  private easedPointer = new Vector2();
  private hasPointer = false;
  private cursor = new Vector3(0, 0, -200);
  private ripples: { x: number; z: number; start: number }[] = [];
  private startTime = -1;
  private lastTime = 0;
  private frameId = 0;
  private narrow = 0;

  private owlFrame = createFrame();
  private wallFrame = createFrame();
  private raycaster = new Raycaster();
  private ground = new Plane(new Vector3(0, 1, 0), -1);
  private cleanups: (() => void)[] = [];
  private slabs: Slab[] = [];
  /** Never follows the cursor, so slabs stay in line with the page. */
  private restingCamera = new PerspectiveCamera(35, 1, 0.1, 120);

  constructor(private options: CubeSceneOptions) {
    this.renderer = new WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    this.scene.background = NIGHTOWL;
    this.scene.fog = this.fog;
    this.setupLights();

    this.reveal = new InstancedBufferAttribute(new Float32Array(COUNT), 1);
    this.reveal.setUsage(DynamicDrawUsage);
    this.shine = new InstancedBufferAttribute(new Float32Array(COUNT), 1);
    this.shine.setUsage(DynamicDrawUsage);
    this.wet = new InstancedBufferAttribute(new Float32Array(COUNT), 1);
    this.wet.setUsage(DynamicDrawUsage);
    this.mesh = this.createMesh();
    this.scene.add(this.mesh);
    this.assignCubes();
    this.plants = this.createPlants();
    this.sprouts = new Sprouts(this.gridX, this.gridZ);
    this.scene.add(this.plants.mesh, this.sprouts.mesh);
    this.accents = options.elements.steps.map(
      (step) => new Color(step.dataset.cubesAccent || JEANS)
    );
    this.scene.add(this.stars.points);
    [this.horizon, ...this.eyes].forEach(({ mesh }) => this.scene.add(mesh));
    if (!options.isStatic) {
      this.slabs = options.elements.slabs.map(
        (element, i) => new Slab(element, 1.3 + i * 0.25, SNOWOWL)
      );
      this.slabs.forEach(({ group }) => this.scene.add(group));
    }
    this.resize();
    this.listen();
  }

  start() {
    if (this.options.isStatic) {
      this.render(0);
      return;
    }
    const loop = (time: number) => {
      this.frameId = requestAnimationFrame(loop);
      this.render(time / 1000);
    };
    this.frameId = requestAnimationFrame(loop);
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    this.cleanups.forEach((cleanup) => cleanup());
    this.textures.forEach((texture) => texture.dispose());
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
    this.slabs.forEach((slab) => slab.dispose());
    this.stars.dispose();
    this.plants.dispose();
    this.sprouts.dispose();
    [this.horizon, ...this.eyes].forEach((glow) => glow.dispose());
    this.renderer.dispose();
  }

  /** Small screens never show the wall, so they never download these. */
  private loadTextures() {
    const loader = new TextureLoader();
    this.textures = this.options.images.map((image) => {
      const texture = loader.load(image);
      texture.colorSpace = SRGBColorSpace;
      texture.minFilter = LinearFilter;
      texture.generateMipmaps = false;
      return texture;
    });
  }

  private setupLights() {
    const { sun, rim } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -36;
    sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.camera.far = 110;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;

    rim.position.set(20, 12, -30);
    this.frontLight.position.set(-16, 6, 20);
    this.scene.add(
      sun,
      rim,
      this.frontLight,
      this.cursorLight,
      this.eyeLight,
      this.slabLight,
      new AmbientLight('#5a6fb0', 0.14)
    );
  }

  /** Every part of the page gets its own light. */
  private updateLights(
    time: number,
    elapsed: number,
    delta: number,
    { owlRect, wallRect }: { owlRect?: DOMRect; wallRect?: DOMRect }
  ) {
    const { sun, rim, cursor, outro, uniforms } = this;
    const toOwl = smooth(this.toOwl);
    const atWall = smooth(this.toWall) * (1 - smooth(this.toEnd));
    const atOwl = toOwl * (1 - smooth(this.toWall)) * (1 - smooth(this.toEnd));
    const drift = Math.sin(time * 0.12) * 5;
    const wake = smooth((elapsed - 1.2) / 2.4);

    // From the left at first, for the outro from behind the mountains.
    sun.position.set(
      mix(mix(-32, -27, toOwl), 7, outro),
      mix(mix(11, 16, toOwl), 10, outro),
      mix(mix(1, 8, toOwl) + drift, -34, outro)
    );
    sun.intensity = mix(4.8, 4.6, outro) * smooth(elapsed / 2.2);

    const accent =
      atWall > 0.3 ? this.accents[Math.round(this.project)] : undefined;
    this.accent.lerp(accent ?? JEANS, 1 - Math.exp(-delta * 4));
    rim.color.copy(this.accent);
    rim.intensity = mix(mix(1.6, 1.9, atWall), 0.3, outro);
    this.frontLight.intensity = mix(
      toOwl * (1 - smooth(this.toEnd)) * 0.3,
      1,
      outro
    );

    this.fog.color.copy(NIGHTOWL).lerp(MIST, outro);
    this.fog.near = mix(24, 20, outro);
    this.fog.far = mix(62, 58, outro);

    this.cursorLight.position.set(cursor.x, 3.4 - this.sink * 11, cursor.z);
    this.cursorLight.intensity = this.hasPointer ? 60 : 0;

    const slab = this.slabs[this.slabs.length - 1];
    const lit = slab?.group.visible ? 1 - clamp01(this.toOwl / 0.35) : 0;
    if (slab) {
      this.slabLight.position.set(slab.spot.x - 1, 4, slab.spot.z + 3);
    }
    this.slabLight.intensity = lit * 70 * smooth((elapsed - 1.6) / 1.4);

    // A hint of light between the cubes.
    uniforms.uFloor.value = -this.sink * 11;
    uniforms.uGaps.value = wake * (1 - outro * 0.85);

    this.placeHorizon(slab, owlRect, wallRect, toOwl, atWall);
    this.horizon.strength =
      wake * mix(mix(mix(0.3, 0.2, toOwl), 0.3, atWall), 0.5, outro);

    this.stars.update(this.camera, time, wake);

    this.lightEyes(time, atOwl);
  }

  /** Moves the glow behind whatever is on stage. */
  private placeHorizon(
    slab: Slab | undefined,
    owlRect: DOMRect | undefined,
    wallRect: DOMRect | undefined,
    toOwl: number,
    atWall: number
  ) {
    const { point, camera, horizon, outro } = this;
    const { clientWidth, clientHeight } = this.options.canvas;
    if (slab?.spot.half) {
      point.set(slab.spot.x, 6, slab.spot.z).project(camera);
    } else {
      point.set(0.4, 0.35, 0);
    }
    let { x, y } = point;
    const follow = (rect: DOMRect, t: number) => {
      const cx = ((rect.left + rect.width / 2) / clientWidth) * 2 - 1;
      const cy = 1 - ((rect.top + rect.height / 2) / clientHeight) * 2;
      x = mix(x, cx, t);
      y = mix(y, Math.min(Math.max(cy, -0.3), 0.6), t);
    };
    if (owlRect) follow(owlRect, toOwl);
    if (wallRect) follow(wallRect, atWall);
    x = mix(x, 0, outro);
    y = mix(y, 0.44, outro);

    const distance = 85;
    const half = Math.tan((camera.fov * Math.PI) / 360) * distance;
    horizon.mesh.position
      .set(x * half * camera.aspect, y * half, -distance)
      .applyMatrix4(camera.matrixWorld);
    horizon.mesh.quaternion.copy(camera.quaternion);
    const width = Math.min(half * camera.aspect * 2.1, half * 3.4);
    horizon.mesh.scale.set(
      width * mix(1, 1.25, outro),
      half * mix(2.3, 1.7, outro),
      1
    );
  }

  /** The eyes shine on the face around them. */
  private lightEyes(time: number, atOwl: number) {
    const { center, x, y, z, cell } = this.owlFrame;
    const on = smooth((atOwl - 0.7) / 0.3) * (1 - this.blinkAt(time) * 0.85);
    this.eyes.forEach((eye, i) => {
      const spot = this.eyeSpots[i];
      eye.strength = on * 0.28;
      eye.mesh.position
        .copy(center)
        .addScaledVector(x, (spot.x + this.easedPointer.x * 1.1) * cell)
        .addScaledVector(y, (spot.y + this.easedPointer.y * 0.8) * cell)
        .addScaledVector(z, cell * 3);
      eye.mesh.quaternion.copy(this.owlFrame.rotation);
      eye.mesh.scale.setScalar(cell * 17);
    });
    this.eyeLight.position
      .copy(center)
      .addScaledVector(y, this.eyeSpots[0].y * cell)
      .addScaledVector(z, cell * 7);
    this.eyeLight.intensity = on * 1;
  }

  /** Blinks every few seconds. */
  private blinkAt(time: number) {
    const phase = time % 4.6;
    return phase < 0.2 ? Math.sin((phase / 0.2) * Math.PI) : 0;
  }

  private createMesh() {
    const geometry = new BoxGeometry(1, 1, 1);
    const cells = new Float32Array(COUNT * 2);
    for (let i = 0; i < WALL_COUNT; i++) {
      cells[i * 2] = i % WALL.cols;
      cells[i * 2 + 1] = Math.floor(i / WALL.cols);
    }
    geometry.setAttribute('aCell', new InstancedBufferAttribute(cells, 2));
    geometry.setAttribute('aReveal', this.reveal);
    geometry.setAttribute('aShine', this.shine);
    geometry.setAttribute('aWet', this.wet);

    const material = new MeshStandardMaterial({ roughness: 0.75 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec2 aCell;
          attribute float aReveal;
          attribute float aShine;
          attribute float aWet;
          varying float vWet;
          varying float vShine;
          varying float vUp;
          varying vec3 vPlace;
          varying vec2 vTile;
          varying float vSide;
          varying float vReveal;
          varying vec3 vBox;
          flat varying vec3 vHalf;
          flat varying vec3 vFace;
          flat varying mat3 vAxes;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 size = vec3(
            length(instanceMatrix[0].xyz),
            length(instanceMatrix[1].xyz),
            length(instanceMatrix[2].xyz)
          );
          vHalf = size * 0.5;
          vBox = position * size;
          vFace = normal;
          vAxes = mat3(viewMatrix * modelMatrix) * mat3(
            instanceMatrix[0].xyz / max(size.x, 0.0001),
            instanceMatrix[1].xyz / max(size.y, 0.0001),
            instanceMatrix[2].xyz / max(size.z, 0.0001)
          );
          vSide = normal.z;
          vReveal = aReveal;
          vShine = aShine;
          vWet = aWet;
          vUp = abs(normal.y);
          vPlace = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          // The back is seen after a half turn, so it is mirrored.
          vTile = vec2(normal.z < 0.0 ? -position.x : position.x, position.y) + 0.5;
          vTile = (aCell + vTile) / vec2(${WALL.cols}.0, ${WALL.rows}.0);`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uFront;
          uniform sampler2D uBack;
          varying float vWet;
          uniform float uFloor;
          uniform float uGaps;
          uniform vec3 uAccent;
          uniform vec3 uShine;
          varying float vShine;
          varying float vUp;
          varying vec3 vPlace;
          varying vec2 vTile;
          varying float vSide;
          varying float vReveal;
          varying vec3 vBox;
          flat varying vec3 vHalf;
          flat varying vec3 vFace;
          flat varying mat3 vAxes;`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          // Softens the edges, so they catch a fine line of light. Real round
          // edges would stretch with the columns and need far more triangles.
          float bevel = min(0.07, min(vHalf.x, vHalf.z) * 0.3);
          float pixel = length(fwidth(vBox));
          vec3 bend = smoothstep(vHalf - bevel, vHalf, abs(vBox)) * sign(vBox);
          bend *= 1.0 - abs(vFace);
          // Far away an edge is thinner than a pixel and would flicker.
          bend *= 1.0 - smoothstep(bevel * 0.5, bevel * 1.5, pixel);
          normal = normalize(normal + vAxes * bend * 0.55 * (1.0 - vWet));`
        )
        .replace(
          '#include <opaque_fragment>',
          `// Low light would turn the lake into a grey mirror.
          outgoingLight -= totalSpecular * vWet;
          if (vUp < 0.5) {
            float depth = exp(-max(vPlace.y - uFloor, 0.0) * 1.5);
            outgoingLight += uAccent * depth * uGaps * 0.07 * (1.0 - vWet);
          }
          outgoingLight += uShine * vShine;
          if (abs(vSide) > 0.5 && vReveal > 0.0) {
            vec3 tile = vSide > 0.0
              ? texture2D(uFront, vTile).rgb
              : texture2D(uBack, vTile).rgb;
            outgoingLight = mix(outgoingLight, tile, vReveal);
          }
          #include <opaque_fragment>`
        );
    };

    const mesh = new InstancedMesh(geometry, material, COUNT);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, SNOWOWL);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private createPlants() {
    const places = Array.from({ length: COUNT }, (_, cube) => ({
      cube,
      x: this.gridX[cube],
      z: this.gridZ[cube],
      isActor: !!this.owlCells[cube] || this.spares[cube] === 1,
    })).filter(({ z }) => z < 7);
    return new Plants(places);
  }

  /** Decides which cube stands where in the landscape, the owl and the wall. */
  private assignCubes() {
    const random = createRandom(7);

    const spots = Array.from({ length: COUNT }, (_, i) => ({
      // A column in the very middle, so the camera never looks along a gap.
      x: (i % TERRAIN.cols) - TERRAIN.cols / 2,
      z: TERRAIN.nearZ - Math.floor(i / TERRAIN.cols),
      order: random(),
    })).sort((a, b) => a.order - b.order);

    const owl = sampleOwl();
    this.eyeSpots.forEach((spot, i) => {
      const pupil = owl.filter((c) => c.isPupil && c.x > 0 === (i === 1));
      pupil.forEach(({ x, y }) => spot.add(new Vector2(x, y)));
      spot.divideScalar(pupil.length || 1);
    });
    const actorCount = Math.max(owl.length, WALL_COUNT);
    // Sorted from left to right the cubes stream over instead of crossing.
    const actors = spots.slice(0, actorCount).sort((a, b) => a.x - b.x);
    const places = [...actors, ...spots.slice(actorCount)];

    const byColumn = Array.from({ length: WALL_COUNT }, (_, i) => i).sort(
      (a, b) => (a % WALL.cols) - (b % WALL.cols)
    );
    const owlByColumn = owl.sort((a, b) => a.x - b.x);
    // Actors the owl does not need stay home until the wall is built.
    const spare = actorCount - owl.length;
    const spareEvery = spare > 0 ? actorCount / spare : Infinity;

    // Wall cubes use their index as cell, so walk through the actors in
    // column order and hand each one the instance of its cell.
    let owlIndex = 0;
    let nextSpare = spareEvery / 2;
    places.forEach((place, order) => {
      const i = order < WALL_COUNT ? byColumn[order] : order;
      this.gridX[i] = place.x;
      this.gridZ[i] = place.z;
      this.ridges[i] = ridge(place.x, place.z);
      this.delays[i] = random();
      this.turns[i] =
        Math.min(order / actorCount, 1) * 0.7 + this.delays[i] * 0.3;
      this.swirls[i * 3] = random() - 0.5;
      this.swirls[i * 3 + 1] = random();
      this.swirls[i * 3 + 2] = random() - 0.5;

      if (order >= actorCount) return;
      if (order >= nextSpare) {
        nextSpare += spareEvery;
        this.spares[i] = 1;
      } else if (owlIndex < owlByColumn.length) {
        this.owlCells[i] = owlByColumn[owlIndex++];
      } else {
        this.spares[i] = 1;
      }
      if (i < WALL_COUNT) {
        this.wallCells[i] = {
          col: i % WALL.cols,
          row: Math.floor(i / WALL.cols),
        };
      }
    });
  }

  private listen() {
    const onResize = () => {
      this.resize();
      if (this.options.isStatic) this.render(0);
    };
    window.addEventListener('resize', onResize);
    this.cleanups.push(() => window.removeEventListener('resize', onResize));
    if (this.options.isStatic) return;

    const setPointer = (event: PointerEvent) => {
      this.pointer.set(
        (event.clientX / window.innerWidth) * 2 - 1,
        1 - (event.clientY / window.innerHeight) * 2
      );
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      this.hasPointer = true;
      setPointer(event);
    };
    const onDown = (event: PointerEvent) => {
      setPointer(event);
      const hit = this.hitGround(this.pointer);
      if (!hit) return;
      this.ripples = [
        ...this.ripples.slice(-3),
        { x: hit.x, z: hit.z, start: this.lastTime },
      ];
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    this.cleanups.push(() => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
    });
  }

  private resize() {
    // The canvas is sized in CSS, so the mobile address bar causes no jumps.
    const { clientWidth, clientHeight } = this.options.canvas;
    if (!clientWidth || !clientHeight) return;
    // It still sends resize events, and a new size clears the canvas.
    const { size } = this;
    if (size.width === clientWidth && size.height === clientHeight) return;
    this.size = { width: clientWidth, height: clientHeight };
    this.applyQuality();
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.narrow = 1 - clamp01((this.camera.aspect - 0.7) / 0.6);

    this.findUnseen();

    this.restingCamera.aspect = this.camera.aspect;
    this.restingCamera.updateProjectionMatrix();
    this.restingCamera.position.set(0, 10, 27);
    this.restingCamera.lookAt(0, 3.6, 0);
    this.restingCamera.updateMatrixWorld();
    this.slabs.forEach((slab) =>
      slab.place(this.restingCamera, clientWidth, clientHeight)
    );
  }

  private applyQuality() {
    const { width, height } = this.size;
    const ratio = Math.min(window.devicePixelRatio, PIXEL_RATIOS[this.quality]);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
  }

  /** Lowers the resolution when the device can not keep up. */
  private watchSpeed(delta: number, elapsed: number) {
    // Loading the page is slow for other reasons.
    if (elapsed < INTRO_SECONDS || delta <= 0) return;
    this.frameTime = mix(this.frameTime, delta, 0.03);
    if (this.frameTime < SLOW_FRAME) return;
    if (this.quality === PIXEL_RATIOS.length - 1) return;
    this.quality++;
    this.frameTime = 1 / 60;
    this.applyQuality();
  }

  /** A phone only shows a narrow strip of the landscape. */
  private findUnseen() {
    const slope =
      Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < COUNT; i++) {
      const x = this.gridX[i];
      const isActor = !!this.owlCells[i] || this.spares[i] === 1;
      const edge = Math.max(34 - this.gridZ[i], 0) * slope;
      // Wider on the left, where the sun throws long shadows.
      const isUnseen = !isActor && (x > edge + 8 || x < -edge - 16);
      this.unseen[i] = +isUnseen;
      if (!isUnseen) continue;
      this.mesh.setMatrixAt(i, this.matrix);
      this.soil.slope[i] = this.soil.meadow[i] = this.soil.shore[i] = 0;
    }
  }

  private hitGround(pointer: Vector2) {
    this.raycaster.setFromCamera(pointer, this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new Vector3());
  }

  /** Reads from the page how far each transformation should be. */
  private readScroll() {
    const { intro, owl, wall, projects, steps, contact } =
      this.options.elements;
    const vh = window.innerHeight;
    const center = (rect: DOMRect) => rect.top + rect.height / 2;

    const owlRect = owl?.getBoundingClientRect();
    const wallRect = wall?.getBoundingClientRect();
    const projectsRect = projects?.getBoundingClientRect();
    const contactRect = contact?.getBoundingClientRect();
    const hasWall = !!wallRect && wallRect.width > 0;

    let toEnd = 0;
    if (projectsRect) {
      // Without a wall the owl falls apart as soon as the projects start.
      toEnd = hasWall
        ? (vh * 0.92 - projectsRect.bottom) / (vh * 0.6)
        : (vh * 0.95 - projectsRect.top) / (vh * 0.6);
    }

    // Turns to the next project halfway between two of them.
    let project = 0;
    if (hasWall && steps.length > 1) {
      const centers = steps.map((step) => center(step.getBoundingClientRect()));
      project = centers.filter(
        (y, i) => i > 0 && (centers[i - 1] + y) / 2 < vh / 2
      ).length;
    }

    return {
      introRect: intro?.getBoundingClientRect(),
      owlRect,
      wallRect: hasWall ? wallRect : undefined,
      toOwl: owlRect ? clamp01((vh * 1.12 - center(owlRect)) / (vh * 0.6)) : 0,
      toWall: hasWall
        ? clamp01((vh * 1.25 - center(wallRect)) / (vh * 0.7))
        : 0,
      toEnd: clamp01(toEnd),
      outro: contactRect
        ? smooth((vh * 0.95 - contactRect.top) / (vh * 0.6))
        : 0,
      project,
    };
  }

  /**
   * Phones scroll the page on their own and tell us a little late and
   * unevenly. Following softly hides that, otherwise the owl trembles.
   */
  private followScroll(rect: DOMRect | undefined, delta: number) {
    const { scrollY, innerHeight } = window;
    const behind = scrollY - this.easedScroll;
    this.easedScroll =
      !this.isTouch || Math.abs(behind) > innerHeight
        ? scrollY
        : this.easedScroll + behind * (1 - Math.exp(-delta / FOLLOW_SECONDS));
    if (!rect || !this.isTouch) return rect;
    const top = rect.top + scrollY - this.easedScroll;
    return new DOMRect(rect.left, top, rect.width, rect.height);
  }

  /** Places a formation so that it covers an element on the page. */
  private fitFrame(
    frame: Frame,
    rect: DOMRect,
    size: { cols: number; rows: number },
    tilt: Quaternion
  ) {
    const height =
      2 * Math.tan((this.camera.fov * Math.PI) / 360) * FORMATION_DISTANCE;
    const perPixel = height / this.options.canvas.clientHeight;
    const canvasWidth = this.options.canvas.clientWidth;

    frame.cell =
      Math.min(rect.width / size.cols, rect.height / size.rows) * perPixel;
    frame.center
      .set(
        (rect.left + rect.width / 2 - canvasWidth / 2) * perPixel,
        (this.options.canvas.clientHeight / 2 - rect.top - rect.height / 2) *
          perPixel,
        -FORMATION_DISTANCE
      )
      .applyMatrix4(this.camera.matrixWorld);
    frame.rotation.copy(this.camera.quaternion).multiply(tilt);
    frame.x.set(1, 0, 0).applyQuaternion(frame.rotation);
    frame.y.set(0, 1, 0).applyQuaternion(frame.rotation);
    frame.z.set(0, 0, 1).applyQuaternion(frame.rotation);
  }

  // Reused every frame to avoid garbage
  private tilt = new Quaternion();
  private spin = new Quaternion();
  private axis = new Vector3();
  private position = new Vector3();
  private scale = new Vector3();
  private rotation = new Quaternion();
  private matrix = new Matrix4();
  private color = new Color();
  private point = new Vector3();
  private eyeSpots = [new Vector2(), new Vector2()];

  private updateMorph(
    target: ReturnType<CubeScene['readScroll']>,
    delta: number
  ) {
    const { past } = this;
    const { scrollY, innerHeight } = window;
    if (delta > 0) {
      const speed = Math.abs(scrollY - this.scrollY) / innerHeight / delta;
      this.scrollSpeed = mix(
        this.scrollSpeed,
        speed,
        1 - Math.exp(-delta * 14)
      );
    }
    this.scrollY = scrollY;

    // A jump from the navigation skips the formations it passes.
    if (this.scrollSpeed < JUMP_SPEED) {
      // Early, so the slabs are gone before the next title reaches them.
      past.owl = isPast(target.toOwl, past.owl, 0.3);
      // Early as well, the link to the projects stops above the first one.
      past.wall = isPast(target.toWall, past.wall, 0.2);
      past.end = isPast(target.toEnd, past.end);
      this.stop = target.project;
    }

    // With all cubes at home nobody sees which formation comes next.
    if (this.toOwl === 0 && this.toWall === 0) this.toEnd = +past.end;
    if (this.toEnd === 1) {
      this.toWall = +past.wall;
      this.project = this.stop;
    }

    const step = delta / MORPH_SECONDS;
    this.toOwl = approach(this.toOwl, +past.owl, step);
    this.toWall = approach(this.toWall, +past.wall, step);
    this.toEnd = approach(this.toEnd, +past.end, step);
    // Nothing to flip through before the wall is there.
    if (this.toWall === 0) this.project = this.stop;
    // Faster when more than one project is skipped.
    const skipped = Math.abs(this.stop - this.project);
    this.project = approach(
      this.project,
      this.stop,
      (delta / FLIP_SECONDS) * Math.max(skipped, 1)
    );
  }

  private render(time: number) {
    const { isStatic } = this.options;
    if (this.startTime < 0) this.startTime = time;
    const delta = Math.min(time - this.lastTime, 0.1);
    this.lastTime = time;
    const elapsed = isStatic ? INTRO_SECONDS * 2 : time - this.startTime;

    if (!isStatic) this.watchSpeed(delta, elapsed);

    // Read before anything on the page is moved, so it is laid out only once.
    const target = this.readScroll();
    const ease = isStatic ? 1 : 1 - Math.exp(-delta * 7);
    if (!isStatic) {
      this.updateMorph(target, delta);
      target.owlRect = this.followScroll(target.owlRect, delta);
      this.outro = mix(this.outro, target.outro, ease);
      this.sink = Math.max(this.toOwl * 0.8, this.toWall) * (1 - this.outro);
      if (!target.wallRect) this.sink = this.toOwl * 0.8 * (1 - this.outro);
      this.world = Math.max(
        this.toOwl * 0.45,
        this.toWall * 0.75,
        this.toEnd * 0.85,
        this.outro
      );
      this.easedPointer.lerp(this.pointer, 1 - Math.exp(-delta * 4));
    }

    // Camera
    const { x: px, y: py } = this.easedPointer;
    const push = (1 - smooth(elapsed / INTRO_SECONDS)) * 7;
    this.camera.position.set(px * 1.1, 10 + py * 0.5 + push * 0.6, 27 + push);
    this.camera.lookAt(px * 0.3, 3.6, 0);
    this.camera.updateMatrixWorld();

    if (this.hasPointer) {
      const hit = this.hitGround(this.easedPointer);
      if (hit && hit.z > -40) this.cursor.copy(hit);
      else this.cursor.set(0, 0, -200);
    }
    this.ripples = this.ripples.filter(
      ({ start }) => time - start < RIPPLE_SECONDS
    );

    // Formations
    if (target.owlRect) {
      const sway = Math.sin(time * 0.6) * 0.08;
      this.axis.set(-py * 0.22, px * 0.45 + sway, 0);
      const angle = this.axis.length();
      this.tilt.setFromAxisAngle(this.axis.normalize(), angle);
      this.fitFrame(this.owlFrame, target.owlRect, OWL_SIZE, this.tilt);
    }
    // The flip is only the transition, a resting wall shows the real image.
    const resting = Math.round(this.project);
    const isResting =
      !!target.wallRect &&
      this.toWall > 0.985 &&
      this.toEnd === 0 &&
      Math.abs(this.project - resting) < 0.015 &&
      this.stop === resting;
    this.options.elements.shots.forEach((shot, i) => {
      shot.style.opacity = isResting && i === resting ? '1' : '0';
    });

    if (target.wallRect) {
      if (!this.textures.length) this.loadTextures();
      // No tilt, so it lines up with the image on the page.
      this.tilt.identity();
      this.fitFrame(this.wallFrame, target.wallRect, WALL, this.tilt);
    }

    const page = Math.min(
      Math.floor(this.project),
      Math.max(this.textures.length - 2, 0)
    );
    this.uniforms.uFront.value = this.textures[page] ?? null;
    this.uniforms.uBack.value =
      this.textures[page + 1] ?? this.textures[page] ?? null;

    this.slabs.forEach((slab) =>
      slab.update(
        time,
        elapsed,
        delta,
        -this.sink * 11,
        // Gone before the cubes gather for the owl.
        clamp01(this.toOwl / 0.45)
      )
    );
    this.updateLights(time, elapsed, delta, target);
    this.placeCubes(time, elapsed, this.project - page);

    this.plants.update(time, this.tops, this.soil, smooth(this.outro));
    this.updateSprouts(time, elapsed, delta, target.introRect);

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.reveal.needsUpdate = true;
    this.shine.needsUpdate = true;
    this.wet.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  private updateSprouts(
    time: number,
    elapsed: number,
    delta: number,
    text?: DOMRect
  ) {
    const taps = this.ripples.filter(({ start }) => time - start < 1.3);
    this.sprouts.update({
      time,
      delta,
      warmth: this.hasPointer ? [this.cursor, ...taps] : taps,
      tops: this.tops,
      // Only in the intro, later the landscape has its own plants.
      strength: elapsed < INTRO_SECONDS ? 0 : 1 - smooth(this.toOwl / 0.3),
      canGrow: (cube) =>
        !this.slabs.some(({ spot, group }) => {
          // Keeps the portrait and the links free.
          const ahead = this.gridZ[cube] - spot.z;
          const aside = Math.abs(this.gridX[cube] - spot.x) - spot.half;
          return group.visible && aside < 0.9 && ahead > -4 && ahead < 2;
        }),
      headroom: (cube) => (text ? this.headroom(cube, text) : Infinity),
    });
  }

  /** How tall something on a cube can get before it covers the text. */
  private headroom(cube: number, text: DOMRect) {
    const { point, camera, gridX, gridZ, tops } = this;
    const { clientWidth, clientHeight } = this.options.canvas;
    const top = tops[cube];
    point.set(gridX[cube], top + 1, gridZ[cube]).project(camera);
    const above = ((1 - point.y) / 2) * clientHeight;
    point.set(gridX[cube], top, gridZ[cube]).project(camera);
    const y = ((1 - point.y) / 2) * clientHeight;
    const x = ((point.x + 1) / 2) * clientWidth;

    const unit = Math.max(y - above, 1);
    const below = (y - text.bottom) / unit - 0.2;
    // Leaves also lean sideways.
    const beside = Math.max(text.left - x, x - text.right) / unit - 0.8;
    return Math.max(below, beside, 0);
  }

  private placeCubes(time: number, elapsed: number, flip: number) {
    const { position, scale, rotation, color, owlFrame, wallFrame } = this;
    const { cursor, narrow, outro } = this;
    // The intro stays calm, the mountains rise with the first scroll.
    const rise = smooth(this.toOwl * 1.6);
    // Low and dark next to the owl, they come forward with the projects.
    const hush =
      rise * (1 - smooth(this.toWall)) * (1 - smooth(this.toEnd)) * (1 - outro);

    const blink = this.blinkAt(time);
    const lookX = this.easedPointer.x * 1.1;
    const lookY = this.easedPointer.y * 0.8;

    for (let i = 0; i < COUNT; i++) {
      if (this.unseen[i]) continue;
      const gx = this.gridX[i];
      const gz = this.gridZ[i];
      const delay = this.delays[i];

      // --- Landscape ---
      // Calm in the intro, then mountains on the right and quiet on the left
      // where the text is. For the outro they rise on both sides.
      const right = smooth((gx + 3 - gz * 0.1) / 17);
      // The far shore closes the lake, lower in the middle to keep the glow.
      const far = smooth((-gz - 19) / 9) * (0.24 + delay * 0.08);
      const both = Math.max(
        smooth((Math.abs(gx) - mix(7, 2.6, narrow)) / mix(14, 9, narrow)),
        far
      );
      const back = smooth((-gz - 4) / 18);
      const calm = back * 0.45;
      const mask = mix(
        mix(calm, mix(right * (1 - hush * 0.62), back * 0.8, narrow), rise),
        both,
        outro
      );
      let height = 0.35 + this.ridges[i] * (0.7 + mask * 11);
      const elevation = this.ridges[i] * mask * 11;

      // The real world spreads from the mountains towards the viewer.
      const distance = clamp01(Math.hypot(gx - 16, gz + 22) / 45);
      const alive = stagger(this.world, delay * 0.4 + distance * 0.6, 1);
      const bend =
        Math.sin(gz * 0.42 + gx * 0.1) * 0.07 + Math.sin(gz * 0.9) * 0.03;
      const shore =
        mask + (bend + (this.ridges[i] - 0.5) * 0.08) * clamp01(mask * 14);
      const water = (1 - smooth((shore - 0.05) / 0.08)) * alive;
      // White steps lead up to the slabs, so they belong to the landscape.
      let step = 0;
      let isCovering = false;
      let isInside = false;
      let width = GAP;
      for (const { spot, group } of this.slabs) {
        if (!spot.half || (!group.visible && elapsed > INTRO_SECONDS)) continue;
        const dx = Math.max(Math.abs(gx - spot.x) - spot.half, 0);
        const behind = spot.z - gz;
        const dz = behind < 0 ? -behind : Math.max(behind - 2, 0);
        step = Math.max(step, Math.exp(-Math.hypot(dx, dz * 1.2) / 1.7));
        // Nothing may grow in front of a slab or through it.
        if (dx < 0.6 && behind < 4) isCovering = true;
        if (behind < 0) isCovering = true;
        // No gaps in the first row, the slab would shine through.
        if (dx < 1 && behind < 0 && behind > -1) width = mix(1, GAP, rise);
        if (dx < 0.5 && behind > 0 && behind < 3) isInside = true;
      }
      step *= 1 - rise;
      // Hovering a slab must not push cubes up in front of it.
      const freedom = isInside
        ? rise
        : isCovering
          ? clamp01(1 - step * 2.5)
          : 1;
      height += step * (isCovering ? 0.32 : 0.9 + delay * 0.5);
      height +=
        (Math.sin(gx * 0.24 + gz * 0.16 - time * 0.55) * 0.2 +
          Math.sin(gx * -0.13 + gz * 0.3 - time * 0.35) * 0.16) *
        (1 - alive);
      // Slow swell on the lake, two waves that cross each other.
      const swell =
        Math.sin(gx * 0.42 + gz * 0.3 - time * 0.7) * 0.5 +
        Math.sin(gx * -0.23 + gz * 0.55 - time * 0.5) * 0.5;
      height = mix(height, 0.5 + swell * 0.13, water);
      // Closed ground instead of single columns.
      width = mix(width, 1, alive);
      const depth = mix(GAP, 1, alive);
      // Slabs lean back a little, cubes inside would stick out at the front.
      if (isInside) height = mix(0.1, height, rise);

      let glow = 0;
      const cx = gx - cursor.x;
      const cz = gz - cursor.z;
      const cursorDistance = cx * cx + cz * cz;
      if (cursorDistance < 40) {
        const lift = Math.exp(-cursorDistance / 7);
        height += lift * 1.7 * freedom;
        glow = lift * 0.95;
      }
      for (const ripple of this.ripples) {
        const age = time - ripple.start;
        const distance = Math.hypot(gx - ripple.x, gz - ripple.z);
        const front = distance - age * 13;
        const wave =
          Math.exp((-front * front) / 5) * (1 - age / RIPPLE_SECONDS);
        height += wave * 2.2 * freedom;
        glow = Math.max(glow, wave);
      }

      // Intro: cubes drop out of the dark, land and grow into columns.
      const since = elapsed - Math.hypot(gx - 9, gz + 2) * 0.035 - delay * 0.55;
      const fall = clamp01(since / 0.9);
      const grow = smooth((since - 0.75) / 1.3);
      height = mix(0.9, height, grow);
      const dropped = (1 - fall * fall) * 24;

      position.set(gx, height / 2 + dropped - this.sink * 11, gz);
      scale.set(width, height, depth);
      this.tops[i] = position.y + height / 2;
      const ready = smooth((alive - 0.5) * 2);
      const dry = ready * (1 - water);
      this.soil.slope[i] =
        dry *
        smooth((elevation - 0.5) / 0.8) *
        (1 - smooth((elevation - 5) / 1.5));
      this.soil.meadow[i] = dry * dry * (1 - smooth((elevation - 4.5) / 1.5));
      // A narrow strip where the water meets the land.
      this.soil.shore[i] = ready * smooth(1 - Math.abs(water - 0.5) * 2.2);
      if (since <= 0) scale.setScalar(0);
      rotation.identity();

      const shade = mix(
        mix(
          0.014 + back * 0.16,
          mix(
            0.012 + right * right * mix(0.98, 0.16, hush),
            0.02 + back * 0.4,
            narrow
          ),
          rise
        ),
        0.02 + both * 0.9,
        outro
      );
      const land = this.landColor
        .copy(NIGHTOWL)
        .lerp(SNOWOWL, Math.min(shade + step * step * 0.95, 1));
      if (alive > 0) {
        const { natural } = this;
        const ripple =
          Math.sin(gz * 1.3 + gx * 0.16 - time * 0.6) * 0.45 +
          swell * 0.4 +
          (delay - 0.5) * 0.12;
        const level = elevation + (delay - 0.5) * 0.5;
        natural
          .copy(MOSS)
          .lerp(GRASS, outro * (0.6 + delay * 0.4))
          .lerp(ROCK, smooth((level - 3.8 - outro) / 2))
          .lerp(SNOWOWL, smooth((level - 6) / 1.8))
          .multiplyScalar(0.3 + Math.min(shade, 1) * 0.7 + outro * 0.25)
          .lerp(WATER, water)
          .lerp(WATER_CREST, water * smooth(ripple) * 0.45)
          // The glow of the finale lies on the water, broken by ripples.
          .lerp(
            JEANS,
            water *
              outro *
              Math.exp((-gx * gx) / mix(34, 9, narrow)) *
              smooth((6 - gz) / 24) *
              (0.12 + smooth(ripple) * 0.3)
          );
        land.lerp(natural, alive);
      }
      color.copy(land).lerp(JEANS, glow);

      let reveal = 0;
      let shine = glow * 0.35;
      const wallCell = this.wallCells[i];
      const owlCell = this.owlCells[i];
      const isActor = !!owlCell || this.spares[i] === 1;

      if (isActor && this.toOwl > 0) {
        const turn = this.turns[i];
        const inOwl = owlCell ? stagger(this.toOwl, turn, 1.2) : 0;
        const inWall = wallCell ? stagger(this.toWall, turn, 1.2) : 0;
        const leaving = wallCell || this.toEnd > 0 ? this.toEnd : this.toWall;
        const atEnd = stagger(leaving, turn, 1.2);
        const homeX = position.x;
        const homeY = position.y;
        const homeZ = position.z;
        const homeHeight = scale.y;

        // --- Owl ---
        if (owlCell) {
          const size = owlFrame.cell * 0.93;
          let ox = owlCell.x;
          let oy = owlCell.y;
          let height = size;
          if (owlCell.isPupil) {
            const open = 1 - blink * 0.9;
            ox += lookX;
            oy += lookY - owlCell.pupilY * (1 - open);
            height *= open;
            color.lerp(JEANS, inOwl * (1 - inWall));
            shine = Math.max(shine, inOwl * (1 - inWall) * (1 - atEnd) * 0.12);
          } else {
            color.lerp(SNOWOWL, inOwl);
          }
          this.moveTo(owlFrame, ox, oy, owlCell.depth / 2, inOwl);
          scale.x = mix(scale.x, size, inOwl);
          scale.y = mix(scale.y, height, inOwl);
          scale.z = mix(scale.z, size * owlCell.depth, inOwl);
          rotation.slerp(owlFrame.rotation, inOwl);
        }

        // --- Wall of screenshots ---
        if (wallCell && inWall > 0) {
          const wx = wallCell.col + 0.5 - WALL.cols / 2;
          const wy = wallCell.row + 0.5 - WALL.rows / 2;
          const wave =
            (wallCell.col / WALL.cols) * 0.7 +
            (1 - wallCell.row / WALL.rows) * 0.3;
          const turned = stagger(flip, wave, 1.6);
          const turning = Math.sin(turned * Math.PI);
          // A thick slab at rest, loose cubes while they turn.
          const thickness = mix(WALL_DEPTH, 1, Math.min(turning * 4, 1));
          const wz = turning * 2.2 - thickness / 2;
          this.moveTo(wallFrame, wx, wy, wz, inWall);
          // Overlap a hair so a resting wall shows no seams.
          const size = wallFrame.cell * mix(1.004, 0.9, turning);
          scale.x = mix(scale.x, size, inWall);
          scale.y = mix(scale.y, size, inWall);
          scale.z = mix(scale.z, size * thickness, inWall);
          rotation.slerp(wallFrame.rotation, inWall);
          this.spin.setFromAxisAngle(
            this.axis.set(0, 1, 0),
            turned * Math.PI * inWall
          );
          rotation.multiply(this.spin);
          reveal = smooth((inWall - 0.55) / 0.45) * (1 - smooth(atEnd * 3));
          color.lerp(SNOWOWL, inWall);
        }

        // --- Back into the landscape ---
        if (atEnd > 0) {
          position.x = mix(position.x, homeX, atEnd);
          position.y = mix(position.y, homeY, atEnd);
          position.z = mix(position.z, homeZ, atEnd);
          scale.x = mix(scale.x, width, atEnd);
          scale.y = mix(scale.y, homeHeight, atEnd);
          scale.z = mix(scale.z, depth, atEnd);
          rotation.slerp(this.spin.identity(), atEnd);
          color.lerp(land, atEnd);
        }

        this.travel(i, inOwl, inWall, atEnd);
      }

      this.matrix.compose(position, rotation, scale);
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, color);
      this.reveal.setX(i, reveal);
      this.shine.setX(i, shine);
      this.wet.setX(i, isActor ? water * (1 - this.away(i)) : water);
    }
  }

  /** Actors only count as water while they are home. */
  private away(i: number) {
    const leaving =
      this.wallCells[i] || this.toEnd > 0 ? this.toEnd : this.toWall;
    const left = this.owlCells[i] ? this.toOwl : this.toWall;
    return smooth(left * 2) * (1 - smooth(leaving));
  }

  private landColor = new Color();
  private natural = new Color();

  /** Blends the current position towards a cell of a formation. */
  private moveTo(frame: Frame, x: number, y: number, z: number, t: number) {
    const { center, cell, x: ax, y: ay, z: az } = frame;
    const { position } = this;
    const [lx, ly, lz] = [x * cell, y * cell, z * cell];
    position.x = mix(
      position.x,
      center.x + ax.x * lx + ay.x * ly + az.x * lz,
      t
    );
    position.y = mix(
      position.y,
      center.y + ax.y * lx + ay.y * ly + az.y * lz,
      t
    );
    position.z = mix(
      position.z,
      center.z + ax.z * lx + ay.z * ly + az.z * lz,
      t
    );
  }

  /** Small and on a slight curve while travelling, so the page stays calm. */
  private travel(i: number, inOwl: number, inWall: number, atEnd: number) {
    // A later move hides the ones before it.
    const arc = Math.max(
      Math.sin(inOwl * Math.PI) * (1 - inWall) * (1 - atEnd),
      Math.sin(inWall * Math.PI) * (1 - atEnd),
      Math.sin(atEnd * Math.PI)
    );
    this.position.x += this.swirls[i * 3] * arc;
    this.position.y += this.swirls[i * 3 + 1] * arc;
    this.position.z += this.swirls[i * 3 + 2] * arc;
    this.scale.multiplyScalar(1 - arc * 0.7);
  }
}
