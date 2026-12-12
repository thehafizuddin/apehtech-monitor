import { json, sbGet, sbGetAll } from "../_lib";
import { runCheck } from "../_check";

const SSL_WARN_DAYS = 30;

export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  const base = `${SUPABASE_URL}/rest/v1`;

  try {
    // "Check sekarang" / external cron: refresh triggers a live check
    const url = new URL(context.request.url);
    if (url.searchParams.get("refresh") === "1") {
      await runCheck(env);
    }

    // Companies + site->company mapping
    const [companies, mapping] = await Promise.all([
      sbGet(`${base}/ax_syarikat?select=id,nama,warna`, KEY),
      sbGet(`${base}/ax_site_syarikat?select=site_no,syarikat_id`, KEY),
    ]);

    const companyById = {};
    (Array.isArray(companies) ? companies : []).forEach((c) => {
      companyById[c.id] = { nama: c.nama, warna: c.warna };
    });
    const siteCompany = {};
    (Array.isArray(mapping) ? mapping : []).forEach((m) => {
      siteCompany[m.site_no] = m.syarikat_id;
    });

    // Recent checks: latest status per site + sparkline of latency
    const recent = await sbGet(
      `${base}/ax_checks?select=site_no,site_name,url,status,latency_ms,ssl_expiry,ok,checked_at&order=checked_at.desc&limit=1000`,
      KEY
    );

    const sites = {};
    (Array.isArray(recent) ? recent : []).forEach((r) => {
      const sn = r.site_no;
      if (!sites[sn]) {
        sites[sn] = {
          no: sn,
          nama: r.site_name,
          url: r.url,
          status: r.status,
          latency_ms: r.latency_ms,
          ssl_expiry: r.ssl_expiry,
          ok: r.ok,
          checked_at: r.checked_at,
          spark: [],
        };
      }
      if (sites[sn].spark.length < 24) sites[sn].spark.push(r.latency_ms);
    });
    Object.values(sites).forEach((s) => s.spark.reverse());

    // Uptime: fetch last 7 days of (site_no, ok, checked_at)
    const since7d = new Date(Date.now() - 7 * 864e5).toISOString();
    const checks7d = await sbGetAll(
      `${base}/ax_checks?select=site_no,ok,checked_at&checked_at=gte.${encodeURIComponent(since7d)}`,
      KEY
    );

    const now = Date.now();
    const since24h = now - 864e5;
    const s24 = {};
    const s7 = {};
    (Array.isArray(checks7d) ? checks7d : []).forEach((c) => {
      const sn = c.site_no;
      if (!s7[sn]) s7[sn] = { ok: 0, total: 0 };
      s7[sn].total++;
      if (c.ok) s7[sn].ok++;
      const t = new Date(c.checked_at).getTime();
      if (t >= since24h) {
        if (!s24[sn]) s24[sn] = { ok: 0, total: 0 };
        s24[sn].total++;
        if (c.ok) s24[sn].ok++;
      }
    });

    const items = Object.values(sites).map((s) => {
      const comp = companyById[siteCompany[s.no]];
      const u24 = s24[s.no] ? Math.round((100 * s24[s.no].ok) / s24[s.no].total) : null;
      const u7 = s7[s.no] ? Math.round((100 * s7[s.no].ok) / s7[s.no].total) : null;
      const sslMs = s.ssl_expiry ? new Date(s.ssl_expiry).getTime() : null;
      return {
        no: s.no,
        nama: s.nama,
        url: s.url,
        syarikat: comp ? comp.nama : null,
        warna: comp ? comp.warna : "#6b7280",
        ok: s.ok,
        status: s.status,
        latency_ms: s.latency_ms,
        ssl_expiry: s.ssl_expiry,
        ssl_days: sslMs ? Math.ceil((sslMs - now) / 864e5) : null,
        uptime_24h: u24,
        uptime_7d: u7,
        checks_24h: s24[s.no] ? s24[s.no].total : 0,
        spark: s.spark,
        checked_at: s.checked_at,
      };
    });

    const up = items.filter((i) => i.ok).length;
    const down = items.filter((i) => !i.ok).length;
    const avgLatency = items.length
      ? Math.round(items.reduce((a, i) => a + (i.latency_ms || 0), 0) / items.length)
      : 0;
    const sslWarn = items.filter((i) => i.ssl_days !== null && i.ssl_days < SSL_WARN_DAYS).length;

    return json({
      ok: true,
      summary: {
        total: items.length,
        up,
        down,
        avg_latency_ms: avgLatency,
        ssl_warn_30d: sslWarn,
      },
      items,
      checked_at: new Date().toISOString(),
    });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
