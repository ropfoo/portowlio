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
import { Slab } from './Slab';

const COUNT = TERRAIN.cols * TERRAIN.rows;
const WALL_COUNT = WALL.cols * WALL.rows;

/** Distance from the camera at which the owl and the wall float. */
const FORMATION_DISTANCE = 13;
/** Thickness of the resting wall in cells. */
const WALL_DEPTH = 3;
const INTRO_SECONDS = 3.4;
const RIPPLE_SECONDS = 2.6;

const NIGHTOWL = new Color('#08080a');
const SNOWOWL = new Color('#eef3f7');
const JEANS = new Color('#0085ff');

export interface CubeSceneElements {
  /** Each of these becomes a white column in the landscape. */
  slabs: HTMLElement[];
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

/**
 * One field of cubes that plays every part on the home page: the landscape
 * in the intro, the owl, the wall of screenshots and the landscape again.
 * Scrolling decides which part it is playing.
 */
export class CubeScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(35, 1, 0.1, 120);
  private mesh: InstancedMesh<BoxGeometry, MeshStandardMaterial>;
  private frontLight = new DirectionalLight('#dfeaff', 0);
  private reveal: InstancedBufferAttribute;
  private textures: Texture[] = [];
  private uniforms = {
    uFront: { value: null as Texture | null },
    uBack: { value: null as Texture | null },
  };

  // Per cube data that never changes
  private gridX = new Float32Array(COUNT);
  private gridZ = new Float32Array(COUNT);
  private ridges = new Float32Array(COUNT);
  private delays = new Float32Array(COUNT);
  private swirls = new Float32Array(COUNT * 3);
  private owlCells: (OwlCell | null)[] = new Array(COUNT).fill(null);
  private wallCells: ({ col: number; row: number } | null)[] = new Array(
    COUNT
  ).fill(null);
  private orbits = new Uint8Array(COUNT);

  // Animated state
  private toOwl = 0;
  private toWall = 0;
  private toEnd = 0;
  private sink = 0;
  private outro = 0;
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
    this.scene.fog = new Fog(NIGHTOWL, 24, 62);
    this.setupLights();

    this.reveal = new InstancedBufferAttribute(new Float32Array(COUNT), 1);
    this.reveal.setUsage(DynamicDrawUsage);
    this.mesh = this.createMesh();
    this.scene.add(this.mesh);
    this.assignCubes();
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
    const sun = new DirectionalLight('#ffffff', 3.1);
    sun.position.set(-24, 26, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -36;
    sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 26;
    sun.shadow.camera.bottom = -26;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;

    this.frontLight.position.set(6, 8, 26);
    this.scene.add(sun, this.frontLight, new AmbientLight('#7f93c4', 0.35));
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

    const material = new MeshStandardMaterial({ roughness: 0.75 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute vec2 aCell;
          attribute float aReveal;
          varying vec2 vTile;
          varying float vSide;
          varying float vReveal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vSide = normal.z;
          vReveal = aReveal;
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
          varying vec2 vTile;
          varying float vSide;
          varying float vReveal;`
        )
        .replace(
          '#include <opaque_fragment>',
          `if (abs(vSide) > 0.5 && vReveal > 0.0) {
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
    const actorCount = Math.max(owl.length, WALL_COUNT);
    // Sorted from left to right the cubes stream over instead of crossing.
    const actors = spots.slice(0, actorCount).sort((a, b) => a.x - b.x);
    const places = [...actors, ...spots.slice(actorCount)];

    const byColumn = Array.from({ length: WALL_COUNT }, (_, i) => i).sort(
      (a, b) => (a % WALL.cols) - (b % WALL.cols)
    );
    const owlByColumn = owl.sort((a, b) => a.x - b.x);
    // Actors the owl does not need float around it.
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
      this.swirls[i * 3] = random() - 0.5;
      this.swirls[i * 3 + 1] = random();
      this.swirls[i * 3 + 2] = random() - 0.5;

      if (order >= actorCount) return;
      if (order >= nextSpare) {
        nextSpare += spareEvery;
        this.orbits[i] = 1;
      } else if (owlIndex < owlByColumn.length) {
        this.owlCells[i] = owlByColumn[owlIndex++];
      } else {
        this.orbits[i] = 1;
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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();
    this.narrow = 1 - clamp01((this.camera.aspect - 0.7) / 0.6);

    this.restingCamera.aspect = this.camera.aspect;
    this.restingCamera.updateProjectionMatrix();
    this.restingCamera.position.set(0, 10, 27);
    this.restingCamera.lookAt(0, 3.6, 0);
    this.restingCamera.updateMatrixWorld();
    this.slabs.forEach((slab) =>
      slab.place(this.restingCamera, clientWidth, clientHeight)
    );
  }

  private hitGround(pointer: Vector2) {
    this.raycaster.setFromCamera(pointer, this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, new Vector3());
  }

  /** Reads from the page how far each transformation should be. */
  private readScroll() {
    const { owl, wall, projects, steps, contact } = this.options.elements;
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

    let project = 0;
    if (hasWall && steps.length > 1) {
      const centers = steps.map((step) => center(step.getBoundingClientRect()));
      const next = centers.findIndex((y) => y > vh / 2);
      if (next === -1) project = steps.length - 1;
      else if (next > 0) {
        const [from, to] = [centers[next - 1], centers[next]];
        // Rest on a project for a while, flip in between.
        const between = (vh / 2 - from) / (to - from);
        project = next - 1 + clamp01((between - 0.28) / 0.44);
      }
    }

    return {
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

  private render(time: number) {
    const { isStatic } = this.options;
    if (this.startTime < 0) this.startTime = time;
    const delta = Math.min(time - this.lastTime, 0.1);
    this.lastTime = time;
    const elapsed = isStatic ? INTRO_SECONDS * 2 : time - this.startTime;

    const target = this.readScroll();
    const ease = isStatic ? 1 : 1 - Math.exp(-delta * 7);
    if (!isStatic) {
      this.toOwl = mix(this.toOwl, target.toOwl, ease);
      this.toWall = mix(this.toWall, target.toWall, ease);
      this.toEnd = mix(this.toEnd, target.toEnd, ease);
      this.project = mix(this.project, target.project, ease);
      this.outro = mix(this.outro, target.outro, ease);
      this.sink = Math.max(this.toOwl * 0.8, this.toWall) * (1 - this.outro);
      if (!target.wallRect) this.sink = this.toOwl * 0.8 * (1 - this.outro);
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
      target.toEnd < 0.01 &&
      Math.abs(this.project - resting) < 0.015 &&
      Math.abs(target.project - resting) < 0.015;
    this.options.elements.shots.forEach((shot, i) => {
      shot.style.opacity = isResting && i === resting ? '1' : '0';
    });

    if (target.wallRect) {
      if (!this.textures.length) this.loadTextures();
      // No tilt, so it lines up with the image on the page.
      this.tilt.identity();
      this.fitFrame(this.wallFrame, target.wallRect, WALL, this.tilt);
    }
    this.frontLight.intensity =
      0.1 + smooth(this.toOwl) * (1 - smooth(this.toEnd)) * 1.3;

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
    this.placeCubes(time, elapsed, this.project - page);

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.reveal.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }

  private placeCubes(time: number, elapsed: number, flip: number) {
    const { position, scale, rotation, color, owlFrame, wallFrame } = this;
    const { cursor, narrow, outro } = this;
    // The intro stays calm, the mountains rise with the first scroll.
    const rise = smooth(this.toOwl * 1.6);

    // Blink every few seconds
    const blinkPhase = time % 4.6;
    const blink = blinkPhase < 0.2 ? Math.sin((blinkPhase / 0.2) * Math.PI) : 0;
    const lookX = this.easedPointer.x * 1.1;
    const lookY = this.easedPointer.y * 0.8;

    for (let i = 0; i < COUNT; i++) {
      const gx = this.gridX[i];
      const gz = this.gridZ[i];
      const delay = this.delays[i];

      // --- Landscape ---
      // Calm in the intro, then mountains on the right and quiet on the left
      // where the text is. For the outro they rise on both sides.
      const right = smooth((gx + 3 - gz * 0.1) / 17);
      const both = smooth((Math.abs(gx) - 7) / 14);
      const back = smooth((-gz - 4) / 18);
      const calm = back * 0.45;
      const mask = mix(
        mix(calm, mix(right, back * 0.8, narrow), rise),
        both,
        outro
      );
      let height = 0.35 + this.ridges[i] * (0.7 + mask * 11);
      // White steps lead up to the slabs, so they belong to the landscape.
      let step = 0;
      let isCovering = false;
      let isInside = false;
      let width = 0.9;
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
        if (dx < 1 && behind < 0 && behind > -1) width = mix(1, 0.9, rise);
        if (dx < 0.5 && behind > 0 && behind < 3) isInside = true;
      }
      step *= 1 - rise;
      // Hovering a slab must not push cubes up in front of it.
      const freedom = isInside
        ? rise
        : isCovering
          ? clamp01(1 - step * 2.5)
          : 1;
      height += step * (isCovering ? 0.2 : 0.5 + delay * 3.6);
      height += Math.sin(gx * 0.35 + gz * 0.22 - time * 0.9) * 0.16;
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
      scale.set(width, height, 0.9);
      if (since <= 0) scale.setScalar(0);
      rotation.identity();

      const shade = mix(
        mix(
          0.014 + back * 0.16,
          mix(0.012 + right * right * 0.98, 0.02 + back * 0.4, narrow),
          rise
        ),
        0.02 + both * 0.9,
        outro
      );
      color
        .copy(NIGHTOWL)
        .lerp(SNOWOWL, Math.min(shade + step * step * 0.95, 1))
        .lerp(JEANS, glow);

      let reveal = 0;
      const wallCell = this.wallCells[i];
      const owlCell = this.owlCells[i];
      const isActor = !!owlCell || this.orbits[i] === 1;

      if (isActor && this.toOwl > 0) {
        const inOwl = stagger(this.toOwl, delay, 0.8);
        const inWall = wallCell ? stagger(this.toWall, delay, 0.9) : 0;
        const leaving = wallCell || this.toEnd > 0 ? this.toEnd : this.toWall;
        const atEnd = stagger(leaving, 1 - delay, 0.9);
        const homeX = position.x;
        const homeY = position.y;
        const homeZ = position.z;
        const homeHeight = scale.y;

        // --- Owl ---
        let ox: number;
        let oy: number;
        let oz: number;
        let ow = owlFrame.cell * 0.93;
        let oh = ow;
        let od = ow;
        if (owlCell) {
          ox = owlCell.x;
          oy = owlCell.y;
          oz = owlCell.depth / 2;
          od = ow * owlCell.depth;
          if (owlCell.isPupil) {
            const open = 1 - blink * 0.9;
            ox += lookX;
            oy += lookY - owlCell.pupilY * (1 - open);
            oh *= open;
            color.lerp(JEANS, inOwl * (1 - inWall));
          } else {
            color.lerp(SNOWOWL, inOwl);
          }
        } else {
          const angle = delay * Math.PI * 2 + time * 0.12;
          const radius = OWL_SIZE.cols * (0.5 + this.swirls[i * 3 + 1] * 0.08);
          ox = Math.cos(angle) * radius;
          oy = this.swirls[i * 3] * OWL_SIZE.rows * 1.1;
          oz = Math.sin(angle) * radius * 0.6;
          ow *= 0.5;
          oh = od = ow;
          color.lerp(SNOWOWL, inOwl);
        }
        this.moveTo(owlFrame, ox, oy, oz, inOwl);
        scale.x = mix(scale.x, ow, inOwl);
        scale.y = mix(scale.y, oh, inOwl);
        scale.z = mix(scale.z, od, inOwl);
        rotation.slerp(owlFrame.rotation, inOwl);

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
          scale.x = mix(scale.x, 0.9, atEnd);
          scale.y = mix(scale.y, homeHeight, atEnd);
          scale.z = mix(scale.z, 0.9, atEnd);
          rotation.slerp(this.spin.identity(), atEnd);
          color.lerp(
            this.shadeColor.copy(NIGHTOWL).lerp(SNOWOWL, shade),
            atEnd
          );
        }

        // Tumble along a curve while travelling, rest at both ends.
        this.tumble(i, inOwl, inWall, atEnd);
      }

      this.matrix.compose(position, rotation, scale);
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, color);
      this.reveal.setX(i, reveal);
    }
  }

  private shadeColor = new Color();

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

  private tumble(i: number, ...moves: number[]) {
    const [sx, sy, sz] = this.swirls.subarray(i * 3, i * 3 + 3);
    for (const move of moves) {
      if (move <= 0 || move >= 1) continue;
      const arc = Math.sin(move * Math.PI);
      this.position.x += sx * arc * 4;
      this.position.y += sy * arc * 2;
      this.position.z += sz * arc * 3;
      this.axis.set(sx, sy - 0.5, sz).normalize();
      this.spin.setFromAxisAngle(this.axis, move * Math.PI * 2);
      this.rotation.multiply(this.spin);
    }
  }
}
