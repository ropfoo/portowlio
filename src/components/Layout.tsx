import { ReactNode } from 'react';
import Navbar from './Navbar/Navbar';

export const mainPadding = 'px-5 sm:px-24 md:px-24 lg:px-36 xl:px-60 2xl:px-96';

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  return (
    <>
      <Navbar />
      <main className={`relative z-1 ${mainPadding}`}>{children}</main>
    </>
  );
}
