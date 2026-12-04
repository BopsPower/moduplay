// 학원 공식 유튜브(Modu Music Academy, @Modu_Music_youtube) 새 영상 → site_videos '검토 대기'로 (원장님 2026-12-04)
// - 채널 RSS(최근 15개, 키 필요 없음)를 읽어 처음 보는 영상만 넣음. 이미 있는 영상은 건드리지 않음.
// - 누구나 불러도 되는 기능: 공개 채널을 읽어 '검토 대기'로 쌓기만 함. 사이트에 보이게 하는 건 관리자만(모두플레이 /admin/site-videos).
// - 매일 1번 pg_cron이 부르고(site-youtube-sync), 관리 화면의 [유튜브에서 새 영상 가져오기]도 부름.
// - 제목 낱말로 분류를 미리 골라 둠(관리자가 바꿀 수 있음). 학생 실명이 제목에 있을 수 있어 사이트용 제목·이름은 비워 둠.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const CHANNEL = 'UCHnvoQABWSJGiY5ZtYm4r_A'
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' }
const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim()
// 2026-12-04 채널 전체(500개)를 가져오며 다시 맞춤: 'MODU LIVE'는 학생 정기공연에도 붙으므로 코치 공연으로 보지 않음
const guess = (t: string) =>
  /합격/.test(t) ? 'success'
  : /코치 ?공연|강사 ?(정기 ?)?공연|선생님 ?(정기 ?)?공연|선생님의 공연|원장님 밴드/.test(t) ? 'performance'
  : /인터뷰|레코딩/.test(t) && /강사|선생님|코치/.test(t) ? 'coach'
  : /리사이틀|오픈 ?마이크|open ?mic|vocal night|보컬 ?나이트|커버|cover by/i.test(t) ? 'openmic'
  : /앙상블|ensemble|정기 ?공연|정기 ?콘서트|JAMDAY/i.test(t) ? 'ensemble'
  : null

Deno.serve(async req => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`, { headers: { 'user-agent': 'modu-music-site/1.0' } })
  if (!r.ok) return json({ error: 'feed', status: r.status }, 502)
  const xml = await r.text()
  const rows = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => {
    const e = m[1]
    const id = (e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1] || ''
    const title = unxml((e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').slice(0, 300)
    const published = (e.match(/<published>([^<]+)<\/published>/) || [])[1] || null
    return { video_id: id, yt_title: title, published_at: published, status: 'review', category: guess(title) }
  }).filter(x => /^[A-Za-z0-9_-]{6,20}$/.test(x.video_id))
  if (!rows.length) return json({ fetched: 0, added: 0 })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: have, error: e1 } = await db.from('site_videos').select('video_id').in('video_id', rows.map(x => x.video_id))
  if (e1) { console.error('select', e1.message); return json({ error: 'db' }, 500) }
  const known = new Set((have || []).map(x => x.video_id))
  const fresh = rows.filter(x => !known.has(x.video_id))
  if (fresh.length) {
    const { error: e2 } = await db.from('site_videos').upsert(fresh, { onConflict: 'video_id', ignoreDuplicates: true })
    if (e2) { console.error('insert', e2.message); return json({ error: 'db' }, 500) }
  }
  return json({ fetched: rows.length, added: fresh.length })
})
