import {
  paymentLabel,
  shippingLabel,
  type OrderReceipt,
} from "../state/checkout";
import { formatIDR } from "../state/pricing";
import type { Route } from "./routing";

export interface ReceiptPageProps {
  readonly receipt: OrderReceipt;
  readonly onNavigate: (route: Route) => void;
}

/** Read-only confirmation of the simulated order. */
export function ReceiptPage({ receipt, onNavigate }: ReceiptPageProps) {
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
