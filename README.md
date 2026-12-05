# Someone’s Heaven
다중 서버용 Discord 커뮤니티 봇 (Node.js 22, discord.js v14, SQLite)

## 기능
- 레벨/경험치 및 서버 랭킹
- 포인트, 일일 출석 보상
- 경고/경고 조회, 타임아웃, 추방, 차단, 메시지 정리
- 서버별 환영 채널, 관리 로그, 건의 채널 설정
- 비공개 문의 티켓 및 종료 버튼
- 건의 제출
- HTTP 상태 확인용 /health 엔드포인트

## Discord 설정
Developer Portal에서 앱과 봇을 만들고 Bot 메뉴에서 Server Members Intent와 Message Content Intent를 활성화합니다. 토큰은 절대 GitHub에 저장하지 마세요.

## 실행
```bash
npm install
cp .env.example .env
# .env에 DISCORD_TOKEN, CLIENT_ID 입력
npm run deploy
npm start
```
초기 개발 중 빠른 명령어 반영은 GUILD_ID를 설정하고, 전체 공개 명령어 등록은 GUILD_ID를 비워 둡니다.

## 초대
OAuth2 URL Generator에서 scopes: bot, applications.commands를 선택하고 필요한 권한을 부여합니다. 봇 역할을 관리 대상 역할보다 위에 배치하세요.

## 배포
Render 등의 상시 실행 Node 서비스에 연결하고 환경변수 DISCORD_TOKEN, CLIENT_ID를 설정합니다. SQLite 사용 시 영구 디스크를 연결해야 데이터가 재시작 후에도 유지됩니다. 무료 웹 서비스는 유휴 시 중지될 수 있어 상시 온라인 봇에는 적합하지 않습니다.
