import { ReactNode } from 'react';

interface LinkCTAProps {
  href: string;
  children: ReactNode;
}

export function LinkCTA({ href, children }: LinkCTAProps) {
  const isExternal = href.startsWith('http');
  return (
    <a
      href={href}
      {...(isExternal && { target: '_blank', rel: 'noreferrer' })}
      className='inline-block w-fit rounded-md bg-snowowl px-5 py-2 font-bold text-nightowl shadow-lg shadow-snowowl/40 transition-all duration-300 hover:bg-jeans hover:shadow-xl hover:shadow-jeans/50'
    >
      {children}
    </a>
  );
}
