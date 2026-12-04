import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import { supabase } from '../../../lib/supabase'
import { BOARD_NAME, SITE, day, dayTime, siteThumb } from '../../../lib/siteCms'

type Inq = { id: number; created_at: string; name: string; grade: string; major: string; goal: string; campus: string }
type Post = { id: number; board: string; title: string; images: string[]; status: string; published_at: string }
type Banner = { id: number; kind: string; title: string; starts_at: string; ends_at: string; status: string }

// /admin/site — 학원 사이트 한눈에: 새 상담 신청 · 검토 대기 영상 · 최근 글 · 진행 중 배너
export default function SiteDashboard() {
  const [inq, setInq] = useState<Inq[] | null>(null)
  const [inqN, setInqN] = useState(0)
  const [vidN, setVidN] = useState(0)
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [postN, setPostN] = useState(0)
  const [coachN, setCoachN] = useState(0)
  const [banners, setBanners] = useState<Banner[] | null>(null)

  useEffect(() => {
    (async () => {
      const [a, b, c, d, e] = await Promise.all([
        supabase.from('site_inquiries').select('id,created_at,name,grade,major,goal,campus', { count: 'exact' }).eq('status', '새 신청').order('created_at', { ascending: false }).limit(5),
        supabase.from('site_videos').select('video_id', { count: 'exact', head: true }).eq('status', 'review'),
        supabase.from('site_posts').select('id,board,title,images,status,published_at', { count: 'exact' }).order('updated_at', { ascending: false }).limit(5),
        supabase.from('site_coaches').select('id', { count: 'exact', head: true }).eq('status', 'public'),
        supabase.from('site_banners').select('id,kind,title,starts_at,ends_at,status').gt('ends_at', new Date().toISOString()).order('starts_at'),
      ])
      setInq((a.data ?? []) as Inq[]); setInqN(a.count ?? 0)
      setVidN(b.count ?? 0)
      setPosts((c.data ?? []) as Post[]); setPostN(c.count ?? 0)
      setCoachN(d.count ?? 0)
      setBanners((e.data ?? []) as Banner[])
    })()
  }, [])
  const now = Date.now()

  return (
    <SiteFrame title="학원 사이트" desc="상담 신청, 소식, 코치, 영상, 배너를 여기서 관리해요."
      actions={<><Link className="btn primary" to="/admin/site/posts/new">새 글 쓰기</Link><a className="btn" href={SITE} target="_blank" rel="noreferrer">사이트 보기 ↗</a></>}>
      <div className="sa-stats">
        <Link to="/admin/inquiries" className={'sa-stat' + (inqN ? ' hot' : '')}><b>{inqN}</b><span>새 상담 신청</span></Link>
        <Link to="/admin/site-videos" className={'sa-stat' + (vidN ? ' hot' : '')}><b>{vidN}</b><span>검토 대기 영상</span></Link>
        <Link to="/admin/site/posts" className="sa-stat"><b>{postN}</b><span>소식 글</span></Link>
        <Link to="/admin/site/coaches" className="sa-stat"><b>{coachN}</b><span>공개 코치</span></Link>
      </div>

      <div className="sa-grid">
        <section className="card sa-box">
          <div className="sa-box-h"><h2>새 상담 신청</h2><Link to="/admin/inquiries">모두 보기 ›</Link></div>
          {inq === null ? <p className="muted">불러오는 중…</p> : !inq.length ? <p className="muted">처리할 새 신청이 없어요.</p> : (
            <ul className="sa-list">
              {inq.map(r => <li key={r.id}><Link to="/admin/inquiries"><b>{r.name}</b> <span className="muted">{r.grade} · {r.major} · {r.goal} · {r.campus}</span><small>{dayTime(r.created_at)}</small></Link></li>)}
            </ul>
          )}
        </section>

        <section className="card sa-box">
          <div className="sa-box-h"><h2>최근 고친 글</h2><Link to="/admin/site/posts">게시판 ›</Link></div>
          {posts === null ? <p className="muted">불러오는 중…</p> : (
            <ul className="sa-list">
              {posts.map(p => (
                <li key={p.id}><Link to={`/admin/site/posts/${p.id}`} className="sa-li-img">
                  <span className="th">{p.images[0] ? <img src={siteThumb(p.images[0])} alt="" loading="lazy" /> : null}</span>
                  <span><b>{p.title}</b><small>{BOARD_NAME[p.board]} · {day(p.published_at)}{p.status !== 'public' ? ` · ${p.status === 'hidden' ? '숨김' : '임시저장'}` : ''}</small></span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card sa-box">
          <div className="sa-box-h"><h2>띠 배너·팝업</h2><Link to="/admin/site/banners">관리 ›</Link></div>
          {banners === null ? <p className="muted">불러오는 중…</p> : !banners.length ? <p className="muted">진행 중이거나 예정된 배너가 없어요. 설명회·입시 결과 알림에 써 보세요.</p> : (
            <ul className="sa-list">
              {banners.map(b => {
                const live = b.status === 'on' && Date.parse(b.starts_at) <= now
                return <li key={b.id}><Link to="/admin/site/banners"><b>{b.title}</b> <span className={'pill' + (live ? ' on' : '')}>{b.status === 'off' ? '꺼짐' : live ? '보이는 중' : '예정'}</span><small>{b.kind === 'bar' ? '띠 배너' : '팝업'} · {dayTime(b.starts_at)} ~ {dayTime(b.ends_at)}</small></Link></li>
              })}
            </ul>
          )}
        </section>

        <section className="card sa-box">
          <div className="sa-box-h"><h2>바로 가기</h2></div>
          <div className="sa-quick">
            <Link className="btn" to="/admin/site/posts/new">새 글 쓰기</Link>
            <Link className="btn" to="/admin/site/coaches/new">코치 추가</Link>
            <Link className="btn" to="/admin/site/banners?new=1">배너 만들기</Link>
            <Link className="btn" to="/admin/site-videos">유튜브 영상 검토</Link>
          </div>
        </section>
      </div>
    </SiteFrame>
  )
}
