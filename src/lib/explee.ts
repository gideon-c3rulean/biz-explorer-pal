import { z } from 'zod';

export const EXPLEE_SOURCE = 'explee' as const;
export const EXPLEE_SESSION_COOKIE = 'utopia_explee_onboarding';
export const EXPLEE_SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export const customerTypeSchema = z.enum(['broker', 'private_seller']);
export type ExpleeCustomerType = z.infer<typeof customerTypeSchema>;

const countrySchema = z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, 'Choose a supported country.');
const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.').max(255);
const optionalWebsiteSchema = z.union([
  z.literal(''),
  z.string().trim().url('Enter a full website address, including https://.').max(500),
]).optional();

export const brokerIdentificationSchema = z.object({
  brokerName: z.string().trim().min(2).max(120),
  firmName: z.string().trim().min(2).max(160),
  country: countrySchema,
  email: emailSchema,
  website: optionalWebsiteSchema,
  brokerType: z.enum(['independent', 'small_brokerage', 'multi_broker', 'franchise_network', 'other_intermediary']),
  activeListings: z.number().int().min(0).max(10_000).optional(),
});

export const privateSellerIdentificationSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  ownerName: z.string().trim().min(2).max(120),
  email: emailSchema,
  country: countrySchema,
  locationCity: z.string().trim().min(2).max(120),
  locationState: z.string().trim().max(120).optional(),
});

const moneySchema = z.number().int().min(-1_000_000_000_000_000).max(1_000_000_000_000_000);

export function majorUnitsToCents(value: string): number | null {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}

export function centsToMajorUnits(value: number | null): string {
  return value === null ? '' : String(value / 100);
}

export const privateListingInputSchema = privateSellerIdentificationSchema.extend({
  industry: z.string().trim().min(2).max(120),
  description: z.string().trim().max(8_000),
  askingPriceCents: z.number().int().min(0).max(1_000_000_000_000_000).nullable(),
  revenueCents: moneySchema.nullable(),
  ebitdaCents: moneySchema.nullable(),
  employees: z.number().int().min(0).max(1_000_000).nullable(),
  establishedYear: z.number().int().min(1800).max(2100).nullable(),
  isConfidential: z.boolean(),
});

export const generatedPrivateListingSchema = z.object({
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().min(20).max(8_000),
  industry: z.string().trim().min(2).max(120),
  highlights: z.array(z.string().trim().min(2).max(240)).max(6),
  searchKeywords: z.array(z.string().trim().min(2).max(60)).max(12),
  seoTitle: z.string().trim().min(5).max(65),
  seoDescription: z.string().trim().min(20).max(160),
  completenessChecks: z.array(z.string().trim().min(2).max(240)).max(8),
});

export type BrokerIdentification = z.infer<typeof brokerIdentificationSchema>;
export type PrivateSellerIdentification = z.infer<typeof privateSellerIdentificationSchema>;
export type PrivateListingInput = z.infer<typeof privateListingInputSchema>;
export type GeneratedPrivateListing = z.infer<typeof generatedPrivateListingSchema>;

export type PrivateListingPreview = GeneratedPrivateListing & {
  suppliedFacts: Pick<PrivateListingInput,
    | 'businessName'
    | 'locationCity'
    | 'locationState'
    | 'country'
    | 'askingPriceCents'
    | 'revenueCents'
    | 'ebitdaCents'
    | 'employees'
    | 'establishedYear'
    | 'isConfidential'
  >;
  generatedContentNotice: string;
  publicationStatus: 'preview_only';
};

export function privateListingCompletenessChecks(input: PrivateListingInput): string[] {
  const checks: string[] = [];
  if (input.askingPriceCents === null) checks.push('Confirm the asking price or whether the advertisement should use POA.');
  if (input.revenueCents === null) checks.push('Confirm annual revenue before publication, or explicitly omit it from the advertisement.');
  if (input.ebitdaCents === null) checks.push('Confirm EBITDA before publication, or explicitly omit it from the advertisement.');
  if (input.description.trim().length < 80) checks.push('Add substantiated operating detail so buyers can understand the business.');
  if (input.isConfidential) checks.push('Confirm the public copy does not identify the confidential business.');
  checks.push('Confirm customer concentration, assets, premises, staffing and applicable licensing before publication.');
  return checks;
}

export function buildPrivateListingPreview(
  input: PrivateListingInput,
  generated: GeneratedPrivateListing,
): PrivateListingPreview {
  return {
    ...generatedPrivateListingSchema.parse(generated),
    completenessChecks: privateListingCompletenessChecks(input),
    suppliedFacts: {
      businessName: input.businessName,
      locationCity: input.locationCity,
      locationState: input.locationState,
      country: input.country,
      askingPriceCents: input.askingPriceCents,
      revenueCents: input.revenueCents,
      ebitdaCents: input.ebitdaCents,
      employees: input.employees,
      establishedYear: input.establishedYear,
      isConfidential: input.isConfidential,
    },
    generatedContentNotice: 'Descriptive text is AI-generated from your supplied information. Review it carefully; financial and business facts remain separately supplied by you.',
    publicationStatus: 'preview_only',
  };
}

export const expleeSessionPayloadSchema = z.object({
  broker: z.object({
    identification: brokerIdentificationSchema.partial().optional(),
    workspacePreviewed: z.boolean().optional(),
  }).strict().optional(),
  privateSeller: z.object({
    identification: privateSellerIdentificationSchema.partial().optional(),
    listingInput: privateListingInputSchema.optional(),
    generatedListing: generatedPrivateListingSchema.optional(),
    vendorApprovedAt: z.string().datetime().optional(),
  }).strict().optional(),
}).strict();

export type ExpleeSessionPayload = z.infer<typeof expleeSessionPayloadSchema>;
export type ExpleeSessionView = {
  customerType: ExpleeCustomerType | null;
  country: string;
  payload: ExpleeSessionPayload;
  expiresAt: string;
  hasAccount: boolean;
  status: 'active' | 'completed' | 'revoked';
  fulfilledListingId: string | null;
};

export const expleeEventNames = [
  'customer_type_selected',
  'business_identification_started',
  'business_identification_completed',
  'broker_workspace_previewed',
  'broker_portfolio_imported',
  'private_listing_generated',
  'private_listing_previewed',
  'pricing_viewed',
  'checkout_started',
  'account_created',
  'payment_succeeded',
  'payment_failed',
  'subscription_activated',
  'listing_approved',
  'listing_published',
  'onboarding_completed',
] as const;

export const expleeEventNameSchema = z.enum(expleeEventNames);
export type ExpleeEventName = z.infer<typeof expleeEventNameSchema>;

