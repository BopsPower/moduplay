import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import { supabase } from '../../../lib/supabase'
import { BOARDS, BOARD_NAME, box, day, siteThumb } from '../../../lib/siteCms'

type Row = { id: number; board: string; title: string; images: string[]; youtube: string[]; notice: boolean; status: 'public' | 'hidden' | 'draft'; published_at: string; updated_at: string }
const ST: [Row['status'] | 'all', string][] = [['all', '전체'], ['public', '공개'], ['draft', '임시저장'], ['hidden', '숨김']]
const ST_NAME: Record<string, string> = { public: '공개', draft: '임시저장', hidden: '숨김' }
const PAGE = 30

// /admin/site/posts — 소식 게시판 (MODA 소식 · 공연 소식 · 이모저모) 목록
export default function SitePosts() {
  const [sp, setSp] = useSearchParams()
  const board = sp.get('b') || 'all'
  const st = (sp.get('s') || 'all') as Row['status'] | 'all'
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => {
    supabase.from('site_posts').select('id,board,title,images,youtube,notice,status,published_at,updated_at')
      .order('notice', { ascending: false }).order('published_at', { ascending: false }).limit(2000)
      .then(({ data, error }) => { if (error) setErr('글을 불러오지 못했어요: ' + error.message); setRows((data ?? []) as Row[]) })
  }, [])
  useEffect(() => setShown(PAGE), [board, st, q])

  const list = useMemo(() => (rows ?? []).filter(r =>
    (board === 'all' || r.board === board) && (st === 'all' || r.status === st) && (!q.trim() || r.title.toLowerCase().includes(q.trim().toLowerCase()))), [rows, board, st, q])
  const nb = (b: string) => (rows ?? []).filter(r => b === 'all' || r.board === b).length
  const ns = (s: string) => (rows ?? []).filter(r => (board === 'all' || r.board === board) && (s === 'all' || r.status === s)).length
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v === 'all') n.delete(k); else n.set(k, v); setSp(n, { replace: true }) }

  return (
    <SiteFrame title="소식 게시판" desc="사이트의 MODA 소식 · 공연 소식 · 이모저모 글이에요. 공개로 저장하면 1~2분 뒤 사이트에 보여요."
      actions={<Link className="btn primary" to={`/admin/site/posts/new${board !== 'all' ? `?b=${board}` : ''}`}>새 글 쓰기</Link>}>
      {err && <div className="card" style={{ padding: 14, color: '#b42318' }}>{err}</div>}
      <div className="chips">
        {[['all', '전체'] as [string, string], ...BOARDS].map(([k, n]) => (
          <button key={k} type="button" className={'chip' + (board === k ? ' on' : '')} onClick={() => set('b', k)}>{n} {rows ? nb(k) : ''}</button>
        ))}
      </div>
      <div className="sa-filter">
        <div className="chips sm">
          {ST.map(([k, n]) => <button key={k} type="button" className={'chip' + (st === k ? ' on' : '')} onClick={() => set('s', k)}>{n} {rows ? ns(k) : ''}</button>)}
        </div>
        <input type="search" placeholder="제목으로 찾기" value={q} onChange={e => setQ(e.target.value)} style={{ ...box, maxWidth: 260 }} aria-label="제목으로 찾기" />
      </div>

      {rows === null ? <p className="muted">불러오는 중…</p> : !list.length ? (
        <div className="card" style={{ padding: 24, textAlign: 'center' }}>
          <p style={{ margin: '0 0 12px' }}>이 조건의 글이 없어요.</p>
          <Link className="btn primary" to="/admin/site/posts/new">새 글 쓰기</Link>
        </div>
      ) : (
        <div className="card sa-table">
          {list.slice(0, shown).map(r => (
            <Link key={r.id} to={`/admin/site/posts/${r.id}`} className="sa-row">
              <span className="th">{r.images[0] ? <img src={siteThumb(r.images[0])} alt="" loading="lazy" /> : r.youtube[0] ? <img src={`https://i.ytimg.com/vi/${r.youtube[0]}/mqdefault.jpg`} alt="" loading="lazy" /> : null}</span>
              <span className="tx">
                <b>{r.notice && <span className="pill" style={{ marginRight: 6, background: 'var(--accent-soft)', color: 'var(--accent-deep)' }}>공지</span>}{r.title}</b>
                <small>{BOARD_NAME[r.board]} · {day(r.published_at)} · 사진 {r.images.length}{r.youtube.length ? ` · 영상 ${r.youtube.length}` : ''}</small>
              </span>
              <span className={'pill' + (r.status === 'public' ? ' on' : '')}>{ST_NAME[r.status]}</span>
            </Link>
          ))}
        </div>
      )}
      {list.length > shown && <button type="button" className="btn" onClick={() => setShown(s => s + PAGE)}>더 보기 ({list.length - shown}개 더)</button>}
    </SiteFrame>
  )
}
