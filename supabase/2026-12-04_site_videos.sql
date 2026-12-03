-- 2026-12-04 학원 사이트 영상 (학원 공식 유튜브 @Modu_Music_youtube, 채널 UCHnvoQABWSJGiY5ZtYm4r_A)
-- 새 영상은 Edge Function `youtube-sync`가 채널 RSS에서 매일 가져와 '검토 대기(review)'로 넣음.
-- 관리자가 모두플레이 관리 화면(/admin/site-videos)에서 분류·코치 지정·이름 가림 후 '공개(public)'로 바꾸고
-- [사이트에 반영하기] → Edge Function `site-rebuild`가 Vercel 배포 훅을 불러 사이트를 다시 만듦.
-- 방문자(anon)는 공개 줄의 사이트용 칸만 읽을 수 있음(유튜브 원래 제목 yt_title은 못 읽음).

create table public.site_videos (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  yt_title text not null default '' check (char_length(yt_title) <= 300),
  published_at timestamptz,
  status text not null default 'review' check (status in ('review', 'public', 'hidden')),
  category text check (category is null or category in ('success', 'performance', 'ensemble', 'openmic', 'coach', 'etc')),
  title text check (title is null or char_length(title) <= 200),
  year text check (year is null or char_length(year) <= 10),
  what text check (what is null or char_length(what) <= 120),
  who text check (who is null or char_length(who) <= 40),
  coach_ids text[] not null default '{}' check (cardinality(coach_ids) <= 20),
  sort int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
comment on table public.site_videos is '학원 사이트 영상. review=검토 대기, public=사이트에 보임, hidden=숨김';
create index site_videos_status_idx on public.site_videos (status, category);

alter table public.site_videos enable row level security;

create policy "site_videos: public read" on public.site_videos
  for select to anon, authenticated using (status = 'public');
create policy "site_videos: admin read" on public.site_videos
  for select to authenticated using (public.is_admin());
create policy "site_videos: admin insert" on public.site_videos
  for insert to authenticated with check (public.is_admin());
create policy "site_videos: admin update" on public.site_videos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "site_videos: admin delete" on public.site_videos
  for delete to authenticated using (public.is_admin());

revoke all on public.site_videos from anon;
grant select (video_id, published_at, status, category, title, year, what, who, coach_ids, sort) on public.site_videos to anon;
revoke truncate, references, trigger on public.site_videos from authenticated;
grant select, insert, update, delete on public.site_videos to authenticated;

create or replace function public.site_videos_touch()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger site_videos_touch before update on public.site_videos
  for each row execute function public.site_videos_touch();

-- 지금 사이트에 있던 영상(videos.json) 그대로 공개로 옮김. sort = 지금 순서
insert into public.site_videos (video_id, yt_title, status, category, title, year, what, who, sort) values
('VpLVt_tb1bI', '2026 서울공연예술고 피아노 합격자 [유○인]', 'public', 'success', '2026 서울공연예술고 피아노 합격자 [유○인]', '2026', '서울공연예술고 피아노', '유○인', 0),
('Ac2MTWzcq1k', '2026 서울공연예술고 베이스 합격자 [심○연]', 'public', 'success', '2026 서울공연예술고 베이스 합격자 [심○연]', '2026', '서울공연예술고 베이스', '심○연', 1),
('WFAYFsF0jH8', '2026 동덕여대 베이스 합격자 [이○민]', 'public', 'success', '2026 동덕여대 베이스 합격자 [이○민]', '2026', '동덕여대 베이스', '이○민', 2),
('gPhW-BZoBjo', '2026 단국대 작곡 합격자 [최○나]', 'public', 'success', '2026 단국대 작곡 합격자 [최○나]', '2026', '단국대 작곡', '최○나', 3),
('6lg_SULnC7s', '2026 버클리음대 피아노 합격자 [서○현]', 'public', 'success', '2026 버클리음대 피아노 합격자 [서○현]', '2026', '버클리음대 작곡 전공 (피아노 실기)', '서○현', 4),
('y1Mm7y2wfAA', '2026 인천대중예술고 보컬 합격자 [안○현]', 'public', 'success', '2026 인천대중예술고 보컬 합격자 [안○현]', '2026', '인천대중예술고 보컬', '안○현', 5),
('D0d3_PKtLI8', '2025 호원대 피아노 합격자 [이○영]', 'public', 'success', '2025 호원대 피아노 합격자 [이○영]', '2025', '호원대 피아노', '이○영', 6),
('nN-A4mU8_Cw', '2025 서경대 피아노 합격자 [이○영]', 'public', 'success', '2025 서경대 피아노 합격자 [이○영]', '2025', '서경대 피아노', '이○영', 7),
('P4yBZU6hMbA', '2025 한림연예예술고 피아노 합격자 [이○아]', 'public', 'success', '2025 한림연예예술고 피아노 합격자 [이○아]', '2025', '한림연예예술고 피아노', '이○아', 8),
('D_n2bJVXNz0', '2025 안양예술고 피아노 합격자 [강○연]', 'public', 'success', '2025 안양예술고 피아노 합격자 [강○연]', '2025', '안양예술고 피아노', '강○연', 9),
('JNqJWZZ8AAQ', '2025 서울예대 · 동아방송예술대 베이스 합격자 [남○현]', 'public', 'success', '2025 서울예대 · 동아방송예술대 베이스 합격자 [남○현]', '2025', '서울예대 · 동아방송예술대 베이스', '남○현', 10),
('NOmlJ6fN14k', '2025 단국대 드럼 합격자 [이○서]', 'public', 'success', '2025 단국대 드럼 합격자 [이○서]', '2025', '단국대 드럼', '이○서', 11),
('wHp0N5duJGU', '2025 서울공연예술고 드럼 합격자 [남○현]', 'public', 'success', '2025 서울공연예술고 드럼 합격자 [남○현]', '2025', '서울공연예술고 드럼', '남○현', 12),
('nmzSDBDihb8', '2025 서울공연예술고 베이스 합격자 [김○연]', 'public', 'success', '2025 서울공연예술고 베이스 합격자 [김○연]', '2025', '서울공연예술고 베이스', '김○연', 13),
('iE6M2J62DTE', '2024 동아방송대 베이스 합격자 [전○민]', 'public', 'success', '2024 동아방송대 베이스 합격자 [전○민]', '2024', '동아방송대 베이스', '전○민', 14),
('YGMbu5hL-Ug', '2024 단국대 미디 합격자 [김○원]', 'public', 'success', '2024 단국대 미디 합격자 [김○원]', '2024', '단국대 미디', '김○원', 15),
('taolruozdxg', '2023 서경대학교, 호원대학교 2관왕 드럼 합격자 [김○훈]', 'public', 'success', '2023 서경대학교, 호원대학교 2관왕 드럼 합격자 [김○훈]', '2023', '서경대학교, 호원대학교 2관왕 드럼', '김○훈', 16),
('HK2X9OSS35Q', '2023 백제예대 보컬 합격자 [손○민]', 'public', 'success', '2023 백제예대 보컬 합격자 [손○민]', '2023', '백제예대 보컬', '손○민', 17),
('uYjjMK9Y4dk', '2023 백석예대 베이스 합격자 [전○민]', 'public', 'success', '2023 백석예대 베이스 합격자 [전○민]', '2023', '백석예대 베이스', '전○민', 18),
('znQegrWl8Ro', '2023 서서울생활과학고 보컬 합격자 [박○윤]', 'public', 'success', '2023 서서울생활과학고 보컬 합격자 [박○윤]', '2023', '서서울생활과학고 보컬', '박○윤', 19),
('FEt6rIpEjFc', '2023 백석예대 외 2관왕 피아노 합격자 [정○연]', 'public', 'success', '2023 백석예대 외 2관왕 피아노 합격자 [정○연]', '2023', '백석예대 외 2관왕 피아노', '정○연', 20),
('mJnZLyX1ltE', '2023 성신여대 피아노 합격자 [장○희]', 'public', 'success', '2023 성신여대 피아노 합격자 [장○희]', '2023', '성신여대 피아노', '장○희', 21),
('slDGX4wmP2U', '2023 백석예대 외 2관왕 피아노 합격자 [이○혜]', 'public', 'success', '2023 백석예대 외 2관왕 피아노 합격자 [이○혜]', '2023', '백석예대 외 2관왕 피아노', '이○혜', 22),
('N-u3OE-gvFA', '2023 여주대 외 4관왕 피아노 합격자 [윤○은]', 'public', 'success', '2023 여주대 외 4관왕 피아노 합격자 [윤○은]', '2023', '여주대 외 4관왕 피아노', '윤○은', 23),
('mHOuLjLxCoU', '2022 백석예대 외 3관왕 작곡 합격자 [도○아]', 'public', 'success', '2022 백석예대 외 3관왕 작곡 합격자 [도○아]', '2022', '백석예대 외 3관왕 작곡', '도○아', 24),
('Hycjf4-4MK0', '2022 서울예술대학교 작곡 합격자 [김○수]', 'public', 'success', '2022 서울예술대학교 작곡 합격자 [김○수]', '2022', '서울예술대학교 작곡', '김○수', 25),
('cBmUcEl6wOQ', '2021 호원대학교 베이스 합격자 [백○현]', 'public', 'success', '2021 호원대학교 베이스 합격자 [백○현]', '2021', '호원대학교 베이스', '백○현', 26),
('hEvAH-KVZWc', '2021 한양대학교 드럼 합격자 [박○호]', 'public', 'success', '2021 한양대학교 드럼 합격자 [박○호]', '2021', '한양대학교 드럼', '박○호', 27),
('Csqp8EDFz7Q', '2021 호원대학교 피아노 합격자 [홍○지]', 'public', 'success', '2021 호원대학교 피아노 합격자 [홍○지]', '2021', '호원대학교 피아노', '홍○지', 28),
('5q8PULeuHec', '김전심 Trio · Cissy Strut (John Scofield)', 'public', 'performance', '김전심 Trio · Cissy Strut (John Scofield)', null, null, null, 0),
('cyrhkozc6o0', '김전심 Trio · Blackout + Chank (John Scofield)', 'public', 'performance', '김전심 Trio · Blackout + Chank (John Scofield)', null, null, null, 1),
('pBo7YtQkLvw', '김전심 Trio · I Will (The Beatles)', 'public', 'performance', '김전심 Trio · I Will (The Beatles)', null, null, null, 2),
('KqdW7s6dfYY', '김전심 Trio · Sugah Daddy (D''Angelo)', 'public', 'performance', '김전심 Trio · Sugah Daddy (D''Angelo)', null, null, null, 3),
('yYk8ewE2UHk', '김전심 Trio · Chicken Grease (D''Angelo)', 'public', 'performance', '김전심 Trio · Chicken Grease (D''Angelo)', null, null, null, 4),
('QjahfA7uc5s', '김전심 Trio · Moon River (Henry Mancini)', 'public', 'performance', '김전심 Trio · Moon River (Henry Mancini)', null, null, null, 5),
('keqA5iENoN8', '김전심 Trio · 오솔길 (김전심 Trio)', 'public', 'performance', '김전심 Trio · 오솔길 (김전심 Trio)', null, null, null, 6),
('0R8cpXt5gPY', '김전심 Trio · Wee (John Scofield)', 'public', 'performance', '김전심 Trio · Wee (John Scofield)', null, null, null, 7),
('iVX4dRZLGVc', '김전심 Trio · Hottentot (John Scofield)', 'public', 'performance', '김전심 Trio · Hottentot (John Scofield)', null, null, null, 8),
('2PgcmHST-Z4', '즉흥연주 앙상블 · Chameleon (Herbie Hancock)', 'public', 'ensemble', '즉흥연주 앙상블 · Chameleon (Herbie Hancock)', null, null, null, 0),
('mOeO0p7I_tM', '즉흥연주 앙상블 · Jazz Crimes (Joshua Redman)', 'public', 'ensemble', '즉흥연주 앙상블 · Jazz Crimes (Joshua Redman)', null, null, null, 1),
('VEGoYBmHxww', '즉흥연주 앙상블 · Imperial Strut (Yellowjackets)', 'public', 'ensemble', '즉흥연주 앙상블 · Imperial Strut (Yellowjackets)', null, null, null, 2),
('MADZNVcWKio', '즉흥연주 앙상블 · Prayer for Peace (Yellowjackets)', 'public', 'ensemble', '즉흥연주 앙상블 · Prayer for Peace (Yellowjackets)', null, null, null, 3),
('Yg8MwFQHUFw', '즉흥연주 앙상블 · Red Clay (Freddie Hubbard)', 'public', 'ensemble', '즉흥연주 앙상블 · Red Clay (Freddie Hubbard)', null, null, null, 4),
('SOkYG5LOZvU', '즉흥연주 앙상블 · Happy People (Kenny Garrett)', 'public', 'ensemble', '즉흥연주 앙상블 · Happy People (Kenny Garrett)', null, null, null, 5),
('WIAieb33tr4', '즉흥연주 앙상블 · The Hornet (Yellowjackets)', 'public', 'ensemble', '즉흥연주 앙상블 · The Hornet (Yellowjackets)', null, null, null, 6),
('amiKRH6Cm_w', 'Vocal Night · 보컬 전공 최○원 · Rolling in the Deep', 'public', 'openmic', 'Vocal Night · 보컬 전공 최○원 · Rolling in the Deep', null, null, null, 0),
('X8MvMQ_koBE', 'Vocal Night · 보컬 전공 박○영 · Pretender', 'public', 'openmic', 'Vocal Night · 보컬 전공 박○영 · Pretender', null, null, null, 1),
('rqZ1ftM163o', 'Vocal Night · 보컬 전공 이○진 · Higher', 'public', 'openmic', 'Vocal Night · 보컬 전공 이○진 · Higher', null, null, null, 2),
('XK3A21ni1Rw', 'Vocal Night · 보컬 전공 박○린 · needalove', 'public', 'openmic', 'Vocal Night · 보컬 전공 박○린 · needalove', null, null, null, 3),
('gZyJJns56f0', '커버 · 최○아 · 부담이 돼 (Jung Key)', 'public', 'openmic', '커버 · 최○아 · 부담이 돼 (Jung Key)', null, null, null, 4),
('NQG3TMTTHMg', '커버 · 중학교 1학년 최○원 · Zoo (Shakira)', 'public', 'openmic', '커버 · 중학교 1학년 최○원 · Zoo (Shakira)', null, null, null, 5),
('nMROUECK_aE', '피아노 전공 이○혜 · Now or Never', 'public', 'openmic', '피아노 전공 이○혜 · Now or Never', null, null, null, 6),
('jfB1vOx-Xts', '피아노 전공 이○혜 · Joy', 'public', 'openmic', '피아노 전공 이○혜 · Joy', null, null, null, 7),
('uRUQ8QHCll4', '피아노 전공 이○혜 · Let''s Go Twins (자작곡)', 'public', 'openmic', '피아노 전공 이○혜 · Let''s Go Twins (자작곡)', null, null, null, 8),
('hl5sovxQgEo', '피아노 전공 이○혜 · Time Waits for No One (자작곡)', 'public', 'openmic', '피아노 전공 이○혜 · Time Waits for No One (자작곡)', null, null, null, 9)
on conflict (video_id) do nothing;

-- 매일 한국 시간 새벽 4시 13분에 youtube-sync 부르기 (pg_net + pg_cron)
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule('site-youtube-sync', '13 19 * * *',
  $job$ select net.http_post(url := 'https://stnyjclifmcbxeorcoje.supabase.co/functions/v1/youtube-sync', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb) $job$);
