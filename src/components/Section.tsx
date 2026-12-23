import { PropsWithChildren } from 'react';
import clsx from 'clsx';
import { SectionData } from '../types';

export interface SectionProps {
  id?: string;
  sectionData?: SectionData;
}

interface MainSectionProps extends PropsWithChildren {
  id?: string;
  className?: string;
}

export const MainSection: React.FC<MainSectionProps> = ({
  children,
  id,
  className,
}) => (
  <section
    id={id}
    className={clsx('flex flex-col justify-center pb-36 md:pb-72', className)}
  >
    {children}
  </section>
);
