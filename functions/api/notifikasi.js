import { json, sbGet } from "../_lib";

export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  try {
    const rows = await sbGet(
      `${SUPABASE_URL}/rest/v1/ax_notifikasi?select=*&order=dihantar_at.desc&limit=200`,
      KEY
    );
    return json({ ok: true, items: Array.isArray(rows) ? rows : [] });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
