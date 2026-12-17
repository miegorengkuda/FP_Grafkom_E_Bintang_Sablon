/**
 * Ports of the logo pipeline.
 *
 * The handler only talks to these interfaces, so the Cloudflare bindings can
 * be replaced by fakes in the unit tests.
 */

/** Size of an image, in pixels. */
export interface ImageDimensions {
  readonly width: number;
  readonly height: number;
}

/** Raw bytes of a generated image. */
export interface GeneratedImage extends ImageDimensions {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
}

export interface LogoGeneratorOptions {
  /** Fully built prompt, including the style directive. */
  readonly prompt: string;
  readonly width: number;
  readonly height: number;
  readonly seed?: number;
}

/** Turns a prompt into image bytes. */
export interface LogoGenerator {
  /** Stable provider name reported to the browser. */
  readonly provider: string;
  /** Model identifier reported to the browser. */
  readonly model: string;
  generate(options: LogoGeneratorOptions): Promise<GeneratedImage>;
}

/** Replaces the background of an image with transparency. */
export interface BackgroundRemover {
  remove(
    bytes: Uint8Array,
    dimensions: ImageDimensions,
  ): Promise<GeneratedImage>;
}
