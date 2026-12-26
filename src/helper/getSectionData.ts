import { readFile } from 'fs/promises';
import matter from 'gray-matter';
import { ContactSectionData, IntroSectionData, SectionData } from '../types';

export async function getSectionData(
  type: 'about' | 'projects'
): Promise<SectionData> {
  const source = await readFile(`src/content/sections/${type}.md`, 'utf8');
  const { data, content } = matter(source);

  return {
    title: data.title,
    body: content,
  };
}
export async function getIntroSectionData(): Promise<IntroSectionData> {
  const source = await readFile(`src/content/sections/intro.md`, 'utf8');
  const { data, content } = matter(source);

  return {
    title: data.title,
    githubLink: data.github,
    linkedInLink: data.linkedIn,
    body: content,
  };
}

export async function getContactSectionData(): Promise<ContactSectionData> {
  const source = await readFile(`src/content/sections/contact.md`, 'utf8');
  const { data, content } = matter(source);

  return {
    title: data.title,
    email: data.email,
    body: content,
  };
}
