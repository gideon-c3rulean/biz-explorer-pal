import { createServerFn } from '@tanstack/react-start';
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server';
import { GatewayError, streamResponse } from '@lovable.dev/ai-gateway';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import {
  EXPLEE_SESSION_COOKIE,
  EXPLEE_SESSION_TTL_SECONDS,
  brokerIdentificationSchema,
  buildPrivateListingPreview,
  customerTypeSchema,
  expleeSessionPayloadSchema,
  generatedPrivateListingSchema,
  privateListingInputSchema,
  privateSellerIdentificationSchema,
  type ExpleeSessionPayload,
} from './explee';

type AdminClient = SupabaseClient<Database>;
type SessionRow = Database['public']['Tables']['explee_onboarding_sessions']['Row'];

type SafeExpleeSession = {
  customerType: 'broker' | 'private_seller' | null;
  country: string;
  payload: ExpleeSessionPayload;
  expiresAt: string;
  hasAccount: boolean;
  status: 'active' | 'completed' | 'revoked';
  fulfilledListingId: string | null;
};

function safeSession(row: SessionRow): SafeExpleeSession {
  return {
    customerType: row.customer_type === 'broker' || row.customer_type === 'private_seller' ? row.customer_type : null,
    country: row.country,
    payload: expleeSessionPayloadSchema.parse(row.payload ?? {}),
    expiresAt: row.expires_at,
    hasAccount: Boolean(row.user_id),
    status: row.status === 'completed' || row.status === 'revoked' ? row.status : 'active',
    fulfilledListingId: row.fulfilled_listing_id,
  };
}

async function hashToken(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function createToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function currentSession(client: AdminClient, expectedType?: 'broker' | 'private_seller') {
  const token = getCookie(EXPLEE_SESSION_COOKIE);
  if (!token) throw new Error('Start your Explee onboarding session first.');
  const tokenHash = await hashToken(token);
  const { data, error } = await client
    .from('explee_onboarding_sessions')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (error) throw new Error('Unable to resume your onboarding session.');
  if (!data || data.status !== 'active' || new Date(data.expires_at).getTime() <= Date.now()) {
    deleteCookie(EXPLEE_SESSION_COOKIE, { path: '/' });
    throw new Error('Your onboarding session has expired. Please start again.');
  }
  if (expectedType && data.customer_type !== expectedType) throw new Error('Choose the correct customer journey first.');
  return { row: data, tokenHash };
}

async function mutateSession(
  client: AdminClient,
  tokenHash: string,
  expectedType: 'broker' | 'private_seller',
  payload: ExpleeSessionPayload,
  eventName: Database['public']['Tables']['explee_funnel_events']['Insert']['event_name'],
) {
  const { error } = await client.rpc('mutate_explee_session', {
    p_token_hash: tokenHash,
    p_expected_customer_type: expectedType,
    p_payload: payload,
    p_event_name: eventName,
    p_properties: {},
  });
  if (error) throw new Error(error.message);
}

export const startExpleeSession = createServerFn({ method: 'POST' })
  .inputValidator((input: { country?: string } | undefined) => z.object({
    country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('AU'),
  }).parse(input ?? {}))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const existingToken = getCookie(EXPLEE_SESSION_COOKIE);
    if (existingToken) {
      const existingHash = await hashToken(existingToken);
      const { data: existing } = await supabaseAdmin
        .from('explee_onboarding_sessions')
        .select('*')
        .eq('token_hash', existingHash)
        .maybeSingle();
      if (existing && existing.status === 'active' && new Date(existing.expires_at).getTime() > Date.now()) {
        return safeSession(existing);
      }
    }

    const token = createToken();
    const tokenHash = await hashToken(token);
    const expiresAt = new Date(Date.now() + EXPLEE_SESSION_TTL_SECONDS * 1000).toISOString();
    const { data: created, error } = await supabaseAdmin
      .from('explee_onboarding_sessions')
      .insert({ token_hash: tokenHash, country: data.country, source: 'explee', expires_at: expiresAt })
      .select('*')
      .single();
    if (error) throw new Error('Unable to start your onboarding session.');
    setCookie(EXPLEE_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: EXPLEE_SESSION_TTL_SECONDS,
      path: '/',
    });
    return safeSession(created);
  });

export const getExpleeSession = createServerFn({ method: 'GET' }).handler(async (): Promise<SafeExpleeSession | null> => {
  const token = getCookie(EXPLEE_SESSION_COOKIE);
  if (!token) return null;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const tokenHash = await hashToken(token);
  const { data, error } = await supabaseAdmin
    .from('explee_onboarding_sessions')
    .select('*')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (error || !data) return null;
  if (data.status === 'revoked' || new Date(data.expires_at).getTime() <= Date.now()) {
    deleteCookie(EXPLEE_SESSION_COOKIE, { path: '/' });
    return null;
  }
  return safeSession(data);
});

export const selectExpleeCustomerType = createServerFn({ method: 'POST' })
  .inputValidator((input: { customerType: 'broker' | 'private_seller' }) => z.object({ customerType: customerTypeSchema }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { tokenHash } = await currentSession(supabaseAdmin);
    const { data: sessionId, error } = await supabaseAdmin.rpc('select_explee_customer_type', {
      p_token_hash: tokenHash,
      p_customer_type: data.customerType,
    });
    if (error) throw new Error(error.message);
    const { data: updated, error: readError } = await supabaseAdmin
      .from('explee_onboarding_sessions')
      .select('*')
      .eq('id', sessionId)
      .single();
    if (readError) throw new Error('Your selection was saved but could not be reloaded.');
    return safeSession(updated);
  });

export const saveExpleeBrokerIdentification = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => brokerIdentificationSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { row, tokenHash } = await currentSession(supabaseAdmin, 'broker');
    const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
    payload.broker = { ...payload.broker, identification: data };
    await mutateSession(supabaseAdmin, tokenHash, 'broker', payload, 'business_identification_completed');
    return { saved: true, next: 'workspace' as const };
  });

export const recordExpleeBrokerWorkspacePreview = createServerFn({ method: 'POST' }).handler(async () => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { row, tokenHash } = await currentSession(supabaseAdmin, 'broker');
  const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
  payload.broker = { ...payload.broker, workspacePreviewed: true };
  await mutateSession(supabaseAdmin, tokenHash, 'broker', payload, 'broker_workspace_previewed');
  return { previewed: true };
});

export const saveExpleeSellerIdentification = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => privateSellerIdentificationSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { row, tokenHash } = await currentSession(supabaseAdmin, 'private_seller');
    const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
    payload.privateSeller = { ...payload.privateSeller, identification: data };
    await mutateSession(supabaseAdmin, tokenHash, 'private_seller', payload, 'business_identification_completed');
    return { saved: true, next: 'listing' as const };
  });

const listingGenerationSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'description', 'industry', 'highlights', 'searchKeywords', 'seoTitle', 'seoDescription', 'completenessChecks'],
  properties: {
    title: { type: 'string', minLength: 5, maxLength: 180 },
    description: { type: 'string', minLength: 20, maxLength: 8000 },
    industry: { type: 'string', minLength: 2, maxLength: 120 },
    highlights: { type: 'array', maxItems: 6, items: { type: 'string', minLength: 2, maxLength: 240 } },
    searchKeywords: { type: 'array', maxItems: 12, items: { type: 'string', minLength: 2, maxLength: 60 } },
    seoTitle: { type: 'string', minLength: 5, maxLength: 65 },
    seoDescription: { type: 'string', minLength: 20, maxLength: 160 },
    completenessChecks: { type: 'array', maxItems: 8, items: { type: 'string', minLength: 2, maxLength: 240 } },
  },
} as const;

export const generateExpleePrivateListing = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => privateListingInputSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { row, tokenHash } = await currentSession(supabaseAdmin, 'private_seller');
    const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
    payload.privateSeller = {
      ...payload.privateSeller,
      identification: {
        businessName: data.businessName,
        ownerName: data.ownerName,
        email: data.email,
        country: data.country,
        locationCity: data.locationCity,
        locationState: data.locationState,
      },
      listingInput: data,
      generatedListing: undefined,
      vendorApprovedAt: undefined,
    };
    const { error: preserveError } = await supabaseAdmin
      .from('explee_onboarding_sessions')
      .update({ payload, last_seen_at: new Date().toISOString() })
      .eq('id', row.id);
    if (preserveError) throw new Error('Your listing information could not be saved.');

    try {
      const aiInput = {
        businessName: data.isConfidential ? 'Confidential business; do not include its name or identifying details' : data.businessName,
        industry: data.industry,
        location: [data.locationCity, data.locationState, data.country].filter(Boolean).join(', '),
        ownerSuppliedDescription: data.description || 'No description supplied; identify what the owner should add.',
        confidential: data.isConfidential,
      };
      const stream = await streamResponse({
        model: 'openai/gpt-6-astra',
        instructions: 'You prepare accurate marketplace advertising copy from owner-supplied facts. Never invent financial figures, assets, licences, certifications, employees, customers, trading history or transaction outcomes. Write descriptive content only. Do not include contact details. For a confidential business, never include its name or identifying details. Keep the supplied industry unchanged. Completeness checks should identify missing or reviewable information, not fabricate it.',
        input: [{ role: 'user', content: [{ type: 'input_text', text: `Prepare a structured listing draft from this authorised owner-supplied information:\n${JSON.stringify(aiInput)}` }] }],
        text: { format: { type: 'json_schema', name: 'private_listing_draft', schema: listingGenerationSchema, strict: true } },
      });
      let text = '';
      let refusal = '';
      for await (const event of stream) {
        if (event.type === 'response.output_text.delta') text += event.delta;
        if (event.type === 'response.refusal.delta') refusal += event.delta;
        if (event.type === 'response.incomplete') {
          throw new Error('The listing generator did not complete its response.');
        }
      }
      if (refusal) throw new Error('The listing generator declined this draft.');
      const generated = generatedPrivateListingSchema.parse(JSON.parse(text));
      const nextPayload: ExpleeSessionPayload = {
        ...payload,
        privateSeller: { ...payload.privateSeller, generatedListing: generated },
      };
      await mutateSession(supabaseAdmin, tokenHash, 'private_seller', nextPayload, 'private_listing_generated');
      return { status: 'success' as const, preview: buildPrivateListingPreview(data, generated) };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error('Explee listing generation failed', { code: error.code, httpStatus: error.httpStatus, ids: error.ids });
      }
      return {
        status: 'error' as const,
        message: 'We could not prepare the AI draft. Your supplied information is saved; you can try again or continue by editing the listing yourself.',
      };
    }
  });

export const saveExpleePrivateListingPreview = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({
    listingInput: privateListingInputSchema,
    generatedListing: generatedPrivateListingSchema,
  }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { row, tokenHash } = await currentSession(supabaseAdmin, 'private_seller');
    const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
    payload.privateSeller = {
      ...payload.privateSeller,
      listingInput: data.listingInput,
      generatedListing: data.generatedListing,
      vendorApprovedAt: undefined,
    };
    await mutateSession(supabaseAdmin, tokenHash, 'private_seller', payload, 'private_listing_previewed');
    return { preview: buildPrivateListingPreview(data.listingInput, data.generatedListing) };
  });

export const approveExpleePrivateListing = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({
    listingInput: privateListingInputSchema,
    generatedListing: generatedPrivateListingSchema,
    authorityConfirmed: z.literal(true),
  }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { row, tokenHash } = await currentSession(supabaseAdmin, 'private_seller');
    const payload = expleeSessionPayloadSchema.parse(row.payload ?? {});
    const approvedAt = new Date().toISOString();
    payload.privateSeller = {
      ...payload.privateSeller,
      listingInput: data.listingInput,
      generatedListing: data.generatedListing,
      vendorApprovedAt: approvedAt,
    };
    await mutateSession(supabaseAdmin, tokenHash, 'private_seller', payload, 'listing_approved');
    return { approvedAt, publicationStatus: 'awaiting_account_and_verified_payment' as const };
  });

export const linkExpleeAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ customerType: customerTypeSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { tokenHash } = await currentSession(supabaseAdmin, data.customerType);
    const { error } = await supabaseAdmin.rpc('link_explee_session', {
      p_token_hash: tokenHash,
      p_user_id: context.userId,
      p_expected_customer_type: data.customerType,
    });
    if (error) throw new Error(error.message);
    return { linked: true };
  });
