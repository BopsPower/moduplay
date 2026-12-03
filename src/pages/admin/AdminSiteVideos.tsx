import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Shell from '../../components/Shell'
import { supabase } from '../../lib/supabase'

// 관리자만: 학원 사이트 영상 (원장님 2026-12-04 "학원 공식 유튜브에서 자동으로 가져올 수 있게 어드민")
// 표 site_videos — 유튜브(@Modu_Music_youtube) 새 영상이 매일 새벽 '검토 대기'로 들어옴(youtube-sync)
// 여기서 분류·코치 지정·이름 가림 후 '공개' → [사이트에 반영하기](site-rebuild → Vercel 배포 훅) → 사이트 빌드가 공개 영상만 읽음
type Row = {
  video_id: string; yt_title: string; published_at: string | null; status: 'review' | 'public' | 'hidden'
  category: string | null; title: string | null; year: string | null; what: string | null; who: string | null
  coach_ids: string[]; sort: number | null; updated_at: string
}
type Coach = { id: string; name: string; majors: string[] }

const CATS: [string, string][] = [['success', '합격 영상'], ['performance', '코치 공연'], ['ensemble', '앙상블'], ['openmic', '오픈마이크·커버'], ['coach', '코치 영상(프로필에만)'], ['etc', '기타(사이트에 안 보임)']]
const CAT_NAME = Object.fromEntries(CATS) as Record<string, string>
const TABS: [Row['status'], string][] = [['review', '검토 대기'], ['public', '공개'], ['hidden', '숨김']]
const SITES = ['https://modu-site-nu.vercel.app', 'https://www.modu-music.com']
const box = { padding: '9px 11px', border: '1px solid #d1d5db', fontSize: 15, fontFamily: 'inherit', borderRadius: 8 } as const
const day = (s: string | null) => s ? new Date(s).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric' }) : ''
// 이름 가리기: 홍길동 → 홍○동, 홍길 → 홍○, 남궁민수 → 남○○수
const mask = (n: string) => n.trim().replace(/[가-힣]{2,4}/g, w => w.length === 2 ? w[0] + '○' : w[0] + '○'.repeat(w.length - 2) + w[w.length - 1])

function problem(r: Row): string {
  if (!r.category) return '분류를 골라 주세요'
  if (r.category === 'success') {
    if (!r.year || !r.what || !r.who) return '합격 영상은 연도·학교와 전공·이름을 모두 채워 주세요'
    if (!r.who.includes('○')) return '학생 이름을 ○로 가려 주세요 (예: 홍○동)'
  } else if (r.category !== 'coach' && r.category !== 'etc' && !r.title) return '사이트에 보일 제목을 적어 주세요'
  return ''
}

export default function AdminSiteVideos() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [coaches, setCoaches] = useState<Coach[]>([])
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [tab, setTab] = useState<Row['status']>('review')
  const [cat, setCat] = useState('전체')
  const [busy, setBusy] = useState('')
  const [edit, setEdit] = useState<Record<string, Partial<Row>>>({})
  const say = (m: string) => { setNote(m); setTimeout(() => setNote(''), 6000) }

  const load = () => supabase.from('site_videos').select('*').order('published_at', { ascending: false, nullsFirst: false }).order('sort', { ascending: true }).limit(2000)
    .then(({ data, error }) => { if (error) setErr('불러오지 못했어요: ' + error.message); else setRows((data ?? []) as Row[]) })
  useEffect(() => {
    load()
    ;(async () => {
      for (const s of SITES) {
        try { const r = await fetch(s + '/data/coaches.json'); if (r.ok) { const j = await r.json(); if (Array.isArray(j) && j.length) { setCoaches(j); return } } } catch { /* 다음 주소 */ }
      }
    })()
  }, [])

  const count = (s: Row['status']) => (rows ?? []).filter(r => r.status === s).length
  const list = useMemo(() => (rows ?? []).filter(r => r.status === tab).filter(r => cat === '전체' || (cat === '미분류' ? !r.category : r.category === cat)), [rows, tab, cat])
  const cur = (r: Row): Row => ({ ...r, ...(edit[r.video_id] || {}) } as Row)
  const change = (id: string, p: Partial<Row>) => setEdit(e => ({ ...e, [id]: { ...(e[id] || {}), ...p } }))

  async function save(r: Row, status?: Row['status']) {
    const v = cur(r)
    if (status === 'public') { const p = problem(v); if (p) { say(p); return } }
    setBusy(r.video_id)
    const patch = { category: v.category, title: v.title?.trim() || null, year: v.year?.trim() || null, what: v.what?.trim() || null, who: v.who?.trim() || null, coach_ids: v.coach_ids, ...(status ? { status } : {}) }
    const { error } = await supabase.from('site_videos').update(patch).eq('video_id', r.video_id)
    setBusy('')
    if (error) { say('저장하지 못했어요: ' + error.message); return }
    setRows(rs => (rs ?? []).map(x => x.video_id === r.video_id ? { ...x, ...patch } as Row : x))
    setEdit(e => { const n = { ...e }; delete n[r.video_id]; return n })
    say(status === 'public' ? '공개로 바꿨어요. [사이트에 반영하기]를 누르면 사이트에 보여요.' : status === 'hidden' ? '숨겼어요.' : status === 'review' ? '검토 대기로 돌렸어요.' : '저장했어요.')
  }

  async function sync() {
    setBusy('sync')
    const { data, error } = await supabase.functions.invoke('youtube-sync', { body: {} })
    setBusy('')
    if (error) { say('유튜브를 읽지 못했어요: ' + error.message); return }
    say(`유튜브 최근 영상 ${data?.fetched ?? 0}개 확인 · 새로 들어온 영상 ${data?.added ?? 0}개`)
    load()
  }
  async function rebuild() {
    setBusy('rebuild')
    const { error } = await supabase.functions.invoke('site-rebuild', { body: {} })
    setBusy('')
    if (error) {
      let code = ''
      try { code = (await (error as { context?: Response }).context?.json())?.error ?? '' } catch { /* */ }
      say(code === 'no_hook' ? '사이트 반영 주소(배포 훅)가 아직 설정되지 않았어요. 원장님이 한 번 설정해 주셔야 해요.' : '사이트 반영을 시작하지 못했어요: ' + (code || error.message))
      return
    }
    say('사이트를 다시 만들고 있어요. 1~2분 뒤 사이트에 보여요.')
  }

  return (
    <Shell>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 1000 }}>
        <div>
          <p className="muted" style={{ margin: '0 0 4px', fontSize: 13 }}>관리자 화면 · 학원 사이트 · <Link to="/admin" style={{ color: 'var(--accent-deep)' }}>회원 관리 ›</Link></p>
          <h1 style={{ margin: 0 }}>사이트 영상</h1>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>학원 유튜브에 올린 영상이 매일 새벽 '검토 대기'로 들어와요. 분류와 코치를 고르고, 학생 이름은 ○로 가린 뒤 공개해 주세요. 공개·숨김을 바꾼 뒤 [사이트에 반영하기]를 눌러야 사이트에 보여요.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={sync} disabled={!!busy}>{busy === 'sync' ? '가져오는 중…' : '유튜브에서 새 영상 가져오기'}</button>
          <button type="button" className="btn primary" onClick={rebuild} disabled={!!busy}>{busy === 'rebuild' ? '요청 중…' : '사이트에 반영하기'}</button>
        </div>
        {err && <div className="card" style={{ padding: 14, color: '#b42318' }}>{err}</div>}
        {note && <div className="card" style={{ padding: 12 }}>{note}</div>}
        <div className="chips">
          {TABS.map(([k, n]) => <button key={k} type="button" className={'chip' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{n} {count(k)}</button>)}
        </div>
        <div className="chips sm">
          {['전체', ...CATS.map(c => c[0]), '미분류'].map(c => <button key={c} type="button" className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{CAT_NAME[c] ?? c}</button>)}
        </div>
        {rows && !list.length && <div className="card" style={{ padding: 18 }}>{tab === 'review' ? '검토할 새 영상이 없어요.' : '이 조건의 영상이 없어요.'}</div>}
        {list.map(r0 => {
          const r = cur(r0)
          const inTitle = coaches.filter(c => c.name.length >= 2 && r.yt_title.includes(c.name) && !r.coach_ids.includes(c.id))
          return (
            <div key={r.video_id} className="card sv-card">
              <a href={'https://www.youtube.com/watch?v=' + r.video_id} target="_blank" rel="noopener" style={{ display: 'block' }}>
                <img src={`https://i.ytimg.com/vi/${r.video_id}/mqdefault.jpg`} alt="" style={{ width: '100%', borderRadius: 10, aspectRatio: '16/9', objectFit: 'cover' }} />
              </a>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                <div style={{ fontSize: 13 }} className="muted">유튜브 제목 · {day(r.published_at)}</div>
                <b style={{ fontSize: 15, wordBreak: 'keep-all' }}>{r.yt_title || '(제목 없음)'}</b>
                <select value={r.category ?? ''} style={box} onChange={e => change(r.video_id, { category: e.target.value || null })}>
                  <option value="">분류 고르기</option>
                  {CATS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                </select>
                {r.category === 'success' ? (
                  <div className="sv-succ">
                    <input style={box} placeholder="연도" value={r.year ?? ''} onChange={e => change(r.video_id, { year: e.target.value })} />
                    <input style={box} placeholder="학교·전공 (예: 서울예대 보컬)" value={r.what ?? ''} onChange={e => change(r.video_id, { what: e.target.value })} />
                    <div style={{ display: 'flex', gap: 4 }}>
                      <input style={{ ...box, minWidth: 0, flex: 1 }} placeholder="이름 (홍○동)" value={r.who ?? ''} onChange={e => change(r.video_id, { who: e.target.value })} />
                      <button type="button" className="btn sm" title="가운데 글자를 ○로" onClick={() => change(r.video_id, { who: mask(r.who ?? '') })}>가리기</button>
                    </div>
                  </div>
                ) : r.category && r.category !== 'coach' && r.category !== 'etc' ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input style={{ ...box, flex: 1, minWidth: 0 }} placeholder="사이트에 보일 제목 (학생 이름은 ○로)" value={r.title ?? ''} onChange={e => change(r.video_id, { title: e.target.value })} />
                    <button type="button" className="btn sm" onClick={() => change(r.video_id, { title: r.yt_title.replace(/\[[^\]]*\]|#\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 200) })}>유튜브 제목 쓰기</button>
                  </div>
                ) : null}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="muted" style={{ fontSize: 13 }}>코치</span>
                  {r.coach_ids.map(id => { const c = coaches.find(x => x.id === id); return <button key={id} type="button" className="pill acc" style={{ border: 'none', cursor: 'pointer', fontSize: 13 }} onClick={() => change(r.video_id, { coach_ids: r.coach_ids.filter(x => x !== id) })}>{c?.name ?? id} ✕</button> })}
                  {inTitle.map(c => <button key={c.id} type="button" className="pill" style={{ border: '1px dashed #f3791f', cursor: 'pointer', fontSize: 13 }} onClick={() => change(r.video_id, { coach_ids: [...r.coach_ids, c.id] })}>+ {c.name} (제목에 있음)</button>)}
                  <select value="" style={{ ...box, padding: '6px 8px', fontSize: 14 }} onChange={e => e.target.value && change(r.video_id, { coach_ids: [...r.coach_ids, e.target.value] })}>
                    <option value="">코치 더하기</option>
                    {coaches.filter(c => !r.coach_ids.includes(c.id)).map(c => <option key={c.id} value={c.id}>{c.name} · {c.majors.join('·')}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {r.status !== 'public' && <button type="button" className="btn primary sm" disabled={busy === r.video_id} onClick={() => save(r0, 'public')}>공개하기</button>}
                  <button type="button" className="btn sm" disabled={busy === r.video_id || !edit[r.video_id]} onClick={() => save(r0)}>저장</button>
                  {r.status !== 'hidden' && <button type="button" className="btn sm" disabled={busy === r.video_id} onClick={() => save(r0, 'hidden')}>숨기기</button>}
                  {r.status !== 'review' && <button type="button" className="btn sm" disabled={busy === r.video_id} onClick={() => save(r0, 'review')}>검토 대기로</button>}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </Shell>
  )
}
