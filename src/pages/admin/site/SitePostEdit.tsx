import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import ImagePicker from './ImagePicker'
import { supabase } from '../../../lib/supabase'
import { ask, say } from '../../../lib/dialog'
import { BOARDS, BOARD_NAME, SITE, box, fromLocalInput, previewBlocks, queueRebuild, siteImg, toLocalInput, ytId } from '../../../lib/siteCms'

type Post = { id?: number; board: string; title: string; body: string; images: string[]; youtube: string[]; notice: boolean; status: 'public' | 'hidden' | 'draft'; published_at: string }
const empty = (b: string): Post => ({ board: b, title: '', body: '', images: [], youtube: [], notice: false, status: 'public', published_at: new Date().toISOString() })

// /admin/site/posts/new · /admin/site/posts/:id — 소식 글 쓰기·고치기
export default function SitePostEdit() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const [p, setP] = useState<Post | null>(isNew ? empty(sp.get('b') && BOARD_NAME[sp.get('b')!] ? sp.get('b')! : 'news-01') : null)
  const [was, setWas] = useState<Post['status'] | null>(null)
  const [yt, setYt] = useState('')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [tab, setTab] = useState<'write' | 'preview'>('write')

  useEffect(() => {
    if (isNew) return
    supabase.from('site_posts').select('id,board,title,body,images,youtube,notice,status,published_at').eq('id', Number(id)).maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) { say('글을 찾지 못했어요.'); nav('/admin/site/posts'); return }
        setP(data as Post); setWas((data as Post).status); setYt(((data as Post).youtube || []).join('\n'))
      })
  }, [id, isNew, nav])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const up = (o: Partial<Post>) => { setP(x => x ? { ...x, ...o } : x); setDirty(true) }
  const ids = useMemo(() => yt.split(/\s+/).map(ytId).filter(Boolean), [yt])
  const bad = yt.split(/\s+/).filter(s => s.trim() && !ytId(s))

  async function save(next?: Post['status']) {
    if (!p) return
    const row = { ...p, status: next ?? p.status, title: p.title.trim(), youtube: [...new Set(ids)] }
    if (!row.title) return say('제목을 적어 주세요.')
    if (bad.length) return say('유튜브 주소를 확인해 주세요: ' + bad[0])
    setSaving(true)
    const payload = { board: row.board, title: row.title, body: row.body, images: row.images, youtube: row.youtube, notice: row.notice, status: row.status, published_at: row.published_at }
    const res = isNew
      ? await supabase.from('site_posts').insert(payload).select('id').single()
      : await supabase.from('site_posts').update(payload).eq('id', p.id!).select('id').single()
    setSaving(false)
    if (res.error) return say('저장하지 못했어요: ' + res.error.message)
    setDirty(false)
    if (row.status === 'public' || was === 'public') queueRebuild() // 사이트에 보이는 글이 바뀔 때만 다시 만듦
    setWas(row.status); setP({ ...row, id: res.data.id })
    if (isNew) nav(`/admin/site/posts/${res.data.id}`, { replace: true })
  }
  async function remove() {
    if (!p?.id) return
    if (!(await ask(`'${p.title}' 글을 지울까요? 지우면 되돌릴 수 없어요. 잠시 내리기만 하려면 '숨김'으로 저장하세요.`, '지우기', '취소'))) return
    const { error } = await supabase.from('site_posts').delete().eq('id', p.id)
    if (error) return say('지우지 못했어요: ' + error.message)
    if (was === 'public') queueRebuild()
    setDirty(false); nav('/admin/site/posts')
  }

  if (!p) return <SiteFrame title="소식 글"><p className="muted">불러오는 중…</p></SiteFrame>
  const live = !isNew && was === 'public'

  return (
    <SiteFrame title={isNew ? '새 글 쓰기' : '글 고치기'} wide
      desc={<><Link to="/admin/site/posts">‹ 소식 게시판</Link>{live && <> · <a href={`${SITE}/${p.board}/${p.id}`} target="_blank" rel="noreferrer">사이트에서 보기 ↗</a></>}</>}
      actions={<>
        {!isNew && <button type="button" className="btn ghost" onClick={remove}>지우기</button>}
        <button type="button" className="btn" disabled={saving} onClick={() => save('draft')}>임시저장</button>
        <button type="button" className="btn primary" disabled={saving} onClick={() => save('public')}>{saving ? '저장하는 중…' : live ? '저장' : '공개로 저장'}</button>
      </>}>
      <div className="pe">
        <div className="pe-main">
          <label className="field"><span>제목</span>
            <input value={p.title} onChange={e => up({ title: e.target.value })} maxLength={200} placeholder="예: 2026 겨울 정기공연 안내" style={{ fontSize: 18, fontWeight: 700 }} />
          </label>
          <div className="pe-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'write'} className={tab === 'write' ? 'on' : ''} onClick={() => setTab('write')}>본문 쓰기</button>
            <button type="button" role="tab" aria-selected={tab === 'preview'} className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>미리보기</button>
          </div>
          {tab === 'write' ? (
            <>
              <textarea className="pe-body" value={p.body} onChange={e => up({ body: e.target.value })} rows={18} placeholder={'빈 줄로 문단을 나눠요.\n\n짧은 한 줄만 따로 쓰면 소제목이 돼요\n\n문단은 이렇게 이어서 씁니다. 줄바꿈은 그대로 보여요.'} />
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>빈 줄 = 문단 나누기 · 마침표 없이 짧은 한 줄 = 소제목 · 학생 이름은 ○로 가려 주세요 (예: 홍○동)</p>
            </>
          ) : (
            <article className="pe-preview">
              <h1>{p.title || '(제목)'}</h1>
              {previewBlocks(p.body).map((b, i) => b.h ? <h2 key={i}>{b.h}</h2> : <p key={i}>{b.p!.map((l, k) => <span key={k}>{l}{k < b.p!.length - 1 && <br />}</span>)}</p>)}
              {p.images.map((u, i) => <img key={i} src={siteImg(u)} alt="" />)}
              {ids.map(v => <img key={v} src={`https://i.ytimg.com/vi/${v}/hqdefault.jpg`} alt="유튜브 영상" />)}
            </article>
          )}
          <div className="field"><span>사진 <small className="muted">첫 장이 목록 썸네일·공유 사진이 돼요</small></span>
            <ImagePicker value={p.images} onChange={v => up({ images: v })} folder="posts" />
          </div>
          <label className="field"><span>유튜브 영상 <small className="muted">주소를 한 줄에 하나씩</small></span>
            <textarea value={yt} onChange={e => { setYt(e.target.value); setDirty(true) }} rows={3} placeholder="https://www.youtube.com/watch?v=…" style={box} />
            {bad.length > 0 && <small style={{ color: '#b42318' }}>알아볼 수 없는 주소: {bad.join(', ')}</small>}
            {ids.length > 0 && <div className="pe-yts">{ids.map(v => <img key={v} src={`https://i.ytimg.com/vi/${v}/mqdefault.jpg`} alt={`영상 ${v}`} />)}</div>}
          </label>
        </div>
        <aside className="pe-side card">
          <label className="field"><span>게시판</span>
            <select value={p.board} onChange={e => up({ board: e.target.value })}>{BOARDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </label>
          <label className="field"><span>게시일</span>
            <input type="datetime-local" value={toLocalInput(p.published_at)} onChange={e => e.target.value && up({ published_at: fromLocalInput(e.target.value) })} />
          </label>
          <label className="pe-check"><input type="checkbox" checked={p.notice} onChange={e => up({ notice: e.target.checked })} /> 공지로 맨 위에 고정</label>
          <div className="field"><span>상태</span>
            <div className="chips sm">
              {([['public', '공개'], ['draft', '임시저장'], ['hidden', '숨김']] as const).map(([k, n]) => (
                <button key={k} type="button" className={'chip' + (p.status === k ? ' on' : '')} onClick={() => up({ status: k })}>{n}</button>
              ))}
            </div>
            <small className="muted">{p.status === 'public' ? '저장하면 1~2분 뒤 사이트에 보여요.' : p.status === 'draft' ? '사이트에는 안 보여요. 다 쓰면 공개로 저장하세요.' : '사이트에서 내려요. 지우지는 않아요.'}</small>
          </div>
          <button type="button" className="btn primary" disabled={saving} onClick={() => save()} style={{ width: '100%' }}>{saving ? '저장하는 중…' : '저장'}</button>
          {dirty && <small className="muted">저장하지 않은 내용이 있어요.</small>}
        </aside>
      </div>
    </SiteFrame>
  )
}
