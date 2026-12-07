process.env.SKIP_D1_INIT="1";
require("dotenv").config();
const {REST,Routes}=require("discord.js");
const {cmds}=require("./commands");
const token=process.env.DISCORD_TOKEN;
const clientId=process.env.DISCORD_CLIENT_ID||process.env.CLIENT_ID||"1578666234898030624";
if(!token)throw new Error("DISCORD_TOKEN 환경변수를 설정하세요.");
if(!clientId)throw new Error("DISCORD_CLIENT_ID 환경변수를 설정하세요.");
const rest=new REST({version:"10"}).setToken(token);
(async()=>{
 const route=process.env.GUILD_ID
  ?Routes.applicationGuildCommands(clientId,process.env.GUILD_ID)
  :Routes.applicationCommands(clientId);
 const registered=await rest.put(route,{body:cmds.map(c=>c.toJSON())});
 console.log("Slash commands registered before bot startup:",registered.length,"application:",clientId,process.env.GUILD_ID?"guild:"+process.env.GUILD_ID:"global");
})().catch(error=>{console.error("Slash command registration failed:",error?.rawError||error);process.exit(1);});
