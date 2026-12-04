// 모두의음악 학원 사이트 — 페이지 찍어 내기 (버셀에서 `node build.mjs` 로 실행, 의존성 없음)
// src/pages/*.html  맨 위 <!--{ ...JSON }--> 에 제목·설명·주소·메뉴 위치를 적고, 본문만 씀
// src/layout.html   모든 페이지 공통 틀 ({{...}} 자리 채움)
// src/partials/*.html  <!--@include 이름--> 으로 끼워 넣는 조각
// 결과: dist/ (버셀이 이 폴더를 그대로 올림)
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.dirname(new URL(import.meta.url).pathname)
const SRC = path.join(ROOT, 'src')
const OUT = path.join(ROOT, 'dist')
const SITE = 'https://www.modu-music.com'

// 메뉴 (지금 사이트 주소 그대로)
export const NAV = [
  { key: 'intro', label: '학원소개', href: '/intro-01', items: [
    ['소개', '/intro-01'], ['비전과 스토리', '/intro-02'], ['원장소개', '/intro-03'], ['학원 시설', '/intro-04'], ['홍대뮤지션센터', '/hongdae'], ['광명뮤지션센터', '/gwangmyeong']] },
  { key: 'edu', label: '교육시스템', href: '/education-system', items: [
    ['교육시스템', '/education-system'], ['전공 안내', '/majors'], ['입시프로그램', '/program'], ['유학프로그램', '/study-abroad'], ['취미 클래스', '/hobby']] },
  { key: 'coach', label: '뮤지션코치', href: '/133', items: [
    ['기악', '/133'], ['보컬', '/134'], ['미디·작곡', '/135']] },
  { key: 'grow', label: '성장경험', href: '/student-success-videos', items: [
    ['합격생 영상', '/student-success-videos'], ['공연 영상', '/performance-videos'], ['앙상블 영상', '/ensemble-videos'], ['오픈마이크', '/open-mic-videos']] },
  { key: 'news', label: '소식', href: '/news-01', items: [
    ['MODA 소식', '/news-01'], ['공연 소식', '/news-02'], ['이모저모', '/news-03']] },
]
const MINE = [['온라인 레슨', 'https://www.modumak.co.kr/', '', '전공·취미 누구나 배우는 모두의음악 온라인 레슨 (재원생 무료)'], ['모두온라인', 'https://modu-music.liveklass.com/', '/moduonline', '전공생 특화 온라인 강의'], ['모두플레이', 'https://play.modu-music.com/', '/moduplay', '재원생 연습 앱']]

// 작은 사진(가로 480px): 목록·카드에는 이걸 씀. /img/m/x → /img/t/x, 관리 화면에서 올린 사진은 올릴 때 함께 만든 x_t.jpg
const thumb = u => !u ? u : u.startsWith('/img/m/') ? '/img/t/' + u.slice(7) : /\/storage\/v1\/object\/public\/site-media\/.+\.(jpe?g|png|webp)$/i.test(u) ? u.replace(/\.(jpe?g|png|webp)$/i, '_t.jpg') : u
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const read = p => fs.readFileSync(p, 'utf8')
// 학원 DB(Supabase) 읽기 — 관리 화면(모두플레이 /admin/site/*)에서 '공개'한 것만 보임. 못 읽으면 src/data/*.json 을 씀
const SB_URL = 'https://stnyjclifmcbxeorcoje.supabase.co', SB_KEY = 'sb_publishable_hmkC7AtX0mpLovYJZbRkxA_C7ZQDZXm'
async function sbGet(q) {
  const r = await fetch(`${SB_URL}/rest/v1/${q}`, { headers: { apikey: SB_KEY }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  return r.json()
}

// 코치 카드 (src/data/coaches.json)
let COACHES = fs.existsSync(path.join(SRC, 'data', 'coaches.json')) ? JSON.parse(read(path.join(SRC, 'data', 'coaches.json'))) : []
let COACHES_SRC = 'json'
try {
  const rows = await sbGet('site_coaches?select=id,name,en,majors,tag,creds,photos,featured,sort&status=eq.public&order=sort.asc,name.asc')
  if (!Array.isArray(rows) || rows.length < 10) throw new Error('rows ' + (rows && rows.length))
  COACHES = rows.map(c => ({ id: c.id, name: c.name, en: c.en || '', majors: c.majors || [], tag: c.tag || '', creds: c.creds || [], src: c.photos || [], photo: null, ...(c.featured ? { featured: c.featured } : {}) }))
  COACHES_SRC = 'db'
  console.log('코치: DB에서', rows.length, '명')
} catch (e) { console.warn('코치: DB를 못 읽어 coaches.json을 씁니다 —', e.message) }
const GROUPS = { inst: ['피아노', '기타', '베이스', '드럼'], vocal: ['보컬'], midi: ['미디'] }
const BERKLEE = c => c.creds.concat(c.tag || '').some(x => /버클리|Berklee/.test(x))
const inGroup = (c, g) => !g || c.majors.some(m => (GROUPS[g] || [g]).includes(m))
function coachStats(opts) {
  const list = COACHES.filter(c => inGroup(c, opts.group))
  // 코치 수는 적지 않음 (원장님 2026-12-04: 대형 학원에 비해 알려서 좋을 게 없음) — 맡는 악기만
  const per = (GROUPS[opts.group] || []).length > 1 ? GROUPS[opts.group].filter(m => list.some(c => c.majors.includes(m))).join(' · ') : ''
  return `<div class="visit"><div><span>${esc(opts.label ? opts.label + ' 코치' : '코치')}</span><b>교수 추천 임용</b><small>${per || '평균 경력 10년 이상'}</small></div><div><span>코치의 무대</span><b><a href="/performance-videos">공연 영상</a></b><small>지금도 연주하는 뮤지션</small></div><div><span>수업 방식</span><b>1:1 메인코칭</b><small>서브코칭 · 전공랩 · 앙상블</small></div><div><span>평가</span><b>월말·분기별 성장평가</b><small>뮤지션 레벨 1~10</small></div></div>`
}
function coachLd(g) {
  const list = COACHES.filter(c => inGroup(c, g))
  return { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: list.map((c, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'Person', name: c.name, ...(c.en ? { alternateName: c.en } : {}), jobTitle: `모두의음악 ${c.majors.join('·')} 코치`, description: c.creds.join(' / '), worksFor: { '@type': 'EducationalOrganization', name: '모두의음악 버클리음대동문 실용음악학원', url: SITE + '/' } } })) }
}
function coachCards(opts) {
  let list = COACHES
  if (opts.major) list = list.filter(c => c.majors.includes(opts.major))
  if (opts.group) list = list.filter(c => inGroup(c, opts.group))
  if (opts.featured) list = list.filter(c => c.featured).sort((a, b) => a.featured - b.featured) // 홈: 전공을 섞은 주요 코치
  if (opts.limit) list = list.slice(0, Number(opts.limit))
  return list.map(c => {
    const role = c.majors.join(' · ')
    // 사진: img/coaches(따로 받은 것) 먼저, 없으면 src (아임웹에서 옮겨 온 /img/m/…)
    const src = c.photo ? `/img/coaches/${c.photo}` : (c.src && c.src[0]) || ''
    const ph = src ? `<img src="${thumb(src)}" alt=""모두의음악 ${esc(role)} 코치 ${esc(c.name)}" loading="lazy" width="420" height="525">` : `<span class="mono" aria-hidden="true">${esc(c.name.replace(/[^가-힣]/g, '').slice(-2))}</span>`
    const head = opts.detail ? (c.tag || '') : (c.tag || c.creds[0] || '')
    const more = opts.detail ? `<ul class="creds">${c.creds.slice(0, opts.max ? Number(opts.max) : 9).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''
    const badge = BERKLEE(c) ? '<span class="bk">버클리음대</span>' : ''
    const card = esc(JSON.stringify({ n: c.name, e: c.en || '', m: role, t: c.tag || '', c: c.creds, p: src, v: (COACH_VIDS[c.id] || []).slice(0, 6) }))
    return `<article class="coach" data-major="${esc(c.majors.join(' '))}" id="${c.id}" data-c="${card}" tabindex="0" role="button" aria-label="${esc(c.name)} 코치 프로필 보기"><div class="ph">${ph}${badge}</div><div class="tx"><span class="mj">${esc(role)}</span><h3>${esc(c.name)}</h3>${c.en ? `<span class="en">${esc(c.en)}</span>` : ''}${head ? `<p>${esc(head)}</p>` : ''}${more}</div></article>`
  }).join('')
}
function faces() {
  return COACHES.map(c => { const src = c.photo ? `/img/coaches/${c.photo}` : (c.src && c.src[0]) || ''; return src ? `<a href="/${{'보컬':'134','미디':'135'}[c.majors[0]] || '133'}#${c.id}" title="${esc(c.name)} · ${esc(c.majors.join(' · '))}"><img src="${thumb(src)}" alt="${esc(c.name)} 코치" loading="lazy" width="80" height="80"></a>` : '' }).join('')
}
const COUNT = { coaches: COACHES.length }

// 영상 (src/data/videos.json) — 누르면 유튜브(nocookie)로 크게
// 영상: 학원 DB(site_videos, 관리 화면에서 '공개'한 것)를 먼저 읽고, 못 읽으면 src/data/videos.json
// 관리 화면: 모두플레이 /admin/site-videos (유튜브 새 영상은 매일 '검토 대기'로 들어옴)
let VIDS = fs.existsSync(path.join(SRC, 'data', 'videos.json')) ? JSON.parse(read(path.join(SRC, 'data', 'videos.json'))) : {}
const COACH_VIDS = {}
let VIDS_SRC = 'json'
try {
  const SB = 'https://stnyjclifmcbxeorcoje.supabase.co', KEY = 'sb_publishable_hmkC7AtX0mpLovYJZbRkxA_C7ZQDZXm'
  const r = await fetch(`${SB}/rest/v1/site_videos?select=video_id,category,title,year,what,who,coach_ids,sort,published_at&status=eq.public&order=sort.asc.nullsfirst,published_at.desc.nullslast`, { headers: { apikey: KEY }, signal: AbortSignal.timeout(10000) })
  if (!r.ok) throw new Error('HTTP ' + r.status)
  const rows = await r.json()
  if (!Array.isArray(rows) || rows.length < 10) throw new Error('rows ' + (rows && rows.length))
  const sets = { success: [], performance: [], ensemble: [], openmic: [] }
  for (const v of rows) {
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(v.video_id || '')) continue
    for (const c of v.coach_ids || []) (COACH_VIDS[c] = COACH_VIDS[c] || []).push(v.video_id)
    if (!sets[v.category]) continue
    if (v.category === 'success') { if (v.year && v.what && v.who) sets.success.push({ id: v.video_id, title: v.title || '', year: v.year, what: v.what, who: v.who }) }
    else if (v.title) sets[v.category].push({ id: v.video_id, title: v.title, coach_ids: v.coach_ids || [] })
  }
  VIDS = sets
  VIDS_SRC = 'db'
  console.log('영상: DB에서', rows.length, '개 (합격', sets.success.length, '· 코치 공연', sets.performance.length, '· 앙상블', sets.ensemble.length, '· 오픈마이크', sets.openmic.length, ')')
} catch (e) { console.warn('영상: DB를 못 읽어 videos.json을 씁니다 —', e.message) }
const PLAY = '<span class="play" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="#fff"/></svg></span>'
function videos(opts) {
  let all = VIDS[opts.set] || []
  // 코치 페이지(group=inst·vocal·midi): 그 전공 코치가 나오는 공연을 먼저, 없으면 전체에서
  if (opts.group) {
    const ids = new Set(COACHES.filter(c => inGroup(c, opts.group)).map(c => c.id))
    const mine = all.filter(v => (v.coach_ids || []).some(id => ids.has(id)))
    all = mine.concat(all.filter(v => !mine.includes(v)))
  }
  const list = all.slice(0, opts.limit ? Number(opts.limit) : undefined)
  return `<!-- videos:${VIDS_SRC} -->` + vcards(list)
}
function vcards(list) {
  return list.map(v => {
    const name = v.what ? `${v.year} ${v.what} 합격 ${v.who}` : v.title
    const tx = v.what ? `<span class="y">${esc(v.year)}</span><b>${esc(v.what)}</b><small>${esc(v.who)}</small>` : `<b>${esc(v.title)}</b>`
    return `<button type="button" class="vc" data-yt="${esc(v.id)}"${v.year ? ` data-major="${esc(v.year)}"` : ''} aria-label="${esc(name)} 영상 재생"><span class="th"><img src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">${PLAY}</span><span class="tx">${tx}</span></button>`
  }).join('')
}
// 전공 안내: /majors (카드) + /majors/<slug> (전공마다 한 장) — 데이터 src/data/majors.json
// 평가 영역·수업 짜임 문구는 입시프로그램(/program) 전공 탭과 같게 둠
const MAJ = fs.existsSync(path.join(SRC, 'data', 'majors.json')) ? JSON.parse(read(path.join(SRC, 'data', 'majors.json'))) : { groups: {}, majors: [] }
const CORE = '기보법 · 리듬 트레이닝 · 재즈 화성학 · 시창청음'
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 ? a : b }
function majorCards() {
  return `<div class="mj-cards">${MAJ.majors.map(m => { const g = MAJ.groups[m.group]
    return `<a class="mj-card" href="/majors/${m.slug}"><span class="k">${esc(g.label)} 전공군</span><h3>${esc(m.name)}</h3><p>${esc(m.card)}</p><span class="ar">${g.areas.map(a => esc(a[0])).join(' · ')}</span></a>` }).join('')}</div>`
}
function majorPage(m) {
  const g = MAJ.groups[m.group], re = new RegExp(m.vid)
  const coaches = COACHES.filter(c => c.majors.some(x => m.coach.includes(x)))
  const ids = new Set(coaches.map(c => c.id))
  const succ = (VIDS.success || []).filter(v => re.test(v.what || ''))
  const perf = (VIDS.performance || []).filter(v => (v.coach_ids || []).some(id => ids.has(id))).slice(0, 3)
  const meta = { path: `/majors/${m.slug}`, nav: 'edu', crumb: '/majors', crumbName: m.name, title: m.title, desc: m.desc, og: m.bg,
    ld: { '@context': 'https://schema.org', '@type': 'Course', name: `${m.name} 전공 1:1 레슨`, description: m.desc, inLanguage: 'ko', provider: { '@type': 'EducationalOrganization', name: '모두의음악 버클리음대동문 실용음악학원', url: SITE + '/' } } }
  const plan = [['메인코칭', g.main], ['서브코칭', g.sub.join(' · ')], ['코어뮤직', CORE], ['전공랩', '전공 단체 수업'], ['앙상블', '장르별·수준별'], ['특별 프로그램', '마스터클래스 · 방학특강']]
  const coachSec = coaches.length
    ? `<section class="chap" id="coaches" aria-labelledby="mj-c"><div class="wrap"><div class="chap-h"><span class="no">코치</span><h2 id="mj-c">${esc(m.name)}<br>코치</h2><p>사진을 누르면 코치의 경력과 영상을 크게 볼 수 있습니다. 어떤 코치와 맞을지는 상담에서 목표와 일정을 듣고 함께 정합니다.</p></div><div><div class="coach-wall">${coachCards({ major: m.coach[0], detail: true, max: '1' })}</div></div></div></section>`
    : `<section class="chap" id="coaches" aria-labelledby="mj-c"><div class="wrap"><div class="chap-h"><span class="no">코치</span><h2 id="mj-c">${esc(m.name)}<br>코치</h2><p>보컬과 작곡, 두 분야의 코치가 함께 가르칩니다. 어떤 코치와 맞을지는 상담에서 목표와 일정을 듣고 함께 정합니다.</p></div><div class="mj-links">${(m.coachLinks || []).map(([t, h]) => `<a class="btn ln" href="${h}">${esc(t)} 보기</a>`).join('')}</div></div></section>`
  const succSec = succ.length ? `<section class="chap stone" aria-labelledby="mj-s"><div class="wrap"><div class="chap-h"><span class="no">합격 영상</span><h2 id="mj-s">먼저 걸어간<br>${esc(m.name)} 학생들</h2><p>학생 이름은 가렸습니다.</p><div class="coach-more"><a class="btn ln sm" href="/student-success-videos">합격 영상 전체</a></div></div><div class="vcs">${vcards(succ.slice(0, 6))}</div></div></section>` : ''
  const perfSec = perf.length ? `<section class="chap" aria-labelledby="mj-p"><div class="wrap"><div class="chap-h"><span class="no">코치의 무대</span><h2 id="mj-p">가르치는 사람이<br>먼저 무대에 섭니다</h2></div><div class="vcs">${vcards(perf)}</div></div></section>` : ''
  const body = `<section class="phead"><div class="bg"><img src="${esc(m.bg)}" alt=""></div><div class="wrap"><p class="grp">전공 안내</p><h1>${esc(m.name)}</h1><p class="lead">${esc(m.lead)}</p><div class="acts"><a class="btn or" href="#apply">${esc(m.name)} 상담 신청</a><a class="btn wh" href="#coaches">코치 보기</a></div>{{crumbs}}</div></section>
<section class="chap" aria-labelledby="mj-a"><div class="wrap"><div class="chap-h"><span class="no">평가 영역</span><h2 id="mj-a">무엇을<br>평가하나요</h2><p>${esc(m.point)}</p></div><div><p class="mj-cap">${esc(g.label)} 전공군 · 영역마다 2.5점, 합 10점</p><div class="mj-areas">${g.areas.map(([a, d]) => `<div><span class="pt">2.5</span><h3>${esc(a)}</h3><p>${esc(d)}</p></div>`).join('')}</div><p class="mj-more"><a href="/education-system">레이팅 시스템 자세히</a></p></div></div></section>
<section class="chap stone" aria-labelledby="mj-l"><div class="wrap"><div class="chap-h"><span class="no">수업 짜임</span><h2 id="mj-l">1:1 레슨에<br>더해지는 수업</h2><p>메인코칭을 중심으로 서브코칭, 코어뮤직, 전공랩, 앙상블이 함께 돌아갑니다.</p></div><div><dl class="mj-plan">${plan.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="mj-cycle">월말 평가 → 분기별 평가 → 뮤지션 레벨 인증</p><p class="mj-reward">꾸준히 기준을 넘는 뮤지션에게는 ${g.rewards.map(esc).join(' · ')} 기회가 연결됩니다.</p></div></div></section>
${coachSec}
${succSec}
${perfSec}
<section class="chap${succSec ? '' : ' stone'}" aria-labelledby="mj-r"><div class="wrap"><div class="chap-h"><span class="no">가는 길</span><h2 id="mj-r">목표에 따라<br>길이 다릅니다</h2><p>같은 학교라도 전공마다 경쟁률이 크게 다릅니다. 레이팅으로 지금 위치를 재고 맞는 길을 고릅니다.</p></div><div class="cards three"><a class="card" href="/program"><h3>예고·대학 입시</h3><p>레이팅별 목표 학교와 준비 시기</p></a><a class="card" href="/study-abroad"><h3>해외 음대 유학</h3><p>버클리·MI·LIPA 등 해외 음대 준비</p></a><a class="card" href="/hobby"><h3>취미로 배우기</h3><p>취미·전문취미 과정</p></a></div></div></section>
<section class="chap apply" id="apply" aria-labelledby="mj-ap"><div class="wrap"><div class="chap-h"><span class="no">시작하기</span><h2 id="mj-ap">${esc(m.name)},<br>지금 몇 레벨일까요?</h2><p>신청서의 희망 전공에 ${esc(m.name)}${josa(m.name, '을', '를')} 골라 두었습니다. 나머지만 적어 주세요.</p><ul class="gets"><li>4개 전공 영역 전체 진단</li><li>예고·대학·유학 입시 가능성 리포트</li><li>현재 실력 맞춤 커리큘럼 1차 제안</li><li>비용 0원, 등록 의무 없음</li></ul></div><!--@include apply-form--></div></section>
<script>(function(){var s=document.getElementById('f-major');if(s)s.value=${JSON.stringify(m.form)}})()</script>`
  return render(null, `<!--${JSON.stringify(meta)}-->\n${body}`)
}
function vyears(opts) {
  const ys = [...new Set((VIDS[opts.set] || []).map(v => v.year).filter(Boolean))]
  return `<div class="coach-bar" role="group" aria-label="연도로 거르기" data-coach-filter="${esc(opts.target)}"><button type="button" data-k="all" aria-pressed="true">전체</button>${ys.map(y => `<button type="button" data-k="${y}" aria-pressed="false">${y}</button>`).join('')}</div>`
}

// 소식 게시물 (src/data/posts.json) — 목록 카드 + 글마다 /news-0N/<번호> 페이지
let POSTS = fs.existsSync(path.join(SRC, 'data', 'posts.json')) ? JSON.parse(read(path.join(SRC, 'data', 'posts.json'))) : []
let POSTS_SRC = 'json'
try {
  const rows = []
  for (let from = 0; ; from += 1000) { // 한 번에 1000개까지만 주므로 나눠 읽음
    const part = await sbGet(`site_posts?select=id,board,title,body,images,youtube,notice,published_at&status=eq.public&order=notice.desc,published_at.desc&offset=${from}&limit=1000`)
    rows.push(...part); if (part.length < 1000) break
  }
  if (rows.length < 50) throw new Error('rows ' + rows.length)
  POSTS_SRC = 'db'
  POSTS = rows.map(p => ({ b: p.board, id: String(p.id), title: p.title, notice: !!p.notice, date: p.published_at, text: p.body || '', imgs: p.images || [], yts: p.youtube || [] }))
  console.log('소식: DB에서', rows.length, '개')
} catch (e) { console.warn('소식: DB를 못 읽어 posts.json을 씁니다 —', e.message) }
// 띠 배너·팝업 — 종료일이 지나지 않은 '켜짐'만. 시작·종료 시각은 방문자 브라우저에서 다시 확인(빌드 뒤에 끝나도 사라지게)
let BANNERS = []
try {
  BANNERS = (await sbGet(`site_banners?select=id,kind,title,body,link_url,link_label,image_url,starts_at,ends_at&status=eq.on&ends_at=gt.${encodeURIComponent(new Date().toISOString())}&order=starts_at.asc`))
    .map(b => ({ id: b.id, k: b.kind, t: b.title, d: b.body, u: b.link_url, l: b.link_label, i: b.image_url, s: b.starts_at, e: b.ends_at }))
  console.log('배너:', BANNERS.length, '개')
} catch (e) { console.warn('배너: DB를 못 읽음 —', e.message) }
const BOARDS = { 'news-01': 'MODA 소식', 'news-02': '공연 소식', 'news-03': '이모저모' }
const ymd = d => (d || '').slice(0, 10).replace(/-/g, '.')
function postCards(opts) {
  const list = POSTS.filter(p => p.b === opts.board)
  return `<!-- posts:${POSTS_SRC} coaches:${COACHES_SRC} -->` + list.map((p, i) => `<a class="pc${p.notice ? ' notice' : ''}" href="/${p.b}/${p.id}"${i >= 24 ? ' data-more hidden' : ''}><span class="th">${p.imgs[0] ? `<img src="${esc(thumb(p.imgs[0]))}" alt="" loading="lazy">` : ''}</span><span class="tx">${p.notice ? '<span class="nt">공지</span>' : ''}<b>${esc(p.title)}</b><small>${ymd(p.date)}</small></span></a>`).join('')
}
function postMore(opts) {
  const n = POSTS.filter(p => p.b === opts.board).length
  return n > 24 ? `<p class="morewrap"><button type="button" class="btn ln" data-showmore="${esc(opts.target)}">더 보기 (${n - 24}개 더)</button></p>` : ''
}

// 시설 사진 (src/data/facilities.json) — 방마다 대표 사진 한 장, 누르면 그 방 사진 모두
const FAC = fs.existsSync(path.join(SRC, 'data', 'facilities.json')) ? JSON.parse(read(path.join(SRC, 'data', 'facilities.json'))) : {}
function rooms(opts) {
  const c = FAC[opts.campus]; if (!c) return ''
  return c.rooms.map(r => `<button type="button" class="room" data-gallery='${esc(JSON.stringify(r.imgs))}' data-title="${esc(c.name + ' ' + r.name)}"><img src="${thumb(r.imgs[0])}" alt="모두의음악 ${esc(c.name)} ${esc(r.name)}" loading="lazy"><span class="nm">${esc(r.name)}</span>${r.imgs.length > 1 ? `<span class="n">사진 ${r.imgs.length}장</span>` : ''}</button>`).join('')
}

function partials(html, depth = 0) {
  if (depth > 5) return html
  html = html.replace(/<!--@coaches([^>]*)-->/g, (_, a) => coachCards(Object.fromEntries([...a.matchAll(/(\w+)=?([^\s]*)/g)].map(m => [m[1], m[2] || true]))))
  html = html.replace(/<!--@faces-->/g, () => faces())
  html = html.replace(/<!--@majorcards-->/g, () => majorCards())
  html = html.replace(/<!--@postmore([^>]*)-->/g, (_, a) => postMore(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/<!--@posts([^>]*)-->/g, (_, a) => postCards(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/<!--@videos([^>]*)-->/g, (_, a) => videos(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/<!--@vyears([^>]*)-->/g, (_, a) => vyears(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/<!--@coachstats([^>]*)-->/g, (_, a) => coachStats(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/<!--@rooms([^>]*)-->/g, (_, a) => rooms(Object.fromEntries([...a.matchAll(/(\w+)=([^\s]*)/g)].map(m => [m[1], m[2]]))))
  html = html.replace(/\{\{count:(\w+)\}\}/g, (_, k) => COUNT[k] ?? '')
  return html.replace(/<!--@include ([\w-]+)-->/g, (_, n) => partials(read(path.join(SRC, 'partials', n + '.html')), depth + 1))
}

function navHtml(active, mobile) {
  if (mobile) {
    return NAV.map(g => g.items
      ? `<details class="m-group"${g.key === active ? ' open' : ''}><summary>${g.label}</summary>${g.items.map(([t, h]) => `<a href="${h}">${t}</a>`).join('')}</details>`
      : `<a class="m-link" href="${g.href}">${g.label}</a>`).join('')
  }
  return NAV.map(g => g.items
    ? `<div class="nav-g${g.key === active ? ' on' : ''}"><a class="nav-top" href="${g.href}" aria-haspopup="true">${g.label}</a><div class="nav-drop">${g.items.map(([t, h]) => `<a href="${h}">${t}</a>`).join('')}</div></div>`
    : `<div class="nav-g${g.key === active ? ' on' : ''}"><a class="nav-top" href="${g.href}">${g.label}</a></div>`).join('')
}

function crumbs(meta) {
  const g = NAV.find(x => x.key === meta.nav)
  if (!g || !g.items) return ''
  const cur = meta.crumb || meta.path
  return `<nav class="crumbs" aria-label="이 메뉴의 다른 페이지">${g.items.map(([t, h]) => `<a href="${h}"${h === cur ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`
}

function render(file, rawText) {
  const raw = rawText ?? read(file)
  const m = raw.match(/^<!--(\{[\s\S]*?\})-->\s*/)
  if (!m) throw new Error('맨 위 설정(<!--{...}-->)이 없음: ' + file)
  const meta = JSON.parse(m[1])
  let body = partials(raw.slice(m[0].length))
  let html = partials(read(path.join(SRC, 'layout.html')))
  const canonical = SITE + (meta.path === '/main' ? '/' : meta.path)
  // 구조화 데이터: 페이지가 준 것(meta.ld) + 메뉴 경로(BreadcrumbList) 자동
  const lds = [].concat(meta.ld || [])
  if (meta.coachld) lds.push(coachLd(meta.coachld))
  const g = NAV.find(x => x.key === meta.nav)
  if (g) {
    const it = [{ name: '홈', item: SITE + '/' }, { name: g.label, item: SITE + g.href }]
    const mine = g.items && g.items.find(([, h]) => h === (meta.crumb || meta.path))
    if (mine && mine[1] !== g.href) it.push({ name: mine[0], item: SITE + mine[1] })
    if (meta.crumb && meta.crumbName) it.push({ name: meta.crumbName, item: SITE + meta.path })
    lds.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: it.map((x, i) => ({ '@type': 'ListItem', position: i + 1, ...x })) })
  }
  const ldHtml = lds.map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')
  const map = {
    title: esc(meta.title), desc: esc(meta.desc || ''), canonical, path: meta.path,
    ogimage: meta.og ? (/^https?:/.test(meta.og) ? meta.og : SITE + meta.og) : SITE + '/img/og.jpg',
    bodyclass: meta.bodyclass || '', nav: navHtml(meta.nav), mnav: navHtml(meta.nav, true),
    mine: MINE.map(([t, h, , tip]) => `<a href="${h}" title="${tip}">${t}</a>`).join(''),
    head: (meta.head || '') + ldHtml, crumbs: crumbs(meta),
    banners: BANNERS.length ? `<script type="application/json" id="site-banners">${JSON.stringify(BANNERS).replace(/</g, '\\u003c')}</script>` : '',
  }
  // 본문 안의 {{crumbs}} 같은 자리도 먼저 채움 (본문을 틀에 넣은 뒤에는 다시 안 훑음)
  map.body = body.replace(/\{\{(\w+)\}\}/g, (all, k) => (k in map ? map[k] : all))
  html = html.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in map ? map[k] : ''))
  const out = meta.path === '/' ? 'index.html' : meta.path.replace(/^\//, '') + '.html'
  fs.mkdirSync(path.dirname(path.join(OUT, out)), { recursive: true })
  fs.writeFileSync(path.join(OUT, out), html)
  if (meta.path === '/main') fs.writeFileSync(path.join(OUT, 'index.html'), html) // 홈은 / 와 /main 둘 다 (canonical은 /)
  return { out, path: meta.path, nomap: !!meta.nomap }
}

// 1) dist 비우고 정적 파일 복사 (src·dist·빌드 파일 빼고 전부)
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })
const SKIP = new Set(['src', 'dist', 'build.mjs', 'README.md', 'vercel.json', 'node_modules', '.vercel'])
for (const name of fs.readdirSync(ROOT)) {
  if (SKIP.has(name) || name.startsWith('.')) continue
  fs.cpSync(path.join(ROOT, name), path.join(OUT, name), { recursive: true })
}
// 2) 페이지 만들기
const pagesDir = path.join(SRC, 'pages')
const made = fs.existsSync(pagesDir) ? fs.readdirSync(pagesDir).filter(f => f.endsWith('.html')).sort().map(f => render(path.join(pagesDir, f))) : []
// 2-1) 전공 안내 상세 (/majors/<slug>)
made.push(...MAJ.majors.map(majorPage))
// 3) 소식 글 페이지 (게시물마다 한 장)
// 본문: 빈 줄로 문단을 나누고, 한 줄짜리 짧은 문단(끝이 문장이 아님)은 소제목(h2)으로
function artText(t) {
  if (!t) return ''
  return t.split(/\n{2,}/).map(b => {
    const lines = b.split('\n').map(x => x.trim()).filter(Boolean)
    if (!lines.length) return ''
    const one = lines.length === 1 ? lines[0] : ''
    if (one && one.length <= 48 && !/[.!?。~)」"”]$|(니다|어요|해요|세요|에요|죠)$/.test(one) && !/\d{2,4}-\d{3,4}-\d{4}/.test(one)) return `<h2>${esc(one)}</h2>`
    return `<p>${lines.map(esc).join('<br>')}</p>`
  }).join('')
}
const ART = POSTS.map(p => {
  const desc = (p.text || p.title).replace(/\s+/g, ' ').slice(0, 140)
  const meta = { path: `/${p.b}/${p.id}`, nav: 'news', title: `${p.title} | ${BOARDS[p.b]} · 모두의음악`, desc, og: p.imgs[0] || '', ogabs: !!p.imgs[0],
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: p.title.slice(0, 110), datePublished: p.date, ...(p.imgs[0] ? { image: p.imgs.slice(0, 3).map(u => /^https?:/.test(u) ? u : SITE + u) } : {}), publisher: { '@type': 'EducationalOrganization', name: '모두의음악 버클리음대동문 실용음악학원', url: SITE + '/' }, mainEntityOfPage: SITE + `/${p.b}/${p.id}` } }
  const body = `<section class="phead"><div class="wrap"><p class="grp">${esc(BOARDS[p.b])}</p><h1 class="art-h">${esc(p.title)}</h1><p class="lead">${ymd(p.date)}</p>{{crumbs}}</div></section>
<article class="chap art"><div class="wrap"><div class="art-body">${artText(p.text)}${p.imgs.map(u => `<img src="${esc(u)}" alt="${esc(p.title)}" loading="lazy">`).join('')}${(p.yts || []).map(id => `<div class="art-yt"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}" title="${esc(p.title)} 영상" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`).join('')}</div><p class="art-back"><a class="btn ln sm" href="/${p.b}">${esc(BOARDS[p.b])} 목록</a> <a class="btn or sm" href="/contact">무료 레이팅 테스트 신청</a></p></div></article>`
  return render(null, `<!--${JSON.stringify(meta)}-->\n${body}`)
})
// 4) sitemap.xml (실제 주소 기준. 테스트 중에는 robots.txt 가 전부 막고 있음)
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) // 한국 날짜
const urls = made.filter(x => !x.nomap).map(x => ({ loc: SITE + (x.path === '/main' ? '/' : x.path), lastmod: today }))
  .concat(POSTS.map(p => ({ loc: `${SITE}/${p.b}/${p.id}`, lastmod: (p.date || today).slice(0, 10) })))
// 관리 화면(모두플레이)에서 코치를 고를 때 쓰는 공개 목록 (이름·전공만)
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true })
fs.writeFileSync(path.join(OUT, 'data', 'coaches.json'), JSON.stringify(COACHES.map(c => ({ id: c.id, name: c.name, majors: c.majors }))))
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`)
console.log('페이지', made.length + '개:', made.map(x => x.path).join(' '), '/ 소식 글', ART.length + '개')
