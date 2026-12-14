/**
 * Owner-supplied trust content. Empty values render nothing.
 * There is no founder story.
 * Testimonials need a real name, written consent and approval. Hidden until 3.
 * Logo strip needs written permission. Hidden until 5.
 */

export const BROKER_TESTIMONIALS: Array<{
  name: string;
  quote: string;
  approved: boolean;
  consent: boolean;
}> = [];

export const BROKER_LOGOS: Array<{ name: string; imageUrl: string; permission: boolean }> = [];

export function visibleTestimonials() {
  return BROKER_TESTIMONIALS.filter(
    (item) => item.approved && item.consent && item.name.trim() && item.quote.trim(),
  );
}

export function visibleLogos() {
  return BROKER_LOGOS.filter((item) => item.permission && item.name.trim() && item.imageUrl.trim());
}
