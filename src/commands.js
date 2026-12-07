const {SlashCommandBuilder,PermissionFlagsBits,ChannelType,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,InteractionContextType,ApplicationIntegrationType} = require("discord.js");
const {db,ensureUser,getUser} = require("./db");
const getAttendance=db.prepare("SELECT * FROM attendance WHERE guild_id=? AND user_id=?");
function kstDay(){return new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);}
function claimAttendance(guildId,userId){const day=kstDay(),row=getAttendance.get(guildId,userId);if(row?.last_day===day)return {ok:false,row};const yesterday=new Date(Date.now()+9*60*60*1000-86400000).toISOString().slice(0,10);const streak=row?.last_day===yesterday?(row.streak||0)+1:1;const bonus=streak%7===0,reward=3+(bonus?2:0);db.prepare("INSERT INTO attendance(guild_id,user_id,last_day,streak,total,tickets) VALUES(?,?,?,?,1,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET last_day=excluded.last_day,streak=excluded.streak,total=attendance.total+1,tickets=attendance.tickets+excluded.tickets").run(guildId,userId,day,streak,reward);return {ok:true,row:getAttendance.get(guildId,userId),reward,bonus};}

const cmds = [
 new SlashCommandBuilder().setName("help").setDescription("봇 명령어 안내"),
 new SlashCommandBuilder().setName("ping").setDescription("봇 응답 확인"),
 new SlashCommandBuilder().setName("say").setDescription("봇이 대신 메시지 보내기").addStringOption(o=>o.setName("message").setDescription("봇이 보낼 내용").setMinLength(1).setMaxLength(1900).setRequired(true)),
 new SlashCommandBuilder().setName("rank").setDescription("내 레벨과 경험치 확인"),
 new SlashCommandBuilder().setName("leaderboard").setDescription("서버 레벨 랭킹"),
 new SlashCommandBuilder().setName("balance").setDescription("내 크레딧 확인"),
 new SlashCommandBuilder().setName("daily").setDescription("일일 출석 보상 받기"),
 new SlashCommandBuilder().setName("attendance").setDescription("출석체크하고 뽑기권 3장 받기"),
 new SlashCommandBuilder().setName("raffle").setDescription("모두가 참여할 수 있는 공개 뽑기 패널 게시"),
 new SlashCommandBuilder().setName("rafle").setDescription("모두가 참여할 수 있는 공개 뽑기 패널 게시"),
 new SlashCommandBuilder().setName("rafflerank").setDescription("연속 출석 랭킹 확인"),
 new SlashCommandBuilder().setName("communitysetup").setDescription("커뮤니티 서버 채널과 역할 자동 구성").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
 new SlashCommandBuilder().setName("warn").setDescription("멤버 경고 기록").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유").setRequired(true)),
 new SlashCommandBuilder().setName("warnings").setDescription("경고 내역 조회").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)),
 new SlashCommandBuilder().setName("unwarn").setDescription("경고 기록 한 건 삭제").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addIntegerOption(o=>o.setName("id").setDescription("삭제할 경고 번호").setMinValue(1).setRequired(true)),
 new SlashCommandBuilder().setName("timeout").setDescription("멤버 타임아웃").setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addIntegerOption(o=>o.setName("minutes").setDescription("분 (1~40320)").setMinValue(1).setMaxValue(40320).setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("kick").setDescription("멤버 추방").setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("ban").setDescription("멤버 차단").setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(o=>o.setName("user").setDescription("대상").setRequired(true)).addStringOption(o=>o.setName("reason").setDescription("사유")),
 new SlashCommandBuilder().setName("clear").setDescription("메시지 일괄 삭제").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o=>o.setName("count").setDescription("1~100개").setMinValue(1).setMaxValue(100).setRequired(true)),
 new SlashCommandBuilder().setName("config").setDescription("커뮤니티 채널 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption(o=>o.setName("type").setDescription("설정 종류").setRequired(true).addChoices({name:"환영 채널",value:"welcome"},{name:"관리 로그",value:"logs"},{name:"건의 채널",value:"suggestions"})).addChannelOption(o=>o.setName("channel").setDescription("설정할 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)),
 new SlashCommandBuilder().setName("ticket").setDescription("비공개 문의 티켓 생성").addRoleOption(o=>o.setName("staff_role").setDescription("티켓을 볼 수 있는 운영진 역할")),
 new SlashCommandBuilder().setName("ticketpanel").setDescription("Ticket Tool 스타일 문의 패널 설치").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("패널을 게시할 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)).addChannelOption(o=>o.setName("category").setDescription("생성할 티켓의 카테고리").addChannelTypes(ChannelType.GuildCategory)).addRoleOption(o=>o.setName("staff_role").setDescription("티켓을 확인할 운영진 역할")).addStringOption(o=>o.setName("title").setDescription("패널 제목").setMaxLength(200)).addStringOption(o=>o.setName("description").setDescription("패널 안내 문구").setMaxLength(1500)).addStringOption(o=>o.setName("types").setDescription("문의 유형을 쉼표로 구분 (최대 5개)").setMaxLength(300)),
 new SlashCommandBuilder().setName("ticketadd").setDescription("현재 티켓에 멤버 추가").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addUserOption(o=>o.setName("user").setDescription("추가할 멤버").setRequired(true)),
 new SlashCommandBuilder().setName("ticketremove").setDescription("현재 티켓에서 멤버 제거").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addUserOption(o=>o.setName("user").setDescription("제거할 멤버").setRequired(true)),
 new SlashCommandBuilder().setName("ticketclaim").setDescription("현재 티켓 담당자 맡기").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
 new SlashCommandBuilder().setName("ticketstatus").setDescription("현재 티켓 처리 상태 변경").setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addStringOption(o=>o.setName("status").setDescription("처리 상태").setRequired(true).addChoices({name:"접수",value:"open"},{name:"처리 중",value:"in_progress"},{name:"답변 대기",value:"waiting"})),
 new SlashCommandBuilder().setName("poll").setDescription("커뮤니티 투표 만들기").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(o=>o.setName("question").setDescription("투표 질문").setMaxLength(200).setRequired(true)).addStringOption(o=>o.setName("option1").setDescription("선택지 1").setMaxLength(80).setRequired(true)).addStringOption(o=>o.setName("option2").setDescription("선택지 2").setMaxLength(80).setRequired(true)).addStringOption(o=>o.setName("option3").setDescription("선택지 3 (선택)").setMaxLength(80)).addStringOption(o=>o.setName("option4").setDescription("선택지 4 (선택)").setMaxLength(80)).addIntegerOption(o=>o.setName("hours").setDescription("투표 종료까지 시간 (1~168, 기본 24)").setMinValue(1).setMaxValue(168)),
 new SlashCommandBuilder().setName("pollclose").setDescription("진행 중인 투표 조기 마감").setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o=>o.setName("id").setDescription("투표 번호").setMinValue(1).setRequired(true)),
 new SlashCommandBuilder().setName("pollresults").setDescription("투표 결과 확인").addIntegerOption(o=>o.setName("id").setDescription("투표 번호").setMinValue(1).setRequired(true)),
 new SlashCommandBuilder().setName("announce").setDescription("공지사항 게시").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addStringOption(o=>o.setName("title").setDescription("공지 제목").setMaxLength(150).setRequired(true)).addStringOption(o=>o.setName("content").setDescription("공지 내용").setMaxLength(1800).setRequired(true)),
 new SlashCommandBuilder().setName("suggest").setDescription("운영진에게 건의 제출").addStringOption(o=>o.setName("content").setDescription("건의 내용").setMaxLength(1500).setRequired(true)),
 new SlashCommandBuilder().setName("profile").setDescription("내 커뮤니티 프로필 확인").addUserOption(o=>o.setName("user").setDescription("조회할 멤버")),
 new SlashCommandBuilder().setName("shop").setDescription("크레딧 상점 보기"),
 new SlashCommandBuilder().setName("buy").setDescription("포인트 상점에서 아이템 구매").addStringOption(o=>o.setName("item").setDescription("구매할 아이템").setRequired(true).addChoices({name:"칭호: 별빛",value:"title_star"},{name:"칭호: 천사",value:"title_angel"},{name:"칭호: VIP",value:"title_vip"})),
 new SlashCommandBuilder().setName("pay").setDescription("다른 멤버에게 크레딧 보내기").addUserOption(o=>o.setName("user").setDescription("받는 사람").setRequired(true)).addIntegerOption(o=>o.setName("amount").setDescription("보낼 크레딧").setMinValue(1).setMaxValue(100000).setRequired(true)),
 new SlashCommandBuilder().setName("automod").setDescription("자동 관리 시스템 켜기/끄기").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addBooleanOption(o=>o.setName("enabled").setDescription("자동 관리 활성화 여부").setRequired(true)),
 new SlashCommandBuilder().setName("verifysetup").setDescription("버튼 인증 시스템 설치").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("인증 패널을 게시할 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)).addRoleOption(o=>o.setName("verified_role").setDescription("인증 완료 시 지급할 역할").setRequired(true)).addRoleOption(o=>o.setName("pending_role").setDescription("미인증 멤버에게 지급할 제한 역할")).addStringOption(o=>o.setName("message").setDescription("인증 안내 문구").setMaxLength(1000)),
 new SlashCommandBuilder().setName("welcome").setDescription("환영 채널과 메시지 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName("channel").setDescription("환영 메시지를 보낼 채널").addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption(o=>o.setName("message").setDescription("{user}, {server} 사용 가능").setMaxLength(500)).addRoleOption(o=>o.setName("role").setDescription("신규 멤버에게 자동 지급할 역할")),
 new SlashCommandBuilder().setName("levelrole").setDescription("레벨 달성 보상 역할 설정").setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles).addIntegerOption(o=>o.setName("level").setDescription("필요 레벨 (1~100)").setMinValue(1).setMaxValue(100).setRequired(true)).addRoleOption(o=>o.setName("role").setDescription("지급할 역할").setRequired(true)),
 new SlashCommandBuilder().setName("serverinfo").setDescription("현재 서버 정보 확인"),
 new SlashCommandBuilder().setName("userinfo").setDescription("서버 멤버 정보 확인").addUserOption(o=>o.setName("user").setDescription("조회할 멤버")),
 new SlashCommandBuilder().setName("avatar").setDescription("멤버 프로필 사진 보기").addUserOption(o=>o.setName("user").setDescription("조회할 멤버")),

];
// Slash commands are only available inside servers, not DMs or user-install contexts.
for (const command of cmds) command.setContexts(InteractionContextType.Guild,InteractionContextType.BotDM,InteractionContextType.PrivateChannel).setIntegrationTypes(ApplicationIntegrationType.GuildInstall,ApplicationIntegrationType.UserInstall);
async function log(guild,text){
 const c=db.prepare("SELECT log_channel FROM config WHERE guild_id=?").get(guild.id);
 if(!c?.log_channel)return;
 const ch=await guild.channels.fetch(c.log_channel).catch(()=>null);
 if(ch?.isTextBased()) await ch.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setDescription(text).setTimestamp()]}).catch(()=>{});
}
async function run(i){
 const n=i.commandName; let g=i.guild; if(!g && i.guildId){try{g=await i.client.guilds.fetch(i.guildId);}catch(error){console.error("Guild fetch failed:",{command:n,guildId:i.guildId,code:error.code,message:error.message});}} const u=i.user;
 if(n==="ping")return i.reply({content:"🏓 Pong!",ephemeral:false});
 if(n==="say"){const message=i.options.getString("message",true);if(!i.guildId||!i.channelId)return i.reply({content:"/say는 서버 채널에서만 사용할 수 있습니다.",ephemeral:true});try{await i.reply({content:"메시지를 전송했습니다.",ephemeral:true});await i.followUp({content:message,ephemeral:false,allowedMentions:{parse:[]}});return;}catch(error){console.error("/say interaction send failed:",{guildId:i.guildId,channelId:i.channelId,code:error.code,message:error.message});if(i.replied||i.deferred)return i.followUp({content:"공개 메시지를 전송하지 못했습니다. 이 채널에서 앱 응답을 사용할 수 있는지 확인해 주세요.",ephemeral:true}).catch(()=>{});return i.reply({content:"메시지를 전송하지 못했습니다.",ephemeral:true}).catch(()=>{});}}
 if(n==="help")return i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("Someone’s Heaven | 명령어 안내").setDescription("**커뮤니티**\n`/profile` `/rank` `/leaderboard` `/balance` `/attendance` `/daily` `/raffle` `/rafle` `/rafflerank` `/shop` `/buy` `/pay`\n`/ticketpanel` `/ticket` `/ticketclaim` `/ticketstatus` `/ticketadd` `/ticketremove` `/suggest` `/poll` `/pollclose` `/pollresults` `/say`\n\n**인증**\n`/verifysetup`\n\n**운영 관리**\n`/warn` `/warnings` `/unwarn` `/timeout` `/kick` `/ban` `/clear` `/automod`\n`/announce` `/config` `/welcome` `/levelrole`\n\n**서버 정보**\n`/serverinfo` `/userinfo` `/avatar` `/ping`\n\n**도움말**\n명령어가 보이지 않으면 봇의 서버 권한과 Discord 앱 명령어 동기화를 확인해 주세요.").setFooter({text:"Some commands require server permissions."})],ephemeral:true});
 if(!g){console.warn("Guild context missing for command", {command:n,guildId:i.guildId,context:i.context,channelId:i.channelId,appPermissions:i.appPermissions});return i.reply({content:"이 서버에 Someone’s Heaven 봇이 정식으로 추가되어 있지 않거나 서버 접근 권한이 없습니다. 서버 설정 → 앱 → 설치된 앱에서 봇이 설치되어 있는지 확인하고, 없다면 아래 초대 링크로 서버에 추가해 주세요. https://discord.com/oauth2/authorize?client_id=1578666234898030624&scope=bot%20applications.commands",ephemeral:false});}
 ensureUser.run(g.id,u.id);
 if(n==="communitysetup"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild))return i.reply({content:"서버 관리 권한이 필요합니다.",ephemeral:true});
  await i.deferReply({ephemeral:true});
  const roleNames=["서버 소유자 / Server Owner","관리자 / Administrator","운영진 / Moderator","이벤트 담당 / Event Manager","VIP 회원 / VIP Member","우수 회원 / Premium Member","일반 회원 / Member","신규 회원 / New Member","봇 / Bot"];
  const roleMap=new Map(g.roles.cache.map(r=>[r.name,r]));
  const madeRoles=[];
  for(const name of roleNames){
   if(!roleMap.has(name)){
    const role=await g.roles.create({name,permissions:[],reason:"Someone’s Heaven 커뮤니티 기본 역할 구성"});
    roleMap.set(name,role);madeRoles.push(name);
   }
  }
  const structure=[
   {category:"📢・안내",channels:[["📜・서버-규칙","text"],["📢・공지사항","text"],["📋・서버-소식","text"],["🎭・역할-선택","text"]]},
   {category:"💬・커뮤니티",channels:[["💬・자유채팅","text"],["🌿・일상-이야기","text"],["📸・사진-공유","text"],["❓・질문-답변","text"]]},
   {category:"🎁・출석-및-이벤트",channels:[["📅・출석체크","text"],["🎟️・뽑기-이벤트","text"],["🏆・출석-랭킹","text"],["🎉・이벤트-안내","text"]]},
   {category:"💰・경제-시스템",channels:[["🪙・크레딧-확인","text"],["🛒・크레딧-상점","text"],["💸・크레딧-거래","text"]]},
   {category:"🤖・봇",channels:[["🤖・봇-명령어","text"],["🛠️・봇-문의","text"]]},
   {category:"🔊・음성",channels:[["🔊・일반-음성","voice"],["🎮・게임-음성","voice"]]},
   {category:"🔒・운영진",private:true,channels:[["📋・운영진-회의","text"],["🚨・신고-접수","text"],["🧾・관리-로그","text"]]}
  ];
  const createdChannels=[],existingChannels=[];
  for(const group of structure){
   let category=g.channels.cache.find(c=>c.type===ChannelType.GuildCategory&&c.name===group.category);
   if(!category)category=await g.channels.create({name:group.category,type:ChannelType.GuildCategory,reason:"Someone’s Heaven 커뮤니티 기본 구조 구성"});
   for(const [name,type] of group.channels){
    const existing=g.channels.cache.find(c=>c.name===name&&c.parentId===category.id);
    if(existing){existingChannels.push(name);continue;}
    const options={name,type:type==="voice"?ChannelType.GuildVoice:ChannelType.GuildText,parent:category.id,reason:"Someone’s Heaven 커뮤니티 기본 구조 구성"};
    if(group.private){
     const staff=roleMap.get("운영진 / Moderator"),admin=roleMap.get("관리자 / Administrator");
     options.permissionOverwrites=[
      {id:g.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
      {id:staff.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.Connect]},
      {id:admin.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.Connect]},
      {id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels]}
     ];
    }
    await g.channels.create(options);createdChannels.push(name);
   }
  }
  const attendance=g.channels.cache.find(c=>c.name==="📅・출석체크"&&c.isTextBased());
  if(attendance){
   const marker=db.prepare("SELECT value FROM bot_meta WHERE key=?").get("community_setup_attendance_"+g.id);
   if(!marker){
    await attendance.send({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("📅 매일 출석체크").setDescription("매일 `/attendance` 또는 `/출첵` 대신 `/attendance` 명령어로 출석하고 뽑기권을 받으세요!\n\n🎟️ 기본 보상: 뽑기권 3장\n🔥 7일 연속 출석: 추가 2장\n🏆 `/rafflerank`로 출석 랭킹 확인\n🎁 `/raffle`로 공개 뽑기 패널 게시").setFooter({text:"Someone’s Heaven Community"})]});
    db.prepare("INSERT INTO bot_meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run("community_setup_attendance_"+g.id,String(Date.now()));
   }
  }
  return i.editReply("✅ 커뮤니티 기본 구성을 완료했습니다.\n역할 신규 생성: "+madeRoles.length+"개\n채널 신규 생성: "+createdChannels.length+"개\n기존 채널 유지: "+existingChannels.length+"개\n\n기존 채널은 삭제하거나 이름을 변경하지 않았습니다. 역할 권한은 안전하게 기본 권한 없음으로 생성했습니다. 운영진 전용 카테고리는 운영진·관리자와 봇만 볼 수 있습니다.");
 }
 if(n==="rank"){const m=getUser.get(g.id,u.id),level=Math.floor(Math.sqrt(m.xp/100)),current=level*level*100,next=(level+1)*(level+1)*100,progress=m.xp-current,need=next-current,pct=Math.min(100,Math.floor(progress/need*100)),bar="🟩".repeat(Math.floor(pct/10))+"⬛".repeat(10-Math.floor(pct/10));return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("📈 "+u.username+"님의 레벨").setThumbnail(u.displayAvatarURL()).addFields({name:"레벨",value:"**Lv. "+level+"**",inline:true},{name:"총 경험치",value:m.xp.toLocaleString()+" X 크레딧",inline:true},{name:"다음 레벨",value:bar+"\n"+progress.toLocaleString()+" / "+need.toLocaleString()+" XP · "+pct+"%",inline:false}).setFooter({text:"메시지 활동으로 경험치를 얻을 수 있어요."})]});}
 if(n==="leaderboard"){const rows=db.prepare("SELECT user_id,xp FROM users WHERE guild_id=? ORDER BY xp DESC LIMIT 10").all(g.id);const medals=["🥇","🥈","🥉"];const desc=rows.length?rows.map((r,k)=>(medals[k]||("**"+(k+1)+".**"))+" <@"+r.user_id+"> — **"+r.xp.toLocaleString()+" XP**").join("\n"):"아직 기록이 없습니다.";const mine=db.prepare("SELECT COUNT(*)+1 AS rank FROM users WHERE guild_id=? AND xp>(SELECT xp FROM users WHERE guild_id=? AND user_id=?)").get(g.id,g.id,u.id)?.rank;return i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🏆 서버 경험치 TOP 10").setDescription(desc).addFields({name:"내 순위",value:mine?mine+"위":"아직 순위 없음",inline:true}).setFooter({text:"Someone’s Heaven 랭킹"})]});}
 if(n==="balance"){return i.reply({content:"보유 크레딧: **"+getUser.get(g.id,u.id).coins.toLocaleString()+" 크레딧**",ephemeral:false});}
 if(n==="daily"||n==="attendance"){const result=claimAttendance(g.id,u.id);if(!result.ok)return i.reply({content:"⏳ 오늘 출석은 이미 완료했어요. 연속 출석 **"+result.row.streak+"일** · 보유 뽑기권 **"+result.row.tickets+"장**",ephemeral:true});return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("✨ 출석 체크 완료!").setDescription(u+"님, 오늘도 천국 커뮤니티에 오셨네요!\n\n🎟️ **뽑기권 +"+result.reward+"장** 지급\n🔥 연속 출석 **"+result.row.streak+"일**\n🎫 보유 뽑기권 **"+result.row.tickets+"장**\n🏅 누적 출석 **"+result.row.total+"일**"+(result.bonus?"\n🌟 7일 연속 출석 보너스 +2장!":"")).addFields({name:"다음 보너스",value:"7일 연속 출석 시 추가 뽑기권 2장",inline:false}).setFooter({text:"Someone’s Heaven · 매일 자정(KST) 출석 초기화"}).setTimestamp()]});}
 if(n==="raffle"||n==="rafle"){const buttons=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("raffle:1").setLabel("🎟️ 1회 뽑기").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("raffle:3").setLabel("✨ 3회 연속 뽑기").setStyle(ButtonStyle.Success));return i.reply({embeds:[new EmbedBuilder().setColor(0x9B59B6).setTitle("🎁 천상의 랜덤 뽑기").setDescription("아래 버튼을 눌러 각자 보유한 뽑기권으로 참여하세요!\n\n🎟️ 1회 뽑기: 뽑기권 1장\n✨ 3회 연속 뽑기: 뽑기권 3장\n\n**보상 확률**\n🪙 50~150 크레딧 · 60%\n💎 200~400 크레딧 · 25%\n🌟 500~1,000 크레딧 · 14%\n👑 전설 칭호 · 1%\n\n참여자마다 보유권과 결과는 개별 적용됩니다.").setFooter({text:"Someone’s Heaven · 행운을 빌어요!"})],components:[buttons],ephemeral:false});}
 if(n==="rafflerank"){const rows=db.prepare("SELECT user_id,streak,total FROM attendance WHERE guild_id=? ORDER BY streak DESC,total DESC LIMIT 10").all(g.id);return i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🔥 연속 출석 랭킹").setDescription(rows.length?rows.map((x,k)=>"**"+(k+1)+".** <@"+x.user_id+"> — "+x.streak+"일 연속 · 누적 "+x.total+"일").join("\n"):"아직 출석 기록이 없습니다.").setFooter({text:"Someone’s Heaven Attendance"})]});}
 if(n==="warn"){const t=i.options.getUser("user"),r=i.options.getString("reason").trim();if(t.bot||t.id===u.id||t.id===g.ownerId)return i.reply({content:"봇, 본인 또는 서버 소유자에게는 경고를 기록할 수 없습니다.",ephemeral:true});const member=await g.members.fetch(t.id).catch(()=>null);if(!member)return i.reply({content:"현재 서버에 없는 멤버입니다.",ephemeral:true});const botMember=g.members.me;if(member.roles.highest.position>=botMember.roles.highest.position)return i.reply({content:"봇의 최고 역할보다 높거나 같은 역할을 가진 멤버입니다. 역할 순서를 확인해 주세요.",ephemeral:true});db.prepare("INSERT INTO warnings(guild_id,user_id,moderator_id,reason,created_at) VALUES(?,?,?,?,?)").run(g.id,t.id,u.id,r,Date.now());const count=db.prepare("SELECT COUNT(*) AS n FROM warnings WHERE guild_id=? AND user_id=?").get(g.id,t.id).n;await log(g,"⚠️ <@"+t.id+"> 경고 #"+count+": "+r+" · 담당 <@"+u.id+">");return i.reply({embeds:[new EmbedBuilder().setColor(0xFEE75C).setTitle("⚠️ 경고 기록 완료").setDescription(t+" 님에게 경고를 기록했습니다.").addFields({name:"사유",value:r},{name:"누적 경고",value:count+"회",inline:true}).setTimestamp()]});}
 if(n==="warnings"){const t=i.options.getUser("user"),rows=db.prepare("SELECT id,reason,moderator_id,created_at FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10").all(g.id,t.id),total=db.prepare("SELECT COUNT(*) AS n FROM warnings WHERE guild_id=? AND user_id=?").get(g.id,t.id).n;const body=rows.length?rows.map(r=>"**#"+r.id+"** "+r.reason+"\n담당: <@"+r.moderator_id+"> · <t:"+Math.floor(r.created_at/1000)+":R>").join("\n\n"):"경고 기록이 없습니다.";return i.reply({embeds:[new EmbedBuilder().setColor(0xFEE75C).setTitle("⚠️ "+t.username+"님의 경고 기록").setDescription(body).setFooter({text:"누적 "+total+"회 · 최근 10건 표시"})],ephemeral:true});}
 if(n==="unwarn"){if(!i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers))return i.reply({content:"멤버 관리 권한이 필요합니다.",ephemeral:true});const id=i.options.getInteger("id");const row=db.prepare("SELECT id,guild_id,user_id,moderator_id,reason FROM warnings WHERE id=? AND guild_id=?").get(id,g.id);if(!row)return i.reply({content:"해당 번호의 경고 기록을 찾을 수 없습니다. /warnings에서 번호를 확인해 주세요.",ephemeral:true});const removed=db.prepare("DELETE FROM warnings WHERE id=? AND guild_id=?").run(id,g.id);if(!removed.changes)return i.reply({content:"경고 기록이 이미 삭제되었거나 존재하지 않습니다.",ephemeral:true});const remaining=db.prepare("SELECT COUNT(*) AS n FROM warnings WHERE guild_id=? AND user_id=?").get(g.id,row.user_id).n;await log(g,"🧾 경고 #"+id+" 삭제 · 대상 <@"+row.user_id+"> · 기존 사유: "+row.reason+" · 처리자 <@"+u.id+">");return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🧾 경고 기록 삭제 완료").setDescription("경고 **#"+id+"** 기록을 삭제했습니다.").addFields({name:"대상",value:"<@"+row.user_id+">",inline:true},{name:"남은 경고",value:remaining+"회",inline:true},{name:"기존 사유",value:row.reason.slice(0,1000)}).setTimestamp()],ephemeral:true});}
 if(n==="timeout"){const t=i.options.getUser("user"),minutes=i.options.getInteger("minutes"),r=i.options.getString("reason")||"운영 정책 위반";if(t.bot||t.id===u.id||t.id===g.ownerId)return i.reply({content:"봇, 본인 또는 서버 소유자는 타임아웃할 수 없습니다.",ephemeral:true});const member=await g.members.fetch(t.id).catch(()=>null);if(!member)return i.reply({content:"현재 서버에 없는 멤버입니다.",ephemeral:true});if(member.roles.highest.position>=g.members.me.roles.highest.position)return i.reply({content:"봇 역할보다 높거나 같은 역할의 멤버는 처리할 수 없습니다.",ephemeral:true});await member.timeout(minutes*60000,r);await log(g,"🔇 <@"+t.id+"> "+minutes+"분 타임아웃 · "+r);return i.reply({embeds:[new EmbedBuilder().setColor(0xED4245).setTitle("🔇 타임아웃 적용 완료").setDescription(t+" 님에게 타임아웃을 적용했습니다.").addFields({name:"기간",value:minutes+"분",inline:true},{name:"사유",value:r,inline:true}).setTimestamp()]});}
 if(n==="kick"||n==="ban"){const t=i.options.getUser("user"),r=i.options.getString("reason")||"운영 정책 위반";if(t.bot||t.id===u.id||t.id===g.ownerId)return i.reply({content:"봇, 본인 또는 서버 소유자는 이 명령어로 처리할 수 없습니다.",ephemeral:true});const member=await g.members.fetch(t.id).catch(()=>null);if(!member)return i.reply({content:"현재 서버에 없는 멤버입니다.",ephemeral:true});if(member.roles.highest.position>=g.members.me.roles.highest.position)return i.reply({content:"봇 역할보다 높거나 같은 역할의 멤버는 처리할 수 없습니다.",ephemeral:true});if(n==="kick")await member.kick(r);else await member.ban({reason:r});await log(g,(n==="kick"?"추방":"차단")+" · "+t.tag+" · "+r+" · 담당 "+u.tag);return i.reply({embeds:[new EmbedBuilder().setColor(0xED4245).setTitle(n==="kick"?"👢 멤버 추방 완료":"🔨 멤버 차단 완료").setDescription("대상: **"+t.tag+"**").addFields({name:"사유",value:r}).setTimestamp()]});}
 if(n==="clear"){if(!i.channel?.isTextBased()||!i.channel.messages)return i.reply({content:"이 채널에서는 메시지를 삭제할 수 없습니다.",ephemeral:true});const amount=i.options.getInteger("count");const deleted=await i.channel.bulkDelete(amount,true);await log(g,"🧹 <#"+i.channelId+"> 에서 "+deleted.size+"개 메시지 삭제 · 담당 "+u.tag);return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🧹 채팅 정리 완료").setDescription("삭제된 메시지: **"+deleted.size+"개**").setFooter({text:"14일이 지난 메시지는 Discord 정책상 일괄 삭제되지 않습니다."})],ephemeral:true});}
 if(n==="config"){const type=i.options.getString("type"),ch=i.options.getChannel("channel"),col=({welcome:"welcome_channel",logs:"log_channel",suggestions:"suggestion_channel"})[type];db.prepare("INSERT INTO config(guild_id,"+col+") VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET "+col+"=excluded."+col).run(g.id,ch.id);await log(g,"⚙️ "+type+" 채널 설정 변경: "+ch+" · 담당 "+u.tag);return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("⚙️ 서버 설정 저장 완료").addFields({name:"설정 항목",value:({welcome:"환영 채널",logs:"관리 로그 채널",suggestions:"건의 채널"})[type],inline:true},{name:"적용 채널",value:ch.toString(),inline:true}).setTimestamp()]});}
 if(n==="ticketpanel"){
  const panelChannel=i.options.getChannel("channel"),category=i.options.getChannel("category"),staffRole=i.options.getRole("staff_role");
  const title=i.options.getString("title")||"고객 지원 센터",description=i.options.getString("description")||"문의 유형을 선택해 접수해 주세요. 운영진이 확인 후 답변해 드립니다.";
  const types=(i.options.getString("types")||"일반 문의,신고,제휴,기타").split(",").map(x=>x.trim()).filter(Boolean).slice(0,5);
  if(!types.length||types.some(x=>x.length>80))return i.reply({content:"문의 유형은 1~5개, 각 80자 이하로 입력해 주세요.",ephemeral:true});
  const panelEmbed=new EmbedBuilder().setColor(0x5865F2).setTitle("🎫 "+title).setDescription(description).addFields({name:"문의 방법",value:"아래 메뉴에서 문의 유형을 선택하면 본인과 운영진만 볼 수 있는 비공개 티켓 채널이 생성됩니다."}).setFooter({text:"Someone’s Heaven Support"}).setTimestamp();
  const menu=new StringSelectMenuBuilder().setCustomId("ticket_type_select").setPlaceholder("문의 유형을 선택하세요").setMinValues(1).setMaxValues(1).addOptions(types.map((x,k)=>({label:x.slice(0,100),value:String(k),description:(x+" 문의 접수").slice(0,100),emoji:"🎫"})));
  const sent=await panelChannel.send({embeds:[panelEmbed],components:[new ActionRowBuilder().addComponents(menu)]});
  db.prepare("INSERT INTO ticket_panels(guild_id,panel_channel_id,category_id,staff_role_id,title,description,types_json,created_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET panel_channel_id=excluded.panel_channel_id,category_id=excluded.category_id,staff_role_id=excluded.staff_role_id,title=excluded.title,description=excluded.description,types_json=excluded.types_json,created_at=excluded.created_at").run(g.id,panelChannel.id,category?.id||null,staffRole?.id||null,title,description,JSON.stringify(types),Date.now());
  await log(g,"🎫 티켓 패널 설치 · "+panelChannel+" · 담당 "+u.tag);
  const dmSent=await u.send({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🎫 티켓 패널 생성 완료").setDescription("서버 **"+g.name+"**의 "+panelChannel+" 채널에 문의 패널을 게시했습니다.").addFields({name:"패널 링크",value:sent.url}).setTimestamp()]}).then(()=>true).catch(()=>false);
  return i.reply({content:dmSent?"✅ 패널 생성 완료 안내를 개인 메시지로 보냈습니다.":"⚠️ 패널은 생성됐지만 개인 메시지를 보낼 수 없습니다. DM 수신 설정을 확인해 주세요.",ephemeral:true});
 }
 if(n==="ticketadd"||n==="ticketremove"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"채널 관리 권한이 필요합니다.",ephemeral:true});
  const ticket=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=?").get(i.channelId,g.id),target=i.options.getUser("user");
  if(!ticket)return i.reply({content:"이 명령어는 티켓 채널 안에서만 사용할 수 있습니다.",ephemeral:true});
  if(ticket.status==="closed")return i.reply({content:"닫힌 티켓에서는 멤버 권한을 변경할 수 없습니다.",ephemeral:true});
  if(target.bot||target.id===i.client.user.id)return i.reply({content:"봇 계정은 추가하거나 제거할 수 없습니다.",ephemeral:true});
  if(n==="ticketadd"){
   const member=await g.members.fetch(target.id).catch(()=>null);if(!member)return i.reply({content:"현재 서버에 없는 멤버입니다.",ephemeral:true});
   await i.channel.permissionOverwrites.edit(target.id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
  }else{
   if(target.id===ticket.owner_id)return i.reply({content:"티켓 작성자는 제거할 수 없습니다. 티켓을 닫아 주세요.",ephemeral:true});
   await i.channel.permissionOverwrites.delete(target.id).catch(()=>{});
  }
  await log(g,"🎫 티켓 멤버 "+(n==="ticketadd"?"추가":"제거")+" · <#"+i.channelId+"> · "+target.tag+" · 담당 "+u.tag);
  return i.reply({content:n==="ticketadd"?target+" 님을 티켓에 추가했습니다.":target+" 님을 티켓에서 제거했습니다.",ephemeral:false});
 }
 if(n==="ticket"){const staffRole=i.options.getRole("staff_role");const already=db.prepare("SELECT channel_id FROM tickets WHERE guild_id=? AND owner_id=? AND status!='closed'").get(g.id,u.id);if(already)return i.reply({content:"열린 티켓이 있습니다: <#"+already.channel_id+">",ephemeral:false});const ch=await g.channels.create({name:"ticket-"+u.id.slice(-5),type:ChannelType.GuildText,permissionOverwrites:[{id:g.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:u.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},...(staffRole?[{id:staffRole.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}]:[]),{id:i.client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ManageChannels]}]});db.prepare("INSERT INTO tickets(channel_id,guild_id,owner_id,created_at) VALUES(?,?,?,?)").run(ch.id,g.id,u.id,Date.now());await ch.send({content:u+" 문의 내용을 남겨주세요."+(staffRole?" 운영진 역할: "+staffRole:" 운영진 역할은 /ticket 실행 시 staff_role로 지정할 수 있습니다."),components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("ticket_close").setLabel("티켓 닫기").setStyle(ButtonStyle.Danger))]});return i.reply({content:"티켓 생성: "+ch,ephemeral:false});}
 if(n==="ticketclaim"||n==="ticketstatus"){
  if(!i.memberPermissions?.has(PermissionFlagsBits.ManageChannels))return i.reply({content:"채널 관리 권한이 필요합니다.",ephemeral:true});
  const ticket=db.prepare("SELECT * FROM tickets WHERE channel_id=? AND guild_id=?").get(i.channelId,g.id);
  if(!ticket)return i.reply({content:"이 명령어는 티켓 채널 안에서만 사용할 수 있습니다.",ephemeral:true});
  if(ticket.status==="closed")return i.reply({content:"이미 닫힌 티켓입니다.",ephemeral:true});
  if(n==="ticketclaim"){
   db.prepare("UPDATE tickets SET assigned_to=? WHERE channel_id=? AND guild_id=?").run(u.id,i.channelId,g.id);
   await i.channel.setTopic(("티켓 담당자: "+u.tag+" ("+u.id+")").slice(0,1024)).catch(()=>{});
   await log(g,"🎫 티켓 담당 배정 · <#"+i.channelId+"> · 담당 <@"+u.id+">");
   return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🎫 티켓 담당 배정 완료").setDescription("이 티켓의 담당자는 "+u+"님입니다.").setTimestamp()]});
  }
  const status=i.options.getString("status");
  db.prepare("UPDATE tickets SET status=? WHERE channel_id=? AND guild_id=?").run(status,i.channelId,g.id);
  const labels={open:"접수",in_progress:"처리 중",waiting:"답변 대기"};
  await log(g,"🎫 티켓 상태 변경 · <#"+i.channelId+"> · "+labels[status]+" · 변경자 <@"+u.id+">");
  return i.reply({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("🎫 티켓 상태 변경").setDescription("현재 상태: **"+labels[status]+"**").setTimestamp()]});
 }
 if(n==="pollclose"||n==="pollresults"){const id=i.options.getInteger("id"),poll=db.prepare("SELECT * FROM polls WHERE id=? AND guild_id=?").get(id,g.id);if(!poll)return i.reply({content:"이 서버에서 해당 투표를 찾을 수 없습니다.",ephemeral:true});if(n==="pollclose"){if(!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages))return i.reply({content:"메시지 관리 권한이 필요합니다.",ephemeral:true});if(poll.status==="closed"||Date.now()>=poll.ends_at)return i.reply({content:"이미 마감된 투표입니다. /pollresults로 결과를 확인해 주세요.",ephemeral:true});db.prepare("UPDATE polls SET status='closed',ends_at=? WHERE id=? AND guild_id=? AND status='open'").run(Date.now(),id,g.id);}const latest=db.prepare("SELECT * FROM polls WHERE id=? AND guild_id=?").get(id,g.id),options=JSON.parse(latest.options_json),counts=db.prepare("SELECT option_index,COUNT(*) AS total FROM poll_votes WHERE poll_id=? GROUP BY option_index").all(id),totals=Object.fromEntries(counts.map(x=>[x.option_index,x.total])),total=counts.reduce((sum,x)=>sum+x.total,0),closed=latest.status==="closed"||Date.now()>=latest.ends_at;const desc=options.map((v,k)=>{const count=totals[k]||0,pct=total?Math.round(count/total*100):0;return (k+1)+". **"+v+"** — "+count+"표 ("+pct+"%)";}).join("\n");const embed=new EmbedBuilder().setColor(closed?0x57F287:0x5865F2).setTitle((closed?"📊 투표 결과":"📊 현재 투표 현황")+" · #"+id).setDescription("**"+latest.question+"**\n\n"+desc).addFields({name:"총 참여",value:total+"표",inline:true},{name:"상태",value:closed?"마감":"진행 중",inline:true}).setTimestamp();if(n==="pollclose"||closed){const ch=await g.channels.fetch(latest.channel_id).catch(()=>null);const msg=ch?.isTextBased()?await ch.messages.fetch(latest.message_id).catch(()=>null):null;if(msg){const rows=closed?[]:msg.components;await msg.edit({embeds:[embed],components:rows});if(closed)await msg.edit({components:[]});}}return i.reply({embeds:[embed],ephemeral:n==="pollresults"});}
 if(n==="poll"){const question=i.options.getString("question"),opts=[1,2,3,4].map(k=>i.options.getString("option"+k)).filter(Boolean),hours=i.options.getInteger("hours")||24;if(opts.length<2||new Set(opts.map(x=>x.trim().toLowerCase())).size!==opts.length)return i.reply({content:"선택지는 2개 이상이어야 하며 중복될 수 없습니다.",ephemeral:true});const endsAt=Date.now()+hours*3600000;const result=db.prepare("INSERT INTO polls(guild_id,channel_id,creator_id,question,options_json,ends_at,created_at) VALUES(?,?,?,?,?,?,?)").run(g.id,i.channelId,u.id,question,JSON.stringify(opts),endsAt,Date.now());const pollId=Number(result.lastInsertRowid);const components=[new ActionRowBuilder().addComponents(...opts.map((v,k)=>new ButtonBuilder().setCustomId("pollvote:"+pollId+":"+k).setLabel(v).setStyle(ButtonStyle.Primary)))];const msg=await i.channel.send({embeds:[new EmbedBuilder().setColor(0x5865F2).setTitle("📊 "+question).setDescription(opts.map((v,k)=>(k+1)+". "+v+" · **0표**").join("\n")).addFields({name:"마감",value:"<t:"+Math.floor(endsAt/1000)+":R>",inline:true},{name:"참여 방법",value:"아래 버튼을 눌러 투표하세요. 투표를 다시 누르면 선택을 변경할 수 있습니다.",inline:true}).setFooter({text:"Someone’s Heaven 투표 · "+pollId}).setTimestamp()],components});db.prepare("UPDATE polls SET message_id=? WHERE id=?").run(msg.id,pollId);return i.reply({content:"버튼 투표를 게시했습니다: "+msg.url,ephemeral:true});}
 if(n==="announce"){const title=i.options.getString("title"),content=i.options.getString("content");await i.channel.send({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("📢 "+title).setDescription(content).setFooter({text:"Someone’s Heaven 공지"}).setTimestamp()]});return i.reply({content:"공지를 게시했습니다.",ephemeral:false});}
 if(n==="suggest"){const row=db.prepare("SELECT suggestion_channel FROM config WHERE guild_id=?").get(g.id),ch=row?.suggestion_channel?await g.channels.fetch(row.suggestion_channel).catch(()=>null):null;if(!ch?.isTextBased())return i.reply({content:"관리자가 /config로 건의 채널을 설정해야 합니다.",ephemeral:false});const content=i.options.getString("content"),res=db.prepare("INSERT INTO suggestions(guild_id,user_id,channel_id,content,created_at) VALUES(?,?,?,?,?)").run(g.id,u.id,ch.id,content,Date.now());const sid=Number(res.lastInsertRowid);const sent=await ch.send({embeds:[new EmbedBuilder().setColor(0xFEE75C).setTitle("새 건의사항 #"+sid).setDescription(content).setFooter({text:"작성자: "+u.tag+" · 검토 대기"}).setTimestamp()],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("suggestion_approve_"+sid).setLabel("승인").setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId("suggestion_reject_"+sid).setLabel("거절").setStyle(ButtonStyle.Danger))]});db.prepare("UPDATE suggestions SET message_id=? WHERE id=?").run(sent.id,sid);return i.reply({content:"건의사항을 전달했습니다. (번호: #"+sid+")",ephemeral:false});}
 if(n==="profile"){const target=i.options.getUser("user")||u;ensureUser.run(g.id,target.id);const m=getUser.get(g.id,target.id),level=Math.floor(Math.sqrt(m.xp/100)),next=(level+1)*(level+1)*100;const titles=db.prepare("SELECT item,quantity FROM inventory WHERE guild_id=? AND user_id=? AND quantity>0").all(g.id,target.id);const titleNames={title_star:"🌟 별빛",title_angel:"😇 천사",title_vip:"💎 VIP",raffle_legend:"👑 전설"};const titleText=titles.length?titles.map(x=>titleNames[x.item]+" ×"+x.quantity).join(", "):"없음";const embed=new EmbedBuilder().setColor(0x5865F2).setTitle("👤 "+target.username+"님의 프로필").setThumbnail(target.displayAvatarURL()).addFields({name:"레벨",value:String(level),inline:true},{name:"경험치",value:m.xp+" X 크레딧",inline:true},{name:"보유 크레딧",value:m.coins.toLocaleString()+" 크레딧",inline:true},{name:"다음 레벨까지",value:Math.max(0,next-m.xp)+" XP",inline:true},{name:"보유 칭호",value:titleText});return i.reply({embeds:[embed]});}
 if(n==="shop")return i.reply({embeds:[new EmbedBuilder().setColor(0xF1C40F).setTitle("🛍️ Someone’s Heaven 크레딧 상점").setDescription("/buy item으로 구매할 수 있어요.\n\n🌟 별빛 칭호 — 500크레딧 (title_star)\n😇 천사 칭호 — 1,000 크레딧 (title_angel)\n💎 VIP 칭호 — 2,500 크레딧 (title_vip)\n\n/daily와 채팅 활동으로 크레딧을 모아보세요!")],ephemeral:false});
 if(n==="buy"){const item=i.options.getString("item"),prices={title_star:500,title_angel:1000,title_vip:2500},names={title_star:"🌟 별빛",title_angel:"😇 천사",title_vip:"💎 VIP",raffle_legend:"👑 전설"},price=prices[item];const purchase=db.transaction(()=>{const debit=db.prepare("UPDATE users SET coins=coins-? WHERE guild_id=? AND user_id=? AND coins>=?").run(price,g.id,u.id,price);if(!debit.changes)return false;db.prepare("INSERT INTO inventory(guild_id,user_id,item,quantity) VALUES(?,?,?,1) ON CONFLICT(guild_id,user_id,item) DO UPDATE SET quantity=quantity+1").run(g.id,u.id,item);return true;});if(!purchase()){const bal=getUser.get(g.id,u.id).coins;return i.reply({content:"크레딧이 부족합니다. 필요: "+price.toLocaleString()+" 크레딧 / 보유: "+bal.toLocaleString()+" 크레딧",ephemeral:true});}const bal=getUser.get(g.id,u.id).coins;return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🛍️ 구매 완료").setDescription(names[item]+" 칭호를 구매했습니다.").addFields({name:"결제 금액",value:price.toLocaleString()+" 크레딧",inline:true},{name:"남은 크레딧",value:bal.toLocaleString()+"P",inline:true}).setTimestamp()]});}
 if(n==="pay"){const target=i.options.getUser("user"),amount=i.options.getInteger("amount");if(target.bot||target.id===u.id)return i.reply({content:"자기 자신이나 봇에게는 보낼 수 없습니다.",ephemeral:true});const targetMember=await g.members.fetch(target.id).catch(()=>null);if(!targetMember)return i.reply({content:"포인트를 보낼 대상은 이 서버의 멤버여야 합니다.",ephemeral:true});ensureUser.run(g.id,target.id);const transfer=db.transaction(()=>{const sender=getUser.get(g.id,u.id);if(sender.coins<amount)return false;const debit=db.prepare("UPDATE users SET coins=coins-? WHERE guild_id=? AND user_id=? AND coins>=?").run(amount,g.id,u.id,amount);if(!debit.changes)return false;db.prepare("UPDATE users SET coins=coins+? WHERE guild_id=? AND user_id=?").run(amount,g.id,target.id);return true;});if(!transfer())return i.reply({content:"크레딧이 부족하거나 잔액이 변경되었습니다. 다시 확인해 주세요.",ephemeral:true});const balance=getUser.get(g.id,u.id).coins;await log(g,"💸 "+u.tag+" → "+target.tag+" · "+amount+" 크레딧");return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("💸 크레딧 송금 완료").setDescription(u+"님이 "+target+"님에게 **"+amount.toLocaleString()+"P**를 보냈습니다.").addFields({name:"내 잔액",value:balance.toLocaleString()+" 크레딧",inline:true}).setTimestamp()]});}
 if(n==="automod"){const enabled=i.options.getBoolean("enabled");db.prepare("INSERT INTO config(guild_id,automod_enabled) VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET automod_enabled=excluded.automod_enabled").run(g.id,enabled?1:0);await log(g,"🛡️ 자동 관리 시스템 "+(enabled?"활성화":"비활성화")+" · 담당 "+u.tag);return i.reply({embeds:[new EmbedBuilder().setColor(enabled?0x57F287:0xED4245).setTitle("🛡️ 자동 관리 설정 변경").setDescription(enabled?"초대 링크와 반복 도배 감지를 시작합니다.":"자동 감지를 중지했습니다.").addFields({name:"상태",value:enabled?"활성화":"비활성화",inline:true}).setTimestamp()],ephemeral:true});}
 if(n==="verifysetup"){
  const channel=i.options.getChannel("channel"),verified=i.options.getRole("verified_role"),pending=i.options.getRole("pending_role"),message=i.options.getString("message")||"아래 버튼을 눌러 서버 인증을 완료해 주세요.";
  const botTop=g.members.me?.roles.highest;
  if(verified.managed||!botTop||verified.position>=botTop.position)return i.reply({content:"인증 역할은 봇의 최고 역할보다 아래에 있어야 합니다.",ephemeral:true});
  if(pending&&(pending.managed||pending.position>=botTop.position))return i.reply({content:"미인증 역할은 봇의 최고 역할보다 아래에 있어야 합니다.",ephemeral:true});
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("member_verify").setLabel("인증하기").setStyle(ButtonStyle.Success));
  const posted=await channel.send({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("🔐 서버 멤버 인증").setDescription(message).addFields({name:"인증 방법",value:"아래 **인증하기** 버튼을 눌러 주세요."}).setFooter({text:"Someone’s Heaven Verification"})],components:[row]});
  db.prepare("INSERT INTO config(guild_id,verification_channel,verified_role,pending_role) VALUES(?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET verification_channel=excluded.verification_channel,verified_role=excluded.verified_role,pending_role=excluded.pending_role").run(g.id,channel.id,verified.id,pending?.id||null);
  return i.reply({content:"인증 패널을 설치했습니다: "+posted.url+"\n인증 역할: "+verified+"\n미인증 역할: "+(pending||"사용 안 함"),ephemeral:true});
 }
 if(n==="welcome"){const ch=i.options.getChannel("channel"),message=i.options.getString("message")||"환영합니다 {user}님! {server}에 오신 것을 환영해요 🎉",role=i.options.getRole("role"),botTop=g.members.me?.roles.highest;if(role&&(role.managed||!botTop||role.position>=botTop.position))return i.reply({content:"봇의 최고 역할보다 아래에 있는 지급 가능한 역할을 선택해 주세요.",ephemeral:true});db.prepare("INSERT INTO config(guild_id,welcome_channel,welcome_text,welcome_role) VALUES(?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET welcome_channel=excluded.welcome_channel,welcome_text=excluded.welcome_text,welcome_role=excluded.welcome_role").run(g.id,ch.id,message,role?.id||null);return i.reply({embeds:[new EmbedBuilder().setColor(0x57F287).setTitle("👋 환영 시스템 설정 완료").setDescription("채널: "+ch+"\n메시지: "+message+"\n자동 역할: "+(role||"설정 안 함")).setFooter({text:"{user}, {server} 변수를 사용할 수 있습니다."})],ephemeral:true});}
 if(n==="levelrole"){const level=i.options.getInteger("level"),role=i.options.getRole("role"),botTop=g.members.me?.roles.highest;if(role.managed||!botTop||role.position>=botTop.position)return i.reply({content:"봇의 최고 역할보다 아래에 있는 지급 가능한 역할을 선택해 주세요.",ephemeral:true});db.prepare("INSERT INTO level_roles(guild_id,level,role_id) VALUES(?,?,?) ON CONFLICT(guild_id,level) DO UPDATE SET role_id=excluded.role_id").run(g.id,level,role.id);await log(g,"🏅 레벨 "+level+" 보상 역할 설정: "+role+" · 담당 "+u.tag);return i.reply({content:"레벨 "+level+" 달성 보상을 "+role+" 역할로 설정했습니다.",ephemeral:true});}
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
module.exports={cmds,run,log,claimAttendance};
