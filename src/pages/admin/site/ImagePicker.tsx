import { useRef, useState } from 'react'
import { siteImg, siteThumb, uploadImage } from '../../../lib/siteCms'

// 사진 여러 장: 올리기(여러 장 한 번에·끌어다 놓기) · 순서 바꾸기 · 대표로 · 빼기. 첫 장이 대표 사진
export default function ImagePicker({ value, onChange, folder, max = 40, hint }: {
  value: string[]; onChange: (v: string[]) => void; folder: 'posts' | 'coaches' | 'banners'; max?: number; hint?: string
}) {
  const inp = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [over, setOver] = useState(false)

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter(f => f.type.startsWith('image/')).slice(0, Math.max(0, max - value.length))
    if (!list.length) return
    setErr('')
    const out = [...value]
    for (let i = 0; i < list.length; i++) {
      setBusy(`사진 올리는 중… ${i + 1}/${list.length}`)
      try { out.push(await uploadImage(list[i], folder)); onChange([...out]) } catch (e) { setErr(`${list[i].name}: ${(e as Error).message}`) }
    }
    setBusy('')
  }
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= value.length) return; const v = [...value]; [v[i], v[j]] = [v[j], v[i]]; onChange(v) }
  const first = (i: number) => { const v = [...value]; const [x] = v.splice(i, 1); onChange([x, ...v]) }
  const drop = (i: number) => onChange(value.filter((_, k) => k !== i))

  return (
    <div className={'ip' + (over ? ' over' : '')}
      onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
      onDrop={e => { e.preventDefault(); setOver(false); void add(e.dataTransfer.files) }}>
      {value.length > 0 && (
        <ul className="ip-grid">
          {value.map((u, i) => (
            <li key={u + i} className={i === 0 ? 'main' : ''}>
              <img src={siteThumb(u)} alt={`사진 ${i + 1}`} loading="lazy" onError={e => { const t = e.currentTarget; if (t.src !== siteImg(u)) t.src = siteImg(u) }} />
              {i === 0 && <span className="ip-tag">대표</span>}
              <div className="ip-acts">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="앞으로">←</button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label="뒤로">→</button>
                {i > 0 && <button type="button" onClick={() => first(i)}>대표로</button>}
                <button type="button" onClick={() => drop(i)} aria-label="이 사진 빼기">빼기</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="ip-add">
        <button type="button" className="btn" onClick={() => inp.current?.click()} disabled={!!busy || value.length >= max}>{busy || '사진 올리기'}</button>
        <span className="muted">{hint ?? '여러 장을 한 번에 고르거나 여기로 끌어다 놓으세요. 가로 1600px로 줄여서 올려요.'}</span>
        <input ref={inp} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple={max > 1} hidden onChange={e => { if (e.target.files) void add(e.target.files); e.target.value = '' }} />
      </div>
      {err && <p style={{ color: '#b42318', margin: '6px 0 0', fontSize: 13 }}>{err}</p>}
    </div>
  )
}
