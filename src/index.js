require("dotenv").config();
const express=require("express");
const {Client,GatewayIntentBits,Events,EmbedBuilder,PermissionFlagsBits}=require("discord.js");
const {db}=require("./db");
const {run}=require("./commands");
if(!process.env.DISCORD_TOKEN){console.error("DISCORD_TOKEN 환경변수가 필요합니다.");process.exit(1);}
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMessages]});
const xpCooldown=new Map();
const app=express();app.get("/",(_,res)=>res.status(200).send("Someone’s Heaven is running"));app.get("/health",(_,res)=>res.json({ok:true,bot:client.isReady()}));const server=app.listen(process.env.PORT||3000,"0.0.0.0");
client.once(Events.ClientReady,c=>{console.log("Logged in as "+c.user.tag);c.user.setActivity("/help | Community");});
client.on(Events.MessageCreate,async m=>{try{if(!m.guild||m.author.bot)return;const key=m.guild.id+":"+m.author.id,now=Date.now(),last=xpCooldown.get(key)||0;if(now-last<60000)return;xpCooldown.set(key,now);db.prepare("INSERT OR IGNORE INTO users(guild_id,user_id) VALUES(?,?)").run(m.guild.id,m.author.id);const gained=15+Math.floor(Math.random()*11);db.prepare("UPDATE users SET xp=xp+? WHERE guild_id=? AND user_id=?").run(gained,m.guild.id,m.author.id);}catch(e){console.error("XP event error",e);}});
client.on(Events.InteractionCreate,async i=>{try{if(i.isChatInputCommand())await run(i);else if(i.isButton()&&i.customId==="ticket_close"){const t=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND status='open'").get(i.channelId);if(!t)return i.reply({content:"이미 닫힌 티켓입니다.",ephemeral:true});if(i.user.id!==t.owner_id&&!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"작성자 또는 채널 관리 권한이 필요합니다.",ephemeral:true});db.prepare("UPDATE tickets SET status='closed' WHERE channel_id=?").run(i.channelId);await i.reply("티켓을 닫습니다.");setTimeout(()=>i.channel.delete().catch(()=>{}),4000);}}catch(e){console.error(e);const msg="처리 중 오류가 발생했습니다. 봇 권한과 역할 순서를 확인해 주세요.";if(i.isRepliable())await (i.replied||i.deferred?i.followUp({content:msg,ephemeral:true}):i.reply({content:msg,ephemeral:true})).catch(()=>{});}});
client.on(Events.GuildCreate,g=>console.log("Joined "+g.name));
client.on(Events.Error,e=>console.error("Discord client error",e));
process.on("SIGTERM",()=>{server.close();client.destroy();process.exit(0);});
client.login(process.env.DISCORD_TOKEN);
