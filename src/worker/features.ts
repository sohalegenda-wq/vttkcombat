import { tg, type Env } from "./auth";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const bad = (message: string, status = 400) => json({ error: message }, status);
const seconds = [
  ["marcos","Маркос Хулио","Колумбия","Дерзкий стиль, жёсткая работа в стойке."],
  ["anatoly","Анатолий Трипичкин","Россия","Спокойный, работа по очкам и контроль."],
  ["angelo","Анджело Манагоньяс","Испания","Эмоциональный, предпочитает работу вторым номером."],
  ["gual","Гуаль Жулио","Франция","Думающий, работа по этажам и контроль."],
  ["mauricio","Маурисио Комбьясо","Италия","Анализирует бой и даёт советы."],
  ["victor","Виктор Соколов","Россия","Прагматик, дистанция и минимум риска."],
  ["luis","Луис Карденас","Мексика","Агрессор, давление и серии."],
  ["oleg","Олег Барсуков","Казахстан","Доминирование, переводы и контроль в партере."],
  ["kenji","Кенджи Мори","Япония","Техника, дистанция и работа по этажам."],
  ["ivan","Иван Кралич","Хорватия","Клинч, давление у сетки."],
  ["diego","Диего Сальваторе","Италия","Специалист по защите."]
] as const;

export async function handleFeatures(path: string, env: Env, username: string, admin: boolean, body: any): Promise<Response | null> {
  if (!path.startsWith("/api/features/")) return null;
  const db = env.DB;
  const needAdmin = () => { if (!admin) throw new Error("forbidden"); };
  const me = async () => {
    const row = await db.prepare("SELECT u.fighter_id,f.name AS fighter_name FROM users u JOIN fighters f ON f.id=u.fighter_id WHERE u.username=? AND f.owner=?").bind(username,username).first<any>();
    if (!row?.fighter_id) throw new Error("Сначала выберите бойца");
    return row;
  };
  try {
    switch (path) {
      case "/api/features/state": {
        const clubs = (await db.prepare("SELECT c.*,COUNT(m.fighter_id) AS members FROM clubs c LEFT JOIN club_members m ON m.club_id=c.id GROUP BY c.id ORDER BY c.points DESC,c.name").all()).results;
        const members = (await db.prepare("SELECT m.*,f.name,f.img,f.record,c.name AS club_name FROM club_members m JOIN fighters f ON f.id=m.fighter_id JOIN clubs c ON c.id=m.club_id ORDER BY c.name,f.name").all()).results;
        const requests = admin ? (await db.prepare("SELECT r.*,f.name AS fighter_name FROM club_requests r JOIN fighters f ON f.id=r.fighter_id WHERE r.status='pending' ORDER BY r.id DESC").all()).results : [];
        const myRequest = await db.prepare("SELECT id,name,status,created_at FROM club_requests WHERE username=? ORDER BY id DESC LIMIT 1").bind(username).first<any>();
        const myClub = await db.prepare("SELECT c.*,m.role FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.username=?").bind(username).first<any>();
        const invites = (await db.prepare("SELECT i.*,c.name AS club_name FROM club_invites i JOIN clubs c ON c.id=i.club_id WHERE i.to_username=? AND i.status='pending' ORDER BY i.id DESC").bind(username).all()).results;
        const myBout = await db.prepare("SELECT b.id,b.a_id,b.b_id FROM users u JOIN bouts b ON (b.a_id=u.fighter_id OR b.b_id=u.fighter_id) WHERE u.username=? AND b.page=0 AND b.cancelled=0 AND b.winner_id IS NULL AND b.method IS NULL ORDER BY b.id DESC LIMIT 1").bind(username).first<any>();
        const chosenSeconds = (await db.prepare("SELECT s.*,f.name AS fighter_name FROM bout_seconds s JOIN fighters f ON f.id=s.fighter_id ORDER BY s.bout_id DESC").all()).results;
        const posts = (await db.prepare("SELECT * FROM journalism_posts ORDER BY id DESC").all()).results;
        const journalReactions = (await db.prepare("SELECT r.*,f.name AS fighter_name FROM journalism_reactions r JOIN fighters f ON f.id=r.fighter_id ORDER BY r.id").all()).results;
        const journalComments = (await db.prepare("SELECT c.*,f.name AS fighter_name FROM journalism_comments c JOIN fighters f ON f.id=c.fighter_id ORDER BY c.id").all()).results;
        const conferences = (await db.prepare("SELECT p.*,b.bout_id,b.tournament FROM press_conferences p JOIN broadcasts b ON b.id=p.broadcast_id ORDER BY p.id DESC LIMIT 30").all()).results;
        const messages = (await db.prepare("SELECT * FROM press_conference_messages ORDER BY id").all()).results;
        const selectedFighters = (await db.prepare("SELECT * FROM press_conference_fighters").all()).results;
        return json({ clubs, members, requests, myRequest, myClub, invites, myBout, seconds: seconds.map(([key,name,country,style])=>({key,name,country,style})), chosenSeconds, posts, journalReactions, journalComments, conferences, messages, selectedFighters });
      }
      case "/api/features/club/request": {
        const f = await me();
        if (await db.prepare("SELECT 1 FROM club_members WHERE username=?").bind(username).first()) return bad("Ты уже состоишь в клубе");
        const name = String(body.name || "").trim().replace(/\s+/g," ");
        if (name.length < 3 || name.length > 32) return bad("Название клуба: от 3 до 32 символов");
        if (await db.prepare("SELECT 1 FROM club_requests WHERE username=? AND status='pending'").bind(username).first()) return bad("Заявка уже отправлена");
        if (await db.prepare("SELECT 1 FROM clubs WHERE name=? COLLATE NOCASE").bind(name).first()) return bad("Клуб с таким названием уже существует");
        await db.prepare("INSERT INTO club_requests(username,fighter_id,name) VALUES(?,?,?)").bind(username,f.fighter_id,name).run();
        await db.prepare("INSERT INTO notifications(text) VALUES(?)").bind("Заявка на создание клуба: "+name+" · @"+username).run();
        return json({ok:true});
      }
      case "/api/features/club/request-review": {
        needAdmin();
        const id=Number(body.id), action=String(body.action||"");
        const req=await db.prepare("SELECT * FROM club_requests WHERE id=? AND status='pending'").bind(id).first<any>();
        if (!req || !["accept","reject"].includes(action)) return bad("Заявка не найдена");
        if (action==="accept") {
          const current=await db.prepare("SELECT 1 FROM users u JOIN fighters f ON f.id=u.fighter_id WHERE u.username=? AND u.fighter_id=? AND f.owner=?").bind(req.username,req.fighter_id,req.username).first();
          const existing=await db.prepare("SELECT 1 FROM club_members WHERE username=? OR fighter_id=?").bind(req.username,req.fighter_id).first();
          if (!current || existing) return bad("Заявка устарела: боец уже изменён или состоит в клубе");
          await db.batch([
            db.prepare("INSERT INTO clubs(name,owner_username) VALUES(?,?)").bind(req.name,req.username),
            db.prepare("INSERT INTO club_members(fighter_id,club_id,username,role) VALUES(?,(SELECT id FROM clubs WHERE name=?),?,'owner')").bind(req.fighter_id,req.name,req.username),
            db.prepare("UPDATE club_requests SET status='accepted' WHERE id=?").bind(id)
          ]);
        } else await db.prepare("UPDATE club_requests SET status='rejected' WHERE id=?").bind(id).run();
        const requester=await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(req.username).first<any>();
        if(requester?.tg_id) await tg(env,"sendMessage",{chat_id:requester.tg_id,text:action==="accept"?"Заявка на создание клуба «"+req.name+"» одобрена. Ты владелец клуба.":"Заявка на создание клуба «"+req.name+"» отклонена."});
        return json({ok:true});
      }
      case "/api/features/club/invite": {
        const f=await me(), target=String(body.username||"").replace(/^@/,"").trim().toLowerCase();
        const club=await db.prepare("SELECT c.*,m.role FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.username=?").bind(username).first<any>();
        if (!club || club.owner_username!==username) return bad("Приглашать может только владелец клуба");
        if (!target || target===username) return bad("Укажи другого игрока");
        if (Number((await db.prepare("SELECT COUNT(*) AS n FROM club_members WHERE club_id=?").bind(club.id).first<any>())?.n)>=5) return bad("В клубе уже максимум 5 бойцов");
        const u=await db.prepare("SELECT u.fighter_id FROM users u JOIN fighters f ON f.id=u.fighter_id WHERE u.username=? AND f.owner=?").bind(target,target).first<any>();
        if (!u?.fighter_id) return bad("Игрок ещё не выбрал бойца");
        if (await db.prepare("SELECT 1 FROM club_members WHERE username=? OR fighter_id=?").bind(target,u.fighter_id).first()) return bad("Игрок уже состоит в клубе");
        if(await db.prepare("SELECT 1 FROM club_invites WHERE club_id=? AND to_username=? AND status='pending'").bind(club.id,target).first()) return bad("Приглашение уже отправлено");
        await db.prepare("INSERT INTO club_invites(club_id,from_username,to_username) VALUES(?,?,?)").bind(club.id,username,target).run();
        const targetUser=await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(target).first<any>();
        if(targetUser?.tg_id) await tg(env,"sendMessage",{chat_id:targetUser.tg_id,text:"Тебя пригласили в клуб «"+club.name+"» VTTK KOMBAT. Открой приложение, чтобы принять или отклонить приглашение."});
        return json({ok:true});
      }
      case "/api/features/club/invite-answer": {
        const id=Number(body.id), action=String(body.action||"");
        const invite=await db.prepare("SELECT * FROM club_invites WHERE id=? AND to_username=? AND status='pending'").bind(id,username).first<any>();
        if (!invite || !["accept","reject"].includes(action)) return bad("Приглашение не найдено");
        if (action==="accept") {
          const f=await me();
          if (await db.prepare("SELECT 1 FROM club_members WHERE username=? OR fighter_id=?").bind(username,f.fighter_id).first()) return bad("Ты уже состоишь в клубе");
          const count=Number((await db.prepare("SELECT COUNT(*) AS n FROM club_members WHERE club_id=?").bind(invite.club_id).first<any>())?.n||0);
          if (count>=5) return bad("В клубе больше нет мест");
          await db.prepare("INSERT INTO club_members(fighter_id,club_id,username) VALUES(?,?,?)").bind(f.fighter_id,invite.club_id,username).run();
        }
        await db.prepare("UPDATE club_invites SET status=? WHERE id=?").bind(action==="accept"?"accepted":"rejected",id).run();
        return json({ok:true});
      }
      case "/api/features/club/delete": {
        const club=await db.prepare("SELECT c.id,c.name FROM clubs c WHERE c.owner_username=? AND EXISTS(SELECT 1 FROM club_members m WHERE m.club_id=c.id AND m.username=? AND m.role='owner')").bind(username,username).first<any>();
        if (!club) return bad("Удалить клуб может только его владелец");
        await db.batch([
          db.prepare("DELETE FROM club_invites WHERE club_id=?").bind(club.id),
          db.prepare("DELETE FROM club_point_awards WHERE club_id=?").bind(club.id),
          db.prepare("DELETE FROM club_members WHERE club_id=?").bind(club.id),
          db.prepare("DELETE FROM clubs WHERE id=?").bind(club.id)
        ]);
        return json({ok:true});
      }
      case "/api/features/club/leave": {
        const club=await db.prepare("SELECT c.*,m.fighter_id,m.role FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.username=?").bind(username).first<any>();
        if (!club) return bad("Ты не состоишь в клубе");
        if (club.role==="owner") {
          const next=await db.prepare("SELECT username FROM club_members WHERE club_id=? AND username<>? ORDER BY joined_at,fighter_id LIMIT 1").bind(club.id,username).first<any>();
          if (next) {
            await db.batch([
              db.prepare("UPDATE clubs SET owner_username=? WHERE id=?").bind(next.username,club.id),
              db.prepare("UPDATE club_members SET role='owner' WHERE club_id=? AND username=?").bind(club.id,next.username),
              db.prepare("DELETE FROM club_members WHERE username=?").bind(username)
            ]);
            const nextUser=await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(next.username).first<any>();
            if(nextUser?.tg_id) await tg(env,"sendMessage",{chat_id:nextUser.tg_id,text:"Ты стал владельцем клуба «"+club.name+"»: прежний владелец покинул клуб."});
          } else {
            await db.batch([
              db.prepare("DELETE FROM club_invites WHERE club_id=?").bind(club.id),
              db.prepare("DELETE FROM club_point_awards WHERE club_id=?").bind(club.id),
              db.prepare("DELETE FROM club_members WHERE club_id=?").bind(club.id),
              db.prepare("DELETE FROM clubs WHERE id=?").bind(club.id)
            ]);
          }
        } else await db.prepare("DELETE FROM club_members WHERE username=?").bind(username).run();
        return json({ok:true});
      }
      case "/api/features/club/kick": {
        const club=await db.prepare("SELECT c.id,c.owner_username FROM clubs c JOIN club_members m ON m.club_id=c.id WHERE m.username=?").bind(username).first<any>();
        const target=String(body.username||"").replace(/^@/,"").trim().toLowerCase();
        if (!club || club.owner_username!==username || !target || target===username) return bad("Недоступно");
        await db.prepare("DELETE FROM club_members WHERE club_id=? AND username=? AND role!='owner'").bind(club.id,target).run();
        return json({ok:true});
      }
      case "/api/features/seconds/clear": {
        needAdmin();
        const boutId=Number(body.bout_id), fighterId=Number(body.fighter_id);
        if (!Number.isInteger(boutId) || !Number.isInteger(fighterId)) return bad("Некорректный боец или бой");
        const result=await db.prepare("DELETE FROM bout_seconds WHERE bout_id=? AND fighter_id=?").bind(boutId,fighterId).run();
        if (!result.meta.changes) return bad("Выбор секунданта не найден");
        return json({ok:true});
      }
      case "/api/features/seconds/select": {
        const f=await me(), boutId=Number(body.bout_id), key=String(body.second_key||"");
        if (!seconds.some(x=>x[0]===key)) return bad("Выбери секунданта из списка");
        const bout=await db.prepare("SELECT * FROM bouts WHERE id=? AND page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL AND (a_id=? OR b_id=?)").bind(boutId,f.fighter_id,f.fighter_id).first<any>();
        if (!bout) return bad("Этот бой тебе не назначен");
        if (!await db.prepare("SELECT 1 FROM club_members WHERE fighter_id=?").bind(f.fighter_id).first()) return bad("Секунданта можно выбрать только участнику клуба");
        const opponent=bout.a_id===f.fighter_id?bout.b_id:bout.a_id;
        if (await db.prepare("SELECT 1 FROM bout_seconds WHERE bout_id=? AND fighter_id=? AND second_key=?").bind(boutId,opponent,key).first()) return bad("Соперник уже выбрал этого секунданта");
        try {
          await db.prepare("INSERT INTO bout_seconds(bout_id,fighter_id,second_key,username) VALUES(?,?,?,?) ON CONFLICT(bout_id,fighter_id) DO UPDATE SET second_key=excluded.second_key,username=excluded.username").bind(boutId,f.fighter_id,key,username).run();
        } catch { return bad("Соперник уже выбрал этого секунданта"); }
        return json({ok:true});
      }
      case "/api/features/journal/react": {
        const f=await me(), postId=Number(body.post_id), reaction=String(body.reaction||"");
        if (!Number.isInteger(postId) || !["👍","❤️","🔥","👏","😂"].includes(reaction)) return bad("Выбери реакцию");
        if (!await db.prepare("SELECT 1 FROM journalism_posts WHERE id=?").bind(postId).first()) return bad("Публикация не найдена");
        await db.prepare("INSERT INTO journalism_reactions(post_id,username,fighter_id,reaction) VALUES(?,?,?,?) ON CONFLICT(post_id,username) DO UPDATE SET fighter_id=excluded.fighter_id,reaction=excluded.reaction,created_at=datetime('now')").bind(postId,username,f.fighter_id,reaction).run();
        return json({ok:true});
      }
      case "/api/features/journal/comment": {
        const f=await me(), postId=Number(body.post_id), text=String(body.text||"").trim();
        if (!Number.isInteger(postId) || !text || text.length>500) return bad("Комментарий должен содержать от 1 до 500 символов");
        if (!await db.prepare("SELECT 1 FROM journalism_posts WHERE id=?").bind(postId).first()) return bad("Публикация не найдена");
        await db.prepare("INSERT INTO journalism_comments(post_id,username,fighter_id,text) VALUES(?,?,?,?)").bind(postId,username,f.fighter_id,text).run();
        return json({ok:true});
      }
      case "/api/features/journal/comment-delete": {
        needAdmin();
        const id=Number(body.id);
        if (!Number.isInteger(id)) return bad("Комментарий не найден");
        await db.prepare("DELETE FROM journalism_comments WHERE id=?").bind(id).run();
        return json({ok:true});
      }
      case "/api/features/journal/create": {
        needAdmin();
        const section=String(body.section||""), title=String(body.title||"").trim(), text=String(body.text||"").trim(), image=String(body.image_url||"").trim();
        if (!["news","interview","challenge"].includes(section) || !title || !text || title.length>120 || text.length>10000 || image.length>1000 || (image && !/^https?:\/\//i.test(image))) return bad("Проверь заголовок, раздел, ссылку на фото и текст");
        await db.prepare("INSERT INTO journalism_posts(section,title,text,image_url,author) VALUES(?,?,?,?,?)").bind(section,title,text,image||null,username).run();
        return json({ok:true});
      }
      case "/api/features/journal/update": {
        needAdmin();
        const id=Number(body.id), title=String(body.title||"").trim(), text=String(body.text||"").trim(), image=String(body.image_url||"").trim();
        if (!id || !title || !text || title.length>120 || text.length>10000 || image.length>1000 || (image && !/^https?:\/\//i.test(image))) return bad("Проверь заголовок, ссылку на фото и текст");
        await db.prepare("UPDATE journalism_posts SET title=?,text=?,image_url=?,updated_at=datetime('now') WHERE id=?").bind(title,text,image||null,id).run();
        return json({ok:true});
      }
      case "/api/features/journal/delete": {
        needAdmin();
        await db.prepare("DELETE FROM journalism_posts WHERE id=?").bind(Number(body.id)).run();
        return json({ok:true});
      }
      case "/api/features/press/create": {
        needAdmin();
        const broadcastId=Number(body.broadcast_id);
        const b=await db.prepare("SELECT id,bout_id FROM broadcasts WHERE id=?").bind(broadcastId).first<any>();
        const fighters=Array.isArray(body.fighter_ids)?[...new Set(body.fighter_ids.map(Number))]:[];
        if (!b || fighters.length!==2 || fighters.some(x=>!Number.isInteger(x))) return bad("Выбери трансляцию и двух разных бойцов");
        const bout=await db.prepare("SELECT a_id,b_id FROM bouts WHERE id=?").bind(b.bout_id).first<any>();
        if (!bout || !fighters.every(x=>[bout.a_id,bout.b_id].includes(x))) return bad("Укажи участников выбранного боя");
        let scheduled:string|null=null;
        if(body.scheduled_at){const d=Date.parse(String(body.scheduled_at));if(!Number.isFinite(d))return bad("Некорректная дата");scheduled=new Date(d).toISOString();}
        const id=await db.prepare("INSERT INTO press_conferences(broadcast_id,scheduled_at,status,created_by) VALUES(?,?,'scheduled',?)").bind(broadcastId,scheduled,username).run();
        const confId=Number(id.meta.last_row_id);
        for (const fighterId of fighters) await db.prepare("INSERT INTO press_conference_fighters(conference_id,fighter_id) VALUES(?,?)").bind(confId,fighterId).run();
        return json({ok:true,id:confId});
      }
      case "/api/features/press/open":
      case "/api/features/press/close": {
        needAdmin();
        const id=Number(body.id), open=path.endsWith("/open");
        const row=await db.prepare("SELECT status FROM press_conferences WHERE id=?").bind(id).first<any>();
        if (!row || (open && row.status==="closed") || (!open && row.status!=="open")) return bad("Пресс-конференция недоступна");
        await db.prepare("UPDATE press_conferences SET status=?,opened_at=CASE WHEN ?=1 THEN datetime('now') ELSE opened_at END,closed_at=CASE WHEN ?=1 THEN NULL ELSE datetime('now') END WHERE id=?").bind(open?"open":"closed",open?1:0,open?1:0,id).run();
        return json({ok:true});
      }
      case "/api/features/press/delete": {
        needAdmin();
        const id=Number(body.id);
        if (!Number.isInteger(id)) return bad("Пресс-конференция не найдена");
        const exists=await db.prepare("SELECT id FROM press_conferences WHERE id=?").bind(id).first();
        if (!exists) return bad("Пресс-конференция не найдена");
        await db.batch([
          db.prepare("DELETE FROM press_conference_messages WHERE conference_id=?").bind(id),
          db.prepare("DELETE FROM press_conference_fighters WHERE conference_id=?").bind(id),
          db.prepare("DELETE FROM press_conferences WHERE id=?").bind(id)
        ]);
        return json({ok:true});
      }
      case "/api/features/press/message": {
        const f=await me(), id=Number(body.id), text=String(body.text||"").trim();
        if (!text || text.length>1500) return bad("Сообщение должно быть до 1500 символов");
        const conf=await db.prepare("SELECT status FROM press_conferences WHERE id=?").bind(id).first<any>();
        if (!conf || conf.status!=="open") return bad("Приём сообщений закрыт");
        const selected=await db.prepare("SELECT 1 FROM press_conference_fighters WHERE conference_id=? AND fighter_id=?").bind(id,f.fighter_id).first();
        if (!selected) return bad("Твой боец не участвует в этой пресс-конференции");
        await db.prepare("INSERT INTO press_conference_messages(conference_id,username,fighter_id,kind,text) VALUES(?,?,?,'fighter',?)").bind(id,username,f.fighter_id,text).run();
        return json({ok:true});
      }
      case "/api/features/press/ask": {
        const f=await me(), id=Number(body.id), target=Number(body.target_fighter_id||0), text=String(body.text||"").trim();
        if(!Number.isInteger(id)||!text||text.length>1500) return bad("Вопрос должен содержать до 1500 символов");
        const conf=await db.prepare("SELECT status FROM press_conferences WHERE id=?").bind(id).first<any>();
        if(!conf||conf.status!=="open") return bad("Приём вопросов закрыт");
        if(target!==0 && !await db.prepare("SELECT 1 FROM press_conference_fighters WHERE conference_id=? AND fighter_id=?").bind(id,target).first()) return bad("Этот боец не участвует в конференции");
        await db.prepare("INSERT INTO press_conference_messages(conference_id,username,fighter_id,kind,text,target_fighter_id) VALUES(?,?,?,'question',?,?)").bind(id,username,f.fighter_id,text,target||null).run();
        return json({ok:true});
      }
      case "/api/features/press/answer": {
        const f=await me(), questionId=Number(body.question_id), text=String(body.text||"").trim();
        if(!Number.isInteger(questionId)||!text||text.length>1500) return bad("Ответ должен содержать до 1500 символов");
        const q=await db.prepare("SELECT m.*,p.status FROM press_conference_messages m JOIN press_conferences p ON p.id=m.conference_id WHERE m.id=? AND m.kind='question'").bind(questionId).first<any>();
        if(!q||q.status!=="open") return bad("Вопрос недоступен");
        const target=q.target_fighter_id;
        if(target===null) { needAdmin(); }
        else if(target!==f.fighter_id) return bad("Вопрос адресован другому бойцу");
        await db.prepare("INSERT INTO press_conference_messages(conference_id,username,fighter_id,kind,text,target_fighter_id,reply_to_id) VALUES(?,?,?,'answer',?,?,?)").bind(q.conference_id,username,target===null?null:f.fighter_id,text,target,questionId).run();
        return json({ok:true});
      }
      case "/api/features/press/question": {
        needAdmin();
        const id=Number(body.id), text=String(body.text||"").trim();
        if (!text || text.length>1500) return bad("Вопрос должен быть до 1500 символов");
        const conf=await db.prepare("SELECT id FROM press_conferences WHERE id=?").bind(id).first();
        if (!conf) return bad("Пресс-конференция не найдена");
        await db.prepare("INSERT INTO press_conference_messages(conference_id,username,kind,text) VALUES(?,?,'admin',?)").bind(id,username,text).run();
        return json({ok:true});
      }
      default: return bad("Not found",404);
    }
  } catch (error:any) {
    return bad(error.message==="forbidden"?"Недоступно":String(error.message),error.message==="forbidden"?403:500);
  }
}

export async function awardClubWin(db: D1Database, boutId: number, fighterId: number) {
  const member=await db.prepare("SELECT m.club_id,f.champion FROM club_members m JOIN fighters f ON f.id=m.fighter_id WHERE m.fighter_id=?").bind(fighterId).first<any>();
  if (!member) return;
  const points=member.champion ? 4 : 2;
  await db.prepare("INSERT OR IGNORE INTO club_point_awards(bout_id,fighter_id,club_id,points) VALUES(?,?,?,?)").bind(boutId,fighterId,member.club_id,points).run();
}
