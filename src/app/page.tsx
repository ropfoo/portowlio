import { Metadata } from 'next';
import CubeField from '../components/CubeField/CubeField';
import AboutSection from '../components/Sections/AboutSection';
import ContactSection from '../components/Sections/ContactSection';
import IntroSection from '../components/Sections/IntroSection';
import ProjectsSection from '../components/Sections/ProjectsSection';
import { getProjectsData, isFeatured } from '../helper/getProjectsData';
import {
  getContactSectionData,
  getIntroSectionData,
  getSectionData,
} from '../helper/getSectionData';

export const metadata: Metadata = {
  title: 'Portfolio | Robert Pasdziernik',
  description:
    'Robert Pasdziernik, a product engineer from Cologne building apps end to end.',
};

export default async function Main() {
  const [projects, intro, about, projectsIntro, contact] = await Promise.all([
    getProjectsData(),
    getIntroSectionData(),
    getSectionData('about'),
    getSectionData('projects'),
    getContactSectionData(),
  ]);
  const featuredProjects = projects.filter(isFeatured);
  const otherProjects = projects.filter((project) => !isFeatured(project));

  return (
    <>
      <CubeField images={featuredProjects.map(({ image }) => image)} />
      <div className='relative'>
        <IntroSection sectionData={intro} />
        <AboutSection id='about' sectionData={about} />
        <ProjectsSection
          id='projects'
          featuredProjects={featuredProjects}
          otherProjects={otherProjects}
          sectionData={projectsIntro}
        />
        <ContactSection id='contact' sectionData={contact} />
      </div>
    </>
  );
}
