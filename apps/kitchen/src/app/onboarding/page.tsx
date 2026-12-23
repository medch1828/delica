'use client';
import { OnboardingPage } from '@/components/kitchen';
import { Guard } from '@delica/ui/guard';

export default function Page() {
  return <Guard roles={['owner']} login="/login">{() => <OnboardingPage />}</Guard>;
}
