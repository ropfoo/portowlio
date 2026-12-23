export interface ProjectType {
  id: string;
  title: string;
  description: string;
  tags: string[];
  order: number;
  featured: boolean;
  tagline?: string;
  link?: string;
  linkLabel?: string;
  githubLink?: string;
  image?: string;
  alt?: string;
  /** Colours the light around the cubes while the project is shown. */
  accent?: string;
}

/** A project with a screenshot, shown large on the cube wall. */
export interface FeaturedProjectType extends ProjectType {
  featured: true;
  image: string;
}

export interface SectionData {
  title: string;
  body: string;
}

export interface IntroSectionData extends SectionData {
  githubLink: string;
  linkedInLink: string;
}

export interface ContactSectionData extends SectionData {
  email: string;
}
