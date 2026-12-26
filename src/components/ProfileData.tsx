import { site } from '../helper/site';

interface ProfileDataProps {
  /** Other pages about the same person. */
  profiles: string[];
}

/** Tells search engines whose page this is, see https://schema.org/ProfilePage */
export default function ProfileData({ profiles }: ProfileDataProps) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: site.url,
    mainEntity: {
      '@type': 'Person',
      name: site.name,
      jobTitle: site.jobTitle,
      description: site.description,
      url: site.url,
      image: `${site.url}/images/rp_team.jpg`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Cologne',
        addressCountry: 'DE',
      },
      sameAs: profiles,
    },
  };
  return (
    <script
      type='application/ld+json'
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, '\\u003c'),
      }}
    />
  );
}
