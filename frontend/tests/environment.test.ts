import { describe, expect, it } from "vitest";
import {
  HDRI_PATHS,
  hdriPath,
  isHdriMagic,
  resolveEnvironmentSource,
} from "../src/scene/environment-assets";

describe("HDRI asset contract", () => {
  it("pairs every scene mode with a public HDRI path", () => {
    expect(hdriPath("day")).toBe(HDRI_PATHS.day);
    expect(hdriPath("night")).toBe(HDRI_PATHS.night);
    expect(HDRI_PATHS.day).toMatch(/^\/hdri\/.+\.hdr$/);
    expect(HDRI_PATHS.night).toMatch(/^\/hdri\/.+\.hdr$/);
  });

  it("uses the procedural studio when an HDRI is unavailable", () => {
    expect(resolveEnvironmentSource("auto", false)).toBe("procedural");
    expect(resolveEnvironmentSource("hdri", false)).toBe("procedural");
  });

  it("loads the HDRI only when explicitly requested and available", () => {
    expect(resolveEnvironmentSource("auto", true)).toBe("hdri");
    expect(resolveEnvironmentSource("hdri", true)).toBe("hdri");
    expect(resolveEnvironmentSource("procedural", true)).toBe("procedural");
  });

  it("accepts only a real Radiance header", () => {
    expect(isHdriMagic("#?RADIANCE\nFORMAT=32-bit_rle_rgbe")).toBe(true);
    expect(isHdriMagic("#?RGBE")).toBe(true);
    expect(isHdriMagic("<!doctype html><html>")).toBe(false);
    expect(isHdriMagic("")).toBe(false);
  });
});
