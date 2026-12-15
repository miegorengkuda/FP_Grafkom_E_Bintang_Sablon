import * as THREE from "three";
import type { ColorId } from "../data/colors";
import { colorById } from "../data/colors";
import type { FabricId } from "../data/fabrics";
import { inkById, type InkId } from "../data/inks";
import type { ProductId } from "../data/products";
import type { ZoneId } from "../data/zones";
import {
  type DesignPlacement,
  type PrintLayer,
} from "../state/config";
import { layerInkId, zoneLayers } from "../state/design";
import { decodeHighResArtwork } from "../state/highres-store";
import { loadArtwork } from "./artwork";
import { FABRIC_FINISH_SKIP_FLAG } from "./garment";
import { inkVisual } from "./ink-profiles";
import { printCenterUv, printFootprintUv } from "./print-placement";
import {
  collectZoneMeshes,
  type GarmentPanels,
  type UvBounds,
  type UvPanel,
} from "./uv-panels";

/** Texture edge used by torso and hood print channels. */
export const TORSO_CANVAS_SIZE = 1024;

/** Texture edge used by sleeve print channels. */
export const SLEEVE_CANVAS_SIZE = 512;

export interface PrintCanvasSize {
  readonly width: number;
  readonly height: number;
}

/** Resolve the texture resolution for one print zone. */
export function canvasSizeForZone(zone: ZoneId): PrintCanvasSize {
  const edge = zone === "left" || zone === "right"
    ? SLEEVE_CANVAS_SIZE
    : TORSO_CANVAS_SIZE;
  return { width: edge, height: edge };
}

/** Alias used by callers that only need the square edge length. */
export function resolveCanvasSize(zone: ZoneId): number {
  return canvasSizeForZone(zone).width;
}

export interface ZonePrintOptions {
  readonly colorId: ColorId;
  readonly fabricId: FabricId;
  readonly designs: Readonly<Partial<Record<ZoneId, DesignPlacement>>>;
  readonly glow: boolean;
}

type PrintArtwork = HTMLImageElement | ImageBitmap;

interface PrintOverlay {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly sourceGeometry: THREE.BufferGeometry;
}

interface InkOverlaySlot {
  readonly inkCanvas: HTMLCanvasElement;
  readonly inkContext: CanvasRenderingContext2D;
  readonly inkTexture: THREE.CanvasTexture;
  readonly bumpTexture: THREE.CanvasTexture;
  readonly overlayMaterial: THREE.MeshPhysicalMaterial;
  readonly overlays: readonly PrintOverlay[];
  inkId: InkId | null;
  renderOrder: number;
}

interface CanvasChannel {
  readonly zone: ZoneId;
  readonly panel: UvPanel;
  readonly bounds: UvBounds;
  readonly meshes: readonly THREE.Mesh[];
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly canvasSize: PrintCanvasSize;
  readonly map: THREE.CanvasTexture;
  readonly inkSlots: InkOverlaySlot[];
  readonly artworkImages: Map<string, PrintArtwork>;
  signature: string;
  pendingImages: Set<string>;
  dirty: boolean;
  materialDirty: boolean;
}

function createCanvas(zone: ZoneId): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const size = canvasSizeForZone(zone);
  canvas.width = size.width;
  canvas.height = size.height;
  return canvas;
}

function canvasContext(
  canvas: HTMLCanvasElement,
  label: string,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error(`Unable to create the ${label} print canvas`);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return context;
}

function configureCanvasTexture(
  texture: THREE.CanvasTexture,
  colorSpace: THREE.ColorSpace,
  bounds: UvBounds,
  mirrored: boolean,
): void {
  const uRange = Math.max(bounds.uMax - bounds.uMin, 1e-6);
  const vRange = Math.max(bounds.vMax - bounds.vMin, 1e-6);

  texture.flipY = false;
  texture.colorSpace = colorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;

  // These baked GLB UVs run v downward in absolute terms, and flipY stays
  // disabled for glTF. The canvas top therefore maps to vMin, matching the
  // same screen-space transform used by the 2D editor.
  texture.repeat.set(
    (mirrored ? -1 : 1) / uRange,
    1 / vRange,
  );
  texture.offset.set(
    (mirrored ? bounds.uMax : -bounds.uMin) / uRange,
    -bounds.vMin / vRange,
  );
  texture.needsUpdate = true;
}

/**
 * Clip artwork to the panel's real UV islands. This keeps overflow inside the
 * 2D editor from reaching another chart and prevents the hoodie rim, whose UVs
 * sit outside the printable bounds, from sampling a clamped edge pixel.
 */
function clipToPrintableIslands(
  context: CanvasRenderingContext2D,
  panel: UvPanel,
  bounds: UvBounds,
  canvasSize: PrintCanvasSize,
): boolean {
  const uRange = Math.max(bounds.uMax - bounds.uMin, 1e-6);
  const vRange = Math.max(bounds.vMax - bounds.vMin, 1e-6);
  let hasIsland = false;

  context.beginPath();
  for (const loop of panel.outline) {
    const start = loop[0];
    if (!start) {
      continue;
    }
    const startX =
      ((panel.mirrored ? bounds.uMax - start.u : start.u - bounds.uMin) /
        uRange) *
      canvasSize.width;
    const startY =
      ((start.v - bounds.vMin) / vRange) * canvasSize.height;
    context.moveTo(startX, startY);
    for (let index = 1; index < loop.length; index += 1) {
      const point = loop[index];
      if (!point) {
        continue;
      }
      const x =
        ((panel.mirrored ? bounds.uMax - point.u : point.u - bounds.uMin) /
          uRange) *
        canvasSize.width;
      const y =
        ((point.v - bounds.vMin) / vRange) * canvasSize.height;
      context.lineTo(x, y);
    }
    context.closePath();
    hasIsland = true;
  }

  if (!hasIsland) {
    return false;
  }
  context.clip("evenodd");
  return true;
}

function channelSignature(
  options: ZonePrintOptions,
  design: DesignPlacement | undefined,
): string {
  if (!design) {
    return `${options.colorId}|${options.fabricId}|empty`;
  }
  const layers = zoneLayers(design)
    .map((layer) =>
      [
        layer.id,
        layer.url,
        layer.x,
        layer.y,
        layer.scale,
        layer.rotation,
        layerInkId(layer, design),
      ].join(","),
    )
    .join(";");
  return [
    options.colorId,
    options.fabricId,
    options.glow ? "glow" : "day",
    design.inkId,
    layers,
  ].join("|");
}

function artworkAspect(image: PrintArtwork): number {
  const width =
    "naturalWidth" in image
      ? image.naturalWidth || image.width
      : image.width;
  const height =
    "naturalHeight" in image
      ? image.naturalHeight || image.height
      : image.height;
  return width > 0 && height > 0 ? width / height : 1;
}

function drawBaseArtwork(
  context: CanvasRenderingContext2D,
  image: PrintArtwork,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  rotation: number,
): void {
  context.save();
  context.translate(centerX, centerY);
  context.rotate(rotation);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.restore();
}

function drawInkArtwork(
  context: CanvasRenderingContext2D,
  image: PrintArtwork,
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  rotation: number,
): void {
  context.save();
  context.translate(centerX, centerY);
  context.rotate(rotation);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.restore();
}

/**
 * Turn the composited artwork alpha into a white silhouette. Applying this
 * once after all layers have been drawn keeps earlier layers intact when two
 * decals do not overlap.
 */
function maskInkArtwork(
  context: CanvasRenderingContext2D,
  canvasSize: PrintCanvasSize,
): void {
  context.save();
  context.globalCompositeOperation = "source-in";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvasSize.width, canvasSize.height);
  context.restore();
}

/**
 * Create one front-facing overlay mesh per printable garment mesh. The
 * overlay keeps the garment UVs, but its alpha map removes every pixel outside
 * the artwork so the ink material never affects the surrounding fabric.
 */
function createPrintOverlays(
  meshes: readonly THREE.Mesh[],
  material: THREE.MeshPhysicalMaterial,
  slotIndex: number,
): PrintOverlay[] {
  const suffix = slotIndex === 0 ? "" : `_${slotIndex}`;
  return meshes.map((mesh) => {
    const geometry = mesh.geometry.clone();
    const overlay = new THREE.Mesh(geometry, material);
    overlay.name = `${mesh.name}__ink_overlay${suffix}`;
    overlay.userData[FABRIC_FINISH_SKIP_FLAG] = true;
    overlay.castShadow = false;
    overlay.receiveShadow = mesh.receiveShadow;
    overlay.renderOrder = 1 + slotIndex;
    mesh.add(overlay);

    return {
      mesh: overlay,
      geometry,
      sourceGeometry: mesh.geometry,
    };
  });
}

function createInkOverlaySlot(
  zone: ZoneId,
  bounds: UvBounds,
  mirrored: boolean,
  meshes: readonly THREE.Mesh[],
  slotIndex: number,
): InkOverlaySlot {
  const inkCanvas = createCanvas(zone);
  const inkContext = canvasContext(inkCanvas, `${zone} ink ${slotIndex}`);
  const inkTexture = new THREE.CanvasTexture(inkCanvas);
  const bumpTexture = new THREE.CanvasTexture(inkCanvas);
  configureCanvasTexture(inkTexture, THREE.SRGBColorSpace, bounds, mirrored);
  configureCanvasTexture(bumpTexture, THREE.NoColorSpace, bounds, mirrored);

  const overlayMaterial = new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    roughness: 1,
    metalness: 0,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: true,
    alphaTest: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const overlays = createPrintOverlays(meshes, overlayMaterial, slotIndex);

  return {
    inkCanvas,
    inkContext,
    inkTexture,
    bumpTexture,
    overlayMaterial,
    overlays,
    inkId: null,
    renderOrder: 1 + slotIndex,
  };
}

/** Move an overlay away from the cloth by the ink's physical lift. */
function updatePrintOverlayLift(
  overlay: PrintOverlay,
  lift: number,
): void {
  const sourcePosition = overlay.sourceGeometry.getAttribute("position");
  const sourceNormal = overlay.sourceGeometry.getAttribute("normal");
  const position = overlay.geometry.getAttribute("position");
  const normal = sourceNormal ?? overlay.geometry.getAttribute("normal");
  if (!sourcePosition || !position || !normal) {
    return;
  }

  const count = Math.min(sourcePosition.count, position.count);
  for (let index = 0; index < count; index += 1) {
    position.setXYZ(
      index,
      sourcePosition.getX(index) + normal.getX(index) * lift,
      sourcePosition.getY(index) + normal.getY(index) * lift,
      sourcePosition.getZ(index) + normal.getZ(index) * lift,
    );
  }
  position.needsUpdate = true;
  overlay.geometry.computeBoundingBox();
  overlay.geometry.computeBoundingSphere();
}

/**
 * The baked GLB shells are double-sided, so the inside of a panel would sample
 * the print canvas from behind. Back faces are routed to the solid fabric
 * colour instead, while normals, roughness and fabric lighting stay intact.
 */
const INTERIOR_UNIFORMS = new WeakMap<
  THREE.Material,
  { value: THREE.Color }
>();

function applyInteriorFabricColor(
  material: THREE.MeshStandardMaterial,
  color: string,
): void {
  let uniform = INTERIOR_UNIFORMS.get(material);
  if (!uniform) {
    uniform = { value: new THREE.Color(color) };
    INTERIOR_UNIFORMS.set(material, uniform);
    const shared = uniform;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uFabricInterior = shared;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uFabricInterior;",
        )
        // After the map and vertex colours: interior faces show flat fabric.
        .replace(
          "#include <color_fragment>",
          "#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = uFabricInterior;",
        )
        // Ink glow must stay outside too.
        .replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\nif (!gl_FrontFacing) totalEmissiveRadiance = vec3(0.0);",
        );
    };
    material.customProgramCacheKey = () => "uv-print-interior";
    material.needsUpdate = true;
    return;
  }
  uniform.value.set(color);
}

/**
 * One CanvasTexture per printable panel. The canvas is composited with the
 * garment colour and artwork, then mapped directly through the baked GLB UVs.
 */
export class ZonePrintLayer {
  private readonly channels: CanvasChannel[] = [];
  private options: ZonePrintOptions | null = null;
  private frame: number | null = null;
  private started = false;
  private disposed = false;

  constructor(
    root: THREE.Object3D,
    productId: ProductId,
    panels: GarmentPanels,
  ) {
    for (const zone of Object.keys(panels.panels) as ZoneId[]) {
      const panel = panels.panels[zone];
      if (!panel) {
        continue;
      }
      const meshes = collectZoneMeshes(root, productId, zone);
      if (meshes.length === 0) {
        continue;
      }

      const canvas = createCanvas(zone);
      const context = canvasContext(canvas, `${zone} base`);
      const canvasSize = canvasSizeForZone(zone);
      const map = new THREE.CanvasTexture(canvas);
      configureCanvasTexture(map, THREE.SRGBColorSpace, panel.bounds, panel.mirrored);

      const initialSlot = createInkOverlaySlot(
        zone,
        panel.bounds,
        panel.mirrored,
        meshes,
        0,
      );

      this.channels.push({
        zone,
        panel,
        bounds: panel.bounds,
        meshes,
        canvas,
        context,
        canvasSize,
        map,
        inkSlots: [initialSlot],
        artworkImages: new Map<string, PrintArtwork>(),
        signature: "",
        pendingImages: new Set<string>(),
        dirty: true,
        materialDirty: true,
      });
    }
  }

  update(options: ZonePrintOptions): void {
    if (this.disposed) {
      return;
    }
    this.options = options;
    let dirty = false;

    for (const channel of this.channels) {
      const design = options.designs[channel.zone];
      const signature = channelSignature(options, design);
      if (signature !== channel.signature) {
        channel.signature = signature;
        channel.dirty = true;
        dirty = true;
      }
      // `applyFabricFinish` replaces the map on every colour/fabric update.
      // Detect that here so the canvas is reattached even if the print itself
      // did not change.
      if (
        !channel.materialDirty &&
        channel.meshes.some((mesh) => {
          const material = mesh.material;
          return (
            material instanceof THREE.MeshStandardMaterial &&
            material.map !== channel.map
          );
        })
      ) {
        channel.materialDirty = true;
      }
      if (channel.materialDirty) {
        dirty = true;
      }
    }

    if (!this.started) {
      this.started = true;
      this.flush();
      return;
    }
    if (dirty) {
      this.schedule();
    }
  }

  private schedule(): void {
    if (this.disposed || this.frame !== null) {
      return;
    }
    if (typeof requestAnimationFrame !== "function") {
      this.flush();
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.flush();
    });
  }

  private flush(): void {
    const options = this.options;
    if (this.disposed || !options) {
      return;
    }

    const color = colorById(options.colorId).hex;
    for (const channel of this.channels) {
      // `drawChannel` clears `dirty`, so remember why this channel changed
      // before redrawing it. A design or ink change must refresh both the
      // artwork canvas and the material that renders it.
      const materialUpdateRequired = channel.dirty || channel.materialDirty;
      if (channel.dirty) {
        this.drawChannel(channel, options, color);
      }
      if (materialUpdateRequired) {
        this.applyMaterials(channel, options);
        channel.materialDirty = false;
      }
    }
  }

  private drawChannel(
    channel: CanvasChannel,
    options: ZonePrintOptions,
    color: string,
  ): void {
    channel.context.setTransform(1, 0, 0, 1, 0, 0);
    channel.context.clearRect(
      0,
      0,
      channel.canvasSize.width,
      channel.canvasSize.height,
    );
    channel.context.fillStyle = color;
    channel.context.fillRect(
      0,
      0,
      channel.canvasSize.width,
      channel.canvasSize.height,
    );

    const design = options.designs[channel.zone];
    const activeLayers = design
      ? zoneLayers(design).filter((layer) => layer.url.length > 0)
      : [];

    // Order distinct inks by their front-most layer so front-most ink groups
    // get higher renderOrder when two decals overlap.
    const lastIndexByInk = new Map<InkId, number>();
    activeLayers.forEach((layer, index) => {
      if (design) {
        lastIndexByInk.set(layerInkId(layer, design), index);
      }
    });
    const activeInks = Array.from(lastIndexByInk.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([inkId]) => inkId);

    while (channel.inkSlots.length < activeInks.length) {
      channel.inkSlots.push(
        createInkOverlaySlot(
          channel.zone,
          channel.bounds,
          channel.panel.mirrored,
          channel.meshes,
          channel.inkSlots.length,
        ),
      );
    }

    const drawnLayers: Array<{
      readonly inkId: InkId;
      readonly image: PrintArtwork;
      readonly centerX: number;
      readonly centerY: number;
      readonly width: number;
      readonly height: number;
      readonly rotation: number;
    }> = [];

    if (design && activeLayers.length > 0) {
      const uRange = Math.max(
        channel.bounds.uMax - channel.bounds.uMin,
        1e-6,
      );
      const vRange = Math.max(
        channel.bounds.vMax - channel.bounds.vMin,
        1e-6,
      );

      // Layers are ordered back-to-front. Drawing them in array order makes
      // the last layer the visible front-most decal on the UV canvas.
      for (const layer of activeLayers) {
        const image = this.ensureArtwork(channel, layer);
        if (!image) {
          continue;
        }
        const aspect = artworkAspect(image);
        const footprint = printFootprintUv(
          channel.zone,
          layer.scale,
          aspect,
          channel.panel.uvPerMetre,
        );
        const center = printCenterUv(
          channel.bounds,
          layer.x,
          layer.y,
          channel.panel.mirrored,
          channel.panel.anchor,
        );
        const centerX =
          ((channel.panel.mirrored
            ? channel.bounds.uMax - center.u
            : center.u - channel.bounds.uMin) /
            uRange) *
          channel.canvasSize.width;
        const centerY =
          ((center.v - channel.bounds.vMin) / vRange) * channel.canvasSize.height;
        const width = Math.max(
          1,
          (footprint.width / uRange) * channel.canvasSize.width,
        );
        const height = Math.max(
          1,
          (footprint.height / vRange) * channel.canvasSize.height,
        );
        const rotation = THREE.MathUtils.degToRad(layer.rotation);

        channel.context.save();
        const clipped = clipToPrintableIslands(
          channel.context,
          channel.panel,
          channel.bounds,
          channel.canvasSize,
        );
        if (!clipped) {
          channel.context.restore();
          continue;
        }
        drawBaseArtwork(
          channel.context,
          image,
          centerX,
          centerY,
          width,
          height,
          rotation,
        );
        channel.context.restore();
        drawnLayers.push({
          inkId: layerInkId(layer, design),
          image,
          centerX,
          centerY,
          width,
          height,
          rotation,
        });
      }
    }

    for (let slotIndex = 0; slotIndex < channel.inkSlots.length; slotIndex += 1) {
      const slot = channel.inkSlots[slotIndex];
      if (!slot) {
        continue;
      }
      slot.inkContext.setTransform(1, 0, 0, 1, 0, 0);
      slot.inkContext.globalCompositeOperation = "source-over";
      slot.inkContext.clearRect(
        0,
        0,
        channel.canvasSize.width,
        channel.canvasSize.height,
      );

      const targetInk = activeInks[slotIndex] ?? null;
      slot.inkId = targetInk;
      slot.renderOrder = 1 + slotIndex;

      if (targetInk && drawnLayers.length > 0) {
        slot.inkContext.save();
        const clipped = clipToPrintableIslands(
          slot.inkContext,
          channel.panel,
          channel.bounds,
          channel.canvasSize,
        );
        if (clipped) {
          let drawnTarget = false;
          for (const item of drawnLayers) {
            if (item.inkId === targetInk) {
              slot.inkContext.globalCompositeOperation = "source-over";
              drawInkArtwork(
                slot.inkContext,
                item.image,
                item.centerX,
                item.centerY,
                item.width,
                item.height,
                item.rotation,
              );
              drawnTarget = true;
            } else if (drawnTarget) {
              // Cut out overlapping decals of other ink types sitting in front
              // so lower layers never poke through or bleed glow into top decals.
              slot.inkContext.globalCompositeOperation = "destination-out";
              drawInkArtwork(
                slot.inkContext,
                item.image,
                item.centerX,
                item.centerY,
                item.width,
                item.height,
                item.rotation,
              );
            }
          }
        }
        slot.inkContext.restore();
        slot.inkContext.globalCompositeOperation = "source-over";
        maskInkArtwork(slot.inkContext, channel.canvasSize);
      }

      slot.inkTexture.needsUpdate = true;
      slot.bumpTexture.needsUpdate = true;
    }

    channel.map.needsUpdate = true;
    channel.dirty = false;
  }

  private ensureArtwork(
    channel: CanvasChannel,
    layer: PrintLayer,
  ): PrintArtwork | null {
    const url = layer.url;
    const ready = channel.artworkImages.get(url);
    if (ready) {
      return ready;
    }
    if (channel.pendingImages.has(url)) {
      return null;
    }
    channel.pendingImages.add(url);
    void (async () => {
      try {
        const highResolution = await decodeHighResArtwork(layer);
        const image = highResolution ?? (await loadArtwork(url));
        if (this.disposed) {
          if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
            image.close();
          }
          return;
        }
        channel.artworkImages.set(url, image);
        channel.dirty = true;
        this.schedule();
      } catch {
        // A missing artwork must not prevent the garment from rendering.
      } finally {
        channel.pendingImages.delete(url);
      }
    })();
    return null;
  }

  private applyMaterials(
    channel: CanvasChannel,
    options: ZonePrintOptions,
  ): void {
    const fabricHex = colorById(options.colorId).hex;

    for (const mesh of channel.meshes) {
      const material = mesh.material;
      if (!(material instanceof THREE.MeshStandardMaterial)) {
        continue;
      }

      if (material.map !== channel.map) {
        material.map = channel.map;
        material.needsUpdate = true;
      }
      material.color.set("#ffffff");

      // The printable GLB zones are single surfaces with DoubleSide cloth
      // materials (there is no separate lining mesh). Keep the printed map on
      // the outer faces and the plain fabric colour on the inner lining.
      if (material.side === THREE.DoubleSide) {
        applyInteriorFabricColor(material, fabricHex);
      }

      // Ink response belongs to the front-facing print overlay, never to the
      // fabric material underneath it.
      if (material.emissiveMap !== null) {
        material.emissiveMap = null;
        material.needsUpdate = true;
      }
      material.emissive.set("#000000");
      material.emissiveIntensity = 0;
      material.toneMapped = true;
      if (material.bumpMap !== null) {
        material.bumpMap = null;
        material.needsUpdate = true;
      }
      material.bumpScale = 0;
      if (material instanceof THREE.MeshPhysicalMaterial) {
        material.clearcoat = 0;
        material.clearcoatRoughness = 0.5;
      }
    }

    for (const slot of channel.inkSlots) {
      const hasInk = slot.inkId !== null;
      const ink = slot.inkId ? inkById(slot.inkId) : null;
      const visual = slot.inkId ? inkVisual(slot.inkId) : null;
      const glowOn = Boolean(options.glow && ink?.glowsInTheDark && visual);

      const overlay = slot.overlayMaterial;
      let overlayChanged = false;
      if (overlay.map !== channel.map) {
        overlay.map = channel.map;
        overlayChanged = true;
      }
      if (overlay.alphaMap !== slot.inkTexture) {
        overlay.alphaMap = slot.inkTexture;
        overlayChanged = true;
      }

      const emissiveMap = glowOn ? slot.inkTexture : null;
      if (overlay.emissiveMap !== emissiveMap) {
        overlay.emissiveMap = emissiveMap;
        overlayChanged = true;
      }
      overlay.emissive.set(glowOn && visual ? visual.glowColor : "#000000");
      overlay.emissiveIntensity = glowOn && visual ? visual.glowIntensity : 0;
      overlay.toneMapped = !glowOn;

      const bumpMap = ink && ink.bumpScale > 0 ? slot.bumpTexture : null;
      if (overlay.bumpMap !== bumpMap) {
        overlay.bumpMap = bumpMap;
        overlayChanged = true;
      }
      overlay.bumpScale = ink?.bumpScale ?? 0;
      overlay.roughness = ink?.roughness ?? 1;
      overlay.metalness = visual?.metalness ?? 0;

      const clearcoat = visual?.clearcoat ?? 0;
      if (overlay.clearcoat !== clearcoat) {
        overlay.clearcoat = clearcoat;
        overlayChanged = true;
      }
      const clearcoatRoughness = visual?.clearcoatRoughness ?? 0.5;
      if (overlay.clearcoatRoughness !== clearcoatRoughness) {
        overlay.clearcoatRoughness = clearcoatRoughness;
        overlayChanged = true;
      }
      if (overlayChanged) {
        overlay.needsUpdate = true;
      }

      const lift = visual?.lift ?? 0;
      for (const printOverlay of slot.overlays) {
        printOverlay.mesh.visible = hasInk;
        printOverlay.mesh.renderOrder = slot.renderOrder;
        updatePrintOverlayLift(printOverlay, lift);
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    if (this.frame !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }

    for (const channel of this.channels) {
      for (const slot of channel.inkSlots) {
        for (const overlay of slot.overlays) {
          overlay.mesh.removeFromParent();
          overlay.geometry.dispose();
        }
        slot.overlayMaterial.dispose();
        slot.inkTexture.dispose();
        slot.bumpTexture.dispose();
        slot.inkCanvas.width = 0;
        slot.inkCanvas.height = 0;
      }
      channel.map.dispose();
      for (const image of channel.artworkImages.values()) {
        if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
          image.close();
        }
      }
      channel.artworkImages.clear();
      channel.canvas.width = 0;
      channel.canvas.height = 0;
    }
    this.channels.length = 0;
  }
}
