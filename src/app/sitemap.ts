import type { MetadataRoute } from 'next';
import { site } from '../helper/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/maxpie', '/maxpie/privacy'].map((path) => ({
    url: `${site.url}${path}`,
  }));
}
