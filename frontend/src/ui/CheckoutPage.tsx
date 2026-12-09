import { useRef, useState, type FormEvent } from "react";
import { colorById, productById, sizeById } from "../data";
import type { Cart } from "../state/config";
import {
  EMPTY_CHECKOUT_FORM,
  PAYMENT_METHODS,
  isShippingMethodId,
  validateCheckout,
  type CheckoutErrors,
  type CheckoutForm,
} from "../state/checkout";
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
  readonly onSubmit: (form: CheckoutForm) => void;
}

/** Demo checkout form. Nothing is charged; the order is simulated. */
export function CheckoutPage({
  cart,
  onNavigate,
  onSubmit,
}: CheckoutPageProps) {
  const [form, setForm] = useState<CheckoutForm>(EMPTY_CHECKOUT_FORM);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const submitting = useRef(false);

  const subtotal = cartSubtotal(cart);
  const fee = shippingFee(form.shipping);
  const total = subtotal + fee;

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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) {
      return;
    }
    const found = validateCheckout(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    submitting.current = true;
    onSubmit(form);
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

      <form className="checkout" noValidate onSubmit={handleSubmit}>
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

          {Object.keys(errors).length > 0 ? (
            <div className="checkout__errors" role="alert">
              <strong>Periksa data berikut:</strong>
              {Object.values(errors).map((message) => (
                <span key={message}>{message}</span>
              ))}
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
          <button type="submit" className="primary">
            Buat pesanan demo <span>→</span>
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => onNavigate("keranjang")}
          >
            Kembali ke keranjang
          </button>
        </aside>
      </form>
    </section>
  );
}
