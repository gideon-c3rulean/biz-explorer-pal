import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { exampleListingsOptions } from '@/lib/public-listings-query';
import { pageMeta } from '@/lib/seo';
import { BrokerAcquisitionPage } from '@/components/site/BrokerAcquisitionPage';

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(exampleListingsOptions()),
  head: () => pageMeta({
    title: 'Utopia.Broker — The workspace for business brokers',
    description: 'Workspace for business brokers: deal packs, buyer-book matching and branded listings. Free broker account. Try the interactive demo.',
    path: '/',
  }),
  component: Home,
});

function Home() {
  const { data } = useSuspenseQuery(exampleListingsOptions());
  return <BrokerAcquisitionPage examples={data} />;
}
