import { json, sbGet } from "../_lib";

export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  try {
    const companies = await sbGet(`${SUPABASE_URL}/rest/v1/ax_syarikat?select=id,nama,warna&order=nama.asc`, KEY);
    return json({ ok: true, companies: Array.isArray(companies) ? companies : [] });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
