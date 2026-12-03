import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Shell from '../../components/Shell'
import { supabase } from '../../lib/supabase'

// 관리자만: 학원 사이트(www.modu-music.com) 상담 신청 (원장님 2026-12-04 "상담신청도 학원 DB에 + 관리자 화면")
// 표 site_inquiries — 방문자는 넣기만, 보기·고치기·지우기는 관리자(is_admin)만 (RLS)
// 동의 문구상 보유 1년: 1년 지난 신청은 새 신청이 들어올 때 DB가 지움
type Row = {
  id: number; created_at: string; name: string; grade: string; major: string; goal: string; campus: string
  tel: string; message: string | null; page: string | null; status: string; memo: string | null; handled_at: string | null
}
const STATUS = ['새 신청', '연락함', '상담 예약', '등록', '보류'] as const
const CAMPUS = ['전체', '홍대뮤지션센터', '광명뮤지션센터', '어디든 괜찮아요'] as const
const fmt = (s: string) => new Date(s).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' })
const box = { padding: '10px 12px', border: '1px solid #d1d5db', fontSize: 15, fontFamily: 'inherit' } as const
const csvCell = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"'

export default function AdminInquiries() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [st, setSt] = useState<string>('처리 전')
  const [campus, setCampus] = useState<string>('전체')
  const [q, setQ] = useState('')
  const [saving, setSaving] = useState<number | null>(null)

  const load = () => supabase.from('site_inquiries').select('*').order('created_at', { ascending: false }).limit(1000)
    .then(({ data, error }) => { if (error) setErr('불러오지 못했어요: ' + error.message); else setRows((data ?? []) as Row[]) })
  useEffect(() => { load() }, [])

  const list = useMemo(() => (rows ?? [])
    .filter(r => st === '전체' || (st === '처리 전' ? r.status === '새 신청' : r.status === st))
    .filter(r => campus === '전체' || r.campus === campus)
    .filter(r => !q.trim() || (r.name + r.tel + (r.message ?? '') + (r.memo ?? '')).includes(q.trim())), [rows, st, campus, q])

  const count = (s: string) => (rows ?? []).filter(r => r.status === s).length

  async function save(r: Row, patch: Partial<Row>) {
    setSaving(r.id)
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('site_inquiries').update({ ...patch, handled_by: u.user?.id ?? null, handled_at: new Date().toISOString() }).eq('id', r.id)
    setSaving(null)
    if (error) { alertLike('저장하지 못했어요: ' + error.message); return }
    setRows(rs => (rs ?? []).map(x => x.id === r.id ? { ...x, ...patch, handled_at: new Date().toISOString() } : x))
  }
  const [note, setNote] = useState('')
  const alertLike = (m: string) => { setNote(m); setTimeout(() => setNote(''), 4000) }

  function downloadCsv() {
    const head = ['신청 시각', '학생 이름', '학년', '희망 전공', '목적', '희망 캠퍼스', '연락처', '궁금한 점', '상태', '메모', '신청한 페이지']
    const body = list.map(r => [fmt(r.created_at), r.name, r.grade, r.major, r.goal, r.campus, r.tel, r.message, r.status, r.memo, r.page].map(csvCell).join(','))
    const blob = new Blob(['﻿' + [head.map(csvCell).join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `상담신청_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href)
  }

  return (
    <Shell>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 980 }}>
        <div>
          <p className="muted" style={{ margin: '0 0 4px', fontSize: 13 }}>관리자 화면 · 학원 사이트 신청서 · <Link to="/admin" style={{ color: 'var(--accent-deep)' }}>회원 관리 ›</Link> · <Link to="/admin/site-videos" style={{ color: 'var(--accent-deep)' }}>사이트 영상 ›</Link></p>
          <h1 style={{ margin: 0 }}>상담 신청</h1>
          <p className="muted" style={{ margin: '6px 0 0', fontSize: 13 }}>개인정보예요. 상담 연락 말고는 쓰지 말아 주세요. 1년이 지난 신청은 자동으로 지워져요.</p>
        </div>
        {err && <div className="card" style={{ padding: 14, color: '#b42318' }}>{err}</div>}
        {note && <div className="card" style={{ padding: 12 }}>{note}</div>}
        <div className="chips">
          {['처리 전', ...STATUS.filter(s => s !== '새 신청'), '전체'].map(s => (
            <button key={s} type="button" className={'chip' + (st === s ? ' on' : '')} onClick={() => setSt(s)}>
              {s}{s === '처리 전' ? ` ${count('새 신청')}` : s !== '전체' ? ` ${count(s)}` : ''}
            </button>
          ))}
        </div>
        <div className="chips sm">
          {CAMPUS.map(c => <button key={c} type="button" className={'chip' + (campus === c ? ' on' : '')} onClick={() => setCampus(c)}>{c}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input placeholder="이름·번호·내용으로 찾기" value={q} onChange={e => setQ(e.target.value)} style={{ ...box, flex: '1 1 220px' }} />
          <button type="button" className="btn" onClick={downloadCsv} disabled={!list.length}>지금 목록 CSV 내려받기</button>
        </div>
        {rows && !list.length && <div className="card" style={{ padding: 18 }} >이 조건의 신청이 없어요.</div>}
        {list.map(r => (
          <div key={r.id} className="card" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 8, borderLeft: r.status === '새 신청' ? '4px solid #f3791f' : undefined }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
              <b style={{ fontSize: 17 }}>{r.name} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>· {r.grade} · {r.major} · {r.goal}</span></b>
              <span className="muted" style={{ fontSize: 13 }}>{fmt(r.created_at)}</span>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 14 }}>
              <a href={'tel:' + r.tel.replace(/[^0-9]/g, '')} style={{ fontWeight: 700 }}>📞 {r.tel}</a>
              <span className="pill">{r.campus}</span>
              {r.page && <span className="muted" style={{ fontSize: 12 }}>신청 페이지 {r.page}</span>}
            </div>
            {/* 개인정보처리방침 제8조: 만 14세 미만은 첫 연락 때 보호자 동의 확인 (중2는 생일 전이면 만 13세) */}
            {['초등학생', '중1', '중2'].includes(r.grade) && (
              <p style={{ margin: 0, fontSize: 13, background: '#fff4c2', padding: '6px 10px', borderRadius: 8 }}>
                만 14세 미만이면 첫 연락 때 보호자 동의를 확인하고 메모에 남겨 주세요. 확인되지 않으면 이 신청을 지워 주세요.
              </p>
            )}
            {r.message && <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 14, background: 'var(--bg-soft, #f6f1ea)', padding: '8px 10px', borderRadius: 10 }}>{r.message}</p>}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {STATUS.map(s => (
                <button key={s} type="button" className={'pill' + (r.status === s ? ' acc' : '')} style={{ cursor: 'pointer', border: 'none', fontSize: 13, padding: '6px 10px', fontWeight: r.status === s ? 700 : 400 }} disabled={saving === r.id}
                  onClick={() => r.status !== s && save(r, { status: s })}>{s}</button>
              ))}
            </div>
            <textarea rows={2} style={box} defaultValue={r.memo ?? ''} placeholder="메모 (상담 내용, 다음 연락 날짜 등) — 칸을 벗어나면 저장"
              onBlur={e => { const v = e.target.value.trim() || null; if (v !== (r.memo ?? null)) save(r, { memo: v }) }} />
          </div>
        ))}
      </div>
    </Shell>
  )
}
