import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width: 1360, height: 920 },
  });
  page.setDefaultTimeout(18000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:" + server.httpServer.address().port);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const addItem = button("Tambah ke keranjang →");
  for (const id of [
    "tshirt",
    "crew-neck",
    "jersey",
    "polo",
    "hoodie",
    "coach-jacket",
  ]) {
    await page.getByLabel("Model pakaian").selectOption(id);
    await page.waitForFunction(
      () => document.querySelector(".primary")?.disabled === false,
    );
    for (const size of ["S", "M", "L", "XL", "XXL"]) await button(size).click();
  }
  for (const f of [
    "Cotton Combed",
    "Jersey",
    "Lacoste/Pique",
    "Fleece",
    "Baby Terry",
    "Polyester",
    "Drill/Taslan",
  ])
    await page.getByLabel("Bahan kain").selectOption(f);
  await button("Terakota").click();
  await button("Desain sablon").click();
  for (const z of ["front", "back", "left", "right"]) {
    await page.getByLabel("Area sablon").selectOption(z);
    await button("Surya").click();
    for (const ink of [
      "DTF",
      "Plastisol",
      "Rubber",
      "Timbul / Puff",
      "Glow in the Dark",
    ])
      await page.getByLabel("Bahan sablon").selectOption(ink);
  }
  await button("☾ Malam").click();
  await page.getByLabel("Area sablon").selectOption("front");
  await button("Upload").click();
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    "base64",
  );
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("bintang.draft.v1")).designs.front
        .name === "logo.png",
  );
  await button("AI demo").click();
  await page.getByLabel("Prompt desain").fill("Orbit Bandung");
  await button("Generate contoh lokal").click();
  await button("Orbit Bandung").first().click();
  await addItem.click();
  await page.getByRole("heading", { name: "Keranjang." }).waitFor();
  await page.reload();
  await button("Duplikasi").click();
  assert.equal(await page.locator("article").count(), 2);
  await button("Hapus").last().click();
  await button("Edit").click();
  await button("Simpan perubahan →").click();
  await button("Checkout demo →").click();
  await page.getByLabel("Nama penerima").fill("Pelanggan Demo");
  await page.getByLabel("Email").fill("demo@example.test");
  await page.getByLabel("Alamat pengiriman").fill("Alamat demo");
  await page.getByLabel("Kurir demo").selectOption("Ekspres");
  await button("Buat pesanan demo →").click();
  await page.getByRole("heading", { name: "Pesanan berhasil." }).waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByText("Kembali ke studio →").click();
  await page.waitForFunction(
    () => document.querySelector(".primary")?.disabled === false,
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "OK: six models, five sizes, seven fabrics, four zones, five inks, upload, AI demo, cart, checkout, mobile.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
