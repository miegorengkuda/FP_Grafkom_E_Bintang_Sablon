import type { Cart } from "./config";
import type { OrderReceipt } from "./checkout";
import { shippingLabel } from "./checkout";
import {
  hasFreshMockupSnapshots,
  loadMockupSnapshots,
  mockupConfigFingerprint,
} from "./mockup-store";
import {
  bundleAssetPath,
  collectRawUploadArtifacts,
  createOrderBundle,
  createWorkshopSummary,
  groupCartByDesign,
  markOrderBundlePaid,
  printSpecsFromAssets,
  serializeOrderBundle,
  type OrderArtifact,
  type OrderAssetDescriptor,
  type OrderBundle,
} from "./order-bundle";
import { saveOrderBundle } from "./order-store";
import { exportPrintAssets } from "../scene/print-export";

export interface ProduceOrderBundlesOptions {
  readonly includeRawUploads: boolean;
  readonly onProgress?: (message: string) => void;
}

function printDescriptor(
  designId: string,
  filename: string,
  sizeBytes?: number,
): OrderAssetDescriptor {
  return {
    filename,
    path: bundleAssetPath(designId, filename),
    kind: "print",
    mimeType: "image/png",
    ...(sizeBytes === undefined ? {} : { sizeBytes }),
  };
}

function mockupDescriptor(
  designId: string,
  angle: "front" | "back" | "left" | "right",
  sizeBytes?: number,
): OrderAssetDescriptor {
  const filename = `mockup-${angle}.png`;
  return {
    filename,
    path: bundleAssetPath(designId, filename),
    kind: "mockup",
    mimeType: "image/png",
    ...(sizeBytes === undefined ? {} : { sizeBytes }),
  };
}

/** Generate, describe, and persist every production bundle in a cart. */
export async function produceOrderBundles(
  cart: Cart,
  receipt: OrderReceipt,
  options: ProduceOrderBundlesOptions,
): Promise<readonly OrderBundle[]> {
  const groups = groupCartByDesign(cart);
  const bundles: OrderBundle[] = [];

  for (const group of groups) {
    options.onProgress?.("Mengekspor PNG 300 DPI untuk desain...");
    const exported = await exportPrintAssets(group.representative.config);
    const printSpecs = printSpecsFromAssets(group.representative.config, exported.assets);
    const artifacts: OrderArtifact[] = [];
    const descriptors: OrderAssetDescriptor[] = [];

    for (const asset of exported.assets) {
      const filename = asset.filename;
      artifacts.push({
        path: bundleAssetPath(group.designId, filename),
        blob: asset.blob,
        mimeType: "image/png",
      });
      descriptors.push(
        printDescriptor(group.designId, filename, asset.blob.size),
      );
      if (
        asset.objectUrl &&
        typeof URL.revokeObjectURL === "function"
      ) {
        URL.revokeObjectURL(asset.objectUrl);
      }
    }

    options.onProgress?.("Menyiapkan mockup multi-sudut...");
    const mockupFingerprint = mockupConfigFingerprint(
      group.representative.config,
    );
    const snapshotsAreFresh = await hasFreshMockupSnapshots(
      group.representative.id,
      mockupFingerprint,
    );
    const snapshots = snapshotsAreFresh
      ? await loadMockupSnapshots(group.representative.id)
      : null;
    if (snapshots) {
      for (const angle of ["front", "back", "left", "right"] as const) {
        const blob = snapshots.images[angle];
        const filename = `mockup-${angle}.png`;
        artifacts.push({
          path: bundleAssetPath(group.designId, filename),
          blob,
          mimeType: "image/png",
        });
        descriptors.push(
          mockupDescriptor(group.designId, angle, blob.size),
        );
      }
    }

    if (options.includeRawUploads) {
      options.onProgress?.("Menyertakan file asli unggahan...");
      const rawArtifacts = await collectRawUploadArtifacts(
        group.representative.config,
        group.designId,
      );
      for (const artifact of rawArtifacts) {
        artifacts.push(artifact);
        const filename = artifact.path.split("/").at(-1) ?? "raw-upload.bin";
        descriptors.push({
          filename,
          path: artifact.path,
          kind: "raw_upload",
          mimeType: artifact.mimeType,
          sizeBytes: artifact.blob.size,
        });
      }
    }

    descriptors.push({
      filename: "order-spec.json",
      path: bundleAssetPath(group.designId, "order-spec.json"),
      kind: "order_spec",
      mimeType: "application/json",
    });
    descriptors.push({
      filename: "workshop-summary.txt",
      path: bundleAssetPath(group.designId, "workshop-summary.txt"),
      kind: "workshop_summary",
      mimeType: "text/plain;charset=utf-8",
    });

    const pendingBundle = createOrderBundle({
      orderId: receipt.id,
      designId: group.designId,
      createdAt: receipt.createdAt,
      status: "pending_payment",
      customer: {
        name: receipt.name,
        email: receipt.email,
        address: receipt.address,
      },
      shipping: {
        methodId: receipt.shipping,
        label: shippingLabel(receipt.shipping),
        fee: receipt.shippingFee,
      },
      config: group.representative.config,
      sizeBreakdown: group.sizeBreakdown,
      printSpecs,
      assets: descriptors,
      receipt,
    });
    const bundle = markOrderBundlePaid(pendingBundle);
    const summaryBlob = new Blob([createWorkshopSummary(bundle)], {
      type: "text/plain;charset=utf-8",
    });
    const specBlob = new Blob([serializeOrderBundle(bundle)], {
      type: "application/json",
    });
    artifacts.push(
      {
        path: bundleAssetPath(group.designId, "workshop-summary.txt"),
        blob: summaryBlob,
        mimeType: "text/plain;charset=utf-8",
      },
      {
        path: bundleAssetPath(group.designId, "order-spec.json"),
        blob: specBlob,
        mimeType: "application/json",
      },
    );

    options.onProgress?.("Menyimpan order bundle ke browser...");
    await saveOrderBundle(bundle, artifacts);
    bundles.push(bundle);
  }

  return bundles;
}
