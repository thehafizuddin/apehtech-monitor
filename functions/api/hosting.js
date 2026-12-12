import { json, sbGet } from "../_lib";

export async function onRequestGet(context) {
  const env = context.env;
  const SUPABASE_URL = env.SUPABASE_URL;
  const KEY = env.SUPABASE_SERVICE_KEY;
  try {
    const [platforms, domains] = await Promise.all([
      sbGet(`${SUPABASE_URL}/rest/v1/ax_platform?select=*&order=dicipta.asc`, KEY),
      sbGet(`${SUPABASE_URL}/rest/v1/ax_domain?select=*`, KEY),
    ]);
    return json({
      ok: true,
      platforms: Array.isArray(platforms) ? platforms : [],
      domains: Array.isArray(domains) ? domains : [],
    });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
}
