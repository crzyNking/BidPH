/* eslint-disable @typescript-eslint/no-explicit-any */
import type { User } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

export type ApiResponse<T = any> = { data: T };

export type SupabaseAppUser = {
  userId: string;
  email?: string;
  name?: string;
  picture?: string;
};

export type SignInOptions = {
  email?: string;
  name?: string;
  provider?: 'google' | 'email';
  accountType?: 'buyer' | 'seller';
};

const toAppUser = (u: User | null): SupabaseAppUser | null => {
  if (!u) return null;
  return {
    userId: u.id,
    email: u.email,
    name:
      (u.user_metadata?.full_name as string) ||
      (u.user_metadata?.name as string) ||
      u.email?.split('@')[0] ||
      'BidPH Member',
    picture:
      (u.user_metadata?.avatar_url as string) ||
      (u.user_metadata?.picture as string) ||
      '',
  };
};

const toMs = (iso: string | null | undefined): number | null =>
  iso ? new Date(iso).getTime() : null;

const mapAuction = (row: any) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  categoryId: row.category_id,
  categoryName: row.category_name,
  condition: row.condition || undefined,
  images: Array.isArray(row.images) ? row.images : [],
  imagePaths: Array.isArray(row.image_paths) ? row.image_paths : [],
  sellerId: row.seller_id,
  sellerName: row.seller_name,
  startingBid: Number(row.starting_bid || 0),
  minIncrement: Number(row.min_increment || 50),
  currentBid: Number(row.current_bid || 0),
  highestBidderId: row.highest_bidder_id || null,
  highestBidderName: row.highest_bidder_name || null,
  bidCount: Number(row.bid_count || 0),
  durationDays: Number(row.duration_days || 7),
  startsAt: toMs(row.starts_at),
  endAt: toMs(row.end_at),
  status: row.status,
  createdAt: toMs(row.created_at) || Date.now(),
  updatedAt: toMs(row.updated_at) || Date.now(),
  winnerId: row.winner_id || null,
  winnerName: row.winner_name || null,
});

const mapProfile = (row: any) => ({
  id: row.id,
  name: row.name || '',
  email: row.email || '',
  avatarUrl: row.avatar_url || '',
  accountType: row.account_type === 'seller' ? 'seller' : 'buyer',
  phone: row.phone || '',
  phoneVerified: Boolean(row.phone_verified),
  smsAlerts: row.sms_alerts !== false,
  city: row.city || '',
  onboardingComplete: Boolean(row.onboarding_complete),
  isSuspended: Boolean(row.is_suspended),
  ratingSum: Number(row.rating_sum || 0),
  ratingCount: Number(row.rating_count || 0),
  createdAt: toMs(row.created_at) || Date.now(),
});

const mapBid = (row: any, auction?: any) => ({
  id: row.id,
  auctionId: row.auction_id,
  bidderId: row.bidder_id,
  bidderName: row.bidder_name,
  amount: Number(row.amount || 0),
  createdAt: toMs(row.created_at) || Date.now(),
  ...(auction
    ? {
        auctionTitle: auction.title,
        auctionImage: auction.images?.[0] || '',
        auctionStatus: auction.status,
        categoryName: auction.category_name,
        endAt: toMs(auction.end_at),
      }
    : {}),
});

const mapNotice = (row: any) => ({
  id: row.id,
  title: row.title,
  message: row.message,
  type: row.type,
  auctionId: row.auction_id || undefined,
  read: Boolean(row.read),
  createdAt: toMs(row.created_at) || Date.now(),
});

const makeError = (message: string, status = 400, extra?: Record<string, unknown>) => {
  const err: any = new Error(message);
  err.status = status;
  err.response = { status, data: { error: message, ...(extra || {}) } };
  return err;
};

const pendingOtpByPhone = new Map<string, string>();

const handle = async (
  method: string,
  url: string,
  data?: any,
  config?: any
): Promise<ApiResponse<any>> => {
  const sb = getSupabase();
  const [pathname, search = ''] = url.split('?');
  const query = new URLSearchParams(search);
  const params = config?.params || {};
  const getParam = (key: string) => String(params[key] ?? query.get(key) ?? '');

  if (pathname === '/api/categories') {
    const { data: rows, error } = await sb
      .from('categories')
      .select('*')
      .eq('active', true)
      .order('name');
    if (error) throw makeError(error.message, 500);
    return { data: rows || [] };
  }

  if (pathname === '/api/session') {
    const { data: authData, error: authErr } = await sb.auth.getUser();
    if (authErr || !authData.user) throw makeError('unauthenticated', 401);
    const { data: prof, error: profErr } = await sb
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();
    if (profErr) throw makeError(profErr.message, 500);
    const profile = prof
      ? mapProfile(prof)
      : {
          id: authData.user.id,
          name: toAppUser(authData.user)?.name || '',
          email: authData.user.email || '',
          avatarUrl: toAppUser(authData.user)?.picture || '',
          accountType: 'buyer' as const,
          phone: '',
          phoneVerified: false,
          smsAlerts: true,
          city: '',
          onboardingComplete: false,
          isSuspended: false,
          ratingSum: 0,
          ratingCount: 0,
          createdAt: Date.now(),
        };
    return {
      data: {
        user: {
          userId: authData.user.id,
          email: authData.user.email || profile.email,
          name: profile.name || toAppUser(authData.user)?.name || '',
          picture: profile.avatarUrl || toAppUser(authData.user)?.picture || '',
        },
        profile,
        staffRole: prof?.staff_role || null,
        isAdmin: prof?.staff_role === 'admin',
      },
    };
  }

  if (pathname === '/api/profile' && method === 'PUT') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof data?.name === 'string') patch.name = data.name.trim();
    if (data?.accountType === 'buyer' || data?.accountType === 'seller')
      patch.account_type = data.accountType;
    if (typeof data?.phone === 'string') patch.phone = data.phone.trim();
    if (typeof data?.city === 'string') patch.city = data.city.trim();
    if (typeof data?.smsAlerts === 'boolean') patch.sms_alerts = data.smsAlerts;
    if (data?.onboardingComplete === true) patch.onboarding_complete = true;

    const { data: saved, error } = await sb
      .from('profiles')
      .update(patch)
      .eq('id', authData.user.id)
      .select()
      .single();
    if (error) throw makeError(error.message, 400);
    return { data: { profile: mapProfile(saved) } };
  }

  if (pathname === '/api/sms/send-otp' && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const phone = String(data?.phone || '').trim();
    if (!phone) throw makeError('Phone number is required', 400);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    pendingOtpByPhone.set(phone, code);
    const { error } = await sb.functions.invoke('send-sms', {
      body: {
        to: phone,
        type: 'otp',
        message: `Your BidPH verification code is ${code}. Valid for 10 minutes.`,
      },
    });
    if (error) throw makeError(error.message || 'Failed to send SMS', 502);
    return { data: { ok: true } };
  }

  if (pathname === '/api/sms/verify-otp' && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const phone = String(data?.phone || '').trim();
    const code = String(data?.code || '').trim();
    if (!phone || !code) throw makeError('Phone and verification code are required', 400);
    if (pendingOtpByPhone.get(phone) !== code) {
      throw makeError('Invalid verification code', 400);
    }
    pendingOtpByPhone.delete(phone);
    const { data: saved, error } = await sb
      .from('profiles')
      .update({ phone, phone_verified: true, updated_at: new Date().toISOString() })
      .eq('id', authData.user.id)
      .select()
      .single();
    if (error) throw makeError(error.message, 400);
    return { data: { ok: true, profile: mapProfile(saved) } };
  }

  if (pathname === '/api/auctions' && method === 'GET') {
    const status = getParam('status') === 'ended' ? 'ended' : 'active';
    const q = getParam('q').trim();
    const category = getParam('category');
    const min = Number(getParam('minPrice') || 0);
    const max = Number(getParam('maxPrice') || 0);
    const sort = getParam('sort') || 'ending';

    let req = sb.from('auctions').select('*').eq('status', status);
    if (category) req = req.eq('category_id', category);
    if (min) req = req.gte('current_bid', min);
    if (max) req = req.lte('current_bid', max);
    if (q) req = req.or(`title.ilike.%${q}%,description.ilike.%${q}%`);

    if (sort === 'newest') req = req.order('created_at', { ascending: false });
    else if (sort === 'popular') req = req.order('bid_count', { ascending: false });
    else if (sort === 'price-low') req = req.order('current_bid', { ascending: true });
    else if (sort === 'price-high') req = req.order('current_bid', { ascending: false });
    else req = req.order('end_at', { ascending: true });

    const { data: rows, error } = await req.limit(100);
    if (error) throw makeError(error.message, 500);
    return { data: (rows || []).map(mapAuction) };
  }

  if (pathname === '/api/auctions' && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const { data: prof } = await sb
      .from('profiles')
      .select('name')
      .eq('id', authData.user.id)
      .single();
    const { data: cat } = await sb
      .from('categories')
      .select('name')
      .eq('id', data.categoryId)
      .maybeSingle();

    const durationDays = Math.max(1, Math.min(30, Number(data.durationDays || 7)));
    const startsAt = new Date();
    const endAt = new Date(startsAt.getTime() + durationDays * 86_400_000);
    const startingBid = Math.round(Number(data.startingBid || 500));
    const minIncrement = Math.round(Number(data.minIncrement || 50));

    const { data: created, error } = await sb
      .from('auctions')
      .insert({
        title: String(data.title || '').trim(),
        description: String(data.description || '').trim(),
        category_id: data.categoryId,
        category_name: cat?.name || 'General',
        condition: typeof data.condition === 'string' && data.condition.trim()
          ? data.condition.trim().slice(0, 40)
          : null,
        images: Array.isArray(data.images) ? data.images : [],
        image_paths: Array.isArray(data.imagePaths) ? data.imagePaths : [],
        seller_id: authData.user.id,
        seller_name: prof?.name || authData.user.email || 'Seller',
        starting_bid: startingBid,
        min_increment: minIncrement,
        current_bid: startingBid,
        duration_days: durationDays,
        starts_at: startsAt.toISOString(),
        end_at: endAt.toISOString(),
        status: 'active',
      })
      .select()
      .single();
    if (error) throw makeError(error.message, 400);
    return { data: mapAuction(created) };
  }

  const auctionMatch = pathname.match(/^\/api\/auctions\/([^/]+)$/);
  if (auctionMatch) {
    const id = auctionMatch[1];
    if (method === 'PUT') {
      const { data: updated, error } = await sb
        .from('auctions')
        .update({
          ...(data?.title ? { title: data.title } : {}),
          ...(data?.description ? { description: data.description } : {}),
          ...(typeof data?.condition === 'string'
            ? { condition: data.condition.trim() || null }
            : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();
      if (error) throw makeError(error.message, 400);
      return { data: mapAuction(updated) };
    }
    const { data: row, error } = await sb
      .from('auctions')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error || !row) throw makeError('auction_not_found', 404);
    const { data: sellerProf } = await sb
      .from('profiles')
      .select('*')
      .eq('id', row.seller_id)
      .maybeSingle();
    const ratingCount = Number(sellerProf?.rating_count || 0);
    const ratingSum = Number(sellerProf?.rating_sum || 0);
    return {
      data: {
        auction: mapAuction(row),
        seller: {
          id: row.seller_id,
          name: sellerProf?.name || row.seller_name,
          avatarUrl: sellerProf?.avatar_url || '',
          ratingAverage: ratingCount ? Number((ratingSum / ratingCount).toFixed(1)) : 0,
          ratingCount,
          memberSince: toMs(sellerProf?.created_at) || Date.now(),
        },
      },
    };
  }

  const bidsMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bids$/);
  if (bidsMatch) {
    const { data: rows, error } = await sb
      .from('bids')
      .select('*')
      .eq('auction_id', bidsMatch[1])
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw makeError(error.message, 500);
    return { data: (rows || []).map(r => mapBid(r)) };
  }

  const bidMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/bid$/);
  if (bidMatch && method === 'POST') {
    const auctionId = bidMatch[1];
    const { data: result, error } = await sb.rpc('place_bid', {
      p_auction_id: auctionId,
      p_amount: Number(data.amount),
      p_request_id: String(data.requestId || crypto.randomUUID()),
    });
    if (error) {
      const msg = error.message || 'bid_failed';
      if (msg.startsWith('bid_too_low:')) {
        const minimumBid = Number(msg.split(':')[1] || 0);
        throw makeError('bid_too_low', 400, { minimumBid });
      }
      throw makeError(msg, 400);
    }
    if (result?.ok === false) {
      throw makeError(String(result.error || 'bid_failed'), 400);
    }

    // Best-effort SMS outbid alert if previous bidder opted in with a phone number.
    if (result?.previousBidderId) {
      void sb
        .from('profiles')
        .select('phone, sms_alerts')
        .eq('id', result.previousBidderId)
        .maybeSingle()
        .then(({ data: prev }) => {
          if (prev?.phone && prev?.sms_alerts) {
            return sb.functions.invoke('send-sms', {
              body: {
                to: prev.phone,
                type: 'outbid',
                message: `BidPH Alert: You were outbid at ₱${Number(data.amount).toLocaleString('en-PH')}. Open BidPH to place a higher bid.`,
              },
            });
          }
          return undefined;
        });
    }
    return { data: result };
  }

  const messagesMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/messages$/);
  if (messagesMatch) {
    const auctionId = messagesMatch[1];
    if (method === 'GET') {
      const { data: rows, error } = await sb
        .from('auction_messages')
        .select('*')
        .eq('auction_id', auctionId)
        .order('created_at', { ascending: true });
      if (error) throw makeError(error.message, 403);
      return {
        data: (rows || []).map(r => ({
          id: r.id,
          auctionId: r.auction_id,
          senderId: r.sender_id,
          senderName: r.sender_name,
          text: r.text,
          createdAt: toMs(r.created_at) || Date.now(),
        })),
      };
    }
    if (method === 'POST') {
      const { data: authData } = await sb.auth.getUser();
      if (!authData.user) throw makeError('unauthenticated', 401);
      const { data: prof } = await sb
        .from('profiles')
        .select('name')
        .eq('id', authData.user.id)
        .single();
      const { data: inserted, error } = await sb
        .from('auction_messages')
        .insert({
          auction_id: auctionId,
          sender_id: authData.user.id,
          sender_name: prof?.name || authData.user.email || 'User',
          text: String(data?.text || '').trim(),
        })
        .select()
        .single();
      if (error) throw makeError(error.message, 400);
      return {
        data: {
          id: inserted.id,
          auctionId: inserted.auction_id,
          senderId: inserted.sender_id,
          senderName: inserted.sender_name,
          text: inserted.text,
          createdAt: toMs(inserted.created_at) || Date.now(),
        },
      };
    }
  }

  const contactMatch = pathname.match(/^\/api\/auctions\/([^/]+)\/contact$/);
  if (contactMatch && method === 'GET') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const { data: auc } = await sb
      .from('auctions')
      .select('*')
      .eq('id', contactMatch[1])
      .single();
    if (!auc) throw makeError('auction_not_found', 404);
    const isSeller = auc.seller_id === authData.user.id;
    const isWinner = auc.winner_id === authData.user.id;
    if (!isSeller && !isWinner) throw makeError('forbidden', 403);
    const counterpartyId = isSeller ? auc.winner_id : auc.seller_id;
    if (!counterpartyId) return { data: null };
    const { data: cp } = await sb
      .from('profiles')
      .select('id, name, email, phone, city')
      .eq('id', counterpartyId)
      .single();
    return {
      data: {
        role: isSeller ? 'winner' : 'seller',
        id: counterpartyId,
        name: cp?.name || (isSeller ? auc.winner_name : auc.seller_name),
        email: cp?.email || '',
        phone: cp?.phone || '',
        city: cp?.city || 'Philippines',
      },
    };
  }

  if (pathname === '/api/me/listings') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: [] };
    const { data: rows } = await sb
      .from('auctions')
      .select('*')
      .eq('seller_id', authData.user.id)
      .order('created_at', { ascending: false });
    return { data: (rows || []).map(mapAuction) };
  }

  if (pathname === '/api/me/bids') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: [] };
    const { data: rows } = await sb
      .from('bids')
      .select('*, auctions(*)')
      .eq('bidder_id', authData.user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    return { data: (rows || []).map((r: any) => mapBid(r, r.auctions)) };
  }

  if (pathname === '/api/me/wins') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: [] };
    const { data: rows } = await sb
      .from('auctions')
      .select('*')
      .eq('status', 'ended')
      .eq('winner_id', authData.user.id)
      .order('end_at', { ascending: false });
    return { data: (rows || []).map(mapAuction) };
  }

  if (pathname === '/api/me/watchlist') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: [] };
    const { data: rows } = await sb
      .from('watchlist')
      .select('auctions(*)')
      .eq('user_id', authData.user.id);
    return {
      data: (rows || [])
        .map((r: any) => r.auctions)
        .filter(Boolean)
        .map(mapAuction),
    };
  }

  if (pathname.startsWith('/api/watchlist/')) {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const auctionId = pathname.split('/').pop() || '';
    if (method === 'DELETE') {
      await sb
        .from('watchlist')
        .delete()
        .eq('user_id', authData.user.id)
        .eq('auction_id', auctionId);
    } else {
      await sb
        .from('watchlist')
        .upsert({ user_id: authData.user.id, auction_id: auctionId });
    }
    return { data: { ok: true } };
  }

  if (pathname === '/api/me/notifications') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: [] };
    const { data: rows } = await sb
      .from('notifications')
      .select('*')
      .eq('user_id', authData.user.id)
      .order('created_at', { ascending: false })
      .limit(40);
    return { data: (rows || []).map(mapNotice) };
  }

  if (pathname.startsWith('/api/me/notifications')) {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return { data: { ok: true } };
    if (pathname.endsWith('read-all')) {
      await sb
        .from('notifications')
        .update({ read: true })
        .eq('user_id', authData.user.id);
    } else {
      const id = pathname.split('/')[4];
      if (id) {
        await sb
          .from('notifications')
          .update({ read: true })
          .eq('id', id)
          .eq('user_id', authData.user.id);
      }
    }
    return { data: { ok: true } };
  }

  if (pathname === '/api/uploads' && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const base64 = String(data?.base64 || '');
    const contentType = String(data?.contentType || 'image/jpeg');
    const binary = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const filePath = `${authData.user.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.jpg`;
    const { error } = await sb.storage
      .from('auction-images')
      .upload(filePath, binary, { contentType, upsert: false });
    if (error) throw makeError(error.message, 500);
    const { data: pub } = sb.storage.from('auction-images').getPublicUrl(filePath);
    return { data: { path: filePath, previewUrl: pub.publicUrl } };
  }

  if (pathname.startsWith('/api/sellers/')) {
    const sellerId = pathname.split('/').pop() || '';
    const [{ data: prof }, { data: sellerAuctions }, { data: fb }] = await Promise.all([
      sb.from('profiles').select('*').eq('id', sellerId).maybeSingle(),
      sb.from('auctions').select('*').eq('seller_id', sellerId).order('created_at', { ascending: false }),
      sb.from('feedback').select('*').eq('seller_id', sellerId).order('created_at', { ascending: false }),
    ]);
    const list = (sellerAuctions || []).map(mapAuction);
    const ratingCount = Number(prof?.rating_count || 0);
    const ratingSum = Number(prof?.rating_sum || 0);
    return {
      data: {
        id: sellerId,
        name: prof?.name || 'BidPH Seller',
        avatarUrl: prof?.avatar_url || '',
        ratingAverage: ratingCount ? Number((ratingSum / ratingCount).toFixed(1)) : 0,
        ratingCount,
        memberSince: toMs(prof?.created_at) || Date.now(),
        completedSales: list.filter(i => i.status === 'ended').length,
        activeListings: list.filter(i => i.status === 'active').length,
        listings: list,
        feedback: (fb || []).map(r => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          createdAt: toMs(r.created_at) || Date.now(),
          auctionTitle: r.auction_title,
        })),
      },
    };
  }

  if (/^\/api\/auctions\/[^/]+\/feedback$/.test(pathname) && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    const auctionId = pathname.split('/')[3];
    const { data: auc } = await sb.from('auctions').select('seller_id, title').eq('id', auctionId).single();
    if (auc) {
      await sb.from('feedback').insert({
        auction_id: auctionId,
        seller_id: auc.seller_id,
        buyer_id: authData.user.id,
        rating: Number(data?.rating || 5),
        comment: String(data?.comment || ''),
        auction_title: auc.title,
      });
    }
    return { data: { ok: true } };
  }

  if (/^\/api\/auctions\/[^/]+\/report$/.test(pathname) && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    await sb.from('reports').insert({
      auction_id: pathname.split('/')[3],
      reporter_id: authData.user.id,
      reason: String(data?.reason || 'Other'),
      details: String(data?.details || ''),
    });
    return { data: { ok: true } };
  }

  if (/^\/api\/auctions\/[^/]+\/disputes$/.test(pathname) && method === 'POST') {
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw makeError('unauthenticated', 401);
    await sb.from('disputes').insert({
      auction_id: pathname.split('/')[3],
      opener_id: authData.user.id,
      reason: String(data?.reason || ''),
      details: String(data?.details || ''),
    });
    return { data: { ok: true } };
  }

  if (pathname.startsWith('/api/admin/')) {
    return { data: [] };
  }

  return { data: { ok: true } };
};

function createHttpClient() {
  return {
    get: <T = any>(url: string, config?: any) =>
      handle('GET', url, undefined, config) as Promise<ApiResponse<T>>,
    post: <T = any>(url: string, data?: any, config?: any) =>
      handle('POST', url, data, config) as Promise<ApiResponse<T>>,
    put: <T = any>(url: string, data?: any, config?: any) =>
      handle('PUT', url, data, config) as Promise<ApiResponse<T>>,
    delete: <T = any>(url: string, config?: any) =>
      handle('DELETE', url, undefined, config) as Promise<ApiResponse<T>>,
    patch: <T = any>(url: string, data?: any, config?: any) =>
      handle('PATCH', url, data, config) as Promise<ApiResponse<T>>,
  };
}

const api = createHttpClient();

const auth = {
  getUser: async (): Promise<SupabaseAppUser | null> => {
    const { data } = await getSupabase().auth.getUser();
    return toAppUser(data.user);
  },
  signInWithPassword: async (email: string, password: string) => {
    const { error } = await getSupabase().auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  },
  signUpWithPassword: async (
    email: string,
    password: string,
    metadata?: Record<string, unknown>
  ) => {
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: metadata,
      },
    });
    if (error) throw error;
    return { needsEmailConfirmation: !data.session };
  },
  resetPasswordForEmail: async (email: string, redirectTo: string) => {
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (error) throw error;
  },
  updatePassword: async (password: string) => {
    const { error } = await getSupabase().auth.updateUser({ password });
    if (error) throw error;
  },
  signInWithRedirect: async (options?: SignInOptions) => {
    const sb = getSupabase();
    if (options?.provider === 'email' && options.email) {
      const { error } = await sb.auth.signInWithOtp({
        email: options.email,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            name: options.name || undefined,
            accountType: options.accountType || 'buyer',
          },
        },
      });
      if (error) throw error;
      return;
    }
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
  },
  signOut: async () => {
    await getSupabase().auth.signOut();
  },
  onAuthStateChanged: (
    callback: (user: SupabaseAppUser | null, event?: string) => void
  ) => {
    const sb = getSupabase();
    void sb.auth.getUser().then(({ data }) => callback(toAppUser(data.user)));
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      callback(toAppUser(session?.user ?? null), event);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  },
};

const ws = {
  connect: (_options?: any) => {
    const sb = getSupabase();
    const handlers = new Set<(message: unknown) => void>();
    const channel = sb
      .channel('bidph-live-' + Math.random().toString(36).slice(2, 8))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bids' },
        payload => {
          const b = payload.new as any;
          handlers.forEach(h =>
            h({
              type: 'bid_placed',
              auctionId: b.auction_id,
              currentBid: b.amount,
              highestBidderId: b.bidder_id,
              highestBidderName: b.bidder_name,
            })
          );
        }
      )
      .subscribe();

    return {
      connectionId: 'supabase-realtime' as string | null,
      ready: Promise.resolve(),
      onMessage: (handler: (message: unknown) => void) => {
        handlers.add(handler);
      },
      onClose: (_handler: () => void) => undefined,
      onError: (_handler: () => void) => undefined,
      disconnect: () => {
        handlers.clear();
        void sb.removeChannel(channel);
      },
    };
  },
};

const notifications = {
  subscribe: () => Promise.resolve(),
  onMessage: (handler: () => void) => {
    const sb = getSupabase();
    const channel = sb
      .channel('bidph-notices-' + Math.random().toString(36).slice(2, 8))
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        () => handler()
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  },
};

export const isDemoMode = false;
export { api, auth, notifications, ws };
export default { api, auth, notifications, ws, isDemoMode };
