import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import {
  COLORS,
  FABRICS,
  INKS,
  MODEL_MANIFEST,
  PRODUCTS,
  SIZES,
  ZONES,
  type ProductDefinition,
} from "./data";
import {
  CART_SCHEMA_VERSION,
  CART_STORAGE_KEY,
  DRAFT_SCHEMA_VERSION,
  DRAFT_STORAGE_KEY,
  createConfig,
} from "./state/config";
import { formatIDR, unitPrice } from "./state/pricing";
import "./app.css";

function ProductCard({ product }: { product: ProductDefinition }) {
  const referencePrice = unitPrice(
    createConfig({
      productId: product.id,
      sizeId: "M",
      fabricId: "cotton-combed",
    }),
  );
  return (
    <li className="card">
      <div className="card-head">
        <h3>{product.label}</h3>
        <strong>{formatIDR(product.basePrice)}</strong>
      </div>
      <table>
        <caption className="sr-only">
          Tabel ukuran {product.label} dalam sentimeter
        </caption>
        <thead>
          <tr>
            <th scope="col">Ukuran</th>
            <th scope="col">Lebar</th>
            <th scope="col">Panjang</th>
            <th scope="col">Lengan</th>
          </tr>
        </thead>
        <tbody>
          {SIZES.map((size) => {
            const measure = product.sizeChart[size.id];
            return (
              <tr key={size.id}>
                <th scope="row">{size.label}</th>
                <td>{measure.chestCm}</td>
                <td>{measure.lengthCm}</td>
                <td>{measure.sleeveCm ?? "-"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="note">
        {formatIDR(referencePrice)} / pcs &middot; ukuran M &middot; Cotton
        Combed
      </p>
    </li>
  );
}

function ModelManifest() {
  return (
    <section aria-labelledby="manifest-heading">
      <h2 id="manifest-heading">Model per ukuran</h2>
      <p className="note">
        Setiap ukuran dipanggang sebagai berkas GLB tersendiri. Runtime tidak
        pernah meregakan pakaian.
      </p>
      <div className="table-wrap">
        <table>
          <caption className="sr-only">
            Manifest model per ukuran untuk seluruh produk
          </caption>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Ukuran</th>
              <th scope="col">Berkas</th>
            </tr>
          </thead>
          <tbody>
            {MODEL_MANIFEST.map((asset) => (
              <tr key={`${asset.productId}-${asset.sizeId}`}>
                <th scope="row">{asset.productId}</th>
                <td>{asset.sizeId}</td>
                <td>
                  <code>{asset.path}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SchemaVersions() {
  return (
    <section aria-labelledby="skema-heading">
      <h2 id="skema-heading">Versi skema</h2>
      <ul className="list">
        <li>
          <span>Draft</span>
          <small>v{DRAFT_SCHEMA_VERSION}</small>
        </li>
        <li>
          <span>Keranjang</span>
          <small>v{CART_SCHEMA_VERSION}</small>
        </li>
        <li>
          <span>Kunci draft</span>
          <small>
            <code>{DRAFT_STORAGE_KEY}</code>
          </small>
        </li>
        <li>
          <span>Kunci keranjang</span>
          <small>
            <code>{CART_STORAGE_KEY}</code>
          </small>
        </li>
      </ul>
    </section>
  );
}

function AppShell() {
  return (
    <>
      <header>
        <a className="brand" href="#studio">
          <b aria-hidden="true">✳</b> Bintang Sablon
        </a>
        <nav aria-label="Navigasi utama">
          <a href="#studio" aria-current="page">
            Studio
          </a>
          <a href="#kontrak">Kontrak</a>
        </nav>
      </header>
      <main>
        <div className="title">
          <div>
            <small>BINTANG SABLON &nbsp;/&nbsp; KONFIGURATOR</small>
            <h1>
              Studio kustom<span>.</span>
            </h1>
          </div>
          <span className="caption">Fondasi v2 &middot; kontrak beku</span>
        </div>

        <p className="notice" role="status">
          Shell placeholder v2. Model 3D, keranjang, dan checkout dibangun di
          atas kontrak ini pada milestone berikutnya.
        </p>

        <section aria-labelledby="produk-heading">
          <h2 id="produk-heading">Model pakaian</h2>
          <ul className="cards">
            {PRODUCTS.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </ul>
        </section>

        <div className="grid" id="kontrak">
          <section aria-labelledby="bahan-kain-heading">
            <h2 id="bahan-kain-heading">Bahan kain</h2>
            <ul className="list">
              {FABRICS.map((fabric) => (
                <li key={fabric.id}>
                  <span>{fabric.label}</span>
                  <small>
                    +{formatIDR(fabric.surcharge)} &middot; roughness{" "}
                    {fabric.roughness}
                  </small>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="bahan-sablon-heading">
            <h2 id="bahan-sablon-heading">Bahan sablon</h2>
            <ul className="list">
              {INKS.map((ink) => (
                <li key={ink.id}>
                  <span>{ink.label}</span>
                  <small>+{formatIDR(ink.surcharge)}</small>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="area-sablon-heading">
            <h2 id="area-sablon-heading">Area sablon</h2>
            <ul className="list">
              {ZONES.map((zone) => (
                <li key={zone.id}>
                  <span>{zone.label}</span>
                  <small>{zone.targetMeshes.join(", ")}</small>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="warna-kain-heading">
            <h2 id="warna-kain-heading">Warna kain</h2>
            <ul className="swatches">
              {COLORS.map((color) => (
                <li key={color.id}>
                  <span
                    className="chip"
                    style={{ background: color.hex }}
                    aria-hidden="true"
                  />
                  {color.label}
                </li>
              ))}
            </ul>
          </section>

          <SchemaVersions />
        </div>

        <ModelManifest />
      </main>
      <footer>
        Bintang Sablon <span>Studio kustom / v2 rewrite</span>
      </footer>
    </>
  );
}

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root container #root is missing from index.html");
}

createRoot(container).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
