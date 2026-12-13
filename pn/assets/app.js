// URL API dihitung dari lokasi file app.js, sehingga frontend dan backend
// tetap terhubung walaupun nama folder proyek di htdocs berbeda.
const API_BASE = new URL("../../", document.currentScript.src).href;
const API = (path) => new URL(path.replace(/^\//, ""), API_BASE).href;
let BOOKS = [];
let CATEGORIES = [];
async function api(path, options = {}) {
  const response = await fetch(API(path), {
    credentials: "same-origin",
    ...options,
    headers: { ...(options.body instanceof FormData ? {} : options.body instanceof URLSearchParams ? {"Content-Type": "application/x-www-form-urlencoded"} : {"Content-Type": "application/json"}), ...(options.headers || {}) }
  });
  const raw = await response.text();
  let result;
  try { result = JSON.parse(raw); } catch { result = { success: response.ok, message: raw }; }
  if (!response.ok || result.success === false) throw new Error(result.message || `HTTP ${response.status}`);
  return result;
}
const mapBook = (b) => ({
  id: Number(b.ID_BUKU), idKategori: Number(b.ID_KATEGORI),
  t: b.JUDUL_BUKU || "Tanpa judul", a: b.PENULIS_BUKU || "Penulis tidak diketahui",
  p: b.PENERBIT_BUKU || "-", y: b.TAHUN_TERBIT || "-",
  g: b.GENRE_BUKU || "-", c: b.NAMA_KATEGORI || "Lainnya",
  s: Number(b.STOK_BUKU || 0), img: "", col: ["#245b59", "#3a9a86"],
  d: "Informasi buku dari katalog Perpustakaan Nusantara."
});
async function loadBooks() {
  const result = await api("api/buku");
  BOOKS = (result.data || []).map(mapBook);
  return BOOKS;
}
async function loadCategories() {
  const result = await api("api/kategori");
  CATEGORIES = result.data || [];
  return CATEGORIES;
}
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get: () => JSON.parse(sessionStorage.getItem("pn_user") || "null"),
  set: (u) => sessionStorage.setItem("pn_user", JSON.stringify(u)),
  clear: () => sessionStorage.removeItem("pn_user"),
};
const HOME = {
  anggota: "beranda.html",
  petugas: "dashboard-petugas.html",
  admin: "dashboard-petugas.html",
};
function toast(m) {
  let t = $("#toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    document.body.append(t);
  }
  t.textContent = m;
  t.style.display = "block";
  clearTimeout(t._x);
  t._x = setTimeout(() => (t.style.display = "none"), 2600);
}
function flash(m, to) {
  sessionStorage.setItem("pn_flash", m);
  if (to) location.href = to;
}
const cover = (b, x = "") =>
  `<div class="cover ${b.img ? "has-img" : ""} ${x}" style="--c1:${b.col[0]};--c2:${b.col[1]}">${b.img ? `<img src="assets/img/books/${b.img}" alt="Sampul ${b.t}" onerror="this.parentNode.classList.remove('has-img');this.remove()">` : ""}<span>${b.t}</span><small>${b.a}</small></div>`;
const avail = (b) =>
  b.s > 0
    ? '<span class="badge b-ok">Tersedia</span>'
    : '<span class="badge b-bad">Habis</span>';
const card = (b) =>
  `<div class="card">${cover(b)}<h3>${b.t}</h3><div class="sub">${b.a}</div>${avail(b)} <a href="detail.html?id=${b.id}">Lihat detail →</a></div>`;
const BADGE = {
  Aktif: "b-ok",
  Lunas: "b-ok",
  Menunggu: "b-wait",
  Dikembalikan: "b-done",
  "Belum lunas": "b-bad",
};
function badges() {
  $$("td").forEach((td) => {
    const t = td.textContent.trim();
    if (!td.children.length && BADGE[t])
      td.innerHTML = `<span class="badge ${BADGE[t]}">${t}</span>`;
  });
}
function guard() {
  const need = document.body.dataset.access,
    u = store.get();
  if (!need) return;
  if (!u) {
    location.href = "masuk.html";
    return;
  }
  if (
    (need === "member" && u.role !== "anggota") ||
    (need === "staff" && u.role === "anggota")
  ) {
    location.href = HOME[u.role];
  }
  const r = $("#role");
  if (r) r.textContent = u.role.toUpperCase();
  $$("[data-admin]").forEach((e) => {
    if (u.role !== "admin") e.remove();
  });
  $$("[data-petugas]").forEach((e) => {
    if (u.role === "admin") e.remove();
  });
  $$("[data-name]").forEach((e) => (e.textContent = u.name));
}
function init() {
  guard();
  badges();
  const ft = document.createElement("footer");
  ft.textContent = "Perpustakaan Nusantara · Proyek PPW";
  document.body.append(ft);
  const f = sessionStorage.getItem("pn_flash");
  if (f) {
    toast(f);
    sessionStorage.removeItem("pn_flash");
  }
  $$("[data-logout]").forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        fetch(API("logout"), { method: "POST", credentials: "same-origin" }).finally(() => {
          store.clear();
          location.href = "masuk.html";
        });
      }),
  );
  // login
  const fl = $("#formLogin");
  if (fl)
    fl.onsubmit = async (e) => {
      e.preventDefault();
      const em = $("#email").value.trim(), pw = $("#pw").value, m = $("#msg");
      m.textContent = "Memeriksa akun...";
      try {
        const body = new URLSearchParams({ email: em, password: pw });
        const response = await fetch(API("login"), { method: "POST", credentials: "same-origin", headers: {"Content-Type":"application/x-www-form-urlencoded"}, body });
        const raw = await response.text();
        if (!response.ok) throw new Error(raw || "Login gagal.");
        const result = JSON.parse(raw), user = result.user;
        const role = user.role || "anggota";
        store.set({ id:user.id, email:user.email, role, name:user.nama });
        location.href = HOME[role] || HOME.anggota;
      } catch (err) { m.textContent = err.message; }
    };
  // register
  const fd = $("#formDaftar");
  if (fd)
    fd.onsubmit = async (e) => {
      e.preventDefault();
      const m = $("#msg"), v = (id) => $("#" + id).value.trim();
      if (["nama", "email", "telp", "alamat", "pw", "pw2"].some((i) => !v(i))) return (m.textContent = "Semua data wajib diisi.");
      if (!/^\S+@\S+\.\S+$/.test(v("email"))) return (m.textContent = "Format email tidak benar.");
      if (v("pw").length < 8) return (m.textContent = "Kata sandi minimal 8 karakter.");
      if (v("pw") !== v("pw2")) return (m.textContent = "Kedua kata sandi harus sama.");
      try {
        const body = new URLSearchParams({ nama: v("nama"), email: v("email"), password: v("pw"), alamat: v("alamat"), telepon: v("telp") });
        const response = await fetch(API("register"), { method: "POST", headers: {"Content-Type":"application/x-www-form-urlencoded"}, body });
        const message = await response.text();
        if (!response.ok) throw new Error(message || "Pendaftaran gagal.");
        flash("Pendaftaran berhasil. Silakan masuk.", "masuk.html");
      } catch (err) { m.textContent = err.message; }
    };
  // Katalog mengambil data langsung dari REST API.
  const g = $("[data-books]");
  if (g) {
    (async () => {
      try {
        await Promise.all([loadBooks(), loadCategories()]);
        const lim = +g.dataset.books || 99;
        let cat = "Semua kategori", q = "";
        const draw = () => {
          const list = BOOKS.filter((b) => (cat === "Semua kategori" || b.c === cat) && (b.t + b.a).toLowerCase().includes(q)).slice(0, lim);
          g.innerHTML = list.length ? list.map(card).join("") : "<p>Hasil kosong. Ubah kata kunci atau reset filter.</p>";
          const count = $("#count"); if (count) count.textContent = `Menampilkan ${list.length} dari ${BOOKS.length} buku • ${cat}`;
        };
        const tabs = $(".tabs");
        if (tabs && $$("[data-cat]").length) {
          tabs.innerHTML = `<button class="on" data-cat="Semua kategori">Semua kategori</button>` + CATEGORIES.map(c => `<button data-cat="${c.NAMA_KATEGORI}">${c.NAMA_KATEGORI}</button>`).join("");
        }
        $$ ("[data-cat]").forEach((b) => b.onclick = () => { cat = b.dataset.cat; $$("[data-cat]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
        const search = $("#q"), searchBtn = $("#cari"), reset = $("#reset");
        if (searchBtn) searchBtn.onclick = () => { q = search.value.toLowerCase(); draw(); };
        if (search) search.onkeyup = e => { if (e.key === "Enter") searchBtn.click(); };
        if (reset) reset.onclick = () => { search.value = ""; q = ""; cat = "Semua kategori"; $$ ("[data-cat]").forEach((x,i) => x.classList.toggle("on", !i)); draw(); };
        draw();
      } catch (err) { g.innerHTML = `<p class="err">Gagal memuat katalog: ${err.message}</p>`; }
    })();
  }
  // Detail buku dari API.
  const dt = $("#detail");
  if (dt) {
    (async () => {
      try {
        const id = new URLSearchParams(location.search).get("id");
        const result = await api(`api/buku/${id}`); const b = mapBook(result.data);
        dt.innerHTML = `<p class="sub"><a href="katalog.html">Katalog buku</a> / ${b.c} / ${b.t}</p><div class="grid g2">${cover(b,"big")}<div><h1>${b.t}</h1><p>${b.a}</p><p>${avail(b)} ${b.s > 0 ? b.s + " eksemplar" : ""}</p><p>Kategori: ${b.c}<br>Penerbit: ${b.p}<br>Tahun terbit: ${b.y}<br>Genre: ${b.g}</p></div></div><h2>Tentang buku</h2><p>${b.d}</p><div class="row"><a class="btn o" href="katalog.html">Kembali</a><button class="btn" id="goPinjam" ${b.s ? "" : "disabled"}>Pinjam buku →</button></div>`;
        const go = $("#goPinjam"); if (go) go.onclick = () => location.href = `konfirmasi.html?id=${b.id}`;
      } catch (err) { dt.innerHTML = `<p class="err">${err.message}</p>`; }
    })();
  }
  const kb = $("#bukuPilih");
  if (kb) {
    (async () => { try { const id = new URLSearchParams(location.search).get("id"); const b = mapBook((await api(`api/buku/${id}`)).data); kb.textContent = b.t + " · " + b.a; $("#back").href = "detail.html?id=" + b.id; const aj = $("#ajukan"); aj.onclick = async () => { try { const body = new URLSearchParams({id_buku: b.id}); const response = await fetch(API("peminjaman"), {method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/x-www-form-urlencoded"}, body}); const msg = await response.text(); if (!response.ok) throw new Error(msg); flash(msg, "peminjaman.html"); } catch(err) { toast(err.message); } }; } catch(err) { kb.textContent = err.message; } })();
  }
  // loan tabs
  $$("[data-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        $$("[data-filter]").forEach((x) => x.classList.toggle("on", x === b));
        $$("[data-status]").forEach(
          (r) =>
            (r.hidden =
              b.dataset.filter !== "all" &&
              r.dataset.status !== b.dataset.filter),
        );
      }),
  );
  // generic actions
  $$("[data-toast]").forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        toast(b.dataset.toast);
      }),
  );
  $$("[data-confirm]").forEach(
    (b) =>
      (b.onclick = (e) => {
        e.preventDefault();
        if (confirm(b.dataset.confirm)) {
          const r = b.closest("tr");
          if (r) r.remove();
          toast("Berhasil dihapus.");
        }
      }),
  );
  $$("[data-go]").forEach(
    (b) => (b.onclick = () => flash(b.dataset.msg, b.dataset.go)),
  );
  $$("form[data-demo]").forEach(
    (f) =>
      (f.onsubmit = (e) => {
        e.preventDefault();
        toast(f.dataset.demo);
      }),
  );
}
document.addEventListener("DOMContentLoaded", init);

// Form tambah/ubah buku dan tabel pengelolaan buku.
async function initBookManagement() {
  const table = document.querySelector("#daftarBuku");
  if (table) {
    try {
      await loadBooks();
      table.innerHTML = BOOKS.map(b => `<tr><td>${b.t}</td><td>${b.a}</td><td>${b.c}</td><td>${b.s}</td><td><a href="form-buku.html?id=${b.id}">Ubah</a> <span data-admin>/ <a href="#" data-delete-book="${b.id}">Hapus</a></span></td></tr>`).join("") || '<tr><td colspan="5">Belum ada data buku.</td></tr>';
      document.querySelectorAll("[data-delete-book]").forEach(link => link.onclick = async e => { e.preventDefault(); if (!confirm("Hapus buku ini?")) return; try { await api(`api/buku/${link.dataset.deleteBook}`, {method:"DELETE"}); toast("Buku berhasil dihapus."); initBookManagement(); } catch(err) { toast(err.message); } });
      const user = store.get(); if (user?.role !== "admin") document.querySelectorAll("[data-delete-book]").forEach(x => x.remove());
    } catch(err) { table.innerHTML = `<tr><td colspan="5" class="err">${err.message}</td></tr>`; }
  }
  const form = document.querySelector("#formBuku");
  if (form) {
    const id = new URLSearchParams(location.search).get("id"), category = document.querySelector("#kategori"), msg = document.querySelector("#formMsg");
    try {
      await loadCategories();
      category.innerHTML = CATEGORIES.map(c => `<option value="${c.ID_KATEGORI}">${c.NAMA_KATEGORI}</option>`).join("");
      if (id) {
        const b = (await api(`api/buku/${id}`)).data;
        document.querySelector("#j").value = b.JUDUL_BUKU || "";
        document.querySelector("#pn").value = b.PENULIS_BUKU || "";
        document.querySelector("#pb").value = b.PENERBIT_BUKU || "";
        document.querySelector("#th").value = b.TAHUN_TERBIT || "";
        document.querySelector("#gn").value = b.GENRE_BUKU || "";
        document.querySelector("#st").value = b.STOK_BUKU;
        category.value = b.ID_KATEGORI;
      }
    } catch(err) { msg.textContent = err.message; }
    form.onsubmit = async e => {
      e.preventDefault();
      const data = { id_kategori:Number(category.value), judul_buku:document.querySelector("#j").value.trim(), penulis_buku:document.querySelector("#pn").value.trim(), penerbit_buku:document.querySelector("#pb").value.trim(), tahun_terbit:document.querySelector("#th").value || null, genre_buku:document.querySelector("#gn").value.trim(), stok_buku:Number(document.querySelector("#st").value) };
      try { await api(id ? `api/buku/${id}` : "api/buku", {method:id ? "PUT" : "POST", body:JSON.stringify(data)}); flash(id ? "Data buku berhasil diperbarui." : "Buku berhasil ditambahkan.", "kelola-buku.html"); }
      catch(err) { msg.textContent = err.message; }
    };
  }
}

// Riwayat pinjaman anggota berasal dari session login backend.
async function initLoanHistory() {
  const body = document.querySelector("#riwayatPinjam"); if (!body) return;
  try {
    const rows = await api("riwayat-peminjaman");
    const returns = await api("pengembalian/riwayat");
    const returnByDetail = new Map((returns.data || []).map(x => [Number(x.ID_DETAIL), x]));
    body.innerHTML = rows.length ? rows.map(r => {
      const request = returnByDetail.get(Number(r.ID_DETAIL));
      const status = request?.STATUS_PENGEMBALIAN || r.DETAIL_STATUS || r.STATUS_PEMINJAMAN || "Menunggu";
      const due = r.TANGGAL_JATUH_TEMPO || "-";
      let action = "-";
      if (request?.STATUS_PENGEMBALIAN === "Menunggu Konfirmasi") {
      action = '<span class="badge b-wait">Menunggu konfirmasi petugas</span>';
      }
      else if (
      request?.STATUS_PENGEMBALIAN === "Dikembalikan" ||
      String(r.DETAIL_STATUS).toLowerCase() === "dikembalikan"
      ) {
      action = '<span class="badge b-done">Selesai</span>';
      }
      else if (["dipinjam", "aktif"].includes(String(r.DETAIL_STATUS).toLowerCase())) {
      action = `<button class="btn small" data-return-request="${r.ID_DETAIL}">Ajukan pengembalian</button>`;
      }
      return `<tr data-status="${status}"><td><strong>${r.JUDUL_BUKU}</strong><br>PJM-${r.ID_PEMINJAMAN}</td><td>${due}</td><td>${status}</td><td>${action}</td></tr>`;
    }).join("") : '<tr><td colspan="4">Belum ada peminjaman.</td></tr>';
    body.querySelectorAll("[data-return-request]").forEach(button => button.onclick = async () => {
      if (!confirm("Ajukan pengembalian buku ini? Petugas akan memeriksa buku sebelum mengonfirmasi.")) return;
      button.disabled = true;
      try {
        const result = await api("pengembalian/ajukan", {method:"POST", body:new URLSearchParams({id_detail:button.dataset.returnRequest})});
        toast(result.message || "Permintaan pengembalian terkirim.");
        await initLoanHistory();
      } catch (err) { toast(err.message); button.disabled = false; }
    });
  } catch(err) { body.innerHTML = `<tr><td colspan="4" class="err">${err.message}</td></tr>`; }
}

async function initReturnRequests() {
  const body = document.querySelector("#daftarPengembalianMenunggu"); if (!body) return;
  try {
    const result = await api("pengembalian/menunggu");
    const rows = result.data || [];
    body.innerHTML = rows.length ? rows.map(r => `<tr><td>PJM-${r.ID_PEMINJAMAN}</td><td>${r.NAMA_USER}<br><small>${r.EMAIL_USER}</small></td><td>${r.JUDUL_BUKU}</td><td>${r.TANGGAL_JATUH_TEMPO || "-"}</td><td>${r.TANGGAL_AJUKAN || "-"}</td><td><button class="btn small" data-return-confirm="${r.ID_PENGEMBALIAN}">Konfirmasi pengembalian</button></td></tr>`).join("") : '<tr><td colspan="6">Belum ada permintaan pengembalian.</td></tr>';
    body.querySelectorAll("[data-return-confirm]").forEach(button => button.onclick = async () => {
      if (!confirm("Pastikan buku fisik sudah diterima. Konfirmasi pengembalian ini?")) return;
      button.disabled = true;
      try { const response = await api("pengembalian/konfirmasi", {method:"POST", body:new URLSearchParams({id_pengembalian:button.dataset.returnConfirm})}); toast(response.message); await initReturnRequests(); }
      catch(err) { toast(err.message); button.disabled = false; }
    });
  } catch(err) { body.innerHTML = `<tr><td colspan="6" class="err">${err.message}</td></tr>`; }
}

document.addEventListener("DOMContentLoaded", () => { initBookManagement(); initLoanHistory(); initReturnRequests(); });
