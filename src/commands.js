const {SlashCommandBuilder,PermissionFlagsBits,ChannelType,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle} = require("discord.js");
const {db,ensureUser,getUser} = require("./db");
const cmds = [
 new SlashCommandBuilder().setName("help").setDescription("봇 명령어 안내"),
 new SlashCommandBuilder().setName("ping").setDescription("봇 응답 확인"),
 new SlashCommandBuilder().setName("rank").setDescription("내 레벨과 경험치 확인"),
 new SlashCommandBuilder().setName("leaderboard").setDescription("서버 레벨 랭킹"),
 new SlashCommandBuilder().setName("balance").setDescription("내 포인트 확인"),
 new SlashCommandBuilder().setName("daily").setDescription("일일 출석 보상 받기"),
 new SlashCommandBuilder().setName("warn").setDescription("멤버 경고 기록").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유").setRequired(true)),
 new SlashCommandBuilder().setName("warnings").setDescription("경고 내역 조회").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)),
 new SlashCommandBuilder().setName("timeout").setDescription("멤버 타임아웃").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addIntegerOption(o=>o.setName("minutes").setDescription("분 (1~40320)").setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("kick").setDescription("멤버 추방").setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("ban").setDescription("멤버 차단").setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("clear").setDescription("메시지 일괄 삭제").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o=>o.setName("count").setDescription("1~100개").setMinValue(1).setMaxValue(100).setRequired(true)),
 new SlashCommandBuilder().setName("config").setDescription("커뮤니티 채널 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption(o=>o.setName("type").setDescription("설정 종류").setRequired(true).addChoices({name:"환영 채널",value:"welcome"},{name:"관리 로그",value:"logs"},{name:"건의 채널",value:"suggestions"})).addChannelOption(o=>o.setName("channel").setDescription("설정할 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)),
 new SlashCommandBuilder().setName("ticket").setDescription("비공개 문의 티켓 생성").addRoleOption(o=>o.setName("staff_role").setDescription("티켓을 볼 수 있는 운영진 역할")),
 new SlashCommandBuilder().setName("suggest").setDescription("운영진에게 건의 제출").addStringOption(o=>o.setName("content").setDescription("건의 내용").setMaxLength(1500).setRequired(true))
];
async function log(guild,text){
 const c=db.prepare("SELECT log_channel FROM config WHERE guild_id=?").get(guild.id);
 if(!c?.log_channel)return;
 const ch=await guild.channels.fetch(c.log_channel).catch(()=>null);
 if(ch?.isTextBased()) await ch.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setDescription(text).setTimestamp()]}).catch(()=>{});
}
async function run(i){
 const n=i.commandName,g=i.guild,u=i.user;
 if(n==="ping")return i.reply({content:"🏓 Pong!",ephemeral:true});
 if(n==="help")return i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("Someone’s Heaven").setDescription("**커뮤니티**\n/rank · /leaderboard · /balance · /daily · /ticket · /suggest\n\n**관리**\n/warn · /warnings · /timeout · /kick · /ban · /clear\n\n**설정**\n/config")],ephemeral:true});
 if(!g)return i.reply({content:"서버에서 사용해 주세요.",ephemeral:true});
 ensureUser.run(g.id,u.id);
 if(n==="rank"){const m=getUser.get(g.id,u.id),level=Math.floor(Math.sqrt(m.xp/100));return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle(u.username+"님의 레벨").addFields({name:"레벨",value:String(level),inline:true},{name:"경험치",value:m.xp+" XP",inline:true})]});}
 if(n==="leaderboard"){const rows=db.prepare("SELECT user_id,xp FROM users WHERE guild_id=? ORDER BY xp DESC LIMIT 10").all(g.id);return i.reply({embeds:[new EmbedBuilder().setTitle("🏆 경험치 랭킹").setDescription(rows.length?rows.map((r,k)=>(k+1)+". <@"+r.user_id+"> — "+r.xp+" XP").join("\n"):"아직 기록이 없습니다.") ]});}
 if(n==="balance"){return i.reply({content:"보유 포인트: **"+getUser.get(g.id,u.id).coins.toLocaleString()+"P**",ephemeral:true});}
 if(n==="daily"){const m=getUser.get(g.id,u.id),now=Date.now();if(now-m.last_daily<86400000)return i.reply({content:"오늘 출석 보상은 이미 받았습니다.",ephemeral:true});db.prepare("UPDATE users SET coins=coins+100,last_daily=? WHERE guild_id=? AND user_id=?").run(now,g.id,u.id);return i.reply({content:"🎁 출석 완료! 100P 지급"});}
 if(n==="warn"){const t=i.options.getUser("user"),r=i.options.getString("reason");db.prepare("INSERT INTO warnings(guild_id,user_id,moderator_id,reason,created_at) VALUES(?,?,?,?,?)").run(g.id,t.id,u.id,r,Date.now());await log(g,"⚠️ <@"+t.id+"> 경고: "+r+" · 담당 <@"+u.id+">");return i.reply({content:t.tag+" 경고 기록 완료"});}
 if(n==="warnings"){const t=i.options.getUser("user"),rows=db.prepare("SELECT reason,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10").all(g.id,t.id);return i.reply({content:rows.length?rows.map((r,k)=>(k+1)+". "+r.reason+" · <t:"+Math.floor(r.created_at/1000)+":R>").join("\n"):"경고 기록이 없습니다.",ephemeral:true});}
 if(n==="timeout"){const t=i.options.getUser("user"),m=i.options.getInteger("minutes"),r=i.options.getString("reason")||"운영 정책 위반";await (await g.members.fetch(t.id)).timeout(m*60000,r);await log(g,"🔇 <@"+t.id+"> "+m+"분 타임아웃 · "+r);return i.reply({content:t.tag+" 타임아웃 완료"});}
 if(n==="kick"||n==="ban"){const t=i.options.getUser("user"),r=i.options.getString("reason")||"운영 정책 위반",member=await g.members.fetch(t.id);if(n==="kick")await member.kick(r);else await member.ban({reason:r});await log(g,(n==="kick"?"추방":"차단")+" · "+t.tag+" · "+r);return i.reply({content:t.tag+(n==="kick"?" 추방":" 차단")+" 완료"});}
 if(n==="clear"){const amount=i.options.getInteger("count"),deleted=await i.channel.bulkDelete(amount,true);return i.reply({content:deleted.size+"개 메시지를 삭제했습니다.",ephemeral:true});}
 if(n==="config"){const type=i.options.getString("type"),ch=i.options.getChannel("channel"),col=({welcome:"welcome_channel",logs:"log_channel",suggestions:"suggestion_channel"})[type];db.prepare("INSERT INTO config(guild_id,"+col+") VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET "+col+"=excluded."+col).run(g.id,ch.id);return i.reply({content:"설정 완료: "+ch,ephemeral:true});}
 if(n==="ticket"){const staffRole=i.options.getRole("staff_role");const already=db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND owner_id=? AND status='open'").get(g.id,u.id);if(already)return i.reply({content:"열린 티켓이 있습니다: <#"+already.channel_id+">",ephemeral:true});const ch=await g.channels.create({name:"ticket-"+u.id.slice(-5),type:ChannelType.GuildText,permissionOverwrites:[{id:g.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:u.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},...(staffRole?[{id:staffRole.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[]),{id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ManageChannels]}]});db.prepare("INSERT INTO tickets(channel_id,guild_id,owner_id,created_at) VALUES(?,?,?,?)").run(ch.id,g.id,u.id,Date.now());await ch.send({content:u+" 문의 내용을 남겨주세요."+(staffRole?" 운영진 역할: "+staffRole:" 운영진 역할은 /ticket 실행 시 staff_role로 지정할 수 있습니다."),components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger))]});return i.reply({content:"티켓 생성: "+ch,ephemeral:true});}
 if(n==="suggest"){const row=db.prepare("SELECT suggestion_channel FROM config WHERE guild_id=?").get(g.id),ch=row?.suggestion_channel?await g.channels.fetch(row.suggestion_channel).catch(()=>null):null;if(!ch?.isTextBased())return i.reply({content:"관리자가 /config로 건의 채널을 설정해야 합니다.",ephemeral:true});await ch.send({embeds:[new EmbedBuilder().setColor(0xFEE75C).setTitle("새 건의사항").setDescription(i.options.getString("content")).setFooter({text:"작성자: "+u.tag}).setTimestamp()]});return i.reply({content:"건의사항을 전달했습니다.",ephemeral:true});}
}
module.exports={cmds,run,log};
