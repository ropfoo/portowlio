'use client';

import { mountCubes } from './mountCubes';

/**
 * Full screen canvas behind the home page. The page works without it: the
 * cubes only take over the images once `data-cubes` is "on" on <html>.
 */
export default function CubeField() {
  return (
    <canvas
      ref={mountCubes}
      aria-hidden
      className='pointer-events-none fixed top-0 left-0 h-lvh w-full opacity-0 transition-opacity duration-700'
    />
  );
}
