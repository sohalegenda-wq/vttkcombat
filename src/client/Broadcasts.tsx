import React, { useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { PressConferencePanel } from "./Features";

const dateText = (value: string) => value ? new Date(value).toLocaleString("ru-RU", { dateStyle: "medium", timeStyle: "short" }) : "Время не указано";
const clock = (seconds: number) => {
  const n = Math.max(0, Math.floor(seconds || 0));
  return String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
};
const elapsed = (round: any, now: number) => Number(round?.elapsed_seconds || 0) +
  (round?.timer_running && round?.timer_started_at ? Math.max(0, Math.floor((now - Date.parse(round.timer_started_at.replace(" ", "T") + "Z")) / 1000)) : 0);

export function BroadcastsTab({ st, call, setSheet, load }: any) {
  const [actionStatus,setActionStatus] = useState<Record<number,string>>({});
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState<number | null>(null);
  const [roundView, setRoundView] = useState<Record<number, number>>({});
  const feedEnd = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const broadcasts = st.broadcasts || [];
  const rounds = st.broadcastRounds || [];
  const events = st.broadcastEvents || [];
  const fighter = (id: number) => st.fighters.find((x: any) => Number(x.id) === Number(id));
  const roundRows = (id: number) => rounds.filter((x: any) => Number(x.broadcast_id) === Number(id)).sort((a: any,b: any) => a.round_number-b.round_number);
  const eventRows = (id: number, number: number) => events.filter((x: any) => Number(x.broadcast_id) === Number(id) && Number(x.round_number) === Number(number)).sort((a: any,b: any) => a.id-b.id);
  useEffect(() => { if (expanded !== null) feedEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [events.length, expanded, roundView]);
  const fighterInfo = async (f: any) => {
    if (!f) return;
    const history = await api("/history", { id: f.id }).catch(() => []);
    setSheet(<>
      <h3>{f.name}</h3>
      <div className="li"><img src={f.img}/><div className="g"><b>{f.record}</b><span className="mut">{f.div} · #{f.rank} · {f.status}</span></div></div>
      <p className="mut">Удар {f.strike} · Защита {f.defence} · Борьба {f.grap} · Выносливость {f.stam}</p>
      <h4>История боёв</h4>
      {history.length ? history.map((x: any) => <div className="li" key={x.id}><div className="g"><b>{x.opponent}</b><span className="mut">{x.win===1?"Победа":x.win===0?"Поражение":"Ничья"} · {x.method} · {x.round}R {x.time}</span></div></div>) : <p className="mut">История пока пуста.</p>}
    </>);
  };
  const create = () => setSheet(<>
    <h3>Опубликовать бой</h3>
    <label>Бой</label>
    <select id="broadcastBout">{st.bouts.filter((b:any)=>!broadcasts.some((x:any)=>x.bout_id===b.id)).map((b:any)=><option key={b.id} value={b.id}>{fighter(b.a_id)?.name} vs {fighter(b.b_id)?.name} · {b.tournament||"Без турнира"}</option>)}</select>
    <label>Дата и время начала</label><input id="broadcastDate" type="datetime-local"/>
    <label>Количество раундов</label><select id="broadcastRounds">{[3,5].map(n=><option key={n} value={n}>{n} раундов</option>)}</select>
    <label>Статус поединка</label><select id="broadcastTitle"><option value="0">Обычный бой</option><option value="1">Титульный бой</option></select>
    <label>Название турнира</label><input id="broadcastTournament" placeholder="VTTK KOMBAT"/>
    <button className="btn" disabled={!st.bouts.some((b:any)=>!broadcasts.some((x:any)=>x.bout_id===b.id))} onClick={()=>{
      const v=(id:string)=>(document.getElementById(id) as HTMLInputElement).value;
      const date=new Date(v("broadcastDate"));
      if(!v("broadcastDate") || Number.isNaN(date.getTime())) return;
      call("/broadcast/create",{bout_id:Number(v("broadcastBout")),scheduled_at:date.toISOString(),rounds:Number(v("broadcastRounds")),is_title:Number(v("broadcastTitle")),tournament:v("broadcastTournament")});
    }}>Опубликовать</button>
  </>);
  if (!broadcasts.length) return <><div className="card">
    <h2>Трансляции</h2><p className="mut">Пока нет трансляций</p>
    {st.admin && <button className="btn" onClick={create}>Добавить бой</button>}
  </div><PressConferencePanel st={st} call={call} setSheet={setSheet}/></>;
  return <>
    <div className="admin-head"><div><div className="mut">VTTK KOMBAT</div><h3>Трансляции</h3></div>{st.admin && <button className="btn" style={{width:"auto",margin:0}} onClick={create}>Добавить бой</button>}</div>
    {broadcasts.map((item: any) => {
      const b=st.bouts.find((x:any)=>Number(x.id)===Number(item.bout_id));
      const a=b&&fighter(b.a_id), c=b&&fighter(b.b_id);
      if(!b||!a||!c) return null;
      const rs=roundRows(item.id), active=rs.find((x:any)=>x.status==="active");
      const selected=roundView[item.id] || (active?.round_number || rs[rs.length-1]?.round_number || 1);
      const feed=eventRows(item.id,selected);
      const live=item.status==="live", done=item.status==="finished";
      const currentSeconds=elapsed(active,now);
      return <article className="card" key={item.id}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}>
          <span className="mut">{item.tournament||b.tournament||"Турнир"} · {item.is_title?"ТИТУЛЬНЫЙ БОЙ":"ОБЫЧНЫЙ БОЙ"}</span>
          {live?<b className="bd">● LIVE</b>:done?<b className="ok">ЗАВЕРШЁН</b>:<b className="pill">ЗАПЛАНИРОВАН</b>}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:12,marginTop:14}}>
          {[a,c].map((f:any,i:number)=><React.Fragment key={f.id}>
            {i===1&&<b>VS</b>}
            <div style={{flex:1,textAlign:"center",minWidth:0}}>
              <img src={f.img} alt={f.name} style={{width:"100%",height:124,objectFit:"cover",objectPosition:"top",borderRadius:14,background:"#eaf0fb"}}/>
              <b style={{display:"block",marginTop:6}}>{f.name}</b>
            </div>
          </React.Fragment>)}
        </div>
        {!live&&!done&&<p className="mut" style={{textAlign:"center"}}>{dateText(item.scheduled_at)} · {item.rounds} раундов</p>}
        {!live&&!done&&<p className="mut" style={{textAlign:"center"}}>Бой начнётся в указанное время</p>}
        {live&&<div className="card" style={{textAlign:"center",background:"#101827",color:"#fff",margin:"12px 0"}}>
          <div className="mut" style={{color:"#aab7cf"}}>{active?"Раунд "+active.round_number:"LIVE"}</div>
          <div style={{fontSize:32,fontWeight:850,fontVariantNumeric:"tabular-nums"}}>{clock(currentSeconds)}</div>
        </div>}
        {done&&<div className="card" style={{margin:"12px 0"}}>
          <b>Итог боя</b>
          <p>{item.method==="DRAW"?"Ничья":fighter(item.winner_id)?.name+" победил"} · {item.method} · {item.finish_round} раунд · {item.finish_minute}</p>
        </div>}
        <button className="btn sec" onClick={()=>setSheet(<><h3>Подробнее о бойцах</h3><button className="btn sec" onClick={()=>fighterInfo(a)}>Профиль: {a.name}</button><button className="btn sec" onClick={()=>fighterInfo(c)}>Профиль: {c.name}</button></>)}>Подробнее о бойцах</button>
        {st.admin&&!live&&!done&&<>
          <div className="row">
            <button className="btn sec" onClick={()=>setSheet(<><h3>Изменить запланированный бой</h3><label>Дата и время</label><input id={"editBroadcastDate"+item.id} type="datetime-local" defaultValue={new Date(new Date(item.scheduled_at).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)}/><label>Раунды</label><select id={"editBroadcastRounds"+item.id} defaultValue={item.rounds}><option value="3">3</option><option value="5">5</option></select><button className="btn" onClick={()=>{const d=(document.getElementById("editBroadcastDate"+item.id) as HTMLInputElement).value;call("/broadcast/update",{id:item.id,scheduled_at:new Date(d).toISOString(),rounds:Number((document.getElementById("editBroadcastRounds"+item.id) as HTMLSelectElement).value)});}}>Сохранить</button></>)}>Изменить время</button>
            <button className="btn" onClick={()=>call("/broadcast/start",{id:item.id})}>Начать бой</button>
          </div>
          <button className="btn gray" onClick={()=>setSheet(<><h3>Удалить публикацию?</h3><button className="btn red" onClick={()=>call("/broadcast/delete",{id:item.id})}>Удалить бой</button></>)}>Удалить бой</button>
        </>}
        {live&&<>
          <div className="row">
            <button className="btn sec" onClick={()=>call("/broadcast/timer",{id:item.id,action:active?.timer_running?"pause":"resume"})}>{active?.timer_running?"Остановить таймер":"Запустить таймер"}</button>
            
          </div>
          {st.admin&&<div style={{marginTop:12}}>
            <label>Действие раунда {active?.round_number||1}</label>
            <textarea id={"broadcastAction"+item.id} rows={2} placeholder="Опишите действие бойцов"/>
            <button className="btn" onClick={async()=>{const el=document.getElementById("broadcastAction"+item.id) as HTMLTextAreaElement;const text=el.value.trim();if(!text||el.disabled)return;el.disabled=true;try{await api("/broadcast/event",{id:item.id,text});el.value="";setActionStatus(v=>({...v,[item.id]:"Действие добавлено"}));await load?.();}catch(e:any){setActionStatus(v=>({...v,[item.id]:e.message||"Не удалось добавить действие"}));}finally{el.disabled=false;}}}>Добавить действие</button>{actionStatus[item.id]&&<p className={actionStatus[item.id]==="Действие добавлено"?"ok":"bd"}>{actionStatus[item.id]}</p>}
            <div className="row"><button className="btn gray" onClick={()=>call("/broadcast/round/end",{id:item.id})}>Закончить раунд</button><button className="btn" onClick={()=>call("/broadcast/round/next",{id:item.id})}>Начать следующий раунд</button></div>
            <button className="btn sec" onClick={()=>setSheet(<><h3>Завершить бой</h3><label>Победитель</label><select id={"finishWinner"+item.id}><option value={a.id}>{a.name}</option><option value={c.id}>{c.name}</option><option value="draw">Ничья</option></select><label>Способ победы</label><select id={"finishMethod"+item.id}>{["KO","TKO","SUB","DEC","DQ","DRAW"].map(x=><option key={x}>{x}</option>)}</select><label>Раунд завершения</label><select id={"finishRound"+item.id}>{Array.from({length:item.rounds},(_,i)=>i+1).map(x=><option key={x}>{x}</option>)}</select><label>Минута / время</label><input id={"finishMinute"+item.id} placeholder="2:38"/><button className="btn" onClick={()=>{const winner=(document.getElementById("finishWinner"+item.id) as HTMLSelectElement).value;const method=(document.getElementById("finishMethod"+item.id) as HTMLSelectElement).value;call("/broadcast/finish",{id:item.id,winner_id:winner==="draw"?null:Number(winner),method:method==="DRAW"?"DRAW":method,finish_round:Number((document.getElementById("finishRound"+item.id) as HTMLSelectElement).value),finish_minute:(document.getElementById("finishMinute"+item.id) as HTMLInputElement).value});}}>Сохранить итог</button></>)}>Завершить бой</button>
          </div>}
        </>}
        {(live||done)&&rs.length>0&&<div style={{marginTop:14}}>
          <div className="sub">{rs.map((r:any)=><button key={r.id} className={selected===r.round_number?"on":""} onClick={()=>setRoundView((s:any)=>({...s,[item.id]:r.round_number}))}>{r.round_number} раунд</button>)}</div>
          {live||done?<div className="card" style={{margin:"8px 0",maxHeight:260,overflow:"auto"}}>
            <b>{selected} раунд</b>
            {feed.length?feed.map((ev:any)=><div className="li" key={ev.id}><b style={{fontVariantNumeric:"tabular-nums",minWidth:48}}>{clock(ev.elapsed_seconds)}</b><div className="g">{ev.description}</div></div>):<p className="mut">Действий пока нет.</p>}
            <div ref={feedEnd}/>
          </div>:null}
        </div>}
        {done&&<button className="btn gray" onClick={()=>setSheet(<><h3>Удалить бой из трансляций?</h3><button className="btn red" onClick={()=>call("/broadcast/delete",{id:item.id})}>Удалить</button></>)}>Удалить бой</button>}
      </article>;
    })}
    <PressConferencePanel st={st} call={call} setSheet={setSheet}/>
  </>;
}

const emptyStats = () => ({ strikes_success:0, strikes_total:0, sig_success:0, sig_total:0, control_seconds:0, takedowns:0, knockdowns:0, submission_attempts:0 });

export function StatisticsTab({ st, call, setSheet }: any) {
  const broadcasts=st.broadcasts||[];
  const stats=st.broadcastStats||[];
  const fighter=(id:number)=>st.fighters.find((x:any)=>Number(x.id)===Number(id));
  const edit=()=>setSheet(<StatsWizard st={st} call={call}/>);
  return <>
    <div className="admin-head"><div><div className="mut">VTTK KOMBAT</div><h3>Статистика</h3></div>{st.admin&&<button className="btn" style={{width:"auto",margin:0}} onClick={edit}>Внести статистику</button>}</div>
    {stats.length===0?<div className="card"><p className="mut">Пока нет опубликованной статистики</p></div>:broadcasts.map((b:any)=>{
      const rows=stats.filter((x:any)=>Number(x.broadcast_id)===Number(b.id));
      if(!rows.length)return null;
      const bout=st.bouts.find((x:any)=>Number(x.id)===Number(b.bout_id));
      return <div className="card" key={b.id}>
        <div className="mut">{b.tournament||bout?.tournament||"Турнир"}</div>
        <h4>{fighter(bout?.a_id)?.name} vs {fighter(bout?.b_id)?.name}</h4>
        {rows.map((x:any)=><div key={x.fighter_id} style={{paddingTop:12}}>
          <div className="li"><img src={fighter(x.fighter_id)?.img}/><div className="g"><b>{fighter(x.fighter_id)?.name}</b></div></div>
          <div className="mut">Удары: <b>{x.strikes_success}/{x.strikes_total}</b> · Акцентированные: <b>{x.sig_success}/{x.sig_total}</b></div>
          <div className="mut">Контроль в партере: <b>{clock(x.control_seconds)}</b></div>
          <div className="mut">Тейкдауны: <b>{x.takedowns}</b> · Нокдауны: <b>{x.knockdowns}</b> · Сабмишены: <b>{x.submission_attempts}</b></div>
        </div>)}
      </div>;
    })}
    {st.admin&&stats.length>0&&<button className="btn gray" onClick={()=>setSheet(<><h3>Очистить статистику?</h3><button className="btn red" onClick={()=>call("/broadcast-stats/clear",{})}>Очистить</button></>)}>Очистить статистику</button>}
  </>;
}

function StatsWizard({st,call}:any) {
  const available=(st.broadcasts||[]).filter((b:any)=>b.status==="finished"&&(st.bouts||[]).some((x:any)=>Number(x.id)===Number(b.bout_id)));
  const [broadcastId,setBroadcastId]=useState(String(available[0]?.id||""));
  const [step,setStep]=useState(0);
  const [first,setFirst]=useState<any>(emptyStats());
  const [second,setSecond]=useState<any>(emptyStats());
  const broadcast=available.find((x:any)=>String(x.id)===broadcastId);
  const bout=broadcast&&(st.bouts||[]).find((x:any)=>Number(x.id)===Number(broadcast.bout_id));
  const fighters=bout?[(st.fighters||[]).find((x:any)=>x.id===bout.a_id),(st.fighters||[]).find((x:any)=>x.id===bout.b_id)]:[];
  const current=step===0?first:second;
  const setCurrent=step===0?setFirst:setSecond;
  const fields:[string,string,boolean][]=[
    ["Удары · успешно","strikes_success",true],["Удары · всего","strikes_total",true],
    ["Акцентированные · успешно","sig_success",true],["Акцентированные · всего","sig_total",true],
    ["Контроль в партере (сек.)","control_seconds",false],["Тейкдауны","takedowns",false],
    ["Нокдауны","knockdowns",false],["Попытки сабмишена","submission_attempts",false]
  ];
  if(!available.length)return <p className="mut">Сначала опубликуйте бой в разделе «Трансляции».</p>;
  const update=(key:string,value:string)=>setCurrent((s:any)=>({...s,[key]:Math.max(0,Math.floor(Number(value)||0))}));
  const validate=(x:any)=>x.strikes_success<=x.strikes_total&&x.sig_success<=x.sig_total;
  return <>
    <h3>Внести статистику</h3>
    <label>Поединок</label><select value={broadcastId} onChange={e=>{setBroadcastId(e.target.value);setStep(0);setFirst(emptyStats());setSecond(emptyStats());}}>{available.map((x:any)=>{const b=(st.bouts||[]).find((q:any)=>q.id===x.bout_id);const a=(st.fighters||[]).find((f:any)=>f.id===b?.a_id),c=(st.fighters||[]).find((f:any)=>f.id===b?.b_id);return <option key={x.id} value={x.id}>{a?.name} vs {c?.name}</option>;})}</select>
    <h4 style={{marginTop:14}}>Статистика бойца: {fighters[step]?.name||"—"}</h4>
    {fields.map(([label,key])=><label key={key}>{label}<input type="number" min="0" value={current[key]} onChange={e=>update(key,e.target.value)}/></label>)}
    {!validate(current)&&<p className="bd">Успешные удары не могут превышать общее количество.</p>}
    {step===0?<button className="btn" disabled={!validate(first)} onClick={()=>setStep(1)}>Далее: второй боец</button>
      :<><button className="btn" disabled={!validate(second)} onClick={()=>call("/broadcast-stats/save",{broadcast_id:Number(broadcastId),fighters:[{fighter_id:fighters[0]?.id,...first},{fighter_id:fighters[1]?.id,...second}]})}>Принять и опубликовать</button><button className="btn gray" onClick={()=>setStep(0)}>Назад</button></>}
  </>;
}
