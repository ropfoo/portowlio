import ReactMarkdown from 'react-markdown';
import { site } from '../../helper/site';
import { ContactSectionData } from '../../types';
import { LinkCTA } from '../Buttons';
import { H1Large } from '../Text';

interface ContactSectionProps {
  id: string;
  sectionData: ContactSectionData;
}

export default function ContactSection({
  id,
  sectionData,
}: ContactSectionProps) {
  return (
    <section
      id={id}
      data-cubes-anchor='contact'
      className='flex min-h-svh flex-col items-center pt-32 text-center md:pt-40'
    >
      <div className='mb-20 md:mb-24'>
        <H1Large as='h2'>{sectionData.title}</H1Large>
      </div>
      <div className='mb-8 max-w-md'>
        <ReactMarkdown>{sectionData.body}</ReactMarkdown>
      </div>
      <LinkCTA href={`mailto:${sectionData.email}`}>write me</LinkCTA>
      <footer className='mt-auto pt-16 pb-8 text-sm text-mouse/80'>
        © {site.name}
      </footer>
    </section>
  );
}
