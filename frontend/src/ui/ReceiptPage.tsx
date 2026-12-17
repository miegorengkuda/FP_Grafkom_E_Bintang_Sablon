import { useEffect, useState } from "react";
import { createZip } from "../lib/zip";
import {
  paymentLabel,
  shippingLabel,
  type OrderReceipt,
} from "../state/checkout";
import type {
  OrderAssetDescriptor,
  OrderBundle,
} from "../state/order-bundle";
import {
  loadOrderArtifact,
  loadOrderArtifacts,
} from "../state/order-store";
import { formatIDR } from "../state/pricing";
import type { Route } from "./routing";

const EMPTY_BUNDLES: readonly OrderBundle[] = [];

export interface ReceiptPageProps {
  readonly receipt: OrderReceipt;
  readonly bundles?: readonly OrderBundle[];
  readonly onNavigate: (route: Route) => void;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Read-only confirmation and workshop handoff for the simulated order. */
export function ReceiptPage({
  receipt,
  bundles = EMPTY_BUNDLES,
  onNavigate,
}: ReceiptPageProps) {
  const [artifactBlobs, setArtifactBlobs] = useState<
    Readonly<Record<string, Blob>>
  >({});
  const [artifactUrls, setArtifactUrls] = useState<
    Readonly<Record<string, string>>
  >({});
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    const blobs: Record<string, Blob> = {};
    const urls: Record<string, string> = {};
    void Promise.all(
      bundles.map(async (bundle) => {
        const stored = await loadOrderArtifacts(bundle.designId);
        for (const [path, blob] of stored) {
          blobs[path] = blob;
        }
      }),
    ).then(() => {
      if (!active) {
        return;
      }
      for (const bundle of bundles) {
        for (const asset of bundle.assets) {
          if (asset.kind !== "mockup") {
            continue;
          }
          const blob = blobs[asset.path];
          if (blob) {
            urls[asset.path] = URL.createObjectURL(blob);
          }
        }
      }
      setArtifactBlobs(blobs);
      setArtifactUrls(urls);
    });
    return () => {
      active = false;
      for (const url of Object.values(urls)) {
        URL.revokeObjectURL(url);
      }
    };
  }, [bundles]);

  const downloadAsset = async (asset: OrderAssetDescriptor) => {
    const blob =
      artifactBlobs[asset.path] ?? (await loadOrderArtifact(asset.path));
    if (!blob) {
      return;
    }
    triggerDownload(blob, asset.filename);
  };

  const downloadCompleteBundle = async () => {
    setDownloading(true);
    try {
      const artifactGroups = await Promise.all(
        bundles.map(async (bundle) => {
          const stored = await loadOrderArtifacts(bundle.designId);
          return [...stored.entries()].map(([path, blob]) => ({
            path,
            data: blob,
          }));
        }),
      );
      const entries = artifactGroups.flat();
      const zip = await createZip(entries);
      triggerDownload(zip, `orders-${receipt.id}.zip`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="receipt" aria-labelledby="receipt-heading">
      <header className="page-head">
        <div>
          <small>CHECKOUT DEMO</small>
          <h1 id="receipt-heading">
            Pesanan berhasil<span>.</span>
          </h1>
        </div>
        <p className="note">Simulasi · tidak ada pembayaran nyata</p>
      </header>

      <div className="receipt__box">
        <div className="checkout__line">
          <span>Nomor pesanan</span>
          <strong>{receipt.id}</strong>
        </div>
        <div className="checkout__line">
          <span>Penerima</span>
          <span>{receipt.name}</span>
        </div>
        <div className="checkout__line">
          <span>Email</span>
          <span>{receipt.email}</span>
        </div>
        <div className="checkout__line">
          <span>Alamat</span>
          <span>{receipt.address}</span>
        </div>
        <div className="checkout__line">
          <span>Kurir</span>
          <span>{shippingLabel(receipt.shipping)}</span>
        </div>
        <div className="checkout__line">
          <span>Pembayaran</span>
          <span>{paymentLabel(receipt.payment)}</span>
        </div>
      </div>

      <div className="receipt__box">
        <h2>Rincian</h2>
        {receipt.lines.map((line) => (
          <div className="checkout__line" key={line.id}>
            <span>
              {line.label} × {line.quantity}
            </span>
            <span>{formatIDR(line.total)}</span>
          </div>
        ))}
        <div className="checkout__line">
          <span>Subtotal</span>
          <span>{formatIDR(receipt.subtotal)}</span>
        </div>
        <div className="checkout__line">
          <span>Ongkir demo</span>
          <span>{formatIDR(receipt.shippingFee)}</span>
        </div>
        <div className="checkout__line">
          <strong>Total</strong>
          <strong>{formatIDR(receipt.total)}</strong>
        </div>
      </div>

      {bundles.map((bundle) => {
        const mockups = bundle.assets.filter((asset) => asset.kind === "mockup");
        return (
          <section
            className="workshop-handoff"
            key={bundle.designId}
            aria-labelledby={`workshop-${bundle.designId}`}
          >
            <div className="workshop-handoff__head">
              <div>
                <small>WORKSHOP HANDOFF · {bundle.status}</small>
                <h2 id={`workshop-${bundle.designId}`}>
                  Order spec {bundle.designId}
                </h2>
              </div>
              <span className="workshop-handoff__order">{bundle.orderId}</span>
            </div>

            <div className="workshop-handoff__mockups">
              {(["front", "back", "left", "right"] as const).map((angle) => {
                const filename = `mockup-${angle}.png`;
                const asset = mockups.find((entry) => entry.filename === filename);
                const url = asset ? artifactUrls[asset.path] : undefined;
                return (
                  <figure key={angle}>
                    {url ? (
                      <img src={url} alt={`Mockup ${angle}ka`} />
                    ) : (
                      <div className="workshop-handoff__missing">
                        Mockup {angle} belum tersedia
                      </div>
                    )}
                    <figcaption>{angle}</figcaption>
                  </figure>
                );
              })}
            </div>

            <div className="workshop-handoff__tables">
              <table>
                <caption>Garment</caption>
                <tbody>
                  <tr>
                    <th>Produk</th>
                    <td>{bundle.garment.productLabel}</td>
                  </tr>
                  <tr>
                    <th>Warna</th>
                    <td>
                      {bundle.garment.colorLabel} · {bundle.garment.colorHex}
                    </td>
                  </tr>
                  <tr>
                    <th>Fabric</th>
                    <td>{bundle.garment.fabricLabel}</td>
                  </tr>
                  <tr>
                    <th>Ukuran</th>
                    <td>
                      S {bundle.garment.sizeBreakdown.S} · M{" "}
                      {bundle.garment.sizeBreakdown.M} · L{" "}
                      {bundle.garment.sizeBreakdown.L} · XL{" "}
                      {bundle.garment.sizeBreakdown.XL} · XXL{" "}
                      {bundle.garment.sizeBreakdown.XXL}
                    </td>
                  </tr>
                </tbody>
              </table>

              <table>
                <caption>Print specs</caption>
                <thead>
                  <tr>
                    <th>Zona</th>
                    <th>Ink</th>
                    <th>Tier</th>
                    <th>Ukuran</th>
                    <th>DPI aktual / target</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.printSpecs.map((specification) => (
                    <tr key={specification.zoneId}>
                      <td>{specification.zoneLabel}</td>
                      <td>{specification.inkMethods.join(", ")}</td>
                      <td>
                        <span
                          className="panel-editor__size-tier"
                          data-tier={specification.printSizeTier}
                        >
                          {specification.printSizeTier}
                        </span>
                      </td>
                      <td>
                        {specification.widthCm.toFixed(2)} ×{" "}
                        {specification.heightCm.toFixed(2)} cm
                      </td>
                      <td>
                        {specification.widthPx} × {specification.heightPx} px
                        <br />
                        {specification.actualDpi.toFixed(1)} /{" "}
                        {specification.requestedDpi} DPI
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="workshop-handoff__downloads">
              <h3>File produksi</h3>
              <div>
                {bundle.assets.map((asset) => (
                  <button
                    key={asset.path}
                    type="button"
                    className="ghost"
                    onClick={() => void downloadAsset(asset)}
                  >
                    Unduh {asset.filename}
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      })}

      {bundles.length > 0 ? (
        <div className="workshop-handoff__complete">
          <button
            type="button"
            className="primary"
            disabled={downloading}
            onClick={() => void downloadCompleteBundle()}
          >
            {downloading
              ? "Membangun ZIP…"
              : "Download Complete Order Bundle (.zip)"}
          </button>
          <small>
            Struktur ZIP: orders/{bundles[0]?.designId ?? "design-id"}/…
          </small>
        </div>
      ) : null}

      <div className="cart-line__actions">
        <button
          type="button"
          className="primary"
          onClick={() => onNavigate("studio")}
        >
          Kembali ke studio
        </button>
      </div>
    </section>
  );
}
