import { afterEach, describe, expect, it, vi } from "vitest";
import { createConfig } from "../src/state/config";
import { addZoneLayer } from "../src/state/design";
import {
  analyzeAlphaPixels,
  calculateRotatedPrintExtents,
  clampImageDataAlpha,
  exportPrintAssets,
  fitPrintCanvasSize,
  PX_PER_CM,
} from "../src/scene/print-export";
import type { UvPanel } from "../src/scene/uv-panels";
import { classifyPrintSizeTier } from "../src/scene/print-placement";

interface FakeCanvas {
  width: number;
  height: number;
  readonly context: {
    clearRect: ReturnType<typeof vi.fn>;
    drawImage: ReturnType<typeof vi.fn>;
    fillRect: ReturnType<typeof vi.fn>;
    getImageData: ReturnType<typeof vi.fn>;
    putImageData: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    rotate: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    setTransform: ReturnType<typeof vi.fn>;
    translate: ReturnType<typeof vi.fn>;
  };
  readonly imageData: Uint8ClampedArray;
  getContext: ReturnType<typeof vi.fn>;
  toBlob: ReturnType<typeof vi.fn>;
  toDataURL: ReturnType<typeof vi.fn>;
}

const canvases: FakeCanvas[] = [];

function fakeCanvas(): FakeCanvas {
  const imageData = new Uint8ClampedArray(4);
  imageData[3] = 50;
  const context = {
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    getImageData: vi.fn(() => ({ data: imageData })),
    putImageData: vi.fn(),
    restore: vi.fn(),
    rotate: vi.fn(),
    save: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn(),
  };
  const canvas: FakeCanvas = {
    width: 1,
    height: 1,
    context,
    imageData,
    getContext: vi.fn(() => context),
    toBlob: vi.fn((callback: BlobCallback) => {
      callback(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }));
    }),
    toDataURL: vi.fn(() => "data:image/png;base64,AA=="),
  };
  canvases.push(canvas);
  return canvas;
}

class MockImage {
  readonly width = 100;
  readonly height = 50;
  readonly naturalWidth = 100;
  readonly naturalHeight = 50;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  decoding = "auto";
  crossOrigin = "";
  private source = "";

  get src(): string {
    return this.source;
  }

  set src(value: string) {
    this.source = value;
  }

  async decode(): Promise<void> {
    return Promise.resolve();
  }
}

const SMALL_PANEL: UvPanel = {
  zone: "front",
  bounds: {
    uMin: 0,
    uMax: 0.01,
    vMin: 0,
    vMax: 0.01,
  },
  uvPerMetre: 10,
  anchor: { u: 0.005, v: 0.005 },
  outline: [
    [
      { u: 0, v: 0 },
      { u: 0.01, v: 0 },
      { u: 0.01, v: 0.01 },
      { u: 0, v: 0.01 },
    ],
  ],
  mirrored: false,
  derived: "boundary",
};

afterEach(() => {
  canvases.length = 0;
  vi.unstubAllGlobals();
});

describe("300 DPI print math", () => {
  it("converts one centimetre to 118.11 pixels at 300 DPI", () => {
    expect(PX_PER_CM).toBeCloseTo(118.110236, 6);
    expect(Math.round(PX_PER_CM)).toBe(118);
  });

  it("converts physical dimensions to the requested pixel size", () => {
    const result = fitPrintCanvasSize(10, 20);
    expect(result.width).toBe(Math.round(10 * PX_PER_CM));
    expect(result.height).toBe(Math.round(20 * PX_PER_CM));
    expect(result.actualDpi).toBeCloseTo(300, 1);
  });

  it("records the effective DPI when a canvas is capped", () => {
    const result = fitPrintCanvasSize(10, 20, 1000, 1_000_000);
    expect(result.width).toBeLessThanOrEqual(1000);
    expect(result.height).toBeLessThanOrEqual(1000);
    expect(result.actualDpi).toBeLessThan(300);
    expect(result.actualDpi).toBeGreaterThan(0);
  });
});

describe("physical print tiers", () => {
  it("classifies logo, A4, and A3 production footprints", () => {
    expect(classifyPrintSizeTier(10, 10)).toBe("Logo");
    expect(classifyPrintSizeTier(21, 29.7)).toBe("A4");
    expect(classifyPrintSizeTier(29.7, 42)).toBe("A3");
  });
});

describe("rotated production bounds", () => {
  it("keeps the full diagonal of a rotated square", () => {
    const extents = calculateRotatedPrintExtents(
      { widthCm: 10, heightCm: 10 },
      45,
    );
    expect(extents.widthCm).toBeCloseTo(Math.sqrt(200), 6);
    expect(extents.heightCm).toBeCloseTo(Math.sqrt(200), 6);
  });

  it("swaps the axes of a quarter-turn rectangle", () => {
    const extents = calculateRotatedPrintExtents(
      { widthCm: 20, heightCm: 10 },
      90,
    );
    expect(extents.widthCm).toBeCloseTo(10, 6);
    expect(extents.heightCm).toBeCloseTo(20, 6);
  });
});

describe("print alpha inspection", () => {
  it("detects soft 10-30 percent edge pixels", () => {
    const pixels = new Uint8ClampedArray([
      10, 20, 30, 0,
      10, 20, 30, 51,
      10, 20, 30, 255,
    ]);
    const analysis = analyzeAlphaPixels(pixels, 3, 1);
    expect(analysis.semiTransparentPixels).toBe(1);
    expect(analysis.lowOpacityPixels).toBe(1);
    expect(analysis.softEdgePixels).toBe(1);
    expect(analysis.hasHaloRisk).toBe(true);
  });

  it("clamps low alpha to transparent for DTF output", () => {
    const pixels = new Uint8ClampedArray([
      10, 20, 30, 20,
      10, 20, 30, 230,
      10, 20, 30, 0,
    ]);
    clampImageDataAlpha(pixels, 0.85);
    expect(pixels[3]).toBe(0);
    expect(pixels[7]).toBe(255);
    expect(pixels[11]).toBe(0);
  });
});

describe("transparent zone export", () => {
  it("exports only active zones and never paints a garment background", async () => {
    vi.stubGlobal("document", {
      createElement: vi.fn(() => fakeCanvas()),
    });
    vi.stubGlobal("Image", MockImage);
    if (typeof URL.createObjectURL !== "function") {
      vi.stubGlobal("URL", {
        ...URL,
        createObjectURL: vi.fn(() => "blob:mock"),
        revokeObjectURL: vi.fn(),
      });
    }

    let config = createConfig();
    config = addZoneLayer(config, "front", {
      url: "data:image/png;base64,LOGO",
      name: "Logo",
      source: "upload",
      inkId: "dtf",
      scale: 0.1,
    });
    const result = await exportPrintAssets(config, {
      panels: { front: SMALL_PANEL },
    });

    expect(result.assets).toHaveLength(1);
    expect(result.front?.filename).toBe("front-print.png");
    expect(result.back).toBeUndefined();
    expect(result.left).toBeUndefined();

    const target = canvases[0];
    expect(target).toBeDefined();
    expect(target?.context.fillRect).not.toHaveBeenCalled();
    expect(target?.context.clearRect).toHaveBeenCalled();

    const clamped = canvases.find((canvas) =>
      canvas.context.putImageData.mock.calls.length > 0,
    );
    expect(clamped).toBeDefined();
    expect(clamped?.imageData[3]).toBe(0);
  });
});
