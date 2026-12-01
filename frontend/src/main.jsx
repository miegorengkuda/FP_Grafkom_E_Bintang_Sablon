import React, {
  useState,
  useReducer,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import { Viewer } from "./Viewer";
import {
  products,
  sizes,
  fabrics,
  inks,
  zones,
  colors,
  initial,
  unit,
  money,
  samples,
  artwork,
  resized,
} from "./catalog";
import "./style.css";
const key = "bintang.cart.v1",
  draft = "bintang.draft.v1";
function read(k, f) {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? f;
  } catch {
    return f;
  }
}
const to = (p) => (location.hash = p);
const qty = (n) => Math.min(99, Math.max(1, Math.trunc(Number(n) || 1)));
function Select({ label, value, options, change }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
const pairs = (o) => Object.keys(o).map((k) => [k, k]);
function DesignPanel({ c, update, view }) {
  const [zone, Z] = useState("front"),
    [source, S] = useState("Contoh"),
    [prompt, P] = useState(""),
    [style, Y] = useState("Grafis"),
    [results, R] = useState([]),
    [busy, B] = useState(false),
    [err, E] = useState("");
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  const d = c.designs[zone],
    set = (value) => {
      const designs = { ...c.designs };
      if (value) designs[zone] = value;
      else delete designs[zone];
      update({ designs });
    };
  const apply = (a) =>
    set({
      ...{ x: 0, y: 0, scale: 1, rotation: 0, ink: "DTF" },
      ...d,
      ...a,
      source,
    });
  async function upload(file) {
    if (!file) return;
    E("");
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      E("Pilih PNG, JPG, atau WebP hingga 8 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      apply({ image: resized(img, 512), name: file.name });
    } catch {
      E("Gambar gagal dibaca.");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  function generate() {
    B(true);
    timer.current = setTimeout(() => {
      const seed = [...(prompt + style)].reduce(
        (a, b) => a + b.charCodeAt(0),
        0,
      );
      R(
        [0, 1, 2].map((i) => ({
          name: prompt,
          image: artwork(
            (seed + i) % 3,
            ["#f3bd60", "#b3c5ff", "#ff9d91"][(seed + i) % 3],
            prompt,
          ),
        })),
      );
      B(false);
    }, 350);
  }
  return (
    <>
      <Select
        label="Area sablon"
        value={zone}
        options={Object.entries(zones)}
        change={(v) => {
          Z(v);
          view(v === "back" ? "back" : "front");
        }}
      />
      <div className="tabs small">
        {["Contoh", "Upload", "AI demo"].map((v) => (
          <button
            className={v === source ? "active" : ""}
            key={v}
            onClick={() => S(v)}
          >
            {v}
          </button>
        ))}
      </div>
      {source === "Upload" ? (
        <label className="upload">
          Pilih gambar lokal
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => upload(e.target.files[0])}
          />
        </label>
      ) : (
        <>
          {source === "AI demo" && (
            <>
              <label>
                Prompt desain
                <input
                  value={prompt}
                  maxLength={80}
                  onChange={(e) => P(e.target.value)}
                  placeholder="Contoh: Orbit Bandung"
                />
              </label>
              <Select
                label="Gaya"
                value={style}
                options={pairs({ Grafis: 0, Retro: 0, Geometris: 0 })}
                change={Y}
              />
              <button disabled={!prompt.trim() || busy} onClick={generate}>
                {busy ? "Membuat…" : "Generate contoh lokal"}
              </button>
            </>
          )}
          <div className="gallery">
            {(source === "Contoh" ? samples : results).map((a, i) => (
              <button key={i} onClick={() => apply(a)}>
                <img src={a.image} alt="" />
                {a.name}
              </button>
            ))}
          </div>
        </>
      )}
      {err && <p role="alert">{err}</p>}
      {d && (
        <>
          <Select
            label="Bahan sablon"
            value={d.ink}
            options={pairs(inks)}
            change={(ink) => set({ ...d, ink })}
          />
          {[
            ["x", "Horizontal", -1, 1, 0.02],
            ["y", "Vertikal", -1, 1, 0.02],
            ["scale", "Skala", 0.4, 1.45, 0.05],
            ["rotation", "Rotasi", -180, 180, 5],
          ].map(([k, l, min, max, step]) => (
            <label key={k}>
              {l}
              <output>{d[k]}</output>
              <input
                type="range"
                value={d[k]}
                {...{ min, max, step }}
                onChange={(e) => set({ ...d, [k]: +e.target.value })}
              />
            </label>
          ))}
          <div className="actions">
            <button
              onClick={() => set({ ...d, x: 0, y: 0, scale: 1, rotation: 0 })}
            >
              Reset posisi
            </button>
            <button onClick={() => set(null)}>Hapus desain</button>
          </div>
        </>
      )}
    </>
  );
}
function App() {
  const [page, pageSet] = useState(location.hash.slice(1) || "studio"),
    [cart, C] = useState(() => read(key, [])),
    [c, update] = useReducer(
      (a, b) => ({ ...a, ...b }),
      null,
      () => read(draft, initial),
    ),
    [tab, T] = useState("Pakaian"),
    [night, N] = useState(false),
    [view, V] = useState("front"),
    [ready, Ready] = useState(false),
    [error, E] = useState(""),
    [shipping, Ship] = useState("Reguler"),
    [order, O] = useState(null);
  const shot = useRef(null),
    cartTotal = cart.reduce((s, item) => s + unit(item) * item.quantity, 0),
    count = cart.reduce((s, item) => s + item.quantity, 0);
  useEffect(() => {
    const h = () => {
      pageSet(location.hash.slice(1) || "studio");
      E("");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(draft, JSON.stringify(c));
    } catch {
      E(
        "Penyimpanan browser penuh. Kurangi ukuran gambar untuk menyimpan desain.",
      );
    }
  }, [c]);
  function persist(items) {
    try {
      localStorage.setItem(key, JSON.stringify(items));
      C(items);
      return true;
    } catch {
      E("Gagal menyimpan keranjang. Kurangi jumlah atau ukuran gambar.");
      return false;
    }
  }
  function add() {
    const id = c.id || crypto.randomUUID(),
      item = { ...c, id, thumb: shot.current?.() };
    const items = cart.some((a) => a.id === id)
      ? cart.map((a) => (a.id === id ? item : a))
      : [...cart, item];
    if (persist(items)) {
      update({ id: null });
      to("keranjang");
    }
  }
  const name = products[c.product][0],
    measure = products[c.product][1][sizes.indexOf(c.size)],
    fee = shipping === "Reguler" ? 15000 : 30000;
  function summary(i) {
    return (
      <>
        {products[i.product][0]} · {i.size} · {i.fabric}
        <br />
        {Object.entries(i.designs)
          .map(([k, d]) => zones[k] + " / " + d.ink + " / " + d.name)
          .join(", ") || "Polos"}
      </>
    );
  }
  return (
    <>
      <header>
        <a className="brand" href="#studio">
          <b>✳</b> Bintang Sablon
        </a>
        <nav>
          <a
            href="#studio"
            aria-current={page === "studio" ? "page" : undefined}
          >
            Studio
          </a>
          <a href="#keranjang">
            Keranjang <em>{count}</em>
          </a>
        </nav>
      </header>
      <main>
        {error && <p role="alert">{error}</p>}
        {page === "studio" ? (
          <>
            <div className="title">
              <div>
                <small>BINTANG SABLON &nbsp; / &nbsp; KONFIGURATOR</small>
                <h1>
                  Studio kustom<span>.</span>
                </h1>
              </div>
              <span className="caption">Pratinjau pakaian 3D</span>
            </div>
            <div className="studio">
              <section
                className={"stage " + (night ? "night" : "")}
                aria-label="Pratinjau 3D"
              >
                <div className="stagehead">
                  <small>
                    BS /{" "}
                    {String(
                      Object.keys(products).indexOf(c.product) + 1,
                    ).padStart(2, "0")}
                  </small>
                  <div className="switch">
                    {["Pagi", "Malam"].map((n, i) => (
                      <button
                        className={Boolean(i) === night ? "active" : ""}
                        key={n}
                        onClick={() => N(!!i)}
                      >
                        {i ? "☾" : "☼"} {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="viewport">
                  <Viewer
                    c={c}
                    night={night}
                    view={view}
                    shot={shot}
                    onReady={Ready}
                  />
                  {!ready && (
                    <small className="loading">Memuat pratinjau…</small>
                  )}
                </div>
                <div className="stagefoot">
                  <div>
                    <small>MODEL AKTIF</small>
                    <h2>{name}</h2>
                  </div>
                  <div className="switch">
                    {["front", "back"].map((v, i) => (
                      <button
                        key={v}
                        className={view === v ? "active" : ""}
                        onClick={() => V(v)}
                      >
                        {i ? "Belakang" : "Depan"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="hint">
                  Seret untuk memutar · Gulir atau cubit untuk zoom
                </div>
              </section>
              <aside>
                <div className="tabs">
                  {["Pakaian", "Desain sablon"].map((v) => (
                    <button
                      key={v}
                      className={v === tab ? "active" : ""}
                      onClick={() => T(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {tab === "Pakaian" ? (
                  <>
                    <Select
                      label="Model pakaian"
                      value={c.product}
                      options={Object.entries(products).map(([k, p]) => [
                        k,
                        p[0],
                      ])}
                      change={(product) => {
                        Ready(false);
                        update({ product });
                      }}
                    />
                    <label>Ukuran</label>
                    <div className="sizes">
                      {sizes.map((s) => (
                        <button
                          key={s}
                          aria-pressed={s === c.size}
                          onClick={() => update({ size: s })}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <p className="note">
                      Lebar {measure[0]} · Panjang {measure[1]}
                      {measure[2] ? " · Lengan " + measure[2] : ""} cm
                    </p>
                    <label>
                      Warna kain{" "}
                      <output>
                        {Object.keys(colors).find(
                          (k) => colors[k] === c.color,
                        ) || c.color}
                      </output>
                    </label>
                    <div className="colors">
                      {Object.entries(colors).map(([n, v]) => (
                        <button
                          key={v}
                          style={{ background: v }}
                          aria-label={n}
                          aria-pressed={v === c.color}
                          onClick={() => update({ color: v })}
                        />
                      ))}
                    </div>
                    <Select
                      label="Bahan kain"
                      value={c.fabric}
                      options={pairs(fabrics)}
                      change={(fabric) => update({ fabric })}
                    />
                  </>
                ) : (
                  <DesignPanel c={c} update={update} view={V} />
                )}
                <div className="buy">
                  <label>
                    Jumlah
                    <input
                      aria-label="Jumlah produk"
                      type="number"
                      min="1"
                      max="99"
                      value={c.quantity}
                      onChange={(e) =>
                        update({ quantity: qty(e.target.value) })
                      }
                    />
                  </label>
                  <div>
                    <small>SUBTOTAL</small>
                    <strong>{money(unit(c) * c.quantity)}</strong>
                  </div>
                </div>
                <button className="primary" disabled={!ready} onClick={add}>
                  {c.id ? "Simpan perubahan" : "Tambah ke keranjang"}{" "}
                  <span>→</span>
                </button>
              </aside>
            </div>
          </>
        ) : page === "keranjang" ? (
          <>
            <small>STUDIO / PESANAN</small>
            <h1>
              Keranjang<span>.</span>
            </h1>
            {cart.map((i) => (
              <article key={i.id}>
                <img
                  className="thumb"
                  src={i.thumb}
                  alt={products[i.product][0]}
                />
                <div className="item">
                  <b>{summary(i)}</b>
                  <p>
                    <i style={{ background: i.color }} /> {i.color} ·{" "}
                    {money(unit(i))} / pcs
                  </p>
                  <div className="actions">
                    <button
                      onClick={() => {
                        update(i);
                        to("studio");
                      }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() =>
                        persist([...cart, { ...i, id: crypto.randomUUID() }])
                      }
                    >
                      Duplikasi
                    </button>
                    <button
                      onClick={() => persist(cart.filter((a) => a.id !== i.id))}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  aria-label="Jumlah item"
                  min="1"
                  max="99"
                  value={i.quantity}
                  onChange={(e) =>
                    persist(
                      cart.map((a) =>
                        a.id === i.id
                          ? { ...i, quantity: qty(e.target.value) }
                          : a,
                      ),
                    )
                  }
                />
                <strong>{money(unit(i) * i.quantity)}</strong>
              </article>
            ))}
            {cart.length ? (
              <div className="total">
                <strong>Total {money(cartTotal)}</strong>
                <button className="primary" onClick={() => to("checkout")}>
                  Checkout demo →
                </button>
              </div>
            ) : (
              <p>
                Keranjang kosong. <a href="#studio">Mulai desain pakaian</a>
              </p>
            )}
          </>
        ) : page === "checkout" && cart.length ? (
          <>
            <small>PESANAN / SIMULASI</small>
            <h1>
              Checkout demo<span>.</span>
            </h1>
            <form
              className="checkout"
              onSubmit={(e) => {
                e.preventDefault();
                const receipt = {
                  id: "BS-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
                  total: cartTotal + fee,
                };
                if (persist([])) {
                  O(receipt);
                  update({ id: null });
                  to("selesai");
                }
              }}
            >
              <section>
                <label>
                  Nama penerima
                  <input required autoComplete="name" />
                </label>
                <label>
                  Email
                  <input required type="email" />
                </label>
                <label>
                  Alamat pengiriman
                  <textarea required />
                </label>
                <Select
                  label="Kurir demo"
                  value={shipping}
                  options={["Reguler", "Ekspres"].map((v) => [v, v])}
                  change={Ship}
                />
                <label>
                  Pembayaran simulasi
                  <select>
                    <option>Transfer bank</option>
                    <option>QRIS</option>
                  </select>
                </label>
              </section>
              <aside>
                <h2>Ringkasan pesanan</h2>
                {cart.map((i) => (
                  <p key={i.id}>
                    {summary(i)} × {i.quantity} · {money(unit(i) * i.quantity)}
                  </p>
                ))}
                <p>Subtotal {money(cartTotal)}</p>
                <p>Ongkir demo {money(fee)}</p>
                <strong>Total {money(cartTotal + fee)}</strong>
                <button className="primary">Buat pesanan demo →</button>
              </aside>
            </form>
          </>
        ) : page === "selesai" && order ? (
          <>
            <small>CHECKOUT DEMO</small>
            <h1>
              Pesanan berhasil<span>.</span>
            </h1>
            <p>
              Nomor simulasi {order.id} · {money(order.total)}
            </p>
            <a href="#studio">Kembali ke studio →</a>
          </>
        ) : (
          <a href="#studio">Kembali ke studio →</a>
        )}
      </main>
      <footer>
        Bintang Sablon <span>Studio kustom / 3D</span>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
