import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT,
  isSupportedImageType,
  uploadErrorMessage,
  validateUpload,
} from "../src/lib/upload";

describe("upload validation", () => {
  it("accepts the supported image types", () => {
    expect(isSupportedImageType("image/png")).toBe(true);
    expect(isSupportedImageType("image/jpeg")).toBe(true);
    expect(isSupportedImageType("image/webp")).toBe(true);
    expect(isSupportedImageType("image/gif")).toBe(false);
    expect(UPLOAD_ACCEPT).toContain("image/png");
  });

  it("accepts a small PNG", () => {
    expect(validateUpload({ type: "image/png", size: 1024 })).toBeNull();
  });

  it("rejects unsupported types", () => {
    expect(validateUpload({ type: "image/gif", size: 1024 })).toBe(
      "unsupported",
    );
  });

  it("rejects files above the limit", () => {
    expect(
      validateUpload({ type: "image/png", size: MAX_UPLOAD_BYTES + 1 }),
    ).toBe("too_large");
  });

  it("rejects empty and broken sizes", () => {
    expect(validateUpload({ type: "image/png", size: 0 })).toBe("unreadable");
    expect(validateUpload({ type: "image/png", size: Number.NaN })).toBe(
      "unreadable",
    );
  });

  it("maps errors to Indonesian messages", () => {
    expect(uploadErrorMessage("unsupported")).toContain("PNG");
    expect(uploadErrorMessage("too_large")).toContain("8 MB");
    expect(uploadErrorMessage("unreadable")).toContain("tidak dapat dibaca");
  });
});
