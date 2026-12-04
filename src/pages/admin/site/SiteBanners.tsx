import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import SiteFrame from './SiteFrame'
import ImagePicker from './ImagePicker'
import { supabase } from '../../../lib/supabase'
import { ask, say } from '../../../lib/dialog'
import { box, dayTime, fromLocalInput, queueRebuild, siteImg, toLocalInput } from '../../../lib/siteCms'

type B = { id?: number; kind: 'bar' | 'popup'; title: string; body: string; link_url: string; link_label: string; image_url: string; starts_at: string; ends_at: string; status: 'on' | 'off' }
const fresh = (): B => {
  const s = new Date(); s.setSeconds(0, 0)
  const e = new Date(s); e.setDate(e.getDate() + 7); e.setHours(23, 59, 0, 0)
  return { kind: 'bar', title: '', body: '', link_url: '', link_label: '', image_url: '', starts_at: s.toISOString(), ends_at: e.toISOString(), status: 'on' }
}
const phase = (b: B, now: number) => b.status === 'off' ? '꺼짐' : now < Date.parse(b.starts_at) ? '예정' : now < Date.parse(b.ends_at) ? '보이는 중' : '끝남'

// /admin/site/banners — 띠 배너(맨 위 한 줄) · 팝업(첫 화면 창). 시작·종료 필수, 한 번에 하나씩만 보임
export default function SiteBanners() {
  const [sp, setSp] = useSearchParams()
  const [rows, setRows] = useState<B[] | null>(null)
  const [ed, setEd] = useState<B | null>(sp.get('new') ? fresh() : null)
  const [saving, setSaving] = useState(false)
  const load = () => supabase.from('site_banners').select('*').order('ends_at', { ascending: false }).then(({ data, error }) => { if (error) say('불러오지 못했어요: ' + error.message); setRows((data ?? []) as B[]) })
  useEffect(() => { void load() }, [])
  const now = Date.now()
  const up = (o: Partial<B>) => setEd(x => x ? { ...x, ...o } : x)

  async function save() {
    if (!ed) return
    if (!ed.title.trim()) return say('제목을 적어 주세요.')
    if (!(Date.parse(ed.ends_at) > Date.parse(ed.starts_at))) return say('끝나는 때가 시작보다 뒤여야 해요.')
    if (ed.link_url && !/^(https?:\/\/|\/)/.test(ed.link_url.trim())) return say('링크는 https:// 로 시작하는 주소나 /contact 같은 사이트 안 주소로 적어 주세요.')
    const clash = (rows ?? []).filter(r => r.id !== ed.id && r.kind === ed.kind && r.status === 'on' && Date.parse(r.starts_at) < Date.parse(ed.ends_at) && Date.parse(ed.starts_at) < Date.parse(r.ends_at))
    if (ed.status === 'on' && clash.length && !(await ask(`같은 기간에 켜진 ${ed.kind === 'bar' ? '띠 배너' : '팝업'}가 있어요 ('${clash[0].title}'). 한 번에 하나만 보여서 먼저 시작한 것이 보여요. 그래도 저장할까요?`, '저장', '취소'))) return
    setSaving(true)
    const row = { kind: ed.kind, title: ed.title.trim(), body: ed.body.trim(), link_url: ed.link_url.trim(), link_label: ed.link_label.trim(), image_url: ed.kind === 'popup' ? ed.image_url : '', starts_at: ed.starts_at, ends_at: ed.ends_at, status: ed.status }
    const res = ed.id ? await supabase.from('site_banners').update(row).eq('id', ed.id) : await supabase.from('site_banners').insert(row)
    setSaving(false)
    if (res.error) return say('저장하지 못했어요: ' + res.error.message)
    queueRebuild(); setEd(null); setSp({}, { replace: true }); void load()
  }
  async function remove(b: B) {
    if (!(await ask(`'${b.title}' 배너를 지울까요? 되돌릴 수 없어요. 내리기만 하려면 '꺼짐'으로 저장하세요.`, '지우기', '취소'))) return
    const { error } = await supabase.from('site_banners').delete().eq('id', b.id!)
    if (error) return say('지우지 못했어요: ' + error.message)
    queueRebuild(); setEd(null); void load()
  }

  return (
    <SiteFrame title="띠 배너·팝업" desc="설명회·입시 결과·이벤트를 알릴 때 써요. 종료일이 지나면 저절로 사라져요. 한 번에 하나씩, 많아도 둘을 넘기지 마세요."
      actions={!ed && <button type="button" className="btn primary" onClick={() => setEd(fresh())}>새 배너 만들기</button>}>
      {ed && (
        <section className="card bn-ed">
          <h2>{ed.id ? '배너 고치기' : '새 배너'}</h2>
          <div className="field"><span>종류</span>
            <div className="chips sm">
              <button type="button" className={'chip' + (ed.kind === 'bar' ? ' on' : '')} onClick={() => up({ kind: 'bar' })}>띠 배너 (맨 위 한 줄)</button>
              <button type="button" className={'chip' + (ed.kind === 'popup' ? ' on' : '')} onClick={() => up({ kind: 'popup' })}>팝업 (첫 화면 창)</button>
            </div>
          </div>
          <label className="field"><span>제목 <small className="muted">{ed.kind === 'bar' ? '한 줄에 보여요. 짧게' : '팝업 맨 위 큰 글씨'}</small></span>
            <input value={ed.title} onChange={e => up({ title: e.target.value })} maxLength={120} placeholder="예: 2027 입시설명회 12월 20일(토) 오후 2시" />
          </label>
          <label className="field"><span>내용 <small className="muted">(선택)</small></span>
            <textarea value={ed.body} onChange={e => up({ body: e.target.value })} rows={ed.kind === 'bar' ? 2 : 4} maxLength={600} style={box} placeholder={ed.kind === 'bar' ? '예: 홍대뮤지션센터 · 선착순 30명' : '예: 2027 입시 일정과 레이팅별 목표 학교를 안내합니다.'} />
          </label>
          <div className="pe-2">
            <label className="field"><span>링크 주소 <small className="muted">(선택)</small></span><input value={ed.link_url} onChange={e => up({ link_url: e.target.value })} placeholder="/contact 또는 https://…" /></label>
            <label className="field"><span>링크 글자</span><input value={ed.link_label} onChange={e => up({ link_label: e.target.value })} maxLength={30} placeholder="자세히 보기" /></label>
          </div>
          {ed.kind === 'popup' && (
            <div className="field"><span>팝업 사진 <small className="muted">(선택) 글자를 사진에 넣지 말고 위 제목·내용에 써 주세요</small></span>
              <ImagePicker value={ed.image_url ? [ed.image_url] : []} onChange={v => up({ image_url: v[0] ?? '' })} folder="banners" max={1} hint="가로 사진 한 장. 휴대폰에서도 잘 보이게 작게 줄여서 올려요." />
            </div>
          )}
          <div className="pe-2">
            <label className="field"><span>시작</span><input type="datetime-local" value={toLocalInput(ed.starts_at)} onChange={e => e.target.value && up({ starts_at: fromLocalInput(e.target.value) })} required /></label>
            <label className="field"><span>끝 <small className="muted">(꼭 정해 주세요)</small></span><input type="datetime-local" value={toLocalInput(ed.ends_at)} onChange={e => e.target.value && up({ ends_at: fromLocalInput(e.target.value) })} required /></label>
          </div>
          <div className="field"><span>상태</span>
            <div className="chips sm">
              <button type="button" className={'chip' + (ed.status === 'on' ? ' on' : '')} onClick={() => up({ status: 'on' })}>켜짐</button>
              <button type="button" className={'chip' + (ed.status === 'off' ? ' on' : '')} onClick={() => up({ status: 'off' })}>꺼짐</button>
            </div>
          </div>
          <div className="bn-prev" aria-label="미리보기">
            {ed.kind === 'bar'
              ? <div className="bn-bar"><b>{ed.title || '제목'}</b>{ed.body && <span> {ed.body}</span>}{ed.link_url && <u> {ed.link_label || '자세히 보기'}</u>}</div>
              : <div className="bn-pop">{ed.image_url && <img src={siteImg(ed.image_url)} alt="" />}<b>{ed.title || '제목'}</b>{ed.body && <p>{ed.body}</p>}{ed.link_url && <span className="btn primary">{ed.link_label || '자세히 보기'}</span>}<small>오늘 하루 보지 않기 · 닫기</small></div>}
          </div>
          <div className="bn-acts">
            {ed.id && <button type="button" className="btn ghost" onClick={() => remove(ed)}>지우기</button>}
            <button type="button" className="btn" onClick={() => { setEd(null); setSp({}, { replace: true }) }}>취소</button>
            <button type="button" className="btn primary" disabled={saving} onClick={save}>{saving ? '저장하는 중…' : '저장'}</button>
          </div>
        </section>
      )}

      {rows === null ? <p className="muted">불러오는 중…</p> : !rows.length ? (
        !ed && <div className="card" style={{ padding: 24, textAlign: 'center' }}><p style={{ margin: '0 0 12px' }}>아직 만든 배너가 없어요.</p><button type="button" className="btn primary" onClick={() => setEd(fresh())}>새 배너 만들기</button></div>
      ) : (
        <div className="card sa-table">
          {rows.map(b => {
            const ph = phase(b, now)
            return (
              <button key={b.id} type="button" className="sa-row" onClick={() => setEd({ ...b })}>
                <span className="th bn-k">{b.kind === 'bar' ? '띠' : '팝업'}</span>
                <span className="tx"><b>{b.title}</b><small>{dayTime(b.starts_at)} ~ {dayTime(b.ends_at)}{b.link_url ? ` · ${b.link_url}` : ''}</small></span>
                <span className={'pill' + (ph === '보이는 중' ? ' on' : '')}>{ph}</span>
              </button>
            )
          })}
        </div>
      )}
    </SiteFrame>
  )
}
