-- 2026-12-04_site_cms.sql 되돌리기 (게시글·코치·배너 표와 그 안의 내용이 모두 지워짐 → 먼저 관리 화면이나 SQL로 내보내 두기)
-- 사진 저장 공간(site-media)의 파일은 Supabase › Storage에서 먼저 비운 뒤 버킷을 지움
drop policy if exists "site-media: admin insert" on storage.objects;
drop policy if exists "site-media: admin update" on storage.objects;
drop policy if exists "site-media: admin delete" on storage.objects;
-- delete from storage.buckets where id = 'site-media';  -- 파일을 다 비운 뒤에만
drop table if exists public.site_banners;
drop table if exists public.site_coaches;
drop sequence if exists public.site_coaches_seq;
drop table if exists public.site_posts;
drop function if exists public.site_cms_touch();
