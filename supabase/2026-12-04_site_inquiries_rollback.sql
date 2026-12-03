-- 되돌리기: 상담 신청 표와 함수 삭제 (안에 든 신청도 함께 지워짐 → 먼저 관리자 화면에서 내려받아 둘 것)
drop trigger if exists site_inquiries_before_insert on public.site_inquiries;
drop function if exists public.site_inquiries_before_insert();
drop table if exists public.site_inquiries;
