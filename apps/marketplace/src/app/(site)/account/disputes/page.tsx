import { DisputeList } from '@delica/ui/disputes';
import { PageTitle } from '@/components/page';

export default function Page() {
  return <><PageTitle title="Reported Problems">Cases you opened about an order.</PageTitle><DisputeList customer /></>;
}
