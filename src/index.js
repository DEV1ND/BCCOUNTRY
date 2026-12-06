require("dotenv").config();
const express=require("express");
const {Client,GatewayIntentBits,Events,EmbedBuilder,PermissionFlagsBits,ChannelType,ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder}=require("discord.js");
const {db,ready}=require("./db");
const {run,cmds}=require("./commands");
if(!process.env.DISCORD_TOKEN){console.error("DISCORD_TOKEN 환경변수가 필요합니다.");process.exit(1);}
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildMembers,GatewayIntentBits.MessageContent]});
client.once(Events.ClientReady,async readyClient=>{try{const expectedId=process.env.DISCORD_CLIENT_ID||"1578666234898030624";console.log("Discord application identity:",{applicationId:readyClient.application.id,expectedApplicationId:expectedId,botUserId:readyClient.user.id});if(readyClient.application.id!==expectedId)console.error("DISCORD APP ID MISMATCH: bot token belongs to a different application.");const payload=cmds.map(command=>command.toJSON());console.log("Slash command context config:",payload.map(command=>({name:command.name,integration_types:command.integration_types,contexts:command.contexts})));const registered=await readyClient.application.commands.set(payload);console.log("Global slash commands synced:",registered.size,"application:",readyClient.application.id);}catch(error){console.error("Global slash command sync failed:",error);}});
let botState="starting",botLastError=null;
async function startDiscordBot(){if(client.isReady()){botState="online";return {ok:true,status:botState};}if(botState==="connecting")return {ok:true,status:botState};if(!process.env.DISCORD_TOKEN)throw new Error("DISCORD_TOKEN 환경변수가 필요합니다.");botState="connecting";botLastError=null;try{await client.login(process.env.DISCORD_TOKEN);return {ok:true,status:botState};}catch(error){botState="offline";botLastError=String(error.message||error).slice(0,240);throw error;}}
function stopDiscordBot(){if(!client.isReady()&&botState==="offline")return {ok:true,status:botState};client.destroy();botState="offline";return {ok:true,status:botState};}
const xpCooldown=new Map();
const app=express();
app.use(express.json({limit:"32kb"}));
app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options","DENY");
  res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
  if(req.path.startsWith("/auth/")||req.path.startsWith("/api/")){
    res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");
    res.setHeader("Cache-Control","no-store, max-age=0");
    res.setHeader("Pragma","no-cache");
  }
  next();
});
app.get("/robots.txt",(_,res)=>res.type("text/plain").send("User-agent: *\nDisallow: /auth/\nDisallow: /api/\n"));
app.use((req,res,next)=>{ready.then(()=>next()).catch(error=>{console.error("Database is not ready:",error);res.status(503).json({error:"데이터베이스 연결을 준비하고 있습니다. 잠시 후 다시 시도해 주세요."});});});
const crypto=require("node:crypto");
const oauthStates=new Map();
const DASH_URL=process.env.DASHBOARD_URL||"https://nexus-community-bot.onrender.com";
const OAUTH_REDIRECT=DASH_URL+"/auth/callback";
const SESSION_TTL=30*24*60*60*1000;
const getDashboardSession=db.prepare('SELECT user_json,guilds_json,expires_at FROM dashboard_sessions WHERE session_id=?');
function signSession(id){const sig=crypto.createHmac("sha256",process.env.DISCORD_CLIENT_SECRET).update(id).digest("base64url");return id+"."+sig;}
function readSession(req){try{const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("sh_session="))?.slice(11);if(!raw)return null;const [id,sig]=raw.split(".");if(!id||!sig)return null;const expected=crypto.createHmac("sha256",process.env.DISCORD_CLIENT_SECRET).update(id).digest();const actual=Buffer.from(sig,"base64url");if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return null;const data=getDashboardSession.get(id);if(!data||data.expires_at<=Date.now()){db.prepare('DELETE FROM dashboard_sessions WHERE session_id=?').run(id);return null;}return {user:JSON.parse(data.user_json),guilds:JSON.parse(data.guilds_json)};}catch{return null;}}
function requireDashboard(req,res,next){if(!process.env.DISCORD_CLIENT_SECRET)return res.status(503).send("Dashboard OAuth 설정이 필요합니다. Render 환경변수 DISCORD_CLIENT_SECRET을 등록해 주세요.");req.session=readSession(req);if(!req.session)return res.status(401).json({error:"로그인이 필요합니다."});next();}
function canManage(req,guildId){const g=req.session.guilds?.find(x=>x.id===guildId);return !!g&&(g.owner||((BigInt(g.permissions||"0")&8n)===8n));}
app.get("/",(_,res)=>res.redirect("/dashboard"));
app.get("/health",(_,res)=>res.json({ok:true,bot:client.isReady()}));
app.get("/dashboard",(req,res)=>{res.set("Cache-Control","no-store, no-cache, must-revalidate, proxy-revalidate");res.set("Pragma","no-cache");res.set("Expires","0");res.sendFile(require("node:path").join(__dirname,"../public/dashboard.html"));});
app.get("/auth/login",(req,res)=>{if(readSession(req))return res.redirect("/dashboard");if(!process.env.DISCORD_CLIENT_SECRET)return res.status(503).send("Render 환경변수 DISCORD_CLIENT_SECRET을 설정해야 합니다.");const state=crypto.randomBytes(24).toString("hex");oauthStates.set(state,Date.now()+600000);const params=new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID||"1578666234898030624",redirect_uri:OAUTH_REDIRECT,response_type:"code",scope:"identify email guilds",state,prompt:"consent"});res.redirect("https://discord.com/oauth2/authorize?"+params.toString());});
app.get("/auth/callback",async(req,res)=>{try{const {code,state}=req.query;if(!code||!state||!oauthStates.has(state)||oauthStates.get(state)<Date.now())return res.status(400).send("인증 요청이 만료되었거나 올바르지 않습니다. 다시 로그인해 주세요.");oauthStates.delete(state);const body=new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID||"1578666234898030624",client_secret:process.env.DISCORD_CLIENT_SECRET,grant_type:"authorization_code",code:String(code),redirect_uri:OAUTH_REDIRECT});const tokenRes=await fetch("https://discord.com/api/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});if(!tokenRes.ok)throw new Error("Discord OAuth token exchange failed: "+tokenRes.status);const token=await tokenRes.json();const headers={Authorization:"Bearer "+token.access_token};const [userRes,guildRes]=await Promise.all([fetch("https://discord.com/api/users/@me",{headers}),fetch("https://discord.com/api/users/@me/guilds",{headers})]);if(!userRes.ok||!guildRes.ok)throw new Error("Discord profile request failed");const user=await userRes.json(),guilds=await guildRes.json();const now=Date.now();db.prepare("INSERT INTO dashboard_users(user_id,username,global_name,avatar,email,email_verified,first_login,last_login,login_count) VALUES(?,?,?,?,?,?,?,?,1) ON CONFLICT(user_id) DO UPDATE SET username=excluded.username,global_name=excluded.global_name,avatar=excluded.avatar,email=excluded.email,email_verified=excluded.email_verified,last_login=excluded.last_login,login_count=dashboard_users.login_count+1").run(user.id,user.username,user.global_name||null,user.avatar,user.email||null,user.verified?1:0,now,now);const sessionId=crypto.randomBytes(32).toString("base64url");const sessionUser={id:user.id,username:user.username,avatar:user.avatar};const sessionGuilds=guilds.map(g=>({id:g.id,name:g.name,icon:g.icon,owner:g.owner,permissions:g.permissions}));const expiresAt=Date.now()+SESSION_TTL;db.prepare("INSERT INTO dashboard_sessions(session_id,user_json,guilds_json,expires_at) VALUES(?,?,?,?)").run(sessionId,JSON.stringify(sessionUser),JSON.stringify(sessionGuilds),expiresAt);db.prepare("DELETE FROM dashboard_sessions WHERE expires_at<=?").run(Date.now());const session=signSession(sessionId);res.setHeader("Set-Cookie","sh_session="+session+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age="+Math.floor(SESSION_TTL/1000));res.redirect("/dashboard");}catch(e){console.error("Dashboard OAuth error",e);res.status(500).send("Discord 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.");}});
app.post("/auth/logout",(req,res)=>{const raw=(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("sh_session="))?.slice(11);if(raw){const id=raw.split(".")[0];db.prepare("DELETE FROM dashboard_sessions WHERE session_id=?").run(id);}res.setHeader("Set-Cookie","sh_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");res.json({ok:true});});
app.get("/api/me",requireDashboard,(req,res)=>res.json({user:req.session.user,isAdmin:(process.env.DASHBOARD_ADMIN_IDS||"").split(",").map(x=>x.trim()).filter(Boolean).includes(req.session.user.id)}));
app.get("/api/admin/bot",requireDashboard,(req,res)=>{if(!isDashboardAdmin(req))return res.status(403).json({error:"최고 관리자만 봇을 제어할 수 있습니다."});res.json({status:client.isReady()?"online":botState,ready:client.isReady(),username:client.user?.tag||null,lastError:botLastError});});
app.post("/api/admin/bot",requireDashboard,async(req,res)=>{if(!isDashboardAdmin(req))return res.status(403).json({error:"최고 관리자만 봇을 제어할 수 있습니다."});const action=req.body?.action;try{let result;if(action==="start")result=await startDiscordBot();else if(action==="stop")result=stopDiscordBot();else return res.status(400).json({error:"action은 start 또는 stop이어야 합니다."});db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"bot_"+action,Date.now());res.json({...result,ready:client.isReady(),username:client.user?.tag||null});}catch(error){console.error("Dashboard bot control error",error);res.status(500).json({error:"봇 제어에 실패했습니다: "+String(error.message||error).slice(0,180),status:botState});}});
function isDashboardAdmin(req){return (process.env.DASHBOARD_ADMIN_IDS||"").split(",").map(x=>x.trim()).filter(Boolean).includes(req.session.user.id);}
app.get("/api/admin/users",requireDashboard,(req,res)=>{if(!isDashboardAdmin(req))return res.status(403).json({error:"최고 관리자만 회원 정보를 조회할 수 있습니다."});try{db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"view_dashboard_users",Date.now());const users=db.prepare("SELECT user_id,username,global_name,avatar,email,email_verified,first_login,last_login,login_count FROM dashboard_users ORDER BY last_login DESC LIMIT 500").all();res.json({users});}catch(e){console.error("Admin users read error",e);res.status(500).json({error:"회원 정보를 불러오지 못했습니다."});}});
app.get("/api/admin/audit",requireDashboard,(req,res)=>{if(!isDashboardAdmin(req))return res.status(403).json({error:"최고 관리자만 조회할 수 있습니다."});const logs=db.prepare("SELECT admin_id,action,created_at FROM admin_audit ORDER BY id DESC LIMIT 100").all();res.json({logs});});
app.get("/api/guilds",requireDashboard,(req,res)=>{const list=req.session.guilds.filter(g=>canManage(req,g.id)&&client.guilds.cache.has(g.id)).map(g=>({id:g.id,name:g.name,icon:g.icon}));res.json({guilds:list});});
app.get("/api/guild/:id",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"봇이 설치되지 않은 서버입니다."});await guild.channels.fetch();await guild.roles.fetch();const cfg=db.prepare("SELECT * FROM config WHERE guild_id=?").get(id)||{};res.json({guild:{id:guild.id,name:guild.name,memberCount:guild.memberCount},config:{welcome_channel:cfg.welcome_channel||"",welcome_text:cfg.welcome_text||"환영합니다 {user}님! {server}에 오신 것을 환영해요!",welcome_role:cfg.welcome_role||"",log_channel:cfg.log_channel||"",suggestion_channel:cfg.suggestion_channel||"",automod_enabled:!!cfg.automod_enabled,verified_role:cfg.verified_role||"",pending_role:cfg.pending_role||"",verification_channel:cfg.verification_channel||""},channels:guild.channels.cache.filter(c=>c.type===ChannelType.GuildText).map(c=>({id:c.id,name:c.name})),roles:guild.roles.cache.filter(r=>r.id!==guild.id&&!r.managed).sort((a,b)=>b.position-a.position).map(r=>({id:r.id,name:r.name,position:r.position}))});}catch(e){console.error("Dashboard guild read error",e);res.status(500).json({error:"서버 설정을 불러오지 못했습니다."});}});
app.post("/api/guild/:id/config",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"관리자 권한이 필요합니다."});const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"서버를 찾을 수 없습니다."});const b=req.body||{},channelKeys=["welcome_channel","log_channel","suggestion_channel","verification_channel"],roleKeys=["welcome_role","verified_role","pending_role"];for(const k of channelKeys){if(b[k]&&!guild.channels.cache.get(b[k])?.isTextBased())return res.status(400).json({error:"올바르지 않은 채널이 선택되었습니다."});}for(const k of roleKeys){if(b[k]){const role=guild.roles.cache.get(b[k]),top=guild.members.me?.roles.highest;if(!role||role.managed||!top||role.position>=top.position)return res.status(400).json({error:"봇의 최고 역할보다 아래에 있는 지급 가능한 역할을 선택해 주세요."});}}const text=String(b.welcome_text||"환영합니다 {user}님! {server}에 오신 것을 환영해요!").slice(0,1000);db.prepare("INSERT INTO config(guild_id,welcome_channel,welcome_text,welcome_role,log_channel,suggestion_channel,automod_enabled,verified_role,pending_role,verification_channel) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel=excluded.welcome_channel,welcome_text=excluded.welcome_text,welcome_role=excluded.welcome_role,log_channel=excluded.log_channel,suggestion_channel=excluded.suggestion_channel,automod_enabled=excluded.automod_enabled,verified_role=excluded.verified_role,pending_role=excluded.pending_role,verification_channel=excluded.verification_channel").run(id,b.welcome_channel||null,text,b.welcome_role||null,b.log_channel||null,b.suggestion_channel||null,b.automod_enabled?1:0,b.verified_role||null,b.pending_role||null,b.verification_channel||null);res.json({ok:true,message:"설정을 저장했습니다."});}catch(e){console.error("Dashboard config save error",e);res.status(500).json({error:"설정 저장 중 오류가 발생했습니다."});}});
app.post("/api/guild/:id/verification-panel",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"관리자 권한이 필요합니다."});const cfg=db.prepare("SELECT verification_channel,verified_role FROM config WHERE guild_id=?").get(id);if(!cfg?.verification_channel||!cfg.verified_role)return res.status(400).json({error:"인증 채널과 인증 역할을 먼저 저장해 주세요."});const guild=await client.guilds.fetch(id),channel=await guild.channels.fetch(cfg.verification_channel);const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("member_verify").setLabel("인증하기").setStyle(ButtonStyle.Success));const msg=await channel.send({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🔐 서버 멤버 인증").setDescription("아래 버튼을 눌러 서버 인증을 완료해 주세요.").setFooter({text:"Someone’s Heaven Verification"})],components:[row]});res.json({ok:true,url:msg.url});}catch(e){console.error("Verification panel publish error",e);res.status(500).json({error:"인증 패널 게시에 실패했습니다."});}});
const dmLastSent=new Map();
app.post("/api/guild/:id/dm",requireDashboard,async(req,res)=>{
 try{
  const id=req.params.id;
  if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});
  if(!client.isReady())return res.status(503).json({error:"봇이 온라인 상태가 아닙니다."});
  const userId=String(req.body?.userId||"").trim();
  const content=String(req.body?.content||"").trim();
  if(!/^\d{17,20}$/.test(userId))return res.status(400).json({error:"올바른 Discord 사용자 ID를 입력해 주세요."});
  if(!content||content.length>2000)return res.status(400).json({error:"메시지는 1~2000자여야 합니다."});
  if(req.body?.consentConfirmed!==true)return res.status(400).json({error:"수신자가 DM 수신에 동의했음을 확인해 주세요."});
  const now=Date.now(),key=id+":"+userId;
  if(now-(dmLastSent.get(key)||0)<30000)return res.status(429).json({error:"같은 사용자에게는 30초 간격으로만 보낼 수 있습니다."});
  const guild=await client.guilds.fetch(id).catch(()=>null);
  if(!guild)return res.status(404).json({error:"봇이 해당 서버에 설치되어 있지 않습니다."});
  const member=await guild.members.fetch(userId).catch(()=>null);
  if(!member||member.user.bot)return res.status(404).json({error:"해당 서버에서 DM을 보낼 수 있는 일반 멤버를 찾지 못했습니다."});
  dmLastSent.set(key,now);
  try{await member.send({content,allowedMentions:{parse:[]}});}
  catch(error){dmLastSent.delete(key);return res.status(422).json({error:"DM을 전달하지 못했습니다. 상대방의 DM 설정 또는 차단 여부를 확인해 주세요."});}
  db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"dm_sent:"+id+":"+userId,now);
  res.json({ok:true,message:"DM을 발송했습니다.",recipient:member.user.tag});
 }catch(error){console.error("Dashboard DM send error",error);res.status(500).json({error:"DM 발송 중 오류가 발생했습니다."});}
});

app.post("/api/guild/:id/announcement",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});if(!client.isReady())return res.status(503).json({error:"봇이 온라인 상태가 아닙니다."});const channelId=String(req.body?.channelId||"").trim(),content=String(req.body?.content||"").trim();if(!/^\\d{17,20}$/.test(channelId))return res.status(400).json({error:"공지 채널을 선택해 주세요."});if(!content||content.length>1900)return res.status(400).json({error:"공지 내용은 1~1,900자여야 합니다."});if(req.body?.confirm!==true)return res.status(400).json({error:"게시 확인이 필요합니다."});const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"서버를 찾을 수 없습니다."});const channel=await guild.channels.fetch(channelId).catch(()=>null);if(!channel||!channel.isTextBased()||!channel.permissionsFor(guild.members.me)?.has(["ViewChannel","SendMessages"]))return res.status(400).json({error:"봇이 해당 공지 채널에 메시지를 보낼 수 없습니다."});const message=await channel.send({content,allowedMentions:{parse:[]}});db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"announcement:"+id+":"+channelId,Date.now());res.json({ok:true,message:"공지 채널에 게시했습니다.",url:message.url});}catch(error){console.error("Dashboard announcement error",error);res.status(500).json({error:"공지 게시 중 오류가 발생했습니다."});}});
app.get("/api/guild/:id/dm-broadcast-targets",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"봇이 해당 서버에 설치되어 있지 않습니다."});const count=db.prepare("SELECT COUNT(*) AS total FROM dm_consents WHERE guild_id=?").get(id)?.total||0;res.json({count:Math.min(count,25),totalOptedIn:count,limit:25});}catch(e){console.error("DM broadcast target preview error",e);res.status(500).json({error:"수신 동의 멤버 수를 불러오지 못했습니다."});}});
app.post("/api/guild/:id/dm-broadcast",requireDashboard,async(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});if(!client.isReady())return res.status(503).json({error:"봇이 온라인 상태가 아닙니다."});const content=String(req.body?.content||"").trim();if(!content||content.length>1800)return res.status(400).json({error:"메시지는 1~1,800자여야 합니다."});if(req.body?.confirm!==true)return res.status(400).json({error:"발송 확인이 필요합니다."});const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"봇이 해당 서버에 설치되어 있지 않습니다."});const rows=db.prepare("SELECT user_id FROM dm_consents WHERE guild_id=? ORDER BY opted_at ASC LIMIT 25").all(id);if(!rows.length)return res.status(400).json({error:"DM 수신에 동의한 멤버가 없습니다. 멤버가 /dmoptin으로 동의해야 합니다."});let sent=0,failed=0,revoked=0;for(const row of rows){const stillOpted=db.prepare("SELECT 1 AS ok FROM dm_consents WHERE guild_id=? AND user_id=?").get(id,row.user_id);if(!stillOpted){revoked++;continue;}const member=await guild.members.fetch(row.user_id).catch(()=>null);if(!member||member.user.bot){failed++;continue;}try{await member.send({content,allowedMentions:{parse:[]}});sent++;}catch{failed++;}await new Promise(resolve=>setTimeout(resolve,1200));}db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"dm_broadcast:"+id+":sent="+sent+":failed="+failed,Date.now());const remaining=db.prepare("SELECT COUNT(*) AS total FROM dm_consents WHERE guild_id=?").get(id)?.total||0;res.json({ok:true,sent,failed,revoked,processed:rows.length,remaining:Math.max(0,remaining-rows.length),message:"수신 동의 멤버 최대 25명에게 발송을 처리했습니다."});}catch(error){console.error("Dashboard DM broadcast error",error);res.status(500).json({error:"전체 발송 중 오류가 발생했습니다."});}});
app.get("/api/guild/:id/stats",requireDashboard,(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const guild=client.guilds.cache.get(id);if(!guild)return res.status(404).json({error:"봇이 설치되지 않은 서버입니다."});const tickets=db.prepare("SELECT status,COUNT(*) AS total FROM tickets WHERE guild_id=? GROUP BY status").all(id);const suggestions=db.prepare("SELECT status,COUNT(*) AS total FROM suggestions WHERE guild_id=? GROUP BY status").all(id);const members=db.prepare("SELECT COUNT(*) AS total FROM users WHERE guild_id=?").get(id)?.total||0;const warnings=db.prepare("SELECT COUNT(*) AS total FROM warnings WHERE guild_id=?").get(id)?.total||0;const polls=db.prepare("SELECT COUNT(*) AS total FROM polls WHERE guild_id=?").get(id)?.total||0;res.json({guild:{name:guild.name,memberCount:guild.memberCount},members,warnings,polls,tickets:Object.fromEntries(tickets.map(x=>[x.status,x.total])),suggestions:Object.fromEntries(suggestions.map(x=>[x.status,x.total]))});}catch(e){console.error("Dashboard stats error",e);res.status(500).json({error:"운영 통계를 불러오지 못했습니다."});}});
app.get("/api/guild/:id/tickets",requireDashboard,(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const rows=db.prepare("SELECT channel_id,owner_id,status,created_at,assigned_to,ticket_type FROM tickets WHERE guild_id=? ORDER BY created_at DESC LIMIT 100").all(id);res.json({tickets:rows});}catch(e){console.error("Dashboard tickets error",e);res.status(500).json({error:"티켓 목록을 불러오지 못했습니다."});}});
app.get("/api/guild/:id/notifications",requireDashboard,(req,res)=>{try{const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const since=Date.now()-30*24*60*60*1000;const events=db.prepare("SELECT * FROM (SELECT 'ticket' AS type,channel_id AS ref_id,owner_id AS actor_id,COALESCE(ticket_type,'일반 문의') AS title,'새 티켓이 접수되었습니다.' AS detail,created_at,status FROM tickets WHERE guild_id=? AND created_at>=? UNION ALL SELECT 'suggestion' AS type,CAST(id AS TEXT) AS ref_id,user_id AS actor_id,'건의사항 #'||id AS title,content AS detail,created_at,status FROM suggestions WHERE guild_id=? AND created_at>=? UNION ALL SELECT 'poll' AS type,CAST(id AS TEXT) AS ref_id,creator_id AS actor_id,question AS title,'새 투표가 등록되었습니다.' AS detail,created_at,status FROM polls WHERE guild_id=? AND created_at>=?) ORDER BY created_at DESC LIMIT 60").all(id,since,id,since,id,since);res.json({events});}catch(e){console.error("Dashboard notifications error",e);res.status(500).json({error:"알림을 불러오지 못했습니다."});}});
app.patch("/api/guild/:id/tickets/:channelId",requireDashboard,async(req,res)=>{try{const id=req.params.id,channelId=req.params.channelId;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});const ticket=db.prepare("SELECT * FROM tickets WHERE guild_id=? AND channel_id=?").get(id,channelId);if(!ticket)return res.status(404).json({error:"티켓을 찾을 수 없습니다."});const status=req.body?.status,assignedTo=req.body?.assigned_to;if(status!==undefined&&!["open","in_progress","waiting","closed"].includes(status))return res.status(400).json({error:"허용되지 않은 티켓 상태입니다."});if(assignedTo!==undefined&&assignedTo!==null&&(!/^\d{17,20}$/.test(String(assignedTo))))return res.status(400).json({error:"올바른 담당자 ID가 아닙니다."});if(status!==undefined)db.prepare("UPDATE tickets SET status=? WHERE guild_id=? AND channel_id=?").run(status,id,channelId);if(assignedTo!==undefined)db.prepare("UPDATE tickets SET assigned_to=? WHERE guild_id=? AND channel_id=?").run(assignedTo,id,channelId);db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"guild_ticket_update:"+id+":"+channelId,Date.now());res.json({ok:true});}catch(e){console.error("Dashboard ticket update error",e);res.status(500).json({error:"티켓 변경에 실패했습니다."});}});

app.get("/api/guild/:id/ai/context",requireDashboard,async(req,res)=>{try{
 const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});
 const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"봇이 설치되지 않은 서버입니다."});
 await guild.channels.fetch();await guild.roles.fetch();
 res.json({guild:{id:guild.id,name:guild.name,memberCount:guild.memberCount},channels:guild.channels.cache.map(c=>({id:c.id,name:c.name,type:c.type,parentId:c.parentId||null})).slice(0,200),roles:guild.roles.cache.filter(r=>r.id!==guild.id).map(r=>({id:r.id,name:r.name,managed:r.managed})).slice(0,100)});
 }catch(e){console.error("AI context error",e);res.status(500).json({error:"서버 구성을 불러오지 못했습니다."});}});
app.post("/api/guild/:id/ai/plan",requireDashboard,async(req,res)=>{try{
 const id=req.params.id;
 if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});
 const guild=await client.guilds.fetch(id).catch(()=>null);
 if(!guild)return res.status(404).json({error:"봇이 설치되지 않은 서버입니다."});
 const prompt=String(req.body?.prompt||"").trim();
 if(!prompt)return res.status(400).json({error:"원하는 서버 구성을 입력해 주세요."});
 if(prompt.length>1200)return res.status(400).json({error:"요청은 1,200자 이내로 입력해 주세요."});
 const base=String(process.env.JUCKEX_API_URL||"").replace(/\/+$/,"");
 const token=process.env.JUCKEX_DISCORD_CONFIG_TOKEN;
 if(!base||!token)return res.status(503).json({error:"JUCKEX 연결 설정이 아직 완료되지 않았습니다."});
 const lower=prompt.toLowerCase();
 const style=/게임|gaming|길드|e스포츠/.test(lower)?"gaming":
  /공부|스터디|학습|study/.test(lower)?"study":
  /문의|고객지원|지원|헬프|support/.test(lower)?"support":
  /창작|크리에이터|방송|작품|creator/.test(lower)?"creator":"balanced";
 const include_voice=!/(음성\s*(채널\s*)?(없이|제외|필요\s*없)|보이스\s*(없이|제외)|no\s*voice)/i.test(prompt);
 const rawPurpose=prompt.slice(0,500).trim();
 const purpose=rawPurpose.length>=2?rawPurpose:rawPurpose+" 구성";
 const rawServerName=String(guild.name||"").trim().slice(0,80);
 const serverName=rawServerName.length>=2?rawServerName:"커뮤니티";
 const upstream=await fetch(base+"/generate/discord-config",{
  method:"POST",
  headers:{"Content-Type":"application/json","X-Juckex-Config-Token":token},
  body:JSON.stringify({purpose,server_name:serverName,style,include_voice}),
  signal:AbortSignal.timeout(25000)
 });
 if(!upstream.ok){
  const detail=(await upstream.text().catch(()=> "" )).slice(0,500);
  console.error("JUCKEX config request failed:",upstream.status,detail);
  if(upstream.status===422)return res.status(400).json({error:"요청 내용을 서버 구성 형식에 맞게 처리하지 못했습니다. 설명을 조금 더 구체적으로 입력해 주세요."});
  let upstreamMessage="";
  try{upstreamMessage=String(JSON.parse(detail)?.detail||"");}catch{}
  if(upstream.status===503&&upstreamMessage.includes("API 키"))return res.status(503).json({error:"실제 생성형 AI API 키가 JUCKEX에 설정되지 않았습니다. Render 환경변수 JUCKEX_LLM_API_KEY 설정이 필요합니다."});
  if(upstream.status===503&&upstreamMessage)return res.status(503).json({error:upstreamMessage.slice(0,220)});
  return res.status(upstream.status===401?502:503).json({error:"JUCKEX 생성형 AI 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."});
 }
 const result=await upstream.json();
 const config=result?.config;
 if(!config||!Array.isArray(config.categories)||!Array.isArray(config.roles))return res.status(502).json({error:"JUCKEX가 올바르지 않은 구성 형식을 반환했습니다."});
 const plan={
  summary:String(config.server?.description||prompt).slice(0,400),
  categories:config.categories.slice(0,8).map(category=>({
   name:String(category?.name||"").trim().slice(0,90),
   channels:(Array.isArray(category?.channels)?category.channels:[]).slice(0,8).map(channel=>({
    name:String(channel?.name||"").trim().slice(0,90),
    type:channel?.type==="voice"?"voice":"text",
    topic:""
   })).filter(channel=>channel.name)
  })).filter(category=>category.name),
  roles:config.roles.slice(0,12).map(role=>({
   name:String(role?.name||"").trim().slice(0,90),
   color:/^#?[0-9a-fA-F]{6}$/.test(String(role?.color||""))?String(role.color):"#99AAB5"
  })).filter(role=>role.name)
 };
 if(!plan.categories.length||!plan.roles.length)return res.status(502).json({error:"생성된 서버 구성이 비어 있습니다."});
 res.json({ok:true,plan,generated_by:"juckex-447"});
 }catch(e){
  console.error("AI plan generation error",e?.name||"Error",String(e?.message||"").slice(0,180));
  const timeout=e?.name==="TimeoutError"||e?.name==="AbortError";
  res.status(timeout?504:502).json({error:timeout?"JUCKEX 응답 시간이 초과되었습니다. 다시 시도해 주세요.":"AI 구성 생성 중 오류가 발생했습니다."});
 }});

app.post("/api/guild/:id/ai/apply",requireDashboard,async(req,res)=>{try{
 const id=req.params.id;if(!canManage(req,id))return res.status(403).json({error:"이 서버의 관리자 권한이 없습니다."});
 const guild=await client.guilds.fetch(id).catch(()=>null);if(!guild)return res.status(404).json({error:"봇이 설치되지 않은 서버입니다."});
 const me=await guild.members.fetchMe();if(!me.permissions.has(PermissionFlagsBits.ManageChannels)||!me.permissions.has(PermissionFlagsBits.ManageRoles))return res.status(403).json({error:"봇에 채널 관리와 역할 관리 권한이 필요합니다."});
 const plan=req.body?.plan;if(!plan||!Array.isArray(plan.categories)||!Array.isArray(plan.roles))return res.status(400).json({error:"미리보기 계획이 올바르지 않습니다."});
 if(plan.categories.length>8||plan.roles.length>12)return res.status(400).json({error:"카테고리는 8개, 역할은 12개까지만 한 번에 만들 수 있습니다."});
 const cleanName=v=>String(v||"").trim().replace(/[\r\n]/g," ").slice(0,90);
 const existingChannels=new Set(guild.channels.cache.map(c=>c.name.toLowerCase()));
 const existingRoles=new Set(guild.roles.cache.map(r=>r.name.toLowerCase()));
 const created={categories:[],channels:[],roles:[]},skipped=[];
 for(const item of plan.categories){
  const name=cleanName(item?.name);if(!name)continue;
  if(existingChannels.has(name.toLowerCase())){skipped.push("이미 존재하는 카테고리: "+name);continue;}
  const category=await guild.channels.create({name,type:ChannelType.GuildCategory,reason:"Someone’s Heaven AI 서버 꾸미기"});
  existingChannels.add(name.toLowerCase());created.categories.push({id:category.id,name});
  const children=Array.isArray(item.channels)?item.channels.slice(0,8):[];
  for(const child of children){
   const channelName=cleanName(child?.name).toLowerCase().replace(/[^a-z0-9가-힣_-]+/g,"-").replace(/-+/g,"-").replace(/^-|-$/g,"").slice(0,90);
   if(!channelName||existingChannels.has(channelName))continue;
   const channelType=child?.type==="voice"?ChannelType.GuildVoice:ChannelType.GuildText;
   const channelOptions={name:channelName,type:channelType,parent:category.id,reason:"Someone’s Heaven AI 서버 꾸미기"};
   if(channelType===ChannelType.GuildText&&child?.topic)channelOptions.topic=String(child.topic).slice(0,900);
   const channel=await guild.channels.create(channelOptions);
   existingChannels.add(channelName);created.channels.push({id:channel.id,name:channel.name,parent:name});
  }
 }
 for(const item of plan.roles){
  const name=cleanName(item?.name);if(!name)continue;
  if(existingRoles.has(name.toLowerCase())){skipped.push("이미 존재하는 역할: "+name);continue;}
  const raw=String(item?.color||"").replace("#","");
  const color=/^[0-9a-fA-F]{6}$/.test(raw)?parseInt(raw,16):0x99AAB5;
  const role=await guild.roles.create({name,color,permissions:[],reason:"Someone’s Heaven AI 서버 꾸미기"});
  existingRoles.add(name.toLowerCase());created.roles.push({id:role.id,name});
 }
 db.prepare("INSERT INTO admin_audit(admin_id,action,created_at) VALUES(?,?,?)").run(req.session.user.id,"ai_server_customization:"+id+":"+created.categories.length+"c/"+created.channels.length+"ch/"+created.roles.length+"r",Date.now());
 res.json({ok:true,created,skipped});
 }catch(e){console.error("AI server apply error",e);res.status(500).json({error:"서버 꾸미기 적용 중 오류가 발생했습니다. 일부 항목은 이미 생성되었을 수 있습니다."});}});

const server=app.listen(process.env.PORT||3000,"0.0.0.0");
client.on(Events.ClientReady,c=>{botState="online";botLastError=null;console.log("Logged in as "+c.user.tag);c.user.setActivity("/help | Community");});
client.on("shardDisconnect",()=>{if(botState!=="offline")botState="reconnecting";});
client.on("shardReady",()=>{botState="online";botLastError=null;});
const spamTracker=new Map();
client.on(Events.MessageCreate,async m=>{try{
 if(!m.guild||m.author.bot)return;
 // 서버 전체 채널 정리: 서버 소유자만 2단계 확인 후 실행할 수 있습니다.
 if(m.content.trim()==="!천상의 공허"){
  if(m.author.id!==m.guild.ownerId){await m.reply("이 명령어는 서버 소유자만 사용할 수 있어요.");return;}
  const botMember=m.guild.members.me??await m.guild.members.fetchMe();
  if(!botMember.permissions.has(PermissionFlagsBits.ManageChannels)){await m.reply("봇에게 채널 관리 권한이 필요해요.");return;}
  globalThis.__heavenCleanupConfirm ??= new Map();
  globalThis.__heavenCleanupConfirm.set(m.guild.id,{userId:m.author.id,channelId:m.channelId,expiresAt:Date.now()+30000});
  await m.reply("⚠️ **서버 전체 채널 삭제 확인**\\n현재 명령어 채널을 제외한 모든 채널(텍스트·음성·포럼·카테고리 등)을 삭제합니다. 복구할 수 없습니다.\\n진행하려면 30초 안에 이 채널에서 `!천상의 공허 확인` 을 입력하세요.");
  return;
 }
 if(m.content.trim()==="!천상의 공허 확인"){
  const pending=globalThis.__heavenCleanupConfirm?.get(m.guild.id);
  if(m.author.id!==m.guild.ownerId||!pending||pending.userId!==m.author.id||pending.channelId!==m.channelId||pending.expiresAt<Date.now()){globalThis.__heavenCleanupConfirm?.delete(m.guild.id);await m.reply("확인 요청이 없거나 만료되었습니다. 먼저 `!천상의 공허` 를 입력해 주세요.");return;}
  globalThis.__heavenCleanupConfirm.delete(m.guild.id);
  const botMember=m.guild.members.me??await m.guild.members.fetchMe();
  if(!botMember.permissions.has(PermissionFlagsBits.ManageChannels)){await m.reply("봇에게 채널 관리 권한이 필요해요.");return;}
  await m.reply("🧹 서버 전체 채널 정리를 시작합니다. 현재 명령어 채널은 보존합니다.");
  try{
   await m.guild.channels.fetch();
   const targets=[...m.guild.channels.cache.values()].filter(ch=>ch.id!==m.channelId).sort((a,b)=>(a.type===ChannelType.GuildCategory?1:0)-(b.type===ChannelType.GuildCategory?1:0));
   let deleted=0,failed=0;
   for(const ch of targets){try{await ch.delete("Server owner confirmed !천상의 공허 cleanup: "+m.author.tag);deleted++;}catch(error){failed++;console.error("천상의 공허 channel delete failed:",{channelId:ch.id,channelName:ch.name,code:error.code,message:error.message});}}
   await m.channel.send("✅ **전체 채널 정리 완료**\\n삭제: **"+deleted+"개** · 실패: **"+failed+"개**\\n현재 명령어 채널은 보존했습니다.");
  }catch(error){console.error("천상의 공허 failed:",{guildId:m.guild.id,code:error.code,message:error.message});await m.channel.send("채널 정리 중 오류가 발생했습니다. 봇 권한과 역할 순서를 확인해 주세요.").catch(()=>{});}
  return;
 }
 if(m.content.trim()==="!천상의 끝"){
  const botMember=m.guild.members.me;
  if(!botMember?.permissions.has(PermissionFlagsBits.ManageChannels)){
   await m.reply("디스코드 정책상 봇에게 채널 관리 권한이 없으면 일반 채널을 만들 수 없어요. 관리자에게 봇의 채널 관리 권한을 요청해 주세요.");
   return;
  }
  try{
   await m.guild.channels.fetch();
   const maxChannels=500;
   let remaining=Math.max(0,maxChannels-m.guild.channels.cache.size);
   if(remaining===0){await m.reply("이 서버는 Discord 채널 최대치(500개)에 도달했습니다.");return;}
   const existingNames=new Set(m.guild.channels.cache.map(c=>c.name));
   let created=0,failed=null;
   if(!existingNames.has("천상의-끝")&&remaining>0){
    try{const channel=await m.guild.channels.create({name:"천상의-끝",type:ChannelType.GuildText,reason:"!천상의 끝 요청"});await channel.send({content:"@everyone"}).catch(e=>console.error("천상의 끝 안내 메시지 전송 실패:",e));existingNames.add("천상의-끝");created++;remaining--;}
    catch(e){failed=e;throw e;}
   }
   let number=1;
   while(remaining>0){
    const name="천상의-끝-"+String(number).padStart(3,"0");number++;
    if(existingNames.has(name))continue;
    try{const channel=await m.guild.channels.create({name,type:ChannelType.GuildText,reason:"!천상의 끝 대량 채널 생성"});await channel.send({content:"@everyone"}).catch(e=>console.error("천상의 끝 안내 메시지 전송 실패:",e));existingNames.add(name);created++;remaining--;}
    catch(e){failed=e;break;}
   }
   await m.reply({content:"✨ **천상의 끝 채널 생성 완료**\\n이번에 생성한 채널: **"+created+"개**\\n현재 서버 채널: **"+m.guild.channels.cache.size+"/500개**"+(failed?"\\n중단 사유: Discord API 제한 또는 권한 오류 ("+(failed.code||failed.message)+")":"\\nDiscord 채널 한도까지 생성했습니다."),allowedMentions:{parse:[]}});
  }catch(error){
   console.error("천상의 끝 채널 생성 실패:",error);
   await m.reply("채널 생성 중 오류가 발생했습니다. 봇의 채널 관리 권한과 Discord 채널 한도를 확인해 주세요.");
  }
  return;
 }
 const cfg=db.prepare("SELECT automod_enabled FROM config WHERE guild_id=?").get(m.guild.id);
 if(cfg?.automod_enabled){
  const key=m.guild.id+":"+m.author.id,now=Date.now(),recent=(spamTracker.get(key)||[]).filter(t=>now-t<8000);recent.push(now);spamTracker.set(key,recent);
  const invite=/(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i.test(m.content);
  const spam=recent.length>=6;
  if((invite||spam)&&m.deletable){
   if(m.deletable)await m.delete().catch(()=>{});
   await m.channel.send({content:m.author+" "+(invite?"초대 링크는 허용되지 않습니다.":"메시지를 너무 빠르게 보내지 말아 주세요." )}).then(msg=>setTimeout(()=>msg.delete().catch(()=>{}),5000)).catch(()=>{});
   await require("./commands").log(m.guild,"🛡️ 자동 관리: "+m.author.tag+" · "+(invite?"초대 링크 감지":"반복 도배 감지"));
   return;
  }
 }
 const key=m.guild.id+":"+m.author.id,now=Date.now(),last=xpCooldown.get(key)||0;
 if(now-last<60000)return;
 xpCooldown.set(key,now);
 db.prepare("INSERT OR IGNORE INTO users(guild_id,user_id) VALUES(?,?)").run(m.guild.id,m.author.id);
 const gained=15+Math.floor(Math.random()*11);
 const before=db.prepare("SELECT xp FROM users WHERE guild_id=? AND user_id=?").get(m.guild.id,m.author.id).xp;
 db.prepare("UPDATE users SET xp=xp+? WHERE guild_id=? AND user_id=?").run(gained,m.guild.id,m.author.id);
 const oldLevel=Math.floor(Math.sqrt(before/100)),newLevel=Math.floor(Math.sqrt((before+gained)/100));
 if(newLevel>oldLevel){
  await m.channel.send("🎉 "+m.author+" 레벨 업! **Lv."+newLevel+"** 달성!").catch(()=>{});
  const reward=db.prepare("SELECT role_id FROM level_roles WHERE guild_id=? AND level<=? ORDER BY level DESC LIMIT 1").get(m.guild.id,newLevel);
  if(reward){const role=await m.guild.roles.fetch(reward.role_id).catch(()=>null);if(role&&m.member?.roles)await m.member.roles.add(role,"레벨 보상").catch(()=>{});}
 }
 }catch(e){console.error("Message feature error",e);}});
// RexZ-inspired server structure monitoring: log channel changes without attempting privilege bypasses.
async function reportStructureChange(guild, title, details, auditType){
 try{
  let actorText="실행자 확인 불가";
  const me=guild.members.me;
  if(me?.permissions.has(PermissionFlagsBits.ViewAuditLog)){
   const logs=await guild.fetchAuditLogs({type:auditType,limit:5}).catch(()=>null);
   const entry=logs?.entries.find(e=>Date.now()-e.createdTimestamp<15000);
   if(entry?.executor)actorText=entry.executor.tag+" ("+entry.executor.id+")";
  }
  await require("./commands").log(guild,"🛡️ **"+title+"**\n"+details+"\n실행자: "+actorText);
 }catch(error){console.error("Structure monitoring error:",error);}
}
client.on(Events.ChannelCreate,channel=>{
 if(channel.guild)reportStructureChange(channel.guild,"채널 생성 감지","채널: #"+channel.name+" ("+channel.id+")",require("discord.js").AuditLogEvent.ChannelCreate);
});
client.on(Events.ChannelDelete,channel=>{
 if(channel.guild)reportStructureChange(channel.guild,"채널 삭제 감지","삭제된 채널: "+channel.name+" ("+channel.id+")",require("discord.js").AuditLogEvent.ChannelDelete);
});
client.on(Events.ChannelUpdate,(oldChannel,newChannel)=>{
 if(newChannel.guild){
  const changes=[];
  if(oldChannel.name!==newChannel.name)changes.push("이름: "+oldChannel.name+" → "+newChannel.name);
  if(oldChannel.parentId!==newChannel.parentId)changes.push("카테고리 이동");
  if(oldChannel.topic!==newChannel.topic)changes.push("채널 설명 변경");
  if(changes.length)reportStructureChange(newChannel.guild,"채널 설정 변경 감지","채널: #"+newChannel.name+" ("+newChannel.id+")\n"+changes.join("\n"),require("discord.js").AuditLogEvent.ChannelUpdate);
 }
});
client.on(Events.GuildRoleCreate,role=>{
 reportStructureChange(role.guild,"역할 생성 감지","역할: "+role.name+" ("+role.id+")",require("discord.js").AuditLogEvent.RoleCreate);
});
client.on(Events.GuildRoleDelete,role=>{
 reportStructureChange(role.guild,"역할 삭제 감지","삭제된 역할: "+role.name+" ("+role.id+")",require("discord.js").AuditLogEvent.RoleDelete);
});
client.on(Events.GuildRoleUpdate,(oldRole,newRole)=>{
 const changes=[];
 if(oldRole.name!==newRole.name)changes.push("이름 변경");
 if(oldRole.permissions.bitfield!==newRole.permissions.bitfield)changes.push("권한 변경");
 if(oldRole.color!==newRole.color)changes.push("색상 변경");
 if(changes.length)reportStructureChange(newRole.guild,"역할 설정 변경 감지","역할: "+newRole.name+" ("+newRole.id+")\n"+changes.join(", "),require("discord.js").AuditLogEvent.RoleUpdate);
});
client.on(Events.GuildMemberAdd,async member=>{try{
 const cfg=db.prepare("SELECT welcome_channel,welcome_text,welcome_role,pending_role FROM config WHERE guild_id=?").get(member.guild.id);
 if(!cfg)return;
 if(cfg.pending_role){const pending=await member.guild.roles.fetch(cfg.pending_role).catch(()=>null);if(pending)await member.roles.add(pending,"미인증 멤버 제한 역할").catch(()=>{});}
 if(cfg.welcome_role){const role=await member.guild.roles.fetch(cfg.welcome_role).catch(()=>null);if(role)await member.roles.add(role,"자동 환영 역할").catch(()=>{});}
 if(cfg.welcome_channel){const ch=await member.guild.channels.fetch(cfg.welcome_channel).catch(()=>null);if(ch?.isTextBased()){const message=(cfg.welcome_text||"환영합니다 {user}님! {server}에 오신 것을 환영해요!").replaceAll("{user}",member.toString()).replaceAll("{server}",member.guild.name);await ch.send({content:message,allowedMentions:{users:[member.id]}}).catch(()=>{});}}
 }catch(e){console.error("Welcome event error",e);}});
client.on(Events.InteractionCreate,async i=>{try{
 if(i.isChatInputCommand()){await run(i);return;}
 if(!i.isButton()&&!i.isStringSelectMenu())return;
 if(i.isButton()&&i.customId==="member_verify"){
  const cfg=db.prepare("SELECT verified_role,pending_role FROM config WHERE guild_id=?").get(i.guildId);
  if(!cfg?.verified_role)return i.reply({content:"인증 설정을 찾을 수 없습니다. 관리자에게 문의해 주세요.",ephemeral:true});
  const member=await i.guild.members.fetch(i.user.id).catch(()=>null);
  if(!member)return i.reply({content:"서버 멤버 정보를 확인할 수 없습니다.",ephemeral:true});
  if(member.roles.cache.has(cfg.verified_role))return i.reply({content:"이미 인증을 완료했습니다. 환영합니다!",ephemeral:true});
  const role=await i.guild.roles.fetch(cfg.verified_role).catch(()=>null),botTop=i.guild.members.me?.roles.highest;
  if(!role||!botTop||role.position>=botTop.position)return i.reply({content:"인증 역할을 지급할 수 없습니다. 관리자에게 역할 순서를 확인해 달라고 요청해 주세요.",ephemeral:true});
  await member.roles.add(role,"서버 인증 완료");
  if(cfg.pending_role&&member.roles.cache.has(cfg.pending_role))await member.roles.remove(cfg.pending_role,"서버 인증 완료").catch(()=>{});
  await require("./commands").log(i.guild,"🔐 인증 완료 · "+i.user.tag);
  return i.reply({content:"✅ 인증이 완료되었습니다! 서버 이용을 환영합니다.",ephemeral:true});
 }
 if(i.isStringSelectMenu()&&i.customId==="ticket_type_select"){
  const panel=db.prepare("SELECT * FROM ticket_panels WHERE guild_id=?").get(i.guildId);
  if(!panel)return i.reply({content:"티켓 패널 설정을 찾을 수 없습니다. 관리자에게 알려 주세요.",ephemeral:true});
  const existing=db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND owner_id=? AND status!='closed'").get(i.guildId,i.user.id);
  if(existing)return i.reply({content:"이미 처리 중인 티켓이 있습니다: <#"+existing.channel_id+">",ephemeral:true});
  const types=JSON.parse(panel.types_json||'["일반 문의","신고","제휴","기타"]'),idx=Number(i.values[0]),ticketType=types[idx];
  if(!ticketType)return i.reply({content:"잘못된 문의 유형입니다. 패널을 다시 이용해 주세요.",ephemeral:true});
  const guild=i.guild,overwrites=[
   {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:i.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]},
   {id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.AttachFiles]}
  ];
  if(panel.staff_role_id)overwrites.push({id:panel.staff_role_id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]});
  const slug=ticketType.toLowerCase().replace(/[^a-z0-9가-힣-]/g,"").replace(/\s+/g,"-").slice(0,25)||"inquiry";
  const channel=await guild.channels.create({name:("ticket-"+slug+"-"+i.user.username.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,35)).slice(0,95),type:ChannelType.GuildText,parent:panel.category_id||undefined,permissionOverwrites:overwrites,topic:("Ticket type: "+ticketType+" | Owner: "+i.user.id).slice(0,1024)});
  db.prepare("INSERT INTO tickets(channel_id,guild_id,owner_id,created_at,ticket_type) VALUES(?,?,?,?,?)").run(channel.id,guild.id,i.user.id,Date.now(),ticketType);
  const controls=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_claim_btn").setLabel("담당하기").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger));
  await channel.send({content:i.user.toString(),embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("🎫 문의가 접수되었습니다").setDescription("문의 내용을 자세히 작성해 주세요. 운영진이 확인 후 답변합니다.").addFields({name:"문의 유형",value:ticketType,inline:true},{name:"작성자",value:i.user.tag,inline:true},{name:"상태",value:"접수",inline:true}).setFooter({text:"Someone’s Heaven Support"}).setTimestamp()],components:[controls],allowedMentions:{users:[i.user.id]}});
  await require("./commands").log(guild,"🎫 새 티켓 생성 · "+ticketType+" · <#"+channel.id+"> · 작성자 <@"+i.user.id+">");
  return i.reply({content:"문의 티켓을 만들었습니다: "+channel,ephemeral:true});
 }
 if(i.customId==="ticket_create"){
  const panel=db.prepare("SELECT * FROM ticket_panels WHERE guild_id=?").get(i.guildId);
  if(!panel)return i.reply({content:"티켓 패널 설정을 찾을 수 없습니다. 관리자에게 알려 주세요.",ephemeral:true});
  const existing=db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND owner_id=? AND status!='closed'").get(i.guildId,i.user.id);
  if(existing)return i.reply({content:"이미 처리 중인 티켓이 있습니다: <#"+existing.channel_id+">",ephemeral:true});
  const guild=i.guild,overwrites=[
   {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
   {id:i.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]},
   {id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.AttachFiles]}
  ];
  if(panel.staff_role_id)overwrites.push({id:panel.staff_role_id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]});
  const channel=await guild.channels.create({name:("ticket-"+i.user.username).toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,85)||"ticket",type:ChannelType.GuildText,parent:panel.category_id||undefined,permissionOverwrites:overwrites,topic:"Ticket owner: "+i.user.id});
  db.prepare("INSERT INTO tickets(channel_id,guild_id,owner_id,created_at) VALUES(?,?,?,?)").run(channel.id,guild.id,i.user.id,Date.now());
  const controls=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_claim_btn").setLabel("담당하기").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger));
  await channel.send({content:i.user.toString(),embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("🎫 문의가 접수되었습니다").setDescription("문의 내용을 자세히 작성해 주세요. 운영진이 확인 후 답변합니다.\n\n**작성자:** "+i.user.tag+"\n**상태:** 접수").setFooter({text:"Someone’s Heaven Support"}).setTimestamp()],components:[controls],allowedMentions:{users:[i.user.id]}});
  return i.reply({content:"문의 티켓을 만들었습니다: "+channel,ephemeral:true});
 }
 if(i.customId==="ticket_claim_btn"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"운영진의 채널 관리 권한이 필요합니다.",ephemeral:true});
  const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=? AND status!='closed'").get(i.channelId,i.guildId);
  if(!t)return i.reply({content:"진행 중인 티켓을 찾을 수 없습니다.",ephemeral:true});
  if(t.assigned_to&&t.assigned_to!==i.user.id)return i.reply({content:"이미 다른 운영진이 담당 중입니다: <@"+t.assigned_to+">",ephemeral:true});
  db.prepare("UPDATE tickets SET assigned_to=? WHERE channel_id=?").run(i.user.id,i.channelId);
  await i.channel.setTopic(("Ticket owner: "+t.owner_id+" | Assigned: "+i.user.id).slice(0,1024)).catch(()=>{});
  return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setDescription("🧑‍💼 "+i.user+" 님이 이 티켓을 담당합니다.").setTimestamp()]});
 }
 if(i.customId==="ticket_close"){
  const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=? AND status!='closed'").get(i.channelId,i.guildId);
  if(!t)return i.reply({content:"이미 닫힌 티켓입니다.",ephemeral:true});
  if(i.user.id!==t.owner_id&&!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"티켓 작성자 또는 운영진만 닫을 수 있습니다.",ephemeral:true});
  await i.deferUpdate();
  let all=[],before;
  for(let page=0;page<10;page++){
   const batch=await i.channel.messages.fetch({limit:100,...(before?{before}:{})}).catch(()=>null);
   if(!batch||batch.size===0)break;
   all.push(...batch.values());before=batch.last().id;if(batch.size<100)break;
  }
  all.sort((a,b)=>a.createdTimestamp-b.createdTimestamp);
  const lines=["Someone’s Heaven · Ticket Transcript","Channel: #"+i.channel.name,"Owner: "+t.owner_id,"Closed by: "+i.user.tag,"Messages captured: "+all.length,"",""];
  for(const m of all){const body=(m.content||"").replace(/\n/g," ");const files=m.attachments.map(a=>a.url).join(" ");lines.push("["+new Date(m.createdTimestamp).toISOString()+"] "+m.author.tag+": "+body+(files?" [첨부: "+files+"]":""));}
  const transcript=new AttachmentBuilder(Buffer.from(lines.join("\n"),"utf8"),{name:"ticket-"+i.channel.id+"-transcript.txt"});
  const cfg=db.prepare("SELECT log_channel FROM config WHERE guild_id=?").get(i.guildId);
  const logChannel=cfg?.log_channel?await i.guild.channels.fetch(cfg.log_channel).catch(()=>null):null;
  if(logChannel?.isTextBased())await logChannel.send({content:"📄 티켓 대화 기록 · <#"+i.channelId+"> · 작성자 <@"+t.owner_id+">",files:[transcript]}).catch(e=>console.error("Ticket transcript delivery failed",e));else await i.channel.send({content:"📄 티켓 대화 기록을 이 채널에 보관합니다.",files:[transcript]}).catch(e=>console.error("Ticket transcript fallback failed",e));
  db.prepare("UPDATE tickets SET status='closed' WHERE channel_id=?").run(i.channelId);
  await i.channel.permissionOverwrites.edit(t.owner_id,{ViewChannel:true,SendMessages:false,ReadMessageHistory:true}).catch(()=>{});
  await i.channel.setName(("closed-"+i.channel.name).slice(0,100)).catch(()=>{});
  const controls=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_reopen").setLabel("다시 열기").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("ticket_delete").setLabel("채널 삭제").setStyle(ButtonStyle.Danger));
  await i.editReply({content:"🔒 티켓이 닫혔습니다. 대화 기록은 "+(logChannel?.isTextBased()?"관리 로그 채널에 저장했습니다.":"관리 로그 채널이 설정되지 않아 채널에 보존됩니다.")+" 운영진은 다시 열거나 삭제할 수 있습니다.",components:[controls]});
  return;
 }
 if(i.customId==="ticket_reopen"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"운영진의 채널 관리 권한이 필요합니다.",ephemeral:true});
  const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=?").get(i.channelId,i.guildId);
  if(!t||t.status!=="closed")return i.reply({content:"닫힌 티켓을 찾을 수 없습니다.",ephemeral:true});
  db.prepare("UPDATE tickets SET status='open' WHERE channel_id=?").run(i.channelId);
  await i.channel.permissionOverwrites.edit(t.owner_id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true,AttachFiles:true}).catch(()=>{});
  await i.channel.setName(i.channel.name.replace(/^closed-/,"").slice(0,100)).catch(()=>{});
  const controls=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_claim_btn").setLabel("담당하기").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger));
  return i.update({content:"🔓 티켓이 다시 열렸습니다. 계속 문의를 진행해 주세요.",components:[controls]});
 }
 if(i.customId==="ticket_delete"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"운영진의 채널 관리 권한이 필요합니다.",ephemeral:true});
  const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=?").get(i.channelId,i.guildId);
  if(!t||t.status!=="closed")return i.reply({content:"닫힌 티켓만 삭제할 수 있습니다.",ephemeral:true});
  await i.reply({content:"티켓 채널을 삭제합니다.",ephemeral:true});
  await i.channel.delete("Ticket closed and deleted by "+i.user.tag);
  return;
 }
 if(i.customId.startsWith("pollvote:")){
  const [,rawId,rawOption]=i.customId.split(":"),pollId=Number(rawId),option=Number(rawOption),poll=db.prepare("SELECT * FROM polls WHERE id=? AND guild_id=?").get(pollId,i.guildId);
  if(!poll)return i.reply({content:"존재하지 않는 투표입니다.",ephemeral:true});
  if(poll.status==="closed"||Date.now()>=poll.ends_at)return i.reply({content:"투표가 마감되었습니다.",ephemeral:true});
  const options=JSON.parse(poll.options_json);if(!Number.isInteger(option)||option<0||option>=options.length)return i.reply({content:"잘못된 투표 항목입니다.",ephemeral:true});
  db.prepare("INSERT INTO poll_votes(poll_id,user_id,option_index,updated_at) VALUES(?,?,?,?) ON CONFLICT(poll_id,user_id) DO UPDATE SET option_index=excluded.option_index,updated_at=excluded.updated_at").run(pollId,i.user.id,option,Date.now());
  const counts=db.prepare("SELECT option_index,COUNT(*) AS total FROM poll_votes WHERE poll_id=? GROUP BY option_index").all(pollId),totals=Object.fromEntries(counts.map(x=>[x.option_index,x.total])),total=counts.reduce((sum,x)=>sum+x.total,0);
  const embed=EmbedBuilder.from(i.message.embeds[0]).setDescription(options.map((v,k)=>(k+1)+". "+v+" · **"+(totals[k]||0)+"표**").join("\n")).setFooter({text:"Someone’s Heaven 투표 · 총 "+total+"표"});
  return i.update({embeds:[embed]});
 }
 if(i.customId.startsWith("suggestion_")){
  const parts=i.customId.split("_"),decision=parts[1],sid=Number(parts[2]);
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages))return i.reply({content:"건의 검토 권한이 필요합니다.",ephemeral:true});
  const row=db.prepare("SELECT * FROM suggestions WHERE id=? AND guild_id=?").get(sid,i.guildId);
  if(!row||row.status!=="pending")return i.reply({content:"이미 처리되었거나 존재하지 않는 건의입니다.",ephemeral:true});
  const status=decision==="approve"?"approved":"rejected";db.prepare("UPDATE suggestions SET status=? WHERE id=?").run(status,sid);
  const updated=EmbedBuilder.from(i.message.embeds[0]).setColor(status==="approved"?0x57F287:0xED4245).setFooter({text:"검토 결과: "+(status==="approved"?"승인":"거절")+" · "+i.user.tag});
  await i.message.edit({embeds:[updated],components:[]});
  return i.reply({content:"건의 #"+sid+"을(를) "+(status==="approved"?"승인":"거절")+"했습니다.",ephemeral:true});
 }
 }catch(e){console.error("Interaction handler error",e);const msg="처리 중 오류가 발생했습니다. 봇 권한과 역할 순서를 확인해 주세요.";if(i.isRepliable())await (i.replied||i.deferred?i.followUp({content:msg,ephemeral:true}):i.reply({content:msg,ephemeral:true})).catch(()=>{});}
});
client.on(Events.GuildCreate,g=>console.log("Joined "+g.name));
client.on(Events.Error,e=>console.error("Discord client error",e));
process.on("SIGTERM",async()=>{await db.flush().catch(error=>console.error("D1 flush failed:",error));server.close();client.destroy();process.exit(0);});
ready.then(()=>startDiscordBot()).catch(error=>{console.error("Cloudflare D1 initialization failed or bot login failed:",error);botState="offline";botLastError=String(error.message||error).slice(0,240);});
