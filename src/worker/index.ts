import { Env, getUser, isAdmin, tg } from "./auth";
import { SEED } from "./fighters";
export { FightRoom } from "./room";

const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
const bad = (m: string, s = 400) => json({ error: m }, s);
const today = () => new Date().toISOString().slice(0, 10);

const SHOP: Record<string, [string, number][]> = {
  car: [["Приора", 45000], ["Chungan", 70000], ["BMW", 150000], ["Mercedes", 400000]],
  home: [["Квартира", 20000], ["Дом", 45000], ["Особняк", 130000], ["Вилла", 350000]],
  acc: [["Сумка", 20000], ["Очки", 45000], ["Цепь", 90000], ["Часы", 200000]]
};
const QUESTS: [string, string, number][] = [
  ["spar", "Проведи 1 спарринг", 500],
  ["bet", "Сделай ставку на кард", 300],
  ["hall", "Зайди в зал славы", 200],
  ["grap", "Проведи 1 схватку", 500]
];

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    // WebSocket боёв уходит в Durable Object
    if (path.startsWith("/ws/")) {
      const u = await getUser(req, env) ?? { username: url.searchParams.get("u") || "" };
      if (!u.username) return bad("auth", 401);
      const id = env.ROOM.idFromName("global");
      return env.ROOM.get(id).fetch(req);
    }
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);

    // вебхук бота: подтверждение приглашений кнопками
    if (path === "/api/tg/webhook") { await onWebhook(req, env); return json({ ok: true }); }

    const me = await getUser(req, env);
    if (!me) return bad("Юзернейм недостоверный", 401);
    const admin = isAdmin(env, me.username);
    const db = env.DB;
    const body = req.method === "POST" ? await req.json().catch(() => ({})) as any : {};
    const need = (cond: boolean) => { if (!cond) throw new Error("forbidden"); };

    try {
      switch (path) {
        case "/api/state": {
          await db.prepare(
            "INSERT INTO users (username,tg_id) VALUES (?1,?2) ON CONFLICT(username) DO UPDATE SET tg_id=?2"
          ).bind(me.username, me.tgId).run();
          const user = await db.prepare("SELECT * FROM users WHERE username=?").bind(me.username).first();
          const bonus = await dailyBonus(env, user);
          const fighters = (await db.prepare(
            "SELECT f.*, i.type AS inj_type, i.severity AS inj_sev, i.miss AS inj_miss, i.price AS inj_price " +
            "FROM fighters f LEFT JOIN injuries i ON i.fighter_id=f.id ORDER BY f.div, f.rank"
          ).all()).results;
          const bouts = (await db.prepare("SELECT * FROM bouts ORDER BY page, id").all()).results;
          const settings = (await db.prepare("SELECT * FROM settings").all()).results;
          const online = (await db.prepare(
            "SELECT u.username, u.fighter_id, f.name, f.img, f.rep_up, f.rep_down FROM users u " +
            "JOIN fighters f ON f.id=u.fighter_id"
          ).all()).results;
          return json({ me: me.username, admin, user, fighters, bouts, settings, online, bonus,
            quests: await questState(env, me.username) });
        }

        case "/api/seed": {
          need(admin);
          const n = await db.prepare("SELECT COUNT(*) c FROM fighters").first<{ c: number }>();
          if (n.c > 0) return json({ ok: true, skipped: true });
          const stmt = db.prepare(
            "INSERT INTO fighters (name,div,rank,img,record) VALUES (?,?,?,?,?)"
          );
          await db.batch(SEED.map(s => stmt.bind(s.r[0], s.div, s.rank, s.r[2](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/download/), s.r[1](https://en.wikipedia.org/wiki/Cloudflare))));
          return json({ ok: true, added: SEED.length });
        }

        case "/api/fighter/take": {
          const f = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(body.id).first();
          if (!f) return bad("Боец не найден");
          if (f.owner) return bad("Занят");
          const u = await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first();
          if (u?.fighter_id) return bad("Недоступно: боец уже выбран");
          await db.batch([
            db.prepare("UPDATE fighters SET owner=? WHERE id=? AND owner IS NULL").bind(me.username, body.id),
            db.prepare("UPDATE users SET fighter_id=? WHERE username=?").bind(body.id, me.username)
          ]);
          return json({ ok: true });
        }

        case "/api/fighter/release": {
          // пользователь освобождает своего, админ — любого
          const target = body.id && admin
            ? body.id
            : (await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first())?.fighter_id;
          if (!target) return bad("Нет бойца");
          const f = await db.prepare("SELECT owner FROM fighters WHERE id=?").bind(target).first();
          need(admin || f?.owner === me.username);
          await db.batch([
            db.prepare("UPDATE fighters SET owner=NULL, record='0-0-0', balance=10000, status='Проспект', champion=0, boost=NULL WHERE id=?").bind(target),
            db.prepare("UPDATE users SET fighter_id=NULL WHERE fighter_id=?").bind(target),
            db.prepare("DELETE FROM history WHERE fighter_id=?").bind(target),
            db.prepare("DELETE FROM items WHERE fighter_id=?").bind(target)
          ]);
          return json({ ok: true });
        }

        case "/api/fighter/request": {
          await db.prepare("INSERT INTO notifications (text) VALUES (?)")
            .bind(`Пользователь @${me.username} хочет выбрать другого бойца по имени "${body.name}"`).run();
          return json({ ok: true });
        }

        case "/api/admin/fighter/add": {
          need(admin);
          await db.prepare("INSERT INTO fighters (name,div,rank,img,record,unranked) VALUES (?,?,999,?,?,1)")
            .bind(body.name, body.div, body.img || "", body.record || "0-0-0").run();
          return json({ ok: true });
        }

        case "/api/admin/fighter/update": {
          need(admin);
          const fields = ["record", "status", "champion", "popularity", "strike", "defence", "grap", "stam", "rank", "balance"]
            .filter(k => body[k] !== undefined);
          if (!fields.length) return bad("Нет полей");
          await db.prepare(
            `UPDATE fighters SET ${fields.map((k, i) => `${k}=?${i + 1}`).join(",")} WHERE id=?${fields.length + 1}`
          ).bind(...fields.map(k => body[k]), body.id).run();
          return json({ ok: true });
        }

        case "/api/bout/add": {
          need(admin);
          await db.prepare(
            "INSERT INTO bouts (page,tournament,a_id,b_id,importance,is_title,odds_a,odds_b) VALUES (?,?,?,?,?,?,?,?)"
          ).bind(body.page || 0, body.tournament || "", body.a, body.b, body.importance || "Прелим",
                 body.title ? 1 : 0, body.oddsA || 1.8, body.oddsB || 2.0).run();
          return json({ ok: true });
        }

        case "/api/bout/delete": { need(admin); await db.prepare("DELETE FROM bouts WHERE id=?").bind(body.id).run(); return json({ ok: true }); }
        case "/api/bout/clear":  { need(admin); await db.prepare("DELETE FROM bouts WHERE page=?").bind(body.page || 0).run(); return json({ ok: true }); }

        case "/api/bout/result": {
          need(admin);
          const b = await db.prepare("SELECT * FROM bouts WHERE id=?").bind(body.id).first<any>();
          if (!b) return bad("Бой не найден");
          const loserId = body.winner === b.a_id ? b.b_id : b.a_id;
          const W = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(body.winner).first<any>();
          const L = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(loserId).first<any>();
          const inc = (rec: string, idx: number) => {
            const p = rec.split("-").map(Number); p[idx]++; return p.join("-");
          };
          const ops = [
            db.prepare("UPDATE bouts SET winner_id=?,method=?,round=?,time=? WHERE id=?")
              .bind(body.winner, body.method, body.round, body.time, body.id),
            db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(W.record, 0), W.id),
            db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(L.record, 1), L.id),
            db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,1,?,?,?)")
              .bind(W.id, L.name, body.method, body.round, body.time),
            db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,0,?,?,?)")
              .bind(L.id, W.name, body.method, body.round, body.time)
          ];
          // расчёт ставок
          const bets = (await db.prepare("SELECT * FROM bets WHERE bout_id=? AND settled=0").bind(body.id).all()).results as any[];
          for (const bet of bets) {
            const won = bet.pick_id === body.winner;
            ops.push(db.prepare("UPDATE bets SET settled=1, won=? WHERE id=?").bind(won ? 1 : 0, bet.id));
            if (won) ops.push(db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?")
              .bind(Math.round(bet.amount * bet.odds), bet.fighter_id));
          }
          await db.batch(ops);
          return json({ ok: true });
        }

        case "/api/bet": {
          const open = await db.prepare("SELECT value FROM settings WHERE key='bets_open'").first<any>();
          if (open?.value !== "1") return bad("Ставки закрыты");
          const u = await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first<any>();
          const f = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(u.fighter_id).first<any>();
          const b = await db.prepare("SELECT * FROM bouts WHERE id=?").bind(body.boutId).first<any>();
          if (!f || !b) return bad("Недоступно");
          if (b.a_id === f.id || b.b_id === f.id) return bad("Нельзя ставить на себя");
          const amount = Math.floor(Number(body.amount));
          if (!(amount > 0) || amount > f.balance) return bad("Недоступно");
          const odds = body.pick === b.a_id ? b.odds_a : b.odds_b;
          await db.batch([
            db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(amount, f.id),
            db.prepare("INSERT INTO bets (username,fighter_id,bout_id,pick_id,amount,odds) VALUES (?,?,?,?,?,?)")
              .bind(me.username, f.id, b.id, body.pick, amount, odds)
          ]);
          await markQuest(env, me.username, "bet");
          return json({ ok: true });
        }

        case "/api/bets/mine": {
          const r = await db.prepare(
            "SELECT b.*, f.name AS pick_name FROM bets b JOIN fighters f ON f.id=b.pick_id WHERE b.username=? ORDER BY b.id DESC"
          ).bind(me.username).all();
          return json(r.results);
        }

        case "/api/shop/buy": {
          const list = SHOP[body.kind]; if (!list) return bad("Нет категории");
          const item = list.find(i => i[0] === body.name); if (!item) return bad("Нет товара");
          const f = await myFighter(env, me.username);
          if (f.balance < item[1](https://en.wikipedia.org/wiki/Cloudflare)) return bad("Недостаточно средств");
          await db.batch([
            db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(item[1](https://en.wikipedia.org/wiki/Cloudflare), f.id),
            db.prepare("INSERT INTO items (fighter_id,kind,name,price) VALUES (?,?,?,?)").bind(f.id, body.kind, item[0], item[1](https://en.wikipedia.org/wiki/Cloudflare))
          ]);
          return json({ ok: true });
        }

        case "/api/shop/items": {
          const f = await myFighter(env, me.username);
          return json((await db.prepare("SELECT * FROM items WHERE fighter_id=?").bind(f.id).all()).results);
        }

        case "/api/shop/scrap": {   // слить в государство: половина цены
          const f = await myFighter(env, me.username);
          const it = await db.prepare("SELECT * FROM items WHERE id=? AND fighter_id=?").bind(body.itemId, f.id).first<any>();
          if (!it) return bad("Нет предмета");
          await db.batch([
            db.prepare("DELETE FROM items WHERE id=?").bind(it.id),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.floor(it.price / 2), f.id)
          ]);
          return json({ ok: true, got: Math.floor(it.price / 2) });
        }

        case "/api/shop/sell": {    // продажа другому: продавцу 90%, 10% государству
          const f = await myFighter(env, me.username);
          const it = await db.prepare("SELECT * FROM items WHERE id=? AND fighter_id=?").bind(body.itemId, f.id).first<any>();
          const buyer = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(body.buyerId).first<any>();
          if (!it || !buyer?.owner) return bad("Недоступно");
          if (buyer.balance < it.price) return bad("У покупателя недостаточно средств");
          await db.batch([
            db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(it.price, buyer.id),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.round(it.price * 0.9), f.id),
            db.prepare("UPDATE items SET fighter_id=? WHERE id=?").bind(buyer.id, it.id)
          ]);
          return json({ ok: true });
        }

        case "/api/history": {
          const r = await db.prepare("SELECT * FROM history WHERE fighter_id=? ORDER BY id DESC").bind(body.id).all();
          return json(r.results);
        }

        case "/api/quests/claim": {
          const q = await db.prepare("SELECT * FROM quests WHERE username=? AND day=? AND key=?")
            .bind(me.username, today(), body.key).first<any>();
          if (!q?.done || q.claimed) return bad("Недоступно");
          const reward = QUESTS.find(x => x[0] === body.key)![2](https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/download/);
          const f = await myFighter(env, me.username);
          await db.batch([
            db.prepare("UPDATE quests SET claimed=1 WHERE username=? AND day=? AND key=?").bind(me.username, today(), body.key),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(reward, f.id)
          ]);
          return json({ ok: true, reward });
        }

        case "/api/hall": return json((await db.prepare("SELECT * FROM hall ORDER BY id DESC").all()).results);
        case "/api/hall/add": {
          need(admin);
          await db.prepare("INSERT INTO hall (username,dossier) VALUES (?,?)").bind(body.username, body.dossier).run();
          return json({ ok: true });
        }

        case "/api/admin/bonus": {
          need(admin);
          await db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.floor(body.amount), body.id).run();
          return json({ ok: true });
        }

        case "/api/admin/injury": {
          need(admin);
          const map: Record<string, [number, number]> = { light: [1, 20000], medium: [2, 25000], heavy: [3, 50000] };
          const [miss, price] = map[body.severity] || map.light;
          await db.prepare(
            "INSERT INTO injuries (fighter_id,type,severity,miss,price) VALUES (?,?,?,?,?) " +
            "ON CONFLICT(fighter_id) DO UPDATE SET type=excluded.type,severity=excluded.severity,miss=excluded.miss,price=excluded.price"
          ).bind(body.id, body.type, body.severity, miss, price).run();
          return json({ ok: true });
        }

        case "/api/injury/heal": {
          const f = await myFighter(env, me.username);
          const target = admin && body.id ? body.id : f.id;
          const inj = await db.prepare("SELECT * FROM injuries WHERE fighter_id=?").bind(target).first<any>();
          if (!inj) return bad("Нет травмы");
          if (!admin) {
            if (f.balance < inj.price) return bad("Недоступно: недостаточно средств");
            await db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(inj.price, f.id).run();
          }
          await db.prepare("DELETE FROM injuries WHERE fighter_id=?").bind(target).run();
          return json({ ok: true });
        }

        case "/api/admin/settings": {
          need(admin);
          await db.prepare("UPDATE settings SET value=? WHERE key=?").bind(body.value, body.key).run();
          return json({ ok: true });
        }

        case "/api/notifications": {
          need(admin);
          return json((await db.prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT 50").all()).results);
        }

        case "/api/invite": {       // приглашение на схватку или спарринг
          const target = await db.prepare("SELECT u.username, u.tg_id FROM users u WHERE u.username=?")
            .bind(String(body.to).toLowerCase()).first<any>();
          if (!target) return bad("Пользователь не найден");
          const mode = body.mode === "spar" ? "спарринг" : "схватку";
          if (target.tg_id) await tg(env, "sendMessage", {
            chat_id: target.tg_id,
            text: `@${me.username} приглашает вас на ${mode}`
          });
          const id = env.ROOM.idFromName("global");
          await env.ROOM.get(id).fetch("https://do/invite", {
            method: "POST",
            body: JSON.stringify({ from: me.username, to: target.username, mode: body.mode })
          });
          return json({ ok: true });
        }

        case "/api/fight/done": {   // итог боя пришёл из Durable Object через клиента
          await markQuest(env, me.username, body.mode === "spar" ? "spar" : "grap");
          if (body.opponentFighterId && body.rate) {
            const col = body.rate === "up" ? "rep_up" : "rep_down";
            await db.prepare(`UPDATE fighters SET ${col}=${col}+1 WHERE id=?`).bind(body.opponentFighterId).run();
          }
          return json({ ok: true });
        }

        case "/api/quest/visit": { await markQuest(env, me.username, body.key); return json({ ok: true }); }
      }
      return bad("Not found", 404);
    } catch (e: any) {
      return bad(e.message === "forbidden" ? "Недоступно" : String(e.message), e.message === "forbidden" ? 403 : 500);
    }
  }
};

async function myFighter(env: Env, username: string) {
  const u = await env.DB.prepare("SELECT fighter_id FROM users WHERE username=?").bind(username).first<any>();
  const f = await env.DB.prepare("SELECT * FROM fighters WHERE id=?").bind(u?.fighter_id).first<any>();
  if (!f) throw new Error("Боец не выбран");
  return f;
}

async function markQuest(env: Env, username: string, key: string) {
  await env.DB.prepare(
    "INSERT INTO quests (username,day,key,done) VALUES (?,?,?,1) " +
    "ON CONFLICT(username,day,key) DO UPDATE SET done=1"
  ).bind(username, today(), key).run();
}

async function questState(env: Env, username: string) {
  const rows = (await env.DB.prepare("SELECT * FROM quests WHERE username=? AND day=?")
    .bind(username, today()).all()).results as any[];
  return QUESTS.map(([key, title, reward]) => {
    const r = rows.find(x => x.key === key);
    return { key, title, reward, done: !!r?.done, claimed: !!r?.claimed };
  });
}

async function dailyBonus(env: Env, user: any) {
  const d = today();
  if (!user || user.last_login === d || !user.fighter_id) return null;
  const prev = user.last_login ? (Date.parse(d) - Date.parse(user.last_login)) / 86400000 : 99;
  const streak = prev === 1 ? user.streak + 1 : 1;
  const f = await env.DB.prepare("SELECT rep_up,rep_down FROM fighters WHERE id=?").bind(user.fighter_id).first<any>();
  const rep = f.rep_up > f.rep_down ? 100 : f.rep_down > f.rep_up ? -100 : 0;
  const amount = (streak >= 7 ? 1500 : 500) + rep;
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET last_login=?, streak=? WHERE username=?").bind(d, streak, user.username),
    env.DB.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(amount, user.fighter_id)
  ]);
  return { amount, streak };
}

async function onWebhook(req: Request, env: Env) {
  const upd = await req.json<any>().catch(() => null);
  const text = upd?.message?.text || "";
  const chat = upd?.message?.chat?.id;
  if (chat && text.startsWith("/start")) {
    await tg(env, "sendMessage", {
      chat_id: chat,
      text: "Добро пожаловать в VTTK KOMBAT. Откройте приложение кнопкой меню."
    });
  }
}
