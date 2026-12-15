import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ENABLED_COUNTRIES } from '@/lib/geo';
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readAttribution, safeReturnPath } from "@/lib/acquisition";
import { attachFunnelUser, track } from "@/lib/analytics";
import { pageMeta } from "@/lib/seo";
import { useServerFn } from "@tanstack/react-start";
import { registerAcquisition } from "@/lib/acquisition.functions";
import { reportOwnerSignup } from "@/lib/owner-alerts.functions";

type Search = { mode?: "signin" | "signup"; redirect?: string; account?: 'broker' | 'private_seller'; country?: string; source?: 'explee' };

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    mode: s.mode === "signup" ? "signup" : "signin",
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
    account: s['account']==='broker'||s['account']==='private_seller'?s['account']:undefined,
    country: typeof s['country']==='string'&&ENABLED_COUNTRIES.some(c=>c.code===s['country'])?s['country']:undefined,
    source: s['source']==='explee'?'explee':undefined,
  }),
  head: () => { const head = pageMeta({ title: "Sign in — Utopia.Broker", description: "Sign in or create your Utopia.Broker account to save listings, contact sellers and set up your brokerage.", path: "/auth" }); return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] }; },
  component: AuthPage,
});

function AuthPage() {
  const { mode = "signin", redirect, account, country:market, source } = useSearch({ from: "/auth" });
  const nav = useNavigate();
  const register = useServerFn(registerAcquisition);
  const reportSignup = useServerFn(reportOwnerSignup);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [accountType, setAccountType] = useState<"buyer" | "private_seller" | "broker">(account??'buyer');
  const [country,setCountry]=useState(market??'AU');
  useEffect(()=>{if(account)setAccountType(account);},[account]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (mode === "signup") {
        window.__lovableEvents?.track?.('project.registration_started',{account_type:accountType,country});
        const returnPath = safeReturnPath(redirect, accountType === "broker" ? "/onboarding" : "/dashboard");
        const attribution = { ...readAttribution(), ...(source === 'explee' ? { source: 'explee', landing_page: '/explee' } : {}) };
        const confirmationParams = new URLSearchParams({ mode: 'signin', redirect: returnPath });
        if (account) confirmationParams.set('account', account);
        if (market) confirmationParams.set('country', market);
        if (source) confirmationParams.set('source', source);
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: fullName, account_type: accountType, country, acquisition_attribution: attribution }, emailRedirectTo: `${window.location.origin}/auth?${confirmationParams.toString()}` },
        });
        if (error) throw error;
        if(data.user){
          try {
            await reportSignup({ data: { userId: data.user.id } });
          } catch {
            // The account already exists. An owner alert must not stop signup.
          }
          window.__lovableEvents?.track?.('project.registration_completed',{account_type:accountType,country,email_confirmation_required:!data.session});
          if(source==='explee')window.__lovableEvents?.track?.('project.account_created',{customer_type:accountType,country,email_confirmation_required:!data.session});
          if(accountType==='broker'||accountType==='private_seller') await track('signup_completed',{account_type:accountType});
          else if(data.session) await attachFunnelUser();
        }
        if (!data.session) { setConfirmation(true); return; }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await attachFunnelUser();
      }
      await register({ data: { ...readAttribution(), ...(source === 'explee' ? { source: 'explee', landing_page: '/explee' } : {}) } });
      nav({ to: safeReturnPath(redirect, mode === "signup" && accountType === "broker" ? "/onboarding" : "/dashboard") });
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen bg-muted/40 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-card border border-border rounded-lg p-8 shadow-sm">
        <Link to="/" className="text-sm text-brand hover:underline">← Back to Utopia.Broker</Link>
        <h1 className="text-2xl font-bold mt-3">{mode === "signup" && accountType === "broker" ? "Create your free broker account" : mode === "signup" ? "Create account" : "Sign in"}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {mode === "signup" ? accountType==='broker'?'Step 1 of 2 · Free account. No payment details.':accountType==='private_seller'?'Create your seller account. Payment is separate from registration.':'Buy, sell or set up your brokerage.' : "Welcome back."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "signup" && (
            <>
              <div>
                <Label htmlFor="full-name">Full name</Label>
                <Input id="full-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              {!account&&<div>
                <Label>I'm signing up as</Label>
                <div className="grid grid-cols-3 gap-2 mt-1">
                  {([
                    { v: "buyer", label: "Buyer" },
                    { v: "private_seller", label: "Private seller" },
                    { v: "broker", label: "Broker" },
                  ] as const).map((opt) => (
                    <Button variant="outline"
                      type="button"
                      key={opt.v}
                      onClick={() => setAccountType(opt.v)}
                      className={`h-10 rounded-lg border text-sm font-medium ${accountType === opt.v ? "border-brand bg-brand/10 text-brand" : "border-input bg-background"}`}
                    >{opt.label}</Button>
                  ))}
                </div>
              </div>}
              <div><Label htmlFor="signup-country">Country</Label><select id="signup-country" value={country} onChange={e=>setCountry(e.target.value)} className="mt-1 h-10 w-full border border-input rounded-md bg-background px-3 text-sm">{ENABLED_COUNTRIES.map(c=><option value={c.code} key={c.code}>{c.name}</option>)}</select></div>
            </>
          )}
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {err && <p className="text-sm text-destructive">{err}</p>}
          {confirmation && <p role="status" className="text-sm text-muted-foreground">Check your email to confirm your account, then sign in to continue.</p>}
          <Button disabled={busy} type="submit" className="w-full bg-brand hover:bg-brand/90 text-brand-foreground">
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
          </Button>
          {mode === "signup" && (
            <p className="text-xs text-muted-foreground">
              By creating an account you agree to the <Link to="/terms" className="underline">terms</Link> and <Link to="/privacy" className="underline">privacy policy</Link>.
            </p>
          )}
        </form>

        <p className="mt-6 text-sm text-center text-muted-foreground">
          {mode === "signup" ? (
            <>Already have an account? <Link to="/auth" search={{ mode: "signin", ...(redirect ? { redirect } : {}), ...(account ? { account } : {}), ...(market ? { country: market } : {}), ...(source ? { source } : {}) }} className="text-brand hover:underline">Sign in</Link></>
          ) : (
            <>New to Utopia.Broker? <Link to="/auth" search={{ mode: "signup", ...(redirect ? { redirect } : {}), ...(account ? { account } : {}), ...(market ? { country: market } : {}), ...(source ? { source } : {}) }} className="text-brand hover:underline">Register</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
