import { supabase } from './supabase'

// 학원 사이트 관리(CMS) 공용 — 원장님 2026-12-04 "관리자 어드민이 너무 별로… 메뉴도 없고 CMS·게시판 관리도 없고"
// 표: site_posts(소식) · site_coaches(코치) · site_banners(띠 배너·팝업) · site_videos(영상) · site_inquiries(상담 신청)
// 사진: Storage 'site-media'(공개 읽기, 관리자만 올리기)
// 저장하면 queueRebuild() → 몇 초 모았다가 site-rebuild(Vercel 배포 훅) → 1~2분 뒤 사이트에 반영

// 사이트 주소: 공개(도메인 연결) 전에는 테스트 주소. 공개하면 www.modu-music.com 으로 바꿈
export const SITE = 'https://modu-site-nu.vercel.app'
// 예전 글·코치 사진은 사이트 안 주소(/img/m/…) → 관리 화면에서 보여 줄 때 사이트 주소를 붙임
export const siteImg = (u: string) => (!u ? '' : /^https?:\/\//.test(u) ? u : SITE + (u.startsWith('/') ? u : '/' + u))

export const BOARDS: [string, string][] = [['news-01', 'MODA 소식'], ['news-02', '공연 소식'], ['news-03', '이모저모']]
export const BOARD_NAME = Object.fromEntries(BOARDS) as Record<string, string>
export const COACH_MAJORS = ['보컬', '피아노', '기타', '베이스', '드럼', '미디']

export const box = { padding: '10px 12px', border: '1px solid #d1d5db', fontSize: 15, fontFamily: 'inherit', borderRadius: 0, width: '100%', boxSizing: 'border-box' } as const
export const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' }) : '')
export const dayTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

// <input type="datetime-local"> ↔ ISO (이 컴퓨터 시각 기준 = 한국 시각)
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '')

// 유튜브 주소·번호에서 영상 번호만 (watch?v= · youtu.be/ · shorts/ · embed/ · 번호 그대로)
export function ytId(s: string) {
  const t = s.trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t
  const m = t.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/)
  return m ? m[1] : ''
}

// ── 사진 올리기: 가로 1600px까지 줄여 JPEG로 (투명한 작은 PNG·GIF는 그대로)
async function shrink(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file
  if (file.type === 'image/png' && file.size < 600_000) return file
  let bmp: ImageBitmap | null = null
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions) } catch { bmp = null }
  if (!bmp) return file
  const scale = Math.min(1, 1600 / bmp.width)
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bmp, 0, 0, w, h)
  const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.84))
  return out && out.size < file.size ? out : file
}
export async function uploadImage(file: File, folder: 'posts' | 'coaches' | 'banners'): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('JPG·PNG·WEBP·GIF 사진만 올릴 수 있어요')
  const blob = await shrink(file)
  if (blob.size > 10 * 1024 * 1024) throw new Error('사진이 너무 커요 (10MB까지)')
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/gif' ? 'gif' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const d = new Date()
  const path = `${folder}/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('site-media').upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (error) throw new Error(error.message)
  return supabase.storage.from('site-media').getPublicUrl(path).data.publicUrl
}

// ── 사이트 반영 (자동): 저장할 때마다 부르면 6초 모았다가 한 번만 배포
export type RebuildState = { state: 'idle' | 'waiting' | 'sending' | 'sent' | 'error'; at?: number; msg?: string }
let rb: RebuildState = { state: 'idle' }
const subs = new Set<(s: RebuildState) => void>()
const setRb = (s: RebuildState) => { rb = s; subs.forEach(f => f(s)) }
export function onRebuild(f: (s: RebuildState) => void) { subs.add(f); f(rb); return () => { subs.delete(f) } }
let timer: number | undefined
export function queueRebuild() {
  window.clearTimeout(timer)
  setRb({ state: 'waiting' })
  timer = window.setTimeout(() => { void runRebuild() }, 6000)
}
export async function runRebuild() {
  window.clearTimeout(timer)
  setRb({ state: 'sending' })
  const { error } = await supabase.functions.invoke('site-rebuild', { body: {} })
  if (error) {
    let code = ''
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? '' } catch { /* 무시 */ }
    setRb({ state: 'error', msg: code === 'no_hook' ? '사이트 반영 연결(배포 훅)이 아직 없어요' : '사이트 반영을 시작하지 못했어요. 잠시 뒤 [지금 반영하기]를 눌러 주세요' })
    return false
  }
  setRb({ state: 'sent', at: Date.now() })
  return true
}

// 사이트 글 본문 미리보기 — 사이트(build.mjs artText)와 같은 규칙: 빈 줄로 문단, 끝이 문장이 아닌 짧은 한 줄은 소제목
export function previewBlocks(t: string): { h?: string; p?: string[] }[] {
  return (t || '').split(/\n{2,}/).map(b => {
    const lines = b.split('\n').map(x => x.trim()).filter(Boolean)
    if (!lines.length) return null
    const one = lines.length === 1 ? lines[0] : ''
    if (one && one.length <= 48 && !/[.!?。~)」"”]$|(니다|어요|해요|세요|에요|죠)$/.test(one) && !/\d{2,4}-\d{3,4}-\d{4}/.test(one)) return { h: one }
    return { p: lines }
  }).filter(Boolean) as { h?: string; p?: string[] }[]
}
