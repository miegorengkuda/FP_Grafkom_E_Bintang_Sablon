import type {
  LogoErrorCode,
  LogoFailure,
  LogoResponse,
  LogoSuccess,
} from "../../../src/ai/types";
import { corsHeaders, isOriginAllowed } from "./cors";
import { parseLogoRequest } from "./contract";
import { buildPrompt, LOGO_IMAGE_SIZE } from "./prompt";
import type { BackgroundRemover, GeneratedImage, LogoGenerator } from "./ports";

/** How long the Worker waits for the model before it gives up. */
export const LOGO_WORKER_TIMEOUT_MS = 20_000;

export interface LogoHandlerDeps {
  /** Null when the Workers AI binding is not configured. */
  readonly generator: LogoGenerator | null;
  /** Null when the Images binding is not configured. */
  readonly background: BackgroundRemover | null;
  readonly allowedOrigins: readonly string[];
  /** Resolves false when the caller used up its allowance. */
  readonly rateLimit: (key: string) => Promise<boolean>;
  readonly timeoutMs: number;
}

type WorkResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: "timeout" | "failed" };

/**
 * Handles a logo request. Every external dependency arrives through `deps`,
 * so the whole flow can be tested without a network.
 */
export async function handleLogoRequest(
  request: Request,
  deps: LogoHandlerDeps,
): Promise<Response> {
  const origin = request.headers.get("origin");
  const headers = corsHeaders(origin, deps.allowedOrigins);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== "POST") {
    return failure(
      "method_not_allowed",
      "Gunakan POST untuk membuat logo.",
      405,
      headers,
    );
  }
  if (!isOriginAllowed(origin, deps.allowedOrigins)) {
    return failure(
      "forbidden_origin",
      "Origin tidak diizinkan.",
      403,
      headers,
    );
  }

  const allowed = await deps.rateLimit(rateLimitKey(request));
  if (!allowed) {
    return failure(
      "rate_limited",
      "Terlalu banyak permintaan. Coba lagi sebentar.",
      429,
      headers,
    );
  }

  const body = await readJsonBody(request);
  if (body === null) {
    return failure("invalid_request", "Body JSON tidak valid.", 400, headers);
  }
  const parsed = parseLogoRequest(body);
  if (!parsed.ok) {
    return failure("invalid_request", parsed.message, 400, headers);
  }

  if (deps.generator === null) {
    return failure(
      "not_configured",
      "Layanan AI belum dikonfigurasi.",
      503,
      headers,
    );
  }

  const generator = deps.generator;
  const prompt = buildPrompt(parsed.value.prompt, parsed.value.style);
  const result = await runWithTimeout(
    () =>
      generator.generate({
        prompt,
        width: LOGO_IMAGE_SIZE,
        height: LOGO_IMAGE_SIZE,
      }),
    deps.timeoutMs,
  );
  if (!result.ok) {
    if (result.reason === "timeout") {
      return failure(
        "timeout",
        "Model AI terlalu lama merespons.",
        504,
        headers,
      );
    }
    return failure("provider_error", "Model AI gagal merespons.", 502, headers);
  }

  let image = result.value;
  if (deps.background !== null) {
    try {
      image = await deps.background.remove(image.bytes, {
        width: image.width,
        height: image.height,
      });
    } catch {
      image = result.value;
    }
  }

  const success: LogoSuccess = {
    ok: true,
    image: toDataUrl(image),
    provider: generator.provider,
    model: generator.model,
    demo: false,
    transparent: image.mimeType === "image/png",
    width: image.width,
    height: image.height,
  };
  return jsonResponse(success, 200, headers);
}

function rateLimitKey(request: Request): string {
  return request.headers.get("cf-connecting-ip") ?? "anonymous";
}

async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    const body: unknown = await request.json();
    return body;
  } catch {
    return null;
  }
}

async function runWithTimeout<T>(
  work: () => Promise<T>,
  timeoutMs: number,
): Promise<WorkResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{
    readonly ok: false;
    readonly reason: "timeout";
  }>((resolve) => {
    timer = setTimeout(() => resolve({ ok: false, reason: "timeout" }), timeoutMs);
  });
  const started = work().then(
    (value) => ({ ok: true, value }) as const,
    () => ({ ok: false, reason: "failed" }) as const,
  );
  try {
    return await Promise.race([started, timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function toDataUrl(image: GeneratedImage): string {
  return `data:${image.mimeType};base64,${toBase64(image.bytes)}`;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function failure(
  error: LogoErrorCode,
  message: string,
  status: number,
  headers: Record<string, string>,
): Response {
  const body: LogoFailure = { ok: false, error, message };
  return jsonResponse(body, status, headers);
}

function jsonResponse(
  body: LogoResponse,
  status: number,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}
