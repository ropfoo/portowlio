import {
  AdditiveBlending,
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';

/** Soft light that hangs in the air, drawn as a gradient on a plane. */
export class Glow {
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;

  /** Follows later changes of the given colour. */
  constructor(color: Color, isInFront = false) {
    const material = new ShaderMaterial({
      uniforms: { uColor: { value: color }, uStrength: { value: 0 } },
      vertexShader: `
        varying vec2 vPoint;
        void main() {
          vPoint = position.xy * 2.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec2 vPoint;
        void main() {
          float edge = max(1.0 - length(vPoint), 0.0);
          float light = edge * edge;
          // A little noise, dark gradients show bands otherwise.
          float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          // Mixed in display space, linear light would fade out too abruptly.
          vec3 color = pow(uColor, vec3(1.0 / 2.2)) * light * uStrength + (noise - 0.5) / 255.0 * step(0.001, light);
          gl_FragColor = vec4(max(color, 0.0), 1.0);
        }`,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: !isInFront,
    });
    this.mesh = new Mesh(new PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
  }

  set strength(value: number) {
    this.mesh.material.uniforms.uStrength.value = value;
    this.mesh.visible = value > 0.002;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
