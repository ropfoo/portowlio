import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ComponentPropsWithoutRef } from 'react';

interface SectionLinkProps extends ComponentPropsWithoutRef<'a'> {
  /** Id of a section on the home page, empty for its top. */
  section: string;
}

/**
 * Next's Link ignores a click when the address already has the same hash, so
 * nobody could go back to a section after scrolling away. The browser can.
 */
export default function SectionLink({ section, ...props }: SectionLinkProps) {
  const isHome = usePathname() === '/';
  return isHome ? (
    <a href={`#${section}`} {...props} />
  ) : (
    <Link href={`/#${section}`} {...props} />
  );
}
