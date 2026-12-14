import { queryOptions } from "@tanstack/react-query";
import { getBrokerDirectory } from "./broker-directory.functions";

export const brokerDirectoryOptions = () =>
  queryOptions({
    queryKey: ["broker-directory"],
    queryFn: () => getBrokerDirectory(),
    staleTime: 60_000,
  });
