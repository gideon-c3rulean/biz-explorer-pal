import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  user_id: string;
  account_type: "buyer" | "private_seller" | "broker";
  full_name: string | null;
  company_name: string | null;
  phone: string | null;
};

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) {
        // defer profile fetch to avoid deadlocks
        setTimeout(() => {
          supabase
            .from("profiles")
            .select("user_id, account_type, full_name, company_name, phone")
            .eq("user_id", s.user.id)
            .maybeSingle()
            .then(({ data }) => setProfile((data as Profile) ?? null));
        }, 0);
      } else {
        setProfile(null);
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
      if (data.session?.user) {
        supabase
          .from("profiles")
          .select("user_id, account_type, full_name, company_name, phone")
          .eq("user_id", data.session.user.id)
          .maybeSingle()
          .then(({ data: p }) => setProfile((p as Profile) ?? null));
      }
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  return { session, user, profile, loading, signOut: () => supabase.auth.signOut() };
}
