import Link from 'next/link';

interface NavbarLinkProps {
  children: string;
  href: string;
}

export default function NavbarLink({ children, href }: NavbarLinkProps) {
  return (
    <Link
      href={href}
      className='relative transition-all duration-200 after:absolute after:block after:h-1 after:w-full after:origin-left after:scale-x-50 after:bg-stoneowl after:transition-all after:duration-300 hover:text-jeans hover:after:scale-x-100 hover:after:bg-jeans'
    >
      {children}
    </Link>
  );
}
