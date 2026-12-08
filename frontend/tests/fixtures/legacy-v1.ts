import type {
  Cart,
  Draft,
  LegacyCartV1,
  LegacyConfigV1,
} from "../../src/state/config";

/**
 * A legacy v1 draft while a cart item is being edited. The legacy app stored
 * the editing id and the thumbnail inside the draft, both have to disappear
 * in version 2.
 */
export const LEGACY_DRAFT_V1 = {
  product: "crew-neck",
  size: "L",
  color: "#344b75",
  fabric: "Fleece",
  quantity: 2,
  designs: {
    front: {
      x: 0.12,
      y: -0.2,
      scale: 0.9,
      rotation: 15,
      ink: "Glow in the Dark",
      image: "data:image/png;base64,bGVhZ29u",
      name: "logo.png",
      source: "Upload",
    },
    back: {
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      ink: "DTF",
      image: "/designs/Surya.png",
      name: "Surya",
      source: "Contoh",
    },
  },
  id: "legacy-item-1",
  thumb: "data:image/webp;base64,dGh1bWI",
} satisfies LegacyConfigV1;

/** The draft after the v1 to v2 migration. */
export const EXPECTED_DRAFT_V2 = {
  version: 2,
  config: {
    productId: "crew-neck",
    sizeId: "L",
    colorId: "biru-tinta",
    fabricId: "fleece",
    quantity: 2,
    designs: {
      front: {
        id: "design-front",
        name: "logo.png",
        image: "data:image/png;base64,bGVhZ29u",
        source: "upload",
        inkId: "glow",
        x: 0.12,
        y: -0.2,
        scale: 0.9,
        rotation: 15,
      },
      back: {
        id: "design-back",
        name: "Surya",
        image: "/designs/Surya.png",
        source: "sample",
        inkId: "dtf",
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
      },
    },
  },
  editingId: "legacy-item-1",
} satisfies Draft;

/** A legacy v1 cart with a decorated item and a plain one. */
export const LEGACY_CART_V1 = [
  {
    id: "legacy-item-1",
    product: "crew-neck",
    size: "L",
    color: "#344b75",
    fabric: "Fleece",
    quantity: 2,
    designs: {
      front: {
        x: 0.12,
        y: -0.2,
        scale: 0.9,
        rotation: 15,
        ink: "Glow in the Dark",
        image: "data:image/png;base64,bGVhZ29u",
        name: "logo.png",
        source: "Upload",
      },
      back: {
        x: 0,
        y: 0,
        scale: 1,
        rotation: 0,
        ink: "DTF",
        image: "/designs/Surya.png",
        name: "Surya",
        source: "Contoh",
      },
    },
    thumb: "data:image/webp;base64,dGh1bWI",
  },
  {
    id: "legacy-item-2",
    product: "tshirt",
    size: "M",
    color: "#a14c37",
    fabric: "Cotton Combed",
    quantity: 1,
    designs: {},
    thumb: null,
  },
] satisfies LegacyCartV1;

/** The cart after the v1 to v2 migration. */
export const EXPECTED_CART_V2 = [
  {
    id: "legacy-item-1",
    version: 2,
    config: {
      productId: "crew-neck",
      sizeId: "L",
      colorId: "biru-tinta",
      fabricId: "fleece",
      quantity: 2,
      designs: {
        front: {
          id: "design-front",
          name: "logo.png",
          image: "data:image/png;base64,bGVhZ29u",
          source: "upload",
          inkId: "glow",
          x: 0.12,
          y: -0.2,
          scale: 0.9,
          rotation: 15,
        },
        back: {
          id: "design-back",
          name: "Surya",
          image: "/designs/Surya.png",
          source: "sample",
          inkId: "dtf",
          x: 0,
          y: 0,
          scale: 1,
          rotation: 0,
        },
      },
    },
    thumbnail: "data:image/webp;base64,dGh1bWI",
  },
  {
    id: "legacy-item-2",
    version: 2,
    config: {
      productId: "tshirt",
      sizeId: "M",
      colorId: "terakota",
      fabricId: "cotton-combed",
      quantity: 1,
      designs: {},
    },
    thumbnail: null,
  },
] satisfies Cart;
