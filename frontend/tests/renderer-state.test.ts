import { describe, expect, it, vi } from "vitest";
import {
  restoreDefaultRendererState,
  type ResettableRenderer,
} from "../src/scene/renderer-state";

describe("renderer state cleanup", () => {
  it("restores frame clearing after a postprocessing composer unmounts", () => {
    const setRenderTarget = vi.fn();
    const clear = vi.fn();
    const renderer: ResettableRenderer = {
      autoClear: false,
      setRenderTarget,
      clear,
    };

    restoreDefaultRendererState(renderer);

    expect(setRenderTarget).toHaveBeenCalledWith(null);
    expect(renderer.autoClear).toBe(true);
    expect(clear).toHaveBeenCalledOnce();
  });
});
