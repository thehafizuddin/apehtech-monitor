import { sbGet } from "./_lib";

// Run a full check of all monitored sites and write results to ax_checks.
// SSL expiry is carried forward from the latest known value (TLS inspection is
// not available in Workers); a separate process may refresh it independently.
export async function runCheck(env) {
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  const base = `${SUPABASE_URL}/rest/v1`;
  const H = { apikey: KEY, Authorization: "Bearer " + KEY, "content-type": "application/json" };

  // 1. Site list from recent checks (distinct site_no) + last known ssl_expiry
  const recent = await sbGet(
    `${base}/ax_checks?select=site_no,site_name,url,ssl_expiry&order=checked_at.desc&limit=1000`,
    KEY
  );
  const siteMap = {};
  (Array.isArray(recent) ? recent : []).forEach((r) => {
    if (!siteMap[r.site_no]) {
      siteMap[r.site_no] = {
        site_no: r.site_no,
        site_name: r.site_name,
        url: r.url,
        ssl_expiry: r.ssl_expiry,
      };
    }
  });
  const sites = Object.values(siteMap);

  // 2. Check each site (bounded concurrency)
  const results = new Array(sites.length);
  const CONCURRENCY = 8;
  let cursor = 0;
  async function worker() {
    for (;;) {
      const i = cursor++;
      if (i >= sites.length) return;
      const s = sites[i];
      const start = Date.now();
      let status = null;
      let ok = false;
      try {
        const res = await fetch(s.url, {
          method: "GET",
          redirect: "follow",
          headers: { "user-agent": "ApehtechMonitor/1.0" },
        });
        status = res.status;
        ok = status >= 200 && status < 400;
        await res.arrayBuffer().catch(() => {});
      } catch (e) {
        ok = false;
        status = null;
      }
      results[i] = {
        site_no: s.site_no,
        site_name: s.site_name,
        url: s.url,
        status,
        latency_ms: Date.now() - start,
        ok,
        ssl_expiry: s.ssl_expiry,
        checked_at: new Date().toISOString(),
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sites.length) }, worker));

  // 3. Write checks
  if (results.length) {
    await fetch(`${base}/ax_checks`, {
      method: "POST",
      headers: { ...H, Prefer: "return=minimal" },
      body: JSON.stringify(results.filter(Boolean)),
    });
  }

  // 4. Telegram alerts for sustained outages (>=3 consecutive failures), dedup via ax_alerts
  await telegramAlerts(env, base, KEY, H, results.filter(Boolean));

  return results.filter(Boolean);
}

async function telegramAlerts(env, base, KEY, H, results) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  for (const r of results) {
    const site = r.site_no;
    // last 3 checks for this site (including the one we just wrote)
    const last = await sbGet(
      `${base}/ax_checks?select=ok&site_no=eq.${site}&order=checked_at.desc&limit=3`,
      KEY
    );
    const three = Array.isArray(last) ? last : [];
    const failing = three.length === 3 && three.every((c) => c.ok === false);

    if (failing) {
      // already alerted (state still down)?
      const existing = await sbGet(
        `${base}/ax_alerts?select=site_no,state&site_no=eq.${site}&state=eq.down`,
        KEY
      );
      if (Array.isArray(existing) && existing.length > 0) continue;
      await sendTelegram(token, chatId, `⚠ ${r.site_name} GAGAL\n${r.url}\nStatus: ${r.status ?? "tiada jawapan"}\n3 semakan berturut gagal.`);
      await fetch(`${base}/ax_alerts`, {
        method: "POST",
        headers: { ...H, Prefer: "return=minimal" },
        body: JSON.stringify({ site_no: site, site_name: r.site_name, url: r.url, state: "down", alerted_at: new Date().toISOString() }),
      });
    } else if (r.ok) {
      // resolve any open alert for this site
      const existing = await sbGet(
        `${base}/ax_alerts?select=site_no,state&site_no=eq.${site}&state=eq.down`,
        KEY
      );
      if (Array.isArray(existing) && existing.length > 0) {
        await fetch(`${base}/ax_alerts?site_no=eq.${site}&state=eq.down`, {
          method: "PATCH",
          headers: { ...H, Prefer: "return=minimal" },
          body: JSON.stringify({ state: "up", resolved_at: new Date().toISOString() }),
        });
      }
    }
  }
}

async function sendTelegram(token, chatId, text) {
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch (e) {
    // ignore telegram delivery errors
  }
}
