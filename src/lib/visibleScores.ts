import { supabase, type Score } from './supabase'
import { cacheGet, cacheSet } from './idbCache'

// 자료실·악보 목록: 코치·학생에게 열린 악보 전부 (원장님 2026-12-05 관리자 전용 악보 1.2만 개를 열어 1.4만 개 가까이)
// - 이 기기에 지난번 목록을 기억해 두었다가 먼저 보여 주고(onCached), 새 목록은 뒤에서 받아 바꿈
// - 1,000줄씩 나눠 받음: 첫 장에서 전체 수를 알고, 나머지는 4장씩 한꺼번에
// - 받는 사이 악보가 늘거나 줄어 겹친 줄은 id로 하나만 남김
const KEY = 'visible-scores-v1'
const base = (count = false) => supabase.from('scores')
  .select('*', count ? { count: 'exact' } : undefined)
  .not('visibility', 'in', '(admin,review,sent)')
  .order('created_at', { ascending: false }).order('id')

export async function loadVisibleScores(onCached?: (rows: Score[]) => void): Promise<{ data: Score[]; error: unknown }> {
  const uid = (await supabase.auth.getSession()).data.session?.user.id ?? 'anon'
  const key = `${KEY}:${uid}`
  if (onCached) {
    const c = await cacheGet<{ rows: Score[] }>(key)
    if (c?.rows?.length) onCached(c.rows)
  }
  const PAGE = 1000
  const first = await base(true).range(0, PAGE - 1)
  if (first.error) return { data: [], error: first.error }
  const rows: Score[] = [...((first.data ?? []) as Score[])]
  const total = first.count ?? rows.length
  const starts: number[] = []
  for (let from = PAGE; from < total; from += PAGE) starts.push(from)
  for (let i = 0; i < starts.length; i += 4) {
    const parts = await Promise.all(starts.slice(i, i + 4).map(from => base().range(from, from + PAGE - 1)))
    for (const p of parts) {
      if (p.error) return { data: rows, error: p.error }
      rows.push(...((p.data ?? []) as Score[]))
    }
  }
  const seen = new Set<string>()
  const out = rows.filter(r => (seen.has(r.id) ? false : (seen.add(r.id), true)))
  void cacheSet(key, { at: Date.now(), rows: out })
  return { data: out, error: null }
}
