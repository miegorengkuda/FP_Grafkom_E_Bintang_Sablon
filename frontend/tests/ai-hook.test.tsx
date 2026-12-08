// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  useLogoGenerator,
  type LogoGeneratorApi,
  type UseLogoGeneratorOptions,
} from "../src/ai/useLogoGenerator";

const actEnvironment = globalThis as unknown as {
  IS_REACT_ACT_ENVIRONMENT: boolean;
};
actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;

const FIRST_IMAGE = "data:image/png;base64,FIRST";
const SECOND_IMAGE = "data:image/png;base64,SECOND";

function successResponse(image: string): Response {
  return new Response(
    JSON.stringify({
      ok: true,
      image,
      provider: "test-provider",
      model: "test-model",
      demo: false,
      transparent: true,
      width: 512,
      height: 512,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

let container: HTMLDivElement;
let root: Root;
let latest: LogoGeneratorApi | undefined;

function Harness({ options }: { options: UseLogoGeneratorOptions }) {
  const api = useLogoGenerator(options);
  useEffect(() => {
    latest = api;
  }, [api]);
  return null;
}

async function mount(options: UseLogoGeneratorOptions = {}): Promise<void> {
  await act(async () => {
    root.render(<Harness options={options} />);
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  latest = undefined;
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe("logo generator hook", () => {
  it("starts idle", async () => {
    await mount();
    expect(latest?.status).toBe("idle");
    expect(latest?.image).toBeNull();
    expect(latest?.demo).toBe(false);
  });

  it("keeps the artwork of the service", async () => {
    await mount({
      client: {
        fetchImpl: (async () => successResponse(FIRST_IMAGE)) as typeof fetch,
      },
    });
    await act(async () => {
      await latest?.generate("kucing");
    });
    expect(latest?.status).toBe("ready");
    expect(latest?.demo).toBe(false);
    expect(latest?.image).toBe(FIRST_IMAGE);
    expect(latest?.error).toBeNull();
    expect(latest?.provider).toBe("test-provider");
  });

  it("falls back to the demo logo when the service fails", async () => {
    await mount({
      client: {
        fetchImpl: (() => {
          throw new Error("offline");
        }) as typeof fetch,
      },
    });
    await act(async () => {
      await latest?.generate("kucing");
    });
    expect(latest?.status).toBe("ready");
    expect(latest?.demo).toBe(true);
    expect(latest?.image?.startsWith("data:image/svg+xml")).toBe(true);
    expect(latest?.error).toBe("network_error");
  });

  it("reports the fallback to the caller", async () => {
    const seen: string[] = [];
    await mount({
      client: {
        fetchImpl: (() => {
          throw new Error("offline");
        }) as typeof fetch,
      },
      onFallback: (error) => seen.push(error),
    });
    await act(async () => {
      await latest?.generate("kucing");
    });
    expect(seen).toEqual(["network_error"]);
  });

  it("falls back when the service answers with an error", async () => {
    await mount({
      client: {
        fetchImpl: (async () =>
          new Response(
            JSON.stringify({
              ok: false,
              error: "not_configured",
              message: "Layanan AI belum dikonfigurasi.",
            }),
            { status: 503, headers: { "content-type": "application/json" } },
          )) as typeof fetch,
      },
    });
    await act(async () => {
      await latest?.generate("kucing");
    });
    expect(latest?.demo).toBe(true);
    expect(latest?.error).toBe("not_configured");
  });

  it("clears the artwork on reset", async () => {
    await mount({
      client: {
        fetchImpl: (async () => successResponse(FIRST_IMAGE)) as typeof fetch,
      },
    });
    await act(async () => {
      await latest?.generate("kucing");
    });
    expect(latest?.image).toBe(FIRST_IMAGE);
    await act(async () => {
      latest?.reset();
    });
    expect(latest?.status).toBe("idle");
    expect(latest?.image).toBeNull();
    expect(latest?.error).toBeNull();
  });

  it("keeps the newest answer when an older one arrives late", async () => {
    const resolvers: ((response: Response) => void)[] = [];
    await mount({
      client: {
        fetchImpl: ((_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            resolvers.push(resolve);
            init?.signal?.addEventListener(
              "abort",
              () => {
                reject(new DOMException("The operation was aborted.", "AbortError"));
              },
              { once: true },
            );
          })) as typeof fetch,
      },
    });

    await act(async () => {
      void latest?.generate("kucing");
      void latest?.generate("anjing");
    });
    expect(resolvers.length).toBe(2);

    await act(async () => {
      resolvers[1]?.(successResponse(SECOND_IMAGE));
    });
    expect(latest?.image).toBe(SECOND_IMAGE);
  });
});
