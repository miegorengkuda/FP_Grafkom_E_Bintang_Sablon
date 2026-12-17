import { LOGO_ENDPOINT_PATH } from "../../src/ai/types";
import { createCloudflareBackgroundRemover } from "./cloudflare/background";
import {
  DEFAULT_AI_MODEL,
  createCloudflareGenerator,
} from "./cloudflare/generator";
import { parseAllowedOrigins } from "./core/cors";
import { handleLogoRequest, LOGO_WORKER_TIMEOUT_MS } from "./core/handler";
import type { LogoGenerator } from "./core/ports";

interface Env {
  readonly AI?: Ai;
  readonly IMAGES?: ImagesBinding;
  readonly LOGO_RATE_LIMITER?: RateLimit;
  readonly AI_PROVIDER?: string;
  readonly AI_MODEL?: string;
  readonly ALLOWED_ORIGINS?: string;
}

/** Provider used when the Worker configuration does not name one. */
const DEFAULT_PROVIDER = "cloudflare";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== LOGO_ENDPOINT_PATH) {
      return new Response("Not found", {
        status: 404,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }

    return handleLogoRequest(request, {
      generator: createGenerator(env),
      background:
        env.IMAGES === undefined
          ? null
          : createCloudflareBackgroundRemover(env.IMAGES),
      allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS),
      rateLimit: async (key) => {
        const limiter = env.LOGO_RATE_LIMITER;
        if (limiter === undefined) {
          return true;
        }
        const outcome = await limiter.limit({ key });
        return outcome.success;
      },
      timeoutMs: LOGO_WORKER_TIMEOUT_MS,
    });
  },
} satisfies ExportedHandler<Env>;

/**
 * Picks the generator named by the configuration. An unknown provider or a
 * missing binding leaves the endpoint without a generator, which the handler
 * reports as `not_configured`.
 */
function createGenerator(env: Env): LogoGenerator | null {
  const provider = env.AI_PROVIDER ?? DEFAULT_PROVIDER;
  if (provider !== DEFAULT_PROVIDER) {
    return null;
  }
  if (env.AI === undefined) {
    return null;
  }
  return createCloudflareGenerator(env.AI, env.AI_MODEL ?? DEFAULT_AI_MODEL);
}
