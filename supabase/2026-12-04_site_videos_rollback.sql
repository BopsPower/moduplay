-- site_videos 되돌리기 (영상 분류·코치 지정 기록이 지워지므로 먼저 필요한 것은 내려받을 것)
select cron.unschedule('site-youtube-sync') where exists (select 1 from cron.job where jobname = 'site-youtube-sync');
drop table if exists public.site_videos;
drop function if exists public.site_videos_touch();
-- pg_cron, pg_net 확장은 다른 곳에서 쓰지 않으면 그대로 두어도 무해
