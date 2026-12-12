import { json, sbGet } from "../_lib";
import { runCheck } from "../_check";

// GET /api/cron -> senarai job cron (dari jadual ax_cron_job)
// POST /api/cron -> jalankan semakan manual (dengan kunci CRON_SYNC_KEY)
export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  try {
    const rows = await sbGet(`${SUPABASE_URL}/rest/v1/ax_cron_job?select=*&order=name.asc`, KEY);
    return json({ ok: true, items: Array.isArray(rows) ? rows : [] });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}

export async function onRequestPost(context) {
  const env = context.env;
  const key = context.request.headers.get("x-cron-key") || context.request.headers.get("x-sync-key") || "";
  const expected = env.CRON_SYNC_KEY;
  if (!expected || key !== expected) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  try {
    const res = await runCheck(env);
    return json({ ok: true, checked: res.length });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
