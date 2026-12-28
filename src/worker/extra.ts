import { tg, type Env } from "./auth";
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json"}});
const bad=(message:string,status=400)=>json({error:message},status);
const sponsors=["VTTK Energy","North Fightwear","Octagon Media","Iron Corner","Prime Recovery"];
const conditions=["finish_win","ko_win","bonus","two_takedowns"];
const titles:Record<string,string>={finish_win:"Выиграй досрочно",ko_win:"Выиграй нокаутом",bonus:"Получи бонус от администрации",two_takedowns:"Сделай не меньше 2 тейкдаунов"};
const kinds=[["best_fight","Лучший бой","bout"],["most_strikes","Больше всего ударов","bout"],["ko_fight","В каком бою будет нокаут","bout"],["sub_fight","В каком бою будет сабмишен","bout"],["most_takedowns","Больше всего тейкдаунов","bout"],["finish_count","Сколько будет досрочных","count"],["finish_or_decision","Чего будет больше: досрочных или решений","binary"],["split_decision","Будет ли раздельное решение","yesno"]] as const;

export async function ensureExtraSchema(db:D1Database){
 if(await db.prepare("SELECT version FROM app_schema_meta WHERE version=11").first<any>().catch(()=>null))return;
 const sql=[
 "CREATE TABLE IF NOT EXISTS fighter_change_log(username TEXT PRIMARY KEY,changed_at TEXT NOT NULL,fighter_id INTEGER)",
 "CREATE TABLE IF NOT EXISTS fighter_release_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,username TEXT NOT NULL,fighter_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TEXT DEFAULT(datetime('now')))",
 "CREATE TABLE IF NOT EXISTS fighter_sponsors(fighter_id INTEGER PRIMARY KEY,sponsor TEXT NOT NULL,condition TEXT NOT NULL,bout_id INTEGER,status TEXT NOT NULL DEFAULT 'active',created_at TEXT DEFAULT(datetime('now')))",
 "CREATE TABLE IF NOT EXISTS fighter_channels(fighter_id INTEGER PRIMARY KEY,username TEXT NOT NULL,channel TEXT NOT NULL,skill TEXT NOT NULL,next_threshold INTEGER NOT NULL DEFAULT 5,last_checked TEXT)",
 "CREATE TABLE IF NOT EXISTS fighter_channel_awards(fighter_id INTEGER NOT NULL,skill TEXT NOT NULL,awarded_count INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(fighter_id,skill))",
 "CREATE TABLE IF NOT EXISTS fantasy_cards(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_by TEXT NOT NULL,created_at TEXT DEFAULT(datetime('now')))",
 "CREATE TABLE IF NOT EXISTS fantasy_questions(id INTEGER PRIMARY KEY AUTOINCREMENT,card_id INTEGER NOT NULL,kind TEXT NOT NULL,title TEXT NOT NULL,options TEXT NOT NULL,correct_value TEXT,resolved INTEGER NOT NULL DEFAULT 0)",
 "CREATE TABLE IF NOT EXISTS fantasy_answers(id INTEGER PRIMARY KEY AUTOINCREMENT,question_id INTEGER NOT NULL,username TEXT NOT NULL,value TEXT NOT NULL,paid INTEGER NOT NULL DEFAULT 0,UNIQUE(question_id,username))",
 "CREATE TABLE IF NOT EXISTS fantasy_scores(username TEXT PRIMARY KEY,earned INTEGER NOT NULL DEFAULT 0,correct INTEGER NOT NULL DEFAULT 0)"
 ];
 for(const s of sql)await db.prepare(s).run();
 await db.prepare("UPDATE fighter_channels SET next_threshold=5 WHERE next_threshold=1000").run();
 await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES(11)").run();
}
async function notifyAdmins(db:D1Database,env:Env,message:string){
 await db.prepare("INSERT INTO notifications(text) VALUES(?)").bind(message).run();
 const rows=(await db.prepare("SELECT u.tg_id FROM admin_roles r JOIN users u ON u.username=r.username WHERE r.role IN('owner','chief_admin','admin') AND u.tg_id IS NOT NULL").all<any>()).results;
 for(const x of rows)await tg(env,"sendMessage",{chat_id:x.tg_id,text:message});
}
async function assignSponsor(db:D1Database,id:number){
 if(await db.prepare("SELECT 1 FROM fighter_sponsors WHERE fighter_id=?").bind(id).first())return;
 const sponsor=sponsors[Math.floor(Math.random()*sponsors.length)],condition=conditions[Math.floor(Math.random()*conditions.length)];
 await db.prepare("INSERT OR IGNORE INTO fighter_sponsors(fighter_id,sponsor,condition) VALUES(?,?,?)").bind(id,sponsor,condition).run();
}
export async function resolveSponsorForBout(db:D1Database,env:Env,boutId:number,winnerId:number|null,method:string){
 const b=await db.prepare("SELECT a_id,b_id FROM bouts WHERE id=?").bind(boutId).first<any>();if(!b)return;
 for(const id of [Number(b.a_id),Number(b.b_id)]){
  const c=await db.prepare("SELECT * FROM fighter_sponsors WHERE fighter_id=? AND status='active'").bind(id).first<any>();if(!c||Number(c.bout_id||0)===boutId)continue;
  const won=winnerId===id;
  if(method==="DRAW") continue;
  if(c.condition==="bonus"&&won) continue;
  const stats=await db.prepare("SELECT COALESCE(SUM(s.takedowns),0) td FROM broadcast_stats s JOIN broadcasts b ON b.id=s.broadcast_id WHERE b.bout_id=? AND s.fighter_id=?").bind(boutId,id).first<any>();
  const success=won&&(c.condition==="finish_win"?!["DEC","DRAW"].includes(method):c.condition==="ko_win"?["KO","TKO"].includes(method):c.condition==="two_takedowns"?Number(stats?.td||0)>=2:false);
  const amount=success?30000:(won?0:-10000);
  if(amount)await db.prepare("UPDATE fighters SET balance=MAX(0,balance+?) WHERE id=?").bind(amount,id).run();
  const u=await db.prepare("SELECT tg_id FROM users WHERE fighter_id=?").bind(id).first<any>();
  if(u?.tg_id&&amount)await tg(env,"sendMessage",{chat_id:u.tg_id,text:success?"Спонсор "+c.sponsor+": условие выполнено. Начислено 30 000.":"Спонсор "+c.sponsor+": поражение. Списано 10 000."});
  await db.prepare("UPDATE fighter_sponsors SET condition=?,status='active',bout_id=? WHERE fighter_id=?").bind(conditions[Math.floor(Math.random()*conditions.length)],boutId,id).run();
 }
}
const subscriberMilestones=[5,11,17,23,29,35,41,47,53,60,66];
async function checkChannelMilestones(db:D1Database,env:Env,f:any,c:any,username:string){
 const res=await fetch("https://api.telegram.org/bot"+env.BOT_TOKEN+"/getChatMemberCount?chat_id=@"+c.channel);
 const data:any=await res.json().catch(()=>({}));
 if(!data.ok)throw new Error("Добавь бота администратором публичного канала");
 const count=Number(data.result||0);
 let threshold=Number(c.next_threshold||5),awarded=0;
 while(subscriberMilestones.includes(threshold)&&count>=threshold){
  const skill=String(c.skill);
  const current=await db.prepare("SELECT awarded_count FROM fighter_channel_awards WHERE fighter_id=? AND skill=?").bind(f.id,skill).first<any>();
  const used=Number(current?.awarded_count||0);
  if(used<3){
   const col=({strike:"strike",defence:"defence",grap:"grap",stam:"stam"} as any)[skill];
   await db.batch([
    db.prepare("INSERT INTO fighter_channel_awards(fighter_id,skill,awarded_count) VALUES(?,?,1) ON CONFLICT(fighter_id,skill) DO UPDATE SET awarded_count=MIN(3,awarded_count+1)").bind(f.id,skill),
    db.prepare("UPDATE fighters SET "+col+"=MIN(100,"+col+"+1) WHERE id=?").bind(f.id)
   ]);
   awarded++;
  }
  const index=subscriberMilestones.indexOf(threshold);
  threshold=subscriberMilestones[index+1]||67;
 }
 await db.prepare("UPDATE fighter_channels SET next_threshold=?,last_checked=datetime('now') WHERE fighter_id=?").bind(threshold,f.id).run();
 if(awarded){
  const u=await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(username).first<any>();
  if(u?.tg_id)await tg(env,"sendMessage",{chat_id:u.tg_id,text:"Порог подписчиков достигнут ("+count+"). Навык "+c.skill+" повышен на +"+awarded+"%. Лимит навыка: 3%."});
 }
 return {count,next_threshold:threshold,awarded};
}
export async function handleExtra(path:string,env:Env,username:string,admin:boolean,body:any):Promise<Response|null>{
 if(!path.startsWith("/api/extra/"))return null;
 const db=env.DB,needAdmin=()=>{if(!admin)throw new Error("forbidden");};
 const me=async()=>{const f=await db.prepare("SELECT f.* FROM users u JOIN fighters f ON f.id=u.fighter_id WHERE u.username=? AND f.owner=?").bind(username,username).first<any>();if(!f)throw new Error("Сначала выберите бойца");return f;};
 try{switch(path){
 case "/api/extra/state":{
  const u=await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(username).first<any>(),fid=Number(u?.fighter_id||0);
  if(fid) await assignSponsor(db,fid);
  const sponsor=fid?await db.prepare("SELECT * FROM fighter_sponsors WHERE fighter_id=?").bind(fid).first<any>():null;
  let channel=fid?await db.prepare("SELECT * FROM fighter_channels WHERE fighter_id=?").bind(fid).first<any>():null;
  if(channel&&(!channel.last_checked||Date.now()-Date.parse(String(channel.last_checked).replace(" ","T")+"Z")>3600000)){
   await checkChannelMilestones(db,env,{id:fid},channel,username);
   channel=await db.prepare("SELECT * FROM fighter_channels WHERE fighter_id=?").bind(fid).first<any>();
  }
  if(channel){
   channel.awards=(await db.prepare("SELECT skill,awarded_count FROM fighter_channel_awards WHERE fighter_id=?").bind(fid).all<any>()).results;
  }
  const changeRequest=await db.prepare("SELECT * FROM fighter_release_requests WHERE username=? ORDER BY id DESC LIMIT 1").bind(username).first<any>();
  const changedAt=(await db.prepare("SELECT changed_at FROM fighter_change_log WHERE username=?").bind(username).first<any>())?.changed_at||null;
  const card=await db.prepare("SELECT * FROM fantasy_cards WHERE status='active' ORDER BY id DESC LIMIT 1").first<any>();
  const questions=card?(await db.prepare("SELECT * FROM fantasy_questions WHERE card_id=? ORDER BY id").bind(card.id).all<any>()).results:[];
  const answers=card?(await db.prepare("SELECT a.* FROM fantasy_answers a JOIN fantasy_questions q ON q.id=a.question_id WHERE q.card_id=? AND a.username=?").bind(card.id,username).all<any>()).results:[];
  const scores=(await db.prepare("SELECT * FROM fantasy_scores ORDER BY earned DESC,correct DESC LIMIT 30").all<any>()).results;
  const pending=admin?(await db.prepare("SELECT * FROM fighter_release_requests WHERE status='pending' ORDER BY id DESC").all<any>()).results:[];
  const sponsorRequests=admin?(await db.prepare("SELECT s.*,f.name AS fighter_name,f.owner FROM fighter_sponsors s JOIN fighters f ON f.id=s.fighter_id WHERE s.condition='bonus' AND s.status='active' ORDER BY f.name").all<any>()).results:[];
  const clubData=admin?(await db.prepare("SELECT c.id,c.name,c.points,m.username,m.fighter_id,f.name fighter_name FROM clubs c LEFT JOIN club_members m ON m.club_id=c.id LEFT JOIN fighters f ON f.id=m.fighter_id ORDER BY c.name").all<any>()).results:[];
  const bouts=(await db.prepare("SELECT b.id,b.a_id,b.b_id,b.tournament,b.importance,fa.name a_name,fb.name b_name FROM bouts b JOIN fighters fa ON fa.id=b.a_id JOIN fighters fb ON fb.id=b.b_id WHERE b.cancelled=0 ORDER BY b.page,b.id").all<any>()).results;
  const allCards=admin?(await db.prepare("SELECT * FROM fantasy_cards ORDER BY id DESC LIMIT 10").all<any>()).results:[];
  return json({sponsor,channel,changeRequest,changedAt,sponsorRequests,card,questions:questions.map((q:any)=>({...q,options:JSON.parse(q.options||"[]")})),answers,scores,pending,clubData,bouts,allCards});
 }
 case "/api/extra/fighter/release-request":{
  const f=await me();if(await db.prepare("SELECT 1 FROM fighter_release_requests WHERE username=? AND status='pending'").bind(username).first())return bad("Заявка уже ожидает решения");
  const r=await db.prepare("INSERT INTO fighter_release_requests(username,fighter_id) VALUES(?,?)").bind(username,f.id).run();
  await notifyAdmins(db,env,"@"+username+" просит освободить бойца "+f.name+". Заявка №"+r.meta.last_row_id);return json({ok:true});
 }
 case "/api/extra/fighter/release-review":{
  needAdmin();const id=Number(body.id),action=String(body.action||"");if(!["accept","reject"].includes(action))return bad("Выберите действие");
  const r=await db.prepare("SELECT * FROM fighter_release_requests WHERE id=? AND status='pending'").bind(id).first<any>();if(!r)return bad("Заявка не найдена");
  const u=await db.prepare("SELECT tg_id,fighter_id FROM users WHERE username=?").bind(r.username).first<any>();
  if(action==="accept"){
   if(Number(u?.fighter_id)!==Number(r.fighter_id))return bad("Боец пользователя уже изменился");
   await db.batch([
    db.prepare("UPDATE fighters SET owner=NULL,record='0-0-0',balance=10000,status='Проспект',champion=0,bmf_champion=0,boost=NULL WHERE id=? AND owner=?").bind(r.fighter_id,r.username),
    db.prepare("UPDATE users SET fighter_id=NULL WHERE username=?").bind(r.username),
    db.prepare("DELETE FROM history WHERE fighter_id=?").bind(r.fighter_id),
    db.prepare("DELETE FROM items WHERE fighter_id=?").bind(r.fighter_id),
    db.prepare("DELETE FROM club_members WHERE fighter_id=?").bind(r.fighter_id),
    db.prepare("INSERT INTO fighter_change_log(username,changed_at,fighter_id) VALUES(?,datetime('now','-15 days'),?) ON CONFLICT(username) DO UPDATE SET changed_at=excluded.changed_at,fighter_id=excluded.fighter_id").bind(r.username,r.fighter_id)
   ]);
  }
  await db.prepare("UPDATE fighter_release_requests SET status=? WHERE id=?").bind(action==="accept"?"accepted":"rejected",id).run();
  if(u?.tg_id)await tg(env,"sendMessage",{chat_id:u.tg_id,text:action==="accept"?"Боец освобождён. Теперь можешь выбрать другого.":"Запрос на освобождение бойца отклонён."});return json({ok:true});
 }
 case "/api/extra/fighter/select":{
  const id=Number(body.fighter_id);if(!Number.isInteger(id))return bad("Выбери бойца");
  const u=await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(username).first<any>();if(u?.fighter_id)return bad("Сначала освободи текущего бойца через администратора");
  const log=await db.prepare("SELECT changed_at FROM fighter_change_log WHERE username=?").bind(username).first<any>();
  if(log?.changed_at&&Date.now()-Date.parse(String(log.changed_at).replace(" ","T")+"Z")<14*86400000)return bad("Повторная смена доступна через 14 дней");
  const take=await db.prepare("UPDATE fighters SET owner=? WHERE id=? AND owner IS NULL").bind(username,id).run();if(!take.meta.changes)return bad("Этот боец уже занят");
  await db.batch([db.prepare("UPDATE users SET fighter_id=? WHERE username=?").bind(id,username),db.prepare("INSERT INTO fighter_change_log(username,changed_at,fighter_id) VALUES(?,datetime('now'),?) ON CONFLICT(username) DO UPDATE SET changed_at=excluded.changed_at,fighter_id=excluded.fighter_id").bind(username,id)]);
  await assignSponsor(db,id);return json({ok:true});
 }
 case "/api/extra/sponsor/bonus":{
  needAdmin();const id=Number(body.fighter_id),c=await db.prepare("SELECT * FROM fighter_sponsors WHERE fighter_id=? AND status='active' AND condition='bonus'").bind(id).first<any>();if(!c)return bad("Нет активного условия «Получи бонус»");
  await db.batch([db.prepare("UPDATE fighters SET balance=balance+30000 WHERE id=?").bind(id),db.prepare("UPDATE fighter_sponsors SET condition=?,status='active' WHERE fighter_id=?").bind(conditions[Math.floor(Math.random()*conditions.length)],id)]);
  const u=await db.prepare("SELECT tg_id FROM users WHERE fighter_id=?").bind(id).first<any>();if(u?.tg_id)await tg(env,"sendMessage",{chat_id:u.tg_id,text:"Спонсор "+c.sponsor+": начислен бонус 30 000."});return json({ok:true});
 }
 case "/api/extra/channel/set":{
  const f=await me(),channel=String(body.channel||"").trim().replace(/^https?:\/\/(www\.)?t\.me\//i,"").replace(/^@/,"").replace(/\/$/,""),skill=String(body.skill||"");
  if(!/^[a-zA-Z0-9_]{5,32}$/.test(channel)||!["strike","defence","grap","stam"].includes(skill))return bad("Укажи публичный канал и навык");
  await db.prepare("INSERT INTO fighter_channels(fighter_id,username,channel,skill,next_threshold) VALUES(?,?,?,?,5) ON CONFLICT(fighter_id) DO UPDATE SET username=excluded.username,channel=excluded.channel,skill=excluded.skill,last_checked=NULL").bind(f.id,username,channel,skill).run();return json({ok:true});
 }
 case "/api/extra/channel/check":{
  const f=await me(),c=await db.prepare("SELECT * FROM fighter_channels WHERE fighter_id=?").bind(f.id).first<any>();if(!c)return bad("Сначала привяжи канал");
  const result=await checkChannelMilestones(db,env,f,c,username);return json({ok:true,...result});
 }
 case "/api/extra/fantasy/create":{
  needAdmin();const title=String(body.title||"").trim().slice(0,80),ids=Array.isArray(body.bout_ids)?[...new Set(body.bout_ids.map(Number))]:[];if(!title||ids.length<1||ids.length>3)return bad("Название и от 1 до 3 боёв обязательны");
  const rows=(await db.prepare("SELECT id FROM bouts WHERE id IN("+ids.map(()=>"?").join(",")+") AND cancelled=0").bind(...ids).all<any>()).results;if(rows.length!==ids.length)return bad("Бой не найден");
  await db.prepare("UPDATE fantasy_cards SET status='closed' WHERE status='active'").run();const r=await db.prepare("INSERT INTO fantasy_cards(title,created_by) VALUES(?,?)").bind(title,username).run();const cid=Number(r.meta.last_row_id);
  const boutOptions=ids.map((id:number)=>({id,label:"Бой #"+id}));
  for(const [kind,label,type] of kinds){const opts=type==="bout"?boutOptions:type==="count"?["0","1","2","3"]:type==="binary"?["Досрочных","Решений"]:["Да","Нет"];await db.prepare("INSERT INTO fantasy_questions(card_id,kind,title,options) VALUES(?,?,?,?)").bind(cid,kind,label,JSON.stringify(opts)).run();}
  return json({ok:true,id:cid});
 }
 case "/api/extra/fantasy/answer":{
  const id=Number(body.question_id),value=String(body.value||""),q=await db.prepare("SELECT q.*,c.status FROM fantasy_questions q JOIN fantasy_cards c ON c.id=q.card_id WHERE q.id=?").bind(id).first<any>();if(!q||q.status!=="active"||q.resolved)return bad("Прогноз закрыт");
  const opts=JSON.parse(q.options||"[]");if(!opts.some((x:any)=>String(typeof x==="object"?x.id:x)===value))return bad("Вариант не найден");
  await db.prepare("INSERT INTO fantasy_answers(question_id,username,value) VALUES(?,?,?) ON CONFLICT(question_id,username) DO UPDATE SET value=excluded.value,paid=0").bind(id,username,value).run();return json({ok:true});
 }
 case "/api/extra/fantasy/resolve":{
  needAdmin();const id=Number(body.question_id),value=String(body.correct_value||""),q=await db.prepare("SELECT * FROM fantasy_questions WHERE id=?").bind(id).first<any>();if(!q)return bad("Вкладка не найдена");
  const opts=JSON.parse(q.options||"[]");if(!opts.some((x:any)=>String(typeof x==="object"?x.id:x)===value))return bad("Неверный вариант");
  await db.prepare("UPDATE fantasy_questions SET correct_value=?,resolved=1 WHERE id=?").bind(value,id).run();
  const entries=(await db.prepare("SELECT * FROM fantasy_answers WHERE question_id=? AND paid=0").bind(id).all<any>()).results;
  for(const a of entries){if(a.value===value){await db.batch([
   db.prepare("UPDATE fighters SET balance=balance+10000 WHERE id=(SELECT fighter_id FROM users WHERE username=?)").bind(a.username),
   db.prepare("INSERT INTO fantasy_scores(username,earned,correct) VALUES(?,10000,1) ON CONFLICT(username) DO UPDATE SET earned=earned+10000,correct=correct+1").bind(a.username),
   db.prepare("UPDATE fantasy_answers SET paid=1 WHERE id=?").bind(a.id)
  ]);const u=await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(a.username).first<any>();if(u?.tg_id)await tg(env,"sendMessage",{chat_id:u.tg_id,text:"Верный прогноз фэнтези-карда. Начислено 10 000."});}else await db.prepare("UPDATE fantasy_answers SET paid=1 WHERE id=?").bind(a.id).run();}
  return json({ok:true});
 }
 case "/api/extra/fantasy/clear":{
  needAdmin();const id=Number(body.id||0);if(id)await db.prepare("UPDATE fantasy_cards SET status='closed' WHERE id=?").bind(id).run();else await db.prepare("UPDATE fantasy_cards SET status='closed' WHERE status='active'").run();return json({ok:true});
 }
 case "/api/extra/club/moderate":{
  needAdmin();const action=String(body.action||""),id=Number(body.club_id),target=String(body.username||"").replace(/^@/,"").trim().toLowerCase();if(!await db.prepare("SELECT 1 FROM clubs WHERE id=?").bind(id).first())return bad("Клуб не найден");
  if(action==="delete")await db.batch([db.prepare("DELETE FROM club_invites WHERE club_id=?").bind(id),db.prepare("DELETE FROM club_point_awards WHERE club_id=?").bind(id),db.prepare("DELETE FROM club_members WHERE club_id=?").bind(id),db.prepare("DELETE FROM clubs WHERE id=?").bind(id)]);
  else if(action==="kick"){if(!await db.prepare("SELECT 1 FROM club_members WHERE club_id=? AND username=?").bind(id,target).first())return bad("Участник не найден");await db.prepare("DELETE FROM club_members WHERE club_id=? AND username=?").bind(id,target).run();}
  else return bad("Неизвестное действие");return json({ok:true});
 }
 default:return bad("Not found",404);
 }}catch(e:any){return bad(e.message==="forbidden"?"Недоступно":String(e.message),e.message==="forbidden"?403:500);}
}
