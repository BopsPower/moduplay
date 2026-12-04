import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import ImagePicker from './ImagePicker'
import { supabase } from '../../../lib/supabase'
import { ask, say } from '../../../lib/dialog'
import { COACH_MAJORS, box, queueRebuild } from '../../../lib/siteCms'

type C = { id?: string; name: string; en: string; majors: string[]; tag: string; creds: string[]; photos: string[]; featured: number | null; sort: number; status: 'public' | 'hidden' }

// /admin/site/coaches/new · /admin/site/coaches/:id — 사이트 코치 소개 고치기
export default function SiteCoachEdit() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const nav = useNavigate()
  const [c, setC] = useState<C | null>(isNew ? { name: '', en: '', majors: [], tag: '', creds: [], photos: [], featured: null, sort: 10000, status: 'public' } : null)
  const [creds, setCreds] = useState('')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (isNew) {
      supabase.from('site_coaches').select('sort').order('sort', { ascending: false }).limit(1).then(({ data }) => setC(x => x ? { ...x, sort: ((data?.[0]?.sort as number) ?? 0) + 10 } : x))
      return
    }
    supabase.from('site_coaches').select('*').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error || !data) { say('코치를 찾지 못했어요.'); nav('/admin/site/coaches'); return }
      setC(data as C); setCreds(((data as C).creds || []).join('\n'))
    })
  }, [id, isNew, nav])
  const up = (o: Partial<C>) => { setC(x => x ? { ...x, ...o } : x); setDirty(true) }

  async function save() {
    if (!c) return
    if (!c.name.trim()) return say('이름을 적어 주세요.')
    if (!c.majors.length) return say('전공을 하나 이상 골라 주세요.')
    setSaving(true)
    const row = { name: c.name.trim(), en: c.en.trim().toUpperCase(), majors: c.majors, tag: c.tag.trim(), creds: creds.split('\n').map(s => s.trim()).filter(Boolean), photos: c.photos, featured: c.featured, sort: c.sort, status: c.status }
    const res = isNew ? await supabase.from('site_coaches').insert(row).select('id').single() : await supabase.from('site_coaches').update(row).eq('id', c.id!).select('id').single()
    setSaving(false)
    if (res.error) return say('저장하지 못했어요: ' + res.error.message)
    setDirty(false); queueRebuild()
    if (isNew) nav(`/admin/site/coaches/${res.data.id}`, { replace: true })
    else setC({ ...c, ...row })
  }
  async function remove() {
    if (!c?.id) return
    if (!(await ask(`${c.name} 코치를 사이트에서 지울까요? 되돌릴 수 없어요. 잠시 내리기만 하려면 '숨김'으로 저장하세요.`, '지우기', '취소'))) return
    const { error } = await supabase.from('site_coaches').delete().eq('id', c.id)
    if (error) return say('지우지 못했어요: ' + error.message)
    queueRebuild(); nav('/admin/site/coaches')
  }

  if (!c) return <SiteFrame title="코치 프로필"><p className="muted">불러오는 중…</p></SiteFrame>
  return (
    <SiteFrame title={isNew ? '코치 추가' : `${c.name} 코치`} wide desc={<Link to="/admin/site/coaches">‹ 코치 프로필</Link>}
      actions={<>
        {!isNew && <button type="button" className="btn ghost" onClick={remove}>지우기</button>}
        <button type="button" className="btn primary" disabled={saving} onClick={save}>{saving ? '저장하는 중…' : '저장'}</button>
      </>}>
      <div className="pe">
        <div className="pe-main">
          <div className="field"><span>사진 <small className="muted">첫 장이 카드 사진 (세로 4:5가 잘 맞아요)</small></span>
            <ImagePicker value={c.photos} onChange={v => up({ photos: v })} folder="coaches" max={6} hint="세로 사진이 카드에 잘 맞아요. 첫 장이 대표 사진이에요." />
          </div>
          <div className="pe-2">
            <label className="field"><span>이름</span><input value={c.name} onChange={e => up({ name: e.target.value })} maxLength={40} placeholder="홍길동" /></label>
            <label className="field"><span>영문 이름</span><input value={c.en} onChange={e => up({ en: e.target.value })} maxLength={60} placeholder="HONG GIL DONG" /></label>
          </div>
          <div className="field"><span>전공</span>
            <div className="chips sm">
              {COACH_MAJORS.map(m => <button key={m} type="button" className={'chip' + (c.majors.includes(m) ? ' on' : '')} aria-pressed={c.majors.includes(m)}
                onClick={() => up({ majors: c.majors.includes(m) ? c.majors.filter(x => x !== m) : [...c.majors, m] })}>{m === '미디' ? '미디·작곡' : m}</button>)}
            </div>
          </div>
          <label className="field"><span>한 줄 소개 <small className="muted">카드에 크게 보이는 문장</small></span>
            <input value={c.tag} onChange={e => up({ tag: e.target.value })} maxLength={120} placeholder="예: 무대 위 표현을 함께 만드는 보컬 코치" />
          </label>
          <label className="field"><span>경력 <small className="muted">한 줄에 하나씩, 중요한 것부터</small></span>
            <textarea value={creds} onChange={e => { setCreds(e.target.value); setDirty(true) }} rows={9} style={box} placeholder={'버클리음대 학사\n○○○ 앨범 세션'} />
          </label>
        </div>
        <aside className="pe-side card">
          <div className="field"><span>상태</span>
            <div className="chips sm">
              {([['public', '공개'], ['hidden', '숨김']] as const).map(([k, n]) => <button key={k} type="button" className={'chip' + (c.status === k ? ' on' : '')} onClick={() => up({ status: k })}>{n}</button>)}
            </div>
          </div>
          <label className="field"><span>홈 대표 코치 <small className="muted">홈 첫 화면에 보일 순서 (비우면 홈에 안 나옴)</small></span>
            <input type="number" min={1} max={99} value={c.featured ?? ''} onChange={e => up({ featured: e.target.value ? Math.max(1, Math.min(99, Number(e.target.value))) : null })} placeholder="예: 3" />
          </label>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>목록 순서는 코치 프로필 목록에서 ← → 로 바꿔요. 코치 영상은 '영상' 메뉴에서 코치를 연결하면 프로필에 함께 보여요.</p>
          <button type="button" className="btn primary" disabled={saving} onClick={save} style={{ width: '100%' }}>{saving ? '저장하는 중…' : '저장'}</button>
          {dirty && <small className="muted">저장하지 않은 내용이 있어요.</small>}
        </aside>
      </div>
    </SiteFrame>
  )
}
