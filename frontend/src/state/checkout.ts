import { colorById, productById, sizeById } from "../data";
import type { Cart } from "./config";
import {
  DEFAULT_SHIPPING_METHOD,
  SHIPPING_METHODS,
  cartSubtotal,
  shippingFee,
  unitPrice,
  type ShippingMethodId,
} from "./pricing";

export const PAYMENT_METHODS = [
  { id: "transfer", label: "Transfer bank" },
  { id: "qris", label: "QRIS" },
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

export interface CheckoutForm {
  readonly name: string;
  readonly email: string;
  readonly address: string;
  readonly shipping: ShippingMethodId;
  readonly payment: PaymentMethodId;
  /** Include original uploaded artwork in the workshop bundle. */
  readonly includeRawUploads?: boolean;
}

export type CheckoutField = keyof CheckoutForm;

export type CheckoutErrors = Readonly<Partial<Record<CheckoutField, string>>>;

export const EMPTY_CHECKOUT_FORM: CheckoutForm = {
  name: "",
  email: "",
  address: "",
  shipping: DEFAULT_SHIPPING_METHOD,
  payment: "transfer",
  includeRawUploads: false,
};

export function isShippingMethodId(
  value: unknown,
): value is ShippingMethodId {
  return SHIPPING_METHODS.some((method) => method.id === value);
}

export function isPaymentMethodId(value: unknown): value is PaymentMethodId {
  return PAYMENT_METHODS.some((method) => method.id === value);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Validate the demo checkout form before an order is created. */
export function validateCheckout(form: CheckoutForm): CheckoutErrors {
  const errors: Partial<Record<CheckoutField, string>> = {};
  if (form.name.trim().length < 2) {
    errors.name = "Nama penerima minimal 2 karakter.";
  }
  if (!EMAIL_PATTERN.test(form.email.trim())) {
    errors.email = "Masukkan alamat email yang valid.";
  }
  if (form.address.trim().length < 10) {
    errors.address = "Alamat pengiriman minimal 10 karakter.";
  }
  if (!isShippingMethodId(form.shipping)) {
    errors.shipping = "Pilih metode pengiriman.";
  }
  if (!isPaymentMethodId(form.payment)) {
    errors.payment = "Pilih metode pembayaran.";
  }
  return errors;
}

export function isCheckoutValid(form: CheckoutForm): boolean {
  return Object.keys(validateCheckout(form)).length === 0;
}

export interface OrderLine {
  readonly id: string;
  readonly label: string;
  readonly quantity: number;
  readonly unitPrice: number;
  readonly total: number;
}

/** Snapshot of the cart at the moment the order is placed. */
export interface OrderReceipt {
  readonly id: string;
  readonly createdAt: string;
  readonly name: string;
  readonly email: string;
  readonly address: string;
  readonly shipping: ShippingMethodId;
  readonly payment: PaymentMethodId;
  readonly lines: readonly OrderLine[];
  readonly subtotal: number;
  readonly shippingFee: number;
  readonly total: number;
}

/** Demo order number, prefixed with `BS-`. */
export function createOrderId(): string {
  return `BS-${globalThis.crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/**
 * Turn the cart and the form into an immutable receipt. The cart is cleared
 * afterwards, so the receipt has to carry its own copy of every line.
 */
export function createOrder(
  cart: Cart,
  form: CheckoutForm,
  options: {
    readonly id?: string;
    readonly createdAt?: string;
  } = {},
): OrderReceipt {
  const subtotal = cartSubtotal(cart);
  const fee = shippingFee(form.shipping);
  const lines = cart.map((item) => {
    const config = item.config;
    const unit = unitPrice(config);
    return {
      id: item.id,
      label: `${productById(config.productId).label} · ${
        sizeById(config.sizeId).label
      } · ${colorById(config.colorId).label}`,
      quantity: config.quantity,
      unitPrice: unit,
      total: unit * config.quantity,
    };
  });
  return {
    id: options.id ?? createOrderId(),
    createdAt: options.createdAt ?? new Date().toISOString(),
    name: form.name.trim(),
    email: form.email.trim(),
    address: form.address.trim(),
    shipping: form.shipping,
    payment: form.payment,
    lines,
    subtotal,
    shippingFee: fee,
    total: subtotal + fee,
  };
}

export function shippingLabel(id: ShippingMethodId): string {
  return SHIPPING_METHODS.find((method) => method.id === id)?.label ?? id;
}

export function paymentLabel(id: PaymentMethodId): string {
  return PAYMENT_METHODS.find((method) => method.id === id)?.label ?? id;
}
