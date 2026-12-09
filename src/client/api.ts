const tg = (window as any).Telegram?.WebApp;
export const initData: string = tg?.initData || "";
export const tgUser = tg?.initDataUnsafe?.user;

export async function api(path: string, body?: unknown) {
  const res = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      "X-Init-Data": initData,
      // работает только если в Worker выставлена переменная ALLOW_DEV=1
      "X-Dev-User": localStorage.getItem("devUser") || ""
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const raw = await res.text();
  let data: any;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    const preview = raw.replace(/\\s+/g, " ").slice(0, 140);
    throw new Error(`API ${path}: сервер вернул не JSON (HTTP ${res.status}). Ответ: ${preview || "пусто"}`);
  }
  if (!res.ok) throw new Error(data?.error || `Ошибка HTTP ${res.status}`);
  return data as any;
}

export function connectWs(username: string, onMsg: (m: any) => void) {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(`${proto}://${location.host}/ws/room?u=${encodeURIComponent(username)}`);
  ws.onmessage = e => onMsg(JSON.parse(e.data));
  return ws;
}

export const money = (n: number) => "$" + Number(n || 0).toLocaleString("ru-RU");
