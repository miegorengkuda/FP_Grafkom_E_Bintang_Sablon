export const ROUTES = [
  "studio",
  "portofolio",
  "keranjang",
  "checkout",
  "selesai",
  "struk",
] as const;

export type Route = (typeof ROUTES)[number];

export const DEFAULT_ROUTE: Route = "studio";

export function isRoute(value: unknown): value is Route {
  return (
    typeof value === "string" && (ROUTES as readonly string[]).includes(value)
  );
}

/**
 * Read the route from a location hash. Accepts `#studio`, `#/studio` and
 * `#studio?x=1`; unknown values fall back to the studio.
 */
export function parseRoute(hash: string): Route {
  const value =
    hash
      .replace(/^#\/?/, "")
      .split(/[/?]/)[0]
      ?.toLowerCase() ?? "";
  return isRoute(value) ? value : DEFAULT_ROUTE;
}

export function routeHref(route: Route): string {
  return `#${route}`;
}
