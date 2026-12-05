require("dotenv").config();
const express=require("express");
const {Client,GatewayIntentBits,Events,EmbedBuilder,PermissionFlagsBits,ChannelType,ActionRowBuilder,ButtonBuilder,ButtonStyle,AttachmentBuilder}=require("discord.js");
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
process.on("SIGTERM",()=>{server.close();client.destroy();process.exit(0);});
client.login(process.env.DISCORD_TOKEN);
