'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { useNavObserver } from '../../hooks/useNavObserver';
import { OwlIcon } from '../icons/Owl/OwlIcon';
import { mainPadding } from '../Layout';
import NavbarLink from './NavbarLink';

export default function Navbar() {
  const { showNavigation } = useNavObserver();

  return (
    <nav
      inert={!showNavigation}
      className={clsx(
        'fixed top-0 z-10 flex w-full items-center justify-between py-5 font-bold',
        'bg-nightowl/80 backdrop-blur-md',
        'transition-transform duration-350 ease-in-out motion-reduce:transition-none',
        !showNavigation && '-translate-y-full',
        mainPadding
      )}
    >
      <Link href='/#' aria-label='Back to the top'>
        <OwlIcon />
      </Link>
      <div className='flex gap-5 sm:gap-10'>
        <NavbarLink href='/#about'>about me</NavbarLink>
        <NavbarLink href='/#projects'>projects</NavbarLink>
        <NavbarLink href='/#contact'>say hi</NavbarLink>
      </div>
    </nav>
  );
}
