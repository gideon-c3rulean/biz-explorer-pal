import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { visitorCountryFromHeader } from "./geo";

export const getVisitorCountry = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return visitorCountryFromHeader(
      getRequestHeader("cf-ipcountry") ||
        getRequestHeader("x-vercel-ip-country") ||
        getRequestHeader("cloudfront-viewer-country"),
    );
  } catch {
    return null;
  }
});
