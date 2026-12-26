import '../styles/globals.css';
import { Metadata } from 'next';
import { Montserrat } from 'next/font/google';

import Layout from '../components/Layout';
import { site } from '../helper/site';

const montserrat = Montserrat({
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  // The same page is also reachable on preview addresses.
  alternates: { canonical: './' },
  openGraph: { type: 'website', url: './', siteName: site.name },
  twitter: { card: 'summary_large_image' },
};

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang='en'
      data-scroll-behavior='smooth'
      className={montserrat.className}
    >
      <body>
        <Layout>{children}</Layout>
      </body>
    </html>
  );
}
