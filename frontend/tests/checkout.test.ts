import { describe, expect, it } from "vitest";
import {
  EMPTY_CHECKOUT_FORM,
  createOrder,
  isCheckoutValid,
  isPaymentMethodId,
  isShippingMethodId,
  paymentLabel,
  shippingLabel,
  validateCheckout,
  type CheckoutForm,
} from "../src/state/checkout";
import { addItem } from "../src/state/cart";
import { createConfig, type Cart } from "../src/state/config";
import {
  cartSubtotal,
  shippingFee,
  unitPrice,
} from "../src/state/pricing";

const VALID_FORM: CheckoutForm = {
  name: "Bintang Ilham",
  email: "bintang@example.com",
  address: "Jalan Grafika No. 7, Surabaya",
  shipping: "ekspres",
  payment: "qris",
};

function sampleCart(): Cart {
  const result = addItem({
    cart: [],
    config: createConfig({
      productId: "hoodie",
      sizeId: "L",
      quantity: 3,
      designs: {
        front: {
          id: "design-front",
          name: "Logo",
          image: "/logo.png",
          source: "upload",
          inkId: "dtf",
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
        },
      },
    }),
    editingId: null,
    itemId: "item-1",
    thumbnail: null,
  });
  return result.cart;
}

describe("checkout validation", () => {
  it("rejects an empty form", () => {
    const errors = validateCheckout(EMPTY_CHECKOUT_FORM);
    expect(errors.name).toBeDefined();
    expect(errors.email).toBeDefined();
    expect(errors.address).toBeDefined();
    expect(isCheckoutValid(EMPTY_CHECKOUT_FORM)).toBe(false);
  });

  it("accepts a filled form", () => {
    expect(validateCheckout(VALID_FORM)).toEqual({});
    expect(isCheckoutValid(VALID_FORM)).toBe(true);
  });

  it("rejects a malformed email", () => {
    const errors = validateCheckout({ ...VALID_FORM, email: "not-an-email" });
    expect(errors.email).toBeDefined();
  });

  it("rejects a short address", () => {
    const errors = validateCheckout({ ...VALID_FORM, address: "Surabaya" });
    expect(errors.address).toBeDefined();
  });

  it("rejects unknown shipping and payment ids", () => {
    const errors = validateCheckout({
      ...VALID_FORM,
      shipping: "drone" as CheckoutForm["shipping"],
      payment: "cash" as CheckoutForm["payment"],
    });
    expect(errors.shipping).toBeDefined();
    expect(errors.payment).toBeDefined();
  });

  it("guards shipping and payment ids", () => {
    expect(isShippingMethodId("reguler")).toBe(true);
    expect(isShippingMethodId("ekspres")).toBe(true);
    expect(isShippingMethodId("drone")).toBe(false);
    expect(isPaymentMethodId("qris")).toBe(true);
    expect(isPaymentMethodId("cash")).toBe(false);
  });
});

describe("creating an order", () => {
  it("snapshots the cart before it is cleared", () => {
    const cart = sampleCart();
    const receipt = createOrder(cart, VALID_FORM, {
      id: "BS-TEST0001",
      createdAt: "2026-12-09T00:00:00.000Z",
    });

    expect(receipt.id).toBe("BS-TEST0001");
    expect(receipt.createdAt).toBe("2026-12-09T00:00:00.000Z");
    expect(receipt.lines).toHaveLength(1);
    expect(receipt.lines[0]?.quantity).toBe(3);
    expect(receipt.lines[0]?.unitPrice).toBe(unitPrice(cart[0]!.config));
    expect(receipt.subtotal).toBe(cartSubtotal(cart));
    expect(receipt.shippingFee).toBe(shippingFee("ekspres"));
    expect(receipt.total).toBe(receipt.subtotal + receipt.shippingFee);
    expect(receipt.name).toBe("Bintang Ilham");
    expect(receipt.payment).toBe("qris");
  });

  it("trims the customer details", () => {
    const receipt = createOrder(sampleCart(), {
      ...VALID_FORM,
      name: "  Felix  ",
      email: " felix@example.com ",
      address: "  Jalan Panjang Nomor 10  ",
    });
    expect(receipt.name).toBe("Felix");
    expect(receipt.email).toBe("felix@example.com");
    expect(receipt.address).toBe("Jalan Panjang Nomor 10");
  });

  it("uses the reguler fee for the default shipping method", () => {
    const receipt = createOrder(sampleCart(), {
      ...VALID_FORM,
      shipping: "reguler",
    });
    expect(receipt.shippingFee).toBe(shippingFee("reguler"));
  });

  it("labels shipping and payment methods", () => {
    expect(shippingLabel("reguler")).toBe("Reguler");
    expect(shippingLabel("ekspres")).toBe("Ekspres");
    expect(paymentLabel("transfer")).toBe("Transfer bank");
    expect(paymentLabel("qris")).toBe("QRIS");
  });
});
