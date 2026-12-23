import {
  BoxGeometry,
  Camera,
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { clamp01, smooth } from './layouts';

const DEPTH = 1.9;
/** Hidden below the floor. */
const ROOT = 1;
const RISE_SECONDS = 1.3;
/** Cubes are always taller than this, so the cut is never visible. */
const FLOOR_CUT = 0.3;
const ICON_DEPTH = 0.16;
const ICON_DEPTH_HOVER = 0.5;

const ICON_COLOR = new Color('#08080a');
const ICON_SIDE_COLOR = new Color('#4a4f6e');
const ICON_HOVER_COLOR = new Color('#0085ff');

interface Icon {
  link: HTMLElement;
  mesh: Mesh<ExtrudeGeometry, (MeshBasicMaterial | MeshStandardMaterial)[]>;
  isHovered: boolean;
  /** 0..1, eased. */
  hover: number;
}

/**
 * A big white column that stands on the floor of the landscape, exactly
 * where its element is on the page. When the page scrolls it stays there and
 * takes the element along, until it sinks back into the floor.
 */
export class Slab {
  readonly group = new Group();
  /** Middle of the front where it meets the floor. */
  readonly spot = { x: 0, z: 0, half: 0 };

  private body: Mesh<BoxGeometry, (MeshBasicMaterial | MeshStandardMaterial)[]>;
  private picture: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private pictureAspect = 1;
  private pictureHeight = 0;
  private front = new Plane();
  /** Middle of the upper edge of the front. */
  private head = new Vector3();
  private perPixel = 1;
  private raycaster = new Raycaster();
  private isPlaced = false;
  private startTime = -1;
  private icons: Icon[] = [];
  private cleanups: (() => void)[] = [];
  /** Cuts off everything below the floor. */
  private cut = new Plane(new Vector3(0, 1, 0), -FLOOR_CUT);

  constructor(
    private element: HTMLElement,
    private delay: number,
    color: Color
  ) {
    const side = new MeshStandardMaterial({
      color,
      roughness: 0.75,
      clippingPlanes: [this.cut],
    });
    // Unlit like the slabs on the page, so the front stays plain white.
    const front = new MeshBasicMaterial({
      color,
      fog: false,
      clippingPlanes: [this.cut],
    });
    this.body = new Mesh(new BoxGeometry(1, 1, 1), [
      side,
      side,
      side,
      side,
      front,
      side,
    ]);
    this.body.castShadow = true;
    this.group.add(this.body);
    this.group.visible = false;

    const image = element.dataset.cubesImage;
    if (image) this.loadPicture(image);
    element
      .querySelectorAll<HTMLElement>('[data-cubes-icon]')
      .forEach((link) => this.addIcon(link));
  }

  /** Finds the place on the floor below the element. Needs a resting camera. */
  place(camera: Camera, width: number, height: number) {
    this.element.style.transform = '';
    const rect = this.element.getBoundingClientRect();
    this.isPlaced = rect.width > 0;
    if (!this.isPlaced) return;

    const top = rect.top + window.scrollY;
    const floor = this.cast(
      camera,
      (rect.left + rect.width / 2) / width,
      (top + rect.height) / height,
      new Plane(new Vector3(0, 1, 0), -0.6)
    );
    if (!floor) return;

    // The front ends between two rows of cubes and squarely faces the viewer,
    // so the picture is not distorted.
    floor.z = Math.round(floor.z - 0.5) + 0.5;
    this.group.quaternion.copy(camera.quaternion);
    this.front.setFromNormalAndCoplanarPoint(
      new Vector3(0, 0, 1).applyQuaternion(camera.quaternion),
      floor
    );
    const middle = (top + rect.height / 2) / height;
    const left = this.cast(camera, rect.left / width, middle, this.front);
    const right = this.cast(camera, rect.right / width, middle, this.front);
    if (!left || !right) return;

    this.spot.half = left.distanceTo(right) / 2;
    this.spot.x = (left.x + right.x) / 2;
    this.spot.z = floor.z;
    this.perPixel = (this.spot.half * 2) / rect.width;

    const head = this.cast(
      camera,
      (rect.left + rect.width / 2) / width,
      top / height,
      this.front
    );
    if (!head) return;
    this.head.copy(head);
    // All the way down, so there is never a blank strip below the picture.
    this.pictureHeight = (head.y - FLOOR_CUT + 0.05) / this.front.normal.z;
    this.cropPicture();
  }

  /**
   * @param floor Height of the floor, which sinks while scrolling.
   * @param away 0..1, how far the slab is on its way back into the floor.
   */
  update(
    time: number,
    elapsed: number,
    delta: number,
    floor: number,
    away: number
  ) {
    const isReady = !this.picture || this.picture.userData.isLoaded;
    if (!this.isPlaced || !isReady || elapsed < this.delay) return;
    if (this.startTime < 0) this.startTime = time;

    this.group.visible = away < 1;
    this.element.style.visibility = away < 1 ? '' : 'hidden';
    if (!this.group.visible) return;

    // The group sits at the middle of the upper edge of the front.
    const progress = clamp01((time - this.startTime) / RISE_SECONDS);
    const hidden = Math.pow(1 - progress, 4) * (this.pictureHeight + 2);
    const above = (this.head.y - floor + 1) / this.front.normal.z;
    const down = hidden + smooth(away) * above;
    this.group.position.copy(this.head);
    this.group.translateY(-down);
    // Keeps the links on the page where their icons are.
    const offset = window.scrollY + down / this.perPixel;
    this.element.style.transform = `translateY(${offset}px)`;
    this.cut.constant = -(floor + FLOOR_CUT);

    const total = this.pictureHeight + ROOT;
    this.body.scale.set(this.spot.half * 2, total, DEPTH);
    this.body.position.set(0, -total / 2, -DEPTH / 2);
    if (this.picture) {
      this.picture.scale.set(this.spot.half * 2, this.pictureHeight, 1);
      this.picture.position.set(0, -this.pictureHeight / 2, 0.01);
    }
    this.placeIcons(delta);
  }

  /** Puts each icon where its link is on the element. */
  private placeIcons(delta: number) {
    const { perPixel } = this;
    const slab = this.element.getBoundingClientRect();
    for (const icon of this.icons) {
      const rect = icon.link.getBoundingClientRect();
      icon.hover +=
        ((icon.isHovered ? 1 : 0) - icon.hover) * (1 - Math.exp(-delta * 12));
      const size = icon.link.offsetWidth * perPixel * (1 + icon.hover * 0.12);
      icon.mesh.scale.set(
        size,
        size,
        ICON_DEPTH + icon.hover * (ICON_DEPTH_HOVER - ICON_DEPTH)
      );
      icon.mesh.position.set(
        (rect.left + rect.width / 2 - slab.left - slab.width / 2) * perPixel,
        (slab.top - rect.top - rect.height / 2) * perPixel,
        0
      );
      const [front] = icon.mesh.material;
      front.color.copy(ICON_COLOR).lerp(ICON_HOVER_COLOR, icon.hover);
    }
  }

  /** Cuts the icon of a link out of a dark block, one unit wide. */
  private addIcon(link: HTMLElement) {
    const outline = link.querySelector('path')?.getAttribute('d');
    if (!outline) return;

    const { paths } = new SVGLoader().parse(
      `<svg xmlns="http://www.w3.org/2000/svg"><path d="${outline}"/></svg>`
    );
    const geometry = new ExtrudeGeometry(
      paths.flatMap((path) => path.toShapes()),
      { depth: 1, bevelEnabled: false, curveSegments: 8 }
    );
    // SVGs count downwards, so turn it over instead of mirroring it.
    geometry.rotateX(Math.PI);
    geometry.center();
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const scale = 1 / Math.max(max.x - min.x, max.y - min.y);
    geometry.scale(scale, scale, 1);
    geometry.translate(0, 0, 0.5);

    const shared = { clippingPlanes: [this.cut] };
    const mesh = new Mesh(geometry, [
      new MeshBasicMaterial({ ...shared, color: ICON_COLOR, fog: false }),
      new MeshStandardMaterial({ ...shared, color: ICON_SIDE_COLOR }),
    ]);
    this.group.add(mesh);

    const icon: Icon = { link, mesh, isHovered: false, hover: 0 };
    this.icons.push(icon);
    const enter = () => (icon.isHovered = true);
    // Only for the keyboard, a clicked link would stay highlighted.
    const focus = () => (icon.isHovered = link.matches(':focus-visible'));
    const leave = () => (icon.isHovered = false);
    const events = [
      ['pointerenter', enter],
      ['focus', focus],
      ['pointerleave', leave],
      ['blur', leave],
    ] as const;
    events.forEach(([name, handler]) => link.addEventListener(name, handler));
    this.cleanups.push(() =>
      events.forEach(([name, handler]) =>
        link.removeEventListener(name, handler)
      )
    );
  }

  dispose() {
    this.cleanups.forEach((cleanup) => cleanup());
    this.element.style.transform = '';
    this.element.style.visibility = '';
    this.icons.forEach(({ mesh }) => {
      mesh.geometry.dispose();
      mesh.material.forEach((material) => material.dispose());
    });
    this.body.geometry.dispose();
    this.body.material.forEach((material) => material.dispose());
    this.picture?.geometry.dispose();
    this.picture?.material.map?.dispose();
    this.picture?.material.dispose();
  }

  private loadPicture(image: string) {
    const map = new TextureLoader().load(image, ({ image: loaded }) => {
      this.pictureAspect = loaded.width / loaded.height;
      picture.userData.isLoaded = true;
      this.cropPicture();
    });
    map.colorSpace = SRGBColorSpace;
    const picture = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ map, fog: false, clippingPlanes: [this.cut] })
    );
    this.picture = picture;
    this.group.add(picture);
  }

  /** The same as `object-fit: cover`. */
  private cropPicture() {
    const map = this.picture?.material.map;
    if (!map || !this.pictureHeight) return;
    const aspect = (this.spot.half * 2) / this.pictureHeight;
    const x = Math.min(1, aspect / this.pictureAspect);
    const y = Math.min(1, this.pictureAspect / aspect);
    map.repeat.set(x, y);
    map.offset.set((1 - x) / 2, (1 - y) / 2);
  }

  /** From a point on the screen (0..1) to a plane in the scene. */
  private cast(camera: Camera, x: number, y: number, plane: Plane) {
    this.raycaster.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
    return this.raycaster.ray.intersectPlane(plane, new Vector3());
  }
}
