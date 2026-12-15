import { queryOptions } from "@tanstack/react-query";
import { getFoundingProof } from "./founding-proof.functions";

export const foundingProofOptions = () =>
  queryOptions({
    queryKey: ["founding-proof"],
    queryFn: () => getFoundingProof(),
    staleTime: 60_000,
  });
