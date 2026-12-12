import { json, sbGet } from "../_lib";

export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  try {
    const rows = await sbGet(`${SUPABASE_URL}/rest/v1/ax_langganan?select=*&order=tarikh_luput.asc`, KEY);
    const items = (Array.isArray(rows) ? rows : []).map((r) => ({
      ...r,
      luput_dalam_hari: r.tarikh_luput
        ? Math.ceil((new Date(r.tarikh_luput).getTime() - Date.now()) / 864e5)
        : null,
    }));
    return json({ ok: true, items });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
