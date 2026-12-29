// GC-7 cross-NAT — Cloudflare Worker: /turn-credentials
// Menyimpan TURN_KEY_ID + TURN_KEY_SECRET sebagai secret binding,
// dan mengembalikan iceServers ke klien (frontend TIDAK pernah pegang secret).
// Deploy: dashboard Cloudflare -> Workers -> Create -> paste kode ini.
// Secrets: Settings -> Variables and Secrets -> Add (TURN_KEY_ID, TURN_KEY_SECRET).

const ALLOWED_ORIGINS = [
  "https://ahabha02-prog.github.io"
];

async function generateIceServers(env) {
  const res = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.TURN_KEY_SECRET}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ttl: 86400 })
    }
  );
  if (!res.ok) {
    return { status: res.status, body: await res.text() };
  }
  return { status: 200, body: await res.text() };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (url.pathname === "/turn-credentials" && request.method === "POST") {
      if (origin && !ALLOWED_ORIGINS.includes(origin)) {
        return new Response("Forbidden origin", { status: 403 });
      }
      const { status, body } = await generateIceServers(env);
      return new Response(body, {
        status,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": origin || "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin || "*",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type"
        }
      });
    }

    return new Response("Not found", { status: 404 });
  }
};
