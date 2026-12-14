import { createServerFn } from "@tanstack/react-start";
import { assessBrokerDirectory, type BrokerIdentity } from "./broker-directory";
import { createPublicClient } from "./public-listings.functions";
import { publicInventoryOrFilter } from "./public-listings";

export type PublicBrokerCard = BrokerIdentity & {
  bio: string | null;
  logo_url: string | null;
  updated_at: string | null;
  listingCount: number;
};

export type BrokerDirectorySnapshot = {
  mode: "founding" | "open";
  realCount: number;
  brokers: PublicBrokerCard[];
};

const EMPTY: BrokerDirectorySnapshot = { mode: "founding", realCount: 0, brokers: [] };

export const getBrokerDirectory = createServerFn({ method: "GET" }).handler(
  async (): Promise<BrokerDirectorySnapshot> => {
    try {
      const client = createPublicClient();
      const profiles = await readPages((from, to) =>
        client
          .from("public_profiles")
          .select("user_id, full_name, company_name, bio, website, logo_url, verified, updated_at")
          .eq("account_type", "broker")
          .order("created_at", { ascending: true })
          .range(from, to),
      );
      const owners = await readPages((from, to) =>
        client
          .from("listings")
          .select("owner_id")
          .eq("status", "active")
          .eq("is_confidential", false)
          .or(publicInventoryOrFilter())
          .order("id")
          .range(from, to),
      );
      const assessed = assessBrokerDirectory(
        profiles.filter(
          (profile): profile is typeof profile & { user_id: string } =>
            typeof profile.user_id === "string",
        ),
        owners.map((row) => row.owner_id),
      );
      return {
        mode: assessed.mode,
        realCount: assessed.realCount,
        brokers: assessed.brokers.map((broker) => ({
          user_id: broker.user_id,
          full_name: broker.full_name ?? null,
          company_name: broker.company_name ?? null,
          website: broker.website ?? null,
          verified: broker.verified ?? false,
          bio: broker.bio ?? null,
          logo_url: broker.logo_url ?? null,
          updated_at: broker.updated_at ?? null,
          listingCount: broker.listingCount,
        })),
      };
    } catch (error) {
      console.error(
        "Broker directory read failed",
        error instanceof Error ? error.message : "unknown",
      );
      return EMPTY;
    }
  },
);

async function readPages<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const pageSize = 1000;
  const rows: T[] = [];
  for (let from = 0; from < 5000; from += pageSize) {
    const { data, error } = await read(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}
