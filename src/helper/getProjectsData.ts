import { readFile, readdir } from 'fs/promises';
import matter from 'gray-matter';
import { FeaturedProjectType, ProjectType } from '../types';

const PROJECTS_PATH = 'src/content/projects';

export async function getProjectsData(): Promise<ProjectType[]> {
  const projectFiles = (await readdir(PROJECTS_PATH)).filter((file) =>
    file.endsWith('.md')
  );

  const projects = await Promise.all(
    projectFiles.map(async (projectFile): Promise<ProjectType> => {
      const source = await readFile(`${PROJECTS_PATH}/${projectFile}`, 'utf8');
      const { data, content } = matter(source);

      return {
        id: projectFile.replace(/\.md$/, ''),
        title: data.title,
        description: content,
        tags: data.tags ?? [],
        order: data.order ?? Number.MAX_SAFE_INTEGER,
        featured: !!data.featured,
        tagline: data.tagline,
        link: data.link,
        linkLabel: data.linkLabel,
        githubLink: data.github,
        image: data.image,
        alt: data.alt,
        accent: data.accent,
      };
    })
  );

  return projects.sort((a, b) => a.order - b.order);
}

export function isFeatured(
  project: ProjectType
): project is FeaturedProjectType {
  return project.featured && !!project.image;
}
