import type { ReactNode } from 'react';
import { BakerShell } from '@/components/shell';

export default function Layout({ children }: { children: ReactNode }) {
  return <BakerShell>{children}</BakerShell>;
}
