import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { publicListingsOptions } from '@/lib/public-listings-query';
import { pageMeta } from '@/lib/seo';
import { BrokerAcquisitionPage } from '@/components/site/BrokerAcquisitionPage';
export const Route=createFileRoute('/')({
 loader:({context})=>context.queryClient.ensureQueryData(publicListingsOptions({})),
 head:()=>pageMeta({title:'Utopia.Broker — The growth platform for business brokers',description:'More buyers. More deals. Less time chasing. Create your free broker profile and grow with international listing exposure, buyer enquiries and intelligent deal management.',path:'/'}),
 component:Home,
});
function Home(){const {data}=useSuspenseQuery(publicListingsOptions({}));return <BrokerAcquisitionPage listings={data.items}/>;}
