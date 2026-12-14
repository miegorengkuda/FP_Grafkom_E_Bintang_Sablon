import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { colorById, productById, sizeById } from "../data";
import { Garment } from "../scene/GarmentView";
import {
  DEFAULT_SCENE_SETTINGS,
} from "../scene/scene-settings";
import {
  Viewer,
  type ViewerHandle,
} from "../scene/viewer";
import type { Cart, CartItem } from "../state/config";
import {
  EMPTY_CHECKOUT_FORM,
  PAYMENT_METHODS,
  isShippingMethodId,
  validateCheckout,
  type CheckoutErrors,
  type CheckoutForm,
} from "../state/checkout";
import { renderableDesigns } from "../state/design";
import {
  hasFreshMockupSnapshots,
  mockupConfigFingerprint,
  saveMockupSnapshots,
} from "../state/mockup-store";
import {
  SHIPPING_METHODS,
  cartSubtotal,
  formatIDR,
  shippingFee,
  unitPrice,
} from "../state/pricing";
import type { Route } from "./routing";

export interface CheckoutPageProps {
  readonly cart: Cart;
  readonly onNavigate: (route: Route) => void;
  readonly onSubmit: (
    form: CheckoutForm,
    onProgress?: (message: string) => void,
  ) => Promise<void>;
}

interface CaptureWaiter {
  remaining: number;
  resolve: () => void;
}

interface HiddenMockupCaptureProps {
  readonly item: CartItem;
  readonly onComplete: (itemId: string) => void;
}

/** Offscreen viewer used only when a cart item has no fresh mockups. */
function HiddenMockupCapture({
  item,
  onComplete,
}: HiddenMockupCaptureProps) {
  const viewerRef = useRef<ViewerHandle | null>(null);
  const completedRef = useRef(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const fingerprint = mockupConfigFingerprint(item.config);

  const complete = useCallback(() => {
    if (completedRef.current) {
      return;
    }
    completedRef.current = true;
    onComplete(item.id);
  }, [item.id, onComplete]);

  useEffect(() => {
    let active = true;
    void hasFreshMockupSnapshots(item.id, fingerprint).then((fresh) => {
      if (active && fresh) {
        complete();
      }
    });
    return () => {
      active = false;
    };
  }, [complete, fingerprint, item.id]);

  useEffect(() => {
    if (!canvasReady || completedRef.current) {
      return;
    }
    const timer = globalThis.setTimeout(() => {
      void (async () => {
        try {
          const angles = await viewerRef.current?.captureMockupAngles();
          if (angles) {
            await saveMockupSnapshots(item.id, angles, fingerprint);
          }
        } catch {
          // The order still proceeds; the receipt can show available files.
        } finally {
          complete();
        }
      })();
    }, 2_000);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [canvasReady, complete, fingerprint, item.id]);

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        left: -10_000,
        top: 0,
        width: 640,
        height: 640,
        opacity: 0,
        pointerEvents: "none",
      }}
    >
      <Viewer
        ref={viewerRef}
        productId={item.config.productId}
        sizeId={item.config.sizeId}
        settings={DEFAULT_SCENE_SETTINGS}
        showSettingsPanel={false}
        onCanvasReady={() => setCanvasReady(true)}
      >
        <Garment
          productId={item.config.productId}
          colorId={item.config.colorId}
          fabricId={item.config.fabricId}
          designs={renderableDesigns(item.config)}
          glow={false}
        />
      </Viewer>
    </div>
  );
}

/** Demo checkout form. Nothing is charged; the order is simulated. */
export function CheckoutPage({
  cart,
  onNavigate,
  onSubmit,
}: CheckoutPageProps) {
  const [form, setForm] = useState<CheckoutForm>(EMPTY_CHECKOUT_FORM);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [captureTargets, setCaptureTargets] = useState<readonly CartItem[]>([]);
  const submittingRef = useRef(false);
  const captureWaiterRef = useRef<CaptureWaiter | null>(null);

  const subtotal = cartSubtotal(cart);
  const fee = shippingFee(form.shipping);
  const total = subtotal + fee;

  const handleCaptureComplete = useCallback((_itemId: string) => {
    const waiter = captureWaiterRef.current;
    if (!waiter) {
      return;
    }
    waiter.remaining = Math.max(0, waiter.remaining - 1);
    if (waiter.remaining === 0) {
      captureWaiterRef.current = null;
      waiter.resolve();
    }
  }, []);

  useEffect(() => {
    return () => {
      captureWaiterRef.current?.resolve();
      captureWaiterRef.current = null;
    };
  }, []);

  const ensureMockupSnapshots = async () => {
    const missing: CartItem[] = [];
    for (const item of cart) {
      const fresh = await hasFreshMockupSnapshots(
        item.id,
        mockupConfigFingerprint(item.config),
      );
      if (!fresh) {
        missing.push(item);
      }
    }
    if (missing.length === 0) {
      return;
    }

    setProgress("Menyiapkan mockup 3D multi-sudut...");
    await new Promise<void>((resolve) => {
      captureWaiterRef.current = { remaining: missing.length, resolve };
      setCaptureTargets(missing);
      globalThis.setTimeout(() => {
        const waiter = captureWaiterRef.current;
        if (waiter) {
          captureWaiterRef.current = null;
          waiter.resolve();
        }
      }, 12_000);
    });
    setCaptureTargets([]);
  };

  if (cart.length === 0) {
    return (
      <section className="cart-page" aria-labelledby="checkout-empty">
        <header className="page-head">
          <h1 id="checkout-empty">
            Checkout demo<span>.</span>
          </h1>
        </header>
        <div className="empty-state">
          <p>Keranjang masih kosong, belum ada yang bisa di-checkout.</p>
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

  const update = (patch: Partial<CheckoutForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) {
        delete next[key as keyof CheckoutForm];
      }
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    const found = validateCheckout(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setProgress("Menyiapkan file produksi...");
    try {
      await ensureMockupSnapshots();
      await onSubmit(form, (message) => setProgress(message));
    } catch {
      setSubmitError(
        "File produksi belum selesai dibuat. Silakan coba lagi atau periksa izin penyimpanan browser.",
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="cart-page" aria-labelledby="checkout-heading">
      <header className="page-head">
        <div>
          <small>PESANAN / SIMULASI</small>
          <h1 id="checkout-heading">
            Checkout demo<span>.</span>
          </h1>
        </div>
        <p className="note">Tidak ada pembayaran nyata pada demo ini.</p>
      </header>

      {captureTargets.map((item) => (
        <HiddenMockupCapture
          key={item.id}
          item={item}
          onComplete={handleCaptureComplete}
        />
      ))}

      <form className="checkout" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <div className="checkout__form">
          <label className="field">
            Nama penerima
            <input
              type="text"
              autoComplete="name"
              value={form.name}
              aria-invalid={Boolean(errors.name)}
              onChange={(event) => update({ name: event.currentTarget.value })}
            />
            {errors.name ? <small className="form-error">{errors.name}</small> : null}
          </label>

          <label className="field">
            Email
            <input
              type="email"
              autoComplete="email"
              value={form.email}
              aria-invalid={Boolean(errors.email)}
              onChange={(event) => update({ email: event.currentTarget.value })}
            />
            {errors.email ? (
              <small className="form-error">{errors.email}</small>
            ) : null}
          </label>

          <label className="field">
            Alamat pengiriman
            <textarea
              autoComplete="street-address"
              value={form.address}
              aria-invalid={Boolean(errors.address)}
              onChange={(event) =>
                update({ address: event.currentTarget.value })
              }
            />
            {errors.address ? (
              <small className="form-error">{errors.address}</small>
            ) : null}
          </label>

          <label className="field">
            Kurir demo
            <select
              value={form.shipping}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (isShippingMethodId(value)) {
                  update({ shipping: value });
                }
              }}
            >
              {SHIPPING_METHODS.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.label} · {formatIDR(method.fee)}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="field">
            <legend>Pembayaran simulasi</legend>
            <div className="choice-grid">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method.id}
                  type="button"
                  className="choice"
                  aria-pressed={form.payment === method.id}
                  onClick={() => update({ payment: method.id })}
                >
                  {method.label}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="field field--checkbox">
            <input
              type="checkbox"
              checked={form.includeRawUploads === true}
              onChange={(event) =>
                update({ includeRawUploads: event.currentTarget.checked })
              }
            />
            Sertakan file asli unggahan (backup sablon manual / re-order)
          </label>

          {Object.keys(errors).length > 0 ? (
            <div className="checkout__errors" role="alert">
              <strong>Periksa data berikut:</strong>
              {Object.values(errors).map((message) => (
                <span key={message}>{message}</span>
              ))}
            </div>
          ) : null}
          {submitError ? (
            <div className="checkout__errors" role="alert">
              <span>{submitError}</span>
            </div>
          ) : null}
          {progress ? (
            <div className="checkout__progress" role="status" aria-live="polite">
              <span className="checkout__progress-spinner" aria-hidden="true" />
              {progress}
            </div>
          ) : null}
        </div>

        <aside className="checkout__summary" aria-label="Ringkasan pesanan">
          <h2>Ringkasan pesanan</h2>
          {cart.map((item) => (
            <div className="checkout__line" key={item.id}>
              <span>
                {productById(item.config.productId).label} ·{" "}
                {sizeById(item.config.sizeId).label} ·{" "}
                {colorById(item.config.colorId).label} ×{" "}
                {item.config.quantity}
              </span>
              <strong>
                {formatIDR(unitPrice(item.config) * item.config.quantity)}
              </strong>
            </div>
          ))}
          <div className="checkout__line">
            <span>Subtotal</span>
            <span>{formatIDR(subtotal)}</span>
          </div>
          <div className="checkout__line">
            <span>Ongkir demo</span>
            <span>{formatIDR(fee)}</span>
          </div>
          <div className="checkout__line">
            <span>Total</span>
            <strong>{formatIDR(total)}</strong>
          </div>
          <button type="submit" className="primary" disabled={submitting}>
            {submitting ? "Membuat file produksi…" : "Buat pesanan demo"}{" "}
            <span aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            className="ghost"
            disabled={submitting}
            onClick={() => onNavigate("keranjang")}
          >
            Kembali ke keranjang
          </button>
        </aside>
      </form>
    </section>
  );
}
