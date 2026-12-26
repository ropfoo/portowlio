import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import { FeaturedProjectType } from '../../types';
import { LinkCTA } from '../Buttons';
import { H3 } from '../Text';
import ProjectTags from './ProjectTags';

interface ProjectStepProps {
  project: FeaturedProjectType;
}

export default function ProjectStep({ project }: ProjectStepProps) {
  return (
    <article
      data-cubes-step
      data-cubes-accent={project.accent}
      data-cubes-image={project.image}
      className='mb-24 flex flex-col justify-center story:mb-0 story:min-h-svh'
    >
      {/* Kept for screen readers when the cubes show the screenshot instead. */}
      <Image
        className='mb-6 w-full rounded-md story:sr-only'
        src={project.image}
        alt={project.alt ?? ''}
        width={1600}
        height={1000}
        sizes='(min-width: 768px) 60vw, 100vw'
      />
      <H3>{project.title}</H3>
      {project.tagline && (
        <p className='mb-4 font-bold text-jeanslight'>{project.tagline}</p>
      )}
      <div className='mb-6 space-y-3 [&_a]:underline [&_a]:underline-offset-4 [&_a]:transition-colors [&_a]:hover:text-jeanslight'>
        <ReactMarkdown>{project.description}</ReactMarkdown>
      </div>
      <ProjectTags tags={project.tags} />
      <div className='mt-8 flex flex-wrap items-center gap-6'>
        {project.link && (
          <LinkCTA href={project.link}>
            {project.linkLabel ?? 'have a look'}
          </LinkCTA>
        )}
        {project.githubLink && (
          <a
            href={project.githubLink}
            target='_blank'
            rel='noreferrer'
            className='font-bold transition-colors hover:text-jeanslight'
          >
            code<span className='sr-only'> of {project.title}</span>
          </a>
        )}
      </div>
    </article>
  );
}
