import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import { FeaturedProjectType, ProjectType } from '../../types';
import ProjectRow from '../Projects/ProjectRow';
import ProjectStep from '../Projects/ProjectStep';
import { MainSection, SectionProps } from '../Section';
import { H1, H3 } from '../Text';

interface ProjectSectionProps extends SectionProps {
  featuredProjects: FeaturedProjectType[];
  otherProjects: ProjectType[];
}

export default function ProjectsSection({
  id,
  featuredProjects,
  otherProjects,
  sectionData,
}: ProjectSectionProps) {
  return (
    <MainSection id={id}>
      <H1 as='h2'>{sectionData?.title}</H1>
      {sectionData?.body && (
        <div className='max-w-md'>
          <ReactMarkdown>{sectionData.body}</ReactMarkdown>
        </div>
      )}

      <div
        data-cubes-anchor='projects'
        className='mt-16 story:mt-0 story:flex story:gap-12 xl:story:-mr-44'
      >
        <div className='story:w-5/12'>
          {featuredProjects.map((project) => (
            <ProjectStep key={project.id} project={project} />
          ))}
        </div>
        {/* The cubes build the screenshots here, see CubeField. */}
        <div className='sticky top-0 hidden h-svh items-center story:flex story:w-7/12'>
          <div
            data-cubes-anchor='wall'
            className='relative aspect-16/10 w-full'
          >
            {featuredProjects.map((project) => (
              <Image
                key={project.id}
                data-cubes-shot
                className='opacity-0 transition-opacity duration-150'
                src={project.image}
                alt=''
                fill
                sizes='60vw'
              />
            ))}
          </div>
        </div>
      </div>

      <div className='mt-24 md:mt-48'>
        <H3>more from the nest</H3>
        <ul className='mt-8 divide-y divide-snowowl/10 overflow-hidden rounded-md border border-snowowl/10 bg-nightowl/90 backdrop-blur-md'>
          {otherProjects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </ul>
      </div>
    </MainSection>
  );
}
