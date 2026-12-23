import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@delica/ui/providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL!),
  title: { default: 'Delica — Custom pastries from independent Algerian bakers', template: '%s · Delica' },
  description: 'Request custom cakes and event assortments from trusted Algerian bakeries, approve sample photos and follow every order.',
  applicationName: 'Delica',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Delica', statusBarStyle: 'default' },
  openGraph: { siteName: 'Delica', images: ['/seed/hero-spread.jpg'] },
};
export const viewport: Viewport = { themeColor: '#563475', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh"><Providers>{children}</Providers></body>
    </html>
  );
}
