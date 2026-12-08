import { describe, expect, it } from "vitest";
import {
  errorForStatus,
  requestLogo,
  resolveEndpoint,
} from "../src/ai/client";
import { LOGO_ENDPOINT_PATH, type LogoResponse } from "../src/ai/types";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function fakeFetch(
  handler: (input: string, init: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) =>
    handler(String(input), init ?? {})) as typeof fetch;
}

function hangingFetch(): typeof fetch {
  return ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        },
        { once: true },
      );
    })) as typeof fetch;
}

const SUCCESS: LogoResponse = {
  ok: true,
  image: "data:image/png;base64,AAAA",
  provider: "test-provider",
  model: "test-model",
  demo: false,
  transparent: true,
  width: 512,
  height: 512,
};

describe("logo endpoint address", () => {
  it("uses the configured endpoint", () => {
    expect(resolveEndpoint("https://logo.test/api/ai/logo")).toBe(
      "https://logo.test/api/ai/logo",
    );
  });

  it("falls back to the worker path", () => {
    expect(resolveEndpoint()).toBe(LOGO_ENDPOINT_PATH);
    expect(resolveEndpoint("")).toBe(LOGO_ENDPOINT_PATH);
  });
});

describe("status mapping", () => {
  it("maps every known status", () => {
    expect(errorForStatus(400)).toBe("invalid_request");
    expect(errorForStatus(403)).toBe("forbidden_origin");
    expect(errorForStatus(404)).toBe("not_found");
    expect(errorForStatus(405)).toBe("method_not_allowed");
    expect(errorForStatus(429)).toBe("rate_limited");
    expect(errorForStatus(503)).toBe("not_configured");
    expect(errorForStatus(504)).toBe("timeout");
    expect(errorForStatus(500)).toBe("provider_error");
    expect(errorForStatus(418)).toBe("unknown");
  });
});

describe("requesting a logo", () => {
  it("sends the prompt and the style", async () => {
    let seenBody = "";
    let seenUrl = "";
    await requestLogo(
      { prompt: "kucing", style: "retro" },
      {
        endpoint: "https://logo.test/api/ai/logo",
        fetchImpl: fakeFetch((input, init) => {
          seenUrl = input;
          seenBody = String(init.body ?? "");
          return jsonResponse(SUCCESS);
        }),
      },
    );
    expect(seenUrl).toBe("https://logo.test/api/ai/logo");
    expect(JSON.parse(seenBody)).toEqual({ prompt: "kucing", style: "retro" });
  });

  it("omits the style when none was chosen", async () => {
    let seenBody = "";
    await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: fakeFetch((_input, init) => {
          seenBody = String(init.body ?? "");
          return jsonResponse(SUCCESS);
        }),
      },
    );
    expect(JSON.parse(seenBody)).toEqual({ prompt: "kucing" });
  });

  it("returns the artwork of a successful answer", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      { fetchImpl: fakeFetch(() => jsonResponse(SUCCESS)) },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.image).toBe("data:image/png;base64,AAAA");
      expect(result.provider).toBe("test-provider");
      expect(result.model).toBe("test-model");
      expect(result.transparent).toBe(true);
      expect(result.width).toBe(512);
      expect(result.height).toBe(512);
    }
  });

  it("uses the error code of a failed answer", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: fakeFetch(() =>
          jsonResponse(
            { ok: false, error: "rate_limited", message: "Terlalu banyak." },
            429,
          ),
        ),
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("rate_limited");
      expect(result.message).toBe("Terlalu banyak.");
    }
  });

  it("falls back to the status when the body is missing", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: fakeFetch(
          () => new Response("gateway down", { status: 502 }),
        ),
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("provider_error");
    }
  });

  it("reports an answer that cannot be read", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: fakeFetch(
          () => new Response("not json", { status: 200 }),
        ),
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("invalid_response");
    }
  });

  it("reports a failed answer that arrived with a success status", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: fakeFetch(() =>
          jsonResponse({ ok: false, error: "provider_error", message: "no" }),
        ),
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("invalid_response");
    }
  });

  it("reports a network failure", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        fetchImpl: (() => {
          throw new Error("connection refused");
        }) as typeof fetch,
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("network_error");
    }
  });

  it("aborts a request that takes too long", async () => {
    const result = await requestLogo(
      { prompt: "kucing" },
      { fetchImpl: hangingFetch(), timeoutMs: 20 },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("timeout");
    }
  });

  it("cancels a request when the caller aborts", async () => {
    const controller = new AbortController();
    const pending = requestLogo(
      { prompt: "kucing" },
      { fetchImpl: hangingFetch(), signal: controller.signal, timeoutMs: 5000 },
    );
    controller.abort();
    const result = await pending;
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe("timeout");
    }
  });

  it("does not call the service when the caller aborted beforehand", async () => {
    const controller = new AbortController();
    controller.abort();
    let called = false;
    const result = await requestLogo(
      { prompt: "kucing" },
      {
        signal: controller.signal,
        fetchImpl: fakeFetch(() => {
          called = true;
          return jsonResponse(SUCCESS);
        }),
      },
    );
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
  });
});
