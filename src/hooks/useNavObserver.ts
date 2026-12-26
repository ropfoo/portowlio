import { usePathname } from 'next/navigation';
import { useSyncExternalStore } from 'react';

/** Part of the first screen that has to be scrolled away. */
const THRESHOLD = 0.8;

const subscribe = (onChange: () => void) => {
  window.addEventListener('scroll', onChange, { passive: true });
  window.addEventListener('resize', onChange);
  return () => {
    window.removeEventListener('scroll', onChange);
    window.removeEventListener('resize', onChange);
  };
};
const isPastIntro = () => window.scrollY > window.innerHeight * THRESHOLD;

/** Shows the navigation on subpages, and on the home page once the intro is scrolled past. */
export function useNavObserver() {
  const isHome = usePathname() === '/';
  const isPast = useSyncExternalStore(subscribe, isPastIntro, () => false);

  return { showNavigation: !isHome || isPast };
}
