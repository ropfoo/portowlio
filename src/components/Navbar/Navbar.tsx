'use client';

import clsx from 'clsx';
import { useNavObserver } from '../../hooks/useNavObserver';
import { OwlIcon } from '../icons/Owl/OwlIcon';
import { mainPadding } from '../Layout';
import NavbarLink from './NavbarLink';
import SectionLink from './SectionLink';

export default function Navbar() {
  const { showNavigation } = useNavObserver();

  return (
    <nav
      inert={!showNavigation}
      className={clsx(
        'fixed top-0 z-10 flex w-full items-center justify-between py-5 font-bold',
        // Fades out at the bottom, the light behind it would show an edge.
        'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:-bottom-8 before:-z-1',
        // No blur on phones, it would be redone for every frame of the cubes.
        'before:bg-nightowl/90 before:mask-b-from-50% md:before:bg-nightowl/80 md:before:backdrop-blur-md',
        'transition-transform duration-350 ease-in-out motion-reduce:transition-none',
        !showNavigation && '-translate-y-full',
        mainPadding
      )}
    >
      <SectionLink section='' aria-label='Back to the top'>
        <OwlIcon />
      </SectionLink>
      <div className='flex gap-5 sm:gap-10'>
        <NavbarLink section='about'>about me</NavbarLink>
        <NavbarLink section='projects'>projects</NavbarLink>
        <NavbarLink section='contact'>say hi</NavbarLink>
      </div>
    </nav>
  );
}
