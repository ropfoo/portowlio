import ReactMarkdown from 'react-markdown';
import { MainSection, SectionProps } from '../Section';
import { H1 } from '../Text';

export default function AboutSection({ id, sectionData }: SectionProps) {
  return (
    <MainSection id={id} className='min-h-svh'>
      <div className='flex flex-col-reverse gap-5 md:flex-row md:items-center md:gap-16 xl:-mr-32'>
        <div className='md:w-1/2'>
          <div className='whitespace-nowrap'>
            <H1 as='h2'>{sectionData?.title}</H1>
          </div>
          {sectionData?.body && (
            <article className='mb-5'>
              <ReactMarkdown>{sectionData.body}</ReactMarkdown>
            </article>
          )}
        </div>
        {/* The cubes gather here and turn into the owl. */}
        <div
          data-cubes-anchor='owl'
          className='mx-auto mt-24 h-[38svh] w-10/12 md:mt-0 md:h-[60svh] md:w-1/2'
        />
      </div>
    </MainSection>
  );
}
