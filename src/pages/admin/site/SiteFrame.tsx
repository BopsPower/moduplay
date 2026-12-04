import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Shell from '../../../components/Shell'
import { supabase } from '../../../lib/supabase'
import { SITE, onRebuild, runRebuild, type RebuildState } from '../../../lib/siteCms'

// 학원 사이트 관리 화면의 공통 틀: 왼쪽 메뉴(휴대폰은 위쪽 가로 메뉴) + 제목 줄 + 사이트 반영 상태
const MENU: [string, string, 'inq' | 'vid' | ''][] = [
  ['/admin/site', '대시보드', ''],
  ['/admin/inquiries', '상담 신청', 'inq'],
  ['/admin/site/posts', '소식 게시판', ''],
  ['/admin/site/coaches', '코치 프로필', ''],
  ['/admin/site-videos', '영상', 'vid'],
  ['/admin/site/banners', '띠 배너·팝업', ''],
]

export function RebuildNote() {
  const [s, setS] = useState<RebuildState>({ state: 'idle' })
  useEffect(() => onRebuild(setS), [])
  if (s.state === 'idle') return <span className="sa-rb">저장하면 1~2분 뒤 사이트에 반영돼요</span>
  if (s.state === 'waiting') return <span className="sa-rb on">잠시 뒤 사이트에 반영해요…</span>
  if (s.state === 'sending') return <span className="sa-rb on">사이트 반영을 시작하는 중…</span>
  if (s.state === 'sent') return <span className="sa-rb ok">사이트를 다시 만드는 중 · 1~2분 뒤 보여요</span>
  return <span className="sa-rb err">{s.msg}</span>
}

export default function SiteFrame({ title, desc, actions, children, wide }: { title?: string; desc?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  const loc = useLocation()
  const [n, setN] = useState({ inq: 0, vid: 0 })
  useEffect(() => {
    let alive = true
    Promise.all([
      supabase.from('site_inquiries').select('id', { count: 'exact', head: true }).eq('status', '새 신청'),
      supabase.from('site_videos').select('video_id', { count: 'exact', head: true }).eq('status', 'review'),
    ]).then(([a, b]) => { if (alive) setN({ inq: a.count ?? 0, vid: b.count ?? 0 }) })
    return () => { alive = false }
  }, [loc.pathname])
  const on = (h: string) => (h === '/admin/site' ? loc.pathname === h : loc.pathname === h || loc.pathname.startsWith(h + '/'))
  const [busy, setBusy] = useState(false)

  return (
    <Shell>
      <div className="sa">
        <aside className="sa-nav" aria-label="학원 사이트 관리 메뉴">
          <p className="sa-h">학원 사이트</p>
          <nav>
            {MENU.map(([h, t, k]) => (
              <Link key={h} to={h} className={on(h) ? 'on' : ''} aria-current={on(h) ? 'page' : undefined}>
                {t}{k && n[k] > 0 && <span className="sa-badge" aria-label={`${n[k]}건`}>{n[k]}</span>}
              </Link>
            ))}
          </nav>
          <div className="sa-foot">
            <a href={SITE} target="_blank" rel="noreferrer">사이트 보기 ↗</a>
            <button type="button" disabled={busy} onClick={async () => { setBusy(true); await runRebuild(); setBusy(false) }}>지금 반영하기</button>
          </div>
        </aside>
        <main className={'sa-main' + (wide ? ' wide' : '')}>
          {title && (
            <header className="sa-top">
              <div>
                <h1>{title}</h1>
                {desc && <p className="muted">{desc}</p>}
              </div>
              {actions && <div className="sa-acts">{actions}</div>}
            </header>
          )}
          <div className="sa-status"><RebuildNote /></div>
          {children}
        </main>
      </div>
    </Shell>
  )
}
