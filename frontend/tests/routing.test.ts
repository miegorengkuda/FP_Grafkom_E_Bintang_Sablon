import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROUTE,
  ROUTES,
  isRoute,
  parseRoute,
  routeHref,
} from "../src/ui/routing";

describe("route parsing", () => {
  it("accepts every known route", () => {
    for (const route of ROUTES) {
      expect(isRoute(route)).toBe(true);
      expect(parseRoute(`#${route}`)).toBe(route);
    }
  });

  it("accepts a slash prefix", () => {
    expect(parseRoute("#/studio")).toBe("studio");
    expect(parseRoute("#/keranjang")).toBe("keranjang");
  });

  it("accepts a query suffix", () => {
    expect(parseRoute("#checkout?step=2")).toBe("checkout");
    expect(parseRoute("#selesai/")).toBe("selesai");
  });

  it("is case insensitive", () => {
    expect(parseRoute("#Keranjang")).toBe("keranjang");
  });

  it("falls back to the studio", () => {
    expect(parseRoute("")).toBe(DEFAULT_ROUTE);
    expect(parseRoute("#")).toBe(DEFAULT_ROUTE);
    expect(parseRoute("#unknown")).toBe(DEFAULT_ROUTE);
  });

  it("builds hrefs", () => {
    expect(routeHref("studio")).toBe("#studio");
    expect(routeHref("selesai")).toBe("#selesai");
  });

  it("rejects non strings", () => {
    expect(isRoute(null)).toBe(false);
    expect(isRoute(2)).toBe(false);
  });
});
