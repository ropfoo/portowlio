/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async redirects() {
    // Rhymate moved to digitowly.com, older app versions may still link here.
    return [
      {
        source: '/rhymate',
        destination: 'https://www.digitowly.com/rhymate/',
        permanent: true,
      },
      {
        source: '/rhymate/privacy',
        destination: 'https://www.digitowly.com/rhymate/privacy/',
        permanent: true,
      },
    ];
  },
}

module.exports = nextConfig
