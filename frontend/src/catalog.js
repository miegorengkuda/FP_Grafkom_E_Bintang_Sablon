export const sizes = ["S", "M", "L", "XL", "XXL"];
const tee = [
  [47, 67],
  [49, 69],
  [51, 71],
  [53, 73],
  [56, 75],
];
const fleece = [
  [54, 67, 60],
  [56, 69, 61],
  [58, 71, 62],
  [60, 73, 63],
  [63, 75, 64],
];
export const products = {
  tshirt: ["Kaos", tee, 85000],
  jersey: ["Jersey", tee, 105000],
  polo: [
    "Polo",
    [
      [48, 68],
      [50, 70],
      [52, 72],
      [54, 74],
      [57, 76],
    ],
    125000,
  ],
  "crew-neck": ["Crewneck", fleece, 155000],
  hoodie: ["Hoodie", fleece, 195000],
  "coach-jacket": [
    "Coach Jacket",
    [
      [53, 66, 59],
      [55, 68, 60],
      [57, 70, 61],
      [59, 72, 62],
      [62, 74, 63],
    ],
    215000,
  ],
};
export const fabrics = {
  "Cotton Combed": [0.94, 0, 3],
  Jersey: [0.54, 8000, 2],
  "Lacoste/Pique": [0.82, 14000, 6],
  Fleece: [1, 18000, 9],
  "Baby Terry": [0.9, 12000, 5],
  Polyester: [0.38, 6000, 2],
  "Drill/Taslan": [0.74, 15000, 7],
};
export const inks = {
  DTF: 15000,
  Plastisol: 20000,
  Rubber: 18000,
  "Timbul / Puff": 25000,
  "Glow in the Dark": 30000,
};
export const zones = {
  front: "Depan",
  back: "Belakang",
  left: "Lengan kiri",
  right: "Lengan kanan",
};
export const colors = {
  "Biru tinta": "#344b75",
  Kapur: "#ede8d9",
  Arang: "#393b40",
  Terakota: "#a14c37",
  Zaitun: "#74794e",
  Lavender: "#a397bd",
};
export const initial = {
  product: "tshirt",
  size: "M",
  color: colors["Biru tinta"],
  fabric: "Cotton Combed",
  quantity: 1,
  designs: {},
};
export const unit = (c) =>
  products[c.product][2] +
  fabrics[c.fabric][1] +
  Math.max(0, sizes.indexOf(c.size) - 2) * 5000 +
  Object.values(c.designs).reduce((s, d) => s + inks[d.ink], 0);
export const money = (n) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
export function artwork(kind, palette, label) {
  const c = document.createElement("canvas");
  c.width = c.height = 384;
  const g = c.getContext("2d");
  g.fillStyle = palette;
  g.strokeStyle = palette;
  g.lineWidth = 10;
  g.translate(192, 145);
  if (kind === 0) {
    g.beginPath();
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        r = i % 2 ? 44 : 109;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else if (kind === 1) {
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(0, 0, 110, 24 + i * 15, -0.46, 0, 2 * Math.PI);
      g.stroke();
    }
  } else {
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(-107, 78 - i * 30);
      g.lineTo(-32, -48 - i * 14);
      g.lineTo(17, 26 - i * 18);
      g.lineTo(56, -34 - i * 15);
      g.lineTo(110, 70 - i * 22);
      g.stroke();
    }
  }
  g.font = "bold 30px Arial";
  g.textAlign = "center";
  g.fillText(label.toUpperCase().slice(0, 20), 0, 158, 350);
  return c.toDataURL();
}
export const samples = ["Surya", "Orbit", "Puncak"].map((name) => ({
  name,
  image: "/designs/" + name + ".png",
}));
export function resized(image, max, type = "image/png") {
  const c = document.createElement("canvas");
  const s = Math.min(1, max / Math.max(image.width, image.height));
  c.width = Math.max(1, Math.round(image.width * s));
  c.height = Math.max(1, Math.round(image.height * s));
  c.getContext("2d").drawImage(image, 0, 0, c.width, c.height);
  return c.toDataURL(type, 0.76);
}
