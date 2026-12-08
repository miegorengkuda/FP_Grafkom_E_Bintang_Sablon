import type {
  GeneratedImage,
  LogoGenerator,
  LogoGeneratorOptions,
} from "../core/ports";

/** Model used when the Worker configuration does not name one. */
export const DEFAULT_AI_MODEL = "@cf/black-forest-labs/flux-2-klein-4b";

/**
 * Builds the logo generator on top of the Workers AI binding.
 *
 * FLUX.2 expects a multipart body even for a text only prompt, so the
 * request is encoded as form data and handed over as a stream.
 */
export function createCloudflareGenerator(
  ai: Ai,
  model: string = DEFAULT_AI_MODEL,
): LogoGenerator {
  return {
    provider: "cloudflare-flux-2-klein-4b",
    model,
    async generate(options: LogoGeneratorOptions): Promise<GeneratedImage> {
      const form = new FormData();
      form.append("prompt", options.prompt);
      form.append("width", String(options.width));
      form.append("height", String(options.height));
      if (options.seed !== undefined) {
        form.append("seed", String(options.seed));
      }

      const encoded = new Response(form);
      const body = encoded.body;
      if (body === null) {
        throw new Error("The prompt could not be encoded.");
      }
      const contentType =
        encoded.headers.get("content-type") ?? "multipart/form-data";

      const raw: unknown = await ai.run(model, {
        multipart: { body, contentType },
      });
      const base64 = extractImageBase64(raw);

      return {
        bytes: base64ToBytes(base64),
        mimeType: "image/jpeg",
        width: options.width,
        height: options.height,
      };
    },
  };
}

function extractImageBase64(raw: unknown): string {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("The model returned an unexpected payload.");
  }
  const image = (raw as Record<string, unknown>).image;
  if (typeof image !== "string" || image.length === 0) {
    throw new Error("The model returned no image.");
  }
  return image;
}

function base64ToBytes(base64: string): Uint8Array {
  const payload = base64.startsWith("data:")
    ? (base64.slice(base64.indexOf(",") + 1) ?? "")
    : base64;
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}
