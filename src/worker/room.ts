const GRAP_A = ["Пройти в спину", "Пройти в правый бок", "Проход в ноги", "Пройти в левый бок"];
const GRAP_D = ["Защита спины", "Защита правого корпуса", "Защита ног", "Защита левого корпуса"];
const SPAR_A = ["Ударить в корпус", "Пробить левый боковой", "Пробить правый боковой", "Пробить апперкот"];
const SPAR_D = ["Защита корпуса", "Защита от левого бокового", "Защита от правого бокового", "Защита от апперкота"];

interface Match {
  id: string; mode: "grap" | "spar";
  a: string; b: string;            // username
  attacker: string;                // кто сейчас атакует
  p: Record<string, number>;       // баллы
  hp: Record<string, number>;      // здоровье
  moves: Record<string, number>;   // выбор в текущем раунде
  endsAt: number;
}

export class FightRoom {
  state: DurableObjectState;
  sockets = new Map<string, WebSocket[]>();   // username -> соединения
  matches = new Map<string, Match>();
  byUser = new Map<string, string>();         // username -> matchId

  constructor(state: DurableObjectState) { this.state = state; }

  send(user: string, msg: unknown) {
    (this.sockets.get(user) || []).forEach(ws => { try { ws.send(JSON.stringify(msg)); } catch {} });
  }
  both(m: Match, msg: unknown) { this.send(m.a, msg); this.send(m.b, msg); }

  async fetch(req: Request) {
    const url = new URL(req.url);

    if (url.pathname === "/invite") {
      const { from, to, mode } = await req.json<any>();
      this.send(to, { t: "invite", from, mode });
      return Response.json({ok:true});
    }

    if (url.pathname === "/bot-start") {
      const { username, mode } = await req.json<any>();
      if (this.byUser.has(username)) return Response.json({error:"Вы уже участвуете в бою"},{status:409});
      const m: Match = { id:crypto.randomUUID(), mode, a:username, b:"vttk_bot", attacker:Math.random()<.5?username:"vttk_bot",
        p:{[username]:0,vttk_bot:0},hp:{[username]:100,vttk_bot:100},moves:{},endsAt:Date.now()+(mode==="grap"?180000:240000), bot:true } as any;
      this.matches.set(m.id,m); this.byUser.set(username,m.id);
      this.send(username,{t:"start",match:this.view(m)});
      return Response.json({ok:true,started:true});
    }

    if (url.pathname === "/start-match") {
      const ch=await req.json<any>();
      if (this.byUser.has(ch.from_user) || this.byUser.has(ch.to_user)) return Response.json({started:false,waiting:true});
      if (!(this.sockets.get(ch.from_user)||[]).length || !(this.sockets.get(ch.to_user)||[]).length)
        return Response.json({started:false,waiting:true});
      const m: Match={id:ch.id,mode:ch.mode,a:ch.from_user,b:ch.to_user,attacker:Math.random()<.5?ch.from_user:ch.to_user,
        p:{[ch.from_user]:0,[ch.to_user]:0},hp:{[ch.from_user]:100,[ch.to_user]:100},moves:{},endsAt:Date.now()+(ch.mode==="grap"?180000:240000)} as any;
      this.matches.set(m.id,m);this.byUser.set(m.a,m.id);this.byUser.set(m.b,m.id);
      this.both(m,{t:"start",match:this.view(m)});
      return Response.json({started:true});
    }

    if (req.headers.get("Upgrade") !== "websocket") return new Response("expected ws", { status: 426 });
    const user = (url.searchParams.get("u") || "").toLowerCase();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    server.accept();
    const list = this.sockets.get(user) || [];
    list.push(server); this.sockets.set(user, list);
    this.broadcastOnline();

    server.addEventListener("message", (ev: MessageEvent) => this.onMessage(user, String(ev.data)));
    server.addEventListener("close", () => {
      this.sockets.set(user, (this.sockets.get(user) || []).filter(s => s !== server));
      this.broadcastOnline();
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcastOnline() {
    const users = [...this.sockets.keys()].filter(u => (this.sockets.get(u) || []).length);
    for (const u of users) this.send(u, { t: "online", users });
  }

  onMessage(user: string, raw: string) {
    let d: any; try { d = JSON.parse(raw); } catch { return; }

    if (d.t === "invite") {        // прямое приглашение, если соперник онлайн
      this.send(d.to, { t: "invite", from: user, mode: d.mode });
    }

    if (d.t === "accept") {        // d.from — кто приглашал
      const m: Match = {
        id: crypto.randomUUID(), mode: d.mode, a: d.from, b: user,
        attacker: Math.random() < 0.5 ? d.from : user,
        p: { [d.from]: 0, [user]: 0 }, hp: { [d.from]: 100, [user]: 100 },
        moves: {}, endsAt: Date.now() + (d.mode === "grap" ? 180000 : 240000)
      };
      this.matches.set(m.id, m);
      this.byUser.set(d.from, m.id); this.byUser.set(user, m.id);
      this.both(m, { t: "start", match: this.view(m) });
    }

    if (d.t === "decline") this.send(d.from, { t: "declined", by: user });

    if (d.t === "move") {
      const m = this.matches.get(this.byUser.get(user) || ""); if (!m) return;
      if (!Number.isInteger(d.i) || d.i < 0 || d.i > 3 || m.moves[user] !== undefined) return;
      m.moves[user] = d.i;
      const other = user === m.a ? m.b : m.a;
      if ((m as any).bot && other === "vttk_bot") {
        const botIndex = Math.floor(Math.random()*4);
        m.moves[other] = botIndex;
        this.resolve(m);
        return;
      }
      if (m.moves[other] === undefined) { this.send(user, { t: "wait" }); return; }
      this.resolve(m);
    }

    if (d.t === "leave") {
      const m = this.matches.get(this.byUser.get(user) || ""); if (!m) return;
      this.finish(m, user === m.a ? m.b : m.a, "соперник вышел");
    }
  }

  resolve(m: Match) {
    const att = m.attacker, def = att === m.a ? m.b : m.a;
    const attackIndex = m.moves[att], defenceIndex = m.moves[def];
    const hit = attackIndex !== defenceIndex; // совпавший номер защиты блокирует соответствующий удар
    const log: string[] = [];
    if (hit) {
      if (m.mode === "grap") { m.p[att] += 2; log.push("Успешная атака: +2 балла"); }
      else {
        m.hp[def] = Math.max(0, m.hp[def] - 15);
        log.push("Удар прошёл: защита выбрана неверно. Здоровье @" + def + " −15%.");
      }
      m.attacker = def;                           // роли чередуются
    } else {
      log.push("Защита угадана: удар заблокирован. Урон 0%.");
      m.attacker = def;                           // защитившийся становится атакующим
    }
    m.moves = {};
    const over = m.mode === "grap"
      ? (m.p[m.a] >= 10 || m.p[m.b] >= 10 || Date.now() > m.endsAt)
      : (m.hp[m.a] <= 0 || m.hp[m.b] <= 0 || Date.now() > m.endsAt);
    if (over) {
      const winner = m.mode === "grap"
        ? (m.p[m.a] >= m.p[m.b] ? m.a : m.b)
        : (m.hp[m.a] >= m.hp[m.b] ? m.a : m.b);
      this.finish(m, winner, "бой завершён");
    } else {
      this.both(m, { t: "round", match: this.view(m), log });
    }
  }

  finish(m: Match, winner: string, reason: string) {
    this.both(m, { t: "end", winner, reason, match: this.view(m) });
    this.matches.delete(m.id);
    this.byUser.delete(m.a); this.byUser.delete(m.b);
  }

  view(m: Match) {
    return {
      id: m.id, mode: m.mode, a: m.a, b: m.b, attacker: m.attacker,
      p: m.p, hp: m.hp, endsAt: m.endsAt,
      attackOptions: m.mode === "grap" ? GRAP_A : SPAR_A,
      defenceOptions: m.mode === "grap" ? GRAP_D : SPAR_D
    };
  }
}
