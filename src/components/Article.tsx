import { PropsWithChildren } from 'react';

export const Article: React.FC<PropsWithChildren> = ({ children }) => (
  <article className='mb-5 w-full md:w-9/12'>{children}</article>
);
