import { DisputeView } from '@delica/ui/disputes';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <DisputeView id={(await params).id} customer />;
}
