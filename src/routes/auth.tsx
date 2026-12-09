import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readAttribution, safeReturnPath } from "@/lib/acquisition";
import { pageMeta } from "@/lib/seo";
import { useServerFn } from "@tanstack/react-start";
import { registerAcquisition } from "@/lib/acquisition.functions";

type Search = { mode?: "signin" | "signup"; redirect?: string };

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    mode: s.mode === "signup" ? "signup" : "signin",
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
  }),
  head: () => { const head = pageMeta({ title: "Sign in — Utopia.Broker", description: "Sign in or create your Utopia.Broker account to save listings, contact sellers and set up your brokerage.", path: "/auth" }); return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] }; },
  component: AuthPage,
});

function AuthPage() {
  const { mode = "signin", redirect } = useSearch({ from: "/auth" });
  const nav = useNavigate();
  const register = useServerFn(registerAcquisition);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [accountType, setAccountType] = useState<"buyer" | "private_seller" | "broker">("buyer");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: fullName, account_type: accountType, acquisition_attribution: readAttribution() }, emailRedirectTo: `${window.location.origin}/auth?mode=signin&redirect=${encodeURIComponent(safeReturnPath(redirect, accountType === "broker" ? "/onboarding" : "/dashboard"))}` },
        });
        if (error) throw error;
        if (!data.session) { setConfirmation(true); return; }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      await register({ data: readAttribution() });
      nav({ to: safeReturnPath(redirect, mode === "signup" && accountType === "broker" ? "/onboarding" : "/dashboard") });
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen bg-muted/40 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-card border border-border rounded-lg p-8 shadow-sm">
        <Link to="/" className="text-sm text-brand hover:underline">← Back to Utopia.Broker</Link>
        <h1 className="text-2xl font-bold mt-3">{mode === "signup" ? "Create account" : "Sign in"}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {mode === "signup" ? "Buy, sell or set up your brokerage." : "Welcome back."}
        </p>

        <form onSubmit={submit} className="mt-6 space-y-4">
          {mode === "signup" && (
            <>
              <div>
                <Label htmlFor="full-name">Full name</Label>
                <Input id="full-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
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
              </div>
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
        </form>

        <p className="mt-6 text-sm text-center text-muted-foreground">
          {mode === "signup" ? (
            <>Already have an account? <Link to="/auth" search={{ mode: "signin" }} className="text-brand hover:underline">Sign in</Link></>
          ) : (
            <>New to Utopia.Broker? <Link to="/auth" search={{ mode: "signup" }} className="text-brand hover:underline">Register</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
