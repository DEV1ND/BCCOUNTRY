require("dotenv").config();
const express=require("express");
const {Client,GatewayIntentBits,Events,EmbedBuilder,PermissionFlagsBits}=require("discord.js");
const {db,ensureUser,getUser}=require("./db");
const {cmds,run,log}=require("./commands");
if(!process.env.DISCORD_TOKEN){console.error("DISCORD_TOKEN 환경변수가 필요합니다.");process.exit(1);}
const app=express();app.get("/",(_,res)=>res.status(200).send("NEXUS BOT is running"));app.get("/health",(_,res)=>res.json({ok:true,bot:client?.isReady()||false}));const server=app.listen(process.env.PORT||3000,"0.0.0.0");
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers,GatewayIntentBits.GuildMessages,GatewayIntentBits.MessageContent]});
client.once(Events.ClientReady,c=>{console.log("Logged in as "+c.user.tag);c.user.setActivity("/help | Community");});
client.on(Events.InteractionCreate,async i=>{try{if(i.isChatInputCommand())await run(i);else if(i.isButton()&&i.customId==="ticket_close"){const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(i.channelId);if(!t)return i.reply({content:"이미 닫힌 티켓입니다.",ephemeral:true});if(i.user.id!==t.owner_id&&!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"작성자 또는 채널 관리 권한이 필요합니다.",ephemeral:true});db.prepare("UPDATE tickets SET status='closed' WHERE channel_id=?").run(i.channelId);await i.reply("티켓을 닫습니다.");setTimeout(()=>i.channel.delete().catch(()=>{}),4000);}}catch(e){console.error(e);const msg="처리 중 오류가 발생했습니다. 봇 권한과 역할 순서를 확인해 주세요.";if(i.isRepliable())await (i.replied||i.deferred?i.followUp({content:msg,ephemeral:true}):i.reply({content:msg,ephemeral:true})).catch(()=>{});}});
client.on(Events.GuildMemberAdd,async m=>{const c=db.prepare("SELECT welcome_channel,welcome_text FROM config WHERE guild_id=?").get(m.guild.id);if(!c?.welcome_channel)return;const ch=await m.guild.channels.fetch(c.welcome_channel).catch(()=>null);if(ch?.isTextBased())await ch.send({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("새 멤버 환영!").setDescription((c.welcome_text||"환영합니다 {user}님!").replaceAll("{user}",m.toString()).replaceAll("{server}",m.guild.name)).setThumbnail(m.user.displayAvatarURL())]}).catch(()=>{});});
const cooldown=new Map();
client.on(Events.MessageCreate,async m=>{if(!m.guild||m.author.bot||!m.content.trim())return;const key=m.guild.id+":"+m.author.id,now=Date.now();if(now-(cooldown.get(key)||0)<60000)return;cooldown.set(key,now);ensureUser.run(m.guild.id,m.author.id);const old=getUser.get(m.guild.id,m.author.id),xp=old.xp+Math.floor(Math.random()*11)+15,level=Math.floor(Math.sqrt(xp/100));db.prepare("UPDATE users SET xp=?,coins=coins+2 WHERE guild_id=? AND user_id=?").run(xp,m.guild.id,m.author.id);if(level>Math.floor(Math.sqrt(old.xp/100)))m.channel.send("🎉 "+m.author+" 레벨 업! Lv."+level).catch(()=>{});});
client.on(Events.GuildCreate,g=>console.log("Joined "+g.name));
client.on(Events.Error,e=>console.error("Discord client error",e));
process.on("SIGTERM",()=>{server.close();client.destroy();process.exit(0);});
client.login(process.env.DISCORD_TOKEN);
