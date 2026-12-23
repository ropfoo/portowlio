import { PropsWithChildren } from 'react';

export const P: React.FC<PropsWithChildren> = ({ children }) => (
  <p className='text-sm font-bold xl:text-base'>{children}</p>
);

interface H1Props extends PropsWithChildren {
  /** Section titles look like an h1 but should not be one. */
  as?: 'h1' | 'h2';
}

export const H1: React.FC<H1Props> = ({ children, as: Tag = 'h1' }) => (
  <Tag className='mt-16 pb-5 text-[45px] font-bold transition-all md:pb-16 md:text-[70px] xl:pb-20 xl:text-[100px]'>
    {children}
  </Tag>
);

export const H3: React.FC<PropsWithChildren> = ({ children }) => (
  <h3 className='mb-3 text-3xl font-bold transition-all md:text-4xl'>
    {children}
  </h3>
);

export const H1Large: React.FC<H1Props> = ({ children, as: Tag = 'h1' }) => (
  <Tag className='relative h-10 text-[65px] font-bold transition-all md:text-[130px] md:leading-[6.5rem] xl:h-32 xl:text-[200px] xl:leading-[10rem]'>
    {children}
  </Tag>
);
