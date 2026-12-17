import { cartQuantity } from "../state/cart";
import { cartSubtotal, formatIDR } from "../state/pricing";
import { CartLine } from "./CartLine";
import type { Route } from "./routing";
import type { StudioApi } from "./useStudio";

export interface CartPageProps {
  readonly studio: StudioApi;
  readonly onNavigate: (route: Route) => void;
}

/** Cart with inline quantity, edit, duplicate and delete actions. */
export function CartPage({ studio, onNavigate }: CartPageProps) {
  const { cart } = studio;
  const pieces = cartQuantity(cart);
  const subtotal = cartSubtotal(cart);

  return (
    <section className="cart-page" aria-labelledby="cart-heading">
      <header className="page-head">
        <div>
          <small>STUDIO / PESANAN</small>
          <h1 id="cart-heading">
            Keranjang<span>.</span>
          </h1>
        </div>
        <p className="note">
          {cart.length} baris · {pieces} potong
        </p>
      </header>

      {cart.length === 0 ? (
        <div className="empty-state">
          <p>Keranjang masih kosong.</p>
          <button
            type="button"
            className="primary"
            onClick={() => onNavigate("studio")}
          >
            Mulai desain
          </button>
        </div>
      ) : (
        <>
          <ul className="cart-list">
            {cart.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                onEdit={() => {
                  studio.editItem(item.id);
                  onNavigate("studio");
                }}
                onDuplicate={() => studio.duplicateItem(item.id)}
                onRemove={() => studio.removeItem(item.id)}
                onSizeChange={(sizeId) => studio.setItemSize(item.id, sizeId)}
                onQuantityChange={(quantity) =>
                  studio.setItemQuantity(item.id, quantity)
                }
              />
            ))}
          </ul>

          <div className="cart-total">
            <div>
              <small>SUBTOTAL</small>
              <strong className="cart-total__value">
                {formatIDR(subtotal)}
              </strong>
            </div>
            <button
              type="button"
              className="primary"
              onClick={() => onNavigate("checkout")}
            >
              Checkout demo <span>→</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
