import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { copyText } from '../lib/copy'
import { fmtWatch, useTools } from '../lib/tools'
import { usePracticeActive } from '../lib/practice'
import TempoLadder from '../components/TempoLadder'
import { KindBadge } from '../components/MaterialRow'
import Comments from '../components/Comments'
import SentNote from '../components/SentNote'
import PartFamily from '../components/PartFamily'
import MarkLayer from '../components/MarkLayer'
import MarkBar, { MarkEntry, MarkFab } from '../components/MarkBar'
import { MarksProvider } from '../lib/marks'
import { useAuth } from '../lib/auth'
import { markMission } from '../components/StartMissions'
import { supabase, type Score } from '../lib/supabase'
import { BRAND } from '../lib/brand'
import { SamplePlayer, type Track } from '../lib/sampler'
import SoundPanel from '../components/SoundPanel'
import { fmtMB, ZIP_AUDIO, zipShortName } from '../lib/zipBundle'
import { coachLabel, dateLabel, isAudioFile, isPdfFile, isZipFile, musicianOf, myBookmarks, publicDesc, publicTags, setBookmark, soundsliceUrl, uploaderLabel, VIS_LABEL } from '../lib/materials'
import { lastView } from '../lib/view'
import { recommendLabel, setRecommend, useRecommends } from '../lib/recommends'
import { ReportButton } from '../components/ScoreReport'
import MusicLoader from '../components/MusicLoader'
import EnsembleSwitch from '../components/EnsembleSwitch'
import LoopBox from '../components/LoopBox'
import { ask, say } from '../lib/dialog'
import PrintPages from '../components/PrintPages'
import { useScrollPeek } from '../lib/useScrollPeek'
import { useWakeLock } from '../lib/wakeLock'

const PdfPages = lazy(() => import('../components/PdfPages')) // PDF 볼 때만 불러옴
const FocusReader = lazy(() => import('../components/FocusReader')) // 악보만 크게 보기
const YouTubePlayer = lazy(() => import('../components/YouTubePlayer')) // 유튜브 영상 (앱 안에서 재생)

// 변환 서버가 만든 마디 데이터 (좌표는 페이지 비율 0~1, t는 시작 시각(초) — 반복 시 여러 개)
type Measure = { i: number; page: number; x: number; y: number; w: number; h: number; t: number[] }
type Measures = { pages: { w: number; h: number }[]; measures: Measure[] }
type Loop = { a: number; b: number } | null // 마디 번호(0부터)

const STEP = 4 // "4마디씩" 이동 단위
// 휴대폰·아이패드(1100px 이하): 재생·빠르기 도구를 접어 두고 아래 재생 막대로 (CSS 태블릿 구간과 같은 폭)
const TOUCH_MQ = '(max-width: 1100px)'
const isMobileNow = () => window.matchMedia(TOUCH_MQ).matches

export default function ScoreView() {
  const { id } = useParams()
  const { isTeacher, isAdmin, session, student } = useAuth()
  const recRows = useRecommends()?.get(id ?? '')
  const rec = recommendLabel(recRows, coachLabel)
  const myRec = !!recRows?.some(r => r.user_id === session?.user.id)
  const [recBusy, setRecBusy] = useState(false)
  async function togglePin() {
    if (!score) return
    const v = score.pinned_at ? null : new Date().toISOString()
    const { error } = await supabase.from('scores').update({ pinned_at: v }).eq('id', score.id)
    if (error) return say('고정하지 못했어요: ' + error.message)
    setScore({ ...score, pinned_at: v })
  }
  async function toggleRec() {
    if (!session || !id) return
    setRecBusy(true)
    const e = await setRecommend(id, session.user.id, !myRec)
    setRecBusy(false)
    if (e) say('추천을 저장하지 못했어요: ' + e.message)
  }
  const navigate = useNavigate()
  const [score, setScore] = useState<Score | null>(null)
  const [saved, setSaved] = useState(false)
  const [pages, setPages] = useState<string[]>([])
  const [measures, setMeasures] = useState<Measures | null>(null)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  // 실제 악기 소리 (MIDI + 샘플). 고른 방식은 기억
  const [midiUrl, setMidiUrl] = useState<string | null>(null)
  const [soundMode, setSoundMode] = useState<'real' | 'mp3'>(() => { try { return localStorage.getItem('mp_sound') === 'mp3' ? 'mp3' : 'real' } catch { return 'real' } })
  const playerRef = useRef<SamplePlayer | null>(null)
  const [tracks, setTracks] = useState<Track[]>([])
  const [engineKey, setEngineKey] = useState('') // 재생기가 바뀌면 이벤트를 다시 연결
  const [sBusy, setSBusy] = useState(false)
  const [sErr, setSErr] = useState<string | undefined>()
  const [midiBpm, setMidiBpm] = useState<number | null>(null) // 악보 원래 빠르기 (MIDI에서)
  const [metro, setMetro] = useState(() => { try { return localStorage.getItem('mp_metro') === '1' } catch { return false } }) // 재생할 때 메트로놈 같이
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [focus, setFocus] = useState(false) // 악보만 크게 보기
  const [printUrl, setPrintUrl] = useState<string | null>(null) // 교재 '쪽 골라 프린트' 창
  const [status, setStatus] = useState<'loading' | 'ready' | 'converting' | 'failed' | 'nofile' | 'video'>('loading')

  const [tempo, setTempo] = useState(100)
  const tools = useTools()
  const [mobile, setMobile] = useState(isMobileNow())
  useEffect(() => { const mq = window.matchMedia(TOUCH_MQ); const h = () => setMobile(mq.matches); mq.addEventListener('change', h); return () => mq.removeEventListener('change', h) }, [])
  const [loop, setLoop] = useState<Loop>(null)
  const [loopPick, setLoopPick] = useState<'a' | 'b' | null>(null) // 구간 지정 중
  const [playing, setPlaying] = useState(false)
  usePracticeActive('score-audio', playing)
  useEffect(() => { if (playing) markMission('score-play') }, [playing])
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(0)
  const [cur, setCur] = useState(-1) // 현재 마디

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const startedAtRef = useRef(0)
  const pagesLoadedRef = useRef(false)
  const drawAskedRef = useRef(false) // 처음 열 때 그리기를 한 번만 부탁
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const loopRef = useRef<Loop>(null)
  useEffect(() => { loopRef.current = loop }, [loop])
  // 음원 자료(악보 없음): 마디 대신 시간으로 A–B 구간 반복 (유튜브·내 음원 플레이어와 같은 상자)
  const [tA, setTA] = useState<number | null>(null)
  const [tB, setTB] = useState<number | null>(null)
  const tLoopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null })
  useEffect(() => { tLoopRef.current = { a: tA, b: tB } }, [tA, tB])

  // 음원 묶음(ZIP) ↔ 짝 교재(PDF) 연결 (2026-11-06)
  const [pairBook, setPairBook] = useState<{ id: string; title: string } | null>(null) // ZIP 화면: 짝 교재
  // 관리자: 변환 보류(hold) 악보를 공개 범위는 그대로 둔 채 지금 그리기 (원장님 2026-11-11 "나눈 곡을 확인할 수 없어")
  const [drawBusy, setDrawBusy] = useState(false)
  const [drawMsg, setDrawMsg] = useState('')
  async function drawNow() {
    if (!score) return
    setDrawBusy(true); setDrawMsg('')
    const { error } = await supabase.from('scores').update({ convert_status: 'pending', convert_error: null }).eq('id', score.id).eq('convert_status', 'hold')
    setDrawBusy(false)
    if (error) { setDrawMsg('그리기를 시작하지 못했어요: ' + error.message); return }
    setScore(s => s && { ...s, convert_status: 'pending' as const }) // 화면은 '준비 중'으로 바뀌고, 8초마다 확인하다 다 되면 악보가 나옴
  }
  const [bundles, setBundles] = useState<Pick<Score, 'id' | 'title' | 'file_path' | 'zip_info'>[]>([]) // 교재 화면: 이 교재의 음원
  const [zipOpen, setZipOpen] = useState(false)

  async function signed(path: string, sec = 3600) {
    const { data } = await supabase.storage.from('scores').createSignedUrl(path, sec)
    return data?.signedUrl ?? null
  }

  useEffect(() => {
    let timer: number | undefined
    drawAskedRef.current = false
    async function load() {
      const { data: s } = await supabase.from('scores').select('*').eq('id', id).single()
      if (!s) return setStatus('nofile')
      setScore(s)
      if (s.tempo) setTempo(s.tempo)
      // 짝 자료 (볼 수 있는 것만 RLS가 돌려줌 · 연결 칸이 없는 예전 DB면 조용히 넘어감)
      if (s.linked_score_id) supabase.from('scores').select('id,title').eq('id', s.linked_score_id).maybeSingle().then(({ data }) => setPairBook(data ?? null))
      else setPairBook(null)
      if (s.kind === '교재' || s.category === '교재') {
        supabase.from('scores').select('id,title,file_path,zip_info').eq('linked_score_id', s.id).eq('kind', '음원 묶음').order('title')
          .then(({ data, error }) => setBundles(error ? [] : (data ?? []) as Pick<Score, 'id' | 'title' | 'file_path' | 'zip_info'>[]))
      } else setBundles([])

      // 영상만 있는 자료
      if (!s.file_path) { setStatus(s.youtube_url ? 'video' : 'nofile'); return }
      // 음원 묶음(ZIP): 변환 없이 목록 + 받기
      if (isZipFile(s.file_path)) { setStatus('ready'); return }
      // 음원 자료(직접 녹음한 반주·시범): 악보 없이 재생만
      if (isAudioFile(s.file_path)) {
        setAudioUrl(await signed(s.mp3_path ?? s.file_path, 6 * 3600))
        setStatus('ready')
        return
      }
      // PDF 원본: 서버 변환 없이 브라우저에서 바로 그림 (쪽 그림을 기다리지 않음)
      if (isPdfFile(s.file_path)) {
        setPdfUrl(await signed(s.file_path, 6 * 3600))
        setStatus('ready')
        return
      }

      if (s.convert_status === 'done' && s.page_count) {
        const base = `out/${s.id}`
        if (!pagesLoadedRef.current) {
          const urls = await Promise.all(Array.from({ length: s.page_count }, (_, i) => signed(`${base}/page-${i + 1}.png`)))
          setPages(urls.filter(Boolean) as string[])
          pagesLoadedRef.current = true
          if (s.measures_path) {
            const u = await signed(s.measures_path)
            if (u) { try { setMeasures(fixMeasureScale(await (await fetch(u)).json())); setCur(0) } catch { /* 마디 데이터 없이도 동작 */ } }
          }
        }
        if (s.midi_path) setMidiUrl(await signed(s.midi_path, 6 * 3600))
        if (s.mp3_path) setAudioUrl(await signed(s.mp3_path))
        else if (!s.convert_error) timer = window.setTimeout(load, 10000) // 페이지는 준비됨, 소리는 아직 만드는 중 → 계속 확인
        setStatus('ready')
      } else if (s.convert_status === 'failed') {
        setStatus(s.file_path.startsWith('demo/') ? 'nofile' : 'failed')
      } else {
        // 코치·학생에게 열린 '변환 보류' 악보는 처음 여는 사람이 열 때 그림을 만듦 (원장님 2026-12-05 '처음 열 때 그리기')
        // 관리자만 보기·검토 중인 악보는 그대로 둠(관리자는 [지금 악보 그리기]). 서버 함수가 볼 수 있는 사람인지 다시 확인함
        if (s.convert_status === 'hold' && s.visibility !== 'admin' && s.visibility !== 'review' && !drawAskedRef.current) {
          drawAskedRef.current = true
          const { data: r, error } = await supabase.rpc('request_score_draw', { p_id: s.id })
          if (!error && (r === 'pending' || r === 'busy')) setScore(x => x && { ...x, convert_status: 'pending' as const })
        }
        setStatus('converting')
        timer = window.setTimeout(load, 8000) // 변환 중이면 8초마다 다시 확인
      }
    }
    load()
    return () => { if (timer) clearTimeout(timer) }
  }, [id])

  // 실제 악기 재생기 만들기 (악보마다 고른 악기는 이 브라우저에 기억)
  const useReal = soundMode === 'real' && !!midiUrl
  useEffect(() => {
    if (!useReal || !midiUrl || !id) return
    const pl = new SamplePlayer()
    pl.onLoading = (b, e) => { setSBusy(b); setSErr(e) }
    pl.addEventListener('pause', () => setPlaying(false)) // 재생기가 스스로 멈춘 경우(소리 장치 다시 준비 등) 단추도 ▶로
    // 아이패드 등에서 '실제 악기 소리'의 시계가 안 가면 → '기본 소리'(서버가 만든 음원)로 바꾸고 다시 누르게 (2026-11-05)
    pl.onStuck = () => { setPlaying(false); setSoundMode('mp3'); try { localStorage.setItem('mp_sound', 'mp3') } catch { /* 무시 */ } setSErr("이 기기에서는 '실제 악기 소리'가 나지 않아 '기본 소리'로 바꿨어요. ▶를 다시 눌러 주세요.") }
    let saved: Record<string, string> | undefined
    try { saved = JSON.parse(localStorage.getItem('mp_inst_' + id) ?? 'null') ?? undefined } catch { /* 없음 */ }
    let dead = false
    pl.loadMidi(midiUrl, saved).then(() => {
      if (dead) return
      playerRef.current = pl; audioRef.current = pl as unknown as HTMLAudioElement
      pl.setMetro(metroRef.current)
      setTracks([...pl.tracks]); setDur(pl.duration); setMidiBpm(pl.bpm); setEngineKey('real-' + Math.random())
      pl.prepare() // 재생 누르기 전에 악기 소리 미리 받기
    }).catch(() => { if (!dead) { setSErr('실제 악기 소리를 준비하지 못해 기본 소리로 재생해요'); setSoundMode('mp3') } })
    return () => { dead = true; pl.destroy(); if (playerRef.current === pl) playerRef.current = null; if (audioRef.current === (pl as unknown as HTMLAudioElement)) audioRef.current = null; setPlaying(false); setTracks([]) }
  }, [useReal, midiUrl, id])
  const metroRef = useRef(metro)
  useEffect(() => { metroRef.current = metro; playerRef.current?.setMetro(metro); try { localStorage.setItem('mp_metro', metro ? '1' : '0') } catch { /* 무시 */ } }, [metro])
  function changeSound(m: 'real' | 'mp3') {
    if (m === soundMode) return
    const t = audioRef.current?.currentTime ?? 0
    audioRef.current?.pause(); setPlaying(false)
    try { localStorage.setItem('mp_sound', m) } catch { /* 무시 */ }
    setSoundMode(m)
    // 새 재생기가 준비되면 같은 자리로
    const again = (n: number) => {
      const a = audioRef.current; const isPl = !!a && a === (playerRef.current as unknown as HTMLAudioElement)
      if (a && (m === 'real') === isPl) { a.currentTime = t; setPos(t) } else if (n < 40) window.setTimeout(() => again(n + 1), 100)
    }
    window.setTimeout(() => again(0), 50)
  }
  function soundChanged() {
    const pl = playerRef.current; if (!pl) return
    setTracks([...pl.tracks])
    try { localStorage.setItem('mp_inst_' + id, JSON.stringify(Object.fromEntries(pl.tracks.filter(t => !t.drum).map(t => [t.name, t.inst])))) } catch { /* 무시 */ }
  }
  const canPlay = useReal ? tracks.length > 0 : !!audioUrl

  useEffect(() => { if (id) myBookmarks().then(b => setSaved(b.has(id))) }, [id])

  // 시간순 이벤트 목록: [{t, m}] — 반복이 있으면 같은 마디가 여러 번 나옴
  const timeline = useMemo(() => {
    if (!measures) return [] as { t: number; m: number }[]
    const ev: { t: number; m: number }[] = []
    measures.measures.forEach(m => m.t.forEach(t => ev.push({ t, m: m.i })))
    return ev.sort((a, b) => a.t - b.t)
  }, [measures])

  const measureAt = useCallback((t: number) => {
    if (!timeline.length) return -1
    let lo = 0, hi = timeline.length - 1
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (timeline[mid].t <= t + 0.02) lo = mid; else hi = mid - 1 }
    return timeline[lo].t <= t + 0.02 ? timeline[lo].m : -1
  }, [timeline])

  const startOf = useCallback((m: number) => measures?.measures[m]?.t[0] ?? 0, [measures])
  // 마디 m이 끝나는 시각 = 시간순으로 다음 이벤트의 시각
  const endOf = useCallback((m: number) => {
    const s = startOf(m)
    const next = timeline.find(e => e.t > s + 0.02)
    return next ? next.t : dur
  }, [timeline, startOf, dur])

  // 오디오 이벤트 + 부드러운 커서(requestAnimationFrame)
  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    let raf = 0
    const tick = () => {
      const t = a.currentTime
      setPos(t)
      const lp = loopRef.current
      if (lp && !a.paused && t >= endOf(lp.b) - 0.03) { a.currentTime = startOf(lp.a) }
      const tl = tLoopRef.current
      if (tl.a != null && tl.b != null && !a.paused && t >= tl.b) { a.currentTime = tl.a }
      if (!a.paused) setCur(measureAt(a.currentTime))
      raf = requestAnimationFrame(tick)
    }
    const onMeta = () => setDur(a.duration || 0)
    const onEnd = () => setPlaying(false)
    a.addEventListener('loadedmetadata', onMeta); a.addEventListener('ended', onEnd)
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); a.removeEventListener('loadedmetadata', onMeta); a.removeEventListener('ended', onEnd) }
  }, [audioUrl, engineKey, useReal, measureAt, startOf, endOf])

  // 빠르기 → 재생 속도
  useEffect(() => {
    const a = audioRef.current
    if (a && score) { (a as any).preservesPitch = true; a.playbackRate = Math.max(0.4, Math.min(1.6, tempo / (score.tempo || 100))) }
  }, [tempo, score, audioUrl, engineKey, useReal])

  // 현재 마디가 화면 밖이면 따라가기
  useEffect(() => {
    if (cur < 0 || !playing) return
    const el = sheetRef.current?.querySelector<HTMLElement>(`[data-m="${cur}"]`)
    if (!el) return
    const r = el.getBoundingClientRect()
    if (r.top < 80 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [cur, playing])

  function seekTo(t: number) { const a = audioRef.current; if (a) a.currentTime = Math.max(0, Math.min(dur || t, t)); setPos(t); setCur(measureAt(t)) }
  function play() { const a = audioRef.current; if (!a) return; a.play(); setPlaying(true); startedAtRef.current = Date.now() }
  function pause() { const a = audioRef.current; if (!a) return; a.pause(); setPlaying(false) }
  function toStart() { seekTo(isAudioFile(score?.file_path) ? (tA ?? 0) : loop ? startOf(loop.a) : 0) }
  function stepBy(n: number) {
    if (isAudioFile(score?.file_path)) { seekTo(Math.max(0, (audioRef.current?.currentTime ?? pos) + (n > 0 ? 5 : -5))); return }
    const m = Math.max(0, Math.min((measures?.measures.length ?? 1) - 1, (cur < 0 ? 0 : cur) + n))
    seekTo(startOf(m))
  }

  // 마디 클릭: 구간 지정 중이면 A/B로, 아니면 그 마디로 이동
  function clickMeasure(m: number) {
    if (loopPick === 'a') { setLoop({ a: m, b: Math.max(m, loop?.b ?? m) }); setLoopPick('b'); seekTo(startOf(m)); return }
    if (loopPick === 'b') { const a = loop?.a ?? 0; setLoop({ a: Math.min(a, m), b: Math.max(a, m) }); setLoopPick(null); seekTo(startOf(Math.min(a, m))); return }
    seekTo(startOf(m))
  }
  function startLoopPick() { setLoopPick('a'); setLoop(null) }
  function clearLoop() { setLoop(null); setLoopPick(null) }
  // 빠르게: 현재 마디부터 4마디 반복
  function loopHere() { const a = cur < 0 ? 0 : cur; const b = Math.min((measures?.measures.length ?? 1) - 1, a + STEP - 1); setLoop({ a, b }); setLoopPick(null); seekTo(startOf(a)) }

  // 링크 공유: 휴대폰은 공유 창(카톡·문자 등), PC는 주소 복사. 받은 사람은 로그인하면 이 악보로 바로 와요 (볼 수 있는 자료일 때)
  const [shareMsg, setShareMsg] = useState('')
  async function shareLink() {
    if (!score) return
    const url = `${location.origin}/score/${score.id}`
    const text = `🎵 ${score.title}${musicianOf(score) ? ' - ' + musicianOf(score) : ''} (모두플레이 악보)`
    try {
      if (navigator.share && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) { await navigator.share({ title: score.title, text, url }); return }
    } catch (e: any) { if (e?.name === 'AbortError') return }
    const ok = await copyText(`${text}\n${url}`)
    setShareMsg(ok ? '링크를 복사했어요. 카톡·문자에 붙여 넣어 보내세요.' : url)
    window.setTimeout(() => setShareMsg(''), 4000)
  }

  // 다운로드: 파일 이름을 제목으로 지정한 서명 URL을 새 창에서 열기 (현재 화면은 그대로 유지)
  async function download(path: string, name: string) {
    const win = window.open('', '_blank') // 팝업 차단을 피하려고 클릭 직후에 먼저 창을 열어 둠
    const { data } = await supabase.storage.from('scores').createSignedUrl(path, 3600, { download: name })
    if (!data?.signedUrl) { win?.close(); return }
    if (win) win.location.href = data.signedUrl; else window.open(data.signedUrl, '_blank')
  }

  // 프린트: PC는 바로 인쇄창, 휴대폰은 PDF를 새 창으로 열어 공유 → 프린트
  const [printing, setPrinting] = useState(false)
  const pdfFor = (sc: Score) => sc.pdf_path ?? (isPdfFile(sc.file_path) ? sc.file_path : null)
  async function printScore() {
    if (!score) return
    const p = pdfFor(score)
    if (!p) return
    const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    const win = phone ? window.open('', '_blank') : null // 팝업 차단 피하려고 먼저 열어 둠
    setPrinting(true)
    try {
      const url = await signed(p, 3600)
      if (!url) { win?.close(); return }
      if (phone) { if (win) win.location.href = url; else window.open(url, '_blank'); return }
      const blob = await (await fetch(url)).blob()
      const obj = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
      const f = document.createElement('iframe')
      f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
      f.src = obj
      f.onload = () => setTimeout(() => {
        try { f.contentWindow?.focus(); f.contentWindow?.print() } catch { window.open(obj, '_blank') }
      }, 300)
      document.body.appendChild(f)
      setTimeout(() => { f.remove(); URL.revokeObjectURL(obj) }, 10 * 60 * 1000)
    } catch { win?.close() } finally { setPrinting(false) }
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  const total = measures?.measures.length ?? 0
  // 악보를 열면 떠 있는 연습 도구의 메트로놈 빠르기를 이 악보 빠르기로 맞춰 둠 (켜져 있으면 그대로)
  const sheetBpm = score?.tempo ?? midiBpm ?? null
  useEffect(() => {
    if (sheetBpm && sheetBpm >= 30 && sheetBpm <= 240 && !tools.metroOn) tools.setBpm(Math.round(sheetBpm))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score?.id, sheetBpm])
  // PDF만 있는 자료(교재 등): 재생·구간·빠르기를 쓸 수 없으니 그 영역과 아래 재생 막대를 숨김
  const zipOnly = isZipFile(score?.file_path)
  const pdfOnly = (!!pdfUrl && !midiUrl && !audioUrl && !total) || zipOnly
  // PDF 연습 중에는 위쪽 '연습 중' 막대를 숨겼다가 스크롤할 때만 잠깐 보여 줌 (악보를 덜 가리게)
  const barPeek = useScrollPeek(2000, !!pdfUrl && tools.running)
  // 악보를 보는 동안 화면이 꺼지지 않게 (15분 동안 아무것도 안 만지면 풀어서 배터리 아낌)
  useWakeLock('score', true, 15 * 60 * 1000)
  const inLoop = (m: number) => !!loop && m >= loop.a && m <= loop.b

  // 보기 전용 자료(교재 포함)는 다운로드·프린트를 막음 (코치·올린 본인은 가능)
  const mineScore = !!score && !!session && score.created_by === session.user.id
  // 보기 전용(교재 포함): 올린 사람 본인과 관리자만 다운로드·프린트 가능. 다른 코치·학생은 막음
  // 보기 전용 = PDF 교재(자동) 또는 코치가 고른 자료. 올린 사람·관리자는 가능
  const locked = !!score && (score.view_only || ((score.kind === '교재' || score.category === '교재') && isPdfFile(score.file_path))) && !mineScore && !isAdmin
  const canEdit = mineScore || isAdmin
  const isBook = !!score && (score.kind === '교재' || score.category === '교재')
  // 교재 PDF: 다운로드는 막고, 필요한 쪽만 골라 프린트 (한 번에 10쪽). 코치가 고른 '보기 전용'(교재 아님)은 그대로 막음
  const bookPrint = locked && isBook && !!score && !!pdfFor(score)
  async function openPrint() {
    const p = score && pdfFor(score)
    if (!p) return
    const u = await signed(p, 3600)
    if (u) setPrintUrl(u); else say('잠시 뒤 다시 해 주세요.')
  }
  // 잠긴 자료는 브라우저 프린트(Ctrl+P)로 화면째 인쇄되지 않게
  useEffect(() => {
    if (!locked) return
    document.body.classList.add('mp-lock-print')
    return () => document.body.classList.remove('mp-lock-print')
  }, [locked])
  const fp = score?.file_path ?? ''
  const audioOnly = isAudioFile(fp)
  const [drag, setDrag] = useState<number | null>(null)
  const seekAt = (e: { clientX: number; currentTarget: Element }) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur }
  function audioLoopTap() {
    const t = audioRef.current?.currentTime ?? pos
    if (tA == null) { setTA(t); setTB(null) }
    else if (tB == null) { if (t > tA + 0.5) setTB(t); else setTA(t) }
    else { setTA(null); setTB(null) }
  }

  async function toggleSave() {
    if (!score) return
    const on = !saved
    setSaved(on)
    const { error } = await setBookmark(score.id, on)
    if (error) setSaved(!on)
  }
  async function remove() {
    if (!score || !await ask(`'${score.title}' 자료를 지울까요? 지우면 되돌릴 수 없어요.`)) return
    const { error } = await supabase.from('scores').delete().eq('id', score.id)
    if (error) return say('지우지 못했어요: ' + error.message)
    if (score.file_path) await supabase.storage.from('scores').remove([score.file_path])
    navigate('/board', { replace: true })
  }
  async function setHidden(h: boolean) {
    if (!score) return
    const { error } = await supabase.rpc('set_score_hidden', { sid: score.id, h })
    if (error) return say('바꾸지 못했어요: ' + error.message)
    setScore({ ...score, hidden: h })
  }
  async function report() {
    if (!score) return
    const reason = prompt('코치님이 확인해 줬으면 하는 점을 적어 주세요.\n(예: 악보가 틀린 것 같아요, 학원 밖 자료를 그대로 올렸어요, 장난 글이에요)')
    if (!reason?.trim()) return
    const { error } = await supabase.from('score_reports').insert({ score_id: score.id, reason: reason.trim().slice(0, 500) })
    say(error ? '보내지 못했어요. 잠시 뒤에 다시 해 주세요.' : '확인 요청을 보냈어요. 코치님이 살펴볼게요.')
  }

  return (
    <MarksProvider scoreId={status === 'ready' && (pages.length > 0 || pdfUrl) ? score?.id : null}>
    <MarkBar major={score?.major} />
    <MarkFab />
    <Shell bottomBar={status === 'ready' && !pdfOnly ? (
      <div className="mobar">
        <button className="round" aria-label="처음으로" onClick={toStart}><IcStart /></button>
        <button className="round" aria-label={audioOnly ? '5초 뒤로' : `${STEP}마디 뒤로`} disabled={!total && !audioOnly} onClick={() => stepBy(-STEP)}>{audioOnly ? '−5' : `−${STEP}`}</button>
        <button className="round main" aria-label={playing ? '일시정지' : '재생'} disabled={!canPlay} onClick={playing ? pause : play}>{playing ? <IcPause /> : <IcPlay />}</button>
        <button className="round" aria-label={audioOnly ? '5초 앞으로' : `${STEP}마디 앞으로`} disabled={!total && !audioOnly} onClick={() => stepBy(STEP)}>{audioOnly ? '+5' : `+${STEP}`}</button>
        {audioOnly
          ? <button className={'round' + (tA != null && tB != null ? ' on' : '')} aria-label={tA == null ? '구간 반복 A 찍기' : tB == null ? '구간 반복 B 찍기' : '구간 반복 끄기'} onClick={audioLoopTap}><IcLoop /></button>
          : <button className={'round' + (loop ? ' on' : '')} aria-label="구간 반복" disabled={!total} onClick={loop ? clearLoop : loopHere}><IcLoop /></button>}
        <span className="info">{cur >= 0 ? `${cur + 1}/${total}마디` : fmt(pos)}<br /><span style={{ opacity: .7 }}>{audioOnly ? (tA != null && tB != null ? `반복 ${fmt(tA)}~${fmt(tB)}` : tA != null ? `A ${fmt(tA)} · B를 찍어요` : fmt(dur)) : loop ? `반복 ${loop.a + 1}~${loop.b + 1}` : fmt(dur)}</span></span>
      </div>
    ) : undefined} right={
      score && status === 'ready' ? (locked ? (
        bookPrint ? (
          <>
            <button type="button" className="btn sm" style={{ background: 'transparent', color: '#fff', borderColor: '#666' }} onClick={openPrint} title="필요한 쪽만 골라 프린트 (한 번에 10쪽)">🖨️ 쪽 골라 프린트</button>
            <span className="lock-tag" style={{ color: '#bbb', fontSize: 12 }} title="교재는 다운로드할 수 없어요. 필요한 쪽만 골라 프린트할 수 있어요.">🔒 <span className="lock-txt">다운로드 안 됨</span></span>
          </>
        ) : <span className="lock-tag" style={{ color: '#bbb', fontSize: 12 }} title="다운로드할 수 없는 자료예요. 종이로 필요하면 학원에 말해 주세요.">🔒 <span className="lock-txt">{isBook ? '교재 · ' : ''}보기 전용</span></span>
      ) : zipOnly ? (
        <button type="button" className="btn sm" style={{ background: 'transparent', color: '#fff', borderColor: '#666' }} onClick={() => download(fp, score.title + '.zip')}>⬇ ZIP 받기</button>
      ) : (
        <>
        {isBook && pdfFor(score) && <button type="button" className="btn sm" style={{ background: 'transparent', color: '#fff', borderColor: '#666' }} onClick={openPrint} title="필요한 쪽만 골라 프린트 (한 번에 10쪽)">🖨️ 쪽 골라</button>}
        {pdfFor(score) && <button className="btn sm" style={{ background: 'transparent', color: '#fff', borderColor: '#666' }} onClick={printScore} disabled={printing} title={isBook ? '교재 전체 프린트 (올린 사람·관리자만 보여요)' : '악보 프린트'}>{printing ? '준비 중…' : isBook ? '전체 프린트' : '프린트'}</button>}
        <details className="dl">
          <summary className="btn sm" style={{ background: 'transparent', color: '#fff', borderColor: '#666', cursor: 'pointer', listStyle: 'none' }}>다운로드 ▾</summary>
          <div className="dl-menu">
            {([
              ['PDF 악보', pdfFor(score), '.pdf'],
              ['MuseScore 파일 (편곡·수정용)', score.mscz_path ?? (/\.mscz$/i.test(fp) ? fp : null), '.mscz'],
              ['MusicXML', score.xml_path, '.musicxml'],
              ['MIDI', score.midi_path, '.mid'],
              ['MP3 (소리)', isAudioFile(fp) ? null : score.mp3_path, '.mp3'],
            ] as [string, string | null | undefined, string][]).filter(([, p]) => !isAudioFile(fp) || p).map(([label, p, ext]) => (
              <button key={ext} disabled={!p} onClick={() => p && download(p, score.title + ext)}>
                {label}<span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{p ? ext : '준비 중'}</span>
              </button>
            ))}
            {fp && !/\.(mscz|pdf)$/i.test(fp) && <button onClick={() => download(fp, score.title + fp.slice(fp.lastIndexOf('.')))}>{isAudioFile(fp) ? '음원 파일' : '올린 원본 파일'}<span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{fp.slice(fp.lastIndexOf('.'))}</span></button>}
            <Link to="/guide/musescore" style={{ padding: '11px 14px', borderTop: '1px solid var(--line)', fontSize: 13, color: 'var(--accent-deep)', textDecoration: 'none' }}>편곡·수정은 뮤즈스코어에서 → 사용법</Link>
          </div>
        </details>
        </>
      )) : null
    }>
      <button type="button" className="linkish muted" style={{ fontSize: 14, alignSelf: 'flex-start' }} onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/board'))}>← 돌아가기</button>

      {score?.visibility === 'sent' && <SentNote score={score} />}
      <section className="mat-head">
        {score && (
          <div className="badges">
            <KindBadge s={score} />
            {score.major && <span className="b">{score.major}</span>}
            {(score.areas ?? []).map(a => <span key={a} className="b">{a}</span>)}
            {score.level && <span className="b">{score.level}</span>}
            {publicTags(score.tags, score.major).map(t => <span key={t} className="b tag">#{t}</span>)}
            {score.visibility !== 'students' && score.visibility !== 'public' && <span className="b scope">{VIS_LABEL[score.visibility]}</span>}
            {score.hidden && <span className="b scope">가려 둔 자료</span>}
          </div>
        )}
        <h1 className="title" style={{ fontSize: 24 }}>{score?.title ?? '…'}</h1>
        {score && <EnsembleSwitch id={score.id} tags={score.tags} />}
        {score && isAdmin && <PartFamily key={score.id} score={score} />}
        {score && (
          <p className="muted by">
            {[musicianOf(score) ? `뮤지션 ${[musicianOf(score), score.song].filter(Boolean).join(' · ')}` : score.composer ? `작곡 ${[score.composer, score.song].filter(Boolean).join(' · ')}` : null, score.key_sig].filter(Boolean).join(' · ')}
            {(musicianOf(score) || score.composer || score.key_sig) ? ' · ' : ''}<>올린 사람 <b className={score.uploader_role === 'student' ? 'by-st' : 'by-co'}>{uploaderLabel(score)}</b></>
            {score.uploader_role === 'student' && <span className="st-badge">학생 자료</span>}
            {' · '}{dateLabel(score.created_at)}
            {rec && <>{' · '}<b className="by-co">⭐ {rec}</b></>}
            {isTeacher && lastView() !== 'student' && (
              <button type="button" className={'chip sm' + (myRec ? ' on' : '')} style={{ marginLeft: 8, borderRadius: 999 }} onClick={toggleRec} disabled={recBusy}
                title={myRec ? '내 추천을 거둬요' : '학생들에게 이 곡을 추천해요 (자료실 ⭐ 코치 추천에 보여요)'}>{myRec ? '⭐ 추천함 (취소)' : '☆ 추천하기'}</button>
            )}
          </p>
        )}
        {score && (
          <div className="mat-actions">
            {status === 'ready' && (pages.length > 0 || pdfUrl) && <button type="button" className="btn sm primary" onClick={() => setFocus(true)}>악보만 크게 보기</button>}
            {status === 'ready' && (pages.length > 0 || pdfUrl) && <MarkEntry />}
            <button type="button" className={'btn sm' + (saved ? ' dark' : '')} onClick={toggleSave} aria-pressed={saved}>{saved ? '★ 보관함에 있어요' : '☆ 보관함에 담기'}</button>
            <button type="button" className="btn sm" onClick={shareLink} title="카톡·문자로 이 악보 링크 보내기 (학원 회원만 열 수 있어요)">🔗 링크 공유</button>
            <Link to={`/score/${score.id}/qr`} className="btn sm" title="연습 일지에 붙이는 QR 스티커">QR 스티커</Link>
            {canEdit && <Link to={`/upload?edit=${score.id}`} className="btn sm">정보 고치기</Link>}
            {canEdit && <button type="button" className="btn sm ghost" onClick={remove}>지우기</button>}
            {isAdmin && <button type="button" className={'btn sm' + (score.pinned_at ? ' dark' : ' ghost')} onClick={togglePin} title="자료실·홈 맨 위 '필수 자료'에 고정">{score.pinned_at ? '📌 고정 풀기' : '📌 필수 자료로 고정'}</button>}
            {isTeacher && !isAdmin && session && lastView() !== 'student' && <ReportButton scoreId={score.id} uid={session.user.id} />}
            {isTeacher && !mineScore && <button type="button" className="btn sm ghost" onClick={() => setHidden(!score.hidden)}>{score.hidden ? '다시 보이기' : '잠시 가리기'}</button>}
          </div>
        )}
        {shareMsg && <p className="muted" role="status" style={{ margin: '4px 0 0', fontSize: 13 }}>{shareMsg}</p>}
        {locked && (
          bookPrint
            ? <p className="lock-note">🔒 교재는 파일 다운로드가 안 돼요. 대신 필요한 쪽만 <button type="button" className="linkish" onClick={openPrint}>🖨️ 쪽 골라 프린트</button>로 한 번에 10쪽까지 프린트할 수 있어요.</p>
            : <p className="lock-note">🔒 보기 전용 자료예요. 앱에서 보기만 할 수 있고 다운로드·프린트는 올린 사람과 관리자만 할 수 있어요. 종이 악보가 필요하면 학원(코치님이나 데스크)에 말해 주세요. 복사해서 드릴게요.</p>
        )}
      </section>

      {zipOnly && pairBook && (
        <Link to={`/score/${pairBook.id}`} className="pair-card">
          <span className="pc-k">📕 짝 교재</span>
          <b>{pairBook.title}</b>
          <span className="pc-go">교재 열기 ›</span>
        </Link>
      )}
      {!zipOnly && bundles.length > 0 && (
        <section className="pair-box">
          <p className="pb-k">📦 이 교재의 음원</p>
          {bundles.map(b => (
            <div key={b.id} className="pb-row">
              <Link to={`/score/${b.id}`} className="pb-t"><b>{b.title}</b><span className="muted">{[b.zip_info?.audio ? `트랙 ${b.zip_info.audio}개` : null, fmtMB(b.zip_info?.size)].filter(Boolean).join(' · ')} · 목록 보기 ›</span></Link>
              {b.file_path && <button type="button" className="btn sm primary" onClick={() => download(b.file_path!, b.title + '.zip')}>⬇ ZIP 받기</button>}
            </div>
          ))}
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>교재의 트랙 번호와 ZIP 안 파일 번호가 같아요. 받은 ZIP은 휴대폰 ‘파일’ 앱에서 눌러 풀면 들을 수 있어요.</p>
        </section>
      )}
      {!zipOnly && isBook && isTeacher && lastView() !== 'student' && score && (
        <Link to={`/upload?kind=${encodeURIComponent('음원 묶음')}&book=${score.id}`} className="muted" style={{ fontSize: 13, alignSelf: 'flex-start' }}>📦 이 교재에 음원 ZIP 연결해서 올리기 →</Link>
      )}

      {score && !zipOnly && <TempoLadder key={score.id} scoreId={score.id} origTempo={score.tempo} />}

      {score?.coach_memo && (
        <div className="memo">
          <p className="k">코치 메모</p>
          <p className="v" style={{ whiteSpace: 'pre-wrap' }}>{score.coach_memo}</p>
        </div>
      )}
      {publicDesc(score?.description) && <p className="mat-desc">{publicDesc(score?.description)}</p>}

      {score?.youtube_url && (
        <section className="sec">
          <div className="sec-h"><h2>{status === 'video' ? '영상' : '함께 볼 영상'} <span className="muted" style={{ fontSize: 13, fontFamily: 'inherit' }}>· 앱 안에서 재생</span></h2></div>
          <Suspense fallback={<div className="loading">영상을 여는 중…</div>}>
            <YouTubePlayer url={score.youtube_url} marks={score.yt_marks} title={score.title} />
          </Suspense>
          <Link to="/player?tab=file" className="muted" style={{ fontSize: 13 }}>내가 가진 음원으로 키·템포 바꿔 연습하기 →</Link>
        </section>
      )}

      {focus && (
        <Suspense fallback={<div className="focus"><p style={{ color: '#fff', margin: 'auto' }}>여는 중…</p></div>}>
          <FocusReader images={pages.length ? pages : undefined} pdfUrl={pdfUrl} title={score?.title ?? ''} onClose={() => setFocus(false)} />
        </Suspense>
      )}
      {printUrl && <PrintPages url={printUrl} who={student?.name ?? String(session?.user.user_metadata?.name ?? '')} onClose={() => setPrintUrl(null)} />}

      {audioUrl && !useReal && <audio ref={audioRef} src={audioUrl} preload="auto" />}

      {status !== 'video' && <div className={'viewer' + (pdfOnly ? ' pdf-only' : '')}>
        <section className="sheet" ref={sheetRef}>
          {loopPick && (
            <div className="memo" style={{ position: 'sticky', top: 8, zIndex: 5 }}>
              <p className="k">구간 반복 지정</p>
              <p className="v">{loopPick === 'a' ? '반복을 시작할 마디를 악보에서 눌러주세요.' : '반복을 끝낼 마디를 눌러주세요.'} <button className="btn sm ghost" style={{ marginLeft: 8 }} onClick={clearLoop}>취소</button></p>
            </div>
          )}
          <div className="card paper">
            {status === 'loading' && <MusicLoader />}
            {status === 'converting' && ((score as any)?.convert_status === 'hold' ? (
              <div className="loading">
                <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--ink)' }}>사운드슬라이스에서 가져와 검수 기다리는 악보예요</p>
                <p style={{ margin: '0 0 10px' }}>공개 범위를 바꾸면 그때 악보 그림과 소리를 만들어요.{isAdmin && ' 먼저 보고 싶으면 아래 [지금 악보 그리기]를 누르세요. 공개 범위는 그대로예요.'}</p>
                <div className="ens-row" style={{ justifyContent: 'center' }}>
                  {isAdmin && <button type="button" className="btn sm primary" disabled={drawBusy} onClick={drawNow}>{drawBusy ? '시작하는 중…' : '🎨 지금 악보 그리기'}</button>}
                  {isAdmin && soundsliceUrl(score?.file_path) && <a className="btn sm" href={soundsliceUrl(score?.file_path)!} target="_blank" rel="noreferrer">사운드슬라이스에서 원본 보기 ↗</a>}
                </div>
                {drawMsg && <p role="status" style={{ margin: '8px 0 0', fontSize: 13 }}>{drawMsg}</p>}
              </div>
            ) : (
              <MusicLoader label="악보를 준비하고 있어요" sub="처음 여는 악보는 그림과 소리를 만드느라 30초~1분쯤 걸려요. 이 화면은 자동으로 바뀌어요." />
            ))}
            {status === 'nofile' && (
              <div className="loading">
                <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--ink)' }}>아직 악보 파일이 올라오지 않았어요</p>
                <p style={{ margin: 0 }}>자료가 지워졌거나 볼 수 없는 자료예요.</p>
              </div>
            )}
            {status === 'failed' && (
              <div className="loading">
                <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--ink)' }}>이 악보는 준비 중 문제가 생겼어요</p>
                <p style={{ margin: 0 }}>올린 분께 알려주시면 다시 올려드릴게요. {score && fp && !locked && <>그동안 <button className="btn sm ghost" onClick={() => download(fp, score.title + fp.slice(fp.lastIndexOf('.')))}>파일 받기</button>로 프로그램에서 열 수 있어요.</>}</p>
              </div>
            )}
            {status === 'ready' && zipOnly && score && (
              <div className="zip-card">
                <p className="zc-h">📦 음원 묶음 (ZIP)</p>
                <p className="zc-s">{[score.zip_info?.audio ? `음원 ${score.zip_info.audio}개` : null, score.zip_info && score.zip_info.files.length > score.zip_info.audio ? `그 밖의 파일 ${score.zip_info.files.length - score.zip_info.audio}개` : null, fmtMB(score.zip_info?.size)].filter(Boolean).join(' · ') || 'ZIP 파일'}</p>
                <button type="button" className="btn primary" onClick={() => download(fp, score.title + '.zip')}>⬇ ZIP 한 번에 받기</button>
                {!!score.zip_info?.files.length && (
                  <>
                    <ol className="zip-list">
                      {(zipOpen ? score.zip_info.files : score.zip_info.files.slice(0, 12)).map(f => (
                        <li key={f.n} className={ZIP_AUDIO.test(f.n) ? '' : 'other'}>{ZIP_AUDIO.test(f.n) ? '♪ ' : '📄 '}{zipShortName(f.n)} <span className="muted">{fmtMB(f.s)}</span></li>
                      ))}
                    </ol>
                    {score.zip_info.files.length > 12 && <button type="button" className="linkish" onClick={() => setZipOpen(v => !v)}>{zipOpen ? '접기' : `전체 ${score.zip_info.files.length}개 보기`}</button>}
                  </>
                )}
                <div className="zc-help">
                  <p><b>휴대폰에서 듣기</b></p>
                  <p>아이폰·아이패드: 받은 ZIP을 ‘파일’ 앱에서 한 번 누르면 폴더로 풀려요.</p>
                  <p>갤럭시: ‘내 파일’ 앱 → 다운로드 → ZIP을 누르고 ‘압축 풀기’.</p>
                  <p>한 곡씩 느리게·구간 반복으로 연습하려면 풀어 둔 음원을 <Link to="/player?tab=file">연습 플레이어 › 내 음원</Link>에 넣으세요.</p>
                </div>
              </div>
            )}
            {status === 'ready' && isAudioFile(fp) && (
              <div className="loading">
                <p style={{ margin: '0 0 6px', fontWeight: 700, color: 'var(--ink)' }}>♪ 음원 자료예요</p>
                <p style={{ margin: 0 }}>재생 버튼으로 들어 보세요. 빠르기를 줄이면 음높이는 그대로 느리게 들려요.</p>
                {score && <Link to={`/player?tab=file&score=${score.id}`} className="btn sm" style={{ marginTop: 10, display: 'inline-flex' }}>🎛 악기 나누기 · 내 악기 빼고 연습</Link>}
              </div>
            )}
            {status === 'ready' && pages.map((src, p) => (
              <div key={p} className="page" style={{ position: 'relative' }}>
                <img src={src} alt={`${score?.title} ${p + 1}쪽`} style={{ width: '100%', height: 'auto', display: 'block', border: '1px solid var(--line)' }} />
                {/* 마디 클릭 영역 + 하이라이트 */}
                {measures?.measures.filter(m => m.page === p).map(m => (
                  <div key={m.i} data-m={m.i} role="button" aria-label={`${m.i + 1}마디`}
                    onClick={() => clickMeasure(m.i)}
                    className={'measure' + (m.i === cur ? ' cur' : '') + (inLoop(m.i) ? ' loop' : '') + (loopPick ? ' picking' : '')}
                    style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${m.h * 100}%` }} />
                ))}
                <span className="muted" style={{ position: 'absolute', right: 8, bottom: 6, fontSize: 11 }}>{p + 1} / {pages.length}</span>
                <MarkLayer page={p + 1} />
              </div>
            ))}
            {status === 'ready' && pdfUrl && (
              <div className={'pdf-practice' + (tools.running ? ' running' : '') + (barPeek ? ' peek' : '')}>
                <span>{tools.running ? <>⏱️ 연습 중 <b>{fmtWatch(tools.ms)}</b></> : <>연습할 땐 눌러 주세요<span className="muted pp-more"> · 연습 시간이 쌓여요</span></>}</span>
                {tools.running
                  ? <button type="button" className="btn ghost" onClick={tools.pauseWatch}>⏸ 멈추기</button>
                  : <button type="button" className="btn primary" onClick={tools.startWatch}>⏱️ 연습 시작</button>}
              </div>
            )}
            {status === 'ready' && pdfUrl && (
              <Suspense fallback={<MusicLoader label="PDF를 여는 중" />}>
                <PdfPages url={pdfUrl} title={score?.title ?? ''} />
              </Suspense>
            )}
            {status === 'ready' && (
              <div className="head" style={{ justifyContent: 'center', gap: 10, paddingTop: 8 }}>
                <span>{BRAND.academy}</span><span>·</span><a href={BRAND.site} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>www.modu-music.com</a>
              </div>
            )}
          </div>
        </section>

        {!pdfOnly && <aside style={{ position: 'sticky', top: 16 }}>
          <details open={!mobile || isAudioFile(fp)} className="tools">
            <summary className="card" style={{ padding: '12px 16px', fontWeight: 700, fontSize: 14, cursor: 'pointer', listStyle: 'none', display: 'flex', justifyContent: 'space-between' }}><span>재생 · 구간 반복 · 빠르기</span><span className="muted">▾</span></summary>
          <div className="card controls">
            <div className="transport">
              <button className="round" aria-label="처음으로" title="처음으로" onClick={toStart}><IcStart /></button>
              <button className="round" aria-label={audioOnly ? '5초 뒤로' : `${STEP}마디 뒤로`} title={audioOnly ? '5초 뒤로' : `${STEP}마디 뒤로`} disabled={!total && !audioOnly} onClick={() => stepBy(-STEP)}>{audioOnly ? '−5' : `−${STEP}`}</button>
              <button className="round main" aria-label={playing ? '일시정지' : '재생'} disabled={!canPlay} onClick={playing ? pause : play}>{playing ? <IcPause /> : <IcPlay />}</button>
              <button className="round" aria-label={audioOnly ? '5초 앞으로' : `${STEP}마디 앞으로`} title={audioOnly ? '5초 앞으로' : `${STEP}마디 앞으로`} disabled={!total && !audioOnly} onClick={() => stepBy(STEP)}>{audioOnly ? '+5' : `+${STEP}`}</button>
              {audioOnly
                ? <button className={'round' + (tA != null && tB != null ? ' on' : '')} aria-label="구간 반복" title="A·B 찍기 / 반복 끄기" onClick={audioLoopTap}><IcLoop /></button>
                : <button className={'round' + (loop ? ' on' : '')} aria-label="구간 반복" title="현재 마디부터 4마디 반복" disabled={!total} onClick={loop ? clearLoop : loopHere}><IcLoop /></button>}
            </div>
            <div>
              {/* 재생 위치: 누른 채 옆으로 끌면 시간이 보이고, 손을 떼면 그 자리로 */}
              <div className={'sv-seek' + (drag != null ? ' dragging' : '')} role="slider" aria-label="재생 위치 (옆으로 끌어서 옮기기)" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(drag ?? pos)} aria-valuetext={fmt(drag ?? pos)} tabIndex={0}
                onPointerDown={e => { if (!dur) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(seekAt(e)) }}
                onPointerMove={e => { if (drag != null) setDrag(seekAt(e)) }}
                onPointerUp={e => { if (drag != null) { seekTo(seekAt(e)); setDrag(null) } }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={e => { if (e.key === 'ArrowRight') seekTo(pos + 5); if (e.key === 'ArrowLeft') seekTo(Math.max(0, pos - 5)) }}>
                <span className="track" />
                {audioOnly && tA != null && tB != null && dur > 0 && <span className="ab" style={{ left: `${tA / dur * 100}%`, width: `${(tB - tA) / dur * 100}%` }} />}
                <span className="fill" style={{ width: `${dur ? Math.min(100, (drag ?? pos) / dur * 100) : 0}%` }} />
                {dur > 0 && <span className="knob" style={{ left: `${Math.min(100, (drag ?? pos) / dur * 100)}%` }} />}
                {drag != null && <span className="bubble" style={{ left: `${drag / dur * 100}%` }}>{fmt(drag)}</span>}
              </div>
              <div className="row" style={{ marginTop: 2 }}>
                <span>{fmt(drag ?? pos)}{cur >= 0 && <> · <b style={{ color: 'var(--ink)' }}>{cur + 1}</b>/{total}마디</>}</span>
                <span>{fmt(dur)}</span>
              </div>
              {!canPlay && !midiUrl && status === 'ready' && (
                <p className="muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
                  {isPdfFile(fp) ? '이 악보는 PDF로 올라와서 보기만 돼요. 재생과 마디 이동은 MuseScore·MusicXML 파일로 올린 악보에서 돼요.' : score?.convert_error ? '이 악보는 소리 파일이 없어요.' : '소리를 만들고 있어요 (몇 분 걸려요). 악보는 먼저 보셔도 돼요.'}
                </p>
              )}
            </div>

            <div className="opt">
              <SoundPanel mode={useReal ? 'real' : 'mp3'} setMode={changeSound} hasMp3={!!audioUrl} hasMidi={!!midiUrl}
                player={playerRef.current} tracks={tracks} busy={sBusy} err={sErr} onChange={soundChanged} />
              {audioOnly ? (
                <LoopBox a={tA} b={tB} setA={setTA} setB={setTB} now={() => audioRef.current?.currentTime ?? pos}
                  go={t => { seekTo(t); if (audioRef.current?.paused) play() }} ready={canPlay} />
              ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}>
                  <span>구간 반복</span>
                  <span className="muted" style={{ fontWeight: 400 }}>{loop ? `${loop.a + 1}~${loop.b + 1}마디` : '꺼짐'}</span>
                </span>
                <div className="seg">
                  <button className={loopPick ? 'on' : ''} disabled={!total} onClick={startLoopPick}>악보에서 고르기</button>
                  <button disabled={!total} onClick={loopHere}>여기부터 {STEP}마디</button>
                  <button disabled={!loop} onClick={clearLoop}>끄기</button>
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>악보에서 마디를 누르면 그 자리부터 시작해요. 재생 전에 골라 두셔도 돼요.</p>
              </div>
              )}
              <label className="field">
                <span className="l" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700 }}><span>빠르기</span><span className="muted" style={{ fontWeight: 400 }}>{(() => {
                  // 몇 %인지 + 실제 빠르기(♩=)를 같이
                  const base = score?.tempo || midiBpm
                  const pct = score?.tempo ? Math.round(tempo / score.tempo * 100) : tempo
                  const bpm = score?.tempo ? tempo : base ? Math.round(base * tempo / 100) : null
                  return <><b style={{ color: 'var(--ink)' }}>{pct}%</b>{bpm ? <> · ♩ = <b style={{ color: 'var(--ink)' }}>{bpm}</b></> : null}{base && pct !== 100 ? ` (원래 ${base})` : ''}</>
                })()}</span></span>
                <input type="range" min={40} max={160} step={1} value={tempo} onChange={e => setTempo(Number(e.target.value))} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, cursor: useReal ? 'pointer' : 'default', opacity: useReal ? 1 : .5 }}>
                <input type="checkbox" checked={metro && useReal} disabled={!useReal} onChange={e => setMetro(e.target.checked)} style={{ width: 18, height: 18 }} />
                <span>🥁 메트로놈 같이 듣기</span>
                <span className="muted" style={{ fontWeight: 400, fontSize: 12, marginLeft: 'auto' }}>{useReal ? '빠르기에 맞춰 따라와요' : '실제 악기 소리에서 돼요'}</span>
              </label>
            </div>
          </div>

          </details>
          {/* 메트로놈·스톱워치·횟수 세기는 오른쪽 아래 떠 있는 '연습 도구' 버튼으로 (여기 따로 두지 않음) */}

        </aside>}
      </div>}

      {score && <Comments scoreId={score.id} uploaderId={score.created_by ?? null} />}

      {score && !mineScore && !(isTeacher && lastView() !== 'student') && (
        <button type="button" className="linkish muted" style={{ fontSize: 12, alignSelf: 'flex-start' }} onClick={report}>⚑ 코치님께 확인 요청</button>
      )}
    </Shell>
    </MarksProvider>
  )
}

// 재생 버튼 아이콘 (글자 기호는 글꼴마다 모양·위치가 달라 찌그러져 보여서 그림으로)
const icon = { width: '1em', height: '1em', viewBox: '0 0 24 24', 'aria-hidden': true } as const
// 세모는 그림 상자 가운데보다 1px쯤 오른쪽에 두어야 눈으로 봤을 때 가운데 (무게 중심 기준)
function IcPlay() { return <svg {...icon}><path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z" fill="currentColor" /></svg> }
function IcPause() { return <svg {...icon}><rect x="6" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" /><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2" fill="currentColor" /></svg> }
function IcStart() { return <svg {...icon}><rect x="5" y="5" width="2.6" height="14" rx="1" fill="currentColor" /><path d="M19 6.2v11.6a1 1 0 0 1-1.55.83L9.3 13.24a1.5 1.5 0 0 1 0-2.48l8.15-5.39A1 1 0 0 1 19 6.2z" fill="currentColor" /></svg> }
function IcLoop() { return <svg {...icon} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12a8 8 0 0 1 13.66-5.66L20 8.5" /><path d="M20 3.5v5h-5" /><path d="M20 12a8 8 0 0 1-13.66 5.66L4 15.5" /><path d="M4 20.5v-5h5" /></svg> }

// 변환 서버가 마디 위치(mpos)를 가끔 다른 단위(1/1800인치, 보통 1/14400인치의 8배 큰 단위)로 내보냄
// → 마디 칸이 악보 왼쪽 위 구석에 아주 작게 찍혀 '지금 위치'가 안 보임. 원래 단위로 되돌림
function fixMeasureScale(j: any) {
  const ms = j?.measures as { x: number; y: number; w: number; h: number }[] | undefined
  if (!ms?.length) return j
  const right = Math.max(...ms.map(m => m.x + m.w)), bottom = Math.max(...ms.map(m => m.y + m.h))
  if (right > 0 && right < 0.2 && bottom < 0.2 && (j.raw?.maxX ?? 0) < 40000) {
    j.measures = ms.map(m => ({ ...m, x: m.x * 8, y: m.y * 8, w: m.w * 8, h: m.h * 8 }))
  }
  return j
}
