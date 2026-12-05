-- 2026-12-05 관리자만 보던 악보(사운드슬라이스·나눈 파트, 약 1.2만 개)를 코치·학생에게 열기 — 원장님 "코치와 학생에게 여는거야", (주)고파 허락 받음, '처음 열 때 그리기'
-- 1) 학생 자료실이 1.4만 줄이 돼도 빠르도록 읽기 규칙에 가벼운 조건을 앞에 둠 (뜻은 그대로: 학생은 숨기지 않은 'students'·'public' 악보)
-- 2) 처음 여는 사람이 '변환 보류(hold)' 악보의 그림 만들기를 부탁하는 함수 (볼 수 있는 사람만, 관리자 전용·검토 중은 제외)
-- 3) 공개 범위 바꾸기 전 목록을 남김 (되돌리기용)

drop policy if exists "scores: read by visibility" on public.scores;
create policy "scores: read by visibility" on public.scores for select using (
  (select public.is_admin())
  or ((select public.is_teacher()) and visibility <> all (array['admin', 'review', 'sent']))
  or ((select public.is_teacher()) and visibility = 'review' and array[major] <@ (select public.my_majors()))
  or (created_by = (select auth.uid()))
  or ((select public.my_student_id()) is not null and not hidden and visibility = any (array['students', 'public']))
  or (visibility <> all (array['admin', 'review', 'students', 'public']) and public.can_read_score(id))
);

create or replace function public.request_score_draw(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if auth.uid() is null or not public.can_read_score(p_id) then return 'denied'; end if;
  update public.scores set convert_status = 'pending', convert_error = null
   where id = p_id and convert_status = 'hold' and visibility not in ('admin', 'review');
  if found then return 'pending'; end if;
  select convert_status into st from public.scores where id = p_id;
  return case when st in ('pending', 'converting') then 'busy' else coalesce(st, 'none') end;
end $$;
revoke execute on function public.request_score_draw(uuid) from public, anon;
grant execute on function public.request_score_draw(uuid) to authenticated;

create table if not exists public.scores_opened_20261205 (id uuid primary key);
alter table public.scores_opened_20261205 enable row level security; -- 아무도 못 읽음(관리용)
insert into public.scores_opened_20261205 (id)
  select id from public.scores where visibility = 'admin' and not hidden and kind is distinct from '교재'
  on conflict do nothing;
update public.scores s set visibility = 'students' from public.scores_opened_20261205 o where s.id = o.id and s.visibility = 'admin';
