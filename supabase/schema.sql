-- 1. 음료 사전주문 테이블
create table if not exists public.drink_orders (
  participant_id integer primary key check (participant_id between 1 and 10),
  name text not null,
  drink text null,
  temperature text null check (temperature in ('HOT', 'ICE')),
  updated_at timestamptz null
);

-- 초기 참가자 10명 데이터 시드
insert into public.drink_orders (participant_id, name, drink, temperature, updated_at)
values
  (1, '차재근', null, null, null),
  (2, '최효섬', null, null, null),
  (3, '박재서', null, null, null),
  (4, '김기분', null, null, null),
  (5, '박정주', null, null, null),
  (6, '진현정', null, null, null),
  (7, '이윤진', null, null, null),
  (8, '이태규', null, null, null),
  (9, '지형준', null, null, null),
  (10, '김재희', null, null, null)
on conflict (participant_id) do nothing;

-- 2. 베스트사진 테이블
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  caption text not null check (char_length(caption) <= 120),
  image_url text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

-- 3. 사진 좋아요 테이블 (중복 방지 및 동시성 안전한 토글용)
create table if not exists public.photo_likes (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.photos(id) on delete cascade,
  voter_id text not null,
  created_at timestamptz not null default now(),
  unique (photo_id, voter_id)
);

-- 4. RLS 활성화 및 모임 앱 공개 정책 (Publishable key 사용)
alter table public.drink_orders enable row level security;
alter table public.photos enable row level security;
alter table public.photo_likes enable row level security;

drop policy if exists "Allow public read drink_orders" on public.drink_orders;
create policy "Allow public read drink_orders"
  on public.drink_orders for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public insert drink_orders" on public.drink_orders;
create policy "Allow public insert drink_orders"
  on public.drink_orders for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public update drink_orders" on public.drink_orders;
create policy "Allow public update drink_orders"
  on public.drink_orders for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "Allow public read photos" on public.photos;
create policy "Allow public read photos"
  on public.photos for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public insert photos" on public.photos;
create policy "Allow public insert photos"
  on public.photos for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public delete photos" on public.photos;
create policy "Allow public delete photos"
  on public.photos for delete
  to anon, authenticated
  using (true);

drop policy if exists "Allow public read photo_likes" on public.photo_likes;
create policy "Allow public read photo_likes"
  on public.photo_likes for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public insert photo_likes" on public.photo_likes;
create policy "Allow public insert photo_likes"
  on public.photo_likes for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public delete photo_likes" on public.photo_likes;
create policy "Allow public delete photo_likes"
  on public.photo_likes for delete
  to anon, authenticated
  using (true);

-- 5. Supabase Storage 버킷 생성 ('photos', public)
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do update set public = true;

-- Storage 객체 읽기/업로드/삭제 정책
drop policy if exists "Allow public read photos bucket" on storage.objects;
drop policy if exists "Allow public read moim-photos" on storage.objects;
create policy "Allow public read photos bucket"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'photos');

drop policy if exists "Allow public upload photos bucket" on storage.objects;
drop policy if exists "Allow public upload moim-photos" on storage.objects;
create policy "Allow public upload photos bucket"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'photos');

drop policy if exists "Allow public delete photos bucket" on storage.objects;
drop policy if exists "Allow public delete moim-photos" on storage.objects;
create policy "Allow public delete photos bucket"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'photos');
