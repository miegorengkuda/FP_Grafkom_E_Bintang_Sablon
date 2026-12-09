import { useEffect } from "react";
import { cartQuantity } from "../state/cart";
import type { StorageError } from "../state/persistence";
import { CartPage } from "./CartPage";
import { routeHref } from "./routing";
import { StudioPage } from "./StudioPage";
import { useHashRoute } from "./useHashRoute";
import { useStudio } from "./useStudio";
import "./studio.css";

export function App() {
  const studio = useStudio();
  const [route, navigate] = useHashRoute();
  const count = cartQuantity(studio.cart);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  return (
    <>
      <a className="skip-link" href="#main">
        Lewati ke konten
      </a>

      <header className="site-header">
        <a className="brand" href={routeHref("studio")}>
          <b aria-hidden="true">✳</b> Bintang Sablon
        </a>
        <nav aria-label="Navigasi utama">
          <a
            href={routeHref("studio")}
            aria-current={route === "studio" ? "page" : undefined}
          >
            Studio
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

      <main id="main">
        {studio.storageError ? (
          <StorageBanner
            error={studio.storageError}
            onDismiss={studio.dismissStorageError}
          />
        ) : null}

        {route === "studio" ? (
          <StudioPage studio={studio} onNavigate={navigate} />
        ) : null}
        {route === "keranjang" ? (
          <CartPage studio={studio} onNavigate={navigate} />
        ) : null}
        {route === "checkout" || route === "selesai" ? (
          <section className="placeholder-page" aria-labelledby="soon-heading">
            <small>STUDIO / SEGERA</small>
            <h1 id="soon-heading">Halaman ini segera hadir.</h1>
            <button
              className="primary"
              type="button"
              onClick={() => navigate("studio")}
            >
              Kembali ke studio
            </button>
          </section>
        ) : null}
      </main>

      <footer className="site-footer">
        Bintang Sablon <span>Studio kustom / v2</span>
      </footer>
    </>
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
