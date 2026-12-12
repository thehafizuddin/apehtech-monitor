// Shared helpers for Apehtech Monitor Pages Functions.
// Files prefixed with "_" are not exposed as routes.

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

function headers(key) {
  return { apikey: key, Authorization: "Bearer " + key };
}

export async function sbGet(url, key) {
  const res = await fetch(url, { headers: headers(key) });
  return res.json();
}

// Fetch all rows of a PostgREST query using limit/offset pagination.
export async function sbGetAll(url, key, pageSize = 1000) {
  let rows = [];
  let offset = 0;
  for (;;) {
    const sep = url.includes("?") ? "&" : "?";
    const data = await sbGet(`${url}${sep}limit=${pageSize}&offset=${offset}`, key);
    if (!Array.isArray(data) || data.length === 0) break;
    rows = rows.concat(data);
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
}
