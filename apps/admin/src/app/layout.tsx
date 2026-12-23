import type { Metadata, Viewport } from 'next';
import { Suspense, type ReactNode } from 'react';
import { Providers } from '@delica/ui/providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL!),
  title: { default: 'Admin', template: '%s · Delica Admin' },
  description: 'The console of the Delica team.',
  applicationName: 'Delica Admin',
  robots: { index: false },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Delica Admin', statusBarStyle: 'default' },
};
export const viewport: Viewport = { themeColor: '#292033', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh"><Providers><div data-area="admin" className="min-h-dvh bg-page"><Suspense>{children}</Suspense></div></Providers></body>
    </html>
  );
}
