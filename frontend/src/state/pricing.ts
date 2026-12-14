import {
  fabricById,
  inkById,
  productById,
  sizeById,
  zonesForProduct,
} from "../data";
import type { Cart, Config } from "./config";
import { layerInkId, zoneLayers } from "./design";

export const SHIPPING_METHODS = [
  { id: "reguler", label: "Reguler", fee: 15000 },
  { id: "ekspres", label: "Ekspres", fee: 30000 },
] as const;

export type ShippingMethodId = (typeof SHIPPING_METHODS)[number]["id"];

/** Default shipping method used by the studio and the checkout. */
export const DEFAULT_SHIPPING_METHOD: ShippingMethodId = "reguler";

/** Shipping fee of one method, in IDR. */
export function shippingFee(methodId: ShippingMethodId): number {
  const method = SHIPPING_METHODS.find((candidate) => candidate.id === methodId);
  return method ? method.fee : 0;
}

/** Charge of every printed zone, in IDR. */
export function printSurcharge(config: Config): number {
  let total = 0;
  for (const zone of zonesForProduct(config.productId)) {
    const design = config.designs[zone.id];
    if (!design) {
      continue;
    }
    const activeLayers = zoneLayers(design).filter(
      (layer) => layer.url.length > 0,
    );
    if (activeLayers.length === 0) {
      continue;
    }
    // Charge once per distinct ink type active in this zone.
    const distinctInks = new Set(
      activeLayers.map((layer) => layerInkId(layer, design)),
    );
    for (const inkId of distinctInks) {
      total += inkById(inkId).surcharge;
    }
  }
  return total;
}

/**
 * Price of one piece, in IDR. The studio and the checkout both call this, so
 * both always show the same number.
 */
export function unitPrice(config: Config): number {
  return (
    productById(config.productId).basePrice +
    fabricById(config.fabricId).surcharge +
    sizeById(config.sizeId).surcharge +
    printSurcharge(config)
  );
}

/** Price of every piece in the cart, in IDR. */
export function cartSubtotal(cart: Cart): number {
  return cart.reduce(
    (sum, item) => sum + unitPrice(item.config) * item.config.quantity,
    0,
  );
}

/** Price the customer pays, in IDR. */
export function orderTotal(
  cart: Cart,
  methodId: ShippingMethodId = DEFAULT_SHIPPING_METHOD,
): number {
  return cartSubtotal(cart) + shippingFee(methodId);
}

/** Format an amount as Indonesian rupiah. */
export function formatIDR(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
