import React, { useEffect, useState } from "react";

export default function Fight({ ws, match, me, onEnd }: any) {
  const [m, setM] = useState(match);
  const [log, setLog] = useState<string[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    const h = (msg: any) => {
      if (msg.t === "round") { setM(msg.match); setLog(l => [...msg.log, ...l].slice(0, 30)); setPicked(null); }
      if (msg.t === "end") { setM(msg.match); setResult(msg); }
    };
    ws.handlers.push(h);
    return () => { ws.handlers = ws.handlers.filter((x: any) => x !== h); };
  }, [ws]);

  useEffect(() => {
    const i = setInterval(() => setLeft(Math.max(0, Math.round((m.endsAt - Date.now()) / 1000))), 500);
    return () => clearInterval(i);
  }, [m.endsAt]);

  const attacking = m.attacker === me;
  const options = attacking ? m.attackOptions : m.defenceOptions;
  const opp = m.a === me ? m.b : m.a;

  const send = (i: number) => { setPicked(i); ws.send(JSON.stringify({ t: "move", i })); };

  if (result) return (
    <div className="fight">
      <h2>{result.winner === me ? "Вы победили" : "Победитель: @" + result.winner}</h2>
      <p className="mut">{m.mode === "grap"
        ? `Счёт ${m.p[me]}:${m.p[opp]}` : `Здоровье ${m.hp[me]}% : ${m.hp[opp]}%`} · официальный рекорд не меняется</p>
      {opp === "vttk_bot" ? <button className="btn" onClick={() => onEnd(null)}>Завершить тренировку</button> :
        <><h3 style={{ marginTop: 16 }}>Оцените соперника</h3>
          <div className="row">
            <button className="btn" onClick={() => onEnd("up")}>👍 Лайк</button>
            <button className="btn gray" onClick={() => onEnd("down")}>👎 Дизлайк</button>
          </div></>}
    </div>
  );

  return (
    <div className="fight">
      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800 }}>
        <div>@{me}<div style={{ fontSize: 26 }}>{m.mode === "grap" ? m.p[me] : m.hp[me] + "%"}</div></div>
        <div style={{ textAlign: "center", fontSize: 12, color: "#8FA8E8" }}>
          {m.mode === "grap" ? "СХВАТКА" : "СПАРРИНГ"}
          <div style={{ fontSize: 18, color: "#fff" }}>
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>@{opp}<div style={{ fontSize: 26 }}>{m.mode === "grap" ? m.p[opp] : m.hp[opp] + "%"}</div></div>
      </div>

      <div className="log">{log.map((l, i) => <div key={i} style={{ padding: "4px 0", borderBottom: "1px solid #16255C" }}>{l}</div>)}</div>

      <b>{attacking ? "Выберите удар" : "Выберите защиту"}</b>
      <p className="mut">{attacking ? "Соперник выбирает блок. Если его защита не совпадёт с направлением удара, он теряет 15% здоровья." : "Угадайте направление удара соперника. Совпавшая защита полностью блокирует его."}</p>
      {options.map((o: string, i: number) => (
        <button key={i} className="opt" disabled={picked !== null}
          style={{ opacity: picked !== null && picked !== i ? .4 : 1 }}
          onClick={() => send(i)}>{i + 1}. {o}</button>
      ))}
      {picked !== null && <p className="mut" style={{ color: "#BFD0FF" }}>Ход принят. Ждём соперника…</p>}
      <button className="btn gray" onClick={() => { ws.send(JSON.stringify({ t: "leave" })); onEnd(null); }}>Сдаться и выйти</button>
    </div>
  );
}
