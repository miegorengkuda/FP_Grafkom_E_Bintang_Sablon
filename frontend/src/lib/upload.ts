/** Largest upload accepted by the design panel, in bytes. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/** Longest edge the uploaded artwork is resized to before it becomes a decal. */
export const ARTWORK_MAX_EDGE = 512;

const SUPPORTED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type SupportedImageType = (typeof SUPPORTED_IMAGE_TYPES)[number];

export const UPLOAD_ACCEPT = SUPPORTED_IMAGE_TYPES.join(",");

export type UploadError = "unsupported" | "too_large" | "unreadable";

export interface UploadCandidate {
  readonly type: string;
  readonly size: number;
}

export function isSupportedImageType(
  value: string,
): value is SupportedImageType {
  return (SUPPORTED_IMAGE_TYPES as readonly string[]).includes(value);
}

/** Check a file before it is decoded, so a bad upload never reaches a canvas. */
export function validateUpload(candidate: UploadCandidate): UploadError | null {
  if (!isSupportedImageType(candidate.type)) {
    return "unsupported";
  }
  if (!Number.isFinite(candidate.size) || candidate.size <= 0) {
    return "unreadable";
  }
  if (candidate.size > MAX_UPLOAD_BYTES) {
    return "too_large";
  }
  return null;
}

export function uploadErrorMessage(error: UploadError): string {
  switch (error) {
    case "unsupported":
      return "Pilih berkas PNG, JPG, atau WebP.";
    case "too_large":
      return "Ukuran gambar maksimal 8 MB.";
    case "unreadable":
      return "Berkas gambar tidak dapat dibaca.";
  }
}
