import {
  Color,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
} from 'three';

/** From the back to the front, so they blend in the right order. */
const LAYERS = [
  { z: -29, height: 12, strength: 0.92 },
  { z: -20, height: 8, strength: 0.76 },
  { z: -11, height: 5.5, strength: 0.45 },
];
const WIDTH = 90;

/** Thin mist that drifts between the hills, on a few planes behind another. */
export class Mist {
  group = new Group();
  private uniforms = {
    uColor: { value: new Color('#30506f') },
    uTime: { value: 0 },
    uAmount: { value: 0 },
  };
  /** Drawn once at the start, or the mist would halt the intro. */
  private isWarm = false;
  private layers: Mesh<PlaneGeometry, ShaderMaterial>[];

  constructor() {
    const geometry = new PlaneGeometry(1, 1);
    this.layers = LAYERS.map(({ z, height, strength }) => {
      const material = new ShaderMaterial({
        uniforms: {
          ...this.uniforms,
          uSize: { value: new Vector2(WIDTH, height) },
          uSeed: { value: z },
          uStrength: { value: strength },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uTime;
          uniform float uAmount;
          uniform float uStrength;
          uniform float uSeed;
          uniform vec2 uSize;
          varying vec2 vUv;
          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
          }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x),
              f.y
            );
          }
          void main() {
            vec2 place = vUv * uSize * vec2(0.09, 0.22) + vec2(uTime * 0.03 + uSeed, uSeed);
            float cloud = noise(place) * 0.65 + noise(place * 2.3 + 4.0) * 0.35;
            // Densest above the ground and gone well before the edges.
            float low = smoothstep(0.0, 0.3, vUv.y) * pow(1.0 - vUv.y, 1.6);
            float side = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
            float alpha = low * side * smoothstep(0.1, 0.9, cloud) * 1.8;
            // A little noise, dark gradients show bands otherwise.
            alpha += (hash(gl_FragCoord.xy) - 0.5) / 128.0 * step(0.004, alpha);
            gl_FragColor = vec4(uColor, clamp(alpha * uStrength * uAmount, 0.0, 1.0));
            #include <colorspace_fragment>
          }`,
        transparent: true,
        depthWrite: false,
      });
      const layer = new Mesh(geometry, material);
      layer.scale.set(WIDTH, height, 1);
      layer.position.set(0, height / 2 - 0.4, z);
      return layer;
    });
    this.layers.forEach((layer, i) => {
      layer.renderOrder = i;
      this.group.add(layer);
    });
  }

  /** `ground` is how far the landscape has moved up or down. */
  update(time: number, amount: number, ground: number) {
    this.uniforms.uTime.value = time;
    this.uniforms.uAmount.value = amount;
    this.group.position.y = ground;
    this.group.visible = amount > 0.001 || !this.isWarm;
    this.isWarm = true;
  }

  dispose() {
    this.layers.forEach(({ geometry, material }) => {
      geometry.dispose();
      material.dispose();
    });
  }
}
