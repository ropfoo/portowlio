import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  PerspectiveCamera,
  Points,
  ShaderMaterial,
} from 'three';
import { createRandom } from './layouts';

const COUNT = 70;
/** Behind the landscape, so the mountains cover them. */
const DISTANCE = 90;

/** A few faint stars that keep their place in the sky. */
export class Stars {
  points: Points<BufferGeometry, ShaderMaterial>;

  constructor(pixelRatio: number) {
    const random = createRandom(21);
    const places = new Float32Array(COUNT * 3);
    const looks = new Float32Array(COUNT * 2);
    for (let i = 0; i < COUNT; i++) {
      places[i * 3] = random() * 2 - 1;
      // High up only, between lines of text they would look like dots.
      places[i * 3 + 1] = 0.3 + random() * 0.7;
      // Most are tiny, only a few stand out.
      looks[i * 2] = random() ** 4;
      looks[i * 2 + 1] = random() * Math.PI * 2;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(places, 3));
    geometry.setAttribute('aLook', new BufferAttribute(looks, 2));

    const material = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStrength: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute vec2 aLook;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vLight;
        void main() {
          vLight = (0.3 + aLook.x * 0.55) * (0.8 + 0.2 * sin(uTime * 0.7 + aLook.y));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (1.6 + aLook.x * 1.4) * uPixelRatio;
        }`,
      fragmentShader: `
        uniform float uStrength;
        varying float vLight;
        void main() {
          float dot = smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * dot * vLight * uStrength, 1.0);
        }`,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
  }

  update(camera: PerspectiveCamera, time: number, strength: number) {
    const half = Math.tan((camera.fov * Math.PI) / 360) * DISTANCE;
    this.points.position.set(0, 0, -DISTANCE).applyMatrix4(camera.matrixWorld);
    this.points.quaternion.copy(camera.quaternion);
    // Spread over a wide sky, a phone simply sees fewer of them.
    this.points.scale.set(half * Math.max(camera.aspect, 1.6), half, 1);
    this.points.material.uniforms.uTime.value = time;
    this.points.material.uniforms.uStrength.value = strength;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
