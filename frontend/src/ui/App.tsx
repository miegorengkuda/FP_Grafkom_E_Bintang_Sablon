import { useEffect, useState } from "react";
import { cartQuantity } from "../state/cart";
import { createOrder, type CheckoutForm, type OrderReceipt } from "../state/checkout";
import type { OrderBundle } from "../state/order-bundle";
import { produceOrderBundles } from "../state/order-production";
import { listOrderBundles } from "../state/order-store";
import type { StorageError } from "../state/persistence";
import { CartPage } from "./CartPage";
import { CheckoutPage } from "./CheckoutPage";
import { PortfolioPage } from "./PortfolioPage";
import { ReceiptPage } from "./ReceiptPage";
import { routeHref } from "./routing";
import { StudioPage } from "./StudioPage";
import { useHashRoute } from "./useHashRoute";
import { useStudio } from "./useStudio";

export function App() {
  const studio = useStudio();
  const [route, navigate] = useHashRoute();
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [orderBundles, setOrderBundles] = useState<readonly OrderBundle[]>([]);
  const count = cartQuantity(studio.cart);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  useEffect(() => {
    if (route !== "struk" && route !== "selesai") {
      return;
    }
    if (receipt || orderBundles.length > 0) {
      return;
    }
    let active = true;
    void listOrderBundles().then((bundles) => {
      if (!active || bundles.length === 0) {
        return;
      }
      const latest = bundles[0];
      if (!latest) {
        return;
      }
      setOrderBundles(
        bundles.filter((bundle) => bundle.orderId === latest.orderId),
      );
      const storedReceipt = latest.receipt;
      if (storedReceipt) {
        setReceipt(storedReceipt);
      }
    });
    return () => {
      active = false;
    };
  }, [orderBundles.length, receipt, route]);

  const handleCheckout = async (
    form: CheckoutForm,
    onProgress?: (message: string) => void,
  ) => {
    const order = createOrder(studio.cart, form);
    onProgress?.("Menyiapkan file produksi...");
    const bundles = await produceOrderBundles(studio.cart, order, {
      includeRawUploads: form.includeRawUploads === true,
      ...(onProgress ? { onProgress } : {}),
    });
    studio.clearCart();
    studio.resetDraft();
    setReceipt(order);
    setOrderBundles(bundles);
    onProgress?.("Pesanan siap untuk produksi.");
    navigate("struk");
  };

  return (
    <div
      className={route === "studio" ? "app-shell app-shell--studio" : "app-shell"}
    >
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>

      <header className="site-header">
        <a className="brand" href={routeHref("studio")}>
          <img src={`${import.meta.env.BASE_URL}brand/logo.jpg`} alt="" width={35} height={35} />
          Bintang Sablon
        </a>
        <nav aria-label="Navigasi utama">
          <a
            href={routeHref("studio")}
            aria-current={route === "studio" ? "page" : undefined}
          >
            Studio
          </a>
          <a
            href={routeHref("portofolio")}
            aria-current={route === "portofolio" ? "page" : undefined}
          >
            Portofolio
          </a>
          <a
            href={routeHref("keranjang")}
            aria-current={route === "keranjang" ? "page" : undefined}
          >
            Keranjang{" "}
            <span className="nav-count" aria-label={`${count} potong`}>
              {count}
            </span>
          </a>
        </nav>
      </header>

      <main id="main-content">
        {studio.storageError ? (
          <StorageBanner
            error={studio.storageError}
            onDismiss={studio.dismissStorageError}
          />
        ) : null}

        {route === "studio" ? (
          <StudioPage studio={studio} onNavigate={navigate} />
        ) : null}
        {route === "portofolio" ? <PortfolioPage /> : null}
        {route === "keranjang" ? (
          <CartPage studio={studio} onNavigate={navigate} />
        ) : null}
        {route === "checkout" ? (
          <CheckoutPage
            cart={studio.cart}
            onNavigate={navigate}
            onSubmit={handleCheckout}
          />
        ) : null}
        {route === "selesai" || route === "struk" ? (
          receipt ? (
            <ReceiptPage
              receipt={receipt}
              bundles={orderBundles}
              onNavigate={navigate}
            />
          ) : (
            <section className="placeholder-page" aria-labelledby="soon-heading">
              <small>CHECKOUT DEMO</small>
              <h1 id="soon-heading">Belum ada pesanan.</h1>
              <button
                className="primary"
                type="button"
                onClick={() => navigate("studio")}
              >
                Kembali ke studio
              </button>
            </section>
          )
        ) : null}
      </main>

      {route !== "studio" ? (
        <footer className="site-footer">
          Bintang Sablon <span>Studio kustom</span>
        </footer>
      ) : null}
    </div>
  );
}

function StorageBanner({
  error,
  onDismiss,
}: {
  readonly error: StorageError;
  readonly onDismiss: () => void;
}) {
  const message =
    error === "quota"
      ? "Penyimpanan browser penuh. Desain atau keranjang mungkin tidak tersimpan."
      : "Penyimpanan browser tidak tersedia. Perubahan hanya bertahan selama tab ini terbuka.";

  return (
    <div className="alert" role="alert">
      <p>{message}</p>
      <button type="button" className="ghost" onClick={onDismiss}>
        Tutup
      </button>
    </div>
  );
}
