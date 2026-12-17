/** Minimal renderer surface needed to restore Three.js defaults. */
export interface ResettableRenderer {
  autoClear: boolean;
  setRenderTarget(target: null): void;
  clear(): void;
}

/**
 * Restore the default framebuffer state after a rendering path has disabled
 * clearing (for example, `postprocessing`'s EffectComposer). Without this,
 * the next ordinary R3F frame can draw onto stale pixels and leave trails.
 */
export function restoreDefaultRendererState(renderer: ResettableRenderer): void {
  renderer.setRenderTarget(null);
  renderer.autoClear = true;
  renderer.clear();
}
