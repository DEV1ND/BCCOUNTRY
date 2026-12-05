const {SlashCommandBuilder,PermissionFlagsBits,ChannelType,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,InteractionContextType,ApplicationIntegrationType} = require("discord.js");
const {db,ensureUser,getUser} = require("./db");
const cmds = [
 new SlashCommandBuilder().setName("help").setDescription("봇 명령어 안내"),
 new SlashCommandBuilder().setName("ping").setDescription("봇 응답 확인"),
 new SlashCommandBuilder().setName("say").setDescription("봇이 대신 메시지 보내기").addStringOption(o=>o.setName("message").setDescription("봇이 보낼 내용").setMinLength(1).setMaxLength(1900).setRequired(true)),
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
 new SlashCommandBuilder().setName("poll").setDescription("커뮤니티 투표 만들기").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(o=>o.setName("question").setDescription("투표 질문").setMaxLength(200).setRequired(true)).addStringOption(o=>o.setName("option1").setDescription("선택지 1").setMaxLength(80).setRequired(true)).addStringOption(o=>o.setName("option2").setDescription("선택지 2").setMaxLength(80).setRequired(true)).addStringOption(o=>o.setName("option3").setDescription("선택지 3 (선택)").setMaxLength(80)).addStringOption(o=>o.setName("option4").setDescription("선택지 4 (선택)").setMaxLength(80)),
 new SlashCommandBuilder().setName("announce").setDescription("공지사항 게시").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption(o=>o.setName("title").setDescription("공지 제목").setMaxLength(150).setRequired(true)).addStringOption(o=>o.setName("content").setDescription("공지 내용").setMaxLength(1800).setRequired(true)),
 new SlashCommandBuilder().setName("suggest").setDescription("운영진에게 건의 제출").addStringOption(o=>o.setName("content").setDescription("건의 내용").setMaxLength(1500).setRequired(true)),
 new SlashCommandBuilder().setName("profile").setDescription("내 커뮤니티 프로필 확인").addUserOption(o=>o.setName("user").setDescription("조회할 멤버")),
 new SlashCommandBuilder().setName("shop").setDescription("포인트 상점 보기"),
 new SlashCommandBuilder().setName("buy").setDescription("포인트 상점에서 아이템 구매").addStringOption(o=>o.setName("item").setDescription("구매할 아이템").setRequired(true).addChoices({name:"칭호: 별빛",value:"title_star"},{name:"칭호: 천사",value:"title_angel"},{name:"칭호: VIP",value:"title_vip"})),
 new SlashCommandBuilder().setName("pay").setDescription("다른 멤버에게 포인트 보내기").addUserOption(o=>o.setName("user").setDescription("받는 사람").setRequired(true)).addIntegerOption(o=>o.setName("amount").setDescription("보낼 포인트").setMinValue(1).setMaxValue(100000).setRequired(true)),
 new SlashCommandBuilder().setName("automod").setDescription("자동 관리 시스템 켜기/끄기").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addBooleanOption(o=>o.setName("enabled").setDescription("자동 관리 활성화 여부").setRequired(true)),
 new SlashCommandBuilder().setName("welcome").setDescription("환영 채널과 메시지 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("환영 메시지를 보낼 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption(o=>o.setName("message").setDescription("{user}, {server} 사용 가능").setMaxLength(500)).addRoleOption(o=>o.setName("role").setDescription("신규 멤버에게 자동 지급할 역할")),
 new SlashCommandBuilder().setName("levelrole").setDescription("레벨 달성 보상 역할 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles).addIntegerOption(o=>o.setName("level").setDescription("필요 레벨 (1~100)").setMinValue(1).setMaxValue(100).setRequired(true)).addRoleOption(o=>o.setName("role").setDescription("지급할 역할").setRequired(true))
 ,new SlashCommandBuilder().setName("serverinfo").setDescription("현재 서버 정보 확인"),
 new SlashCommandBuilder().setName("userinfo").setDescription("서버 멤버 정보 확인").addUserOption(o=>o.setName("user").setDescription("조회할 멤버")),
 new SlashCommandBuilder().setName("avatar").setDescription("멤버 프로필 사진 보기").addUserOption(o=>o.setName("user").setDescription("조회할 멤버"))

];
// Slash commands are only available inside servers, not DMs or user-install contexts.
for (const command of cmds) command.setContexts(InteractionContextType.Guild).setIntegrationTypes(ApplicationIntegrationType.GuildInstall);
async function log(guild,text){
 const c=db.prepare("SELECT log_channel FROM config WHERE guild_id=?").get(guild.id);
 if(!c?.log_channel)return;
 const ch=await guild.channels.fetch(c.log_channel).catch(()=>null);
 if(ch?.isTextBased()) await ch.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setDescription(text).setTimestamp()]}).catch(()=>{});
}
async function run(i){
 const n=i.commandName; let g=i.guild; if(!g && i.guildId){try{g=await i.client.guilds.fetch(i.guildId);}catch(error){console.error("Guild fetch failed:",{command:n,guildId:i.guildId,code:error.code,message:error.message});}} const u=i.user;
 if(n==="ping")return i.reply({content:"🏓 Pong!",ephemeral:false});
 if(n==="say"){const message=i.options.getString("message",true);await i.channel.send({content:message,allowedMentions:{parse:[]}});return i.reply({content:"메시지를 대신 보냈습니다.",ephemeral:true});}
 if(n==="help")return i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("Someone’s Heaven").setDescription("**커뮤니티**\n/say · /profile · /rank · /leaderboard · /balance · /daily · /shop · /buy · /pay · /ticket · /suggest\n\n**관리**\n/warn · /warnings · /timeout · /kick · /ban · /clear · /automod\n\n**설정**\n/config · /welcome · /levelrole · /poll · /announce")],ephemeral:false});
 if(!g){console.warn("Guild context missing for command", {command:n,guildId:i.guildId,context:i.context,channelId:i.channelId,appPermissions:i.appPermissions});return i.reply({content:"이 서버에 Someone’s Heaven 봇이 정식으로 추가되어 있지 않거나 서버 접근 권한이 없습니다. 서버 설정 → 앱 → 설치된 앱에서 봇이 설치되어 있는지 확인하고, 없다면 아래 초대 링크로 서버에 추가해 주세요. https://discord.com/oauth2/authorize?client_id=1578666234898030624&scope=bot%20applications.commands",ephemeral:false});}
 ensureUser.run(g.id,u.id);
 if(n==="rank"){const m=getUser.get(g.id,u.id),level=Math.floor(Math.sqrt(m.xp/100));return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle(u.username+"님의 레벨").addFields({name:"레벨",value:String(level),inline:true},{name:"경험치",value:m.xp+" XP",inline:true})]});}
 if(n==="leaderboard"){const rows=db.prepare("SELECT user_id,xp FROM users WHERE guild_id=? ORDER BY xp DESC LIMIT 10").all(g.id);return i.reply({embeds:[new EmbedBuilder().setTitle("🏆 경험치 랭킹").setDescription(rows.length?rows.map((r,k)=>(k+1)+". <@"+r.user_id+"> — "+r.xp+" XP").join("\n"):"아직 기록이 없습니다.") ]});}
 if(n==="balance"){return i.reply({content:"보유 포인트: **"+getUser.get(g.id,u.id).coins.toLocaleString()+"P**",ephemeral:false});}
 if(n==="daily"){const m=getUser.get(g.id,u.id),now=Date.now();if(now-m.last_daily<86400000)return i.reply({content:"오늘 출석 보상은 이미 받았습니다.",ephemeral:false});db.prepare("UPDATE users SET coins=coins+100,last_daily=? WHERE guild_id=? AND user_id=?").run(now,g.id,u.id);return i.reply({content:"🎁 출석 완료! 100P 지급"});}
 if(n==="warn"){const t=i.options.getUser("user"),r=i.options.getString("reason");db.prepare("INSERT INTO warnings(guild_id,user_id,moderator_id,reason,created_at) VALUES(?,?,?,?,?)").run(g.id,t.id,u.id,r,Date.now());await log(g,"⚠️ <@"+t.id+"> 경고: "+r+" · 담당 <@"+u.id+">");return i.reply({content:t.tag+" 경고 기록 완료"});}
 if(n==="warnings"){const t=i.options.getUser("user"),rows=db.prepare("SELECT reason,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10").all(g.id,t.id);return i.reply({content:rows.length?rows.map((r,k)=>(k+1)+". "+r.reason+" · <t:"+Math.floor(r.created_at/1000)+":R>").join("\n"):"경고 기록이 없습니다.",ephemeral:false});}
 if(n==="timeout"){const t=i.options.getUser("user"),m=i.options.getInteger("minutes"),r=i.options.getString("reason")||"운영 정책 위반";await (await g.members.fetch(t.id)).timeout(m*60000,r);await log(g,"🔇 <@"+t.id+"> "+m+"분 타임아웃 · "+r);return i.reply({content:t.tag+" 타임아웃 완료"});}
 if(n==="kick"||n==="ban"){const t=i.options.getUser("user"),r=i.options.getString("reason")||"운영 정책 위반",member=await g.members.fetch(t.id);if(n==="kick")await member.kick(r);else await member.ban({reason:r});await log(g,(n==="kick"?"추방":"차단")+" · "+t.tag+" · "+r);return i.reply({content:t.tag+(n==="kick"?" 추방":" 차단")+" 완료"});}
 if(n==="clear"){const amount=i.options.getInteger("count"),deleted=await i.channel.bulkDelete(amount,true);return i.reply({content:deleted.size+"개 메시지를 삭제했습니다.",ephemeral:false});}
 if(n==="config"){const type=i.options.getString("type"),ch=i.options.getChannel("channel"),col=({welcome:"welcome_channel",logs:"log_channel",suggestions:"suggestion_channel"})[type];db.prepare("INSERT INTO config(guild_id,"+col+") VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET "+col+"=excluded."+col).run(g.id,ch.id);return i.reply({content:"설정 완료: "+ch,ephemeral:false});}
 if(n==="ticket"){const staffRole=i.options.getRole("staff_role");const already=db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND owner_id=? AND status='open'").get(g.id,u.id);if(already)return i.reply({content:"열린 티켓이 있습니다: <#"+already.channel_id+">",ephemeral:false});const ch=await g.channels.create({name:"ticket-"+u.id.slice(-5),type:ChannelType.GuildText,permissionOverwrites:[{id:g.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:u.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},...(staffRole?[{id:staffRole.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[]),{id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ManageChannels]}]});db.prepare("INSERT INTO tickets(channel_id,guild_id,owner_id,created_at) VALUES(?,?,?,?)").run(ch.id,g.id,u.id,Date.now());await ch.send({content:u+" 문의 내용을 남겨주세요."+(staffRole?" 운영진 역할: "+staffRole:" 운영진 역할은 /ticket 실행 시 staff_role로 지정할 수 있습니다."),components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger))]});return i.reply({content:"티켓 생성: "+ch,ephemeral:false});}
 if(n==="poll"){const question=i.options.getString("question"),opts=[1,2,3,4].map(k=>i.options.getString("option"+k)).filter(Boolean);const emojis=["1️⃣","2️⃣","3️⃣","4️⃣"];const msg=await i.channel.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("📊 "+question).setDescription(opts.map((v,k)=>emojis[k]+" "+v).join("\n")).setFooter({text:"투표에 반응을 남겨주세요."}).setTimestamp()]});for(let k=0;k<opts.length;k++)await msg.react(emojis[k]);return i.reply({content:"투표를 게시했습니다: "+msg.url,ephemeral:false});}
 if(n==="announce"){const title=i.options.getString("title"),content=i.options.getString("content");await i.channel.send({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("📢 "+title).setDescription(content).setFooter({text:"Someone’s Heaven 공지"}).setTimestamp()]});return i.reply({content:"공지를 게시했습니다.",ephemeral:false});}
 if(n==="suggest"){const row=db.prepare("SELECT suggestion_channel FROM config WHERE guild_id=?").get(g.id),ch=row?.suggestion_channel?await g.channels.fetch(row.suggestion_channel).catch(()=>null):null;if(!ch?.isTextBased())return i.reply({content:"관리자가 /config로 건의 채널을 설정해야 합니다.",ephemeral:false});const content=i.options.getString("content"),res=db.prepare("INSERT INTO suggestions(guild_id,user_id,channel_id,content,created_at) VALUES(?,?,?,?,?)").run(g.id,u.id,ch.id,content,Date.now());const sid=Number(res.lastInsertRowid);const sent=await ch.send({embeds:[new EmbedBuilder().setColor(0xFEE75C).setTitle("새 건의사항 #"+sid).setDescription(content).setFooter({text:"작성자: "+u.tag+" · 검토 대기"}).setTimestamp()],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("suggestion_approve_"+sid).setLabel("승인").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("suggestion_reject_"+sid).setLabel("거절").setStyle(ButtonStyle.Danger))]});db.prepare("UPDATE suggestions SET message_id=? WHERE id=?").run(sent.id,sid);return i.reply({content:"건의사항을 전달했습니다. (번호: #"+sid+")",ephemeral:false});}
 if(n==="profile"){const target=i.options.getUser("user")||u;ensureUser.run(g.id,target.id);const m=getUser.get(g.id,target.id),level=Math.floor(Math.sqrt(m.xp/100)),next=(level+1)*(level+1)*100;const titles=db.prepare("SELECT item,quantity FROM inventory WHERE guild_id=? AND user_id=? AND quantity>0").all(g.id,target.id);const titleNames={title_star:"🌟 별빛",title_angel:"😇 천사",title_vip:"💎 VIP"};const titleText=titles.length?titles.map(x=>titleNames[x.item]+" ×"+x.quantity).join(", "):"없음";const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("👤 "+target.username+"님의 프로필").setThumbnail(target.displayAvatarURL()).addFields({name:"레벨",value:String(level),inline:true},{name:"경험치",value:m.xp+" XP",inline:true},{name:"보유 포인트",value:m.coins.toLocaleString()+"P",inline:true},{name:"다음 레벨까지",value:Math.max(0,next-m.xp)+" XP",inline:true},{name:"보유 칭호",value:titleText});return i.reply({embeds:[embed]});}
 if(n==="shop")return i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🛍️ Someone’s Heaven 포인트 상점").setDescription("/buy item으로 구매할 수 있어요.\n\n🌟 별빛 칭호 — 500P (title_star)\n😇 천사 칭호 — 1,000P (title_angel)\n💎 VIP 칭호 — 2,500P (title_vip)\n\n/daily와 채팅 활동으로 포인트를 모아보세요!")],ephemeral:false});
 if(n==="buy"){const item=i.options.getString("item"),prices={title_star:500,title_angel:1000,title_vip:2500},price=prices[item],m=getUser.get(g.id,u.id);if(m.coins<price)return i.reply({content:"포인트가 부족합니다. 필요: "+price+"P / 보유: "+m.coins+"P",ephemeral:true});db.prepare("UPDATE users SET coins=coins-? WHERE guild_id=? AND user_id=?").run(price,g.id,u.id);db.prepare("INSERT INTO inventory(guild_id,user_id,item,quantity) VALUES(?,?,?,1) ON CONFLICT(guild_id,user_id,item) DO UPDATE SET quantity=quantity+1").run(g.id,u.id,item);return i.reply({content:"구매 완료! "+({title_star:"🌟 별빛",title_angel:"😇 천사",title_vip:"💎 VIP"}[item])+" 칭호를 구매했습니다.",ephemeral:false});}
 if(n==="pay"){const target=i.options.getUser("user"),amount=i.options.getInteger("amount");if(target.bot||target.id===u.id)return i.reply({content:"자기 자신이나 봇에게는 보낼 수 없습니다.",ephemeral:true});ensureUser.run(g.id,target.id);const sender=getUser.get(g.id,u.id);if(sender.coins<amount)return i.reply({content:"포인트가 부족합니다.",ephemeral:true});db.prepare("UPDATE users SET coins=coins-? WHERE guild_id=? AND user_id=?").run(amount,g.id,u.id);db.prepare("UPDATE users SET coins=coins+? WHERE guild_id=? AND user_id=?").run(amount,g.id,target.id);return i.reply({content:u+"님이 "+target+"님에게 **"+amount.toLocaleString()+"P**를 보냈습니다.",ephemeral:false});}
 if(n==="automod"){const enabled=i.options.getBoolean("enabled");db.prepare("INSERT INTO config(guild_id,automod_enabled) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET automod_enabled=excluded.automod_enabled").run(g.id,enabled?1:0);return i.reply({content:"자동 관리 시스템을 "+(enabled?"활성화":"비활성화")+"했습니다. (초대 링크 및 반복 도배 감지)",ephemeral:false});}
 if(n==="welcome"){const ch=i.options.getChannel("channel"),message=i.options.getString("message")||"환영합니다 {user}님! {server}에 오신 것을 환영해요 🎉",role=i.options.getRole("role");db.prepare("INSERT INTO config(guild_id,welcome_channel,welcome_text,welcome_role) VALUES(?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel=excluded.welcome_channel,welcome_text=excluded.welcome_text,welcome_role=excluded.welcome_role").run(g.id,ch.id,message,role?.id||null);return i.reply({content:"환영 채널과 메시지를 설정했습니다: "+ch,ephemeral:false});}
 if(n==="levelrole"){const level=i.options.getInteger("level"),role=i.options.getRole("role");db.prepare("INSERT INTO level_roles(guild_id,level,role_id) VALUES(?,?,?) ON CONFLICT(guild_id,level) DO UPDATE SET role_id=excluded.role_id").run(g.id,level,role.id);return i.reply({content:"레벨 "+level+" 달성 보상을 "+role+" 역할로 설정했습니다.",ephemeral:false});}
 if(n==="serverinfo"){
  const owner=await g.fetchOwner().catch(()=>null);
  const created=Math.floor(g.createdTimestamp/1000);
  const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("🏠 "+g.name+" 서버 정보").setThumbnail(g.iconURL({size:256})).addFields(
   {name:"서버 소유자",value:owner?owner.user.tag:"확인 불가",inline:true},
   {name:"서버 ID",value:g.id,inline:true},
   {name:"멤버 수",value:g.memberCount.toLocaleString()+"명",inline:true},
   {name:"채널 수",value:String(g.channels.cache.size),inline:true},
   {name:"역할 수",value:String(g.roles.cache.size),inline:true},
   {name:"생성일",value:"<t:"+created+":D> (<t:"+created+":R>)",inline:false}
  ).setFooter({text:"Someone’s Heaven"}).setTimestamp();
  return i.reply({embeds:[embed]});
 }
 if(n==="userinfo"){
  const target=i.options.getUser("user")||u;
  const member=await g.members.fetch(target.id).catch(()=>null);
  const joined=member?.joinedTimestamp?Math.floor(member.joinedTimestamp/1000):null;
  const created=Math.floor(target.createdTimestamp/1000);
  const roles=member?member.roles.cache.filter(r=>r.id!==g.id).sort((a,b)=>b.position-a.position).first(8).map(r=>r.toString()):[];
  const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("👤 "+target.tag).setThumbnail(target.displayAvatarURL({size:256})).addFields(
   {name:"사용자 ID",value:target.id,inline:false},
   {name:"계정 생성",value:"<t:"+created+":D> (<t:"+created+":R>)",inline:true},
   {name:"서버 가입",value:joined?"<t:"+joined+":D> (<t:"+joined+":R>)":"서버 멤버 정보 없음",inline:true},
   {name:"서버 별명",value:member?.nickname||"없음",inline:true},
   {name:"주요 역할",value:roles.length?roles.join(" "):"기본 역할만 보유",inline:false}
  ).setFooter({text:"Someone’s Heaven"}).setTimestamp();
  return i.reply({embeds:[embed]});
 }
 if(n==="avatar"){
  const target=i.options.getUser("user")||u;
  const url=target.displayAvatarURL({extension:"png",size:1024});
  const embed=new EmbedBuilder().setColor(0x5865F2).setTitle(target.username+"님의 프로필 사진").setImage(url).setDescription("[원본 이미지 열기]("+url+")");
  return i.reply({embeds:[embed]});
 }

}
module.exports={cmds,run,log};
