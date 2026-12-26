import ReactMarkdown from 'react-markdown';
import { ProjectType } from '../../types';
import { ExternalIcon } from '../icons/External/ExternalIcon';

interface ProjectRowProps {
  project: ProjectType;
}

export default function ProjectRow({ project }: ProjectRowProps) {
  const href = project.link ?? project.githubLink;

  return (
    <li className='group relative grid gap-x-8 gap-y-1 px-5 py-5 transition-colors has-[a]:hover:bg-stoneowl/60 md:grid-cols-[10rem_1fr_1.5rem] md:px-8 md:py-6'>
      <h4 className='text-xl font-bold'>
        {href ? (
          <a
            href={href}
            target='_blank'
            rel='noreferrer'
            className='-outline-offset-4 after:absolute after:inset-0'
          >
            {project.title}
          </a>
        ) : (
          project.title
        )}
      </h4>
      <div>
        <div className='[&_p]:text-base [&_p]:leading-normal'>
          <ReactMarkdown>{project.description}</ReactMarkdown>
        </div>
        <span className='mt-1 block text-sm font-bold text-snowowl/65'>
          {project.tags.join(' · ')}
        </span>
      </div>
      {href && (
        <span
          aria-hidden
          className='absolute top-6.5 right-5 transition-all duration-300 group-hover:translate-x-1 group-hover:-translate-y-1 group-hover:text-jeanslight md:static md:mt-1.5'
        >
          <ExternalIcon />
        </span>
      )}
    </li>
  );
}
