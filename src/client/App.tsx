import React, { useEffect, useState } from "react";
import { api, connectWs, money, tgUser } from "./api";
import Fight from "./Fight";

const DIV: Record<string, string> = { light: "Лёгкий вес", middle: "Средний вес", heavy: "Тяжёлый вес" };
const SHOP: Record<string, [string, number][]> = {
  car: [["Приора", 45000], ["Chungan", 70000], ["BMW", 150000], ["Mercedes", 400000]],
  home: [["Квартира", 20000], ["Дом", 45000], ["Особняк", 130000], ["Вилла", 350000]],
  acc: [["Сумка", 20000], ["Очки", 45000], ["Цепь", 90000], ["Часы", 200000]]
};

export default function App() {
  const [st, setSt] = useState<any>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState("profile");
  const [div, setDiv] = useState("light");
  const [sheet, setSheet] = useState<React.ReactNode>(null);
  const [ws, setWs] = useState<any>(null);
  const [online, setOnline] = useState<string[]>([]);
  const [invite, setInvite] = useState<any>(null);
  const [match, setMatch] = useState<any>(null);

  const load = () => api("/state").then(s => {
    setSt(s);
    if (s.bonus) setSheet(
      <>
        <h3>Ежедневный бонус: {money(s.bonus.amount)}</h3>
        <p className="mut">Ваша серия входов: {s.bonus.streak} дн.
          {s.bonus.streak >= 7 ? " Максимальная серия!" : " Завтра бонус будет больше!"}</p>
        <button className="btn" onClick={() => setSheet(null)}>Забрать</button>
      </>
    );
  }).catch(e => setErr(e.message));

  useEffect(() => { load(); }, []);

  // WebSocket подключаем, когда знаем username
  useEffect(() => {
    if (!st?.me || ws) return;
    const socket: any = connectWs(st.me, (msg) => {
      if (msg.t === "online") setOnline(msg.users);
      if (msg.t === "invite") setInvite(msg);
      if (msg.t === "start") { setMatch(msg.match); setInvite(null); }
      socket.handlers.forEach((h: any) => h(msg));
    });
    socket.handlers = [];
    setWs(socket);
  }, [st?.me]);

  const call = (p: string, b?: any) => api(p, b || {}).then(r => { load(); setSheet(null); return r; })
    .catch(e => setSheet(<><h3>{e.message}</h3><button className="btn" onClick={() => setSheet(null)}>Ок</button></>));

  if (err) return <div className="wrap"><div className="card"><h3>Вход невозможен</h3><p className="mut">{err}</p>
    <p className="mut">Откройте приложение из Telegram или задайте devUser в localStorage для локальной разработки.</p></div></div>;
  if (!st) return <div className="wrap"><p className="mut" style={{ padding: 24 }}>Загрузка…</p></div>;

  const my = st.fighters.find((f: any) => f.id === st.user?.fighter_id);
  const byId = (id: number) => st.fighters.find((f: any) => f.id === id);
  const inCard = my && st.bouts.some((b: any) => b.page === 0 && !b.winner_id && (b.a_id === my.id || b.b_id === my.id));

  const Stat = ({ n, v }: any) => (
    <div style={{ margin: "6px 0" }}>
      <div className="mut" style={{ display: "flex", justifyContent: "space-between" }}><span>{n}</span><b>{v}</b></div>
      <div className="bar"><i style={{ width: v + "%" }} /></div>
    </div>
  );

  // ---------- экран выбора бойца ----------
  if (!my) return (
    <>
      <Header st={st} my={null} />
      <div className="wrap">
        <div className="card"><h2>Выбрать бойца</h2>
          <p className="mut">Выбор окончательный. Сменить можно только через «Освободить бойца».</p></div>
        <div className="sub">{Object.keys(DIV).map(k =>
          <button key={k} className={div === k ? "on" : ""} onClick={() => setDiv(k)}>{DIV[k]}</button>)}</div>
        <div className="grid">
          {st.fighters.filter((f: any) => f.div === div).map((f: any) => (
            <div className="f" key={f.id} onClick={() => setSheet(
              <>
                <h3>{f.name}</h3>
                <img src={f.img} alt={f.name} style={{ width: "100%", borderRadius: 12, maxHeight: 220, objectFit: "cover", objectPosition: "top" }} />
                <p className="mut">{DIV[f.div]} · #{f.rank} · {f.record}</p>
                {f.owner ? <p className="mut">Занят: @{f.owner}</p>
                  : <button className="btn" onClick={() => call("/fighter/take", { id: f.id })}>Выбрать</button>}
              </>
            )}>
              <span className={"tag" + (f.owner ? " busy" : "")}>{f.owner ? "занят" : "свободно"}</span>
              <img src={f.img} alt={f.name} loading="lazy" />
              <b>{f.name}</b><span>{f.record} · #{f.rank}</span>
            </div>
          ))}
        </div>
        <button className="btn sec" onClick={() => setSheet(
          <>
            <h3>Выбрать другого</h3>
            <label>Введите имя бойца</label>
            <input id="other" />
            <button className="btn" onClick={() => call("/fighter/request",
              { name: (document.getElementById("other") as HTMLInputElement).value })}>Отправить админу</button>
          </>
        )}>Выбрать другого</button>
      </div>
      {sheet && <Sheet onClose={() => setSheet(null)}>{sheet}</Sheet>}
    </>
  );

  // ---------- вкладки ----------
  const screens: Record<string, React.ReactNode> = {
    profile: (
      <>
        <div className="card">
          <div style={{ display: "flex", gap: 12 }}>
            <img src={my.img} alt={my.name} style={{ width: 92, height: 110, borderRadius: 14, objectFit: "cover", objectPosition: "top" }} />
            <div>
              <h2 style={{ fontSize: 20 }}>{my.name}</h2>
              <div className="mut">@{my.owner} · {DIV[my.div]}</div>
              <div style={{ marginTop: 6 }}>
                <span className="pill">{my.record}</span>
                <span className="pill">{my.champion ? "Чемпион" : "#" + my.rank}</span>
                <span className="pill">{my.status}</span>
              </div>
            </div>
          </div>
          <Stat n="Удар" v={my.strike} /><Stat n="Защита" v={my.defence} />
          <Stat n="Борьба" v={my.grap} /><Stat n="Выносливость" v={my.stam} />
          <p className="mut">Репутация: {my.rep_up}👍 / {my.rep_down}👎 · Серия входов: {st.user.streak} дн.</p>
          {my.inj_type && <p className="bd">Травмирован: {my.inj_type} · {my.inj_sev} · пропуск {my.inj_miss} кард(ов)</p>}
          <p className={inCard ? "ok" : "mut"}>{inCard ? "Дерётся в следующем карде" : "Боя нет"}</p>
          <div style={{ marginTop: 8 }}>
            <div className="mut">Популярность: {my.popularity} подписчиков</div>
            <div className="bar"><i style={{ width: Math.min(100, my.popularity / 100) + "%" }} /></div>
          </div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setTab("training")}>Тренировка</button>
          <button className="btn sec" onClick={() => setSheet(<ShopSheet my={my} call={call} />)}>Потратить деньги</button>
          <button className="btn sec" onClick={() => api("/shop/items").then(items =>
            setSheet(<ItemsSheet items={items} st={st} call={call} />))}>Мои вещи</button>
        </div>
        <div className="row">
          <button className="btn sec" onClick={() => api("/history", { id: my.id }).then(h =>
            setSheet(<>
              <h3>История боёв</h3>
              {h.length ? <table><tbody>{h.map((x: any) =>
                <tr key={x.id}>
                  <td>{x.opponent}</td>
                  <td className={x.win === 1 ? "ok" : x.win === 0 ? "bd" : "mut"}>
                    {x.win === 1 ? "Победа" : x.win === 0 ? "Поражение" : "Ничья"}
                  </td>
                  <td>{x.method}</td><td>{x.round}R {x.time}</td>
                  {st.admin && <td><button className="btn gray" onClick={() => call("/admin/history/delete", { id: x.id })}>Удалить</button></td>}
                </tr>)}</tbody></table> : <p className="mut">Пусто</p>}
              {st.admin && <button className="btn" onClick={() => setSheet(
                <>
                  <h3>Добавить бой в историю</h3>
                  <label>Соперник</label><input id="histOpponent" placeholder="Имя бойца" />
                  <label>Итог</label><select id="histResult"><option>Победа</option><option>Поражение</option><option>Ничья</option></select>
                  <label>Способ</label><select id="histMethod">{["TKO","KO","SUB","DEC","SQ","DRAW"].map(x => <option key={x}>{x}</option>)}</select>
                  <label>Раунд</label><input id="histRound" placeholder="3" />
                  <label>Время</label><input id="histTime" placeholder="2:34" />
                  <button className="btn" onClick={() => call("/admin/history/add", {
                    id: my.id,
                    opponent: (document.getElementById("histOpponent") as HTMLInputElement).value,
                    result: (document.getElementById("histResult") as HTMLSelectElement).value,
                    method: (document.getElementById("histMethod") as HTMLSelectElement).value,
                    round: (document.getElementById("histRound") as HTMLInputElement).value,
                    time: (document.getElementById("histTime") as HTMLInputElement).value
                  })}>Обновить</button>
                </>
              )}>Изменить историю боёв</button>}
            </>))}>История боёв</button>
        </div>
        <button className="btn red" onClick={() => setSheet(
          <><h3>Освободить бойца? Рекорд и баланс обнулятся.</h3>
            <div className="row"><button className="btn" onClick={() => call("/fighter/release")}>Принять</button>
              <button className="btn gray" onClick={() => setSheet(null)}>Отклонить</button></div></>
        )}>Освободить бойца</button>
      </>
    ),

    training: <TrainingTab my={my} st={st} load={load} />,
    roster: (
      <>
        <div className="sub">{Object.keys(DIV).map(k =>
          <button key={k} className={div === k ? "on" : ""} onClick={() => setDiv(k)}>{DIV[k]}</button>)}</div>
        <div className="card"><h3>Чемпион</h3>
          {st.fighters.filter((f: any) => f.div === div && f.champion).map((f: any) =>
            <div className="li" key={f.id}><img src={f.img} /><div className="g"><b>{f.name}</b>
              <span className="mut">{f.record}</span></div><b>Ч</b></div>)}
          {!st.fighters.some((f: any) => f.div === div && f.champion) && <p className="mut">Пусто</p>}
        </div>
        <div className="card"><h3>Рейтинг</h3>
          {st.fighters.filter((f: any) => f.div === div && !f.champion && !f.unranked).map((f: any) =>
            <div className="li" key={f.id}><img src={f.img} />
              <div className="g"><b>{f.name} {f.inj_type ? "🚑" : ""}</b>
                <span className="mut">{f.record}{f.owner ? " · @" + f.owner : ""}</span></div><b>{f.rank}</b></div>)}
        </div>
        {st.fighters.some((f: any) => f.div === div && f.unranked) &&
          <div className="card"><h3>Вне рейтинга</h3>
            {st.fighters.filter((f: any) => f.div === div && f.unranked).map((f: any) =>
              <div className="li" key={f.id}><img src={f.img} /><div className="g"><b>{f.name}</b>
                <span className="mut">{f.record}</span></div></div>)}</div>}
      </>
    ),

    card: <CardTab st={st} call={call} setSheet={setSheet} byId={byId} />,

    fighters: (
      <div className="card">
        <h3>Бойцы</h3>
        {st.online.map((o: any) => (
          <div className="li" key={o.username}>
            <img src={o.img} />
            <div className="g"><b>@{o.username} {o.rep_up >= o.rep_down ? "👍" : "👎"}</b>
              <span className="mut">{o.name} · {online.includes(o.username) ? "в сети" : "не в сети"}</span></div>
            {o.username !== st.me &&
              <button className="btn sec" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
                onClick={() => setSheet(
                  <>
                    <h3>@{o.username}</h3>
                    <button className="btn" onClick={() => call("/invite", { to: o.username, mode: "grap" })}>Предложить схватку</button>
                    <button className="btn sec" onClick={() => call("/invite", { to: o.username, mode: "spar" })}>Предложить спарринг</button>
                  </>
                )}>Вызвать</button>}
          </div>
        ))}
      </div>
    ),

    more: <MoreTab st={st} call={call} setSheet={setSheet} />
  };

  return (
    <>
      <Header st={st} my={my} />
      <div className="wrap">{screens[tab]}</div>
      <nav>
        {[["profile", "Профиль"], ["roster", "Ростер"], ["card", "Кард"], ["training", "Тренировка"], ["fighters", "Бойцы"], ["more", "Ещё"]]
          .map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </nav>

      {invite && (
        <Sheet onClose={() => setInvite(null)}>
          <h3>@{invite.from} приглашает вас на {invite.mode === "spar" ? "спарринг" : "схватку"}</h3>
          <div className="row">
            <button className="btn" onClick={() => ws.send(JSON.stringify({ t: "accept", from: invite.from, mode: invite.mode }))}>Принять</button>
            <button className="btn gray" onClick={() => { ws.send(JSON.stringify({ t: "decline", from: invite.from })); setInvite(null); }}>Отказать</button>
          </div>
        </Sheet>
      )}

      {match && <Fight ws={ws} match={match} me={st.me}
        onEnd={(rate: string | null) => {
          const oppName = match.a === st.me ? match.b : match.a;
          const oppFighter = st.online.find((o: any) => o.username === oppName);
          api("/fight/done", { mode: match.mode, rate, opponentFighterId: oppFighter?.fighter_id });
          setMatch(null); load();
        }} />}

      {sheet && <Sheet onClose={() => setSheet(null)}>{sheet}</Sheet>}
    </>
  );
}

const Header = ({ st, my }: any) => (
  <header><div className="in">
    <div className="logo">VTTK <i>KOMBAT</i></div>
    <div className="bal">{my ? money(my.balance) : "@" + (st?.me || tgUser?.username || "гость")}</div>
  </div></header>
);

const Sheet = ({ children, onClose }: any) => (
  <div className="ov" onClick={e => { if ((e.target as HTMLElement).className === "ov") onClose(); }}>
    <div className="sheet">{children}<button className="btn gray" onClick={onClose}>Закрыть</button></div>
  </div>
);

function TrainingTab({ my, st, load }: any) {
  const [data,setData] = useState<any>(null);
  const [skill,setSkill] = useState<string>("");
  const [phase,setPhase] = useState<"idle"|"target"|"tap"|"done">("idle");
  const [round,setRound] = useState(0);
  const [hits,setHits] = useState(0);
  const [misses,setMisses] = useState(0);
  const [progress,setProgress] = useState(0);
  const [seconds,setSeconds] = useState(0);
  const [message,setMessage] = useState("");
  const [target,setTarget] = useState(0);

  const refresh = () => api("/training/state").then(setData).catch(e=>setMessage(e.message));
  useEffect(()=>{refresh();},[]);
  useEffect(()=>{
    if(phase!=="tap" || !seconds) return;
    const t=setInterval(()=>setSeconds(v=>Math.max(0,v-1)),1000);
    return ()=>clearInterval(t);
  },[phase,seconds>0]);
  useEffect(()=>{
    if(phase==="tap" && seconds===0 && (skill==="grap" || skill==="stam")) finish(false);
  },[seconds,phase]);
  const start = async (s:string) => {
    try {
      const r=await api("/training/start",{skill:s});
      setSkill(s);setRound(0);setHits(0);setMisses(0);setProgress(0);setMessage("");
      if(s==="strike"){setPhase("target");setTarget(Date.now());}
      else {setPhase("tap");setSeconds(s==="grap"?120:150);}
    } catch(e:any){setMessage(e.message);}
  };
  const finish = async (ok:boolean) => {
    try {
      const r=await api("/training/finish",{success:ok,failures:misses});
      setPhase("done");setMessage(r.success?"Успешно! Навык временно улучшен на +2.":"Тренировка не засчитана. Попытки на этот кард ограничены.");
      refresh();load();
    } catch(e:any){setMessage(e.message);setPhase("done");}
  };
  const hitTarget = () => {
    if(phase!=="target") return;
    setHits(v=>v+1);
    setRound(v=>v+1);
    if(round+1>=10){finish(misses<=3);return;}
    setTarget(Date.now());
  };
  useEffect(()=>{
    if(phase!=="target") return;
    const timer=setTimeout(()=>{
      setMisses(v=>{
        const next=v+1;
        if(round+1>=10){finish(next<=3);}
        else {setRound(r=>r+1);setTarget(Date.now());}
        return next;
      });
    },2000);
    return ()=>clearTimeout(timer);
  },[target,phase]);
  const tap = () => {
    if(phase!=="tap") return;
    setProgress(v=>{
      const n=Math.min(100,v+5);
      if(n>=100) finish(true);
      return n;
    });
  };
  if(!data) return <div className="card">Загрузка тренировки…</div>;
  const labels:any={strike:"Ударная техника",grap:"Борьба",stam:"Выносливость"};
  return <div className="card">
    <h2>Тренировка</h2>
    <p className="mut">{data.eligible ? "Дерется в следующем карде. Доступен один выбранный навык." : data.reason}</p>
    {data.session && <p className="mut">Попытки использованы: {data.session.tries}/3 · {data.session.completed?"Тренировка завершена":data.session.skill?"Выбран навык: "+labels[data.session.skill]:""}</p>}
    {phase==="idle" && <>
      {(["strike","grap","stam"] as string[]).map(s=><button key={s} className="btn sec" disabled={!data.eligible || !!data.session?.completed || (data.session?.tries>0 && data.session.skill!==s) || data.session?.tries>=3} onClick={()=>start(s)}>{labels[s]}</button>)}
      {data.session?.tries>=3 && <p className="bd">Все три попытки использованы.</p>}
    </>}
    {phase==="target" && <div className="card">
      <h3>Попади в мишень 10 раз</h3><p className="mut">Попытки: {round}/10 · Промахи: {misses}/3</p>
      <button className="btn" style={{minHeight:110}} onClick={hitTarget}>УДАРЬ МЕНЯ</button>
    </div>}
    {phase==="tap" && <div className="card">
      <h3>{skill==="grap"?"Оттолкни его":"Жми-жми"}</h3>
      <p className="mut">Время: {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</p>
      <div className="bar"><i style={{width:progress+"%"}} /></div>
      <button className="btn" style={{minHeight:100}} onClick={tap}>НАЖМИ</button>
    </div>}
    {message && <p className={phase==="done"?"ok":"bd"}>{message}</p>}
    {phase==="done" && <button className="btn" onClick={()=>{setPhase("idle");refresh();}}>Назад</button>}
  </div>;
}

function ShopSheet({ my, call }: any) {
  const names: Record<string, string> = { car: "Купить машину", home: "Купить дом", acc: "Купить аксессуары" };
  return <>
    <h3>Потратить деньги</h3><p className="mut">Баланс: {money(my.balance)}</p>
    {Object.keys(SHOP).map(k => <div key={k}>
      <h4 style={{ marginTop: 12 }}>{names[k]}</h4>
      {SHOP[k].map(([n, p]) => <button key={n} className="btn sec"
        onClick={() => call("/shop/buy", { kind: k, name: n })}>{n} — {money(p)}</button>)}
    </div>)}
  </>;
}

function ItemsSheet({ items, st, call }: any) {
  const [sell, setSell] = useState<any>(null);
  if (sell) return <>
    <h3>Кому продать «{sell.name}»?</h3>
    {st.online.filter((o: any) => o.username !== st.me).map((o: any) =>
      <button key={o.username} className="btn sec"
        onClick={() => call("/shop/sell", { itemId: sell.id, buyerId: o.fighter_id })}>@{o.username} · {o.name}</button>)}
  </>;
  return <>
    <h3>Мои покупки</h3>
    {items.length ? items.map((it: any) => (
      <div className="li" key={it.id}>
        <div className="g"><b>{it.name}</b><span className="mut">{money(it.price)}</span></div>
        <button className="btn sec" style={{ width: "auto", padding: "8px 10px", margin: 0 }} onClick={() => setSell(it)}>Продать</button>
        <button className="btn gray" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
          onClick={() => call("/shop/scrap", { itemId: it.id })}>Слить</button>
      </div>
    )) : <p className="mut">Пусто</p>}
  </>;
}

function CardTab({ st, call, setSheet, byId }: any) {
  const [page, setPage] = useState(0);
  const bouts = st.bouts.filter((b: any) => b.page === page);

  const addBout = () => setSheet(
    <>
      <h3>Новый бой</h3>
      <label>Боец 1</label><select id="a">{st.fighters.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <label>Боец 2</label><select id="b">{st.fighters.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <label>Значимость</label><select id="imp">
        <option>Прелим</option><option>Мейн-кард</option><option>Со-главный бой</option><option>Главный бой</option></select>
      <label>Тип</label><select id="ttl"><option value="0">Обычный бой</option><option value="1">Титульный бой</option></select>
      <label>Название турнира</label><input id="tn" placeholder="VTTK 1" />
      <button className="btn" onClick={() => {
        const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
        call("/bout/add", { page, a: +v("a"), b: +v("b"), importance: v("imp"), title: v("ttl") === "1",
          tournament: v("tn") });
      }}>Добавить</button>
    </>
  );

  const result = (b: any) => setSheet(
    <>
      <h3>Итог боя</h3>
      <label>Победитель</label><select id="w">
        <option value={b.a_id}>{byId(b.a_id).name}</option><option value={b.b_id}>{byId(b.b_id).name}</option></select>
      <label>Способ</label><select id="m">{["TKO", "KO", "SUB", "DEC", "SQ", "DRAW"].map(x => <option key={x}>{x}</option>)}</select>
      <label>Раунд</label><select id="r">{["1", "2", "3", "4", "5", "Решение"].map(x => <option key={x}>{x}</option>)}</select>
      <label>Время</label><input id="t" defaultValue="0.29" />
      <div className="row">
        <button className="btn" onClick={() => {
          const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
          call("/bout/result", { id: b.id, winner: +v("w"), method: v("m"), round: v("r"), time: v("t") });
        }}>Принять</button>
        <button className="btn gray" onClick={() => setSheet(null)}>Отказать</button>
      </div>
    </>
  );

  return <>
    <div className="card">
      <div style={{ display: "flex", alignItems: "center" }}>
        <h3>{page === 0 ? "Кард" : "Следующие карды"}</h3>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn gray" onClick={() => setPage(Math.max(0, page - 1))}>‹ назад</button>
        <button className="btn gray" onClick={() => setPage(page + 1)}>вперёд ›</button>
      </div>
      {bouts.length ? bouts.map((b: any) => {
        const A = byId(b.a_id), B = byId(b.b_id);
        return (
          <div key={b.id} style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 10, marginTop: 10,
            textDecoration: b.cancelled ? "line-through" : "none" }}>
            <div className="mut" style={{ fontSize: 12 }}>{b.tournament || "Турнир"} · {b.importance}{b.is_title ? " · титульный" : ""}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
              {[A, B].map((f: any, i) => (
                <React.Fragment key={f.id}>
                  {i === 1 && <b>vs</b>}
                  <div style={{ flex: 1, textAlign: "center" }}>
                    <img src={f.img} style={{ width: "100%", maxWidth: 90, height: 80, objectFit: "cover", objectPosition: "top", borderRadius: 10 }} />
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{f.name}</div>
                    {b.winner_id && <div className={b.winner_id === f.id ? "ok" : "bd"}>{b.time}, {b.round}R, {b.method}</div>}
                  </div>
                </React.Fragment>
              ))}
            </div>
            <div className="row">
              {st.admin && <>
                {!b.winner_id && <button className="btn gray" onClick={() => result(b)}>Итог</button>}
                <button className="btn gray" onClick={() => setSheet(
                  <>
                    <h3>Изменить бой</h3>
                    <label>Боец 1</label><select id={"ea"+b.id} defaultValue={b.a_id}>{st.fighters.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
                    <label>Боец 2</label><select id={"eb"+b.id} defaultValue={b.b_id}>{st.fighters.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
                    <label>Турнир</label><input id={"et"+b.id} defaultValue={b.tournament||""}/>
                    <label>Значимость</label><select id={"ei"+b.id} defaultValue={b.importance}>{["Прелим","Мейн-кард","Со-главный бой","Главный бой"].map(x=><option key={x}>{x}</option>)}</select>
                    <button className="btn" onClick={()=>call("/bout/update",{id:b.id,a_id:+(document.getElementById("ea"+b.id) as HTMLSelectElement).value,b_id:+(document.getElementById("eb"+b.id) as HTMLSelectElement).value,tournament:(document.getElementById("et"+b.id) as HTMLInputElement).value,importance:(document.getElementById("ei"+b.id) as HTMLSelectElement).value})}>Сохранить</button>
                  </>
                )}>Изменить бой</button>
                {!b.cancelled && <button className="btn gray" onClick={() => call("/bout/cancel", { id: b.id })}>Отменить бой</button>}
                <button className="btn gray" onClick={() => call("/bout/delete", { id: b.id })}>Удалить</button>
              </>}
            </div>
          </div>
        );
      }) : <p className="mut">Пусто</p>}
      {st.admin && <>
        <div className="row">
          <button className="btn" onClick={addBout}>Добавить бой</button>
          <button className="btn gray" onClick={() => setSheet(
            <><h3>Очистить кард?</h3><div className="row">
              <button className="btn" onClick={() => call("/bout/clear", { page })}>Принять</button>
              <button className="btn gray" onClick={() => setSheet(null)}>Отказать</button></div></>
          )}>Очистить кард</button>
        </div>
      </>}
    </div>
  </>;
}

function MoreTab({ st, call, setSheet }: any) {
  const pickFighter = (title: string, onPick: (id: number) => void) => setSheet(
    <><h3>{title}</h3>
      <div style={{ maxHeight: "60vh", overflow: "auto" }}>
        {st.fighters.map((f: any) => <div className="li" key={f.id} onClick={() => onPick(f.id)}>
          <img src={f.img} /><div className="g"><b>{f.name}</b><span className="mut">{f.owner ? "@" + f.owner : "свободен"}</span></div></div>)}
      </div></>
  );
  const injured = st.fighters.filter((f: any) => f.inj_type);
  const my = st.fighters.find((f: any) => f.id === st.user?.fighter_id);

  return <>
    <div className="card"><h3>Задания</h3>
      {st.quests.map((q: any) => (
        <div className="li" key={q.key}>
          <div className="g"><b>{q.title}</b><span className="mut">{q.reward}$</span></div>
          {q.claimed ? <span className="ok">Получено</span>
            : q.done ? <button className="btn sec" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
                onClick={() => call("/quests/claim", { key: q.key })}>Забрать</button>
            : <span className="mut">• Не выполнено</span>}
        </div>
      ))}
      {st.quests.every((q: any) => q.claimed) && <p className="ok">Все задания на сегодня выполнены. Возвращайтесь завтра!</p>}
    </div>

    <div className="row">
      <button className="btn sec" onClick={() => { api("/quest/visit", { key: "hall" }); api("/hall").then(h =>
        setSheet(<><h3>Зал славы VTTK</h3>{h.length ? h.map((x: any) =>
          <div className="card" key={x.id}><b>@{x.username}</b><p className="mut">{x.dossier}</p></div>)
          : <p className="mut">Пусто</p>}</>)); }}>Зал славы VTTK</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Топ мажоры</h3>{[...st.fighters].sort((a: any, b: any) => b.balance - a.balance).slice(0, 20).map((f: any, i: number) =>
          <div className="li" key={f.id}><b style={{ width: 22 }}>{i + 1}</b><img src={f.img} />
            <div className="g"><b>{f.name}</b><span className="mut">{f.owner ? "@" + f.owner : "свободен"}</span></div>
            <b>{money(f.balance)}</b></div>)}</>
      )}>Топ мажоры</button>
    </div>

    <button className="btn sec" onClick={() => setSheet(
      <><h3>Лазарет</h3><p className="mut">Тут все травмированные. Если ты здесь, можешь заплатить за травму.</p>
        {injured.length ? injured.map((f: any) => (
          <div className="li" key={f.id}><img src={f.img} />
            <div className="g"><b>{f.name}</b><span className="mut">{f.inj_type} · {f.inj_sev} · пропуск {f.inj_miss}</span></div>
            {my?.id === f.id && <button className="btn sec" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
              onClick={() => call("/injury/heal")}>{money(f.inj_price)}</button>}
            {st.admin && <button className="btn gray" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
              onClick={() => call("/injury/heal", { id: f.id })}>Удалить</button>}
          </div>)) : <p className="mut">Пусто</p>}</>
    )}>Лазарет</button>

    {st.admin && <div className="card"><h3>Админ</h3>
      <button className="btn sec" onClick={() => call("/seed")}>Загрузить 45 бойцов (один раз)</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Бонусы</h3>
          {[["Выступление вечера", 10000], ["Бой вечера", 15000], ["Победа в бою", 5000]].map(([n, v]) =>
            <button key={n as string} className="btn sec"
              onClick={() => pickFighter(`${n}: кому?`, id => call("/admin/bonus", { id, amount: v }))}>{n} — {v}</button>)}
          <h4 style={{ marginTop: 14 }}>Гонорар</h4>
          <input id="fee" type="number" defaultValue="20000" />
          <button className="btn" onClick={() => {
            const amount = +(document.getElementById("fee") as HTMLInputElement).value;
            pickFighter("Выдать гонорар", id => call("/admin/bonus", { id, amount }));
          }}>Выдать бойцу</button></>
      )}>Бонусы и гонорары</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Лазарет: добавить бойца</h3>
          <label>Тип</label><select id="it">{["Травма мышц", "Травма колена", "Травма ноги", "Травма локтя", "Травма руки", "Травма спины", "Другое"]
            .map(x => <option key={x}>{x}</option>)}</select>
          <label>Категория</label><select id="ic">
            <option value="light">Лёгкая (1 кард, 20 000)</option>
            <option value="medium">Средняя (2 карда, 25 000)</option>
            <option value="heavy">Тяжёлая (3 карда, 50 000)</option></select>
          <button className="btn" onClick={() => {
            const type = (document.getElementById("it") as HTMLSelectElement).value;
            const severity = (document.getElementById("ic") as HTMLSelectElement).value;
            pickFighter("Кто травмирован?", id => call("/admin/injury", { id, type, severity }));
          }}>Выбрать бойца</button></>
      )}>Добавить травму</button>
      <button className="btn sec" onClick={() => pickFighter("Назначить чемпиона", id => call("/admin/fighter/update", { id, champion: 1 }))}>Статус чемпиона</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Редактировать бойца</h3>
          <label>Боец</label><select id="eid">{st.fighters.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <label>Рекорд</label><input id="erec" placeholder="10-2-0" />
          <label>Статус</label><input id="est" placeholder="Контендер" />
          <label>Популярность (подписчики)</label><input id="epop" type="number" placeholder="1500" />
          <label>Рейтинг (#)</label><input id="erank" type="number" />
          <button className="btn" onClick={() => {
            const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
            const b: any = { id: +v("eid") };
            if (v("erec")) b.record = v("erec"); if (v("est")) b.status = v("est");
            if (v("epop")) b.popularity = +v("epop"); if (v("erank")) b.rank = +v("erank");
            call("/admin/fighter/update", b);
          }}>Обновить</button></>
      )}>Редактировать бойца</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Добавить бойца в ростер</h3>
          <label>Имя</label><input id="nn" />
          <label>Дивизион</label><select id="nd"><option value="light">Лёгкий</option><option value="middle">Средний</option><option value="heavy">Тяжёлый</option></select>
          <label>Ссылка на фото</label><input id="ni" placeholder="https://..." />
          <label>Рекорд</label><input id="nr" defaultValue="0-0-0" />
          <button className="btn" onClick={() => {
            const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
            call("/admin/fighter/add", { name: v("nn"), div: v("nd"), img: v("ni"), record: v("nr") });
          }}>Добавить</button></>
      )}>Добавить бойца</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>В Зал славы</h3>
          <label>Юзернейм</label><input id="hu" />
          <label>Досье</label><textarea id="hd" rows={4} />
          <button className="btn" onClick={() => call("/hall/add", {
            username: (document.getElementById("hu") as HTMLInputElement).value,
            dossier: (document.getElementById("hd") as HTMLTextAreaElement).value
          })}>Добавить</button></>
      )}>Добавить в Зал славы</button>
      <button className="btn sec" onClick={() => pickFighter("Освободить бойца пользователя", id => call("/fighter/release", { id }))}>Освободить бойца</button>
      <button className="btn gray" onClick={() => api("/notifications").then(n =>
        setSheet(<><h3>Уведомления</h3>{n.length ? n.map((x: any) =>
          <div className="li" key={x.id}><div className="g">{x.text}<span className="mut">{x.created_at}</span></div></div>)
          : <p className="mut">Пусто</p>}</>))}>Уведомления</button>
    </div>}
  </>;
}
