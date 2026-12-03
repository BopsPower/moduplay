# 모두의음악 학원 사이트 (www.modu-music.com 새 버전)

- 2026-12-04 시작. 지금 www.modu-music.com은 아임웹이고, 이 폴더는 바꿀 새 사이트예요.
- 버셀: bops project 팀(castone-kr) › 프로젝트 `modu-site` (Root Directory = `site`)
- DB: 모두플레이와 같은 Supabase 프로젝트 `stnyjclifmcbxeorcoje` (원장님 결정 2026-12-04)
- 작업로그: 프로젝트 문서 `claude/작업로그_2026-12-04_학원사이트_*.md`

## 테스트 기간 (지금)
- `robots.txt` = 전부 막음, `vercel.json` = 모든 주소에 `X-Robots-Tag: noindex, nofollow`, `index.html` = `<meta name="robots" content="noindex, nofollow">`
- 비메오 첫 화면 영상은 modu-music.com에서만 재생되도록 막혀 있어 테스트 주소에서는 사진(공연 모음)이 대신 보여요.

## 만드는 법 (빌드)
- `node build.mjs` → `dist/` (버셀이 같은 명령으로 빌드)
- 페이지: `src/pages/*.html` 맨 위 `<!--{JSON}-->`에 path·title·desc·nav(·ld·coachld·og)를 적고 본문만 씀. 틀은 `src/layout.html`
- 조각: `<!--@include apply-form-->`, `<!--@include eco-->`
- 데이터로 찍는 것:
  - `<!--@coaches group=inst|vocal|midi detail-->`, `<!--@coachstats group=… label=…-->`, `<!--@faces-->` ← `src/data/coaches.json`
  - `<!--@rooms campus=gm|hd-->` ← `src/data/facilities.json`
  - `<!--@videos set=success|performance|ensemble|openmic-->`, `<!--@vyears set=… target=#…-->` ← `src/data/videos.json`
  - `<!--@posts board=news-0N-->`, `<!--@postmore …-->` + 글마다 `/news-0N/<번호>` 페이지 ← `src/data/posts.json`
- `sitemap.xml`은 빌드 때 자동으로 만들어짐 (실제 주소 기준)
- 사진: 지금은 코치·시설·캠퍼스·소식 사진을 아임웹 CDN(cdn.imweb.me)에서 불러 씀. **아임웹을 끄기 전에 `img/`로 옮기고 주소를 바꿔야 함**

## 주소 바꿀 때 꼭 할 것
1. 위 검색 막기 3곳을 실제 사이트용으로 교체 (robots에 `Sitemap: https://www.modu-music.com/sitemap.xml` 추가)
2. 루트(`/`)를 홈으로: 지금 `index.html`(시안 고르기)을 빼고 `/main`을 `/`로. 시안 파일(a·b·c·d·v2)은 지우기
3. 지금 사이트의 모든 주소(/125, /133, ?idx= 글 주소 …)가 열리는지 확인 (vercel.json redirects)
4. 구글 서치콘솔·네이버 서치어드바이저 소유 확인 코드, GA·GTM 옮기기 → 사이트맵 제출
5. 상담 신청: `form[data-apply]`에서 `data-demo` 빼기 → DB 저장·알림 시험 (테스트 이름은 '테스트')
6. 아임웹 CDN 사진을 `img/`로 옮기기
7. 아임웹은 한 달쯤 그대로 두었다가 정리
