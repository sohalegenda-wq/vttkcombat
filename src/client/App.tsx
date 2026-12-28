import React, { useEffect, useState } from "react";
import { api, connectWs, initData, money, tgUser } from "./api";
import Fight from "./Fight";
import { BroadcastsTab, StatisticsTab } from "./Broadcasts";
import { ClubsTab, JournalismTab } from "./Features";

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
  const [rosterMode, setRosterMode] = useState("weight");
  const [sheet, setSheet] = useState<React.ReactNode>(null);
  const [ws, setWs] = useState<any>(null);
  const [online, setOnline] = useState<string[]>([]);
  const [invite, setInvite] = useState<any>(null);
  const [match, setMatch] = useState<any>(null);

  const load = () => api("/state").then(async s => {
    if (!s.maintenance || s.admin) {
      const features = await api("/features/state").catch((e:any)=>({error:e.message,clubs:[],members:[],requests:[],myRequest:null,invites:[],myClub:null,myBout:null,seconds:[],chosenSeconds:[],posts:[],conferences:[],messages:[],selectedFighters:[]}));
      s.features = features;
      s.extra = await api("/extra/state").catch(()=>({questions:[],answers:[],scores:[],pending:[],clubData:[],bouts:[]}));
    }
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
    if (!st?.me || ws || (st.maintenance && !st.admin)) return;
    const syncChallenges = () => api("/challenge/pending").catch(()=>{});
    const socket: any = connectWs(st.me, (msg) => {
      if (msg.t === "online") { setOnline(msg.users); syncChallenges(); }
      if (msg.t === "invite") setInvite(msg);
      if (msg.t === "start") { setMatch(msg.match); setInvite(null); }
      socket.handlers.forEach((h: any) => h(msg));
    });
    socket.handlers = [];
    setWs(socket);
    syncChallenges();
    const poll = setInterval(syncChallenges, 5000);
    return () => { clearInterval(poll); socket.close(); };
  }, [st?.me]);

  const call = (p: string, b?: any) => api(p, b || {}).then(async r => { if(p==="/features/journal/react") await api("/holiday/task",{task:"react"}).catch(()=>{}); load(); setSheet(null); return r; })
    .catch(e => setSheet(<><h3>{e.message}</h3><button className="btn" onClick={() => setSheet(null)}>Ок</button></>));

  if (err) return <div className="wrap"><div className="card"><h3>Вход невозможен</h3><p className="mut">{err}</p>
    <p className="mut">Откройте приложение из Telegram или задайте devUser в localStorage для локальной разработки.</p></div></div>;
  if (!st) return <div className="wrap"><p className="mut" style={{ padding: 24 }}>Загрузка…</p></div>;
  if (st.maintenance && !st.admin) return <div className="wrap" style={{minHeight:"100vh",display:"grid",placeItems:"center",padding:24}}><div className="card" style={{width:"100%",maxWidth:420,textAlign:"center"}}><div className="logo" style={{fontSize:22,marginBottom:18}}>VTTK <i>KOMBAT</i></div><h2>Бот на технических работах</h2><p className="mut">Приложение временно недоступно. Попробуйте зайти позже.</p></div></div>;

  const my = st.fighters.find((f: any) => f.id === st.user?.fighter_id);
  const byId = (id: number) => st.fighters.find((f: any) => f.id === id);
  const categoryRows = st.categories?.length ? st.categories : Object.entries(DIV).map(([key,title])=>({key,title}));
  const divTitle = (key:string) => categoryRows.find((x:any)=>x.key===key)?.title || DIV[key] || key;
  const viewFighter = (fighter:any) => setSheet(<AdminFighterProfile fighter={fighter} st={st} call={call} setSheet={setSheet} />);
  const inCard = my && st.bouts.some((b: any) => b.page === 0 && !b.winner_id && !b.method && !b.cancelled && (b.a_id === my.id || b.b_id === my.id));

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
        <div className="sub">{categoryRows.map((x:any) =>
          <button key={x.key} className={div === x.key ? "on" : ""} onClick={() => setDiv(x.key)}>{x.title}</button>)}</div>
        <div className="grid">
          {st.fighters.filter((f: any) => f.div === div).map((f: any) => (
            <div className="f" key={f.id} onClick={() => setSheet(
              <>
                <h3>{f.name}</h3>
                <img src={f.img} alt={f.name} style={{ width: "100%", borderRadius: 12, maxHeight: 220, objectFit: "cover", objectPosition: "top" }} />
                <p className="mut">{divTitle(f.div)} · #{f.rank} · {f.record}</p>
                {f.owner ? <p className="mut">Занят: @{f.owner}</p>
                  : <button className="btn" onClick={() => call("/extra/fighter/select", { fighter_id: f.id })}>Выбрать</button>}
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
      <MusicPlayer />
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
              <div className="mut">@{my.owner} · {divTitle(my.div)}</div>
              {st.features?.myClub&&<div className="mut">Клуб: {st.features.myClub.name}</div>}
              {st.features?.chosenSeconds?.find((q:any)=>q.fighter_id===my.id&&q.bout_id===st.features?.myBout?.id)&&<div className="mut">Секундант: {st.features.seconds.find((q:any)=>q.key===st.features.chosenSeconds.find((z:any)=>z.fighter_id===my.id&&z.bout_id===st.features.myBout.id)?.second_key)?.name}</div>}
              <div style={{ marginTop: 6 }}>
                <span className="pill">{my.record}</span>
                <span className="pill">{my.champion ? "Чемпион" : "#" + my.rank}</span>
                {my.bmf_champion ? <span className="pill">Чемпион BMF</span> : null}
                <span className="pill">{my.status}</span>
              </div>
            </div>
          </div>
          <Stat n="Удар" v={my.strike} /><Stat n="Защита" v={my.defence} />
          <Stat n="Борьба" v={my.grap} /><Stat n="Выносливость" v={my.stam} />
          <p className="mut">Репутация: {my.rep_up}👍 / {my.rep_down}👎 · Серия входов: {st.user.streak} дн.</p>
          {my.inj_type && <p className="bd">Травмирован: {my.inj_type} · {my.inj_sev} · пропуск {my.inj_miss} кард(ов)</p>}
          <p className={inCard ? "ok" : "mut"}>{inCard ? "Дерётся в следующем карде" : "Боя нет"}</p>
          <div className="card" style={{marginTop:14,background:"#f4f7fc",boxShadow:"none"}}>
            <b>Быстрый доступ</b>
            <p className="mut" style={{margin:"6px 0 10px"}}>Новые функции находятся в отдельных вкладках ниже. Нажми нужный раздел:</p>
            <div className="grid" style={{gridTemplateColumns:"1fr 1fr"}}>
              <button className="btn sec" onClick={()=>setTab("camp")}>Весогонка + AI</button>
              <button className="btn sec" onClick={()=>setTab("training")}>Тренировки</button>
              <button className="btn sec" onClick={()=>setTab("clubs")}>Клубы и очки</button>
              <button className="btn sec" onClick={()=>setTab("journalism")}>Пресс-конференции</button>
            </div>
          </div>
          <button className="btn sec" onClick={() => setSheet(
            st.myBout ? <><h3>Мой бой</h3><div className="li"><img src={st.myBout.opponent_img}/><div className="g"><b>{st.myBout.opponent_name}</b><span className="mut">{divTitle(byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.div)} · {byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.record} · Удар {byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.strike} · Защита {byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.defence} · Борьба {byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.grap} · Выносливость {byId(st.myBout.a_id===my.id?st.myBout.b_id:st.myBout.a_id)?.stam}</span></div></div><p className="mut">{st.myBout.tournament} · {st.myBout.importance}</p></> : <><h3>Мой бой</h3><p className="mut">Ты не получал бой.</p></>
          )}>Мой бой</button>
          {categoryRows.findIndex((x:any)=>x.key===my.div) < categoryRows.length-1 && <button className="btn sec" onClick={() => call("/fighter/category-request")}>Подняться в весе</button>}
          <button className="btn sec" onClick={()=>setSheet(<><h3>Освободить бойца</h3><p className="mut">Администратор получит заявку. После подтверждения сможешь выбрать другого бойца.</p><button className="btn" onClick={()=>call("/extra/fighter/release-request")}>Отправить заявку</button></>)}>Освободить бойца</button>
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
                  {st.admin && <td><div className="row"><button className="btn sec" onClick={() => setSheet(
                    <><h3>Изменить запись</h3>
                      <label>Соперник</label><input id={"ho"+x.id} defaultValue={x.opponent}/>
                      <label>Итог</label><select id={"hr"+x.id} defaultValue={x.win===1?"Победа":x.win===0?"Поражение":"Ничья"}><option>Победа</option><option>Поражение</option><option>Ничья</option></select>
                      <label>Способ</label><select id={"hm"+x.id} defaultValue={x.method}>{["TKO","KO","SUB","DEC","SQ","DRAW"].map(v=><option key={v}>{v}</option>)}</select>
                      <label>Раунд</label><input id={"hround"+x.id} defaultValue={x.round}/>
                      <label>Время</label><input id={"htime"+x.id} defaultValue={x.time}/>
                      <button className="btn" onClick={()=>call("/admin/history/update",{id:x.id,opponent:(document.getElementById("ho"+x.id) as HTMLInputElement).value,result:(document.getElementById("hr"+x.id) as HTMLSelectElement).value,method:(document.getElementById("hm"+x.id) as HTMLSelectElement).value,round:(document.getElementById("hround"+x.id) as HTMLInputElement).value,time:(document.getElementById("htime"+x.id) as HTMLInputElement).value})}>Сохранить</button>
                    </>
                  )}>Изменить</button><button className="btn gray" onClick={() => call("/admin/history/delete", { id: x.id })}>Удалить</button></div></td>}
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

    training: <TrainingTab my={my} st={st} load={load} setSheet={setSheet} />,
    roster: (
      <>
        <div className="sub">
          {categoryRows.map((x:any) =>
            <button key={x.key} className={rosterMode === "weight" && div === x.key ? "on" : ""} onClick={() => {setDiv(x.key);setRosterMode("weight");api("/holiday/task",{task:"roster:"+x.key}).catch(()=>{});}}>{x.title}</button>)}
          <button className={rosterMode === "p4p" ? "on" : ""} onClick={() => setRosterMode("p4p")}>Рейтинг P4P</button>
        </div>
        {rosterMode === "p4p" ? <P4PTab st={st} call={call} setSheet={setSheet} /> : <>
          <div className="card"><h3>Чемпион BMF</h3>
            {st.fighters.filter((f:any)=>f.bmf_champion).map((f:any)=><div className="li" key={f.id} onClick={()=>st.admin&&viewFighter(f)}><img src={f.img}/><div className="g"><b>{f.name}</b><span className="mut">{f.record}</span></div><b>BMF</b></div>)}
            {!st.fighters.some((f:any)=>f.bmf_champion) && <p className="mut">Пусто</p>}
          </div>
          <div className="card"><h3>Чемпион</h3>
            {st.fighters.filter((f: any) => f.div === div && f.champion).map((f: any) =>
              <div className="li" key={f.id} onClick={()=>st.admin&&viewFighter(f)}><img src={f.img} /><div className="g"><b>{f.name}</b>
                <span className="mut">{f.record}</span></div><b>Ч</b></div>)}
            {!st.fighters.some((f: any) => f.div === div && f.champion) && <p className="mut">Пусто</p>}
          </div>
          <div className="card"><h3>Рейтинг</h3>
            {Array.from({length:15},(_,i)=>i+1).map((position:number)=>{
              const f=st.fighters.find((x:any)=>x.div===div && !x.champion && !x.unranked && Number(x.rank)===position);
              return f ? <div className="li" key={f.id} onClick={()=>st.admin&&viewFighter(f)}><img src={f.img} />
                <div className="g"><b>{f.name} {f.bmf_champion ? "· Чемпион BMF" : ""} {f.inj_type ? "🚑" : ""}</b>
                  <span className="mut">{f.record}{f.owner ? " · @" + f.owner : ""}</span></div><b>{position}</b></div>
                : <div className="li" key={"empty"+position}><b>{position}</b><div className="g"><span className="mut">Свободное место</span></div>{st.admin && <button className="btn gray" onClick={()=>setSheet(<><h3>Кого поставить на место #{position}?</h3>{st.fighters.filter((x:any)=>x.div===div&&x.unranked).map((x:any)=><div className="li" key={x.id}><img src={x.img}/><div className="g"><b>{x.name}</b><span className="mut">Вне рейтинга</span></div><button className="btn sec" onClick={()=>call("/admin/roster/assign",{fighter_id:x.id,div,rank:position})}>Поставить</button></div>)}</>)}>+</button>}</div>;
            })}
          </div>
          {st.fighters.some((f: any) => f.div === div && f.unranked) &&
            <div className="card"><h3>Вне рейтинга</h3>
              {st.fighters.filter((f: any) => f.div === div && f.unranked).map((f: any) =>
                <div className="li" key={f.id} onClick={()=>st.admin&&viewFighter(f)}><img src={f.img} /><div className="g"><b>{f.name}</b>
                  <span className="mut">{f.record}</span></div></div>)}</div>}
        </>}
      </>
    ),

    card: <CardTab st={st} call={call} setSheet={setSheet} byId={byId} setTab={setTab} />,
    camp: <WeightCampTab st={st} my={my} load={load} />,
    holiday: <HolidayTab st={st} load={load} />,
    broadcasts: <BroadcastsTab st={st} call={call} setSheet={setSheet} load={load} />,
    stats: <StatisticsTab st={st} call={call} setSheet={setSheet} />,
    clubs: <ClubsTab st={st} call={call} setSheet={setSheet} />,
    journalism: <JournalismTab st={st} call={call} setSheet={setSheet} />,
    extra: (<><div className="card"><h3>Спонсор бойца</h3>{st.extra?.sponsor ? <><b>{st.extra.sponsor.sponsor}</b><p className="mut">{({finish_win:"Выиграй досрочно",ko_win:"Выиграй нокаутом",bonus:"Получи бонус",two_takedowns:"Сделай 2 тейкдауна"} as any)[st.extra.sponsor.condition]} · {st.extra.sponsor.status==="active"?"Активен":"Завершён"}</p></> : <p className="mut">Спонсор появится после выбора бойца.</p>}{st.admin && st.extra?.sponsor?.condition==="bonus" && st.extra?.sponsor?.status==="active" && <button className="btn" onClick={()=>call("/extra/sponsor/bonus",{fighter_id:st.user?.fighter_id})}>Подтвердить бонус +30 000</button>}<p className="mut">Выполнение условия: +30 000. Поражение: −10 000.</p></div><div className="card"><h3>Бонусы спонсоров на подтверждение</h3>{(st.extra?.sponsorRequests||[]).length?(st.extra.sponsorRequests||[]).map((v:any)=><div className="li" key={v.fighter_id}><div className="g"><b>{v.fighter_name}</b><span className="mut">@{v.owner} · {v.sponsor}</span></div><button className="btn" onClick={()=>call("/extra/sponsor/bonus",{fighter_id:v.fighter_id})}>Начислить 30 000</button></div>):<p className="mut">Нет ожидающих бонусов.</p>}</div><div className="card"><h3>Навык за подписчиков</h3><p className="mut">Пороги: 5 · 11 · 17 · 23 · 29 · 35 · 41 · 47 · 53 · 60 · 66. За каждый достигнутый порог +1% к выбранному навыку. Лимит каждого навыка — 3%.</p><p className="mut">Бот должен быть администратором публичного Telegram-канала.</p><input id="channelName" defaultValue={st.extra?.channel?.channel||""} placeholder="@channel"/><select id="channelSkill" defaultValue={st.extra?.channel?.skill||"strike"}><option value="strike">Удар</option><option value="defence">Защита</option><option value="grap">Борьба</option><option value="stam">Выносливость</option></select><div className="row"><button className="btn" onClick={()=>call("/extra/channel/set",{channel:(document.getElementById("channelName") as HTMLInputElement).value,skill:(document.getElementById("channelSkill") as HTMLSelectElement).value})}>Сохранить</button><button className="btn sec" onClick={()=>call("/extra/channel/check")}>Проверить подписчиков</button></div>{st.extra?.channel&&<><p className="mut">Следующий порог: {st.extra.channel.next_threshold>=67?"Все пороги пройдены":st.extra.channel.next_threshold}</p>{["strike","defence","grap","stam"].map((k:string)=>{const v=(st.extra.channel.awards||[]).find((a:any)=>a.skill===k)?.awarded_count||0;return <p className="mut" key={k}>{{strike:"Удар",defence:"Защита",grap:"Борьба",stam:"Выносливость"}[k]}: {v}/3%</p>})}</>}</div><div className="card"><h3>Фэнтези-кард</h3>{st.extra?.card ? <><b>{st.extra.card.title}</b>{(st.extra.questions||[]).map((q:any)=><div key={q.id}><p>{q.title}</p><select id={"fantasy"+q.id}><option value="">Выбрать</option>{q.options.map((o:any)=><option key={typeof o==="object"?o.id:o} value={typeof o==="object"?o.id:o}>{typeof o==="object"?"Бой #"+o.id:o}</option>)}</select><button className="btn sec" onClick={()=>call("/extra/fantasy/answer",{question_id:q.id,value:(document.getElementById("fantasy"+q.id) as HTMLSelectElement).value})}>Сохранить прогноз</button>{st.admin&&!q.resolved&&<><select id={"correct"+q.id}><option value="">Правильный ответ</option>{q.options.map((o:any)=><option key={typeof o==="object"?o.id:o} value={typeof o==="object"?o.id:o}>{typeof o==="object"?"Бой #"+o.id:o}</option>)}</select><button className="btn" onClick={()=>call("/extra/fantasy/resolve",{question_id:q.id,correct_value:(document.getElementById("correct"+q.id) as HTMLSelectElement).value})}>Принять результат</button></>}</div>)}</> : <p className="mut">Активного карда нет.</p>}{st.admin&&<><h4>Создать кард</h4><input id="fantasyTitle" defaultValue="VTTK Fantasy Card"/>{(st.extra?.bouts||[]).map((b:any)=><label key={b.id} style={{display:"flex",gap:8,alignItems:"center"}}><input type="checkbox" className="fantasyBout" value={b.id}/>{b.a_name} — {b.b_name}</label>)}<button className="btn" onClick={()=>{const ids=Array.from(document.querySelectorAll(".fantasyBout:checked")).slice(0,3).map((e:any)=>Number(e.value));call("/extra/fantasy/create",{title:(document.getElementById("fantasyTitle") as HTMLInputElement).value,bout_ids:ids});}}>Создать кард (до 3 боёв)</button><button className="btn gray" onClick={()=>call("/extra/fantasy/clear",{})}>Очистить кард</button></>}</div><div className="card"><h3>Рейтинг заработка</h3>{(st.extra?.scores||[]).map((v:any,i:number)=><p key={v.username}>#{i+1} @{v.username} · {money(v.earned)}</p>)}</div>{st.admin&&<div className="card"><h3>Заявки на освобождение</h3>{(st.extra?.pending||[]).map((r:any)=><div className="li" key={r.id}>@{r.username} · боец #{r.fighter_id}<button className="btn" onClick={()=>setSheet(<><h3>Заявка @{r.username}</h3><button className="btn" onClick={()=>call("/extra/fighter/release-review",{id:r.id,action:"accept"})}>Принять</button><button className="btn sec" onClick={()=>call("/extra/fighter/release-review",{id:r.id,action:"reject"})}>Отклонить</button></>)}>Рассмотреть</button></div>)}</div>}{st.admin&&<div className="card"><h3>Управление клубами</h3>{Object.values((st.extra?.clubData||[]).reduce((a:any,r:any)=>{a[r.id]??={id:r.id,name:r.name,members:[]};if(r.username)a[r.id].members.push(r);return a;},{})).map((g:any)=><div key={g.id}><b>{g.name}</b>{g.members.map((m:any)=><div className="li" key={m.username}>@{m.username}<button className="btn sec" onClick={()=>setSheet(<><h3>Исключить @{m.username}?</h3><button className="btn" onClick={()=>call("/extra/club/moderate",{action:"kick",club_id:g.id,username:m.username})}>Принять</button><button className="btn sec" onClick={()=>setSheet(null)}>Отклонить</button></>)}>Исключить</button></div>)}<button className="btn gray" onClick={()=>setSheet(<><h3>Удалить клуб {g.name}?</h3><button className="btn" onClick={()=>call("/extra/club/moderate",{action:"delete",club_id:g.id})}>Принять</button><button className="btn sec" onClick={()=>setSheet(null)}>Отклонить</button></>)}>Удалить клуб</button></div>)}</div>}</>),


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
      <Snowfall />
      <div className="wrap">{screens[tab]}</div>
      <nav>
        {[["profile", "Профиль"], ["roster", "Ростер"], ["card", "Кард"], ["broadcasts", "Трансляции"], ["clubs", "Клубы"], ["journalism", "Журналистика"], ["stats", "Статистика"], ["camp", "Весогонка + AI"], ["holiday", "Новогоднее событие"], ["training", "Тренировки"], ["fighters", "Бойцы"], ["extra", "Фэнтези-кард"], ["more", "Ещё"]]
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
          api("/fight/done", { mode: match.mode, rate, opponentFighterId: oppFighter?.fighter_id }).then(()=>api("/holiday/task",{task:match.mode==="spar"?"spar":match.mode==="grap"?"grap":""}).catch(()=>{}));
          setMatch(null); load();
        }} />}

      {sheet && <Sheet onClose={() => setSheet(null)}>{sheet}</Sheet>}
    </>
  );
}


function Snowfall() {
  return <><style>{`.holiday-snow{position:fixed;inset:0;pointer-events:none;z-index:20;overflow:hidden;color:#8ab7e8;opacity:.55;font-size:18px}.holiday-snow span{position:absolute;top:-24px;animation:holiday-fall 12s linear infinite}.holiday-snow span:nth-child(2n){animation-duration:16s}.holiday-snow span:nth-child(3n){animation-duration:20s}@keyframes holiday-fall{to{transform:translateY(110vh) rotate(360deg)}}`}</style><div className="holiday-snow" aria-hidden="true">{Array.from({length:18},(_,i)=><span key={i} style={{left:(i*37%100)+"%",animationDelay:(i%9*-1.7)+"s"}}>❄</span>)}</div></>;
}

function HolidayTab({st,load}:any) {
  const [data,setData]=useState<any>(null);
  const [skill,setSkill]=useState("strike");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const refresh=()=>api("/holiday/state").then(setData).catch((e:any)=>setMessage(e.message));
  useEffect(()=>{refresh();},[]);
  const claimDaily=async()=>{setBusy(true);try{await api("/holiday/daily-claim",{});setMessage("Получено +7 очков события");await refresh();}catch(e:any){setMessage(e.message);}finally{setBusy(false);}};
  const claimReward=async(milestone:number)=>{setBusy(true);try{await api("/holiday/reward-claim",{milestone,skill});setMessage("Награда за "+milestone+" очков получена");await refresh();load();}catch(e:any){setMessage(e.message);}finally{setBusy(false);}};
  if(!data) return <div className="card"><h3>Новогоднее событие</h3><p className="mut">Загрузка…</p></div>;
  const event=data.event;
  const tasks=data.tasks||{};
  const categories=data.categories||[];
  const spar=Number(tasks.spar?.completed||0);
  const taskRows=[
    {key:"spar",title:"Провести 3 спарринга",done:spar>=3,detail:spar+"/3"},
    {key:"grap",title:"Провести 1 схватку",done:Number(tasks.grap?.completed||0)>=1},
    {key:"hall",title:"Посетить зал славы",done:Number(tasks.hall?.completed||0)>=1},
    {key:"react",title:"Поставить реакцию на публикацию",done:Number(tasks.react?.completed||0)>=1},
    {key:"roster",title:"Посетить все весовые категории",done:categories.length>0&&categories.every((c:any)=>Number(tasks["roster:"+c.key]?.completed||0)>=1),detail:categories.map((c:any)=>c.title+": "+(tasks["roster:"+c.key]?.completed?"✓":"—")).join(" · ")}
  ];
  const dailyClaimed=Boolean(tasks.daily_reward?.claimed);
  const rewards=[["5","$1 000"],["15","Билет лечения травмы на 1 турнир"],["30","+1% к выбранному навыку на следующий бой"],["40","Второй секундант на следующий бой"],["50","+1 очко клубу"],["60","Дополнительная тренировка на следующий бой"],["70","$50 000"],["80","Разовое разрешение на сообщение в «Вызовы» и «Беседа»"],["90","+4 очка клубу"],["100","+3% к выбранному навыку навсегда"]];
  const claimed=data.claimed||[];
  const ended=!event?.active;
  return <div className="card">
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><div><h2 style={{marginBottom:4}}>Новогоднее событие</h2><p className="mut">20 дней · зимний сезон VTTK</p></div><div style={{fontSize:34}}>❄</div></div>
    {ended?<p className="bd">Событие завершено.</p>:<><p className="mut">Завершение: {new Date(String(event.ends_at).replace(" ","T")+"Z").toLocaleString("ru-RU")}</p>
    <h3>{data.points} / 100 очков</h3><div className="bar"><i style={{width:Math.min(100,data.points)+"%"}}/></div>
    <h3 style={{marginTop:20}}>Ежедневные задания</h3>
    {taskRows.map(t=><div className="li" key={t.key}><div className="g"><b>{t.title}</b>{t.detail&&<span className="mut">{t.detail}</span>}</div><b className={t.done?"ok":"mut"}>{t.done?"Выполнено":"Не выполнено"}</b></div>)}
    <button className="btn" disabled={busy||dailyClaimed||!taskRows.every(t=>t.done)} onClick={claimDaily}>{dailyClaimed?"Награда получена":"Получить +7 очков"}</button>
    <h3 style={{marginTop:22}}>Награды события</h3>
    {rewards.map(([m,label])=>{const n=Number(m),done=claimed.includes(n);return <div className="li" key={m}><div className="g"><b>{m} очков</b><span className="mut">{label}</span></div>{done?<span className="ok">Получено</span>:<button className="btn sec" style={{width:"auto",padding:"8px 10px",margin:0}} disabled={busy||data.points<n} onClick={()=>claimReward(n)}>Забрать</button>}</div>;})}
    <label>Навык для награды +1% / +3%</label><select value={skill} onChange={e=>setSkill(e.target.value)}><option value="strike">Удар</option><option value="defence">Защита</option><option value="grap">Борьба</option><option value="stam">Выносливость</option></select>
    </>}
    {message&&<p className="mut">{message}</p>}
  </div>;
}


function MusicPlayer() {
  const [state,setState]=useState<any>(null);
  const [playing,setPlaying]=useState(false);
  const audio=React.useRef<HTMLAudioElement|null>(null);
  const refresh=()=>api("/music/state").then(setState).catch(()=>setState(null));
  useEffect(()=>{refresh();const changed=()=>refresh();window.addEventListener("vttk-music-updated",changed);return ()=>window.removeEventListener("vttk-music-updated",changed);},[]);
  useEffect(()=>{if(audio.current) audio.current.volume=0.35;},[state?.available]);
  if(!state?.available) return null;
  const toggle=async()=>{const el=audio.current;if(!el)return;if(el.paused){try{await el.play();}catch{setPlaying(false);}}else el.pause();};
  return <div className="music-player"><audio ref={audio} src="/api/music/file" preload="none" loop onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} /><button type="button" className="music-toggle" onClick={toggle} aria-label={playing?"Пауза":"Воспроизвести"}>{playing?"Ⅱ":"▶"}</button><span className="music-name">{state.name||"Музыка VTTK"}</span><input aria-label="Громкость" type="range" min="0" max="1" step="0.05" defaultValue="0.35" onChange={e=>{if(audio.current)audio.current.volume=Number(e.target.value);}} /></div>;
}

function MusicAdmin() {
  const [file,setFile]=useState<File|null>(null);const [current,setCurrent]=useState<any>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
  const refresh=()=>api("/music/state").then(setCurrent).catch(()=>setCurrent(null));
  useEffect(()=>{refresh();},[]);
  const upload=async()=>{if(!file)return;if(file.size>25*1024*1024){setMessage("Максимальный размер — 25 МБ");return;}setBusy(true);setMessage("");try{const res=await fetch("/api/music/upload",{method:"POST",headers:{"X-Init-Data":initData,"X-Dev-User":localStorage.getItem("devUser")||"","Content-Type":file.type||"audio/mpeg","X-File-Name":encodeURIComponent(file.name)},body:file});const data=await res.json().catch(()=>({}));if(!res.ok)throw new Error(data.error||"Не удалось загрузить музыку");setMessage("Музыка подключена");setFile(null);const input=document.getElementById("vttkMusicFile") as HTMLInputElement|null;if(input)input.value="";await refresh();window.dispatchEvent(new Event("vttk-music-updated"));}catch(e:any){setMessage(e.message||"Ошибка загрузки");}finally{setBusy(false);}};
  const remove=async()=>{setBusy(true);setMessage("");try{await api("/music/delete",{});await refresh();window.dispatchEvent(new Event("vttk-music-updated"));setMessage("Музыка отключена");}catch(e:any){setMessage(e.message);}finally{setBusy(false);}};
  return <div className="music-admin"><b>Фоновая музыка</b><p className="mut">{current?.available?"Сейчас: "+current.name:"Музыка не загружена"}</p><input id="vttkMusicFile" type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,.mp3,.m4a,.aac,.wav" onChange={e=>setFile(e.target.files?.[0]||null)} /><button className="btn sec" disabled={!file||busy} onClick={upload}>{busy?"Загрузка…":"Загрузить музыку"}</button>{current?.available&&<button className="btn gray" disabled={busy} onClick={remove}>Отключить музыку</button>}{message&&<p className="mut">{message}</p>}</div>;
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
  const [botMode,setBotMode]=useState("spar");
  const [inviteMode,setInviteMode]=useState("spar");
  const [username,setUsername]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [training,setTraining]=useState<any>(null);
  const [skill,setSkill]=useState("strike");
  const [active,setActive]=useState(false);
  const [round,setRound]=useState(0);
  const [failures,setFailures]=useState(0);
  const [target,setTarget]=useState(0);
  const [result,setResult]=useState<any>(null);
  const directions=["ВЕРХ","НИЗ","ЛЕВО","ПРАВО"];
  const skills:any={strike:"Удар",defence:"Защита",grap:"Борьба",stam:"Выносливость"};
  const refreshTraining=()=>api("/training/state").then(setTraining).catch((e:any)=>setMessage(e.message));
  useEffect(()=>{refreshTraining();},[]);
  const nextTarget=()=>setTarget(Math.floor(Math.random()*4));
  const beginSkill=async()=>{
    setBusy(true);setMessage("");setResult(null);
    try {
      await api("/training/start",{skill});
      setRound(0);setFailures(0);nextTarget();setActive(true);refreshTraining();
    } catch(e:any){setMessage(e.message);}
    finally{setBusy(false);}
  };
  const answer=(choice:number)=>{
    const misses=failures+(choice===target?0:1);
    if(round>=9){
      setActive(false);setBusy(true);setFailures(misses);
      api("/training/finish",{success:misses<=3,failures:misses,attempts:10})
        .then((r:any)=>{setResult(r);refreshTraining();load();})
        .catch((e:any)=>setMessage(e.message))
        .finally(()=>setBusy(false));
      return;
    }
    setFailures(misses);setRound(round+1);nextTarget();
  };
  const startBot=async()=>{
    setBusy(true);setMessage("");
    try { await api("/fight/bot",{mode:botMode}); await api("/holiday/task",{task:botMode}).catch(()=>{}); load(); }
    catch(e:any){setMessage(e.message);}
    finally{setBusy(false);}
  };
  const invite=async()=>{
    const to=username.trim().replace(/^@/,"");
    if(!to){setMessage("Введите Telegram-юзернейм соперника");return;}
    setBusy(true);setMessage("");
    try {
      const r=await api("/invite",{to,mode:inviteMode});
      setMessage(r.message||"Приглашение отправлено в Telegram");setUsername("");
    } catch(e:any){setMessage(e.message);}
    finally{setBusy(false);}
  };
  if(active) return <div className="card">
    <p className="mut">ТРЕНИРОВОЧНЫЙ РАУНД · {round+1}/10</p>
    <h2>{skills[skill]}</h2>
    <p className="mut">Нажми кнопку, которая совпадает с направлением на экране. Допускается не больше трёх ошибок.</p>
    <div style={{margin:"22px 0",padding:"28px 12px",borderRadius:20,background:"#101827",color:"#fff",textAlign:"center",fontSize:30,fontWeight:900,letterSpacing:2}}>{directions[target]}</div>
    <div className="grid">{directions.map((d,i)=><button key={d} className="btn sec" onClick={()=>answer(i)}>{d}</button>)}</div>
    <p className="mut">Ошибки: {failures} · Осталось раундов: {10-round}</p>
  </div>;
  return <div className="card">
    <h2>Тренировка бойца</h2>
    <p className="mut">Выбери навык и пройди 10 раундов на точность. При результате от 7 правильных ответов навык получает +2 до следующего боя. Официальный рекорд не меняется.</p>
    {training?.eligible ? <>
      <h3>Тренировка навыков</h3>
      {training.session?.completed ? <p className="ok">Тренировка на этот кард уже завершена.</p> : <>
        <label>Выбери навык</label>
        <select value={skill} onChange={e=>setSkill(e.target.value)} disabled={(training.session?.tries||0)>0}>
          <option value="strike">Удар</option><option value="defence">Защита</option><option value="grap">Борьба</option><option value="stam">Выносливость</option>
        </select>
        <p className="mut">Попыток на кард: {training.session?.tries||0} из {training.extraTraining?4:3}. Бонус: +2 к выбранному навыку.</p>
        <button className="btn" disabled={busy || (training.session?.tries||0)>=(training.extraTraining?4:3)} onClick={beginSkill}>{busy?"Подождите…":"Начать тренировку навыка"}</button>
      </>}
    </> : <div className="card" style={{margin:"12px 0",background:"#f4f7fc",boxShadow:"none"}}>
      <b>Тренировка навыков сейчас недоступна</b><p className="mut">{training?.reason||"Проверяем доступность…"}</p>
    </div>}
    {result && <p className={result.success?"ok":"bd"}>{result.success?"Успешно! Навык повышен на +2.":"Не получилось. Попробуй ещё раз, если остались попытки."}</p>}
    {message && <p className="mut">{message}</p>}
    <div style={{height:18}} />
    <h3>Спарринг</h3>
    <p className="mut">Тренировочная схватка с ботом. Она не влияет на официальный рекорд.</p>
    <label>Режим</label>
    <select value={botMode} onChange={e=>setBotMode(e.target.value)}><option value="spar">Спарринг</option><option value="grap">Схватка</option></select>
    <button className="btn" disabled={busy} onClick={startBot}>{busy?"Подождите…":"Начать схватку с ботом"}</button>
    <div style={{height:12}} />
    <h3>Вызвать пользователя</h3>
    <label>Telegram-юзернейм соперника</label>
    <input value={username} onChange={e=>setUsername(e.target.value)} placeholder="@username" autoCapitalize="none" />
    <label>Режим боя</label>
    <select value={inviteMode} onChange={e=>setInviteMode(e.target.value)}><option value="spar">Спарринг</option><option value="grap">Схватка</option></select>
    <button className="btn sec" disabled={busy} onClick={invite}>{busy?"Отправка…":"Отправить приглашение"}</button>
    <p className="mut" style={{fontSize:12}}>Сопернику придёт сообщение в Telegram. Он должен хотя бы один раз запустить бота VTTK.</p>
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

function CardTab({ st, call, setSheet, byId, setTab }: any) {
  const my = st.fighters.find((f:any)=>f.id===st.user?.fighter_id);
  const [page, setPage] = useState(0);
  const bouts = st.bouts.filter((b: any) => b.page === page);
  const addBout = () => setSheet(
    <>
      <h3>Новый бой</h3>
      <label>Боец 1</label><select id="a">{st.fighters.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <label>Боец 2</label><select id="b">{st.fighters.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
      <label>Значимость</label><select id="imp">
        <option>Прелим</option><option>Мейн-кард</option><option>Со-главный бой</option><option>Главный бой</option></select>
       <label>Гонорар боя</label><input id="boutPurse" type="number" min="0" defaultValue="20000"/>
      <label>Коэффициент бойца 1</label><input id="oddsA" type="number" min="1.01" max="20" step="0.01" defaultValue="1.80"/>
      <label>Коэффициент бойца 2</label><input id="oddsB" type="number" min="1.01" max="20" step="0.01" defaultValue="2.00"/>
       <label>Тип</label><select id="ttl"><option value="0">Обычный бой</option><option value="1">Титульный бой</option></select>
      <label>Название турнира</label><input id="tn" placeholder="VTTK 1" />
      <button className="btn" onClick={() => {
        const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
        call("/bout/add", { page, a: +v("a"), b: +v("b"), importance: v("imp"), title: v("ttl") === "1",
          purse: +v("boutPurse"), tournament: v("tn"), odds_a:+v("oddsA"), odds_b:+v("oddsB") });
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
      <label>Кто получил травму?</label>
      <select id="injured">
        <option value="">Никто</option>
        <option value={b.a_id}>{byId(b.a_id).name}</option>
        <option value={b.b_id}>{byId(b.b_id).name}</option>
      </select>
      <label>Сколько турниров пропустит?</label>
      <input id="injuryMiss" type="number" min="1" max="20" defaultValue="1" />
      <p className="mut">Если травмы нет, оставь «Никто». Срок будет уменьшаться при очистке карда.</p>
      <div className="row">
        <button className="btn" onClick={() => {
          const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
          call("/bout/result", { id: b.id, winner: +v("w"), method: v("m"), round: v("r"), time: v("t"),
            injured_fighter_id: v("injured") ? Number(v("injured")) : null, injury_miss: Number(v("injuryMiss")) });
        }}>Принять</button>
        <button className="btn gray" onClick={() => setSheet(null)}>Отказать</button>
      </div>
    </>
  );

  return <>
    <div className="card">
      <div style={{ display: "flex", alignItems: "center" }}>
        <h3>{page === 0 ? "Кард" : "Следующие карды"}</h3><button className="btn sec" style={{marginLeft:"auto"}} onClick={()=>setTab("extra")}>Фэнтези-кард</button>
      </div>
      <div style={{marginTop:8,padding:10,borderRadius:12,background:"var(--soft, rgba(80,120,180,.08))"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <b>Рейтинг прогнозистов</b>
          <span className="mut">Ваши очки: {st.myPredictionScore?.points||0}</span>
        </div>
        {(st.predictionScores||[]).slice(0,5).map((x:any,i:number)=><div className="li" key={x.username}><b>#{i+1}</b><div className="g"><b>@{x.username}</b><span className="mut">{x.points} очков · {x.correct_count} верных прогнозов</span></div></div>)}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn gray" onClick={() => setPage(Math.max(0, page - 1))}>‹ назад</button>
        <button className="btn gray" onClick={() => setPage(page + 1)}>вперёд ›</button>
      </div>
      {bouts.length ? bouts.map((b: any) => {
        const A = byId(b.a_id), B = byId(b.b_id);
        const prediction = (st.predictionSettings||[]).find((x:any)=>x.bout_id===b.id);
        const myPrediction = (st.myPredictions||[]).find((x:any)=>x.bout_id===b.id);
        const pickFighter = (fighter:any, odds:number) => setSheet(
          <>
            <h3>Прогноз на бой</h3>
            <p><b>{fighter.name}</b></p>
            <p className="mut">Коэффициент: {Number(odds).toFixed(2)}</p>
            <p className="mut">За верный прогноз начисляются очки рейтинга. Игровой баланс не списывается.</p>
            <button className="btn" onClick={()=>call("/predictions/pick",{bout_id:b.id,fighter_id:fighter.id})}>Подтвердить прогноз</button>
          </>
        );
        return (
          <div key={b.id} style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 10, marginTop: 10,
            textDecoration: b.cancelled ? "line-through" : "none" }}>
            <div className="mut" style={{ fontSize: 12 }}>{b.tournament || "Турнир"} · {b.importance}{b.is_title ? " · титульный" : ""}</div>
             <div className="mut" style={{fontSize:12}}>Гонорар боя: {money(b.purse||20000)}</div>
             {(b.weighin_a||b.weighin_b) && <p className="mut">Весогонка: {A.name} — {b.weighin_a||"не пройдена"} · {B.name} — {b.weighin_b||"не пройдена"}</p>}
             {st.admin && !b.winner_id && <div className="row">
               {!b.weighin_a && <button className="btn gray" onClick={()=>call("/admin/weighin/approve",{bout_id:b.id,fighter_id:A.id})}>Подтвердить вес: {A.name}</button>}
               {!b.weighin_b && <button className="btn gray" onClick={()=>call("/admin/weighin/approve",{bout_id:b.id,fighter_id:B.id})}>Подтвердить вес: {B.name}</button>}
             </div>}
             {(b.weighin_a==="3kg"||b.weighin_b==="3kg"||b.weighin_a==="poor_ready"||b.weighin_b==="poor_ready"||b.weighin_status==="poor") && <p className="bd">Перевес 3 кг. Администратор может отменить бой.</p>}
             {(b.weighin_a==="1.5kg"||b.weighin_b==="1.5kg") && <p className="mut">Перевес 1,5 кг: 30% виртуального гонорара будет передано сопернику после результата.</p>}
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
            <div style={{marginTop:10,padding:10,borderRadius:12,background:"var(--soft, rgba(80,120,180,.08))"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                <b>Прогнозы</b>
                <span className={prediction?.status==="open"?"ok":"mut"}>{prediction?.status==="open"?"Открыто":"Закрыто"}</span>
              </div>
              {prediction && <div className="mut" style={{fontSize:12,marginTop:4}}>Коэффициенты: {A.name} — {Number(prediction.odds_a).toFixed(2)} · {B.name} — {Number(prediction.odds_b).toFixed(2)}</div>}
              {myPrediction && <p className="mut" style={{margin:"6px 0"}}>Ваш прогноз: {byId(myPrediction.fighter_id)?.name||"—"}</p>}
              {!b.cancelled && !b.winner_id && !b.method && prediction?.status==="open" && <div className="row">
                <button className="btn sec" disabled={!my||my.id===A.id} onClick={()=>pickFighter(A,Number(prediction.odds_a))}>{A.name}</button>
                <button className="btn sec" disabled={!my||my.id===B.id} onClick={()=>pickFighter(B,Number(prediction.odds_b))}>{B.name}</button>
              </div>}
              {b.winner_id && <p className="mut" style={{margin:"6px 0 0"}}>Бой завершён. За верный прогноз начислены очки.</p>}
            </div>
            <div className="row">
              {st.admin && <>
                {!b.winner_id && !b.method && <button className="btn gray" onClick={() => result(b)}>Итог</button>}
                {!b.winner_id && !b.method && <button className="btn gray" onClick={()=>setSheet(
                  <>
                    <h3>Коэффициенты прогноза</h3>
                    <label>{A.name}</label><input id={"oddsA"+b.id} type="number" min="1.01" max="20" step="0.01" defaultValue={prediction?.odds_a??2}/>
                    <label>{B.name}</label><input id={"oddsB"+b.id} type="number" min="1.01" max="20" step="0.01" defaultValue={prediction?.odds_b??2}/>
                    <button className="btn" onClick={()=>call("/predictions/manage",{bout_id:b.id,odds_a:+(document.getElementById("oddsA"+b.id) as HTMLInputElement).value,odds_b:+(document.getElementById("oddsB"+b.id) as HTMLInputElement).value})}>Сохранить коэффициенты</button>
                    <button className="btn sec" onClick={()=>call("/predictions/manage",{bout_id:b.id,action:prediction?.status==="open"?"close":"open"})}>{prediction?.status==="open"?"Закрыть прогнозы":"Открыть прогнозы"}</button>
                  </>
                )}>Прогнозы</button>}
                <button className="btn gray" onClick={() => setSheet(
                  <>
                    <h3>Изменить бой</h3>
                    <label>Боец 1</label><select id={"ea"+b.id} defaultValue={b.a_id}>{st.fighters.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
                    <label>Боец 2</label><select id={"eb"+b.id} defaultValue={b.b_id}>{st.fighters.map((f:any)=><option key={f.id} value={f.id}>{f.name}</option>)}</select>
                    <label>Турнир</label><input id={"et"+b.id} defaultValue={b.tournament||""}/>
                    <label>Гонорар боя</label><input id={"bp"+b.id} type="number" min="0" defaultValue={b.purse||20000}/>
                    <label>Значимость</label><select id={"ei"+b.id} defaultValue={b.importance}>{["Прелим","Мейн-кард","Со-главный бой","Главный бой"].map(x=><option key={x}>{x}</option>)}</select>
                    <button className="btn" onClick={()=>call("/bout/update",{id:b.id,a_id:+(document.getElementById("ea"+b.id) as HTMLSelectElement).value,b_id:+(document.getElementById("eb"+b.id) as HTMLSelectElement).value,tournament:(document.getElementById("et"+b.id) as HTMLInputElement).value,purse:+(document.getElementById("bp"+b.id) as HTMLInputElement).value,importance:(document.getElementById("ei"+b.id) as HTMLSelectElement).value})}>Сохранить</button>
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


function WeightCampTab({st,my,load}:any) {
  const [template,setTemplate]=useState(st.campAiTemplate?.template||"");
  const [tactic,setTactic]=useState("");
  const [busy,setBusy]=useState(false);
  const [busyKey,setBusyKey]=useState("");
  const [message,setMessage]=useState("");
  const [result,setResult]=useState<any>(null);
  const selected=new Set((st.campAiSelections||[]).map((x:any)=>String(x.bout_id)+":"+String(x.fighter_id)));
  const activeBouts=(st.bouts||[]).filter((b:any)=>b.page===0&&!b.cancelled&&!b.winner_id&&!b.method&&["main","co-main","main event","co-main event","главный бой","со-главный бой"].includes(String(b.importance||"").toLowerCase()));
  const fighter=(id:number)=>(st.fighters||[]).find((x:any)=>Number(x.id)===Number(id));
  const toggle=async(boutId:number,fighterId:number,enabled:boolean)=>{
    const key=boutId+":"+fighterId;
    setBusyKey(key);
    try {
      await api("/camp/select",{bout_id:boutId,fighter_id:fighterId,selected:enabled});
      setMessage(enabled?"Боец выбран для весогонки":"Участник снят с весогонки");
      await load();
    } catch(e:any) { setMessage(e.message); }
    finally { setBusyKey(""); }
  };
  const submit=async()=>{
    if(tactic.trim().length<20){setMessage("Тактика должна содержать минимум 20 символов.");return;}
    setBusy(true);setMessage("ИИ готовит симуляцию боя…");setResult(null);
    try {
      const r:any=await api("/camp/ai-submit",{tactic});
      setResult(r.simulation);
      setMessage("Симуляция готова. Отправлено администраторам в Telegram: "+r.sent_to_admins);
    } catch(e:any) { setMessage("Ошибка: "+(e?.message||"не удалось запустить симуляцию")); }
    finally { setBusy(false); }
  };
  return <div className="card">
    <h3>Весогонка</h3>
    {st.admin&&<>
      <div style={{margin:"12px 0",padding:12,border:"1px solid var(--line)",borderRadius:12}}>
        <b>Шаблон симуляции</b>
        <textarea value={template} onChange={e=>setTemplate(e.target.value)} rows={5} maxLength={12000} placeholder="Критерии оценки тактики и симуляции"/>
        <div className="row">
          <button className="btn sec" onClick={()=>api("/camp/template",{template}).then(()=>setMessage("Шаблон сохранён")).catch((e:any)=>setMessage(e.message))}>Внести шаблон</button>
          <button className="btn gray" onClick={()=>api("/camp/template/delete",{}).then(()=>{setTemplate("");setMessage("Шаблон удалён");}).catch((e:any)=>setMessage(e.message))}>Удалить шаблон</button>
        </div>
      </div>
      <div style={{margin:"12px 0",padding:12,border:"1px solid var(--line)",borderRadius:12}}>
        <b>Участники весогонки</b>
        {!activeBouts.length&&<p className="mut">Нет активных главных и соглавных боёв.</p>}
        {activeBouts.map((b:any)=>{
          const a=fighter(b.a_id),c=fighter(b.b_id);
          return <div key={b.id} style={{padding:"10px 0",borderBottom:"1px solid var(--line)"}}>
            <b>{b.tournament||"Турнир"} · {b.importance}</b>
            {[a,c].filter(Boolean).map((f:any)=><div className="li" key={f.id}>
              <img src={f.img}/><div className="g"><b>{f.name}</b><span className="mut">{f.record}</span></div>
              <button className={selected.has(b.id+":"+f.id)?"btn gray":"btn sec"} style={{width:"auto",margin:0,padding:"8px 12px"}} disabled={busyKey===b.id+":"+f.id} onClick={()=>toggle(b.id,f.id,!selected.has(b.id+":"+f.id))}>{busyKey===b.id+":"+f.id?"…":selected.has(b.id+":"+f.id)?"Снять":"Выбрать"}</button>
            </div>)}
          </div>;
        })}
      </div>
    </>}
    {!my ? <p className="mut">Выбери бойца, чтобы отправить тактику.</p> : st.campAiSelected ? <>
      <p className="mut">Ты выбран администратором. Отправь тактику, и ИИ автоматически проведёт симуляцию боя.</p>
      <label>Тактика</label>
      <textarea value={tactic} onChange={e=>setTactic(e.target.value)} rows={6} maxLength={6000} placeholder="Опиши тактику бойца"/>
      <button className="btn" disabled={busy} onClick={submit}>{busy?"Симуляция…":"Отправить тактику и симулировать бой"}</button>
    </> : <p className="mut">Администратор ещё не выбрал тебя для весогонки.</p>}
    {result&&<div style={{marginTop:14,padding:12,border:"1px solid var(--line)",borderRadius:12}}>
      <b>{result.fighter} — {result.opponent}</b>
      <p className="ok">Победитель: {Number(result.winner_id)===Number(my?.id)?result.fighter:result.opponent} · {result.method}, {result.round} раунд</p>
      <p className="mut">Оценка тактики: {result.score}/100</p>
      <p>{result.simulation}</p>
    </div>}
    {message&&<p className="mut">{message}</p>}
  </div>;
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
      <button className="btn sec" onClick={() => { api("/quest/visit", { key: "hall" }); api("/holiday/task",{task:"hall"}).catch(()=>{}); api("/hall").then(h =>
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
            <div className="g"><b>{f.name}</b><span className="mut">{f.inj_type} · {f.inj_sev} · пропуск {f.inj_miss} турниров{f.inj_automatic ? " · автоматический срок" : ""}</span></div>
            {my?.id === f.id && !f.inj_automatic && <button className="btn sec" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
              onClick={() => call("/injury/heal")}>{money(f.inj_price)}</button>}
            {st.admin && <button className="btn gray" style={{ width: "auto", padding: "8px 10px", margin: 0 }}
              onClick={() => call("/injury/heal", { id: f.id })}>Удалить</button>}
          </div>)) : <p className="mut">Пусто</p>}</>
    )}>Лазарет</button>

    {st.admin && <div className="card admin-panel">
      <div className="admin-head"><div><span className="mut">CONTROL CENTER</span><h3>Панель управления</h3></div><span className="pill">ADMIN</span></div>
      <div className="admin-stats">
        <div><b>{st.fighters.length}</b><span>Бойцов</span></div>
        <div><b>{st.fighters.filter((f: any) => f.owner).length}</b><span>Участников</span></div>
        <div><b>{st.bouts.filter((b: any) => b.page === 0 && !b.winner_id && !b.cancelled).length}</b><span>Боёв в карде</span></div>
        <div><b>{injured.length}</b><span>В лазарете</span></div>
      </div>
      <p className="mut">Управление ростером, турнирами, бойцами и состоянием лиги.</p>
      <MusicAdmin />
      <button className="btn sec" onClick={() => setSheet(<RoleManager st={st} call={call} />)}>Управление ролями</button>
      <button className={st.maintenance ? "btn" : "btn sec"} onClick={() => setSheet(
        <><h3>{st.maintenance ? "Отключить технические работы?" : "Включить технические работы?"}</h3><p className="mut">{st.maintenance ? "Доступ к Mini App снова откроется всем пользователям." : "Для всех пользователей, кроме администраторов, Mini App будет закрыт."}</p><div className="row"><button className="btn" onClick={() => call("/admin/maintenance",{enabled:!st.maintenance})}>{st.maintenance ? "Открыть приложение" : "Включить режим"}</button><button className="btn gray" onClick={() => setSheet(null)}>Отмена</button></div></>
      )}>{st.maintenance ? "Отключить техработы" : "Технические работы"}</button>
      <p className={st.maintenance ? "bd" : "mut"}>{st.maintenance ? "Режим технических работ включён" : "Приложение доступно всем пользователям"}</p>
      {st.adminTakeRequests?.length>0 && <div className="card"><h4>Новые заявки <span className="bd">●</span></h4>{st.adminTakeRequests.map((r:any)=><div className="li" key={r.id}><div className="g"><b>@{r.username}</b><span className="mut">Хочет бойца: {r.fighter_name}</span></div><button className="btn sec" onClick={()=>call("/admin/take-request",{id:r.id,action:"accept"})}>Принять</button><button className="btn gray" onClick={()=>call("/admin/take-request",{id:r.id,action:"reject"})}>Отказать</button></div>)}</div>}
      {(st.role === "owner" || st.role === "chief_admin") && <button className="btn sec" onClick={() => api("/admin/audit").then(rows => setSheet(
        <><h3>Журнал действий</h3>{rows.length ? rows.map((x:any) => <div className="li" key={x.id}><div className="g"><b>@{x.actor}: {x.action}</b><span className="mut">@{x.target} · {x.details} · {x.created_at}</span></div></div>) : <p className="mut">Записей пока нет</p>}</>
      ))}>Журнал действий</button>}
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
        <><h3>Добавить весовую категорию</h3>
          <label>Название</label><input id="newCategoryTitle" placeholder="Например, Полусредний вес"/>
          <button className="btn" onClick={() => {const title=(document.getElementById("newCategoryTitle") as HTMLInputElement).value.trim();call("/weight-category/add",{title,key:"division-"+Date.now()});}}>Создать категорию</button>
        </>
      )}>Добавить весовую категорию</button>
      <button className="btn sec" onClick={() => pickFighter("Назначить чемпиона BMF", id => call("/admin/bmf",{fighter_id:id}))}>Назначить чемпиона BMF</button>
      {st.adminCategoryRequests?.length>0 && <div className="card"><h4>Заявки на повышение веса</h4>{st.adminCategoryRequests.map((r:any)=><div className="li" key={r.id}><div className="g"><b>{r.name}</b><span className="mut">{r.from_div} → {r.to_div}</span></div><button className="btn sec" onClick={()=>call("/admin/category-request",{id:r.id,action:"approve"})}>Принять</button><button className="btn gray" onClick={()=>call("/admin/category-request",{id:r.id,action:"reject"})}>Отказать</button></div>)}</div>}

      <button className="btn sec" onClick={() => setSheet(
        <><h3>Изменённые навыки</h3>{(st.adminSkillChanges||[]).length ? (st.adminSkillChanges||[]).map((x:any)=><div className="li" key={x.fighter_id+":"+x.skill}><div className="g"><b>{x.fighter_name}</b><span className="mut">{{strike:"Удар",defence:"Защита",grap:"Борьба",stam:"Выносливость"}[x.skill]}: {x.original_value} → {x.current_value}</span><span className="mut">Изменил @{x.modified_by}</span></div><button className="btn sec" style={{width:"auto",margin:0}} onClick={()=>setSheet(<><h3>Сбросить навыки {x.fighter_name}?</h3><p className="mut">После подтверждения значения вернутся к исходным.</p><div className="row"><button className="btn" onClick={()=>call("/admin/skills/reset",{fighter_id:x.fighter_id,action:"accept"})}>Принять</button><button className="btn gray" onClick={()=>call("/admin/skills/reset",{fighter_id:x.fighter_id,action:"reject"})}>Отказать</button></div></>)}>Сбросить</button></div>) : <p className="mut">Изменённых навыков нет.</p>}</>
      )}>Изменённые навыки {(st.adminSkillChanges||[]).length ? "· "+st.adminSkillChanges.length : ""}</button>
      <button className="btn sec" onClick={() => setSheet(
        <FighterEditor st={st} call={call} />
      )}>Редактировать профиль бойца</button>
      <button className="btn sec" onClick={() => setSheet(
        <><h3>Добавить бойца в ростер</h3>
          <label>Имя</label><input id="nn" />
          <label>Дивизион</label><select id="nd">{(st.categories||[{key:"light",title:"Лёгкий вес"},{key:"middle",title:"Средний вес"},{key:"heavy",title:"Тяжёлый вес"}]).map((x:any)=><option key={x.key} value={x.key}>{x.title}</option>)}</select>
          <label>Ссылка на фото</label><input id="ni" placeholder="https://..." />
          <label>Рекорд</label><input id="nr" defaultValue="0-0-0" />
          <label>Удар</label><input id="nstrike" type="number" defaultValue="60"/>
          <label>Защита</label><input id="ndefence" type="number" defaultValue="60"/>
          <label>Борьба</label><input id="ngrap" type="number" defaultValue="60"/>
          <label>Выносливость</label><input id="nstam" type="number" defaultValue="60"/>
          <label>Статус</label><input id="nstatus" defaultValue="Проспект"/>
          <button className="btn" onClick={() => {
            const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
            call("/admin/fighter/add", { name: v("nn"), div: v("nd"), img: v("ni"), record: v("nr"),strike:+v("nstrike"),defence:+v("ndefence"),grap:+v("ngrap"),stam:+v("nstam"),status:v("nstatus") });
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
          : <p className="mut">Пусто</p>}<button className="btn" onClick={()=>api("/notifications/read").then(()=>load())}>Отметить прочитанными</button></>))}>Уведомления {st.notificationCount>0 && <span className="bd">● {st.notificationCount}</span>}</button>
    </div>}
  </>;
}


function FighterEditor({ st, call, initialId }: any) {
  const [id, setId] = useState(String(initialId || st.fighters[0]?.id || ""));
  const f = st.fighters.find((x: any) => String(x.id) === id);
  const [v, setV] = useState<any>({});
  if (!f) return <p className="mut">В ростере пока нет бойцов.</p>;
  const value = (k: string) => v[k] !== undefined ? v[k] : (f[k] ?? "");
  const field = (label: string, key: string, type = "text") => (
    <label>{label}<input type={type} value={value(key)} onChange={e => setV((s: any) => ({...s, [key]: type === "number" ? Number(e.target.value) : e.target.value}))} /></label>
  );
  return <>
    <h3>Редактировать профиль бойца</h3>
    <label>Боец<select value={id} onChange={e => {setId(e.target.value);setV({});}}>
      {st.fighters.map((x: any) => <option key={x.id} value={x.id}>{x.name} · {x.div}</option>)}
    </select></label>
    {field("Имя", "name")}
    <label>Дивизион<select value={value("div")} onChange={e => setV((s: any) => ({...s,div:e.target.value}))}>
      {(st.categories||[{key:"light",title:"Лёгкий вес"},{key:"middle",title:"Средний вес"},{key:"heavy",title:"Тяжёлый вес"}]).map((x:any)=><option key={x.key} value={x.key}>{x.title}</option>)}
    </select></label>
    {field("Фото (URL)", "img")}
    {field("Рекорд", "record")}
    {field("Статус", "status")}
    {field("Рейтинг", "rank", "number")}
    {field("Удар (0–100)", "strike", "number")}
    {field("Защита (0–100)", "defence", "number")}
    {field("Борьба (0–100)", "grap", "number")}
    {field("Выносливость (0–100)", "stam", "number")}
    {field("Популярность", "popularity", "number")}
    {field("Баланс", "balance", "number")}
    <label>Чемпион<select value={String(value("champion") || 0)} onChange={e => setV((s: any) => ({...s,champion:Number(e.target.value)}))}>
      <option value="0">Нет</option><option value="1">Да</option>
    </select></label>
    <label>Чемпион BMF<select value={String(value("bmf_champion") || 0)} onChange={e => setV((s:any)=>({...s,bmf_champion:Number(e.target.value)}))}><option value="0">Нет</option><option value="1">Да</option></select></label>
    <button className="btn" onClick={() => call("/admin/fighter/update", {id:f.id,...v})}>Сохранить профиль</button>
  </>;
}



function AdminFighterProfile({fighter,st,call,setSheet}:any) {
  const [history,setHistory]=useState<any[]>([]);
  useEffect(()=>{api("/history",{id:fighter.id}).then(setHistory).catch(()=>setHistory([]));},[fighter.id]);
  const result=(x:any)=>x.win===1?"Победа":x.win===0?"Поражение":"Ничья";
  return <>
    <h3>{fighter.name}</h3>
    <div className="li"><img src={fighter.img}/><div className="g"><b>{fighter.record}</b><span className="mut">{fighter.div} · #{fighter.rank} · {fighter.status}</span><span className="mut">Удар {fighter.strike} · Защита {fighter.defence} · Борьба {fighter.grap} · Выносливость {fighter.stam}</span></div></div>
    {fighter.bmf_champion ? <p className="ok">Чемпион BMF</p> : null}
    {st.admin && <button className="btn" onClick={()=>setSheet(<FighterEditor st={st} call={call} initialId={fighter.id}/>) }>Изменить профиль</button>}
    <h4>История боёв</h4>
    {st.admin && <button className="btn sec" onClick={()=>setSheet(
      <><h3>Добавить бой в историю</h3>
        <label>Соперник</label><input id={"newOpp"+fighter.id}/>
        <label>Итог</label><select id={"newRes"+fighter.id}><option>Победа</option><option>Поражение</option><option>Ничья</option></select>
        <label>Способ</label><select id={"newMet"+fighter.id}>{["TKO","KO","SUB","DEC","SQ","DRAW"].map(v=><option key={v}>{v}</option>)}</select>
        <label>Раунд</label><input id={"newRound"+fighter.id}/>
        <label>Время</label><input id={"newTime"+fighter.id}/>
        <button className="btn" onClick={()=>call("/admin/history/add",{id:fighter.id,opponent:(document.getElementById("newOpp"+fighter.id) as HTMLInputElement).value,result:(document.getElementById("newRes"+fighter.id) as HTMLSelectElement).value,method:(document.getElementById("newMet"+fighter.id) as HTMLSelectElement).value,round:(document.getElementById("newRound"+fighter.id) as HTMLInputElement).value,time:(document.getElementById("newTime"+fighter.id) as HTMLInputElement).value})}>Добавить</button>
      </>
    )}>Добавить бой</button>}
    {history.length ? history.map((x:any)=><div className="li" key={x.id}><div className="g"><b>{x.opponent}</b><span className="mut">{result(x)} · {x.method} · {x.round}R {x.time}</span></div>
      {st.admin && <div className="row"><button className="btn sec" onClick={()=>setSheet(
        <><h3>Изменить запись</h3>
          <label>Соперник</label><input id={"op"+x.id} defaultValue={x.opponent}/>
          <label>Итог</label><select id={"res"+x.id} defaultValue={result(x)}><option>Победа</option><option>Поражение</option><option>Ничья</option></select>
          <label>Способ</label><select id={"met"+x.id} defaultValue={x.method}>{["TKO","KO","SUB","DEC","SQ","DRAW"].map(v=><option key={v}>{v}</option>)}</select>
          <label>Раунд</label><input id={"rnd"+x.id} defaultValue={x.round}/>
          <label>Время</label><input id={"tim"+x.id} defaultValue={x.time}/>
          <button className="btn" onClick={()=>call("/admin/history/update",{id:x.id,opponent:(document.getElementById("op"+x.id) as HTMLInputElement).value,result:(document.getElementById("res"+x.id) as HTMLSelectElement).value,method:(document.getElementById("met"+x.id) as HTMLSelectElement).value,round:(document.getElementById("rnd"+x.id) as HTMLInputElement).value,time:(document.getElementById("tim"+x.id) as HTMLInputElement).value})}>Сохранить</button>
        </>
      )}>Изменить</button><button className="btn gray" onClick={()=>call("/admin/history/delete",{id:x.id})}>Удалить</button></div>}
    </div>) : <p className="mut">История пуста</p>}
  </>;
}

function RoleManager({ st, call }: any) {
  const [rows, setRows] = useState<any[]>([]);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState(st.role === "admin" ? "moderator" : "admin");
  const [loading, setLoading] = useState(true);
  const refresh = () => api("/admin/roles", { action: "list" }).then(setRows).catch(() => setRows([])).finally(() => setLoading(false));
  useEffect(() => { refresh(); }, []);
  const roles: Record<string,string> = { owner:"Владелец", chief_admin:"Главный владелец", admin:"Администратор", moderator:"Модератор" };
  return <>
    <h3>Управление ролями</h3>
    <p className="mut">Назначайте доступ по Telegram username без символа @. Владелец защищён от изменения и снятия роли.</p>
    <label>Telegram username<input value={username} onChange={e => setUsername(e.target.value.replace(/^@/,""))} placeholder="username" /></label>
    <label>Роль<select value={role} onChange={e => setRole(e.target.value)}>
      {st.role === "owner" && <option value="chief_admin">Главный владелец</option>}
      {(st.role === "owner" || st.role === "chief_admin") && <option value="admin">Администратор</option>}
      <option value="moderator">Модератор</option>
    </select></label>
    <button className="btn" onClick={() => call("/admin/roles", { username, role })}>Выдать роль</button>
    <h4>Текущие роли</h4>
    {loading ? <p className="mut">Загрузка…</p> : rows.length ? rows.map(x => <div className="li" key={x.username}>
      <div className="g"><b>@{x.username}</b><span className="mut">{roles[x.role] || x.role}</span></div>
      {x.role !== "owner" && <button className="btn gray" style={{width:"auto",padding:"7px 10px",margin:0}} onClick={() => call("/admin/roles", { action:"remove", username:x.username })}>Снять</button>}
    </div>) : <p className="mut">Роли не найдены</p>}
  </>;
}


function P4PTab({ st, call, setSheet }: any) {
  const entries = (st.p4p || []).slice().sort((a:any,b:any)=>a.position-b.position);
  const byPosition = new Map(entries.map((x:any)=>[x.position,x]));
  const occupiedIds = new Set(entries.map((x:any)=>x.id));
  const add = () => setSheet(
    <>
      <h3>Добавить бойца</h3>
      <p className="mut">Выберите его место</p>
      <select id="p4pAddPosition" defaultValue="">
        <option value="" disabled>Место от 1 до 15</option>
        {Array.from({length:15},(_,i)=>i+1).map(n=><option key={n} value={n} disabled={byPosition.has(n)}>{n} место{byPosition.has(n) ? " · занято" : ""}</option>)}
      </select>
      <button className="btn" onClick={() => {
        const pos = Number((document.getElementById("p4pAddPosition") as HTMLSelectElement).value);
        if (!pos) return;
        setSheet(
          <>
            <h3>Выберите бойца для {pos}-го места</h3>
            {st.fighters.filter((f:any)=>!occupiedIds.has(f.id)).map((f:any)=>
              <div className="li" key={f.id} onClick={()=>call("/p4p/add",{position:pos,fighter_id:f.id})}>
                <img src={f.img}/><div className="g"><b>{f.name}</b><span className="mut">{f.record} · {DIV[f.div]}</span></div>
              </div>)}
          </>
        );
      }}>Продолжить</button>
    </>
  );
  const manage = () => setSheet(
    <>
      <h3>Изменить место бойца</h3>
      <p className="mut">Выберите бойца из рейтинга P4P</p>
      {entries.map((f:any)=><div className="li" key={f.id} onClick={()=>setSheet(
        <>
          <h3>{f.name}</h3>
          <button className="btn" onClick={()=>setSheet(
            <>
              <h3>Изменить место: {f.name}</h3>
              <select id="p4pMovePosition" defaultValue="">
                <option value="" disabled>Выберите свободное место</option>
                {Array.from({length:15},(_,i)=>i+1).map(n=><option key={n} value={n} disabled={byPosition.has(n)}>{n} место</option>)}
              </select>
              <button className="btn" onClick={()=>{
                const pos=Number((document.getElementById("p4pMovePosition") as HTMLSelectElement).value);
                if(pos) call("/p4p/move",{fighter_id:f.id,position:pos});
              }}>Сохранить место</button>
            </>
          )}>Изменить его место</button>
          <button className="btn red" onClick={()=>call("/p4p/remove",{fighter_id:f.id})}>Удалить бойца из рейтинга</button>
        </>
      )}>
        <img src={f.img}/><div className="g"><b>#{f.position} {f.name}</b><span className="mut">{f.record}</span></div>
      </div>)}
    </>
  );
  return <>
    <div className="card">
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
        <div><h3 style={{margin:0}}>Pound-for-Pound</h3><span className="mut">Общий рейтинг лучших бойцов · 15 мест</span></div>
        {st.admin && <button className="btn gray" style={{width:"auto",margin:0,padding:"8px 10px"}} onClick={manage}>Изменить</button>}
      </div>
      {Array.from({length:15},(_,i)=>i+1).map(pos=>{
        const f:any=byPosition.get(pos);
        return <div className="li" key={pos}>
          <b style={{width:24,textAlign:"center"}}>{pos}</b>
          {f ? <>
            <img src={f.img}/>
            <div className="g"><b>{f.name}</b><span className="mut">{f.record}{f.owner ? " · @"+f.owner : ""}</span></div>
          </> : <div className="g"><b className="mut">Свободное место</b><span className="mut">#{pos}</span></div>}
        </div>;
      })}
    </div>
    {st.admin && <button className="btn" onClick={add}>Добавить бойца</button>}
  </>;
}
