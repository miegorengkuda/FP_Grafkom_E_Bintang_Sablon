import { describe, expect, it } from "vitest";
import {
  DEFAULT_STYLE,
  parseLogoRequest,
} from "../api/src/core/contract";
import { corsHeaders, isOriginAllowed, parseAllowedOrigins } from "../api/src/core/cors";
import {
  handleLogoRequest,
  type LogoHandlerDeps,
} from "../api/src/core/handler";
import { buildPrompt, LOGO_IMAGE_SIZE } from "../api/src/core/prompt";
import type {
  BackgroundRemover,
  GeneratedImage,
  LogoGenerator,
} from "../api/src/core/ports";
import {
  LOGO_MAX_PROMPT_LENGTH,
  type LogoResponse,
} from "../src/ai/types";

const ORIGIN = "http://localhost:5173";

function generatorReturning(image: Partial<GeneratedImage> = {}): LogoGenerator {
  return {
    provider: "test-provider",
    model: "test-model",
    generate: async () => ({
      bytes: new Uint8Array([1, 2, 3]),
      mimeType: "image/jpeg",
      width: 512,
      height: 512,
      ...image,
    }),
  };
}

function deps(overrides: Partial<LogoHandlerDeps> = {}): LogoHandlerDeps {
  return {
    generator: generatorReturning(),
    background: null,
    allowedOrigins: [ORIGIN],
    rateLimit: async () => true,
    timeoutMs: 1000,
    ...overrides,
  };
}

function post(body: unknown, init?: RequestInit): Request {
  return new Request("https://logo.test/api/ai/logo", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    ...init,
  });
}

async function bodyOf(response: Response): Promise<LogoResponse> {
  const payload: unknown = await response.json();
  return payload as LogoResponse;
}

describe("logo request contract", () => {
  it("accepts a prompt and a known style", () => {
    const result = parseLogoRequest({ prompt: "  kucing  ", style: "retro" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.prompt).toBe("kucing");
      expect(result.value.style).toBe("retro");
    }
  });

  it("falls back to the default style", () => {
    const result = parseLogoRequest({ prompt: "kucing" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.style).toBe(DEFAULT_STYLE);
    }
  });

  it("rejects an empty prompt", () => {
    expect(parseLogoRequest({ prompt: "   " }).ok).toBe(false);
    expect(parseLogoRequest({}).ok).toBe(false);
    expect(parseLogoRequest(null).ok).toBe(false);
    expect(parseLogoRequest([]).ok).toBe(false);
  });

  it("rejects a prompt that is too long", () => {
    const result = parseLogoRequest({
      prompt: "a".repeat(LOGO_MAX_PROMPT_LENGTH + 1),
    });
    expect(result.ok).toBe(false);
  });

  it("accepts a prompt at the limit", () => {
    const result = parseLogoRequest({
      prompt: "a".repeat(LOGO_MAX_PROMPT_LENGTH),
    });
    expect(result.ok).toBe(true);
  });

  it("rejects an unknown style", () => {
    expect(parseLogoRequest({ prompt: "kucing", style: "cyberpunk" }).ok).toBe(
      false,
    );
  });
});

describe("prompt building", () => {
  it("adds the style directive and the closing directive", () => {
    const prompt = buildPrompt("kucing lucu", "geometris");
    expect(prompt).toContain("kucing lucu");
    expect(prompt).toContain("geometric");
    expect(prompt).toContain("background");
  });

  it("uses a different directive per style", () => {
    const prompts = (["grafis", "retro", "geometris"] as const).map((style) =>
      buildPrompt("kucing", style),
    );
    expect(new Set(prompts).size).toBe(3);
  });
});

describe("origin allowlist", () => {
  it("reads a comma separated list", () => {
    expect(parseAllowedOrigins("https://a.test, https://b.test")).toEqual([
      "https://a.test",
      "https://b.test",
    ]);
  });

  it("falls back to the local dev server", () => {
    expect(parseAllowedOrigins(undefined)).toEqual([ORIGIN]);
    expect(parseAllowedOrigins("  ")).toEqual([ORIGIN]);
  });

  it("allows a listed origin and blocks the others", () => {
    expect(isOriginAllowed(ORIGIN, [ORIGIN])).toBe(true);
    expect(isOriginAllowed("https://evil.test", [ORIGIN])).toBe(false);
  });

  it("allows every origin with a wildcard", () => {
    expect(isOriginAllowed("https://any.test", ["*"])).toBe(true);
  });

  it("allows a request without an origin", () => {
    expect(isOriginAllowed(null, [ORIGIN])).toBe(true);
  });

  it("echoes the origin only when it is allowed", () => {
    expect(corsHeaders(ORIGIN, [ORIGIN])["access-control-allow-origin"]).toBe(
      ORIGIN,
    );
    expect(
      corsHeaders("https://evil.test", [ORIGIN])["access-control-allow-origin"],
    ).toBeUndefined();
  });
});

describe("logo endpoint", () => {
  it("answers a preflight request", async () => {
    const response = await handleLogoRequest(
      new Request("https://logo.test/api/ai/logo", { method: "OPTIONS" }),
      deps(),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-methods")).toContain(
      "POST",
    );
  });

  it("rejects a request that does not use POST", async () => {
    const response = await handleLogoRequest(
      new Request("https://logo.test/api/ai/logo", { method: "GET" }),
      deps(),
    );
    expect(response.status).toBe(405);
    expect((await bodyOf(response)).ok).toBe(false);
  });

  it("rejects an origin that is not allowed", async () => {
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }, { headers: { origin: "https://evil.test" } }),
      deps(),
    );
    expect(response.status).toBe(403);
    const body = await bodyOf(response);
    expect(body.ok).toBe(false);
    if (!body.ok) {
      expect(body.error).toBe("forbidden_origin");
    }
  });

  it("allows an origin from the allowlist", async () => {
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }, { headers: { origin: ORIGIN } }),
      deps(),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
  });

  it("rejects a body that is not valid json", async () => {
    const request = new Request("https://logo.test/api/ai/logo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{not json",
    });
    const response = await handleLogoRequest(request, deps());
    expect(response.status).toBe(400);
    const body = await bodyOf(response);
    if (!body.ok) {
      expect(body.error).toBe("invalid_request");
    }
  });

  it("rejects an empty prompt", async () => {
    const response = await handleLogoRequest(post({ prompt: "" }), deps());
    expect(response.status).toBe(400);
  });

  it("reports a missing provider as not configured", async () => {
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ generator: null }),
    );
    expect(response.status).toBe(503);
    const body = await bodyOf(response);
    if (!body.ok) {
      expect(body.error).toBe("not_configured");
    }
  });

  it("reports a rejected rate limit", async () => {
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ rateLimit: async () => false }),
    );
    expect(response.status).toBe(429);
    const body = await bodyOf(response);
    if (!body.ok) {
      expect(body.error).toBe("rate_limited");
    }
  });

  it("passes the caller address to the rate limiter", async () => {
    const seen: string[] = [];
    await handleLogoRequest(
      post(
        { prompt: "kucing" },
        { headers: { "cf-connecting-ip": "203.0.113.7" } },
      ),
      deps({
        rateLimit: async (key) => {
          seen.push(key);
          return true;
        },
      }),
    );
    expect(seen).toEqual(["203.0.113.7"]);
  });

  it("reports a provider failure", async () => {
    const failing: LogoGenerator = {
      provider: "test-provider",
      model: "test-model",
      generate: async () => {
        throw new Error("model exploded");
      },
    };
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ generator: failing }),
    );
    expect(response.status).toBe(502);
    const body = await bodyOf(response);
    if (!body.ok) {
      expect(body.error).toBe("provider_error");
    }
  });

  it("reports a provider that never answers", async () => {
    const hanging: LogoGenerator = {
      provider: "test-provider",
      model: "test-model",
      generate: () => new Promise<GeneratedImage>(() => {}),
    };
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ generator: hanging, timeoutMs: 20 }),
    );
    expect(response.status).toBe(504);
    const body = await bodyOf(response);
    if (!body.ok) {
      expect(body.error).toBe("timeout");
    }
  });

  it("returns the generated artwork", async () => {
    const response = await handleLogoRequest(post({ prompt: "kucing" }), deps());
    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    expect(body.ok).toBe(true);
    if (body.ok) {
      expect(body.image.startsWith("data:image/jpeg;base64,")).toBe(true);
      expect(body.provider).toBe("test-provider");
      expect(body.model).toBe("test-model");
      expect(body.demo).toBe(false);
      expect(body.transparent).toBe(false);
      expect(body.width).toBe(LOGO_IMAGE_SIZE);
      expect(body.height).toBe(LOGO_IMAGE_SIZE);
    }
  });

  it("removes the background when the remover is available", async () => {
    const remover: BackgroundRemover = {
      remove: async (_bytes, dimensions) => ({
        bytes: new Uint8Array([9, 9]),
        mimeType: "image/png",
        width: dimensions.width,
        height: dimensions.height,
      }),
    };
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ background: remover }),
    );
    const body = await bodyOf(response);
    expect(body.ok).toBe(true);
    if (body.ok) {
      expect(body.image.startsWith("data:image/png;base64,")).toBe(true);
      expect(body.transparent).toBe(true);
    }
  });

  it("falls back to the raw artwork when the remover fails", async () => {
    const remover: BackgroundRemover = {
      remove: async () => {
        throw new Error("images binding unavailable");
      },
    };
    const response = await handleLogoRequest(
      post({ prompt: "kucing" }),
      deps({ background: remover }),
    );
    expect(response.status).toBe(200);
    const body = await bodyOf(response);
    expect(body.ok).toBe(true);
    if (body.ok) {
      expect(body.image.startsWith("data:image/jpeg;base64,")).toBe(true);
      expect(body.transparent).toBe(false);
    }
  });

  it("never caches an answer", async () => {
    const response = await handleLogoRequest(post({ prompt: "kucing" }), deps());
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
