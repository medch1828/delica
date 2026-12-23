import type { Metadata, Viewport } from 'next';
import { type ReactNode } from 'react';
import { Providers } from '@delica/ui/providers';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL!),
  title: { default: 'My kitchen', template: '%s · Delica Kitchen' },
  description: 'Orders, samples and earnings for the bakeries of Delica.',
  applicationName: 'Delica Kitchen',
  robots: { index: false },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Delica Kitchen', statusBarStyle: 'default' },
};
export const viewport: Viewport = { themeColor: '#563475', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh"><Providers><div data-area="baker" className="min-h-dvh bg-page">{children}</div></Providers></body>
    </html>
  );
}
