import type { ReactNode } from 'react';
import { Footer, Header, HelpPill, MobileTabs } from '@/components/chrome';

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <a href="#content" className="sr-only z-50 rounded-control bg-primary px-4 py-2 text-white focus:not-sr-only focus:absolute focus:top-2 focus:left-2">Skip to content</a>
      <Header />
      <main id="content" className="flex-1">{children}</main>
      <Footer />
      <HelpPill />
      <MobileTabs />
    </div>
  );
}
