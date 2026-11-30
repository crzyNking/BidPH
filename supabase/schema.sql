-- BidPH Real-Mode Supabase Database Schema
-- Run this in your Supabase SQL Editor (https://app.supabase.com -> SQL Editor)

-- 1. Extensions
create extension if not exists "pgcrypto";

-- 2. Profiles (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null default '',
  avatar_url text not null default '',
  account_type text not null default 'buyer' check (account_type in ('buyer', 'seller')),
  phone text not null default '',
  phone_verified boolean not null default false,
  sms_alerts boolean not null default true,
  city text not null default '',
  onboarding_complete boolean not null default false,
  is_suspended boolean not null default false,
  staff_role text default null check (staff_role in ('admin', 'moderator', null)),
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auto-create profile when a new user signs up via Google OAuth or Email
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, avatar_url, account_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, 'user'), '@', 1)),
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', ''),
    case when (new.raw_user_meta_data->>'accountType') = 'seller' then 'seller' else 'buyer' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Categories
create table if not exists public.categories (
  id text primary key,
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.categories (id, name, active) values
  ('cat-electronics', 'Electronics', true),
  ('cat-home', 'Home & Living', true),
  ('cat-fashion', 'Fashion', true),
  ('cat-collectibles', 'Collectibles', true),
  ('cat-art', 'Art & Prints', true),
  ('cat-music', 'Music & Media', true)
on conflict (id) do nothing;

-- 4. Auctions
create table if not exists public.auctions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  category_id text not null references public.categories(id),
  category_name text not null,
  condition text,
  images text[] not null default '{}',
  image_paths text[] not null default '{}',
  seller_id uuid not null references public.profiles(id) on delete cascade,
  seller_name text not null,
  starting_bid integer not null check (starting_bid > 0),
  min_increment integer not null default 50 check (min_increment > 0),
  current_bid integer not null,
  highest_bidder_id uuid references public.profiles(id),
  highest_bidder_name text,
  bid_count integer not null default 0,
  duration_days integer not null default 7 check (duration_days between 1 and 30),
  starts_at timestamptz,
  end_at timestamptz,
  status text not null default 'active' check (status in ('pending', 'active', 'ended', 'rejected', 'removed')),
  winner_id uuid references public.profiles(id),
  winner_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add this column for deployments that predate structured listing conditions.
alter table public.auctions
  add column if not exists condition text;

-- 5. Bids
create table if not exists public.bids (
  id text primary key,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  bidder_id uuid not null references public.profiles(id) on delete cascade,
  bidder_name text not null,
  amount integer not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- 6. Watchlist
create table if not exists public.watchlist (
  user_id uuid not null references public.profiles(id) on delete cascade,
  auction_id uuid not null references public.auctions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, auction_id)
);

-- 7. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info',
  auction_id uuid references public.auctions(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 8. Handover Messages (Winner <-> Seller)
create table if not exists public.auction_messages (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  text text not null,
  created_at timestamptz not null default now()
);

-- 9. Feedback, Reports, Disputes
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  auction_title text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text not null default '',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  auction_id uuid not null references public.auctions(id) on delete cascade,
  opener_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text not null default '',
  status text not null default 'open',
  created_at timestamptz not null default now()
);

-- 10. Atomic Bidding RPC (with 60s Anti-Snipe & Outbid Notifications)
create or replace function public.place_bid(
  p_auction_id uuid,
  p_amount integer,
  p_request_id text
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_auction public.auctions%rowtype;
  v_min_bid integer;
  v_now timestamptz := now();
  v_extended boolean := false;
  v_new_end_at timestamptz;
  v_prev_bidder uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select * into v_profile from public.profiles where id = v_user_id;
  if not found then
    raise exception 'profile_not_found';
  end if;
  if v_profile.is_suspended then
    raise exception 'account_suspended';
  end if;

  select * into v_auction from public.auctions where id = p_auction_id for update;
  if not found then
    raise exception 'auction_not_found';
  end if;
  if v_auction.seller_id = v_user_id then
    raise exception 'sellers_cannot_bid_on_own_listings';
  end if;
  if v_auction.status = 'active' and v_auction.end_at is not null and v_auction.end_at <= v_now then
    update public.auctions
    set
      status = 'ended',
      winner_id = v_auction.highest_bidder_id,
      winner_name = v_auction.highest_bidder_name,
      updated_at = v_now
    where id = v_auction.id;
    return jsonb_build_object(
      'ok', false,
      'error', 'auction_is_not_live'
    );
  end if;
  if v_auction.status <> 'active' or v_auction.end_at is null or v_auction.end_at <= v_now then
    raise exception 'auction_is_not_live';
  end if;
  if v_auction.highest_bidder_id = v_user_id then
    raise exception 'already_leading_this_auction';
  end if;

  v_min_bid := case
    when v_auction.bid_count = 0 then v_auction.starting_bid
    else v_auction.current_bid + v_auction.min_increment
  end;

  if p_amount < v_min_bid then
    raise exception 'bid_too_low:%', v_min_bid;
  end if;

  v_prev_bidder := v_auction.highest_bidder_id;
  if v_auction.end_at - v_now <= interval '60 seconds' then
    v_extended := true;
    v_new_end_at := v_now + interval '60 seconds';
  else
    v_new_end_at := v_auction.end_at;
  end if;

  insert into public.bids (id, auction_id, bidder_id, bidder_name, amount, created_at)
  values (p_request_id, p_auction_id, v_user_id, coalesce(nullif(v_profile.name, ''), 'Bidder'), p_amount, v_now);

  update public.auctions
  set
    current_bid = p_amount,
    highest_bidder_id = v_user_id,
    highest_bidder_name = coalesce(nullif(v_profile.name, ''), 'Bidder'),
    bid_count = bid_count + 1,
    end_at = v_new_end_at,
    updated_at = v_now
  where id = p_auction_id;

  if v_prev_bidder is not null and v_prev_bidder <> v_user_id then
    insert into public.notifications (user_id, title, message, type, auction_id)
    values (
      v_prev_bidder,
      'You were outbid',
      format('A new bid of ₱%s was placed on %s.', p_amount, v_auction.title),
      'outbid',
      p_auction_id
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'extended', v_extended,
    'currentBid', p_amount,
    'endAt', extract(epoch from v_new_end_at) * 1000,
    'previousBidderId', v_prev_bidder
  );
end;
$$;

-- 11. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.auctions enable row level security;
alter table public.bids enable row level security;
alter table public.watchlist enable row level security;
alter table public.notifications enable row level security;
alter table public.auction_messages enable row level security;
alter table public.feedback enable row level security;
alter table public.reports enable row level security;
alter table public.disputes enable row level security;

create policy "Public read profiles" on public.profiles for select using (true);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Public read categories" on public.categories for select using (true);
create policy "Public read auctions" on public.auctions for select using (true);
create policy "Authenticated create auctions" on public.auctions for insert with check (auth.uid() = seller_id);
create policy "Sellers update own auctions" on public.auctions for update using (auth.uid() = seller_id);

create policy "Public read bids" on public.bids for select using (true);
create policy "Users manage own watchlist" on public.watchlist for all using (auth.uid() = user_id);
create policy "Users read/update own notifications" on public.notifications for all using (auth.uid() = user_id);

create policy "Auction participants read messages" on public.auction_messages
  for select using (
    exists (
      select 1 from public.auctions a
      where a.id = auction_id and (a.seller_id = auth.uid() or a.winner_id = auth.uid())
    )
  );
create policy "Auction participants send messages" on public.auction_messages
  for insert with check (
    auth.uid() = sender_id and exists (
      select 1 from public.auctions a
      where a.id = auction_id and (a.seller_id = auth.uid() or a.winner_id = auth.uid())
    )
  );

create policy "Public read feedback" on public.feedback for select using (true);
create policy "Buyers create feedback" on public.feedback for insert with check (auth.uid() = buyer_id);
create policy "Users create reports" on public.reports for insert with check (auth.uid() = reporter_id);
create policy "Users create disputes" on public.disputes for insert with check (auth.uid() = opener_id);

-- 12. Enable Realtime on key tables
alter publication supabase_realtime add table public.auctions;
alter publication supabase_realtime add table public.bids;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.auction_messages;

-- 13. Storage bucket for listing images
insert into storage.buckets (id, name, public)
values ('auction-images', 'auction-images', true)
on conflict (id) do nothing;

create policy "Public view auction images" on storage.objects
  for select using (bucket_id = 'auction-images');
create policy "Authenticated upload auction images" on storage.objects
  for insert with check (bucket_id = 'auction-images' and auth.role() = 'authenticated');
