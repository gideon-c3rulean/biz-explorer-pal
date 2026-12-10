-- Firm asset sharing: brokers keep ownership; firm members get read access to shared assets.

create or replace function public.user_organisation_ids(_user_id uuid)
returns setof uuid
language sql stable security definer set search_path = public
as $$ select organisation_id from public.organisation_members where user_id = _user_id; $$;

create or replace function public.shares_a_firm(_other uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members a
    join public.organisation_members b on b.organisation_id = a.organisation_id
    where a.user_id = (select auth.uid()) and b.user_id = _other
  );
$$;

create or replace function public.firm_roster()
returns table(member_user_id uuid, member_role text, full_name text, company_name text)
language plpgsql stable security definer set search_path = public
as $$
declare caller uuid := (select auth.uid()); org uuid;
begin
  if caller is null then return; end if;
  select organisation_id into org from public.organisation_members where user_id = caller limit 1;
  if org is null then return; end if;
  return query
    select m.user_id, m.role, coalesce(p.full_name, ''), coalesce(p.company_name, '')
    from public.organisation_members m
    left join public.profiles p on p.user_id = m.user_id
    where m.organisation_id = org
    order by (m.role = 'owner') desc, m.created_at;
end;
$$;

create table public.firm_invites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  token text not null unique,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid,
  used_at timestamptz
);
GRANT SELECT ON public.firm_invites TO authenticated;
GRANT ALL ON public.firm_invites TO service_role;
ALTER TABLE public.firm_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Firm managers read invites" ON public.firm_invites FOR SELECT TO authenticated
  USING (organisation_id IN (SELECT public.user_organisation_ids((SELECT auth.uid()))));
CREATE INDEX firm_invites_org_idx ON public.firm_invites(organisation_id);

drop policy if exists "Firm members read shared listings" on public.listings;
create policy "Firm members read shared listings" on public.listings for select to authenticated
  using (public.shares_a_firm(owner_id));

drop policy if exists "Firm members read shared buyer book" on public.buyer_criteria;
create policy "Firm members read shared buyer book" on public.buyer_criteria for select to authenticated
  using (public.shares_a_firm(user_id));

drop policy if exists "Read firm members" on public.organisation_members;
create policy "Read firm members" on public.organisation_members for select to authenticated
  using (public.shares_a_firm(user_id));

create or replace function public.create_firm_invite()
returns text
language plpgsql security definer set search_path = public
as $$
declare caller uuid := (select auth.uid()); org uuid; tok text;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  select organisation_id into org from public.organisation_members
    where user_id = caller and role in ('owner','administrator') limit 1;
  if org is null then raise exception 'Only a firm owner or administrator can invite colleagues'; end if;
  tok := md5(gen_random_uuid()::text || gen_random_uuid()::text);
  insert into public.firm_invites(organisation_id, token, created_by, expires_at)
    values (org, tok, caller, now() + interval '7 days');
  return tok;
end;
$$;

create or replace function public.join_firm(p_token text)
returns text
language plpgsql security definer set search_path = public
as $$
declare caller uuid := (select auth.uid()); inv public.firm_invites%rowtype; org_name text;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  select * into inv from public.firm_invites where token = p_token and used_by is null and expires_at > now();
  if inv.id is null then raise exception 'This invitation is no longer valid'; end if;
  insert into public.organisation_members(organisation_id, user_id, role)
    values (inv.organisation_id, caller, 'agent') on conflict do nothing;
  update public.firm_invites set used_by = caller, used_at = now() where id = inv.id;
  select name into org_name from public.organisations where id = inv.organisation_id;
  return org_name;
end;
$$;

create or replace function public.remove_firm_member(p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare caller uuid := (select auth.uid()); org uuid; target_role text;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  select organisation_id into org from public.organisation_members
    where user_id = caller and role in ('owner','administrator') limit 1;
  if org is null then raise exception 'Only a firm owner or administrator can remove a colleague'; end if;
  if p_user_id = caller then raise exception 'You cannot remove yourself'; end if;
  select role into target_role from public.organisation_members where organisation_id = org and user_id = p_user_id;
  if target_role is null then raise exception 'That colleague is not in your firm'; end if;
  if target_role = 'owner' then raise exception 'The firm owner cannot be removed'; end if;
  delete from public.organisation_members where organisation_id = org and user_id = p_user_id;
  return true;
end;
$$;

revoke execute on function public.user_organisation_ids(uuid) from public, anon;
grant execute on function public.user_organisation_ids(uuid) to authenticated, service_role;
revoke execute on function public.shares_a_firm(uuid) from public, anon;
grant execute on function public.shares_a_firm(uuid) to authenticated, service_role;
revoke execute on function public.firm_roster() from public, anon;
grant execute on function public.firm_roster() to authenticated, service_role;
revoke execute on function public.create_firm_invite() from public, anon;
grant execute on function public.create_firm_invite() to authenticated, service_role;
revoke execute on function public.join_firm(text) from public, anon;
grant execute on function public.join_firm(text) to authenticated, service_role;
revoke execute on function public.remove_firm_member(uuid) from public, anon;
grant execute on function public.remove_firm_member(uuid) to authenticated, service_role;