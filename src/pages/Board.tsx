import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Shell from '../components/Shell'
import MaterialRow, { KindBadge } from '../components/MaterialRow'
import { supabase, type Score } from '../lib/supabase'
import { BRAND } from '../lib/brand'
import { matches } from '../lib/search'
import { useAuth } from '../lib/auth'
import { kindOf, listable, publicDesc, publicTags, uploaderLabel } from '../lib/materials'
import { useRecommends } from '../lib/recommends'
import { lastView } from '../lib/view'
import { CoachMajorsPicker, useMyCoachMajors } from '../components/CoachMajors'
import EnsembleCards, { groupEnsemble } from '../components/EnsembleCards'
import ToTop from '../components/ToTop'
import { ensNo } from '../lib/ensemble'
import { loadVisibleScores } from '../lib/visibleScores'

// 예전 화면(관리)에서 쓰는 분류 아이콘
const CAT_STYLE: Record<string, { bg: string; fg: string }> = {
  과제곡: { bg: 'var(--accent)', fg: '#fff' },
  연습곡: { bg: '#212121', fg: '#fff' },
  교재: { bg: '#fff1e6', fg: '#c45d0f' },
  기타: { bg: '#eeeeee', fg: '#555' },
}
export function CatIcon({ cat }: { cat?: string | null }) {
  const c = cat && CAT_STYLE[cat] ? cat : '기타'
  const { bg, fg } = CAT_STYLE[c]
  const path: Record<string, ReactElement> = {
    과제곡: <><rect x="6" y="4" width="12" height="17" rx="1.5" /><path d="M9 4h6v3H9z" /><path d="M9 13l2 2 4-4" /></>,
    연습곡: <><path d="M10 18V6l9-2v12" /><circle cx="7.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" /></>,
    교재: <><path d="M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1z" /><path d="M21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1z" /></>,
    기타: <><path d="M6 3h9l4 4v14H6z" /><path d="M9 11h7M9 14h7M9 17h5" /></>,
  }
  return (
    <span className="cat-ic" style={{ background: bg, color: fg }} title={c} aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{path[c]}</svg>
    </span>
  )
}

export function Staff() {
  return (
    <svg width="200" height="60" viewBox="0 0 200 60" aria-hidden="true">
      <g stroke="#9e9e9e" strokeWidth="1">{[12, 20, 28, 36, 44].map(y => <line key={y} x1="10" x2="190" y1={y} y2={y} />)}</g>
      <g fill="#424242"><ellipse cx="55" cy="32" rx="4" ry="3" /><ellipse cx="85" cy="28" rx="4" ry="3" /><ellipse cx="115" cy="24" rx="4" ry="3" /><ellipse cx="145" cy="20" rx="4" ry="3" /></g>
    </svg>
  )
}

// 원장님 요청(2026-11-03): 중요한 순서 PDF 교재 → 앙상블 → 카피 악보, 나머지, ⭐ 코치 추천은 맨 뒤
// 정리표·가이드 녹음은 칸에서 뺌 (그 종류 자료는 '전체'에는 그대로 보임)
// (순서·숨김은 BRAND.kinds / BRAND.hiddenKinds 한 곳에서 정함 — 자료 올리기와 같게)
const KINDS = ['전체', ...BRAND.kinds.filter(k => !BRAND.hiddenKinds.includes(k))]

// 원장님 요청(2026-11-06): 자료실에 들어오면 '내 악기' 자료가 먼저, 종류는 PDF 교재 → 카피 악보 → 리드시트(곡 악보)
// ("학원에서 학생들은 보통 pdf와 카피악보, 리드시트를 많이 사용")
// - '전체'로 볼 때: 이 세 가지는 칸마다 몇 개씩 크게, 나머지 종류는 아래 '그 밖의 자료' 단추로
// - 같은 종류 안에서는 내 전공 → (싱어송라이터의 보컬 같은) 이어진 전공 → 공통 → 다른 전공, 그다음 새로 올린 순
// - 📌 필수 자료는 목록 맨 위로 끌어올리지 않고 따로: PC는 오른쪽 칸, 휴대폰·태블릿은 접힌 칸 (홈 맨 위에도 그대로 있음)
const MAIN_KINDS = ['교재', '곡 악보'] // 2026-12-05 카피 악보와 곡 악보를 '악보' 하나로
const KIND_ORDER = [...MAIN_KINDS, ...BRAND.kinds.filter(k => !MAIN_KINDS.includes(k))]
const kindRank = (k: string) => { const i = KIND_ORDER.indexOf(k); return i < 0 ? KIND_ORDER.length : i }
const SEC_N: Record<string, number> = { 교재: 9, '곡 악보': 12 } // '전체'에서 칸마다 먼저 보이는 개수
const SEC_TITLE: Record<string, string> = { '곡 악보': '🎼 악보' }

// 📌 필수 자료 목록 (오른쪽 칸 · 접힌 칸 같이 씀)
function PinList({ pins }: { pins: Score[] }) {
  return (
    <ul className="pin-list">
      {pins.map(s => <li key={s.id}><Link to={`/score/${s.id}`}><KindBadge s={s} /><span>{s.title}</span></Link></li>)}
    </ul>
  )
}

export default function Board() {
  const { isTeacher, isAdmin, student } = useAuth()
  const [sp, setSp] = useSearchParams()
  const [scores, setScores] = useState<Score[]>([])
  const [loading, setLoading] = useState(true)
  const kind = sp.get('kind') || '전체'
  const area = sp.get('area') || '전체'
  // 기본: 내 전공 + 공통 (학생은 내 전공, 코치는 담당 전공). '전체'를 고르면 major=all
  const studentMajor = (student as { major?: string | null } | null)?.major ?? student?.class_name ?? null
  const coachView0 = isTeacher && lastView() !== 'student'
  const coachMajors = useMyCoachMajors() ?? []
  const [pickOpen, setPickOpen] = useState(false)
  const myMajors0 = (coachView0 ? coachMajors : (studentMajor && (BRAND.majors as readonly string[]).includes(studentMajor) ? [studentMajor] : [])) as string[]
  const myMajors = [...new Set(myMajors0.flatMap(m => [m, ...(BRAND.relatedMajors[m] ?? [])]))]
  const rawMajor = sp.get('major')
  const major = rawMajor === 'all' ? '전체' : rawMajor || (myMajors.length ? '내 전공' : '전체')
  const level = sp.get('level') || '전체'
  const who = sp.get('who') || '전체' // 코치 · 학생
  const recOnly = sp.get('rec') === '1'
  const [moreOpen, setMoreOpen] = useState(false)
  const moreN = [area, major, level, who].filter(v => v !== '전체').length
  const recs = useRecommends()
  const [q, setQ] = useState(sp.get('q') || '')
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v === '전체' || !v) n.delete(k); else n.set(k, v); setSp(n, { replace: true }) }

  useEffect(() => {
    // 지난번 목록을 먼저 보여 주고 새 목록으로 바꿈 (악보 1.4만 개 가까이 · 2026-12-05)
    let live = true
    loadVisibleScores(rows => { if (live) { setScores(rows); setLoading(false) } })
      .then(({ data }) => { if (live && data.length) setScores(data); if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  // 코치 화면에서는 '코치끼리만' 자료도 자료실에 같이 보임 (이름 옆에 '코치끼리만' 표시). 학생 화면으로 볼 때는 빠짐
  const coachView = isTeacher && lastView() !== 'student'
  const base = useMemo(() => scores.filter(s => listable(s, isTeacher) && (s.visibility !== 'coaches' || coachView)), [scores, isTeacher, coachView])
  const inMajor = (s: Score) => major === '전체' || (major === '내 전공' ? (!s.major || myMajors.includes(s.major)) : major === '공통' ? !s.major : s.major === major)
  // 내 악기 먼저: 0 내 전공 · 1 이어진 전공 · 2 공통 · 3 다른 전공 (전공이 없으면 모두 같음)
  const majorRank = (m?: string | null) => !myMajors.length ? 0 : m && myMajors0.includes(m) ? 0 : m && myMajors.includes(m) ? 1 : !m ? 2 : 3
  const shown = useMemo(() => base
    .filter(inMajor)
    // 앙상블 MR(곡마다 여러 파일)은 '전체'에서 빼고 🎸 앙상블 칸에서 곡 카드로
    .filter(s => kind === '전체' ? kindOf(s) !== '앙상블' : kind === '앙상블' ? kindOf(s) === '앙상블' || ensNo(s.tags) != null : kindOf(s) === kind)
    .filter(s => area === '전체' || (s.areas ?? []).includes(area))
    .filter(s => level === '전체' || s.level === level)
    .filter(s => !recOnly || !!recs?.get(s.id)?.length)
    .filter(s => who === '전체' || (who === '학생' ? s.uploader_role === 'student' : s.uploader_role !== 'student'))
    .filter(s => matches(q, s.title, s.composer, s.artist, s.song, publicDesc(s.description), s.major, kindOf(s), BRAND.kindLabel[kindOf(s)] ?? '', publicTags(s.tags).join(' '), (s.areas ?? []).join(' '), uploaderLabel(s)))
    // 종류 순서(PDF 교재 → 카피 → 리드시트 → …) → 내 악기 먼저. 같으면 불러온 순서(새로 올린 순) 그대로
    .sort((x, y) => kindRank(kindOf(x)) - kindRank(kindOf(y)) || majorRank(x.major) - majorRank(y.major)),
  [base, kind, area, major, level, who, q, recOnly, recs, myMajors.join(), myMajors0.join()])
  // 종류별 칸 ('전체'로 볼 때, 찾는 말이 없을 때)
  const sections = kind === '전체' && !q.trim()
  const groups = useMemo(() => {
    const m = new Map<string, Score[]>()
    for (const s of shown) { const k = kindOf(s); const l = m.get(k); if (l) l.push(s); else m.set(k, [s]) }
    return [...m.entries()]
  }, [shown])
  const mainGroups = groups.filter(([k]) => MAIN_KINDS.includes(k))
  const otherGroups = groups.filter(([k]) => !MAIN_KINDS.includes(k))
  const pins = useMemo(() => base.filter(s => s.pinned_at && inMajor(s)).sort((x, y) => (y.pinned_at ?? '').localeCompare(x.pinned_at ?? '')),
    [base, major, myMajors.join()])
  // [모두 보기] → 그 종류 칸. 휴대폰 '뒤로'로도 돌아오게 기록을 하나 남기고, 돌아오면 보던 자리로 (원장님 2026-11-06 "모두보기 하고 뒤로 갈 수 있는 버튼이 없어. 모바일에서")
  const loc = useLocation(), navigate = useNavigate()
  const backY = useRef<number | null>(null)
  const openKind = (k: string) => {
    backY.current = window.scrollY
    const n = new URLSearchParams(sp); n.set('kind', k)
    setSp(n, { state: { fromSecs: true } }); window.scrollTo({ top: 0 })
  }
  const goBack = () => { if ((loc.state as { fromSecs?: boolean } | null)?.fromSecs) navigate(-1); else set('kind', '전체') }
  useEffect(() => {
    if (kind !== '전체' || backY.current == null) return
    const y = backY.current; backY.current = null
    requestAnimationFrame(() => window.scrollTo({ top: y }))
  }, [kind])
  const kindTitle = (k: string) => SEC_TITLE[k] ?? BRAND.kindLabel[k] ?? k

  return (
    <Shell>
      <div className="page-head">
        <div>
          <p className="muted" style={{ margin: '0 0 4px', fontSize: 14 }}>코치님과 학생들이 나누는 연습 자료</p>
          <h1 className="title">자료실</h1>
        </div>
        <Link to="/upload" className="btn primary hide-m">＋ 자료 올리기</Link>
      </div>

      <div className="board-bar">
      <div className="bb-row">
        <label className="search-box">
          <span className="sr-only">자료 찾기</span>
          <input type="search" value={q} onChange={e => { setQ(e.target.value); set('q', e.target.value) }} placeholder="뮤지션·곡·태그로 찾기 (예: Wes, 셔플, 초성도 돼요)" />
        </label>
        <Link to="/upload" className="btn primary bb-up" aria-label="자료 올리기">＋</Link>
      </div>

      <div className="filters">
        <div className="chips kinds">
          {KINDS.map(k => <button key={k} type="button" className={'chip' + (kind === k ? ' on' : '')} onClick={() => set('kind', k)}>{BRAND.kindLabel[k] ?? k}</button>)}
          <button type="button" className={'chip' + (recOnly ? ' on' : '')} onClick={() => set('rec', recOnly ? '' : '1')} title="코치가 골라서 추천한 곡만">⭐ 코치 추천{(() => { const n = recs ? [...recs.keys()].filter(id => base.some(b => b.id === id)).length : 0; return n ? ` ${n}` : '' })()}</button>
        </div>
        <div className="bb-row2">
          <button type="button" className={'more-f-btn' + (moreOpen ? ' on' : '')} aria-expanded={moreOpen} onClick={() => setMoreOpen(o => !o)}>
            전공·영역·단계로 거르기{moreN ? ` (${moreN})` : ''} <span aria-hidden="true">{moreOpen ? '▴' : '▾'}</span>
          </button>
          {!loading && coachView0 && !coachMajors.length && <button type="button" className="linkish" style={{ fontSize: 13 }} onClick={() => setPickOpen(true)}>🎓 내 전공 고르기</button>}
          {pickOpen && <CoachMajorsPicker initial={coachMajors} onClose={() => setPickOpen(false)} />}
          {!loading && <span className="muted bb-n">{major === '내 전공' && <button type="button" className="linkish" style={{ marginRight: 6 }} onClick={() => set('major', 'all')} title="모든 전공 보기">{myMajors.join('·')}+공통 · 전체 보기</button>}{kind === '앙상블' ? `${groupEnsemble(shown).length}곡` : `${shown.length}개`}</span>}
        </div>
        <div className={'more-f' + (moreOpen ? ' open' : '')}>
        <div className="chips sm">
          <span className="lab">영역</span>
          {['전체', ...BRAND.areas].map(a => <button key={a} type="button" title={BRAND.areaHelp[a]} className={'chip sm' + (area === a ? ' pick' : '')} onClick={() => set('area', a)}>{a}</button>)}
        </div>
        <div className="chips sm">
          <span className="lab">전공</span>
          {[...(myMajors.length ? ['내 전공'] : []), '전체', ...BRAND.majors, '공통'].map(m => <button key={m} type="button" className={'chip sm' + (major === m ? ' pick' : '')} onClick={() => set('major', m === '전체' ? 'all' : m === '내 전공' ? '' : m)}>{m === '내 전공' ? `내 전공+공통 (${myMajors.join('·')})` : m}</button>)}
        </div>
        <div className="chips sm">
          <span className="lab">단계</span>
          {['전체', ...BRAND.levels].map(l => <button key={l} type="button" className={'chip sm' + (level === l ? ' pick' : '')} onClick={() => set('level', l)}>{l}</button>)}
          <span className="lab" style={{ marginLeft: 12 }}>올린 사람</span>
          {['전체', '코치', '학생'].map(w => <button key={w} type="button" className={'chip sm' + (who === w ? ' pick' : '')} onClick={() => set('who', w)}>{w}</button>)}
        </div>
        </div>
      </div>
      </div>

      {loading ? <div className="loading">자료를 불러오는 중…</div> : (
        <>
        <div className={'board-body' + (pins.length ? ' has-pins' : '')}>
        <div className="board-main">
          {kind !== '전체' && (
            <div className="kind-back">
              <button type="button" className="kb-btn" onClick={goBack}>‹ 자료실 처음으로</button>
              <span className="kb-t">{kindTitle(kind)}</span>
            </div>
          )}
          {pins.length > 0 && (
            <details className="pin-fold">
              <summary>📌 필수 자료 {pins.length}개 <small>홈 맨 위에도 있어요</small></summary>
              <PinList pins={pins} />
            </details>
          )}
          <p className="muted bb-n-desk" style={{ margin: 0, fontSize: 13 }}>{kind === '앙상블' ? `${groupEnsemble(shown).length}곡` : `${shown.length}개`}</p>
          {kind === '앙상블' ? <EnsembleCards songs={groupEnsemble(shown)} major={coachView0 ? myMajors[0] : studentMajor} /> : sections ? (
            <>
              {mainGroups.map(([k, list]) => {
                const n = SEC_N[k] ?? 6
                return (
                  <section key={k} className="sec board-sec">
                    <div className="sec-h"><h2>{kindTitle(k)} <span className="n">{list.length}개</span></h2></div>
                    <div className="mat-list">{list.slice(0, n).map(s => <MaterialRow key={s.id} s={s} showScope={isTeacher} />)}</div>
                    {list.length > n && <button type="button" className="sec-more" onClick={() => openKind(k)}>{kindTitle(k)} {list.length}개 모두 보기 ›</button>}
                  </section>
                )
              })}
              {otherGroups.length > 0 && (
                <section className="sec board-sec">
                  <div className="sec-h"><h2>그 밖의 자료</h2></div>
                  <div className="other-kinds">
                    {otherGroups.map(([k, list]) => <button key={k} type="button" className="ok-btn" onClick={() => openKind(k)}><span>{BRAND.kindLabel[k] ?? k}</span><b>{list.length}개 ›</b></button>)}
                  </div>
                </section>
              )}
            </>
          ) : (
          <div className="mat-list">
            {shown.map(s => <MaterialRow key={s.id} s={s} showScope={isTeacher} />)}
          </div>
          )}
          {kind !== '전체' && shown.length > 6 && <div className="kind-back bottom"><button type="button" className="kb-btn" onClick={goBack}>‹ 자료실 처음으로</button></div>}
          {shown.length === 0 && kind !== '앙상블' && (
            <section className="card" style={{ padding: 20 }}>
              <p style={{ margin: 0, fontWeight: 700 }}>조건에 맞는 자료가 아직 없어요.</p>
              <p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>
                내가 딴 카피나 연습한 릭이 있다면 먼저 올려 보세요. 필요한 자료는 <Link to="/#requests" style={{ color: 'var(--accent-deep)' }}>홈의 자료 요청</Link>에 남길 수 있어요.
              </p>
            </section>
          )}
        </div>
        {pins.length > 0 && (
          <aside className="pin-aside card" aria-label="필수 자료">
            <h2>📌 필수 자료</h2>
            <p className="muted">코치진이 꼭 보라고 고른 자료예요{isAdmin ? ' · 순서는 홈에서 바꿔요' : ''}</p>
            <PinList pins={pins} />
          </aside>
        )}
        </div>
        </>
      )}

      <section className="card ms-note">
        <p><b>더 많은 연습 도구</b><br />코치진이 고른 <Link to="/apps" style={{ color: 'var(--accent-deep)' }}>추천 앱</Link>, 유튜브 영상이나 내 음원을 느리게·구간 반복하는 <Link to="/player" style={{ color: 'var(--accent-deep)' }}>연습 플레이어</Link>, 편곡할 때 쓰는 <Link to="/guide/musescore" style={{ color: 'var(--accent-deep)' }}>뮤즈스코어 사용법</Link>도 있어요.</p>
      </section>
      <ToTop />
    </Shell>
  )
}
