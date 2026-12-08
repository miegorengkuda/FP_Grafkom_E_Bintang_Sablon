import {
  LOGO_CLIENT_TIMEOUT_MS,
  LOGO_ENDPOINT_PATH,
  isLogoResponse,
  type LogoErrorCode,
  type LogoRequest,
} from "./types";

export interface LogoClientOptions {
  /** Absolute or relative URL of the Worker. */
  readonly endpoint?: string;
  /** How long the request may take before it is aborted. */
  readonly timeoutMs?: number;
  /** Signal that cancels the request, used when a component unmounts. */
  readonly signal?: AbortSignal;
  /** Injectable fetch, used by the tests. */
  readonly fetchImpl?: typeof fetch;
}

export type LogoClientResult =
  | {
      readonly ok: true;
      readonly image: string;
      readonly provider: string;
      readonly model: string;
      readonly transparent: boolean;
      readonly width: number;
      readonly height: number;
    }
  | { readonly ok: false; readonly error: LogoErrorCode; readonly message: string };

/**
 * Calls the logo endpoint. The request is aborted after the timeout so a
 * hanging Worker never blocks the interface.
 */
export async function requestLogo(
  request: LogoRequest,
  options: LogoClientOptions = {},
): Promise<LogoClientResult> {
  const endpoint = resolveEndpoint(options.endpoint);
  const timeoutMs = options.timeoutMs ?? LOGO_CLIENT_TIMEOUT_MS;
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();

  if (options.signal?.aborted === true) {
    controller.abort();
  } else {
    options.signal?.addEventListener("abort", abortFromCaller, { once: true });
  }

  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (controller.signal.aborted) {
      return {
        ok: false,
        error: "timeout",
        message: "Permintaan logo dibatalkan sebelum dimulai.",
      };
    }
    const response = await fetchWithTimeout(
      endpoint,
      request,
      controller,
      options.fetchImpl,
    );
    return await readResponse(response);
  } catch (error) {
    if (controller.signal.aborted || isAbortError(error)) {
      return {
        ok: false,
        error: "timeout",
        message: "Permintaan logo dibatalkan karena terlalu lama.",
      };
    }
    return {
      ok: false,
      error: "network_error",
      message: "Tidak dapat menghubungi layanan AI.",
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abortFromCaller);
  }
}

async function fetchWithTimeout(
  endpoint: string,
  request: LogoRequest,
  controller: AbortController,
  fetchImpl?: typeof fetch,
): Promise<Response> {
  const send: typeof fetch =
    fetchImpl ??
    ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const body: LogoRequest =
    request.style === undefined
      ? { prompt: request.prompt }
      : { prompt: request.prompt, style: request.style };
  return send(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: controller.signal,
  });
}

async function readResponse(response: Response): Promise<LogoClientResult> {
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (isLogoResponse(payload) && !payload.ok) {
      return { ok: false, error: payload.error, message: payload.message };
    }
    return {
      ok: false,
      error: errorForStatus(response.status),
      message: `Layanan AI menjawab dengan status ${response.status}.`,
    };
  }

  if (!isLogoResponse(payload) || !payload.ok) {
    return {
      ok: false,
      error: "invalid_response",
      message: "Jawaban layanan AI tidak dapat dibaca.",
    };
  }

  return {
    ok: true,
    image: payload.image,
    provider: payload.provider,
    model: payload.model,
    transparent: payload.transparent,
    width: payload.width,
    height: payload.height,
  };
}

/** Endpoint of the Worker, taken from the build configuration. */
export function resolveEndpoint(explicit?: string): string {
  if (explicit !== undefined && explicit.length > 0) {
    return explicit;
  }
  const configured: unknown = import.meta.env.VITE_AI_ENDPOINT;
  if (typeof configured === "string" && configured.length > 0) {
    return configured;
  }
  return LOGO_ENDPOINT_PATH;
}

/** Maps an HTTP status to the error code used by the interface. */
export function errorForStatus(status: number): LogoErrorCode {
  switch (status) {
    case 400:
      return "invalid_request";
    case 403:
      return "forbidden_origin";
    case 404:
      return "not_found";
    case 405:
      return "method_not_allowed";
    case 429:
      return "rate_limited";
    case 503:
      return "not_configured";
    case 504:
      return "timeout";
    default:
      return status >= 500 ? "provider_error" : "unknown";
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
