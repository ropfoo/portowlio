import SectionLink from './SectionLink';

interface NavbarLinkProps {
  children: string;
  section: string;
}

export default function NavbarLink({ children, section }: NavbarLinkProps) {
  return (
    <SectionLink
      section={section}
      className='relative transition-all duration-200 after:absolute after:block after:h-1 after:w-full after:origin-left after:scale-x-50 after:bg-stoneowl after:transition-all after:duration-300 hover:text-jeans hover:after:scale-x-100 hover:after:bg-jeans'
    >
      {children}
    </SectionLink>
  );
}
