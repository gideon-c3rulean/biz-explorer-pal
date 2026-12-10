import { createFileRoute, notFound } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { BrokerAcquisitionPage } from '@/components/site/BrokerAcquisitionPage';
import { getCountryBySlug, ENABLED_COUNTRIES, countrySlug } from '@/lib/geo';
import { publicListingsOptions } from '@/lib/public-listings-query';
import { pageMeta, SITE_URL } from '@/lib/seo';
import { BROKER_MARKET_GUIDANCE } from '@/lib/broker-growth';
export const Route=createFileRoute('/for-brokers/$country')({
 beforeLoad:({params})=>{if(!getCountryBySlug(params.country))throw notFound();},
 loader:({context,params})=>{const c=getCountryBySlug(params.country);if(!c)throw notFound();return context.queryClient.ensureQueryData(publicListingsOptions({country:c.code}));},
 head:({params})=>{const c=getCountryBySlug(params.country);if(!c)return {};const path=`/for-brokers/${countrySlug(c)}`;const h=pageMeta({title:`Business broker growth platform in ${c.name} — Utopia.Broker`,description:`${BROKER_MARKET_GUIDANCE[c.code]?.focus} Create your free branded broker profile, manage listings in ${c.currency} and explore buyer matching.`,path});return {...h,links:[{rel:'canonical',href:SITE_URL+path},...ENABLED_COUNTRIES.map(m=>({rel:'alternate',hreflang:`en-${m.code}`,href:`${SITE_URL}/for-brokers/${countrySlug(m)}`}))]};},
 component:MarketBrokers,
});
function MarketBrokers(){const c=getCountryBySlug(Route.useParams().country);const {data}=useSuspenseQuery(publicListingsOptions({country:c?.code}));if(!c)return null;return <BrokerAcquisitionPage market={c} listings={data.items}/>;}