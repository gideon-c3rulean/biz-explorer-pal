import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { canManageFirm, firmCreationSchema, isFirmInviteToken } from "./firm";

const INVITE_ERROR = "This invitation is no longer valid.";

export type FirmMembership = { organisation_id: string; role: string };

export type FirmRosterEntry = {
  member_user_id: string;
  member_role: string;
  full_name: string;
  company_name: string;
};

export type SharedListing = {
  id: string;
  title: string;
  slug: string;
  status: string;
  country: string | null;
  price_cents: number | string | null;
  price_label: string | null;
  is_confidential: boolean;
  owner_id: string;
  updated_at: string;
};

export type SharedBuyer = {
  id: string;
  label: string;
  buyer_type: string | null;
  industries: string[] | null;
  countries: string[] | null;
  min_price_cents: number | string | null;
  max_price_cents: number | string | null;
  contact_email: string | null;
  active: boolean;
  user_id: string;
};

export type FirmInvite = {
  id: string;
  token: string;
  created_at: string;
  expires_at: string;
  used_by: string | null;
};

export type FirmWorkspace = {
  organisation: { id: string; name: string; country: string } | null;
  role: string | null;
  roster: FirmRosterEntry[];
  listings: SharedListing[];
  buyers: SharedBuyer[];
  invites: FirmInvite[];
};

const EMPTY: FirmWorkspace = {
  organisation: null,
  role: null,
  roster: [],
  listings: [],
  buyers: [],
  invites: [],
};

export const getFirmWorkspace = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FirmWorkspace> => {
    const s = context.supabase;
    const uid = context.userId;

    const { data: membership, error: membershipError } = await s
      .from("organisation_members")
      .select("organisation_id,role")
      .eq("user_id", uid)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (membershipError) throw new Error("Your firm could not be loaded. Please try again.");
    if (!membership) return EMPTY;

    const orgId = membership.organisation_id as string;
    const [org, roster, listings, buyers, invites] = await Promise.all([
      s.from("organisations").select("id,name,country").eq("id", orgId).maybeSingle(),
      s.rpc("firm_roster"),
      s
        .from("listings")
        .select(
          "id,title,slug,status,country,price_cents,price_label,is_confidential,owner_id,updated_at",
        )
        .order("updated_at", { ascending: false })
        .limit(100),
      s
        .from("buyer_criteria")
        .select(
          "id,label,buyer_type,industries,countries,min_price_cents,max_price_cents,contact_email,active,user_id",
        )
        .order("created_at", { ascending: false })
        .limit(100),
      s
        .from("firm_invites")
        .select("id,token,created_at,expires_at,used_by")
        .eq("organisation_id", orgId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if ([org, roster, listings, buyers, invites].some((r) => r.error)) {
      throw new Error("Your firm could not be loaded. Please try again.");
    }

    return {
      organisation: org.data ?? null,
      role: membership.role as string,
      roster: (roster.data ?? []) as FirmRosterEntry[],
      listings: (listings.data ?? []) as SharedListing[],
      buyers: (buyers.data ?? []) as SharedBuyer[],
      invites: canManageFirm(membership.role) ? ((invites.data ?? []) as FirmInvite[]) : [],
    };
  });

export const createFirm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => firmCreationSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: organisationId, error } = await context.supabase.rpc("create_own_brokerage", {
      p_name: data.name,
      p_country: data.country,
    });
    if (error || !organisationId) {
      throw new Error("Your firm could not be created. Please check the name and country.");
    }
    return { organisationId: organisationId as string };
  });

export const createFirmInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: token, error } = await context.supabase.rpc("create_firm_invite");
    if (error || !token) {
      throw new Error("Only a firm owner or administrator can invite colleagues.");
    }
    return { token: token as string };
  });

export const joinFirm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ token: z.string().trim().max(200) }).parse(input))
  .handler(async ({ data, context }) => {
    if (!isFirmInviteToken(data.token)) throw new Error(INVITE_ERROR);
    const { data: firmName, error } = await context.supabase.rpc("join_firm", {
      p_token: data.token,
    });
    if (error || !firmName) throw new Error(INVITE_ERROR);
    return { firmName: firmName as string };
  });

export const removeFirmMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("remove_firm_member", { p_user_id: data.userId });
    if (error) {
      throw new Error(
        "That colleague could not be removed. Only a firm owner or administrator can remove a colleague.",
      );
    }
    return true;
  });
