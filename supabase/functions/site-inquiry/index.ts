// 학원 사이트(www.modu-music.com) 상담 신청 받기 → site_inquiries 저장 → 담당자 메일 알림 (원장님 2026-12-04)
// - 방문자 누구나 부름(로그인 없음). 그래서 여기서 직접 검사함: 허용한 사이트 주소에서만, 칸마다 형식·길이 확인, 숨은 칸(website) 채우면 무시
// - 같은 번호 10분 3번 제한과 1년 지난 신청 삭제는 DB 트리거가 함
// - 메일: Gmail(465, SSL)로 gotogma1234@gmail.com · contact@modu-music.com 에 보냄
//   비밀 값(원장님이 Supabase › Edge Functions › Secrets 에 직접 넣음): GMAIL_APP_PASSWORD (+ 필요하면 GMAIL_USER)
//   비밀 값이 없거나 메일이 실패해도 신청은 저장됨(관리자 화면 /admin/inquiries 에서 보임)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

const ORIGINS = ['https://www.modu-music.com', 'https://modu-music.com', 'https://modu-site-nu.vercel.app']
const okOrigin = (o: string) => ORIGINS.includes(o) || /^https:\/\/modu-site-[a-z0-9-]+\.vercel\.app$/.test(o)
const TO = ['gotogma1234@gmail.com', 'contact@modu-music.com']
const GRADES = ['초등학생', '중1', '중2', '중3', '고1', '고2', '고3', '졸업·성인']
const MAJORS = ['보컬', '피아노', '기타', '베이스', '드럼', '작곡·미디', '싱어송라이터', '아직 모르겠어요']
const GOALS = ['예고 입시', '대학 입시', '해외 유학', '취미']
const CAMPUSES = ['홍대뮤지션센터', '광명뮤지션센터', '어디든 괜찮아요']

const headers = (o: string) => ({
  'Access-Control-Allow-Origin': okOrigin(o) ? o : ORIGINS[0],
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
})
const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

Deno.serve(async req => {
  const origin = req.headers.get('origin') ?? ''
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...headers(origin), 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: headers(origin) })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  if (!okOrigin(origin)) return json({ error: 'origin' }, 403)

  let b: Record<string, unknown>
  try { b = await req.json() } catch { return json({ error: 'bad_json' }, 400) }
  if (clean(b.website, 200)) return json({ ok: true }) // 자동 입력(봇): 저장하지 않고 성공처럼

  const name = clean(b.name, 40)
  const grade = clean(b.grade, 20), major = clean(b.major, 30), goal = clean(b.goal, 20), campus = clean(b.campus, 20)
  const digits = String(b.tel ?? '').replace(/[^0-9]/g, '')
  const message = String(b.message ?? '').replace(/\r/g, '').trim().slice(0, 1000) || null
  const page = clean(b.page, 200) || null
  const bad: string[] = []
  if (!name) bad.push('name')
  if (!GRADES.includes(grade)) bad.push('grade')
  if (!MAJORS.includes(major)) bad.push('major')
  if (!GOALS.includes(goal)) bad.push('goal')
  if (!CAMPUSES.includes(campus)) bad.push('campus')
  if (!/^0\d{8,10}$/.test(digits)) bad.push('tel')
  if (b.agreed !== true) bad.push('agreed')
  if (bad.length) return json({ error: 'invalid', fields: bad }, 400)
  const tel = digits.startsWith('02') ? digits.replace(/^(02)(\d{3,4})(\d{4})$/, '$1-$2-$3') : digits.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: row, error } = await db.from('site_inquiries')
    .insert({ name, grade, major, goal, campus, tel, message, agreed: true, page })
    .select('id, created_at').single()
  if (error) {
    if (/잠시 뒤/.test(error.message)) return json({ error: 'too_many' }, 429)
    console.error('insert', error.message)
    return json({ error: 'save' }, 500)
  }

  // 메일 알림 (실패해도 신청은 저장됨)
  let mailed = false
  const pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (pass) {
    const user = Deno.env.get('GMAIL_USER') ?? 'gotogma1234@gmail.com'
    const when = new Date(row.created_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })
    const masked = name.length > 1 ? name[0] + '○'.repeat(Math.max(1, name.length - 2)) + (name.length > 2 ? name[name.length - 1] : '') : name
    const text = [
      `새 상담 신청이 들어왔어요. (${when})`,
      '',
      `학생 이름: ${name}`,
      `학년: ${grade}`,
      `희망 전공: ${major}`,
      `목적: ${goal}`,
      `희망 캠퍼스: ${campus}`,
      `연락처: ${tel}`,
      message ? `궁금한 점: ${message}` : '궁금한 점: (없음)',
      page ? `신청한 페이지: https://www.modu-music.com${page}` : undefined,
      '',
      '목록·상태·메모: https://play.modu-music.com/admin/inquiries (관리자 로그인)',
      '이 메일에는 개인정보가 들어 있어요. 상담 연락 말고는 쓰지 말아 주세요.',
    ].filter(l => l !== undefined).join('\n')
    try {
      const smtp = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } } })
      await smtp.send({ from: `Modu Music Website <${user}>`, to: TO, subject: `[상담 신청] ${campus} · ${major} · ${goal} · ${grade} ${masked}`, content: text })
      await smtp.close()
      mailed = true
    } catch (e) {
      console.error('mail', String((e as Error)?.message ?? e))
    }
  }
  return json({ ok: true, id: row.id, mailed })
})
