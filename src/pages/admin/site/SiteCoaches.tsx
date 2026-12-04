import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import { supabase } from '../../../lib/supabase'
import { say } from '../../../lib/dialog'
import { COACH_MAJORS, box, queueRebuild, siteThumb } from '../../../lib/siteCms'

type C = { id: string; name: string; en: string; majors: string[]; tag: string; creds: string[]; photos: string[]; featured: number | null; sort: number; status: 'public' | 'hidden' }

// /admin/site/coaches — 사이트에 보이는 코치 소개 (모두플레이 코치 계정과는 별개)
export default function SiteCoaches() {
  const [rows, setRows] = useState<C[] | null>(null)
  const [mj, setMj] = useState('전체')
  const [st, setSt] = useState<'all' | 'public' | 'hidden' | 'home'>('all')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => supabase.from('site_coaches').select('*').order('sort').order('name').then(({ data, error }) => { if (error) say('불러오지 못했어요: ' + error.message); setRows((data ?? []) as C[]) })
  useEffect(() => { void load() }, [])

  // 보이는 순서 = 사이트 순서. '홈 대표 코치'를 고르면 홈에 나오는 순서(featured)대로, 나머지는 코치 페이지 순서(sort)대로
  const home = st === 'home'
  const list = useMemo(() => {
    const l = (rows ?? []).filter(c =>
      (mj === '전체' || c.majors.includes(mj)) && (st === 'all' || (st === 'home' ? c.featured != null : c.status === st)) &&
      (!q.trim() || (c.name + c.en + c.tag).toLowerCase().includes(q.trim().toLowerCase())))
    return home ? [...l].sort((a, b) => (a.featured ?? 99) - (b.featured ?? 99) || a.sort - b.sort) : l
  }, [rows, mj, st, q, home])
  const filtered = mj !== '전체' || (st !== 'all' && !home) || !!q.trim()

  // 순서 바꾸기: 보이는 목록에서 바로 옆 코치와 자리를 바꿈 (홈 대표 화면에서는 홈 순서를, 그 밖에는 코치 페이지 순서를)
  async function move(c: C, d: number) {
    if (!rows) return
    const i = list.indexOf(c), o = list[i + d]
    if (!o) return
    setBusy(true)
    const key = home ? 'featured' : 'sort'
    const cv = (home ? c.featured : c.sort) ?? 0, ov = (home ? o.featured : o.sort) ?? 0
    const a = cv === ov ? ov + d : ov
    const r1 = await supabase.from('site_coaches').update({ [key]: a }).eq('id', c.id)
    const r2 = await supabase.from('site_coaches').update({ [key]: cv }).eq('id', o.id)
    setBusy(false)
    if (r1.error || r2.error) return say('순서를 바꾸지 못했어요.')
    queueRebuild(); void load()
  }

  return (
    <SiteFrame title="코치 프로필" desc="사이트의 뮤지션코치 페이지·전공 안내·홈에 보이는 코치예요. 사진을 누르면 고칠 수 있어요."
      actions={<Link className="btn primary" to="/admin/site/coaches/new">코치 추가</Link>}>
      <div className="chips">
        {['전체', ...COACH_MAJORS].map(m => <button key={m} type="button" className={'chip' + (mj === m ? ' on' : '')} onClick={() => setMj(m)}>{m === '미디' ? '미디·작곡' : m} {rows ? rows.filter(c => m === '전체' || c.majors.includes(m)).length : ''}</button>)}
      </div>
      <div className="sa-filter">
        <div className="chips sm">
          {([['all', '전체'], ['public', '공개'], ['hidden', '숨김'], ['home', '홈 대표 코치']] as const).map(([k, n]) => <button key={k} type="button" className={'chip' + (st === k ? ' on' : '')} onClick={() => setSt(k)}>{n}</button>)}
        </div>
        <input type="search" placeholder="이름·소개로 찾기" value={q} onChange={e => setQ(e.target.value)} style={{ ...box, maxWidth: 240 }} aria-label="코치 찾기" />
      </div>
      <p className="sa-hint">{home
        ? <>지금 보이는 순서가 <b>홈 첫 화면 '뮤지션 코치' 칸</b>의 순서예요. ← → 로 바꿔요. 홈에서 빼려면 코치를 눌러 '홈 대표 코치' 칸을 비워요.</>
        : <>지금 보이는 순서가 <b>코치 페이지</b>(기악·보컬·미디작곡)의 순서예요. ← → 로 바꿔요. 홈 첫 화면 순서는 '홈 대표 코치'를 눌러 바꿔요.{filtered && ' 거른 목록에서는 바로 옆 코치와 자리를 바꿔요.'}</>}</p>
      {rows === null ? <p className="muted">불러오는 중…</p> : (
        <ul className="cc-grid">
          {list.map((c, i) => (
            <li key={c.id} className={c.status === 'hidden' ? 'off' : ''}>
              <Link to={`/admin/site/coaches/${c.id}`} className="cc-card">
                <span className="ph">{c.photos[0] ? <img src={siteThumb(c.photos[0])} alt="" loading="lazy" /> : <span className="mono">{c.name.slice(-2)}</span>}</span>
                <span className="tx">
                  <small>{c.majors.map(m => m === '미디' ? '미디·작곡' : m).join(' · ')}</small>
                  <b>{c.name}</b>
                  <span className="pills">
                    {c.featured != null && (() => {
                      const rank = list.filter(x => x.featured != null && x.status === 'public').indexOf(c) + 1 // 홈에는 공개 코치만 나옴
                      const label = c.status === 'hidden' ? '홈 대표(숨김이라 안 나옴)' : home ? `홈 ${rank}번째` : '홈 대표'
                      return <span className="pill" title={c.status === 'hidden' ? '숨김이라 홈에도 안 나와요' : `홈 첫 화면 '뮤지션 코치' 칸에 나와요`} style={{ background: 'var(--accent-soft)', color: 'var(--accent-deep)' }}>{label}</span>
                    })()}
                    {c.status === 'hidden' && <span className="pill">숨김</span>}
                  </span>
                </span>
              </Link>
              <div className="cc-ord">
                <button type="button" disabled={busy || i === 0} onClick={() => move(c, -1)} aria-label={`${c.name} 앞으로`}>←</button>
                <button type="button" disabled={busy || i === list.length - 1} onClick={() => move(c, 1)} aria-label={`${c.name} 뒤로`}>→</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SiteFrame>
  )
}
