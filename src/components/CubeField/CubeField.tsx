'use client';

import { useEffect, useRef } from 'react';

interface CubeFieldProps {
  /** Screenshots in the order of the project steps. */
  images: string[];
}

/**
 * Full screen canvas behind the home page. The page works without it: the
 * cubes only take over the images once `data-cubes` is "on" on <html>.
 */
export default function CubeField({ images }: CubeFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageKey = images.join('|');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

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
        const created = new CubeScene({
          canvas,
          images: imageKey ? imageKey.split('|') : [],
          isStatic,
          elements: {
            slabs: Array.from(
              document.querySelectorAll<HTMLElement>('[data-cubes-slab]')
            ),
            owl: anchor('owl'),
            wall: anchor('wall'),
            projects: anchor('projects'),
            contact: anchor('contact'),
            shots: Array.from(
              document.querySelectorAll<HTMLElement>('[data-cubes-shot]')
            ),
            steps: Array.from(
              document.querySelectorAll<HTMLElement>('[data-cubes-step]')
            ),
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
  }, [imageKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className='pointer-events-none fixed top-0 left-0 h-lvh w-full opacity-0 transition-opacity duration-700'
    />
  );
}
