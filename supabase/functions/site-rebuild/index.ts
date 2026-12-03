// 학원 사이트(modu-site) 다시 만들기 — 관리자만 (원장님 2026-12-04)
// - 모두플레이 관리 화면 /admin/site-videos 의 [사이트에 반영하기]가 부름. 로그인한 관리자(is_admin)인지 확인 후
//   Vercel 배포 훅(Deploy Hook)을 불러 사이트를 새로 만들게 함. 빌드가 site_videos 공개 영상을 읽어 페이지에 넣음.
// - 비밀 값(원장님이 Supabase › Edge Functions › Secrets 에 직접 넣음): VERCEL_DEPLOY_HOOK
//   (Vercel › modu-site › Settings › Git › Deploy Hooks 에서 만든 주소)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const okOrigin = (o: string) => /^https:\/\/(play\.modu-music\.com|moduplay[a-z0-9-]*\.vercel\.app)$/.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o)
const headers = (o: string) => ({
  'Access-Control-Allow-Origin': okOrigin(o) ? o : 'https://play.modu-music.com',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
})

Deno.serve(async req => {
  const origin = req.headers.get('origin') ?? ''
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...headers(origin), 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: headers(origin) })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  const auth = req.headers.get('authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return json({ error: 'login' }, 401)
  const user = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const { data: admin, error } = await user.rpc('is_admin')
  if (error || admin !== true) return json({ error: 'not_admin' }, 403)
  const hook = Deno.env.get('VERCEL_DEPLOY_HOOK')
  if (!hook) return json({ error: 'no_hook' }, 501)
  const r = await fetch(hook, { method: 'POST' })
  if (!r.ok) { console.error('hook', r.status); return json({ error: 'hook', status: r.status }, 502) }
  return json({ ok: true })
})
