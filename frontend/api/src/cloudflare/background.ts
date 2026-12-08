import type {
  BackgroundRemover,
  GeneratedImage,
  ImageDimensions,
} from "../core/ports";

/**
 * Removes the background of the generated artwork with the Cloudflare Images
 * binding.
 *
 * The `segment` transformation isolates the subject and replaces the
 * background with transparent pixels. The result is encoded as PNG, the only
 * format that keeps the alpha channel.
 */
export function createCloudflareBackgroundRemover(
  images: ImagesBinding,
): BackgroundRemover {
  return {
    async remove(
      bytes: Uint8Array,
      dimensions: ImageDimensions,
    ): Promise<GeneratedImage> {
      const source = new Response(bytes).body;
      if (source === null) {
        throw new Error("The generated image could not be read.");
      }

      const result = await images
        .input(source)
        .transform({ segment: "foreground" })
        .output({ format: "image/png" });

      const response = result.response();
      const buffer = await response.arrayBuffer();

      return {
        bytes: new Uint8Array(buffer),
        mimeType: "image/png",
        width: dimensions.width,
        height: dimensions.height,
      };
    },
  };
}
