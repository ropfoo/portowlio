import Image from 'next/image';
import ReactMarkdown from 'react-markdown';
import { LinkCTA } from '../Buttons';
import { H1Large } from '../Text';
import { GithubIcon } from '../icons/Github/GithubIcon';
import { LinkedinIcon } from '../icons/Linkedin/LinkdedInIcon';
import { IntroSectionData } from '../../types';

interface IntroSectionProps {
  sectionData: IntroSectionData;
}

export default function IntroSection({ sectionData }: IntroSectionProps) {
  const profiles = [
    { name: 'GitHub', href: sectionData.githubLink, Icon: GithubIcon },
    { name: 'LinkedIn', href: sectionData.linkedInLink, Icon: LinkedinIcon },
  ];

  const links = profiles.map(({ name, href, Icon }) => (
    <a
      key={name}
      className='group'
      href={href}
      target='_blank'
      rel='noreferrer'
      aria-label={name}
      data-cubes-icon
    >
      {/* On the slab the cubes build the icon, see Slab. */}
      <span className='block opacity-0 transition-transform duration-300 group-hover:scale-125 no-cubes:opacity-100'>
        <Icon size={36} />
      </span>
    </a>
  ));

  return (
    <section className='flex min-h-svh flex-col justify-between gap-8 pt-12 pb-[9svh] lg:flex-row lg:items-center lg:gap-5 lg:py-10'>
      <div className='min-w-0'>
        <div className='mb-14 md:mb-28 lg:mb-36 xl:mb-52'>
          <H1Large>{sectionData.title}</H1Large>
        </div>
        <article
          className='mb-8 max-w-md text-balance'
          data-cubes-anchor='intro'
        >
          <ReactMarkdown>{sectionData.body}</ReactMarkdown>
        </article>

        <div className='flex flex-wrap items-center gap-5'>
          <LinkCTA href='#about'>about me</LinkCTA>
          <LinkCTA href='#projects'>projects</LinkCTA>
        </div>
      </div>

      {/* With cubes these two only mark where the columns rise, see Slab. */}
      <div className='flex shrink-0 items-end justify-end gap-4 [--slab:clamp(12rem,calc(100svh-31rem),34rem)] lg:gap-5'>
        <div
          data-cubes-slab
          className='flex h-[max(9rem,calc(var(--slab)*0.55))] w-24 flex-col items-center justify-end gap-5 rounded-md pb-8 text-nightowl lg:h-72 lg:w-28 lg:gap-6 lg:pb-12 no-cubes:bg-snowowl'
        >
          {links}
        </div>
        <div
          data-cubes-slab
          data-cubes-image='/images/rp_team.jpg'
          className='relative h-(--slab) w-40 md:w-52 lg:h-[500px] lg:w-[150px] xl:h-[511px] xl:w-[200px]'
        >
          <Image
            className='pointer-events-none rounded-md object-cover opacity-0 select-none no-cubes:opacity-100'
            src='/images/rp_team.jpg'
            alt='Robert Pasdziernik'
            sizes='(min-width: 768px) 430px, 330px'
            fill
            loading='eager'
          />
        </div>
      </div>
    </section>
  );
}
