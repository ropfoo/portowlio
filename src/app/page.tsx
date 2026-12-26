import { Metadata } from 'next';
import CubeField from '../components/CubeField/CubeField';
import ProfileData from '../components/ProfileData';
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
import { site } from '../helper/site';

export const metadata: Metadata = {
  title: `${site.name} | ${site.jobTitle}`,
  description: site.description,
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
      <ProfileData profiles={[intro.linkedInLink, intro.githubLink]} />
      <CubeField />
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
