import { routeHref } from "./routing";
import "./portfolio.css";

const MEMBERS = [
  { nrp: "5025241112", name: "Dafa Kumara Sahasika", role: "Aset dan pipeline 3D", contribution: "Menyiapkan model pakaian per ukuran, tekstur kain, mannequin, dan aset ruang studio." },
  { nrp: "5025241139", name: "Mohammed Lazuardi Yasfin", role: "Aplikasi dan editor", contribution: "Mengembangkan editor desain, penyimpanan konfigurasi, keranjang, checkout demo, dan fitur AI logo." },
  { nrp: "5025241152", name: "Bintang Ilham Pabeta", role: "Viewer dan rendering 3D", contribution: "Mengintegrasikan model dan tekstur ke viewer serta mengembangkan material sablon, pencahayaan, dan efek glow." },
  { nrp: "5025241162", name: "Felix Aldorino", role: "Bug Fix dan Customization Developer", contribution: "Mengimplementasikan fitur pemilihan size baju di cart dan implementasi dua tipe sablon di satu sisi baju" },
];

export function PortfolioPage() {
  return (
    <article className="portfolio" aria-labelledby="portfolio-title">
      <header className="portfolio__hero">
        <p className="portfolio__label">Portofolio · Grafika Komputer</p>
        <h1 id="portfolio-title">Studio Kustom Bintang Sablon</h1>
        <p>Pratinjau 3D untuk memilih pakaian dan mencoba desain sablon sebelum memesan.</p>
        <a className="primary" href={routeHref("studio")}>Coba studio</a>
      </header>

      <div className="portfolio__story">
        <section aria-labelledby="portfolio-problem">
          <h2 id="portfolio-problem">Masalah mitra</h2>
          <p>
            Pelanggan perlu membayangkan hasil sablon dari contoh gambar dan pilihan
            pakaian yang terpisah. Warna kain, posisi desain, dan jenis sablon sulit
            dibandingkan sebelum pesanan dibuat. Perubahan yang belum disepakati
            bisa menambah waktu revisi.
          </p>
        </section>
        <section aria-labelledby="portfolio-solution">
          <h2 id="portfolio-solution">Solusi</h2>
          <p>
            Studio 3D memperlihatkan pilihan ukuran, warna, dan bahan kain langsung
            pada model. Pelanggan dapat menata beberapa desain, memilih sablon
            tiap desain, dan membandingkan hasil dalam mode Pagi dan Malam.
            Konfigurasi dapat dibawa ke keranjang dan checkout simulasi.
          </p>
        </section>
      </div>

      <section className="portfolio__team" aria-labelledby="portfolio-team">
        <h2 id="portfolio-team">Peran tiap anggota</h2>
        <ul>
          {MEMBERS.map(({ nrp, name, role, contribution }) => (
            <li key={nrp}>
              <span className="portfolio__nrp">{nrp}</span>
              <div>
                <h3>{name}</h3>
                <p className="portfolio__role">{role}</p>
                {contribution && <p>{contribution}</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
