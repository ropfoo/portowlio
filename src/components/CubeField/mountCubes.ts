/**
 * Runs the cubes on a canvas, made to be used as its `ref`. React calls the
 * returned function when the canvas leaves the page.
 */
export function mountCubes(canvas: HTMLCanvasElement) {
  const root = document.documentElement;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scene: { dispose: () => void } | null = null;
  let run = 0;

  const stop = () => {
    run++;
    scene?.dispose();
    scene = null;
    delete root.dataset.cubes;
  };

  const start = async () => {
    const current = ++run;
    const isStatic = motion.matches;
    try {
      // three.js is big, so it loads after the page itself.
      const { CubeScene } = await import('./CubeScene');
      if (current !== run) return;

      const anchor = (name: string) =>
        document.querySelector<HTMLElement>(`[data-cubes-anchor='${name}']`);
      const steps = Array.from(
        document.querySelectorAll<HTMLElement>('[data-cubes-step]')
      );
      const created = new CubeScene({
        canvas,
        images: steps.map(({ dataset }) => dataset.cubesImage ?? ''),
        isStatic,
        elements: {
          slabs: Array.from(
            document.querySelectorAll<HTMLElement>('[data-cubes-slab]')
          ),
          intro: anchor('intro'),
          owl: anchor('owl'),
          wall: anchor('wall'),
          projects: anchor('projects'),
          contact: anchor('contact'),
          shots: Array.from(
            document.querySelectorAll<HTMLElement>('[data-cubes-shot]')
          ),
          steps,
        },
      });
      scene = created;
      root.dataset.cubes = isStatic ? 'off' : 'on';
      created.start();
      canvas.style.opacity = '1';
    } catch (error) {
      // No WebGL: the page keeps its plain images.
      root.dataset.cubes = 'off';
      console.warn('Cube field is not available', error);
    }
  };

  const restart = () => {
    stop();
    start();
  };

  start();
  motion.addEventListener('change', restart);
  return () => {
    motion.removeEventListener('change', restart);
    stop();
  };
}
