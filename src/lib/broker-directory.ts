export const FOUNDING_BROKER_MINIMUM = 10;
export const BROKER_PROFILE_PAGE_SIZE = 12;

export type BrokerIdentity = {
  user_id: string | null;
  company_name?: string | null;
  full_name?: string | null;
  website?: string | null;
  verified?: boolean | null;
};

/** Utopia Capital is the house sell-side account, not a customer brokerage. */
export function isHouseBroker(
  profile: Pick<BrokerIdentity, "company_name" | "full_name" | "website">,
) {
  const haystack =
    `${profile.company_name ?? ""}\n${profile.full_name ?? ""}\n${profile.website ?? ""}`.toLowerCase();
  return haystack.includes("utopia capital") || haystack.includes("utopiacapfin.com");
}

/** A public broker is not the house account, and has a real listing or an approved verification. */
export function isPublicBroker(profile: BrokerIdentity, realListingCount: number) {
  if (!profile.user_id || isHouseBroker(profile)) return false;
  return realListingCount >= 1 || profile.verified === true;
}

export function brokerDirectoryMode(realBrokerCount: number): "founding" | "open" {
  return realBrokerCount >= FOUNDING_BROKER_MINIMUM ? "open" : "founding";
}

export function assessBrokerDirectory<T extends BrokerIdentity>(
  profiles: T[],
  realListingOwnerIds: string[],
) {
  const counts = new Map<string, number>();
  for (const ownerId of realListingOwnerIds) counts.set(ownerId, (counts.get(ownerId) ?? 0) + 1);
  const eligible = profiles.filter((profile) =>
    isPublicBroker(profile, counts.get(profile.user_id ?? "") ?? 0),
  );
  const mode = brokerDirectoryMode(eligible.length);
  return {
    mode,
    realCount: eligible.length,
    brokers:
      mode === "open"
        ? eligible.map((profile) => ({
            ...profile,
            listingCount: counts.get(profile.user_id ?? "") ?? 0,
          }))
        : [],
  };
}
