require("dotenv").config();
const express=require("express");
const {Client,GatewayIntentBits,Events,EmbedBuilder,PermissionFlagsBits}=require("discord.js");
const {db}=require("./db");
const {run}=require("./commands");
if(!process.env.DISCORD_TOKEN){console.error("DISCORD_TOKEN 환경변수가 필요합니다.");process.exit(1);}
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages,GatewayIntentBits.GuildMembers,GatewayIntentBits.MessageContent]});
const xpCooldown=new Map();
const app=express();app.get("/",(_,res)=>res.status(200).send("Someone’s Heaven is running"));app.get("/health",(_,res)=>res.json({ok:true,bot:client.isReady()}));const server=app.listen(process.env.PORT||3000,"0.0.0.0");
client.once(Events.ClientReady,c=>{console.log("Logged in as "+c.user.tag);c.user.setActivity("/help | Community");});
const spamTracker=new Map();
client.on(Events.MessageCreate,async m=>{try{
 if(!m.guild||m.author.bot)return;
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
client.on(Events.GuildMemberAdd,async member=>{try{
 const cfg=db.prepare("SELECT welcome_channel,welcome_text,welcome_role FROM config WHERE guild_id=?").get(member.guild.id);
 if(!cfg)return;
 if(cfg.welcome_role){const role=await member.guild.roles.fetch(cfg.welcome_role).catch(()=>null);if(role)await member.roles.add(role,"자동 환영 역할").catch(()=>{});}
 if(cfg.welcome_channel){const ch=await member.guild.channels.fetch(cfg.welcome_channel).catch(()=>null);if(ch?.isTextBased()){const message=(cfg.welcome_text||"환영합니다 {user}님! {server}에 오신 것을 환영해요!").replaceAll("{user}",member.toString()).replaceAll("{server}",member.guild.name);await ch.send({content:message,allowedMentions:{users:[member.id]}}).catch(()=>{});}}
 }catch(e){console.error("Welcome event error",e);}});
client.on(Events.InteractionCreate,async i=>{try{if(i.isChatInputCommand())await run(i);else if(i.isButton()&&i.customId.startsWith("pollvote:")){const [,rawId,rawOption]=i.customId.split(":"),pollId=Number(rawId),option=Number(rawOption),poll=db.prepare("SELECT * FROM polls WHERE id=? AND guild_id=?").get(pollId,i.guildId);if(!poll)return i.reply({content:"존재하지 않는 투표입니다.",ephemeral:true});if(poll.status==="closed"||Date.now()>=poll.ends_at){return i.reply({content:"투표가 마감되었습니다.",ephemeral:true});}const options=JSON.parse(poll.options_json);if(!Number.isInteger(option)||option<0||option>=options.length)return i.reply({content:"잘못된 투표 항목입니다.",ephemeral:true});db.prepare("INSERT INTO poll_votes(poll_id,user_id,option_index,updated_at) VALUES(?,?,?,?) ON CONFLICT(poll_id,user_id) DO UPDATE SET option_index=excluded.option_index,updated_at=excluded.updated_at").run(pollId,i.user.id,option,Date.now());const counts=db.prepare("SELECT option_index,COUNT(*) AS total FROM poll_votes WHERE poll_id=? GROUP BY option_index").all(pollId),totals=Object.fromEntries(counts.map(x=>[x.option_index,x.total])),total=counts.reduce((sum,x)=>sum+x.total,0);const embed=EmbedBuilder.from(i.message.embeds[0]).setDescription(options.map((v,k)=>(k+1)+". "+v+" · **"+(totals[k]||0)+"표**").join("\n")).setFooter({text:"Someone’s Heaven 투표 · 총 "+total+"표"});await i.update({embeds:[embed]});}else if(i.isButton()&&i.customId.startsWith("suggestion_")){const parts=i.customId.split("_"),decision=parts[1],sid=Number(parts[2]);if(!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages))return i.reply({content:"건의 검토 권한이 필요합니다.",ephemeral:true});const row=db.prepare("SELECT * FROM suggestions WHERE id=? AND guild_id=?").get(sid,i.guildId);if(!row||row.status!=="pending")return i.reply({content:"이미 처리되었거나 존재하지 않는 건의입니다.",ephemeral:true});const status=decision==="approve"?"approved":"rejected";db.prepare("UPDATE suggestions SET status=? WHERE id=?").run(status,sid);const embed=i.message.embeds[0];const updated=EmbedBuilder.from(embed).setColor(status==="approved"?0x57F287:0xED4245).setFooter({text:"검토 결과: "+(status==="approved"?"승인":"거절")+" · "+i.user.tag});await i.message.edit({embeds:[updated],components:[]});await i.reply({content:"건의 #"+sid+"을(를) "+(status==="approved"?"승인":"거절")+"했습니다.",ephemeral:true});}else if(i.isButton()&&i.customId==="ticket_close"){const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status!='closed'").get(i.channelId);if(!t)return i.reply({content:"이미 닫힌 티켓입니다.",ephemeral:true});if(i.user.id!==t.owner_id&&!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"작성자 또는 채널 관리 권한이 필요합니다.",ephemeral:true});db.prepare("UPDATE tickets SET status='closed' WHERE channel_id=?").run(i.channelId);await i.channel.permissionOverwrites.edit(t.owner_id,{SendMessages:false}).catch(()=>{});await i.channel.setName(("closed-"+i.channel.name).slice(0,100)).catch(()=>{});const disabledRow=new (require("discord.js").ActionRowBuilder)().addComponents(new (require("discord.js").ButtonBuilder)().setCustomId("ticket_closed").setLabel("티켓 닫힘").setStyle(2).setDisabled(true));await i.update({content:"🔒 티켓이 닫혔습니다. 대화 기록은 보존되며 운영진은 계속 확인할 수 있습니다.",components:[disabledRow]});}}catch(e){console.error(e);const msg="처리 중 오류가 발생했습니다. 봇 권한과 역할 순서를 확인해 주세요.";if(i.isRepliable())await (i.replied||i.deferred?i.followUp({content:msg,ephemeral:true}):i.reply({content:msg,ephemeral:true})).catch(()=>{});}});
client.on(Events.GuildCreate,g=>console.log("Joined "+g.name));
client.on(Events.Error,e=>console.error("Discord client error",e));
process.on("SIGTERM",()=>{server.close();client.destroy();process.exit(0);});
client.login(process.env.DISCORD_TOKEN);
