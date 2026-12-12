// Apehtech Monitor — frontend (vanilla JS, no build step)

const state = {
  tab: "website",
  search: "",
  company: "",
  fUp: false,
  fDown: false,
  fSsl: false,
  sort: "no",
  stats: null,
  companies: [],
};

const TABS = [
  { id: "website", label: "Website" },
  { id: "hosting", label: "Hosting & Domain" },
  { id: "langganan", label: "Langganan" },
  { id: "notifikasi", label: "Notifikasi" },
  { id: "kerja", label: "Kerja" },
];

const $ = (sel) => document.querySelector(sel);

async function api(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

function fmtAgo(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "baru sahaja";
  if (m < 60) return m + " minit lalu";
  const h = Math.floor(m / 60);
  if (h < 24) return h + " jam lalu";
  return d.toLocaleDateString("ms-MY");
}

function sparkSvg(arr) {
  const vals = (arr || []).filter((v) => typeof v === "number");
  if (vals.length < 2) return '<span class="muted">—</span>';
  const w = 84, h = 26;
  const min = Math.min(...vals), max = Math.max(...vals);
  const range = max - min || 1;
  const pts = vals
    .map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = h - 3 - ((v - min) / range) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="#3b82f6" stroke-width="1.5"/></svg>`;
}

function sslBadge(days) {
  if (days === null || days === undefined) return '<span class="muted">—</span>';
  if (days < 0) return `<span class="badge bad">Luput ${Math.abs(days)} hari</span>`;
  if (days < 30) return `<span class="badge warn">${days} hari</span>`;
  return `<span class="badge ok">${days} hari</span>`;
}

function uptimeCell(pct) {
  if (pct === null || pct === undefined) return '<span class="muted">—</span>';
  const color = pct >= 99 ? "#22c55e" : pct >= 95 ? "#f59e0b" : "#ef4444";
  return `<div style="display:flex;align-items:center;gap:8px;">
    <div class="bar"><span style="width:${pct}%;background:${color};"></span></div>
    <span>${pct}%</span></div>`;
}

function renderSummary() {
  const s = state.stats?.summary;
  if (!s) return;
  $("#summary").innerHTML = `
    <div class="card"><div class="label">Website dipantau</div><div class="value">${s.total}</div><div class="sub">semua site</div></div>
    <div class="card ok"><div class="label">UP</div><div class="value">${s.up}</div><div class="sub">berfungsi</div></div>
    <div class="card down"><div class="label">DOWN</div><div class="value">${s.down}</div><div class="sub">gagal</div></div>
    <div class="card"><div class="label">Purata response</div><div class="value">${s.avg_latency_ms} <small style="font-size:13px">ms</small></div><div class="sub">semua site</div></div>
    <div class="card ${s.ssl_warn_30d ? "warn" : ""}"><div class="label">SSL &lt; 30 hari</div><div class="value">${s.ssl_warn_30d}</div><div class="sub">perlu perhatian</div></div>`;
}

function renderTabs() {
  $("#tabs").innerHTML = TABS.map(
    (t) => `<button class="tab ${state.tab === t.id ? "active" : ""}" data-tab="${t.id}">${t.label}</button>`
  ).join("");
  document.querySelectorAll(".tab").forEach((el) =>
    el.addEventListener("click", () => {
      state.tab = el.dataset.tab;
      renderTabs();
      renderPanel();
    })
  );
}

function filteredItems() {
  let items = state.stats?.items || [];
  const q = state.search.trim().toLowerCase();
  if (q) items = items.filter((i) => (i.nama || "").toLowerCase().includes(q) || (i.url || "").toLowerCase().includes(q));
  if (state.company) items = items.filter((i) => i.syarikat === state.company);
  if (state.fUp) items = items.filter((i) => i.ok);
  if (state.fDown) items = items.filter((i) => !i.ok);
  if (state.fSsl) items = items.filter((i) => i.ssl_days !== null && i.ssl_days < 30);
  const s = state.sort;
  items = [...items].sort((a, b) => {
    if (s === "nama") return (a.nama || "").localeCompare(b.nama || "");
    if (s === "response") return (a.latency_ms || 0) - (b.latency_ms || 0);
    if (s === "uptime") return (a.uptime_24h ?? -1) - (b.uptime_24h ?? -1);
    return (a.no || 0) - (b.no || 0);
  });
  return items;
}

function renderWebsite() {
  const companies = state.companies || [];
  const companyOpts = companies.map((c) => `<option value="${c.nama}">${c.nama}</option>`).join("");
  const items = filteredItems();

  $("#panel").innerHTML = `
    <div class="filters">
      <input type="text" id="search" placeholder="cari site…" value="${state.search}" />
      <select id="company">
        <option value="">Semua syarikat</option>
        ${companyOpts}
      </select>
      <span class="chip on up" id="chipUp">UP</span>
      <span class="chip down ${state.fDown ? "on" : ""}" id="chipDown">DOWN</span>
      <span class="chip ssl ${state.fSsl ? "on" : ""}" id="chipSsl">SSL ⚠</span>
      <select id="sort">
        <option value="no">Susun: No.</option>
        <option value="nama">Nama</option>
        <option value="response">Response</option>
        <option value="uptime">Uptime 24j</option>
      </select>
    </div>
    <div style="color:var(--muted);font-size:13px;margin-bottom:8px;">${items.length} / ${state.stats?.summary?.total || 0} dipapar</div>
    <div style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>#</th><th>Website</th><th>Status</th><th>Response</th><th>SSL</th>
            <th>Uptime 24j</th><th>Uptime 7h</th><th>Trend</th>
          </tr>
        </thead>
        <tbody>
          ${items.length ? items.map(rowWebsite).join("") : '<tr><td colspan="8" class="empty">Tiada site padan dengan tapisan ini.</td></tr>'}
        </tbody>
      </table>
    </div>`;

  $("#search")?.addEventListener("input", (e) => { state.search = e.target.value; renderPanel(); });
  $("#company")?.addEventListener("change", (e) => { state.company = e.target.value; renderPanel(); });
  $("#sort")?.addEventListener("change", (e) => { state.sort = e.target.value; renderPanel(); });
  $("#chipUp")?.addEventListener("click", () => { state.fUp = !state.fUp; renderPanel(); });
  $("#chipDown")?.addEventListener("click", () => { state.fDown = !state.fDown; renderPanel(); });
  $("#chipSsl")?.addEventListener("click", () => { state.fSsl = !state.fSsl; renderPanel(); });

  // reflect selected values after re-render
  const sortSel = $("#sort");
  if (sortSel) sortSel.value = state.sort;
}

function rowWebsite(i) {
  const tag = `<span class="company-tag" style="background:${i.warna || "#6b7280"}">${i.syarikat || "—"}</span>`;
  return `<tr>
    <td>${i.no}</td>
    <td>${tag}<br><a class="site" href="${i.url || "#"}" target="_blank" rel="noopener">${i.nama || "—"}</a></td>
    <td><span class="status-pill ${i.ok ? "up" : "down"}"><span class="dot ${i.ok ? "up" : "down"}"></span>${i.ok ? "UP" : "DOWN"}${i.status ? " · " + i.status : ""}</span></td>
    <td>${i.latency_ms != null ? i.latency_ms + " ms" : "—"}</td>
    <td>${sslBadge(i.ssl_days)}</td>
    <td>${uptimeCell(i.uptime_24h)}</td>
    <td>${uptimeCell(i.uptime_7d)}</td>
    <td>${sparkSvg(i.spark)}</td>
  </tr>`;
}

function renderHosting() {
  $("#panel").innerHTML = '<div style="color:var(--muted);font-size:14px;margin-bottom:10px;">Memuatkan…</div>';
  api("/api/hosting")
    .then((d) => {
      const plats = d.platforms || [];
      const domains = d.domains || [];
      $("#panel").innerHTML = `
        <h3 style="margin:0 0 12px;">Platform hosting (${plats.length})</h3>
        ${plats.length ? plats.map((p) => `
          <div class="list-item">
            <div>
              <div class="t">${p.platform || "—"}</div>
              <div class="d">${p.akaun || ""}${p.nota ? " · " + p.nota : ""}</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${p.aktif ? "ok" : "bad"}">${p.aktif ? "aktif" : "tidak aktif"}</span>
              ${p.url ? `<div class="d" style="margin-top:4px;"><a class="site" href="${p.url}" target="_blank" rel="noopener">buka</a></div>` : ""}
            </div>
          </div>`).join("") : '<div class="empty">Tiada platform direkodkan.</div>'}
        <h3 style="margin:18px 0 12px;">Domain (${domains.length})</h3>
        ${domains.length ? domains.map((d) => `<div class="list-item"><div class="t">${d.nama || d.domain || "—"}</div></div>`).join("") : '<div class="empty">Tiada domain direkodkan.</div>'}
      `;
    })
    .catch((e) => { $("#panel").innerHTML = `<div class="empty">Gagal muat: ${e.message}</div>`; });
}

function renderLangganan() {
  $("#panel").innerHTML = '<div style="color:var(--muted);font-size:14px;">Memuatkan…</div>';
  api("/api/langganan")
    .then((d) => {
      const items = d.items || [];
      $("#panel").innerHTML = `
        <h3 style="margin:0 0 12px;">Langganan (${items.length})</h3>
        ${items.length ? items.map((l) => {
          const days = l.luput_dalam_hari;
          const badge = l.status === "aktif"
            ? (days !== null && days < 30 ? '<span class="badge warn">luput ' + days + " hari" + "</span>" : '<span class="badge ok">aktif</span>')
            : '<span class="badge bad">' + (l.status || "—") + "</span>";
          return `<div class="list-item">
            <div>
              <div class="t">${l.nama || "—"}</div>
              <div class="d">${l.platform || ""} · ${l.kategori || ""}${l.akaun ? " · " + l.akaun : ""}</div>
            </div>
            <div style="text-align:right;">
              <div class="t">${l.harga != null ? l.harga + " " + (l.mata_wang || "") + " / " + (l.unit || "") : "—"}</div>
              ${badge}
            </div>
          </div>`;
        }).join("") : '<div class="empty">Tiada langganan direkodkan.</div>'}
      `;
    })
    .catch((e) => { $("#panel").innerHTML = `<div class="empty">Gagal muat: ${e.message}</div>`; });
}

function renderNotifikasi() {
  $("#panel").innerHTML = '<div style="color:var(--muted);font-size:14px;">Memuatkan…</div>';
  api("/api/notifikasi")
    .then((d) => {
      const items = d.items || [];
      $("#panel").innerHTML = `
        <h3 style="margin:0 0 12px;">Notifikasi (${items.length})</h3>
        ${items.length ? items.map((n) => `
          <div class="list-item">
            <div>
              <div class="t">${n.tajuk || "—"}</div>
              <div class="d">${n.jenis || ""}${n.butiran ? " · " + n.butiran : ""}</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${n.status === "dihantar" ? "ok" : "warn"}">${n.status || "—"}</span>
              <div class="d" style="margin-top:4px;">${fmtAgo(n.dihantar_at)}</div>
            </div>
          </div>`).join("") : '<div class="empty">Tiada notifikasi.</div>'}
      `;
    })
    .catch((e) => { $("#panel").innerHTML = `<div class="empty">Gagal muat: ${e.message}</div>`; });
}

function renderKerja() {
  $("#panel").innerHTML = '<div style="color:var(--muted);font-size:14px;">Memuatkan…</div>';
  api("/api/todos")
    .then((d) => {
      const items = d.items || [];
      $("#panel").innerHTML = `
        <h3 style="margin:0 0 12px;">Kerja / Todos (${items.length})</h3>
        ${items.length ? items.map((t) => `
          <div class="list-item">
            <div>
              <div class="t">${t.tajuk || "—"}</div>
              <div class="d">${t.projek ? "Projek: " + t.projek + " · " : ""}Keutamaan: ${t.keutamaan || "—"}</div>
            </div>
            <span class="badge ${t.siap ? "ok" : "warn"}">${t.siap ? "siap" : "pending"}</span>
          </div>`).join("") : '<div class="empty">Tiada kerja.</div>'}
      `;
    })
    .catch((e) => { $("#panel").innerHTML = `<div class="empty">Gagal muat: ${e.message}</div>`; });
}

function renderPanel() {
  if (state.tab === "website") renderWebsite();
  else if (state.tab === "hosting") renderHosting();
  else if (state.tab === "langganan") renderLangganan();
  else if (state.tab === "notifikasi") renderNotifikasi();
  else if (state.tab === "kerja") renderKerja();
}

async function load() {
  try {
    const [stats, syarikat] = await Promise.all([api("/api/stats"), api("/api/syarikat")]);
    if (stats?.ok) {
      state.stats = stats;
      state.companies = syarikat?.companies || [];
      renderSummary();
      renderPanel();
      $("#lastUpdated").textContent = "Dikemas kini " + fmtAgo(stats.checked_at);
    } else {
      $("#panel").innerHTML = `<div class="empty">Gagal muat data: ${stats?.error || "unknown"}</div>`;
    }
  } catch (e) {
    $("#panel").innerHTML = `<div class="empty">Ralat: ${e.message}</div>`;
  }
}

let timer = null;
function schedule() {
  if (timer) clearInterval(timer);
  timer = setInterval(() => { if ($("#autoRefresh").checked) load(); }, 60000);
}

document.addEventListener("DOMContentLoaded", () => {
  renderTabs();
  load();
  $("#refreshBtn").addEventListener("click", () => load());
  $("#autoRefresh").addEventListener("change", schedule);
  schedule();
});
