import { z } from "zod";
import { ENABLED_COUNTRIES } from "./geo";
import { toStoredAmount } from "./geo";
import { INDUSTRIES } from "./plans";

export const importedListingSchema = z.object({
  source_url: z.string().trim().min(1).max(2000),
  title: z.string().trim().min(2).max(180),
  summary: z.string().trim().max(200),
  description: z.string().trim().max(8000),
  industry: z
    .string()
    .refine((value) => (INDUSTRIES as readonly string[]).includes(value), "Choose an industry."),
  country: z
    .string()
    .refine(
      (value) => ENABLED_COUNTRIES.some((country) => country.code === value),
      "Choose a country.",
    ),
  location_city: z.string().trim().max(80),
  location_state: z.string().trim().max(80),
  price_major: z.number().finite().nonnegative().max(1_000_000_000_000).nullable(),
  price_label: z.string().trim().max(80),
  revenue_major: z.number().finite().nonnegative().max(1_000_000_000_000).nullable(),
  ebitda_major: z.number().finite().nonnegative().max(1_000_000_000_000).nullable(),
  employees: z.number().int().min(0).max(100_000).nullable(),
  established_year: z.number().int().min(1800).max(2100).nullable(),
  image_url: z.string().trim().max(2000).nullable(),
});

export type ImportedListingInput = z.infer<typeof importedListingSchema>;

/** Major currency units to the stored minor-unit integer for that market. */
export function storedMajor(major: number | null, country: string): number | null {
  if (major == null || !Number.isFinite(major) || major < 0 || major > 1_000_000_000_000)
    return null;
  return toStoredAmount(major, country);
}
