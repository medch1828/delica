import { Container } from '@/components/page';
import { LoadingRows } from '@delica/ui';

export default function Loading() {
  return <Container className="py-8"><div role="status" aria-label="Loading"><LoadingRows className="h-48" /></div></Container>;
}
