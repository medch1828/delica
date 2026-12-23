import type { NextConfig } from 'next';
import { URLS, appConfig } from '@delica/ui/next-config';

export default appConfig('marketplace', {
  // The kitchen and the console used to be part of this website.
  redirects: async () => [
    { source: '/baker/:path*', destination: `${URLS.kitchen}/:path*`, permanent: false },
    ...(process.env.NODE_ENV === 'production' ? [] : [{ source: '/admin/:path*', destination: `${URLS.admin}/:path*`, permanent: false }]),
  ],
}) satisfies NextConfig;
