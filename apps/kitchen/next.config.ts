import type { NextConfig } from 'next';
import { appConfig } from '@delica/ui/next-config';

export default appConfig('kitchen', {
  // Older notifications link to /baker/...
  redirects: async () => [
    { source: '/baker', destination: '/', permanent: false },
    { source: '/baker/:path*', destination: '/:path*', permanent: false },
  ],
}) satisfies NextConfig;
