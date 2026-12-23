import { usePathname } from 'next/navigation';
import * as React from 'react';

/** Shows the navigation on subpages, and on the home page once the intro is scrolled past. */
export function useNavObserver(threshold = 0.8) {
  const isHome = usePathname() === '/';
  const [isPastIntro, setIsPastIntro] = React.useState(false);

  React.useEffect(() => {
    if (!isHome) return;

    const update = () =>
      setIsPastIntro(window.scrollY > window.innerHeight * threshold);

    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [threshold, isHome]);

  return { showNavigation: !isHome || isPastIntro };
}
