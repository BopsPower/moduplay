-- 되돌리기: 연 악보를 다시 관리자만 보기로, 읽기 규칙·함수를 예전으로 (이미 그린 그림은 남음)
update public.scores s set visibility = 'admin' from public.scores_opened_20261205 o where s.id = o.id and s.visibility = 'students';
drop function if exists public.request_score_draw(uuid);
drop policy if exists "scores: read by visibility" on public.scores;
create policy "scores: read by visibility" on public.scores for select using (
  (select public.is_admin())
  or ((select public.is_teacher()) and visibility <> all (array['admin', 'review', 'sent']))
  or ((select public.is_teacher()) and visibility = 'review' and array[major] <@ (select public.my_majors()))
  or (created_by = (select auth.uid()))
  or (visibility <> all (array['admin', 'review']) and public.can_read_score(id))
);
-- drop table public.scores_opened_20261205;  (목록이 더 필요 없을 때)
