# 모두의음악 학원 사이트 (www.modu-music.com 새 버전)

- 2026-12-04 시작. 지금 www.modu-music.com은 아임웹이고, 이 폴더는 바꿀 새 사이트예요.
- 버셀: bops project 팀(castone-kr) › 프로젝트 `modu-site` (Root Directory = `site`)
- DB: 모두플레이와 같은 Supabase 프로젝트 `stnyjclifmcbxeorcoje` (원장님 결정 2026-12-04)
- 작업로그: 프로젝트 문서 `claude/작업로그_2026-12-04_학원사이트_*.md`

## 테스트 기간 (지금)
- `robots.txt` = 전부 막음, `vercel.json` = 모든 주소에 `X-Robots-Tag: noindex, nofollow`, `index.html` = `<meta name="robots" content="noindex, nofollow">`
- 비메오 첫 화면 영상은 modu-music.com에서만 재생되도록 막혀 있어 테스트 주소에서는 사진(공연 모음)이 대신 보여요.

## 주소 바꿀 때 꼭 할 것
1. 위 검색 막기 3곳을 실제 사이트용으로 교체 (robots에 Sitemap 줄 추가)
2. 지금 사이트의 모든 주소(/125, /133 …)가 같은 주소로 열리는지 확인
3. 구글·네이버 소유 확인 코드, GA·GTM 옮기기
4. 상담 신청 → DB 저장·알림 시험
