import { useEffect } from 'react';
import { ATTRIBUTION_KEY } from '@/lib/acquisition';
export function AcquisitionAttribution() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(ATTRIBUTION_KEY)) return;
      const params = new URLSearchParams(window.location.search);
      const ref = document.referrer ? new URL(document.referrer) : null;
      const source = params.get('utm_source') || (ref && ref.origin !== window.location.origin ? 'referral' : 'direct');
      sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({ source: source.slice(0, 100), utm_source: params.get('utm_source')?.slice(0, 100), utm_medium: params.get('utm_medium')?.slice(0, 100), utm_campaign: params.get('utm_campaign')?.slice(0, 200), referring_url: ref ? `${ref.origin}${ref.pathname}`.slice(0, 500) : undefined, landing_page: window.location.pathname.slice(0, 500) }));
    } catch { /* attribution never blocks navigation */ }
  }, []);
  return null;
}
