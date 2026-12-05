process.env.SKIP_D1_INIT="1";
require("dotenv").config();
const {REST,Routes}=require("discord.js");
const {cmds}=require("./commands");
if(!process.env.DISCORD_TOKEN||!process.env.CLIENT_ID)throw new Error("DISCORD_TOKEN과 CLIENT_ID를 설정하세요.");
const rest=new REST({version:"10"}).setToken(process.env.DISCORD_TOKEN);
(async()=>{const route=process.env.GUILD_ID?Routes.applicationGuildCommands(process.env.CLIENT_ID,process.env.GUILD_ID):Routes.applicationCommands(process.env.CLIENT_ID);await rest.put(route,{body:cmds.map(c=>c.toJSON())});console.log("명령어 "+cmds.length+"개 등록 완료");})().catch(e=>{console.error(e);process.exit(1);});
