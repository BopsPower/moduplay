-- 2026-12-04 학원 새 사이트(www.modu-music.com) 상담 신청 저장
-- 모두플레이와 같은 DB. 방문자는 '넣기'만, 보기·고치기·지우기는 관리자(is_admin)만.

create table public.site_inquiries (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 40),
  grade text not null check (char_length(grade) between 1 and 20),
  major text not null check (char_length(major) between 1 and 30),
  goal text not null check (char_length(goal) between 1 and 20),
  campus text not null check (char_length(campus) between 1 and 20),
  tel text not null check (tel ~ '^[0-9+\- ]{9,20}$'),
  message text check (message is null or char_length(message) <= 1000),
  agreed boolean not null check (agreed),
  agree_version text not null default '2026-12-04' check (char_length(agree_version) <= 20),
  page text check (page is null or char_length(page) <= 200),
  status text not null default '새 신청' check (status in ('새 신청', '연락함', '상담 예약', '등록', '보류')),
  memo text check (memo is null or char_length(memo) <= 2000),
  handled_by uuid references auth.users(id) on delete set null,
  handled_at timestamptz
);
comment on table public.site_inquiries is '학원 사이트 상담 신청. 동의 문구상 보유 1년 → 새 신청이 들어올 때 1년 지난 줄은 지움';

create index site_inquiries_created_idx on public.site_inquiries (created_at desc);
create index site_inquiries_tel_idx on public.site_inquiries (tel, created_at desc);

alter table public.site_inquiries enable row level security;

-- 방문자(로그인 안 함)·로그인 사용자 모두 '넣기'만. 처리 칸은 비워서만 넣을 수 있음
create policy "inquiries: anyone can submit" on public.site_inquiries
  for insert to anon, authenticated
  with check (status = '새 신청' and memo is null and handled_by is null and handled_at is null);

create policy "inquiries: admin read" on public.site_inquiries
  for select to authenticated using (public.is_admin());
create policy "inquiries: admin update" on public.site_inquiries
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "inquiries: admin delete" on public.site_inquiries
  for delete to authenticated using (public.is_admin());

grant insert on public.site_inquiries to anon, authenticated;
grant select, update, delete on public.site_inquiries to authenticated;

-- 장난 막기(같은 번호 10분에 3번까지) + 1년 지난 신청 지우기
create or replace function public.site_inquiries_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.site_inquiries
      where tel = new.tel and created_at > now() - interval '10 minutes') >= 3 then
    raise exception '잠시 뒤에 다시 신청해 주세요' using errcode = 'P0001';
  end if;
  delete from public.site_inquiries where created_at < now() - interval '1 year';
  return new;
end $$;
revoke all on function public.site_inquiries_before_insert() from public, anon, authenticated;

create trigger site_inquiries_before_insert
  before insert on public.site_inquiries
  for each row execute function public.site_inquiries_before_insert();
