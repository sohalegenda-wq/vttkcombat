export interface Env {
  DB: D1Database;
  ROOM: DurableObjectNamespace;
  ASSETS: Fetcher;
  ADMINS: string;
  AI: Ai;
  MUSIC: R2Bucket;
  BOT_TOKEN: string;
  ALLOW_DEV?: string;
}

async function hmac(key: ArrayBuffer | Uint8Array, msg: string) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
const hex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, "0")).join("");

/** Возвращает { username, tgId } или null, если подпись неверна */
export async function verifyInitData(initData: string, botToken: string) {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const check = [...p.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const sign = await hmac(secret, check);
  if (hex(sign) !== hash) return null;
  const authDate = Number(p.get("auth_date") || 0);
  if (Date.now() / 1000 - authDate > 86400) return null;   // данные старше суток
  const user = JSON.parse(p.get("user") || "{}");
  if (!user.username) return null;
  return { username: String(user.username).toLowerCase(), tgId: String(user.id) };
}

export async function getUser(req: Request, env: Env) {
  const initData = req.headers.get("X-Init-Data") || "";
  if (initData) return verifyInitData(initData, env.BOT_TOKEN);
  // Локальная разработка без Telegram: включается только при ALLOW_DEV=1
  if (env.ALLOW_DEV === "1") {
    const dev = req.headers.get("X-Dev-User");
    if (dev) return { username: dev.toLowerCase(), tgId: "0" };
  }
  return null;
}

export const isAdmin = (env: Env, username: string) =>
  env.ADMINS.split(",").map(s => s.trim().toLowerCase()).includes(username);

export async function tg(env: Env, method: string, body: unknown) {
  if (!env.BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  }).catch(() => {});
}
