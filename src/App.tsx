import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Command,
  Eye,
  EyeOff,
  Gavel,
  Heart,
  ImagePlus,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  SearchX,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Tag,
  Timer,
  Trash2,
  Trophy,
  UploadCloud,
  User,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { api, auth, isDemoMode, notifications, ws } from '@appdeploy/client';
import { getAppRouteFromHash } from './lib/app-route';
import { isClosingWithin15Minutes } from './lib/auction-filters';
import { isSupabaseConfigured } from './lib/supabase';

type UserInfo = {
  userId: string;
  email: string;
  name: string;
  picture?: string;
};
type Profile = {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  accountType: 'buyer' | 'seller';
  phone?: string;
  city?: string;
  onboardingComplete?: boolean;
  isSuspended: boolean;
  ratingSum: number;
  ratingCount: number;
  createdAt: number;
};
type Category = { id: string; name: string; active: boolean };
type Auction = {
  id: string;
  title: string;
  description: string;
  categoryId: string;
  categoryName: string;
  condition?: string;
  images?: string[];
  imagePaths?: string[];
  sellerId: string;
  sellerName: string;
  startingBid: number;
  minIncrement: number;
  currentBid: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  bidCount: number;
  durationDays: number;
  startsAt: number | null;
  endAt: number | null;
  status: 'pending' | 'active' | 'ended' | 'rejected' | 'removed';
  createdAt: number;
  updatedAt: number;
  winnerId?: string | null;
  winnerName?: string | null;
};
type Bid = {
  id: string;
  auctionId: string;
  bidderId: string;
  bidderName: string;
  amount: number;
  createdAt: number;
  auctionTitle?: string;
  auctionImage?: string;
  auctionStatus?: string;
  categoryName?: string;
  endAt?: number | null;
};
type SellerFeedback = {
  id: string;
  rating: number;
  comment: string;
  createdAt: number;
  auctionTitle: string;
};
type SellerProfile = {
  id: string;
  name: string;
  avatarUrl?: string;
  ratingAverage: number | null;
  ratingCount: number;
  completedSales: number;
  activeListings?: number;
  memberSince: number;
  listings: Auction[];
  feedback: SellerFeedback[];
};
type SellerSummary = {
  id: string;
  name: string;
  avatarUrl?: string;
  ratingAverage: number | null;
  ratingCount: number;
  memberSince?: number;
};
type Notice = {
  id: string;
  title: string;
  message: string;
  type: string;
  auctionId?: string;
  read: boolean;
  createdAt: number;
};
type Session = {
  user: UserInfo;
  profile: Profile;
  staffRole: { role: string } | null;
  isAdmin: boolean;
};
type LiveMessage = {
  type?: string;
  payload?: {
    entity_type?: string;
    entity_id?: string;
    data?: Record<string, unknown>;
  };
};
type UploadedImage = { path: string; previewUrl: string; name: string };

const money = (value: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    maximumFractionDigits: 0,
  }).format(value || 0);

const compactDate = (value: number) =>
  new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(value);

const timeSince = (value: number) => {
  const minutes = Math.max(1, Math.floor((Date.now() - value) / 60000));
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  return Math.floor(hours / 24) + 'd ago';
};

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] || '')
    .join('')
    .toUpperCase();

function getError(error: unknown) {
  const value = error as {
    response?: {
      data?: { error?: string; message?: string; minimumBid?: number };
    };
    message?: string;
  };
  return (
    value?.response?.data?.error ||
    value?.response?.data?.message ||
    value?.message ||
    'Something went wrong. Please try again.'
  );
}

function getBidError(error: unknown, minimumBid?: number) {
  const detail = error as {
    response?: { data?: { error?: string; minimumBid?: number } };
  };
  const code = detail?.response?.data?.error;
  const minimum = minimumBid || detail?.response?.data?.minimumBid;
  switch (code) {
    case 'another_bid_was_accepted_first':
      return minimum
        ? `Another bid was accepted first. The new minimum is ${money(minimum)}.`
        : 'Another bid was accepted first. Reloading the latest auction state.';
    case 'bid_too_low':
      return minimum
        ? `Someone bid while you were typing. The minimum is now ${money(minimum)}.`
        : 'Someone bid while you were typing. The minimum has changed.';
    case 'already_leading_this_auction':
      return 'You are already the highest bidder.';
    case 'sellers_cannot_bid_on_own_listings':
      return 'You cannot bid on your own listing.';
    case 'auction_is_not_live':
      return 'This auction is no longer open for bidding.';
    case 'bid_cooldown':
      return 'Please wait a moment before placing another bid.';
    case 'bid_must_be_a_whole_peso_amount':
      return 'Enter a whole-peso bid amount.';
    case 'bid_amount_too_large':
      return 'That bid is above the allowed amount.';
    case 'invalid_bid_request_id':
      return 'Your bid could not be submitted safely. Please try again.';
    default:
      return getError(error);
  }
}

function useCountdown(endAt?: number | null) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, (endAt || 0) - Date.now())
  );
  useEffect(() => {
    if (!endAt) return;
    const update = () => setRemaining(Math.max(0, endAt - Date.now()));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [endAt]);
  const seconds = Math.floor(remaining / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return {
    ended: remaining <= 0,
    urgent: remaining > 0 && remaining <= 3600000,
    critical: remaining > 0 && remaining <= 300000,
    label:
      days > 0
        ? days + 'd ' + hours + 'h'
        : hours > 0
          ? hours + 'h ' + minutes + 'm'
          : minutes + 'm ' + secs + 's',
  };
}

function Countdown({ endAt }: { endAt?: number | null }) {
  const time = useCountdown(endAt);
  if (!endAt) return <span className="muted">Starts after approval</span>;
  if (time.ended) return <span className="time-ended">Auction ended</span>;
  return (
    <span
      className={
        'countdown-value' +
        (time.urgent ? ' countdown-urgent' : '') +
        (time.critical ? ' countdown-critical' : '')
      }
    >
      <Clock3 size={14} /> {time.label}
    </span>
  );
}

const fullDate = (value: number) =>
  new Intl.DateTimeFormat('en-PH', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(value);

const PRICE_BANDS = [
  { id: 'all', label: 'Any price', min: 0, max: 0 },
  { id: 'under-1000', label: 'Under ₱1,000', min: 0, max: 999 },
  { id: '1000-5000', label: '₱1,000 – ₱5,000', min: 1000, max: 5000 },
  { id: '5000-20000', label: '₱5,000 – ₱20,000', min: 5000, max: 20000 },
  { id: 'over-20000', label: '₱20,000 and up', min: 20000, max: 0 },
];

const isEditableAuction = (auction: Auction, userId?: string) =>
  Boolean(
    userId &&
      auction.sellerId === userId &&
      ['pending', 'active'].includes(auction.status) &&
      auction.bidCount === 0
  );

function StarRating({
  value,
  count,
  size = 13,
}: {
  value: number | null;
  count?: number;
  size?: number;
}) {
  const filled = Math.round(value || 0);
  return (
    <span className="star-rating" aria-label={value ? value.toFixed(1) + ' out of 5 stars' : 'No ratings yet'}>
      <span className="star-rating-icons" aria-hidden="true">
        {[1, 2, 3, 4, 5].map(star => (
          <Star
            key={star}
            size={size}
            fill={star <= filled ? 'currentColor' : 'none'}
            className={star <= filled ? 'star-filled' : 'star-empty'}
          />
        ))}
      </span>
      {value ? <strong>{value.toFixed(1)}</strong> : <span>New seller</span>}
      {typeof count === 'number' && count > 0 && (
        <small>
          ({count} {count === 1 ? 'rating' : 'ratings'})
        </small>
      )}
    </span>
  );
}

function AuctionCardSkeleton() {
  return (
    <article className="auction-card skeleton-card" aria-hidden="true">
      <div className="skeleton-block skeleton-visual" />
      <div className="auction-card-body">
        <div className="skeleton-block skeleton-line skeleton-line-short" />
        <div className="skeleton-block skeleton-line" />
        <div className="skeleton-block skeleton-line skeleton-line-medium" />
        <div className="skeleton-footer">
          <div className="skeleton-block skeleton-line skeleton-line-short" />
          <div className="skeleton-block skeleton-line skeleton-line-short" />
        </div>
      </div>
    </article>
  );
}

function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  busy,
  cancelLabel = 'Keep listing',
  confirmVariant = 'danger',
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  busy?: boolean;
  cancelLabel?: string;
  confirmVariant?: 'danger' | 'primary';
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    window.setTimeout(() => cancelRef.current?.focus(), 40);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="confirm-overlay" role="presentation" onMouseDown={onCancel}>
      <div
        className="confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onMouseDown={event => event.stopPropagation()}
      >
        <span className="confirm-icon">
          <AlertTriangle size={19} />
        </span>
        <h2 id="confirm-dialog-title">{title}</h2>
        <p>{message}</p>
        <div className="confirm-actions">
          <button
            ref={cancelRef}
            className="button button-outline"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            className={
              confirmVariant === 'primary'
                ? 'button button-primary'
                : 'button button-danger'
            }
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function Avatar({
  name,
  image,
  size = 'normal',
}: {
  name: string;
  image?: string;
  size?: 'small' | 'normal' | 'large';
}) {
  return (
    <span className={'avatar avatar-' + size}>
      {image ? <img src={image} alt="" /> : initials(name || 'BidPH')}
    </span>
  );
}

function ProductVisual({
  auction,
  large = false,
}: {
  auction: Auction;
  large?: boolean;
}) {
  const image = auction.images?.[0];
  return (
    <div className={'product-visual' + (large ? ' product-visual-large' : '')}>
      {image ? (
        <img src={image} alt={auction.title} loading="lazy" decoding="async" />
      ) : (
        <div className="product-placeholder">
          <Package size={large ? 52 : 36} strokeWidth={1.25} />
          <span>{auction.categoryName || 'BidPH listing'}</span>
        </div>
      )}
      <span className="visual-category">{auction.categoryName}</span>
    </div>
  );
}

function AuctionCard({
  auction,
  watched,
  onWatch,
  onOpen,
}: {
  auction: Auction;
  watched: boolean;
  onWatch: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const time = useCountdown(auction.endAt);
  const nextMin = auction.bidCount
    ? auction.currentBid + auction.minIncrement
    : auction.startingBid;
  const cardStatus =
    auction.status === 'ended' || time.ended
      ? 'Ended'
      : auction.status === 'pending'
        ? 'Awaiting approval'
        : auction.status === 'rejected'
          ? 'Rejected'
          : auction.status === 'removed'
            ? 'Removed'
            : time.urgent
              ? 'Ending soon'
              : 'Live';
  return (
    <article
      className={
        'auction-card' +
        (time.urgent && !time.ended ? ' auction-ending-soon' : '')
      }
    >
      <div className="card-media-wrap">
        <button
          className="card-image-button"
          onClick={() => onOpen(auction.id)}
          aria-label={'Open ' + auction.title}
        >
          <ProductVisual auction={auction} />
        </button>
        <div className="card-top-badges">
          <span
            className={
              'card-live-pill' +
              (time.urgent && !time.ended ? ' is-urgent' : '')
            }
          >
            <span className="live-dot" />
            {cardStatus}
          </span>
        </div>
        <button
          className={'watch-button' + (watched ? ' is-watched' : '')}
          onClick={() => onWatch(auction.id)}
          aria-label={watched ? 'Remove from watchlist' : 'Add to watchlist'}
        >
          <Heart size={16} fill={watched ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="auction-card-body">
        <span className="card-category-eyebrow">{auction.categoryName}</span>
        {auction.condition && (
          <span className="card-condition-eyebrow">{auction.condition}</span>
        )}
        <h3 className="card-title">
          <button onClick={() => onOpen(auction.id)}>{auction.title}</button>
        </h3>
        <div className="card-price-row">
          <div>
            <span className="eyebrow">
              {auction.bidCount ? 'Current bid' : 'Starting bid'}
            </span>
            <strong>{money(auction.currentBid)}</strong>
            <small className="card-next-min">
              {time.ended ? 'Final price' : `Next ${money(nextMin)}`}
            </small>
            <small className="card-bid-count">
              {auction.bidCount} {auction.bidCount === 1 ? 'bid' : 'bids'}
            </small>
          </div>
          <div className={'time-cell' + (time.urgent ? ' time-urgent' : '')}>
            <span className="eyebrow">
              {time.ended ? 'Status' : time.urgent ? 'Closing' : 'Time left'}
            </span>
            <strong className={time.ended ? 'time-ended' : ''}>
              {time.label}
            </strong>
          </div>
        </div>
        <div className="card-footer">
          <span className="seller-mini">
            <Avatar name={auction.sellerName} size="small" />
            <span>{auction.sellerName}</span>
          </span>
          <button
            className="card-bid-cta"
            onClick={() => onOpen(auction.id)}
          >
            {auction.status === 'ended'
              ? 'View results'
              : auction.status === 'active' && !time.ended
                ? 'Bid now'
                : 'View listing'} <ArrowUpRight size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}

function EmptyState({
  icon,
  title,
  text,
  action,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && onAction && (
        <button className="button button-primary" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

function App() {
  const [route, setRoute] = useState(() =>
    getAppRouteFromHash(window.location.hash)
  );
  const [user, setUser] = useState<UserInfo | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [auctions, setAuctions] = useState<Auction[]>([]);
  const [marketAuctions, setMarketAuctions] = useState<Auction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedAuction, setSelectedAuction] = useState<Auction | null>(null);
  const [sellerInfo, setSellerInfo] = useState<SellerSummary | null>(null);
  const [bidHistory, setBidHistory] = useState<Bid[]>([]);
  const [watchlistAuctions, setWatchlistAuctions] = useState<Auction[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [myListings, setMyListings] = useState<Auction[]>([]);
  const [myBids, setMyBids] = useState<Bid[]>([]);
  const [myWins, setMyWins] = useState<Auction[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sort, setSort] = useState('ending');
  const [priceBand, setPriceBand] = useState('all');
  const [toast, setToast] = useState('');
  const [loading, setLoading] = useState(false);
  const [heroNow, setHeroNow] = useState(() => Date.now());
  const [heroFeaturedIndex, setHeroFeaturedIndex] = useState(0);
  const [tickerIndex, setTickerIndex] = useState(0);
  const [detailLoading, setDetailLoading] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [departmentsOpen, setDepartmentsOpen] = useState(false);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [liveReady, setLiveReady] = useState(false);
  const [liveEvent, setLiveEvent] = useState<LiveMessage | null>(null);
  const [connectionRetry, setConnectionRetry] = useState(0);
  const [adminOverview, setAdminOverview] = useState<Record<
    string,
    unknown
  > | null>(null);
  const [adminAuctions, setAdminAuctions] = useState<Auction[]>([]);
  const [adminUsers, setAdminUsers] = useState<Profile[]>([]);
  const [adminReports, setAdminReports] = useState<Record<string, unknown>[]>(
    []
  );
  const [adminDisputes, setAdminDisputes] = useState<Record<string, unknown>[]>(
    []
  );
  const [auditLogs, setAuditLogs] = useState<Record<string, unknown>[]>([]);
  const [adminTab, setAdminTab] = useState('overview');
  const [categoryName, setCategoryName] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [pendingBidAmount, setPendingBidAmount] = useState<number | null>(null);
  const [bidError, setBidError] = useState('');
  const [instantBidEnabled, setInstantBidEnabled] = useState(false);
  const [simulatingBid, setSimulatingBid] = useState(false);
  const bidCooldownRef = useRef(0);
  const detailLoadIdRef = useRef('');
  const [profileName, setProfileName] = useState('');
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingPhone, setOnboardingPhone] = useState('');
  const [onboardingCity, setOnboardingCity] = useState('');
  const [onboardingRole, setOnboardingRole] = useState<'buyer' | 'seller'>('buyer');
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState('');
  const [signInBusy, setSignInBusy] = useState(false);
  const [howItWorksModalOpen, setHowItWorksModalOpen] = useState(false);
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const activeDialog = signInModalOpen
    ? 'signin'
    : howItWorksModalOpen
      ? 'how'
      : null;
  const [signInMode, setSignInMode] = useState<'signin' | 'signup'>('signin');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInName, setSignInName] = useState('');
  const [signInRole, setSignInRole] = useState<'buyer' | 'seller'>('buyer');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInPasswordConfirm, setSignInPasswordConfirm] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInEmailMode, setSignInEmailMode] = useState<'password' | 'link'>('password');
  const [signInView, setSignInView] = useState<'form' | 'recovery' | 'confirmation' | 'password-update'>('form');
  const [signInFieldErrors, setSignInFieldErrors] = useState<Record<string, string>>({});
  const [signInError, setSignInError] = useState('');
  const [signInNotice, setSignInNotice] = useState('');
  const bidRequestIdRef = useRef<string | null>(null);
  const signInDialogRef = useRef<HTMLDivElement | null>(null);
  const signInTriggerRef = useRef<HTMLElement | null>(null);
  const howItWorksDialogRef = useRef<HTMLDivElement | null>(null);
  const howItWorksTriggerRef = useRef<HTMLElement | null>(null);
  const activeDialogRef = useRef<typeof activeDialog>(activeDialog);
  activeDialogRef.current = activeDialog;
  const modalReturnFocusRef = useRef<HTMLElement | null>(null);
  const modalPreviousOverflowRef = useRef('');
  const modalSessionRef = useRef(false);
  const signInBusyRef = useRef(false);
  const signinBackdropPressRef = useRef(false);
  const [smsPhone, setSmsPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsStep, setSmsStep] = useState<'idle' | 'sent' | 'verified'>('idle');
  const [smsBusy, setSmsBusy] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    condition: '',
    categoryId: '',
    startingBid: '500',
    minIncrement: '50',
    durationDays: '7',
  });
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [reportReason, setReportReason] = useState(
    'Misleading or inaccurate description'
  );
  const [reportDetails, setReportDetails] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [handoverContact, setHandoverContact] = useState<{
    role: 'winner' | 'seller';
    name: string;
    email: string;
    phone: string;
    city: string;
  } | null>(null);
  const [handoverMessages, setHandoverMessages] = useState<
    Array<{
      id: string;
      senderId: string;
      senderName: string;
      text: string;
      createdAt: number;
    }>
  >([]);
  const [handoverDraft, setHandoverDraft] = useState('');
  const [handoverBusy, setHandoverBusy] = useState(false);
  const [exploreQuickFilter, setExploreQuickFilter] = useState<
    'all' | 'ending-24h' | 'closing-15m' | 'my-bids'
  >('all');
  const [dashboardTab, setDashboardTab] = useState('listings');
  const [accountTab, setAccountTab] = useState('profile');
  const [busyAction, setBusyAction] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalResults, setGlobalResults] = useState<Auction[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalActive, setGlobalActive] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem('bidph:recent-searches') || '[]'
      );
      return Array.isArray(stored) ? stored.slice(0, 5) : [];
    } catch {
      return [];
    }
  });
  const [sellerProfile, setSellerProfile] = useState<SellerProfile | null>(
    null
  );
  const [sellerProfileLoading, setSellerProfileLoading] = useState(false);
  const [sellerTab, setSellerTab] = useState('active');
  const [editAuction, setEditAuction] = useState<Auction | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    condition: '',
    minIncrement: '50',
  });
  const [editImages, setEditImages] = useState<UploadedImage[]>([]);
  const [editUploading, setEditUploading] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState<Auction | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [liveBidNotice, setLiveBidNotice] = useState<{
    amount: number;
    name: string;
    at: number;
  } | null>(null);
  const connectionRef = useRef<ReturnType<typeof ws.connect> | null>(null);
  const connectionIdRef = useRef<string | null>(null);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);
  const departmentMenuRef = useRef<HTMLDivElement | null>(null);
  const activeAuctionId = route.startsWith('#/auction/')
    ? route.split('/')[2]
    : '';
  const activeSellerId = route.startsWith('#/seller-profile/')
    ? route.split('/')[2]
    : '';
  const activeEditId = route.startsWith('#/seller/edit/')
    ? route.split('/')[3]
    : '';
  const watchIds = useMemo(
    () => watchlistAuctions.map(item => item.id),
    [watchlistAuctions]
  );

  const path = route.replace(/^#/, '') || '/home';

  const toastMessage = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3600);
  }, []);

  const go = useCallback((target: string) => {
    window.location.hash = target;
    setMobileMenu(false);
    setDepartmentsOpen(false);
    setNotificationOpen(false);
    setSearchOpen(false);
  }, []);

  const loadAuctions = useCallback(
    async (query = '') => {
      setLoading(true);
      try {
        const band =
          PRICE_BANDS.find(item => item.id === priceBand) || PRICE_BANDS[0];
        const params = {
          q: query,
          category: categoryFilter === 'all' ? '' : categoryFilter,
          sort,
          status: 'active',
          minPrice: band.min || '',
          maxPrice: band.max || '',
        };
        const filteredRequest = api.get('/api/auctions', { params });
        const marketRequest =
          !query.trim() &&
          categoryFilter === 'all' &&
          priceBand === 'all' &&
          sort === 'ending'
            ? filteredRequest
            : api.get('/api/auctions', { params: { status: 'active' } });
        const [filteredResponse, marketResponse] = await Promise.allSettled([
          filteredRequest,
          marketRequest,
        ]);
        if (filteredResponse.status === 'rejected') {
          throw filteredResponse.reason;
        }
        setAuctions(filteredResponse.value.data as Auction[]);
        if (marketResponse.status === 'fulfilled') {
          setMarketAuctions(marketResponse.value.data as Auction[]);
        } else {
          toastMessage(getError(marketResponse.reason));
        }
      } catch (error) {
        toastMessage(getError(error));
      } finally {
        setLoading(false);
      }
    },
    [categoryFilter, priceBand, sort, toastMessage]
  );

  const loadDetail = useCallback(
    async (id: string) => {
      if (!id) return;
      detailLoadIdRef.current = id;
      setDetailLoading(true);
      try {
        const [detail, bids] = await Promise.all([
          api.get('/api/auctions/' + id),
          api.get('/api/auctions/' + id + '/bids'),
        ]);
        if (detailLoadIdRef.current !== id) return;
        const loadedAuction = detail.data.auction as Auction;
        setSelectedAuction(loadedAuction);
        setSellerInfo(detail.data.seller);
        setBidHistory(bids.data as Bid[]);
        setBidAmount('');
        setActiveImageIndex(0);
        setLightboxIndex(null);
        setLiveBidNotice(null);
        if (loadedAuction.status === 'ended') {
          try {
            const [contactRes, msgRes] = await Promise.all([
              api.get('/api/auctions/' + id + '/contact'),
              api.get('/api/auctions/' + id + '/messages'),
            ]);
            if (detailLoadIdRef.current !== id) return;
            setHandoverContact(contactRes.data);
            setHandoverMessages(Array.isArray(msgRes.data) ? msgRes.data : []);
          } catch {
            if (detailLoadIdRef.current !== id) return;
            setHandoverContact(null);
            setHandoverMessages([]);
          }
        } else {
          setHandoverContact(null);
          setHandoverMessages([]);
        }
      } catch (error) {
        if (detailLoadIdRef.current !== id) return;
        setSelectedAuction(null);
        toastMessage(getError(error));
      } finally {
        if (detailLoadIdRef.current === id) setDetailLoading(false);
      }
    },
    [toastMessage]
  );

  const loadCategories = useCallback(async () => {
    try {
      const response = await api.get('/api/categories');
      setCategories(response.data as Category[]);
      setForm(current => ({
        ...current,
        categoryId: current.categoryId || response.data?.[0]?.id || '',
      }));
    } catch (error) {
      toastMessage(getError(error));
    }
  }, [toastMessage]);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const response = await api.get('/api/me/notifications');
      setNotices(response.data as Notice[]);
    } catch {
      // The rest of the account remains usable if notification history is temporarily unavailable.
    }
  }, [user]);

  const loadBuyerSellerData = useCallback(async () => {
    if (!user) return;
    try {
      const [listings, bids, wins, watchlist] = await Promise.all([
        api.get('/api/me/listings'),
        api.get('/api/me/bids'),
        api.get('/api/me/wins'),
        api.get('/api/me/watchlist'),
      ]);
      setMyListings(listings.data as Auction[]);
      setMyBids(bids.data as Bid[]);
      setMyWins(wins.data as Auction[]);
      setWatchlistAuctions(watchlist.data as Auction[]);
    } catch (error) {
      toastMessage(getError(error));
    }
  }, [user, toastMessage]);

  const loadAdminData = useCallback(async () => {
    if (!session?.isAdmin) return;
    try {
      const [overview, listings, users, reports, disputes, logs] =
        await Promise.all([
          api.get('/api/admin/overview'),
          api.get('/api/admin/auctions'),
          api.get('/api/admin/users'),
          api.get('/api/admin/reports'),
          api.get('/api/admin/disputes'),
          api.get('/api/admin/audit-logs'),
        ]);
      setAdminOverview(overview.data);
      setAdminAuctions(listings.data as Auction[]);
      setAdminUsers(users.data as Profile[]);
      setAdminReports(reports.data as Record<string, unknown>[]);
      setAdminDisputes(disputes.data as Record<string, unknown>[]);
      setAuditLogs(logs.data as Record<string, unknown>[]);
    } catch (error) {
      toastMessage(getError(error));
    }
  }, [session, toastMessage]);

  const hydrateSignedInUser = useCallback(
    async (restored: {
      userId: string;
      email?: string;
      name?: string;
      picture?: string;
    }) => {
      const response = await api.get('/api/session');
      const profile = response.data?.profile || response.data?.data?.profile;
      if (!profile || typeof profile.name !== 'string') {
        throw new Error('Unable to load your BidPH profile. Please retry sign in.');
      }
      setUser({
        userId: restored.userId,
        email: restored.email || '',
        name: profile.name,
        picture: profile.avatarUrl || restored.picture,
      });
      setSession(response.data as Session);
      setProfileName(profile.name || '');
      setOnboardingPhone(profile.phone || '');
      setOnboardingCity(profile.city || '');
      setOnboardingRole(profile.accountType || 'buyer');
      setOnboardingError('');
      setOnboardingOpen(!profile.onboardingComplete);
    },
    []
  );

  useEffect(() => {
    const onHashChange = () =>
      setRoute(getAppRouteFromHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      try {
        const restored = await auth.getUser();
        if (cancelled) return;
        if (restored) {
          await hydrateSignedInUser(restored);
        }
      } catch (error) {
        if (!cancelled) toastMessage(getError(error));
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [toastMessage, hydrateSignedInUser]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((restored, event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setSignInPassword('');
        setSignInFieldErrors({});
        setSignInError('');
        setSignInNotice('');
        setSignInView('password-update');
        setSignInModalOpen(true);
      } else if (restored) {
        void hydrateSignedInUser(restored);
      }
    });
    return unsubscribe;
  }, [hydrateSignedInUser]);

  useEffect(() => {
    void loadCategories();
    void loadAuctions();
  }, [loadCategories, loadAuctions]);

  useEffect(() => {
    if (!user) return;
    void loadBuyerSellerData();
    void loadNotifications();
  }, [user, loadBuyerSellerData, loadNotifications]);

  useEffect(() => {
    if (activeAuctionId) void loadDetail(activeAuctionId);
    else {
      setSelectedAuction(null);
      setSellerInfo(null);
      setBidHistory([]);
    }
  }, [activeAuctionId, loadDetail]);

  useEffect(() => {
    const timer = window.setInterval(() => setHeroNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (path === '/admin' && session?.isAdmin) void loadAdminData();
  }, [path, session, loadAdminData]);

  useEffect(() => {
    if (!activeSellerId) {
      setSellerProfile(null);
      return;
    }
    let cancelled = false;
    setSellerProfileLoading(true);
    api
      .get('/api/sellers/' + activeSellerId)
      .then(response => {
        if (!cancelled) setSellerProfile(response.data as SellerProfile);
      })
      .catch(error => {
        if (!cancelled) {
          setSellerProfile(null);
          toastMessage(getError(error));
        }
      })
      .finally(() => {
        if (!cancelled) setSellerProfileLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSellerId, toastMessage]);

  useEffect(() => {
    if (!activeEditId) {
      setEditAuction(null);
      setEditImages([]);
      return;
    }
    let cancelled = false;
    setEditLoading(true);
    api
      .get('/api/auctions/' + activeEditId)
      .then(response => {
        if (cancelled) return;
        const auction = response.data.auction as Auction;
        setEditAuction(auction);
        setEditForm({
          title: auction.title,
          description: auction.description,
          condition: auction.condition || '',
          minIncrement: String(auction.minIncrement),
        });
        const paths = auction.imagePaths || [];
        const previews = auction.images || [];
        setEditImages(
          paths.map((path, index) => ({
            path,
            previewUrl: previews[index] || '',
            name: 'Current photo ' + (index + 1),
          }))
        );
      })
      .catch(error => {
        if (!cancelled) {
          setEditAuction(null);
          toastMessage(getError(error));
        }
      })
      .finally(() => {
        if (!cancelled) setEditLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeEditId, toastMessage]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [path]);

  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const base = 'BidPH — Philippine Online Auction Marketplace';
    if (path.startsWith('/auction/') && selectedAuction) {
      document.title = selectedAuction.title + ' — BidPH';
    } else if (path.startsWith('/seller/edit/')) {
      document.title =
        (editAuction ? 'Edit ' + editAuction.title : 'Edit listing') + ' — BidPH';
    } else if (path.startsWith('/seller-profile/') && sellerProfile) {
      document.title = sellerProfile.name + ' — BidPH seller';
    } else {
      const titles: Record<string, string> = {
        '/home': base,
        '/explore': 'Explore live auctions — BidPH',
        '/sell': 'Start selling — BidPH',
        '/seller': 'Seller studio — BidPH',
        '/account': 'Your account — BidPH',
        '/admin': 'Admin control room — BidPH',
        '/how-it-works': 'How BidPH works — BidPH',
      };
      document.title = titles[path] || base;
    }
  }, [path, selectedAuction, sellerProfile, editAuction]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      } else if (event.key === '/' && !typing && !searchOpen) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    setGlobalQuery('');
    setGlobalResults([]);
    setGlobalActive(0);
    const timer = window.setTimeout(() => paletteInputRef.current?.focus(), 60);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const query = globalQuery.trim();
    if (!query) {
      setGlobalResults([]);
      setGlobalLoading(false);
      return;
    }
    let cancelled = false;
    setGlobalLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await api.get('/api/auctions', {
          params: { q: query, status: 'active', sort: 'ending' },
        });
        if (!cancelled) {
          setGlobalResults(response.data as Auction[]);
          setGlobalActive(0);
        }
      } catch {
        if (!cancelled) setGlobalResults([]);
      } finally {
        if (!cancelled) setGlobalLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [globalQuery, searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    document
      .getElementById('palette-result-' + globalActive)
      ?.scrollIntoView({ block: 'nearest' });
  }, [globalActive, searchOpen]);

  useEffect(() => {
    if (!notificationOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!(event.target as Element).closest('.notification-wrap')) {
        setNotificationOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotificationOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [notificationOpen]);

  useEffect(() => {
    if (!mobileMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenu]);

  useEffect(() => {
    if (!departmentsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDepartmentsOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !departmentMenuRef.current?.contains(event.target)
      ) {
        setDepartmentsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [departmentsOpen]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (event: KeyboardEvent) => {
      const images = selectedAuction?.images || [];
      if (event.key === 'Escape') setLightboxIndex(null);
      else if (event.key === 'ArrowRight' && images.length > 1) {
        setLightboxIndex(current =>
          current === null ? 0 : (current + 1) % images.length
        );
      } else if (event.key === 'ArrowLeft' && images.length > 1) {
        setLightboxIndex(current =>
          current === null
            ? 0
            : (current - 1 + images.length) % images.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [lightboxIndex, selectedAuction]);

  useEffect(() => {
    if (!liveBidNotice) return;
    const timer = window.setTimeout(() => setLiveBidNotice(null), 5200);
    return () => window.clearTimeout(timer);
  }, [liveBidNotice]);

  useEffect(() => {
    if (!user) {
      setLiveReady(false);
      connectionIdRef.current = null;
      return;
    }
    const connection = ws.connect({ readyTimeoutMs: 20000 });
    connectionRef.current = connection;
    connection.onMessage(message => setLiveEvent(message as LiveMessage));
    connection.onClose(() => setLiveReady(false));
    connection.onError(() => setLiveReady(false));
    connection.ready
      .then(() => {
        connectionIdRef.current = connection.connectionId;
        setLiveReady(Boolean(connection.connectionId));
      })
      .catch(() => {
        setLiveReady(false);
      });
    return () => {
      connection.disconnect();
      connectionRef.current = null;
      connectionIdRef.current = null;
      setLiveReady(false);
    };
  }, [user?.userId, connectionRetry]);

  useEffect(() => {
    if (!activeAuctionId || !liveReady || !connectionIdRef.current) return;
    const connectionId = connectionIdRef.current;
    void api
      .post('/api/subscriptions', {
        entity_type: 'auction',
        entity_id: activeAuctionId,
        connection_id: connectionId,
      })
      .catch(() => setLiveReady(false));
    return () => {
      void api
        .post('/api/subscriptions/remove', {
          entity_type: 'auction',
          entity_id: activeAuctionId,
          connection_id: connectionId,
        })
        .catch(() => undefined);
    };
  }, [activeAuctionId, liveReady]);

  useEffect(() => {
    if (
      liveEvent?.type === 'entity.update' &&
      liveEvent.payload?.entity_type === 'auction' &&
      liveEvent.payload.entity_id
    ) {
      const id = liveEvent.payload.entity_id;
      const data = liveEvent.payload.data as {
        currentBid?: number;
        highestBidderName?: string;
        highestBidderId?: string;
        status?: string;
      };
      if (
        id === activeAuctionId &&
        data?.currentBid &&
        data.highestBidderId !== user?.userId
      ) {
        setLiveBidNotice({
          amount: data.currentBid,
          name: data.highestBidderName || 'Another bidder',
          at: Date.now(),
        });
      }
      void loadAuctions(search);
      if (id === activeAuctionId) void loadDetail(id);
    }
  }, [liveEvent, activeAuctionId, loadAuctions, loadDetail, search, user?.userId]);

  useEffect(() => {
    const off = notifications.onMessage(() => {
      void loadNotifications();
    });
    return () => off();
  }, [loadNotifications]);

  useEffect(() => {
    if (search.trim() && path === '/explore') {
      const timer = window.setTimeout(() => void loadAuctions(search), 220);
      return () => window.clearTimeout(timer);
    }
    if (path === '/explore') void loadAuctions(search);
  }, [path, search, categoryFilter, sort, loadAuctions]);

  useEffect(() => {
    if (!activeDialog) return;
    if (!modalSessionRef.current) {
      const activeElement =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      modalReturnFocusRef.current = activeElement;
      if (activeDialog === 'signin') signInTriggerRef.current = activeElement;
      else howItWorksTriggerRef.current = activeElement;
      modalPreviousOverflowRef.current = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      modalSessionRef.current = true;
    }

    const dialogRef =
      activeDialog === 'signin' ? signInDialogRef : howItWorksDialogRef;
    const focusFrame = window.requestAnimationFrame(() => {
      const firstField = dialogRef.current?.querySelector<HTMLElement>(
        'input:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
      );
      firstField?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      const currentDialog = activeDialogRef.current;
      const currentDialogRef =
        currentDialog === 'signin'
          ? signInDialogRef
          : currentDialog === 'how'
            ? howItWorksDialogRef
            : null;
      if (event.key === 'Escape') {
        if (currentDialog === 'signin' && !signInBusyRef.current)
          setSignInModalOpen(false);
        else if (currentDialog === 'how')
          setHowItWorksModalOpen(false);
        return;
      }
      if (event.key === 'Tab' && currentDialogRef?.current) {
        const focusable = Array.from(
          currentDialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter(element => !element.hasAttribute('aria-hidden'));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('keydown', onKeyDown);
      if (!activeDialogRef.current && modalSessionRef.current) {
        document.body.style.overflow = modalPreviousOverflowRef.current;
        modalSessionRef.current = false;
        modalReturnFocusRef.current?.focus();
        modalReturnFocusRef.current = null;
        signInTriggerRef.current = null;
        howItWorksTriggerRef.current = null;
      }
    };
  }, [activeDialog]);

  const signIn = () => {
    setSignInError('');
    setSignInFieldErrors({});
    setSignInNotice('');
    setSignInView('form');
    setSignInEmailMode('password');
    setShowSignInPassword(false);
    setSignInMode('signin');
    setSignInModalOpen(true);
  };

  const completeModalSignIn = async (options?: {
    email?: string;
    name?: string;
    password?: string;
    provider?: 'google' | 'email';
    action?: 'password-signin' | 'password-signup' | 'recovery';
    accountType?: 'buyer' | 'seller';
    userId?: string;
    isAdmin?: boolean;
  }) => {
    setSignInBusy(true);
    signInBusyRef.current = true;
    setSignInError('');
    setSignInNotice('');
    try {
      if (options?.action === 'recovery') {
        if (options.password) {
          await auth.updatePassword(signInPassword);
          setSignInView('form');
          setSignInMode('signin');
          setSignInNotice('');
          setSignInPassword('');
          toastMessage('Password updated. Sign in with your new password.');
          return;
        }
      }
      if (options?.action === 'recovery' && options.email) {
        await auth.resetPasswordForEmail(
          options.email,
          window.location.origin
        );
        setSignInNotice(
          `Reset link sent to ${options.email}. Check your inbox before requesting another link.`
        );
        setSignInView('recovery');
        return;
      }
      if (
        options?.action === 'password-signin' &&
        options.email &&
        options.password
      ) {
        await auth.signInWithPassword(options.email, options.password);
        const restored = await auth.getUser();
        if (restored) {
          await hydrateSignedInUser(restored);
          setSignInModalOpen(false);
          toastMessage('Signed in successfully.');
        }
        return;
      }
      if (
        options?.action === 'password-signup' &&
        options.email &&
        options.password
      ) {
        const result = await auth.signUpWithPassword(
          options.email,
          options.password,
          {
            name: options.name,
            full_name: options.name,
            accountType: options.accountType || 'buyer',
          }
        );
        if (result.needsEmailConfirmation) {
          setSignInView('confirmation');
          setSignInNotice(
            `Account created for ${options.email}. Confirm the email before signing in.`
          );
          return;
        }
        const restored = await auth.getUser();
        if (restored) {
          await hydrateSignedInUser(restored);
          setSignInModalOpen(false);
          toastMessage('Account created and signed in.');
        }
        return;
      }
      await auth.signInWithRedirect(options);
      if (!isDemoMode && options?.provider === 'email' && options.email) {
        setSignInNotice(
          `Magic sign-in link sent to ${options.email}. Check your inbox to complete sign-in.`
        );
        toastMessage('Check your email for the BidPH sign-in link.');
        return;
      }
      const restored = await auth.getUser();
      if (restored) {
        await hydrateSignedInUser(restored);
        setSignInModalOpen(false);
        toastMessage(
          'Signed in as ' + (restored.name || restored.email || 'BidPH member') + '.'
        );
      }
    } catch (error) {
      const msg = getError(error);
      setSignInError(msg);
      toastMessage(msg);
    } finally {
      setSignInBusy(false);
      signInBusyRef.current = false;
    }
  };

  // Explicit Google provider sign-in (Google is configured in appdeploy.auth-login.json).
  const signInWithGoogle = async () => {
    await completeModalSignIn({ provider: 'google' });
  };

  const signOut = async () => {
    await auth.signOut();
    setUser(null);
    setSession(null);
    setNotices([]);
    setWatchlistAuctions([]);
    setMyListings([]);
    setMyBids([]);
    setMyWins([]);
    setOnboardingOpen(false);
    go('/home');
    toastMessage('You have signed out.');
  };

  const toggleWatch = async (id: string) => {
    if (!user) {
      toastMessage('Sign in to save auctions to your watchlist.');
      return;
    }
    const exists = watchlistAuctions.some(item => item.id === id);
    try {
      if (exists) {
        await api.delete('/api/watchlist/' + id);
        setWatchlistAuctions(current =>
          current.filter(item => item.id !== id)
        );
        toastMessage('Removed from your watchlist.');
      } else {
        await api.post('/api/watchlist/' + id, {});
        const known =
          auctions.find(item => item.id === id) ||
          myListings.find(item => item.id === id) ||
          adminAuctions.find(item => item.id === id) ||
          (selectedAuction?.id === id ? selectedAuction : null);
        if (known) {
          setWatchlistAuctions(current =>
            current.some(item => item.id === id) ? current : [...current, known]
          );
        } else {
          await loadBuyerSellerData();
        }
        toastMessage('Added to your watchlist.');
      }
    } catch (error) {
      toastMessage(getError(error));
    }
  };

  const placeBid = async (amount: number) => {
    if (!user || !selectedAuction) {
      toastMessage('Sign in before placing a bid.');
      return;
    }
    if (selectedAuction.sellerId === user.userId) {
      toastMessage('You cannot bid on your own listing.');
      return;
    }
    if (selectedAuction.highestBidderId === user.userId) {
      toastMessage('You are already leading this auction.');
      setPendingBidAmount(null);
      return;
    }
    if (Date.now() < bidCooldownRef.current) {
      toastMessage('Please wait a moment before placing another bid.');
      setPendingBidAmount(null);
      return;
    }
    const minimum =
      selectedAuction.bidCount
        ? selectedAuction.currentBid + selectedAuction.minIncrement
        : selectedAuction.startingBid;
    if (!Number.isSafeInteger(amount) || amount < minimum) {
      toastMessage('Your bid must meet the current minimum.');
      setPendingBidAmount(null);
      return;
    }
    setBusyAction(true);
    setBidError('');
    bidCooldownRef.current = Date.now() + 2500;
    // Stable id per bid intent: reuse across retries for idempotent replay; cleared on success.
    const requestId =
      bidRequestIdRef.current ||
      (bidRequestIdRef.current = window.crypto.randomUUID());
    try {
      const response = await api.post(
        '/api/auctions/' + selectedAuction.id + '/bid',
        {
          amount,
          requestId,
        }
      );
      toastMessage(
        response.data?.extended
          ? 'Bid accepted! Anti-snipe extended closing time by 60s.'
          : 'Your bid of ' + money(amount) + ' is now leading.'
      );
      await Promise.all([
        loadDetail(selectedAuction.id),
        loadAuctions(search),
        loadNotifications(),
        loadBuyerSellerData(),
      ]);
      setBidAmount('');
      setPendingBidAmount(null);
      bidRequestIdRef.current = null;
    } catch (error) {
      const detail = error as { response?: { data?: { minimumBid?: number } } };
      const message = getBidError(error, detail?.response?.data?.minimumBid);
      setBidError(message);
      if (detail?.response?.data?.minimumBid) {
        toastMessage(message);
        await loadDetail(selectedAuction.id);
      } else {
        toastMessage(message);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const requestBid = (amount: number) => {
    if (!user || !selectedAuction) {
      setSignInModalOpen(true);
      toastMessage('Sign in before placing a bid.');
      return;
    }
    if (selectedAuction.sellerId === user.userId) {
      toastMessage('You cannot bid on your own listing.');
      return;
    }
    if (selectedAuction.highestBidderId === user.userId) {
      toastMessage('You are already leading this auction.');
      return;
    }
    const minimum =
      selectedAuction.bidCount
        ? selectedAuction.currentBid + selectedAuction.minIncrement
        : selectedAuction.startingBid;
    if (!Number.isSafeInteger(amount) || amount < minimum) {
      toastMessage('Your bid must meet the current minimum.');
      return;
    }
    // start a new bid intent with a fresh idempotency key
    bidRequestIdRef.current = null;
    if (instantBidEnabled) {
      void placeBid(amount);
      return;
    }
    setPendingBidAmount(amount);
  };

  const simulateRivalBid = async (auctionId: string) => {
    setSimulatingBid(true);
    try {
      const response = await api.post(
        '/api/auctions/' + auctionId + '/simulate-bid',
        {}
      );
      const newBid = response.data?.bid;
      if (newBid) {
        toastMessage(
          `${newBid.bidderName} just bid ${money(newBid.amount)}!`
        );
      }
      await Promise.all([
        loadDetail(auctionId),
        loadAuctions(search),
        loadNotifications(),
        loadBuyerSellerData(),
      ]);
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setSimulatingBid(false);
    }
  };

  const sendHandoverMessage = async (
    auctionId: string,
    overrideText?: string
  ) => {
    const text = (overrideText ?? handoverDraft).trim();
    if (!text) return;
    setHandoverBusy(true);
    try {
      const response = await api.post(
        '/api/auctions/' + auctionId + '/messages',
        { text }
      );
      setHandoverMessages(current => [...current, response.data]);
      if (!overrideText) setHandoverDraft('');
      toastMessage('Message sent.');
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setHandoverBusy(false);
    }
  };

  const closeAuctionNow = async (auctionId: string) => {
    setBusyAction(true);
    try {
      await api.post('/api/auctions/' + auctionId + '/close-now', {});
      toastMessage('Auction closed! You can now contact the winning bidder.');
      await Promise.all([
        loadDetail(auctionId),
        loadAuctions(search),
        loadBuyerSellerData(),
        loadNotifications(),
      ]);
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setBusyAction(false);
    }
  };

  const uploadListingImages = async (files: File[]) => {
    const uploaded: UploadedImage[] = [];
    for (const file of files) {
      const processed = await compressImage(file);
      const response = await api.post('/api/uploads', {
        base64: processed.base64,
        contentType: processed.contentType,
      });
      uploaded.push({
        path: response.data.path,
        previewUrl: response.data.previewUrl,
        name: file.name,
      });
    }
    return uploaded;
  };

  const handleImageFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (images.length + files.length > 8) {
      toastMessage('A listing can contain up to 8 images.');
      return;
    }
    setUploadingImages(true);
    try {
      const uploaded = await uploadListingImages(files);
      setImages(current => [...current, ...uploaded]);
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setUploadingImages(false);
    }
  };

  const handleEditImageFiles = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (editImages.length + files.length > 8) {
      toastMessage('A listing can contain up to 8 images.');
      return;
    }
    setEditUploading(true);
    try {
      const uploaded = await uploadListingImages(files);
      setEditImages(current => [...current, ...uploaded]);
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setEditUploading(false);
    }
  };

  const createAuction = async (event: FormEvent) => {
    event.preventDefault();
    if (uploadingImages) return;
    setBusyAction(true);
    try {
      const response = await api.post('/api/auctions', {
        ...form,
        startingBid: Number(form.startingBid),
        minIncrement: Number(form.minIncrement),
        durationDays: Number(form.durationDays),
        imagePaths: images.map(image => image.path),
      });
      toastMessage(response.data.message || 'Listing submitted for review.');
      setImages([]);
      setForm(current => ({
        ...current,
        title: '',
        description: '',
        condition: '',
        startingBid: '500',
      }));
      await loadBuyerSellerData();
      go('/seller');
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const saveEditedAuction = async (event: FormEvent) => {
    event.preventDefault();
    if (!editAuction || !isEditableAuction(editAuction, user?.userId)) {
      toastMessage('This listing can no longer be edited.');
      return;
    }
    setBusyAction(true);
    try {
      await api.put('/api/auctions/' + editAuction.id, {
        title: editForm.title,
        description: editForm.description,
        condition: editForm.condition || undefined,
        minIncrement: Number(editForm.minIncrement),
        imagePaths: editImages.map(image => image.path),
      });
      toastMessage('Your listing changes were saved.');
      await loadBuyerSellerData();
      go('/seller');
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const withdrawAuction = async (auction: Auction) => {
    setBusyAction(true);
    try {
      await api.post('/api/auctions/' + auction.id + '/withdraw', {});
      setWithdrawTarget(null);
      toastMessage('Listing withdrawn from the marketplace.');
      await loadBuyerSellerData();
      await loadAuctions(search);
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const markAllRead = async () => {
    if (!user || !notices.some(notice => !notice.read)) return;
    setBusyAction(true);
    try {
      await api.put('/api/me/notifications/read-all', {});
      setNotices(current =>
        current.map(notice => ({ ...notice, read: true }))
      );
      toastMessage('All notifications marked as read.');
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setBusyAction(false);
    }
  };

  const rememberSearch = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    const next = [
      cleaned,
      ...recentSearches.filter(
        item => item.toLowerCase() !== cleaned.toLowerCase()
      ),
    ].slice(0, 5);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(
        'bidph:recent-searches',
        JSON.stringify(next)
      );
    } catch {
      // Recent searches are a convenience; storage may be unavailable.
    }
  };

  const openSearchResult = (auction: Auction) => {
    rememberSearch(globalQuery || auction.title);
    go('/auction/' + auction.id);
  };

  const shareAuction = async (auction: Auction) => {
    const url =
      window.location.origin +
      window.location.pathname +
      '#/auction/' +
      auction.id;
    try {
      if (navigator.share) {
        await navigator.share({
          title: auction.title,
          text: 'Take a look at ' + auction.title + ' on BidPH.',
          url,
        });
        return;
      }
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(url);
      toastMessage('Auction link copied to your clipboard.');
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      toastMessage('Could not share this auction. Copy the address bar link.');
    }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setBusyAction(true);
    try {
      const response = await api.put('/api/profile', { name: profileName });
      setSession(current =>
        current ? { ...current, profile: response.data.profile } : current
      );
      setUser(current =>
        current ? { ...current, name: response.data.profile.name } : current
      );
      toastMessage('Profile saved.');
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setBusyAction(false);
    }
  };

  const completeOnboarding = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedPhone = onboardingPhone
      .trim()
      .replace(/[\s().()-]/g, '');
    if (profileName.trim().length < 2) {
      setOnboardingError('Enter your display name.');
      return;
    }
    if (!/^(09\d{9}|\+639\d{9})$/.test(normalizedPhone)) {
      setOnboardingError('Enter a valid Philippine mobile number.');
      return;
    }
    if (onboardingCity.trim().length < 2) {
      setOnboardingError('Enter your city or province.');
      return;
    }
    setOnboardingError('');
    setOnboardingBusy(true);
    try {
      const response = await api.put('/api/profile', {
        name: profileName,
        phone: normalizedPhone,
        city: onboardingCity,
        accountType: onboardingRole,
        onboardingComplete: true,
      });
      const savedProfile =
        response.data?.profile ||
        response.data?.data?.profile ||
        response.data;
      if (
        !savedProfile ||
        typeof savedProfile.name !== 'string' ||
        savedProfile.onboardingComplete !== true
      ) {
        throw new Error('Your profile was not saved. Please try again.');
      }
      setSession(current =>
        current ? { ...current, profile: savedProfile } : current
      );
      setUser(current =>
        current ? { ...current, name: savedProfile.name } : current
      );
      setOnboardingOpen(false);
      toastMessage('Profile setup complete.');
    } catch (error) {
      setOnboardingError(getError(error).replaceAll('_', ' '));
    } finally {
      setOnboardingBusy(false);
    }
  };

  const enablePush = async () => {
    setPushBusy(true);
    try {
      await notifications.subscribe();
      setPushEnabled(true);
      toastMessage('Push notifications are enabled on this device.');
    } catch (error) {
      toastMessage(getError(error));
    } finally {
      setPushBusy(false);
    }
  };

  const submitReport = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedAuction) return;
    setBusyAction(true);
    try {
      await api.post('/api/auctions/' + selectedAuction.id + '/report', {
        reason: reportReason,
        details: reportDetails,
      });
      setReportDetails('');
      toastMessage('Your report was sent to the moderation team.');
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const openDispute = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedAuction) return;
    setBusyAction(true);
    try {
      await api.post('/api/auctions/' + selectedAuction.id + '/disputes', {
        reason: disputeReason,
        details: disputeDetails,
      });
      setDisputeReason('');
      setDisputeDetails('');
      toastMessage('Your case has been submitted to BidPH support.');
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const sendFeedback = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedAuction) return;
    setBusyAction(true);
    try {
      await api.post('/api/auctions/' + selectedAuction.id + '/feedback', {
        rating: feedbackRating,
        comment: feedbackComment,
      });
      toastMessage('Thank you. Your seller rating was recorded.');
      setFeedbackComment('');
      await loadDetail(selectedAuction.id);
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const markRead = async (notice: Notice) => {
    if (!user) return;
    try {
      await api.put('/api/me/notifications/' + notice.id + '/read', {});
      setNotices(current =>
        current.map(item =>
          item.id === notice.id ? { ...item, read: true } : item
        )
      );
    } catch (error) {
      toastMessage(getError(error));
    }
  };

  const performAdminAction = async (
    pathName: string,
    method: 'put' | 'post' | 'delete',
    data?: Record<string, unknown>
  ) => {
    setBusyAction(true);
    try {
      if (method === 'put') await api.put(pathName, data || {});
      else if (method === 'post') await api.post(pathName, data || {});
      else await api.delete(pathName);
      await loadAdminData();
      await loadCategories();
      toastMessage('Admin change saved.');
    } catch (error) {
      toastMessage(getError(error).replaceAll('_', ' '));
    } finally {
      setBusyAction(false);
    }
  };

  const addCategory = async (event: FormEvent) => {
    event.preventDefault();
    await performAdminAction('/api/admin/categories', 'post', {
      name: categoryName,
    });
    setCategoryName('');
  };

  const currentAuction = selectedAuction;
  const effectiveAuctionEnded = currentAuction
    ? currentAuction.status === 'ended' ||
      (currentAuction.endAt !== null &&
        currentAuction.endAt !== undefined &&
        currentAuction.endAt <= Date.now())
    : false;
  const liveAuctions = useMemo(
    () =>
      marketAuctions.filter(
        item => item.status === 'active' && (item.endAt || 0) > heroNow
      ),
    [marketAuctions, heroNow]
  );
  const closingAuctions = useMemo(
    () =>
      liveAuctions.filter(item =>
        isClosingWithin15Minutes(item.endAt, heroNow)
      ),
    [liveAuctions, heroNow]
  );
  const tickerAuctions = useMemo(
    () => [...liveAuctions].sort((a, b) => (a.endAt || 0) - (b.endAt || 0)),
    [liveAuctions]
  );
  const selectedTickerAuction = tickerAuctions.length
    ? tickerAuctions[tickerIndex % tickerAuctions.length]
    : null;
  const endingSoon = useMemo(
    () =>
      [...liveAuctions]
        .sort((a, b) => (a.endAt || 0) - (b.endAt || 0))
        .slice(0, 4),
    [liveAuctions]
  );
  const recentlyListed = useMemo(
    () =>
      [...marketAuctions]
        .filter(item => item.status === 'active' && (item.endAt || 0) > heroNow)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 4),
    [marketAuctions, heroNow]
  );
  const featuredAuction =
    endingSoon.length
      ? endingSoon[Math.min(heroFeaturedIndex, endingSoon.length - 1)]
      : null;
  const featuredRemainingSeconds = featuredAuction?.endAt
    ? Math.max(0, Math.floor((featuredAuction.endAt - heroNow) / 1000))
    : 0;
  const featuredRemainingLabel =
    featuredRemainingSeconds >= 3600
      ? `${Math.floor(featuredRemainingSeconds / 3600)}h ${Math.floor((featuredRemainingSeconds % 3600) / 60)}m`
      : `${String(Math.floor(featuredRemainingSeconds / 60)).padStart(2, '0')}:${String(featuredRemainingSeconds % 60).padStart(2, '0')}`;
  const relatedAuctions = useMemo(() => {
    if (!currentAuction) return [];
    const sameCategory = liveAuctions.filter(
      item =>
        item.id !== currentAuction.id &&
        item.categoryId === currentAuction.categoryId
    );
    const rest = liveAuctions.filter(
      item =>
        item.id !== currentAuction.id &&
        item.categoryId !== currentAuction.categoryId
    );
    return [...sameCategory, ...rest].slice(0, 4);
  }, [currentAuction, liveAuctions]);
  const sellerProfileActiveListings = useMemo(
    () =>
      (sellerProfile?.listings || []).filter(
        item => item.status === 'active' && (item.endAt || 0) > Date.now()
      ),
    [sellerProfile]
  );
  const sellerProfileEndedListings = useMemo(
    () =>
      (sellerProfile?.listings || []).filter(item => item.status === 'ended'),
    [sellerProfile]
  );
  const currentImages = currentAuction?.images || [];
  const currentImage = currentImages[activeImageIndex] || currentImages[0] || '';
  const isHighestBidder = Boolean(
    user &&
      currentAuction?.highestBidderId &&
      currentAuction.highestBidderId === user.userId
  );
  const hasBidOnCurrent = Boolean(
    user && bidHistory.some(bid => bid.bidderId === user.userId)
  );
  const canEditCurrent = currentAuction
    ? isEditableAuction(currentAuction, user?.userId)
    : false;
  const unreadCount = notices.filter(notice => !notice.read).length;
  const myBidAuctionCount = useMemo(
    () => new Set(myBids.map(bid => bid.auctionId)).size,
    [myBids]
  );
  const needsAuth = !user && !authLoading;
  const moveTicker = (direction: -1 | 1) => {
    if (!tickerAuctions.length) return;
    setTickerIndex(
      index => (index + direction + tickerAuctions.length) % tickerAuctions.length
    );
  };
  const openLiveAuctions = () => {
    setCategoryFilter('all');
    setExploreQuickFilter('all');
    go('/home');
  };
  const openClosingAuctions = () => {
    setCategoryFilter('all');
    setExploreQuickFilter('closing-15m');
    go('/explore');
  };
  const selectDepartment = (categoryId: string) => {
    setCategoryFilter(categoryId);
    setExploreQuickFilter('all');
    setDepartmentsOpen(false);
    go('/explore');
  };
  const openMyBids = () => {
    if (!user) {
      setMobileMenu(false);
      setDepartmentsOpen(false);
      void signIn();
      return;
    }
    setAccountTab('bids');
    go('/account');
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <div className="auction-ticker-bar">
        <div className="auction-ticker-focus">
          <button
            type="button"
            className="auction-ticker-control"
            aria-label="Previous live auction"
            disabled={tickerAuctions.length === 0}
            onClick={() => moveTicker(-1)}
          >
            <ChevronLeft size={15} />
          </button>
          {selectedTickerAuction ? (
            <>
              <span className="auction-ticker-live">
                <span />
                Live
              </span>
              <button
                type="button"
                className="auction-ticker-jump"
                aria-label={`Jump to ${selectedTickerAuction.title} auction details`}
                onClick={() => go('/auction/' + selectedTickerAuction.id)}
              >
                <span className="auction-ticker-title">
                  {selectedTickerAuction.title}, lot #
                  {selectedTickerAuction.id.slice(-3).toUpperCase()} closes in
                </span>
              </button>
              <span className="auction-ticker-countdown">
                <Countdown endAt={selectedTickerAuction.endAt} />
              </span>
            </>
          ) : (
            <span className="auction-ticker-title" role="status">
              {loading ? 'Checking live auctions…' : 'No live auctions right now'}
            </span>
          )}
          <button
            type="button"
            className="auction-ticker-control"
            aria-label="Next live auction"
            disabled={tickerAuctions.length === 0}
            onClick={() => moveTicker(1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="auction-ticker-right">
          <button type="button" onClick={() => go('/sell')}>Sell an item</button>
          <button type="button" onClick={() => go('/how-it-works')}>How it works</button>
          <span>EN · PHP</span>
        </div>
      </div>
      {!isDemoMode && !isSupabaseConfigured && (
        <div className="setup-warning-bar" role="status">
          <strong>Real mode active — Supabase keys needed:</strong> Copy{' '}
          <code>.env.example</code> to <code>.env.local</code>, add{' '}
          <code>VITE_SUPABASE_URL</code> &amp;{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>, and run{' '}
          <code>supabase/schema.sql</code>.
        </div>
      )}

      <header className={'site-header' + (headerScrolled ? ' is-scrolled' : '')}>
        <div className="header-inner">
          <a href="#/home" className="brand-lockup" onClick={() => go('/home')}>
            <span className="brand-mark">
              <Clock3 size={20} strokeWidth={2.2} />
            </span>
            <span className="brand-word">
              bid<span>ph</span>
              <i>.</i>
            </span>
          </a>

          <nav
            id="main-nav"
            className={'main-nav' + (mobileMenu ? ' nav-open' : '')}
            aria-label="Primary"
          >
            <a
              className={'nav-link-with-count' + (path === '/home' ? ' nav-active' : '')}
              href="#/home"
              onClick={openLiveAuctions}
              aria-current={path === '/home' ? 'page' : undefined}
            >
              <span><span className="nav-live-dot" />Live</span>
              <span className="header-nav-count">{liveAuctions.length}</span>
            </a>
            <a
              className={
                path === '/explore' || path.startsWith('/auction/')
                  ? 'nav-active nav-link-plain'
                  : 'nav-link-plain'
              }
              href="#/explore"
              onClick={() => go('/explore')}
              aria-current={
                path === '/explore' || path.startsWith('/auction/')
                  ? 'page'
                  : undefined
              }
            >
              Explore
            </a>
            <a
              className={
                'nav-link-plain' + (path === '/categories' ? ' nav-active' : '')
              }
              href="#/categories"
              onClick={() => go('/categories')}
              aria-current={path === '/categories' ? 'page' : undefined}
            >
              Categories
            </a>
            <button
              type="button"
              className={
                'header-nav-action nav-link-with-count' +
                (path === '/explore' && exploreQuickFilter === 'closing-15m'
                  ? ' nav-active'
                  : '')
              }
              onClick={openClosingAuctions}
              aria-current={
                path === '/explore' && exploreQuickFilter === 'closing-15m'
                  ? 'page'
                  : undefined
              }
            >
              <span>Closing</span>
              <span className="header-nav-count">{closingAuctions.length}</span>
            </button>
            <div className="department-menu" ref={departmentMenuRef}>
              <button
                type="button"
                className={
                  'department-trigger' +
                  (categoryFilter !== 'all' ? ' nav-active' : '')
                }
                aria-haspopup="true"
                aria-expanded={departmentsOpen}
                aria-controls="department-menu"
                onClick={() => setDepartmentsOpen(open => !open)}
              >
                Departments <ChevronDown size={13} />
              </button>
              <div
                className="department-popover"
                id="department-menu"
                role="menu"
                aria-label="Departments"
                hidden={!departmentsOpen}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => selectDepartment('all')}
                >
                  <span>All departments</span>
                  <small>{liveAuctions.length} live</small>
                </button>
                {categories.length ? (
                  categories.map(category => (
                    <button
                      key={category.id}
                      type="button"
                      role="menuitem"
                      onClick={() => selectDepartment(category.id)}
                    >
                      <span>{category.name}</span>
                      <small>
                        {liveAuctions.filter(
                          item => item.categoryId === category.id
                        ).length}{' '}
                        live
                      </small>
                    </button>
                  ))
                ) : (
                  <p role="status">No departments available.</p>
                )}
              </div>
            </div>
            <button
              type="button"
              className={
                'header-nav-action nav-link-with-count' +
                (path === '/account' && accountTab === 'bids'
                  ? ' nav-active'
                  : '')
              }
              onClick={openMyBids}
              aria-label={
                user
                  ? `My bids, ${myBidAuctionCount} auctions`
                  : 'My bids, sign in to view'
              }
              aria-current={
                path === '/account' && accountTab === 'bids' ? 'page' : undefined
              }
            >
              <span>My Bids</span>
              {user && (
                <span className="header-nav-count">{myBidAuctionCount}</span>
              )}
            </button>
            <a
              className="mobile-nav-only"
              href="#/sell"
              onClick={() => go('/sell')}
            >
              Sell an item
            </a>
            <a
              className="mobile-nav-only"
              href="#/how-it-works"
              onClick={() => go('/how-it-works')}
            >
              How it works
            </a>
          </nav>

          <div className="header-actions">
            <button
              className="header-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Search auctions"
              aria-keyshortcuts="Control+K Meta+K"
            >
              <Search size={16} />
              <span>Search</span>
              <kbd>
                <Command size={10} />K
              </kbd>
            </button>
            {user ? (
              <>
                <button
                  className="header-icon watchlist-trigger"
                  onClick={() => {
                    setAccountTab('watchlist');
                    go('/account');
                  }}
                  aria-label={
                    'Open watchlist, ' +
                    watchIds.length +
                    (watchIds.length === 1 ? ' saved auction' : ' saved auctions')
                  }
                >
                  <Heart size={19} />
                  {watchIds.length > 0 && (
                    <span className="header-count">
                      {watchIds.length > 9 ? '9+' : watchIds.length}
                    </span>
                  )}
                </button>
                <div className="notification-wrap">
                  <button
                    className="header-icon notification-trigger"
                    onClick={() => setNotificationOpen(value => !value)}
                    aria-label={
                    unreadCount > 0
                      ? 'Notifications, ' + unreadCount + ' unread'
                      : 'Notifications'
                  }
                    aria-expanded={notificationOpen}
                    aria-haspopup="true"
                    aria-controls="notification-popover"
                  >
                    <Bell size={19} />
                    {unreadCount > 0 && (
                      <span className="notification-dot">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {notificationOpen && (
                    <div
                      className="notification-popover"
                      id="notification-popover"
                    >
                      <div className="popover-head">
                        <strong>Notifications</strong>
                        <span>{unreadCount} unread</span>
                      </div>
                      {notices.length ? (
                        notices.slice(0, 6).map(notice => (
                          <button
                            key={notice.id}
                            className={
                              'notice-item' +
                              (!notice.read ? ' notice-unread' : '')
                            }
                            onClick={() => {
                              void markRead(notice);
                              if (notice.auctionId)
                                go('/auction/' + notice.auctionId);
                            }}
                          >
                            <span className="notice-icon">
                              <Bell size={15} />
                            </span>
                            <span>
                              <b>{notice.title}</b>
                              <small>{notice.message}</small>
                              <em>{timeSince(notice.createdAt)}</em>
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="popover-empty">You're all caught up.</p>
                      )}
                      {unreadCount > 0 && (
                        <button
                          className="popover-mark"
                          onClick={() => void markAllRead()}
                          disabled={busyAction}
                        >
                          <CheckCheck size={14} /> Mark all as read
                        </button>
                      )}
                      <button
                        className="popover-link"
                        onClick={() => go('/account')}
                      >
                        View account activity <ArrowRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="account-menu">
                  <button
                    className="account-trigger"
                    onClick={() => go('/account')}
                  >
                    <Avatar
                      name={session?.profile.name || user.name}
                      image={session?.profile.avatarUrl || user.picture}
                      size="small"
                    />
                    <span className="account-trigger-label">
                      <strong>
                        {(session?.profile.name || user.name || 'Account').split(' ')[0]}
                      </strong>
                      <small>{session?.profile.accountType || 'buyer'}</small>
                    </span>
                    <ChevronDown size={14} />
                  </button>
                  <div className="account-dropdown">
                    <div className="dropdown-person">
                      <strong>{session?.profile.name || user.name}</strong>
                      <small>{user.email}</small>
                    </div>
                    <a href="#/account" onClick={() => { setAccountTab('profile'); go('/account'); }}>
                      <User size={15} /> My account
                    </a>
                    <a href="#/account" onClick={() => { setAccountTab('bids'); go('/account'); }}>
                      <Gavel size={15} /> My bids
                    </a>
                    <a href="#/account" onClick={() => { setAccountTab('watchlist'); go('/account'); }}>
                      <Heart size={15} /> Watchlist
                    </a>
                    <a href="#/account" onClick={() => { setAccountTab('wins'); go('/account'); }}>
                      <CheckCircle2 size={15} /> Won auctions
                    </a>
                    <a href="#/account" onClick={() => { setAccountTab('notifications'); go('/account'); }}>
                      <Bell size={15} /> Notifications
                    </a>
                    <a href="#/account" onClick={() => { setAccountTab('profile'); go('/account'); }}>
                      <ShieldCheck size={15} /> Settings
                    </a>
                    <a href="#/seller">
                      <Store size={15} /> Seller studio
                    </a>
                    {session?.isAdmin && (
                      <a href="#/admin">
                        <ShieldCheck size={15} /> Admin control room
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSignInError('');
                        setSignInModalOpen(true);
                      }}
                    >
                      <User size={15} /> Switch account
                    </button>
                    <button onClick={() => void signOut()}>
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <button
                  className="header-signin-link"
                  onClick={() => void signIn()}
                  disabled={signInBusy}
                >
                  Sign in
                </button>
                <button
                  className="header-register-button"
                  onClick={() => {
                    setSignInError('');
                    setSignInMode('signup');
                    setSignInModalOpen(true);
                  }}
                  disabled={signInBusy}
                >
                  Register to bid
                </button>
              </>
            )}
            <button
              className="mobile-menu-button"
              onClick={() => setMobileMenu(value => !value)}
              aria-label="Toggle navigation"
              aria-expanded={mobileMenu}
              aria-controls="main-nav"
            >
              {mobileMenu ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {path === '/home' && (
          <>
            <section className="hero-section">
              <div className="hero-copy">
                <div className="section-kicker">
                  <span /> TIMED AUCTIONS · OBJECTS WORTH THE WAIT
                </div>
                <h1>
                  Every lot
                  <br />
                  has a <em>clock.</em>
                </h1>
                <p className="hero-description">
                  Bid on watches, furniture, ceramics and art as the timer runs
                  down. See where you stand on every lot, and make your move
                  before the final second.
                </p>
                <div className="hero-actions">
                  <button
                    className="button button-primary button-large"
                    onClick={() => go('/explore')}
                  >
                    Browse live lots <ArrowUpRight size={17} />
                  </button>
                  <button
                    className="button button-quiet button-large"
                    onClick={() => setHowItWorksModalOpen(true)}
                  >
                    How BidPH works <ArrowRight size={16} />
                  </button>
                </div>
              </div>
              <div className="hero-chronometer-card" id="featured-lot-card">
                {featuredAuction ? (
                  <>
                    <div className="hero-card-header">
                      <span className="hero-card-live">
                        <span /> LOT #{featuredAuction.id.slice(-3).toUpperCase()} ·{' '}
                        {featuredAuction.endAt &&
                        featuredAuction.endAt - Date.now() < 300000
                          ? 'CLOSING SOON'
                          : 'LIVE TIMED'}
                      </span>
                      <div className="hero-lot-switcher" role="tablist" aria-label="Featured live lots">
                        {endingSoon.slice(0, 3).map((item, index) => (
                          <button
                            key={item.id}
                            type="button"
                            role="tab"
                            aria-selected={heroFeaturedIndex === index}
                            className={heroFeaturedIndex === index ? 'active' : ''}
                            onClick={() => setHeroFeaturedIndex(index)}
                          >
                            {item.id.slice(-3).toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="hero-card-body">
                      <div className="hero-dial-row">
                        <div className="hero-dial" aria-label="Auction countdown clock">
                          <svg viewBox="0 0 200 200" role="img">
                            <circle cx="100" cy="100" r="94" fill="#f3f2ee" stroke="#161513" strokeWidth="3" />
                            <circle cx="100" cy="100" r="85" fill="none" stroke="#161513" strokeOpacity=".14" />
                            <g className="hero-dial-ticks">
                              {Array.from({ length: 60 }, (_, index) => (
                                <line
                                  key={index}
                                  x1="100"
                                  y1={index % 5 === 0 ? '14' : '16'}
                                  x2="100"
                                  y2={index % 5 === 0 ? '22' : '20'}
                                  stroke={index % 5 === 0 ? '#161513' : '#737069'}
                                  strokeWidth={index % 5 === 0 ? '1.8' : '1'}
                                  transform={`rotate(${index * 6} 100 100)`}
                                />
                              ))}
                            </g>
                            <text x="100" y="84" textAnchor="middle" className="hero-dial-label">REMAINING</text>
                            <text x="100" y="112" textAnchor="middle" className="hero-dial-time">
                              {featuredRemainingLabel}
                            </text>
                            <text x="100" y="132" textAnchor="middle" className="hero-dial-anti">60s ANTI-SNIPE</text>
                          </svg>
                        </div>
                        <div className="hero-lot-meta">
                          <span>{featuredAuction.categoryName}</span>
                          <h2>{featuredAuction.title}</h2>
                          <p>{featuredAuction.description.split('.')[0]}.</p>
                          <div className="hero-bidder-status">
                            <span>{featuredAuction.bidCount} bids placed</span>
                          </div>
                        </div>
                      </div>
                      <div className="hero-card-divider" />
                      <div className="hero-bid-row">
                        <div>
                          <small>Current high bid</small>
                          <strong>{money(featuredAuction.currentBid)}</strong>
                          {featuredAuction.highestBidderName && (
                            <span>by {featuredAuction.highestBidderName}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => go('/auction/' + featuredAuction.id)}
                        >
                          View lot <ArrowUpRight size={15} />
                        </button>
                      </div>
                    </div>
                    <div className="hero-card-footer">
                      <span>{featuredAuction.bidCount} accepted bids · Live sync</span>
                      <button
                        type="button"
                        onClick={() => toggleWatch(featuredAuction.id)}
                      >
                        {watchIds.includes(featuredAuction.id) ? '★ Watching' : '☆ Watch lot'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="hero-feature-card-empty">
                    <Gavel size={30} />
                    <h2>No live auctions</h2>
                    <p>Browse upcoming and recently completed listings.</p>
                    <button className="button button-primary" onClick={() => go('/explore')}>
                      Browse marketplace
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section className="trust-strip">
              <div>
                <span className="trust-icon">
                  <ShieldCheck size={19} />
                </span>
                <strong>Real bids, real people</strong>
                <small>Every offer is validated on the server.</small>
              </div>
              <div>
                <span className="trust-icon">
                  <Activity size={19} />
                </span>
                <strong>Live auction movement</strong>
                <small>Watch prices update across devices.</small>
              </div>
              <div>
                <span className="trust-icon">
                  <Clock3 size={19} />
                </span>
                <strong>Clear closing times</strong>
                <small>Know exactly when the clock ends.</small>
              </div>
            </section>

            {categories.length > 0 && (
              <section className="category-rail" aria-label="Browse by category">
                <div className="category-rail-head">
                  <span className="section-kicker">BROWSE BY CATEGORY</span>
                  <button
                    className="text-action"
                    onClick={() => {
                      setCategoryFilter('all');
                      go('/explore');
                    }}
                  >
                    All categories <ArrowRight size={14} />
                  </button>
                </div>
                <div className="category-rail-list">
                  {categories.slice(0, 8).map(category => {
                    const count = liveAuctions.filter(
                      item => item.categoryId === category.id
                    ).length;
                    return (
                      <button
                        key={category.id}
                        onClick={() => {
                          setCategoryFilter(category.id);
                          go('/explore');
                        }}
                      >
                        <Tag size={15} />
                        <span>{category.name}</span>
                        <small className="category-rail-count">
                          {count} live
                        </small>
                        <ArrowUpRight size={13} />
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="content-section home-auctions">
              <div className="section-heading">
                <div>
                  <div className="section-kicker">THE MARKET RIGHT NOW</div>
                  <h2>
                    Live on the block<span>.</span>
                  </h2>
                  <p>
                    Listings currently accepting bids from across the
                    Philippines.
                  </p>
                </div>
                <button
                  className="button button-outline"
                  onClick={() => go('/explore')}
                >
                  View all auctions <ArrowRight size={16} />
                </button>
              </div>
              {loading ? (
                <div className="auction-grid" aria-busy="true" aria-label="Loading current auctions">
                  {Array.from({ length: 4 }, (_, index) => (
                    <AuctionCardSkeleton key={index} />
                  ))}
                </div>
              ) : liveAuctions.length ? (
                <div className="auction-grid">
                  {liveAuctions.slice(0, 4).map(item => (
                    <AuctionCard
                      key={item.id}
                      auction={item}
                      watched={watchIds.includes(item.id)}
                      onWatch={toggleWatch}
                      onOpen={id => go('/auction/' + id)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Gavel size={25} />}
                  title="The block is clear—for now."
                  text="There are no approved live auctions yet. Be the first seller to put something interesting up for bidding."
                  action="Create the first listing"
                  onAction={() => go('/sell')}
                />
              )}
            </section>

            <section className="editorial-band">
              <div className="editorial-index">01 / BIDPH FIELD NOTES</div>
              <div className="editorial-content">
                <h2>
                  Good finds.
                  <br />
                  <em>Good people.</em>
                </h2>
                <p>
                  From everyday upgrades to hard-to-find collectibles, BidPH
                  brings buyers and sellers together through clear rules and a
                  little friendly competition.
                </p>
                <button
                  className="button button-light"
                  onClick={() => go('/how-it-works')}
                >
                  Get to know the process <ArrowUpRight size={16} />
                </button>
              </div>
              <div className="editorial-graphic">
                <div className="graphic-ring" />
                <div className="graphic-text">
                  BID
                  <br />
                  LOCAL<span>✳</span>
                </div>
              </div>
            </section>

            <section className="content-section ending-section">
              <div className="section-heading">
                <div>
                  <div className="section-kicker">DON'T LET THE CLOCK WIN</div>
                  <h2>
                    Ending soon<span>.</span>
                  </h2>
                  <p>Real listings with the closest verified end times.</p>
                </div>
                <button
                  className="text-action text-action-large"
                  onClick={() => go('/explore')}
                >
                  See the full market <ArrowRight size={16} />
                </button>
              </div>
              {endingSoon.length ? (
                <div className="ending-list">
                  {endingSoon.map(item => (
                    <button
                      key={item.id}
                      className="ending-row"
                      onClick={() => go('/auction/' + item.id)}
                    >
                      <ProductVisual auction={item} />
                      <span className="ending-title">
                        <strong>{item.title}</strong>
                        <small>
                          {item.sellerName} · {item.bidCount} bids
                        </small>
                      </span>
                      <span className="ending-price">
                        <small>Current bid</small>
                        <strong>{money(item.currentBid)}</strong>
                      </span>
                      <span className="ending-time">
                        <small>Time left</small>
                        <Countdown endAt={item.endAt} />
                      </span>
                      <ArrowUpRight size={18} />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="muted section-empty-note">
                  Ending-soon listings will appear here as approved auctions go
                  live.
                </p>
              )}
            </section>
          </>
        )}

        {path === '/explore' && (
          <section className="page-wrap">
            <div className="page-intro">
              <div className="section-kicker">BROWSE THE MARKET</div>
              <h1>
                Find your next <em>favourite.</em>
              </h1>
              <p>Explore live auctions from sellers across the Philippines.</p>
            </div>
            <div className="explore-toolbar">
              <div className="search-field">
                <Search size={18} />
                <input
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') setSearch('');
                  }}
                  placeholder="Search products, categories, sellers…"
                  aria-label="Search auctions"
                />
                {search ? (
                  <button
                    className="search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd>↵</kbd>
                )}
              </div>
              <label className="sort-field">
                <SlidersHorizontal size={17} />
                <select
                  value={sort}
                  onChange={event => setSort(event.target.value)}
                  aria-label="Sort auctions"
                >
                  <option value="ending">Ending soon</option>
                  <option value="newest">Recently listed</option>
                  <option value="popular">Most bids</option>
                  <option value="price-low">Lowest bid</option>
                  <option value="price-high">Highest bid</option>
                </select>
              </label>
              <label className="sort-field price-field">
                <Tag size={16} />
                <select
                  value={priceBand}
                  onChange={event => setPriceBand(event.target.value)}
                  aria-label="Filter by price"
                >
                  {PRICE_BANDS.map(band => (
                    <option key={band.id} value={band.id}>
                      {band.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="category-filter">
              <button
                className={
                  categoryFilter === 'all' && exploreQuickFilter === 'all'
                    ? 'filter-chip active'
                    : 'filter-chip'
                }
                onClick={() => {
                  setCategoryFilter('all');
                  setExploreQuickFilter('all');
                }}
              >
                All categories
              </button>
              <button
                className={
                  exploreQuickFilter === 'ending-24h'
                    ? 'filter-chip active'
                    : 'filter-chip'
                }
                onClick={() =>
                  setExploreQuickFilter(current =>
                    current === 'ending-24h' ? 'all' : 'ending-24h'
                  )
                }
              >
                <Timer size={13} /> Ending &lt; 24h
              </button>
              <button
                className={
                  exploreQuickFilter === 'closing-15m'
                    ? 'filter-chip active'
                    : 'filter-chip'
                }
                onClick={() =>
                  setExploreQuickFilter(current =>
                    current === 'closing-15m' ? 'all' : 'closing-15m'
                  )
                }
              >
                <Clock3 size={13} /> Closing &lt; 15m
                {closingAuctions.length > 0 && (
                  <span className="filter-chip-count">
                    {closingAuctions.length}
                  </span>
                )}
              </button>
              {user && (
                <button
                  className={
                    exploreQuickFilter === 'my-bids'
                      ? 'filter-chip active'
                      : 'filter-chip'
                  }
                  onClick={() =>
                    setExploreQuickFilter(current =>
                      current === 'my-bids' ? 'all' : 'my-bids'
                    )
                  }
                >
                  <Gavel size={13} /> My bids
                </button>
              )}
              {categories.map(category => (
                <button
                  key={category.id}
                  className={
                    categoryFilter === category.id
                      ? 'filter-chip active'
                      : 'filter-chip'
                  }
                  onClick={() => {
                    setCategoryFilter(category.id);
                    setExploreQuickFilter('all');
                  }}
                >
                  {category.name}
                </button>
              ))}
            </div>
            {(() => {
              const myBidIds = new Set(myBids.map(b => b.auctionId));
              const filteredExplore = auctions.filter(item => {
                if (exploreQuickFilter === 'ending-24h') {
                  return (
                    Boolean(item.endAt) &&
                    (item.endAt as number) - Date.now() <= 86_400_000
                  );
                }
                if (exploreQuickFilter === 'closing-15m') {
                  return isClosingWithin15Minutes(item.endAt, heroNow);
                }
                if (exploreQuickFilter === 'my-bids') {
                  return myBidIds.has(item.id);
                }
                return true;
              });
              const hasActiveFilters =
                Boolean(search.trim()) ||
                categoryFilter !== 'all' ||
                priceBand !== 'all' ||
                exploreQuickFilter !== 'all';
              return (
                <>
                  <div className="result-line">
                    <span>
                      {filteredExplore.length}{' '}
                      {filteredExplore.length === 1 ? 'auction' : 'auctions'} in
                      this view
                    </span>
                    <span className="result-line-right">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          className="clear-filters-link"
                          onClick={() => {
                            setSearch('');
                            setCategoryFilter('all');
                            setPriceBand('all');
                            setExploreQuickFilter('all');
                            setSort('ending');
                          }}
                        >
                          Clear filters
                        </button>
                      )}
                      <span>
                        <span className="live-dot" /> Live listings only
                      </span>
                    </span>
                  </div>
                  {loading ? (
                    <div
                      className="auction-grid explore-grid"
                      aria-busy="true"
                      aria-label="Loading auctions"
                    >
                      {Array.from({ length: 8 }, (_, index) => (
                        <AuctionCardSkeleton key={index} />
                      ))}
                    </div>
                  ) : filteredExplore.length ? (
                    <div className="auction-grid explore-grid">
                      {filteredExplore.map(item => (
                        <AuctionCard
                          key={item.id}
                          auction={item}
                          watched={watchIds.includes(item.id)}
                          onWatch={toggleWatch}
                          onOpen={id => go('/auction/' + id)}
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Search size={24} />}
                      title="No matching auctions."
                      text="Try another search or category. New listings appear after the moderation team approves them."
                      action="Clear filters"
                      onAction={() => {
                        setSearch('');
                        setCategoryFilter('all');
                        setPriceBand('all');
                        setExploreQuickFilter('all');
                        setSort('ending');
                      }}
                    />
                  )}
                </>
              );
            })()}
          </section>
        )}

        {path.startsWith('/auction/') && (
          <section className="page-wrap detail-page">
            <button className="back-link" onClick={() => go('/explore')}>
              <ArrowLeft size={16} /> Back to auctions
            </button>
            {detailLoading ? (
              <div className="loading-row">Loading auction details…</div>
            ) : currentAuction ? (
              <>
                <div className="detail-layout">
                  <div className="detail-gallery">
                    <button
                      className="detail-main-image"
                      onClick={() => {
                        if (currentImages.length) {
                          setLightboxIndex(activeImageIndex);
                        }
                      }}
                      aria-label={
                        currentImages.length
                          ? 'Open photo viewer'
                          : currentAuction.title
                      }
                    >
                      {currentImage ? (
                        <>
                          <img
                            src={currentImage}
                            alt={currentAuction.title}
                            decoding="async"
                          />
                          <span className="zoom-hint">
                            <ZoomIn size={14} /> View larger
                          </span>
                          <span className="visual-category">
                            {currentAuction.categoryName}
                          </span>
                        </>
                      ) : (
                        <ProductVisual auction={currentAuction} large />
                      )}
                    </button>
                    {currentImages.length > 1 && (
                      <div className="gallery-thumbs" aria-label="Listing photos">
                        {currentImages.map((image, index) => (
                          <button
                            key={image}
                            className={
                              index === activeImageIndex ? 'active' : ''
                            }
                            onClick={() => setActiveImageIndex(index)}
                            aria-label={
                              'View photo ' + (index + 1) + ' of ' + currentImages.length
                            }
                            aria-pressed={index === activeImageIndex}
                          >
                            <img
                              src={image}
                              alt={currentAuction.title + ' ' + (index + 1)}
                              loading="lazy"
                              decoding="async"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="detail-info">
                    <div className="detail-overline">
                      <span>{currentAuction.categoryName}</span>
                      <span
                        className={
                          'status-label status-' + currentAuction.status
                        }
                      >
                        {currentAuction.status}
                      </span>
                    </div>
                    <h1>{currentAuction.title}</h1>
                    <button
                      className="seller-line"
                      onClick={() =>
                        go('/seller-profile/' + currentAuction.sellerId)
                      }
                    >
                      <Avatar name={currentAuction.sellerName} size="normal" />
                      <span>
                        <strong>{currentAuction.sellerName}</strong>
                        <small>
                          {sellerInfo?.ratingAverage ? (
                            <>
                              <Star size={12} fill="currentColor" />{' '}
                              {sellerInfo.ratingAverage.toFixed(1)} ·{' '}
                              {sellerInfo.ratingCount} ratings
                            </>
                          ) : (
                            'New seller'
                          )}
                          {sellerInfo?.memberSince
                            ? ' · Since ' +
                              new Date(sellerInfo.memberSince).getFullYear()
                            : ''}{' '}
                          · Seller profile
                        </small>
                      </span>
                      <ChevronRight size={17} />
                    </button>
                    <div className="detail-bid-panel">
                      <div className="detail-bid-head">
                        <span>
                          {currentAuction.bidCount
                            ? 'Current highest bid'
                            : 'Starting bid'}
                        </span>
                        <span className="live-state">
                          <span className="live-dot" />{' '}
                          {currentAuction.status === 'active' && !effectiveAuctionEnded
                            ? liveReady
                              ? 'LIVE UPDATES ON'
                              : 'LIVE AUCTION'
                            : currentAuction.status.toUpperCase()}
                        </span>
                      </div>
                      <strong className="detail-current-bid">
                        {money(currentAuction.currentBid)}
                      </strong>
                      <div className="bid-state-banner" role="status" aria-live="polite">
                        {effectiveAuctionEnded ? (
                          <><Clock3 size={13} /> This auction has ended</>
                        ) : currentAuction.status === 'pending' ? (
                          <><Clock3 size={13} /> This auction is awaiting approval</>
                        ) : currentAuction.status === 'removed' ? (
                          <><AlertTriangle size={13} /> This listing has been removed</>
                        ) : currentAuction.status === 'rejected' ? (
                          <><AlertTriangle size={13} /> This listing was not approved</>
                        ) : currentAuction.sellerId === user?.userId ? (
                          <><Store size={13} /> This is your own listing</>
                        ) : isHighestBidder ? (
                          <><Trophy size={13} /> You are the highest bidder</>
                        ) : hasBidOnCurrent ? (
                          <><AlertTriangle size={13} /> You have been outbid</>
                        ) : !user ? (
                          <><User size={13} /> Sign in to bid</>
                        ) : (
                          <><Gavel size={13} /> No competing bid can be assumed</>
                        )}
                      </div>
                      {liveBidNotice && (
                        <div className="live-bid-flash" role="status">
                          <Zap size={13} /> New bid of{' '}
                          {money(liveBidNotice.amount)} by {liveBidNotice.name}
                        </div>
                      )}
                      <div className="detail-bid-foot">
                        <span>{currentAuction.bidCount} accepted bids</span>
                        <span>
                          Minimum increment {money(currentAuction.minIncrement)}
                        </span>
                      </div>
                    </div>
                    <div className="detail-timer-row">
                      <div>
                        <small>
                          {currentAuction.status === 'pending'
                            ? 'Auction start'
                            : 'Time remaining'}
                        </small>
                        <strong>
                          <Countdown endAt={currentAuction.endAt} />
                        </strong>
                      </div>
                      <div>
                        <small>Closes</small>
                        <strong>
                          {currentAuction.endAt
                            ? new Date(currentAuction.endAt).toLocaleString(
                                'en-PH',
                                { dateStyle: 'medium', timeStyle: 'short' }
                              )
                            : 'After approval'}
                        </strong>
                      </div>
                    </div>
                    {currentAuction.status === 'active' && !effectiveAuctionEnded && (
                      <div className="bid-box">
                        <div className="bid-box-heading">
                          <div>
                            <strong>Make your move</strong>
                            <small className="bid-antisnipe-note">
                              <Timer size={12} /> 60s anti-snipe protection
                            </small>
                          </div>
                          <span className="bid-min-pill">
                            Min:{' '}
                            {money(
                              currentAuction.bidCount
                                ? currentAuction.currentBid +
                                    currentAuction.minIncrement
                                : currentAuction.startingBid
                            )}
                          </span>
                        </div>
                        {!user ? (
                          <div className="bid-signin-gate">
                            <p>
                              Sign in to place verified bids, track live outbids,
                              and save this lot to your watchlist.
                            </p>
                            <div className="bid-signin-actions">
                              <button
                                className="button button-google"
                                onClick={() => void signInWithGoogle()}
                                disabled={signInBusy}
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 18 18"
                                  aria-hidden="true"
                                  focusable="false"
                                >
                                  <path
                                    fill="#4285F4"
                                    d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
                                  />
                                  <path
                                    fill="#34A853"
                                    d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
                                  />
                                  <path
                                    fill="#FBBC05"
                                    d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
                                  />
                                  <path
                                    fill="#EA4335"
                                    d="M9 3.58c1.32 0 2.5.45 3.44 1.34l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
                                  />
                                </svg>
                                {signInBusy ? 'Signing in…' : 'Continue with Google'}
                              </button>
                              <button
                                className="button button-primary"
                                onClick={() => void signIn()}
                                disabled={signInBusy}
                              >
                                Sign in to bid <ArrowUpRight size={15} />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {(() => {
                              const minimum = currentAuction.bidCount
                                ? currentAuction.currentBid +
                                  currentAuction.minIncrement
                                : currentAuction.startingBid;
                              const candidates = [
                                { label: 'Min bid', amount: minimum },
                                {
                                  label: '+₱250',
                                  amount: Math.max(
                                    minimum,
                                    currentAuction.currentBid + 250
                                  ),
                                },
                                {
                                  label: '+₱500',
                                  amount: Math.max(
                                    minimum,
                                    currentAuction.currentBid + 500
                                  ),
                                },
                                {
                                  label: '+₱1,000',
                                  amount: Math.max(
                                    minimum,
                                    currentAuction.currentBid + 1000
                                  ),
                                },
                              ];
                              const uniqueChips = candidates.filter(
                                (item, idx, arr) =>
                                  arr.findIndex(x => x.amount === item.amount) ===
                                  idx
                              );
                              const disabledBid =
                                currentAuction.sellerId === user.userId ||
                                currentAuction.highestBidderId === user.userId ||
                                busyAction;
                              return (
                                <>
                                  <div className="quick-bids">
                                    {uniqueChips.map(chip => (
                                      <button
                                        key={chip.amount}
                                        className="quick-bid-chip"
                                        onClick={() => requestBid(chip.amount)}
                                        disabled={disabledBid}
                                      >
                                        <span className="quick-bid-step">
                                          {chip.label}
                                        </span>
                                        <strong>{money(chip.amount)}</strong>
                                      </button>
                                    ))}
                                  </div>
                                  <div className="custom-bid-row">
                                    <div className="peso-input">
                                      <span>₱</span>
                                      <input
                                        id="bid-amount"
                                        type="text"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        value={bidAmount}
                                        aria-describedby="bid-minimum-hint"
                                        aria-invalid={
                                          Boolean(bidAmount) &&
                                          (!Number.isSafeInteger(Number(bidAmount)) ||
                                            Number(bidAmount) < minimum ||
                                            Number(bidAmount) > 1000000000)
                                        }
                                        onChange={event =>
                                          setBidAmount(event.target.value)
                                        }
                                        onKeyDown={event => {
                                          if (
                                            event.key === 'Enter' &&
                                            !disabledBid &&
                                            bidAmount &&
                                            Number.isSafeInteger(Number(bidAmount)) &&
                                            Number(bidAmount) >= minimum &&
                                            Number(bidAmount) <= 1000000000
                                          ) {
                                            event.preventDefault();
                                            requestBid(Number(bidAmount));
                                          }
                                        }}
                                        placeholder={String(minimum)}
                                        aria-label="Custom bid amount in pesos"
                                      />
                                    </div>
                                    <button
                                      className="button button-primary"
                                      disabled={
                                        disabledBid ||
                                        !bidAmount ||
                                        !Number.isSafeInteger(Number(bidAmount)) ||
                                        Number(bidAmount) > 1000000000 ||
                                        Number(bidAmount) < minimum
                                      }
                                      onClick={() => requestBid(Number(bidAmount))}
                                    >
                                      {busyAction
                                        ? 'Submitting…'
                                        : instantBidEnabled
                                        ? 'Instant bid'
                                        : 'Place bid'}
                                    </button>
                                  </div>
                                  <p id="bid-minimum-hint" className="bid-validation-hint">
                                    Minimum next bid: {money(minimum)} in whole pesos.
                                  </p>
                                  {bidError && (
                                    <p className="bid-validation-error" role="alert" aria-live="assertive">
                                      {bidError}
                                    </p>
                                  )}
                                  {bidAmount &&
                                    Number(bidAmount) < minimum && (
                                      <p className="bid-validation-error">
                                        Enter at least {money(minimum)} in whole
                                        pesos.
                                      </p>
                                    )}
                                  <div className="bid-box-controls">
                                    <label className="instant-bid-toggle">
                                      <input
                                        type="checkbox"
                                        checked={instantBidEnabled}
                                        onChange={event =>
                                          setInstantBidEnabled(
                                            event.target.checked
                                          )
                                        }
                                      />
                                      <span>1-click fast bid (skip confirm)</span>
                                    </label>
                                    {isDemoMode && currentAuction.sellerId !== user.userId && (
                                      <button
                                        type="button"
                                        className="simulate-rival-btn"
                                        onClick={() =>
                                          void simulateRivalBid(currentAuction.id)
                                        }
                                        disabled={simulatingBid}
                                        title="Simulate another bidder placing a live offer"
                                      >
                                        <Sparkles size={13} />
                                        {simulatingBid
                                          ? 'Bidding…'
                                          : 'Simulate rival bid'}
                                      </button>
                                    )}
                                  </div>
                                </>
                              );
                            })()}
                            {currentAuction.sellerId === user.userId && (
                              <p className="bid-hint">
                                You cannot place bids on your own listing.
                              </p>
                            )}
                            {currentAuction.highestBidderId === user.userId && (
                              <p className="bid-hint bid-hint-leading">
                                You are currently leading! You can test being
                                outbid with “Simulate rival bid” or wait for
                                another bidder.
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    <div className="detail-action-row">
                      <button
                        className={
                          'button button-outline' +
                          (watchIds.includes(currentAuction.id)
                            ? ' button-saved'
                            : '')
                        }
                        onClick={() => void toggleWatch(currentAuction.id)}
                      >
                        <Heart
                          size={16}
                          fill={
                            watchIds.includes(currentAuction.id)
                              ? 'currentColor'
                              : 'none'
                          }
                        />{' '}
                        {watchIds.includes(currentAuction.id)
                          ? 'Saved'
                          : 'Add to watchlist'}
                      </button>
                      <button
                        className="button button-quiet"
                        onClick={() => void shareAuction(currentAuction)}
                      >
                        <Share2 size={15} /> Share
                      </button>
                      {canEditCurrent && (
                        <button
                          className="button button-quiet"
                          onClick={() =>
                            go('/seller/edit/' + currentAuction.id)
                          }
                        >
                          <Pencil size={15} /> Edit listing
                        </button>
                      )}
                      {isDemoMode &&
                        user &&
                        currentAuction.sellerId === user.userId &&
                        currentAuction.status === 'active' &&
                        !effectiveAuctionEnded && (
                          <button
                            className="button button-outline"
                            onClick={() => void closeAuctionNow(currentAuction.id)}
                            disabled={busyAction}
                          >
                            <CheckCircle2 size={15} /> Close auction now
                          </button>
                        )}
                      {user && currentAuction.sellerId !== user.userId && (
                        <button
                          className="button button-quiet"
                          onClick={() =>
                            document
                              .getElementById('report-form')
                              ?.scrollIntoView({ behavior: 'smooth' })
                          }
                        >
                          Report listing
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="detail-lower-grid">
                  <section className="detail-panel">
                    <div className="panel-title">
                      <h2>About this listing</h2>
                      <span>DESCRIPTION</span>
                    </div>
                    <p className="description-copy">
                      {currentAuction.description}
                    </p>
                    <div className="spec-grid">
                      {currentAuction.condition && (
                        <div>
                          <small>Condition</small>
                          <strong>{currentAuction.condition}</strong>
                        </div>
                      )}
                      <div>
                        <small>Starting bid</small>
                        <strong>{money(currentAuction.startingBid)}</strong>
                      </div>
                      <div>
                        <small>Minimum increment</small>
                        <strong>{money(currentAuction.minIncrement)}</strong>
                      </div>
                      <div>
                        <small>Auction length</small>
                        <strong>{currentAuction.durationDays} days</strong>
                      </div>
                      <div>
                        <small>Listed</small>
                        <strong>{compactDate(currentAuction.createdAt)}</strong>
                      </div>
                    </div>
                  </section>
                  <section className="detail-panel bid-history-panel">
                    <div className="panel-title">
                      <h2>Bid history</h2>
                      <span>{bidHistory.length} RECENT</span>
                    </div>
                    {bidHistory.length ? (
                      <div className="bid-history-list">
                        {bidHistory.map((bid, index) => {
                          const isMine = user && bid.bidderId === user.userId;
                          return (
                            <div
                              className={
                                'bid-history-row' +
                                (index === 0 ? ' is-leading' : '') +
                                (isMine ? ' is-mine' : '')
                              }
                              key={bid.id}
                            >
                              <span className="bid-rank">
                                {index === 0 ? (
                                  <Zap size={15} />
                                ) : (
                                  String(index + 1).padStart(2, '0')
                                )}
                              </span>
                              <span>
                                <strong>
                                  {bid.bidderName}
                                  {isMine && (
                                    <span className="bid-tag bid-tag-you">
                                      You
                                    </span>
                                  )}
                                  {index === 0 && (
                                    <span className="bid-tag bid-tag-lead">
                                      Leading
                                    </span>
                                  )}
                                </strong>
                                <small>{timeSince(bid.createdAt)}</small>
                              </span>
                              <strong>{money(bid.amount)}</strong>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="muted">
                        No bids yet. The first accepted bid will appear here.
                      </p>
                    )}
                  </section>
                </div>

                {user &&
                  currentAuction.status === 'ended' &&
                  (currentAuction.sellerId === user.userId ||
                    currentAuction.winnerId === user.userId) && (
                    <section
                      id="handover-chat"
                      className="detail-panel followup-panel handover-panel"
                    >
                      <div className="panel-title">
                        <div>
                          <span className="section-kicker">
                            <span /> HANDOVER &amp; CONTACT
                          </span>
                          <h2>
                            {currentAuction.sellerId === user.userId
                              ? 'Contact winning bidder'
                              : 'Contact seller for handover'}
                          </h2>
                        </div>
                        <span className="status-label status-ended">
                          {currentAuction.winnerName || 'WINNER'}
                        </span>
                      </div>

                      {handoverContact ? (
                        <div className="handover-contact-card">
                          <div className="handover-person">
                            <Avatar name={handoverContact.name} />
                            <div>
                              <strong>{handoverContact.name}</strong>
                              <small>
                                {handoverContact.role === 'winner'
                                  ? 'Winning bidder'
                                  : 'Verified seller'}{' '}
                                · Winning bid {money(currentAuction.currentBid)}
                              </small>
                            </div>
                          </div>
                          <div className="handover-contact-meta">
                            <span>
                              <MapPin size={14} /> {handoverContact.city}
                            </span>
                            <a href={'mailto:' + handoverContact.email}>
                              <Mail size={14} /> {handoverContact.email}
                            </a>
                            <a href={'tel:' + handoverContact.phone}>
                              <Phone size={14} /> {handoverContact.phone}
                            </a>
                          </div>
                          <div className="handover-contact-actions">
                            <a
                              className="button button-primary button-small"
                              href={
                                'mailto:' +
                                handoverContact.email +
                                '?subject=' +
                                encodeURIComponent(
                                  'BidPH Handover: ' + currentAuction.title
                                )
                              }
                            >
                              <Mail size={14} /> Email{' '}
                              {handoverContact.role === 'winner'
                                ? 'winner'
                                : 'seller'}
                            </a>
                            <button
                              type="button"
                              className="button button-outline button-small"
                              onClick={() => {
                                const text = `${handoverContact.name} | ${handoverContact.email} | ${handoverContact.phone} (${handoverContact.city})`;
                                void navigator.clipboard
                                  ?.writeText(text)
                                  .then(() =>
                                    toastMessage('Contact details copied.')
                                  );
                              }}
                            >
                              Copy contact
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="muted">
                          {currentAuction.sellerId === user.userId
                            ? currentAuction.winnerName
                              ? `Winner: ${currentAuction.winnerName}. Send a message below to coordinate pickup or delivery.`
                              : 'This auction ended with no winning bids.'
                            : `Seller: ${currentAuction.sellerName}. Send a message below to coordinate handover.`}
                        </p>
                      )}

                      {(currentAuction.winnerId ||
                        currentAuction.winnerName) && (
                        <div className="handover-chat-box">
                          <div className="handover-messages">
                            {handoverMessages.length ? (
                              handoverMessages.map(msg => {
                                const isSelf = msg.senderId === user.userId;
                                return (
                                  <div
                                    key={msg.id}
                                    className={
                                      'handover-msg' +
                                      (isSelf ? ' is-self' : '')
                                    }
                                  >
                                    <div className="handover-msg-meta">
                                      <strong>
                                        {isSelf ? 'You' : msg.senderName}
                                      </strong>
                                      <small>{timeSince(msg.createdAt)}</small>
                                    </div>
                                    <p>{msg.text}</p>
                                  </div>
                                );
                              })
                            ) : (
                              <p className="muted">
                                No messages yet. Start coordinating meetup or
                                courier details below.
                              </p>
                            )}
                          </div>
                          <div className="handover-quick-replies">
                            {[
                              'Hi! When are you free for pickup?',
                              'Can we arrange Lalamove / Grab Express?',
                              'Please share preferred payment & meetup details.',
                            ].map(template => (
                              <button
                                key={template}
                                type="button"
                                onClick={() =>
                                  void sendHandoverMessage(
                                    currentAuction.id,
                                    template
                                  )
                                }
                                disabled={handoverBusy}
                              >
                                {template}
                              </button>
                            ))}
                          </div>
                          <form
                            className="handover-compose"
                            onSubmit={event => {
                              event.preventDefault();
                              void sendHandoverMessage(currentAuction.id);
                            }}
                          >
                            <input
                              type="text"
                              value={handoverDraft}
                              onChange={event =>
                                setHandoverDraft(event.target.value)
                              }
                              placeholder="Write a message about pickup, courier, or payment…"
                              disabled={handoverBusy}
                            />
                            <button
                              type="submit"
                              className="button button-primary"
                              disabled={handoverBusy || !handoverDraft.trim()}
                            >
                              <Send size={15} /> Send
                            </button>
                          </form>
                        </div>
                      )}
                    </section>
                  )}

                {currentAuction.status === 'ended' &&
                  user &&
                  currentAuction.winnerId === user.userId && (
                    <section className="detail-panel followup-panel">
                      <div className="panel-title">
                        <h2>You won this auction</h2>
                        <span className="status-label status-ended">
                          WINNER
                        </span>
                      </div>
                      <p>
                        Coordinate directly with the seller to arrange the
                        handover. BidPH does not collect payment or hold funds.
                      </p>
                      <form onSubmit={sendFeedback} className="feedback-form">
                        <label>Rate the seller</label>
                        <div className="rating-picker">
                          {[1, 2, 3, 4, 5].map(rating => (
                            <button
                              type="button"
                              key={rating}
                              onClick={() => setFeedbackRating(rating)}
                              className={
                                rating <= feedbackRating ? 'rating-active' : ''
                              }
                            >
                              <Star size={20} fill="currentColor" />
                            </button>
                          ))}
                        </div>
                        <textarea
                          value={feedbackComment}
                          onChange={event =>
                            setFeedbackComment(event.target.value)
                          }
                          placeholder="Share a note about your experience (optional)."
                        />
                        <button
                          className="button button-primary"
                          disabled={busyAction}
                        >
                          Submit seller rating
                        </button>
                      </form>
                    </section>
                  )}

                {user &&
                  currentAuction.status === 'ended' &&
                  (currentAuction.sellerId === user.userId ||
                    currentAuction.winnerId === user.userId) && (
                    <section className="detail-panel followup-panel">
                      <h2>Need help with this auction?</h2>
                      <form className="stack-form" onSubmit={openDispute}>
                        <input
                          value={disputeReason}
                          onChange={event =>
                            setDisputeReason(event.target.value)
                          }
                          placeholder="Issue title"
                          required
                        />
                        <textarea
                          value={disputeDetails}
                          onChange={event =>
                            setDisputeDetails(event.target.value)
                          }
                          placeholder="Describe the issue (at least 20 characters)."
                          minLength={20}
                          required
                        />
                        <button
                          className="button button-outline"
                          disabled={busyAction}
                        >
                          Open a support case
                        </button>
                      </form>
                    </section>
                  )}

                {user && currentAuction.sellerId !== user.userId && (
                  <section
                    className="detail-panel report-panel"
                    id="report-form"
                  >
                    <div className="panel-title">
                      <h2>Something doesn't look right?</h2>
                      <span>MARKETPLACE SAFETY</span>
                    </div>
                    <form className="report-form" onSubmit={submitReport}>
                      <select
                        value={reportReason}
                        onChange={event => setReportReason(event.target.value)}
                      >
                        <option>Misleading or inaccurate description</option>
                        <option>Prohibited or restricted item</option>
                        <option>Suspicious seller activity</option>
                        <option>Image or ownership concern</option>
                        <option>Other marketplace concern</option>
                      </select>
                      <input
                        value={reportDetails}
                        onChange={event => setReportDetails(event.target.value)}
                        placeholder="Add context (optional)"
                      />
                      <button
                        className="button button-quiet"
                        disabled={busyAction}
                      >
                        Send report <ArrowUpRight size={14} />
                      </button>
                    </form>
                  </section>
                )}

                {relatedAuctions.length > 0 && (
                  <section className="related-section">
                    <div className="section-heading">
                      <div>
                        <div className="section-kicker">KEEP EXPLORING</div>
                        <h2>
                          More finds on the block<span>.</span>
                        </h2>
                        <p>
                          Other live auctions worth a look before the clock
                          runs out.
                        </p>
                      </div>
                      <button
                        className="button button-outline"
                        onClick={() => go('/explore')}
                      >
                        Browse all auctions <ArrowRight size={16} />
                      </button>
                    </div>
                    <div className="auction-grid">
                      {relatedAuctions.map(item => (
                        <AuctionCard
                          key={item.id}
                          auction={item}
                          watched={watchIds.includes(item.id)}
                          onWatch={toggleWatch}
                          onOpen={id => go('/auction/' + id)}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </>
            ) : (
              <EmptyState
                icon={<Package size={24} />}
                title="This auction isn't available."
                text="The listing may have been removed or the link may be incorrect."
                action="Return to explore"
                onAction={() => go('/explore')}
              />
            )}
          </section>
        )}

        {path.startsWith('/seller/edit/') && (
          <section className="page-wrap edit-page">
            <button className="back-link" onClick={() => go('/seller')}>
              <ArrowLeft size={16} /> Back to seller studio
            </button>
            {editLoading ? (
              <div className="loading-row">Loading your listing…</div>
            ) : !editAuction ? (
              <EmptyState
                icon={<Package size={24} />}
                title="Listing not found."
                text="The listing may have been removed, or the link may be incorrect."
                action="Back to seller studio"
                onAction={() => go('/seller')}
              />
            ) : !user ? (
              <div className="sign-in-prompt">
                <ShieldCheck size={28} />
                <h2>Sign in to edit this listing</h2>
                <p>Only the seller who created a listing can edit it.</p>
                <button
                  className="button button-primary"
                  onClick={() => void signIn()}
                >
                  Continue to sign in <ArrowRight size={16} />
                </button>
              </div>
            ) : !isEditableAuction(editAuction, user.userId) ? (
              <EmptyState
                icon={<Pencil size={24} />}
                title="This listing can no longer be edited."
                text="Listings can only be edited by their seller before the first bid is accepted. You can still open the listing to follow its progress."
                action="Open listing"
                onAction={() => go('/auction/' + editAuction.id)}
              />
            ) : (
              <>
                <div className="page-intro">
                  <div className="section-kicker">REFINE YOUR LISTING</div>
                  <h1>
                    Edit your <em>listing.</em>
                  </h1>
                  <p>
                    Update the details buyers see. Once the first bid lands,
                    the listing is locked.
                  </p>
                </div>
                <form className="listing-form" onSubmit={saveEditedAuction}>
                  <div className="form-section">
                    <div className="form-section-title">
                      <span>01</span>
                      <div>
                        <h2>Item details</h2>
                        <p>
                          Keep the title and description accurate. Buyers rely
                          on them when deciding to bid.
                        </p>
                      </div>
                    </div>
                    <label className="field-label">
                      Product title
                      <input
                        required
                        minLength={4}
                        maxLength={100}
                        value={editForm.title}
                        onChange={event =>
                          setEditForm(current => ({
                            ...current,
                            title: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field-label">
                      Description
                      <textarea
                        required
                        minLength={20}
                        maxLength={5000}
                        rows={5}
                        value={editForm.description}
                        onChange={event =>
                          setEditForm(current => ({
                            ...current,
                            description: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field-label">
                      Condition
                      <select
                        value={editForm.condition}
                        onChange={event =>
                          setEditForm(current => ({
                            ...current,
                            condition: event.target.value,
                          }))
                        }
                      >
                        <option value="">Choose condition</option>
                        <option value="New">New</option>
                        <option value="Like new">Like new</option>
                        <option value="Excellent">Excellent</option>
                        <option value="Good">Good</option>
                        <option value="Fair">Fair</option>
                        <option value="For parts">For parts</option>
                      </select>
                    </label>
                    <div className="field-label">
                      Product photos{' '}
                      <span className="field-hint">
                        Up to 8 images · JPG, PNG or WEBP
                      </span>
                      <div className="upload-zone">
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={handleEditImageFiles}
                          disabled={
                            editUploading || editImages.length >= 8
                          }
                          aria-label="Add listing photos"
                        />
                        <ImagePlus size={24} />
                        <strong>
                          {editUploading
                            ? 'Uploading your photos…'
                            : editImages.length >= 8
                              ? 'Photo limit reached'
                              : 'Add more photos or replace the set'}
                        </strong>
                        <small>
                          Images are compressed before upload. Clear, genuine
                          photos help buyers bid with confidence.
                        </small>
                      </div>
                      {editImages.length > 0 && (
                        <div className="uploaded-images">
                          {editImages.map(image => (
                            <div key={image.path}>
                              {image.previewUrl ? (
                                <img src={image.previewUrl} alt={image.name} />
                              ) : (
                                <span className="edit-image-placeholder">
                                  <ImagePlus size={16} />
                                </span>
                              )}
                              <button
                                type="button"
                                aria-label={'Remove ' + image.name}
                                onClick={() =>
                                  setEditImages(current =>
                                    current.filter(
                                      item => item.path !== image.path
                                    )
                                  )
                                }
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="form-section">
                    <div className="form-section-title">
                      <span>02</span>
                      <div>
                        <h2>Auction rules</h2>
                        <p>
                          These values are locked after submission so buyers
                          see a consistent auction.
                        </p>
                      </div>
                    </div>
                    <div className="edit-readonly-grid">
                      <div>
                        <small>Starting bid</small>
                        <strong>{money(editAuction.startingBid)}</strong>
                      </div>
                      <div>
                        <small>Duration</small>
                        <strong>{editAuction.durationDays} days</strong>
                      </div>
                      <div>
                        <small>Status</small>
                        <span
                          className={
                            'status-label status-' + editAuction.status
                          }
                        >
                          {editAuction.status}
                        </span>
                      </div>
                    </div>
                    <label className="field-label">
                      Minimum increment (₱)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={editForm.minIncrement}
                        onChange={event =>
                          setEditForm(current => ({
                            ...current,
                            minIncrement: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <div className="form-note">
                      <Clock3 size={17} />
                      <span>
                        <strong>Edits close when bidding starts.</strong> The
                        first accepted bid locks this listing so every bidder
                        competes on the same terms.
                      </span>
                    </div>
                  </div>
                  <div className="form-submit-row">
                    <p>
                      Saving updates the public listing immediately. BidPH does
                      not collect payment or hold funds.
                    </p>
                    <div className="edit-actions">
                      <button
                        type="button"
                        className="button button-outline"
                        onClick={() => go('/seller')}
                        disabled={busyAction}
                      >
                        Cancel
                      </button>
                      <button
                        className="button button-primary button-large"
                        disabled={busyAction || editUploading}
                      >
                        {busyAction ? 'Saving…' : 'Save changes'}{' '}
                        <Check size={16} />
                      </button>
                    </div>
                  </div>
                </form>
              </>
            )}
          </section>
        )}

        {path === '/sell' && (
          <section className="page-wrap sell-page">
            <div className="page-intro">
              <div className="section-kicker">
                PUT SOMETHING GOOD ON THE BLOCK
              </div>
              <h1>
                Start your <em>auction.</em>
              </h1>
              <p>
                Create a clear listing. Our moderation team reviews it before
                the auction clock begins.
              </p>
            </div>
            {needsAuth ? (
              <div className="sign-in-prompt">
                <ShieldCheck size={28} />
                <h2>Sign in to start selling</h2>
                <p>Your listings and bids are tied to your verified account.</p>
                <button
                  className="button button-primary"
                  onClick={() => void signIn()}
                >
                  Continue to sign in <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <form className="listing-form" onSubmit={createAuction}>
                <div className="form-section">
                  <div className="form-section-title">
                    <span>01</span>
                    <div>
                      <h2>Tell us about the item</h2>
                      <p>
                        Be specific and honest. Buyers should know exactly what
                        they're bidding on.
                      </p>
                    </div>
                  </div>
                  <label className="field-label">
                    Product title
                    <input
                      required
                      minLength={4}
                      maxLength={100}
                      value={form.title}
                      onChange={event =>
                        setForm(current => ({
                          ...current,
                          title: event.target.value,
                        }))
                      }
                      placeholder="e.g. Fujifilm X100V in excellent condition"
                    />
                  </label>
                  <label className="field-label">
                    Description
                    <textarea
                      required
                      minLength={20}
                      maxLength={5000}
                      rows={5}
                      value={form.description}
                      onChange={event =>
                        setForm(current => ({
                          ...current,
                          description: event.target.value,
                        }))
                      }
                      placeholder="Describe condition, inclusions, defects, pickup or shipping details…"
                    />
                  </label>
                  <label className="field-label">
                    Condition
                    <select
                      value={form.condition}
                      onChange={event =>
                        setForm(current => ({
                          ...current,
                          condition: event.target.value,
                        }))
                      }
                    >
                      <option value="">Choose condition</option>
                      <option value="New">New</option>
                      <option value="Like new">Like new</option>
                      <option value="Excellent">Excellent</option>
                      <option value="Good">Good</option>
                      <option value="Fair">Fair</option>
                      <option value="For parts">For parts</option>
                    </select>
                  </label>
                  <label className="field-label">
                    Category
                    <select
                      required
                      value={form.categoryId}
                      onChange={event =>
                        setForm(current => ({
                          ...current,
                          categoryId: event.target.value,
                        }))
                      }
                    >
                      <option value="">Choose a category</option>
                      {categories.map(category => (
                        <option key={category.id} value={category.id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="field-label">
                    Product photos{' '}
                    <span className="field-hint">
                      Up to 8 images · JPG, PNG or WEBP
                    </span>
                    <div className="upload-zone">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={handleImageFiles}
                        disabled={uploadingImages || images.length >= 8}
                      />
                      <UploadCloud size={24} />
                      <strong>
                        {uploadingImages
                          ? 'Uploading your photos…'
                          : 'Drop photos here or browse files'}
                      </strong>
                      <small>
                        Images are compressed before upload. Clear, genuine
                        photos help buyers bid with confidence.
                      </small>
                    </div>
                    {images.length > 0 && (
                      <div className="uploaded-images">
                        {images.map(image => (
                          <div key={image.path}>
                            <img src={image.previewUrl} alt={image.name} />
                            <button
                              type="button"
                              onClick={() =>
                                setImages(current =>
                                  current.filter(
                                    item => item.path !== image.path
                                  )
                                )
                              }
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="form-section">
                  <div className="form-section-title">
                    <span>02</span>
                    <div>
                      <h2>Set your auction rules</h2>
                      <p>All bids are in whole Philippine pesos (₱).</p>
                    </div>
                  </div>
                  <div className="form-three-cols">
                    <label className="field-label">
                      Starting bid (₱)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={form.startingBid}
                        onChange={event =>
                          setForm(current => ({
                            ...current,
                            startingBid: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field-label">
                      Minimum increment (₱)
                      <input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={form.minIncrement}
                        onChange={event =>
                          setForm(current => ({
                            ...current,
                            minIncrement: event.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field-label">
                      Duration
                      <select
                        value={form.durationDays}
                        onChange={event =>
                          setForm(current => ({
                            ...current,
                            durationDays: event.target.value,
                          }))
                        }
                      >
                        {Array.from({ length: 30 }, (_, index) => (
                          <option key={index + 1} value={index + 1}>
                            {index + 1} {index === 0 ? 'day' : 'days'}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="form-note">
                    <Clock3 size={17} />
                    <span>
                      <strong>Your auction clock starts after approval.</strong>{' '}
                      The selected duration (1–30 days) begins when an admin
                      approves your listing, not when you submit it.
                    </span>
                  </div>
                </div>
                <div className="form-submit-row">
                  <p>
                    Submitting means your listing may be reviewed against BidPH
                    marketplace rules. No online payment or wallet is involved.
                  </p>
                  <button
                    className="button button-primary button-large"
                    disabled={busyAction || uploadingImages}
                  >
                    {busyAction ? 'Submitting…' : 'Submit for review'}{' '}
                    <ArrowUpRight size={17} />
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {path === '/seller' && (
          <section className="page-wrap dashboard-page">
            <div className="dashboard-heading">
              <div>
                <div className="section-kicker">YOUR SELLER WORKSPACE</div>
                <h1>
                  Seller <em>studio.</em>
                </h1>
                <p>Manage listings and follow every auction from one place.</p>
              </div>
              <button
                className="button button-primary"
                onClick={() => go('/sell')}
              >
                <Plus size={16} /> Create listing
              </button>
            </div>
            {needsAuth ? (
              <div className="sign-in-prompt">
                <Store size={26} />
                <h2>Your seller studio is waiting</h2>
                <p>Sign in to manage listings and review bids.</p>
                <button
                  className="button button-primary"
                  onClick={() => void signIn()}
                >
                  Sign in
                </button>
              </div>
            ) : (
              <>
                <div className="dashboard-stats">
                  <div>
                    <small>Total listings</small>
                    <strong>{myListings.length}</strong>
                    <span>Across all statuses</span>
                  </div>
                  <div>
                    <small>Live auctions</small>
                    <strong>
                      {
                        myListings.filter(item => item.status === 'active')
                          .length
                      }
                    </strong>
                    <span>Currently accepting bids</span>
                  </div>
                  <div>
                    <small>Pending review</small>
                    <strong>
                      {
                        myListings.filter(item => item.status === 'pending')
                          .length
                      }
                    </strong>
                    <span>Waiting for approval</span>
                  </div>
                  <div>
                    <small>Completed</small>
                    <strong>
                      {
                        myListings.filter(item => item.status === 'ended')
                          .length
                      }
                    </strong>
                    <span>Auction clock finished</span>
                  </div>
                </div>
                <div className="dashboard-tabs">
                  {['listings', 'completed'].map(tab => (
                    <button
                      key={tab}
                      className={dashboardTab === tab ? 'active' : ''}
                      onClick={() => setDashboardTab(tab)}
                    >
                      {tab === 'listings'
                        ? 'My listings'
                        : 'Completed auctions'}
                    </button>
                  ))}
                </div>
                {(() => {
                  const shown = myListings.filter(item =>
                    dashboardTab === 'completed'
                      ? item.status === 'ended'
                      : item.status !== 'ended'
                  );
                  return shown.length ? (
                    <div className="seller-listings">
                      {shown.map(item => (
                        <div className="seller-listing-row" key={item.id}>
                          <div className="seller-listing-image">
                            <ProductVisual auction={item} />
                          </div>
                          <div className="seller-listing-main">
                            <strong>{item.title}</strong>
                            <small>
                              {item.categoryName} · Created{' '}
                              {compactDate(item.createdAt)}
                            </small>
                            <span
                              className={'status-label status-' + item.status}
                            >
                              {item.status}
                            </span>
                          </div>
                          <div className="seller-listing-stat">
                            <small>{item.bidCount} bids</small>
                            <strong>{money(item.currentBid)}</strong>
                          </div>
                          <div className="seller-listing-stat">
                            <small>
                              {item.status === 'active'
                                ? 'Time remaining'
                                : 'Auction status'}
                            </small>
                            <strong>
                              {item.status === 'active' ? (
                                <Countdown endAt={item.endAt} />
                              ) : (
                                item.status
                              )}
                            </strong>
                          </div>
                          <div className="seller-listing-actions">
                            {isEditableAuction(item, user?.userId) && (
                              <>
                                <button
                                  className="button button-outline button-small"
                                  onClick={() => go('/seller/edit/' + item.id)}
                                >
                                  <Pencil size={14} /> Edit
                                </button>
                                <button
                                  className="button button-quiet button-small"
                                  onClick={() => setWithdrawTarget(item)}
                                >
                                  <Trash2 size={14} /> Withdraw
                                </button>
                              </>
                            )}
                            {item.status === 'ended' && item.winnerName && (
                              <button
                                className="button button-primary button-small"
                                onClick={() => go('/auction/' + item.id)}
                              >
                                <MessageSquare size={14} /> Contact winner
                              </button>
                            )}
                            <button
                              className="icon-button"
                              onClick={() => go('/auction/' + item.id)}
                              aria-label={'Open ' + item.title}
                            >
                              <ArrowUpRight size={17} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Store size={24} />}
                      title="Nothing in this view yet."
                      text="Your submitted listings and completed auctions will appear here."
                      action="Create a listing"
                      onAction={() => go('/sell')}
                    />
                  );
                })()}
              </>
            )}
          </section>
        )}

        {path === '/account' && (
          <section className="page-wrap account-page">
            <div className="page-intro">
              <div className="section-kicker">YOUR BIDPH ACCOUNT</div>
              <h1>
                Keep it <em>personal.</em>
              </h1>
              <p>Profile, watchlist, bidding activity and auction wins.</p>
            </div>
            {needsAuth ? (
              <div className="sign-in-prompt">
                <User size={26} />
                <h2>Sign in to view your account</h2>
                <p>Your marketplace activity is private to your account.</p>
                <button
                  className="button button-primary"
                  onClick={() => void signIn()}
                >
                  Sign in
                </button>
              </div>
            ) : (
              <div className="account-layout">
                <aside className="account-sidebar">
                  <div className="profile-card">
                    <Avatar
                      name={session?.profile.name || user?.name || 'BidPH'}
                      image={session?.profile.avatarUrl || user?.picture}
                      size="large"
                    />
                    <h2>{session?.profile.name}</h2>
                    <p>{user?.email}</p>
                    <span className="account-type-pill">
                      {session?.profile.accountType || 'buyer'} account
                    </span>
                  </div>
                  <nav aria-label="Account sections">
                    {[
                      {
                        id: 'profile',
                        label: 'Profile settings',
                        icon: <User size={16} />,
                      },
                      {
                        id: 'bids',
                        label: 'Bid activity',
                        icon: <Gavel size={16} />,
                        count: myBids.length,
                      },
                      {
                        id: 'watchlist',
                        label: 'Watchlist',
                        icon: <Heart size={16} />,
                        count: watchIds.length,
                      },
                      {
                        id: 'wins',
                        label: 'Won auctions',
                        icon: <CheckCircle2 size={16} />,
                        count: myWins.length,
                      },
                      {
                        id: 'notifications',
                        label: 'Notifications',
                        icon: <Bell size={16} />,
                        count: unreadCount,
                      },
                    ].map(item => (
                      <button
                        key={item.id}
                        className={accountTab === item.id ? 'active' : ''}
                        onClick={() => setAccountTab(item.id)}
                        aria-current={accountTab === item.id ? 'page' : undefined}
                      >
                        {item.icon} {item.label}
                        {Boolean(item.count) && (
                          <span className="account-nav-count">
                            {item.count! > 99 ? '99+' : item.count}
                          </span>
                        )}
                      </button>
                    ))}
                  </nav>
                  <div className="account-sidebar-links">
                    <button onClick={() => go('/seller')}>
                      <Store size={15} /> Seller studio
                      <ArrowUpRight size={14} />
                    </button>
                    <button onClick={() => go('/sell')}>
                      <Plus size={15} /> Create a listing
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                </aside>
                <div className="account-main">
                  {accountTab === 'profile' && (
                    <section className="detail-panel">
                      <div className="panel-title">
                        <h2>Profile settings</h2>
                        <span>ACCOUNT DETAILS</span>
                      </div>
                      <form className="stack-form" onSubmit={saveProfile}>
                        <label className="field-label">
                          Display name
                          <input
                            value={profileName}
                            onChange={event =>
                              setProfileName(event.target.value)
                            }
                            minLength={2}
                            maxLength={60}
                            required
                          />
                        </label>
                        <label className="field-label">
                          Email address
                          <input value={user?.email || ''} disabled />
                        </label>
                        <div className="profile-settings-foot">
                          <span>
                            {isDemoMode
                              ? 'Local preview mode active.'
                              : 'Secured by Supabase Auth & Google OAuth.'}
                          </span>
                          <button
                            className="button button-primary"
                            disabled={busyAction}
                          >
                            Save profile
                          </button>
                        </div>
                      </form>
                      <div className="sms-settings-box">
                        <div className="panel-title">
                          <h3>SMS alerts &amp; phone verification</h3>
                          <span>SEMAPHORE / TWILIO SMS</span>
                        </div>
                        <p className="muted">
                          Verify your Philippine mobile number to receive instant
                          SMS alerts when you are outbid or win an auction.
                        </p>
                        <div className="sms-verify-row">
                          <input
                            type="tel"
                            value={smsPhone || session?.profile.phone || ''}
                            onChange={event => setSmsPhone(event.target.value)}
                            placeholder="+63 917 123 4567"
                            aria-label="Mobile number for SMS alerts"
                          />
                          <button
                            type="button"
                            className="button button-outline"
                            disabled={smsBusy || !(smsPhone || session?.profile.phone)}
                            onClick={async () => {
                              const target = (smsPhone || session?.profile.phone || '').trim();
                              setSmsBusy(true);
                              try {
                                await api.post('/api/sms/send-otp', { phone: target });
                                setSmsStep('sent');
                                toastMessage('Verification SMS sent to ' + target);
                              } catch (error) {
                                toastMessage(getError(error));
                              } finally {
                                setSmsBusy(false);
                              }
                            }}
                          >
                            <Phone size={14} />{' '}
                            {smsBusy ? 'Sending…' : 'Send SMS code'}
                          </button>
                        </div>
                        {smsStep === 'sent' && (
                          <div className="sms-verify-row">
                            <input
                              type="text"
                              value={smsCode}
                              onChange={event => setSmsCode(event.target.value)}
                              placeholder="Enter 6-digit SMS code"
                              maxLength={6}
                            />
                            <button
                              type="button"
                              className="button button-primary"
                              disabled={smsBusy || smsCode.trim().length < 4}
                              onClick={async () => {
                                const target = (smsPhone || session?.profile.phone || '').trim();
                                setSmsBusy(true);
                                try {
                                  await api.post('/api/sms/verify-otp', {
                                    phone: target,
                                    code: smsCode.trim(),
                                  });
                                  setSmsStep('verified');
                                  toastMessage('Phone number verified for SMS alerts!');
                                } catch (error) {
                                  toastMessage(getError(error));
                                } finally {
                                  setSmsBusy(false);
                                }
                              }}
                            >
                              Verify code
                            </button>
                          </div>
                        )}
                        {smsStep === 'verified' && (
                          <p className="bid-hint bid-hint-leading">
                            Phone verified! SMS outbid and win alerts are active.
                          </p>
                        )}
                      </div>
                    </section>
                  )}
                  <section className="detail-panel">
                    <div className="panel-title">
                      <h2>
                        {accountTab === 'bids'
                          ? 'Bid history'
                          : accountTab === 'watchlist'
                            ? 'Your watchlist'
                            : accountTab === 'wins'
                              ? 'Won auctions'
                              : 'Activity snapshot'}
                      </h2>
                      <span>LIVE ACCOUNT DATA</span>
                    </div>
                    <div className="account-metrics">
                      <div>
                        <strong>{myBids.length}</strong>
                        <small>Accepted bids</small>
                      </div>
                      <div>
                        <strong>{myWins.length}</strong>
                        <small>Won auctions</small>
                      </div>
                      <div>
                        <strong>{watchIds.length}</strong>
                        <small>Watched listings</small>
                      </div>
                      <div>
                        <strong>{myListings.length}</strong>
                        <small>Your listings</small>
                      </div>
                    </div>
                    {accountTab === 'bids' &&
                      (myBids.length ? (
                        <div className="simple-activity-list bid-activity-list">
                          {myBids.slice(0, 15).map(bid => (
                            <button
                              key={bid.id}
                              onClick={() => go('/auction/' + bid.auctionId)}
                            >
                              {bid.auctionImage ? (
                                <img
                                  className="activity-thumb"
                                  src={bid.auctionImage}
                                  alt=""
                                  loading="lazy"
                                  decoding="async"
                                />
                              ) : (
                                <span className="activity-thumb activity-thumb-empty">
                                  <Gavel size={15} />
                                </span>
                              )}
                              <span className="activity-copy">
                                <strong>
                                  {bid.auctionTitle || 'Auction'}
                                </strong>
                                <small>
                                  {money(bid.amount)} ·{' '}
                                  {timeSince(bid.createdAt)}
                                  {bid.auctionStatus === 'ended'
                                    ? ' · closed'
                                    : bid.auctionStatus === 'active'
                                      ? ' · live'
                                      : ''}
                                </small>
                              </span>
                              <ArrowUpRight size={16} />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          icon={<Gavel size={24} />}
                          title="No bids yet."
                          text="When you place a bid, it will appear here with the auction it belongs to."
                          action="Explore auctions"
                          onAction={() => go('/explore')}
                        />
                      ))}
                    {accountTab === 'watchlist' &&
                      (watchlistAuctions.length ? (
                        <div className="auction-grid account-watch-grid">
                          {watchlistAuctions.map(item => (
                            <AuctionCard
                              key={item.id}
                              auction={item}
                              watched
                              onWatch={toggleWatch}
                              onOpen={id => go('/auction/' + id)}
                            />
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          icon={<Heart size={24} />}
                          title="Your watchlist is empty."
                          text="Tap the heart on any auction to keep an eye on it from here."
                          action="Find something good"
                          onAction={() => go('/explore')}
                        />
                      ))}
                    {accountTab === 'wins' &&
                      (myWins.length ? (
                        <div className="simple-activity-list">
                          {myWins.map(item => (
                            <button
                              key={item.id}
                              onClick={() => go('/auction/' + item.id)}
                            >
                              <span className="activity-thumb activity-thumb-win">
                                <Trophy size={16} />
                              </span>
                              <span className="activity-copy">
                                <strong>{item.title}</strong>
                                <small>
                                  Final bid {money(item.currentBid)} ·{' '}
                                  {item.bidCount}{' '}
                                  {item.bidCount === 1 ? 'bid' : 'bids'}
                                </small>
                              </span>
                              <ArrowUpRight size={16} />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          icon={<Trophy size={24} />}
                          title="No wins yet."
                          text="Auctions you win will be listed here once they close."
                          action="Explore auctions"
                          onAction={() => go('/explore')}
                        />
                      ))}
                    {!['bids', 'watchlist', 'wins'].includes(accountTab) && (
                      <div className="account-quick-links">
                        <button onClick={() => setAccountTab('bids')}>
                          <Gavel size={17} />
                          <span>
                            <strong>Bid history</strong>
                            <small>{myBids.length} accepted bids</small>
                          </span>
                          <ChevronRight size={16} />
                        </button>
                        <button onClick={() => setAccountTab('watchlist')}>
                          <Heart size={17} />
                          <span>
                            <strong>Watchlist</strong>
                            <small>{watchIds.length} saved auctions</small>
                          </span>
                          <ChevronRight size={16} />
                        </button>
                        <button onClick={() => setAccountTab('wins')}>
                          <Trophy size={17} />
                          <span>
                            <strong>Won auctions</strong>
                            <small>{myWins.length} wins to date</small>
                          </span>
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    )}
                  </section>
                  {accountTab === 'notifications' && (
                  <section className="detail-panel">
                    <div className="panel-title">
                      <h2>Notifications</h2>
                      <span>{unreadCount} UNREAD</span>
                    </div>
                    <div className="push-row">
                      <div>
                        <strong>Device alerts</strong>
                        <small>
                          Receive outbid and winner alerts when supported by
                          this browser.
                        </small>
                      </div>
                      <button
                        className="button button-outline"
                        onClick={() => void enablePush()}
                        disabled={pushBusy}
                      >
                        {pushBusy
                          ? 'Enabling…'
                          : pushEnabled
                            ? 'Enabled'
                            : 'Enable push'}
                      </button>
                    </div>
                    {notices.length ? (
                      <div className="simple-activity-list">
                        {notices.slice(0, 8).map(notice => (
                          <button
                            key={notice.id}
                            onClick={() => {
                              void markRead(notice);
                              if (notice.auctionId)
                                go('/auction/' + notice.auctionId);
                            }}
                          >
                            <span>
                              <strong>{notice.title}</strong>
                              <small>{notice.message}</small>
                            </span>
                            {!notice.read && <span className="unread-pip" />}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        icon={<Bell size={24} />}
                        title="Nothing new right now."
                        text="Outbid alerts, wins and listing updates will land here."
                      />
                    )}
                    {unreadCount > 0 && (
                      <button
                        className="button button-outline account-mark-read"
                        onClick={() => void markAllRead()}
                        disabled={busyAction}
                      >
                        <CheckCheck size={15} /> Mark all as read
                      </button>
                    )}
                  </section>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {path === '/admin' && (
          <section className="page-wrap admin-page">
            {!session?.isAdmin ? (
              <div className="sign-in-prompt">
                <ShieldCheck size={30} />
                <h2>Admin access only</h2>
                <p>
                  This control room is restricted to the BidPH app owner and
                  assigned administrators.
                </p>
                {!user && (
                  <button
                    className="button button-primary"
                    onClick={() => void signIn()}
                  >
                    Sign in
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="dashboard-heading">
                  <div>
                    <div className="section-kicker">MARKETPLACE OPERATIONS</div>
                    <h1>
                      Control <em>room.</em>
                    </h1>
                    <p>
                      Review listings, protect the marketplace and keep an
                      auditable record of admin actions.
                    </p>
                  </div>
                  <span className="admin-access-pill">
                    <ShieldCheck size={15} />{' '}
                    {session.staffRole?.role || 'admin'} access
                  </span>
                </div>
                <div className="admin-tabs">
                  {[
                    'overview',
                    'listings',
                    'users',
                    'reports',
                    'disputes',
                    'categories',
                    'audit',
                  ].map(tab => (
                    <button
                      key={tab}
                      className={adminTab === tab ? 'active' : ''}
                      onClick={() => setAdminTab(tab)}
                    >
                      {tab === 'overview'
                        ? 'Overview'
                        : tab === 'listings'
                          ? 'Auction moderation'
                          : tab === 'users'
                            ? 'Users'
                            : tab === 'reports'
                              ? 'Reports'
                              : tab === 'disputes'
                                ? 'Disputes'
                                : tab === 'categories'
                                  ? 'Categories'
                                  : 'Audit log'}
                    </button>
                  ))}
                </div>

                {adminTab === 'overview' && adminOverview && (
                  <>
                    <div className="dashboard-stats admin-stats">
                      <div>
                        <small>Profiles loaded</small>
                        <strong>
                          {String(adminOverview.profilesLoaded ?? 0)}
                        </strong>
                        <span>Latest 100 profile records</span>
                      </div>
                      <div>
                        <small>Pending approval</small>
                        <strong>
                          {String(adminOverview.pendingApproval ?? 0)}
                        </strong>
                        <span>Listings waiting for review</span>
                      </div>
                      <div>
                        <small>Live auctions</small>
                        <strong>
                          {String(adminOverview.activeAuctions ?? 0)}
                        </strong>
                        <span>Currently accepting bids</span>
                      </div>
                      <div>
                        <small>Open concerns</small>
                        <strong>
                          {Number(adminOverview.openReports || 0) +
                            Number(adminOverview.openDisputes || 0)}
                        </strong>
                        <span>Reports and disputes</span>
                      </div>
                    </div>
                    <div className="admin-two-col">
                      <section className="detail-panel">
                        <div className="panel-title">
                          <h2>Needs your attention</h2>
                          <span>OPEN QUEUES</span>
                        </div>
                        <button
                          className="admin-queue-link"
                          onClick={() => setAdminTab('listings')}
                        >
                          <span>
                            <Package size={17} /> Listing approvals
                          </span>
                          <strong>
                            {String(adminOverview.pendingApproval ?? 0)}{' '}
                            <ChevronRight size={16} />
                          </strong>
                        </button>
                        <button
                          className="admin-queue-link"
                          onClick={() => setAdminTab('reports')}
                        >
                          <span>
                            <Eye size={17} /> User reports
                          </span>
                          <strong>
                            {String(adminOverview.openReports ?? 0)}{' '}
                            <ChevronRight size={16} />
                          </strong>
                        </button>
                        <button
                          className="admin-queue-link"
                          onClick={() => setAdminTab('disputes')}
                        >
                          <span>
                            <ShieldCheck size={17} /> Dispute cases
                          </span>
                          <strong>
                            {String(adminOverview.openDisputes ?? 0)}{' '}
                            <ChevronRight size={16} />
                          </strong>
                        </button>
                      </section>
                      <section className="detail-panel">
                        <div className="panel-title">
                          <h2>Recent admin activity</h2>
                          <span>AUDIT TRAIL</span>
                        </div>
                        {(
                          (adminOverview.recentActivity as Record<
                            string,
                            unknown
                          >[]) || []
                        ).length ? (
                          (
                            adminOverview.recentActivity as Record<
                              string,
                              unknown
                            >[]
                          )
                            .slice(0, 6)
                            .map(item => (
                              <div
                                className="audit-row"
                                key={String(item.id || item.createdAt)}
                              >
                                <span className="audit-marker">
                                  <Check size={13} />
                                </span>
                                <span>
                                  <strong>
                                    {String(item.action || 'Admin action')}
                                  </strong>
                                  <small>
                                    {String(item.targetId || '')} ·{' '}
                                    {item.createdAt
                                      ? timeSince(Number(item.createdAt))
                                      : ''}
                                  </small>
                                </span>
                              </div>
                            ))
                        ) : (
                          <p className="muted">
                            Admin actions will appear here as the marketplace is
                            moderated.
                          </p>
                        )}
                      </section>
                    </div>
                  </>
                )}

                {adminTab === 'listings' && (
                  <div className="admin-record-list">
                    {adminAuctions.map(item => (
                      <div className="admin-listing-row" key={item.id}>
                        <div className="admin-thumb">
                          <ProductVisual auction={item} />
                        </div>
                        <div className="admin-record-main">
                          <strong>{item.title}</strong>
                          <small>
                            {item.sellerName} · {item.categoryName} ·{' '}
                            {compactDate(item.createdAt)}
                          </small>
                          <span
                            className={'status-label status-' + item.status}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="admin-record-price">
                          <strong>{money(item.currentBid)}</strong>
                          <small>{item.bidCount} bids</small>
                        </div>
                        <div className="admin-row-actions">
                          <button
                            className="button button-quiet"
                            onClick={() => go('/auction/' + item.id)}
                          >
                            Preview
                          </button>
                          {item.status === 'pending' && (
                            <>
                              <button
                                className="button button-primary"
                                disabled={busyAction}
                                onClick={() =>
                                  void performAdminAction(
                                    '/api/admin/auctions/' + item.id,
                                    'put',
                                    { action: 'approve' }
                                  )
                                }
                              >
                                Approve
                              </button>
                              <button
                                className="button button-danger"
                                disabled={busyAction}
                                onClick={() =>
                                  void performAdminAction(
                                    '/api/admin/auctions/' + item.id,
                                    'put',
                                    {
                                      action: 'reject',
                                      note: 'Does not meet listing standards.',
                                    }
                                  )
                                }
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {item.status === 'active' && (
                            <button
                              className="button button-danger"
                              disabled={busyAction}
                              onClick={() =>
                                void performAdminAction(
                                  '/api/admin/auctions/' + item.id,
                                  'put',
                                  {
                                    action: 'remove',
                                    note: 'Removed by marketplace moderation.',
                                  }
                                )
                              }
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {adminTab === 'users' && (
                  <div className="admin-record-list">
                    {adminUsers.map(profile => (
                      <div className="admin-user-row" key={profile.id}>
                        <Avatar name={profile.name} image={profile.avatarUrl} />
                        <div className="admin-record-main">
                          <strong>{profile.name}</strong>
                          <small>
                            {profile.email} · {profile.accountType} · Joined{' '}
                            {compactDate(profile.createdAt)}
                          </small>
                          <span
                            className={
                              profile.isSuspended
                                ? 'status-label status-removed'
                                : 'status-label status-active'
                            }
                          >
                            {profile.isSuspended ? 'suspended' : 'active'}
                          </span>
                        </div>
                        <div className="admin-row-actions">
                          {profile.id !== user?.userId && (
                            <button
                              className={
                                profile.isSuspended
                                  ? 'button button-outline'
                                  : 'button button-danger'
                              }
                              disabled={busyAction}
                              onClick={() =>
                                void performAdminAction(
                                  '/api/admin/users/' + profile.id,
                                  'put',
                                  { suspended: !profile.isSuspended }
                                )
                              }
                            >
                              {profile.isSuspended
                                ? 'Reactivate'
                                : 'Suspend account'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {adminTab === 'reports' && (
                  <div className="admin-record-list">
                    {adminReports.length ? (
                      adminReports.map(item => (
                        <div className="admin-case-row" key={String(item.id)}>
                          <div className="admin-record-main">
                            <strong>
                              {String(item.auctionTitle || 'Reported listing')}
                            </strong>
                            <small>
                              {String(item.reason || '')} ·{' '}
                              {item.createdAt
                                ? timeSince(Number(item.createdAt))
                                : ''}
                            </small>
                            <p>
                              {String(
                                item.details || 'No additional detail provided.'
                              )}
                            </p>
                            <span
                              className={
                                'status-label status-' + String(item.status)
                              }
                            >
                              {String(item.status)}
                            </span>
                          </div>
                          <div className="admin-row-actions">
                            <button
                              className="button button-outline"
                              onClick={() =>
                                go('/auction/' + String(item.auctionId))
                              }
                            >
                              Open listing
                            </button>
                            {item.status !== 'resolved' &&
                              item.status !== 'dismissed' && (
                                <>
                                  <button
                                    className="button button-primary"
                                    onClick={() =>
                                      void performAdminAction(
                                        '/api/admin/reports/' + String(item.id),
                                        'put',
                                        { status: 'resolved' }
                                      )
                                    }
                                  >
                                    Resolve
                                  </button>
                                  <button
                                    className="button button-quiet"
                                    onClick={() =>
                                      void performAdminAction(
                                        '/api/admin/reports/' + String(item.id),
                                        'put',
                                        { status: 'dismissed' }
                                      )
                                    }
                                  >
                                    Dismiss
                                  </button>
                                </>
                              )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <EmptyState
                        icon={<CheckCircle2 size={22} />}
                        title="No open reports."
                        text="New reports from members will appear here."
                      />
                    )}
                  </div>
                )}

                {adminTab === 'disputes' && (
                  <div className="admin-record-list">
                    {adminDisputes.length ? (
                      adminDisputes.map(item => (
                        <div className="admin-case-row" key={String(item.id)}>
                          <div className="admin-record-main">
                            <strong>
                              {String(item.auctionTitle || 'Auction dispute')}
                            </strong>
                            <small>
                              {String(item.reason || '')} ·{' '}
                              {item.createdAt
                                ? timeSince(Number(item.createdAt))
                                : ''}
                            </small>
                            <p>{String(item.details || '')}</p>
                            <span
                              className={
                                'status-label status-' + String(item.status)
                              }
                            >
                              {String(item.status)}
                            </span>
                          </div>
                          <div className="admin-row-actions">
                            <button
                              className="button button-outline"
                              onClick={() =>
                                go('/auction/' + String(item.auctionId))
                              }
                            >
                              Open auction
                            </button>
                            {item.status !== 'resolved' &&
                              item.status !== 'closed' && (
                                <button
                                  className="button button-primary"
                                  onClick={() =>
                                    void performAdminAction(
                                      '/api/admin/disputes/' + String(item.id),
                                      'put',
                                      {
                                        status: 'resolved',
                                        resolution:
                                          'Reviewed by BidPH support.',
                                      }
                                    )
                                  }
                                >
                                  Resolve case
                                </button>
                              )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <EmptyState
                        icon={<ShieldCheck size={22} />}
                        title="No disputes in the queue."
                        text="Cases opened by auction participants will appear here."
                      />
                    )}
                  </div>
                )}

                {adminTab === 'categories' && (
                  <section className="detail-panel category-admin">
                    <div className="panel-title">
                      <h2>Manage categories</h2>
                      <span>MARKETPLACE TAXONOMY</span>
                    </div>
                    <form onSubmit={addCategory} className="inline-add">
                      <input
                        value={categoryName}
                        onChange={event => setCategoryName(event.target.value)}
                        placeholder="New category name"
                        required
                        minLength={2}
                        maxLength={40}
                      />
                      <button
                        className="button button-primary"
                        disabled={busyAction}
                      >
                        <Plus size={15} /> Add category
                      </button>
                    </form>
                    <div className="category-admin-list">
                      {categories.map(category => (
                        <div key={category.id}>
                          <span>
                            <Tag size={16} /> {category.name}
                          </span>
                          <button
                            className="button button-quiet"
                            onClick={() =>
                              void performAdminAction(
                                '/api/admin/categories/' + category.id,
                                'delete'
                              )
                            }
                          >
                            Archive
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {adminTab === 'audit' && (
                  <section className="detail-panel">
                    <div className="panel-title">
                      <h2>Audit log</h2>
                      <span>RECENT ADMIN ACTIONS</span>
                    </div>
                    {auditLogs.length ? (
                      auditLogs.map(item => (
                        <div
                          className="audit-row audit-row-full"
                          key={String(item.id)}
                        >
                          <span className="audit-marker">
                            <Check size={13} />
                          </span>
                          <span>
                            <strong>
                              {String(item.action || 'Admin action')}
                            </strong>
                            <small>
                              Actor {String(item.actorId || '')} · Target{' '}
                              {String(item.targetId || '')} ·{' '}
                              {item.createdAt
                                ? new Date(
                                    Number(item.createdAt)
                                  ).toLocaleString('en-PH')
                                : ''}
                            </small>
                          </span>
                        </div>
                      ))
                    ) : (
                      <p className="muted">
                        No admin actions have been recorded yet.
                      </p>
                    )}
                  </section>
                )}
              </>
            )}
          </section>
        )}

        {path === '/how-it-works' && (
          <section className="page-wrap how-page">
            <div className="page-intro">
              <div className="section-kicker">CLEAR RULES. BETTER BIDDING.</div>
              <h1>
                How BidPH <em>works.</em>
              </h1>
              <p>Everything you need to know before your first bid.</p>
            </div>
            <div className="how-grid">
              <div>
                <span>01</span>
                <Search size={23} />
                <h2>Discover</h2>
                <p>
                  Browse active listings, inspect the photos and description,
                  and review the seller's profile before bidding.
                </p>
              </div>
              <div>
                <span>02</span>
                <Heart size={23} />
                <h2>Keep watch</h2>
                <p>
                  Save listings to your watchlist and follow the current bid,
                  accepted bid history and actual closing time.
                </p>
              </div>
              <div>
                <span>03</span>
                <Gavel size={23} />
                <h2>Make a bid</h2>
                <p>
                  Choose a quick increment or enter your own amount. The server
                  checks the live price and minimum increment before accepting
                  it.
                </p>
              </div>
              <div>
                <span>04</span>
                <CheckCircle2 size={23} />
                <h2>Close fairly</h2>
                <p>
                  When the clock reaches zero, the highest accepted bidder is
                  recorded as the winner. No wallet or in-app payment is
                  collected.
                </p>
              </div>
            </div>
            <div className="how-note">
              <ShieldCheck size={20} />
              <div>
                <strong>Payments stay offline in this first release.</strong>
                <p>
                  Buyers and sellers coordinate the handover and payment
                  directly. BidPH records auction activity, not money transfers
                  or escrow.
                </p>
              </div>
            </div>
          </section>
        )}

        {path.startsWith('/seller-profile/') && (
          <section className="page-wrap seller-profile-page">
            <button className="back-link" onClick={() => go('/explore')}>
              <ArrowLeft size={16} /> Back to the market
            </button>
            {sellerProfileLoading ? (
              <div className="seller-profile-skeleton" aria-busy="true">
                <div className="skeleton-block skeleton-avatar" />
                <div className="skeleton-block skeleton-line skeleton-line-medium" />
                <div className="skeleton-block skeleton-line skeleton-line-short" />
              </div>
            ) : !sellerProfile ? (
              <EmptyState
                icon={<Store size={24} />}
                title="Seller not found."
                text="This seller may no longer be active on BidPH."
                action="Browse auctions"
                onAction={() => go('/explore')}
              />
            ) : (
              <>
                <div className="seller-hero">
                  <div className="seller-hero-main">
                    <Avatar
                      name={sellerProfile.name}
                      image={sellerProfile.avatarUrl}
                      size="large"
                    />
                    <div>
                      <div className="section-kicker">VERIFIED SELLER</div>
                      <h1>{sellerProfile.name}</h1>
                      <StarRating
                        value={sellerProfile.ratingAverage}
                        count={sellerProfile.ratingCount}
                        size={15}
                      />
                      <p className="seller-since">
                        <CalendarDays size={14} /> Member since{' '}
                        {fullDate(sellerProfile.memberSince)}
                      </p>
                    </div>
                  </div>
                  <div className="seller-hero-stats">
                    <div>
                      <strong>{sellerProfile.activeListings || 0}</strong>
                      <small>Live listings</small>
                    </div>
                    <div>
                      <strong>{sellerProfile.completedSales}</strong>
                      <small>Completed sales</small>
                    </div>
                    <div>
                      <strong>{sellerProfile.ratingCount}</strong>
                      <small>Buyer ratings</small>
                    </div>
                  </div>
                </div>

                <div className="seller-profile-tabs" role="tablist">
                  {[
                    { id: 'active', label: 'Live listings' },
                    { id: 'ended', label: 'Completed' },
                    { id: 'feedback', label: 'Feedback' },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={sellerTab === tab.id}
                      className={sellerTab === tab.id ? 'active' : ''}
                      onClick={() => setSellerTab(tab.id)}
                    >
                      {tab.label}
                      <span>
                        {tab.id === 'active'
                          ? sellerProfileActiveListings.length
                          : tab.id === 'ended'
                            ? sellerProfileEndedListings.length
                            : sellerProfile.feedback.length}
                      </span>
                    </button>
                  ))}
                </div>

                {sellerTab === 'active' &&
                  (sellerProfileActiveListings.length ? (
                    <div className="auction-grid">
                      {sellerProfileActiveListings.map(item => (
                        <AuctionCard
                          key={item.id}
                          auction={item}
                          watched={watchIds.includes(item.id)}
                          onWatch={toggleWatch}
                          onOpen={id => go('/auction/' + id)}
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Store size={24} />}
                      title="No live listings right now."
                      text="This seller has nothing on the block at the moment. Check back soon."
                      action="Explore other auctions"
                      onAction={() => go('/explore')}
                    />
                  ))}

                {sellerTab === 'ended' &&
                  (sellerProfileEndedListings.length ? (
                    <div className="seller-ended-list">
                      {sellerProfileEndedListings.map(item => (
                        <button
                          key={item.id}
                          onClick={() => go('/auction/' + item.id)}
                        >
                          <span className="seller-ended-visual">
                            <ProductVisual auction={item} />
                          </span>
                          <span className="seller-ended-copy">
                            <strong>{item.title}</strong>
                            <small>
                              {item.categoryName} · {item.bidCount}{' '}
                              {item.bidCount === 1 ? 'bid' : 'bids'}
                            </small>
                          </span>
                          <span className="seller-ended-result">
                            <small>Final bid</small>
                            <strong>{money(item.currentBid)}</strong>
                          </span>
                          <ArrowUpRight size={16} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Package size={24} />}
                      title="No completed auctions yet."
                      text="Completed sales will appear here once this seller's auctions close."
                    />
                  ))}

                {sellerTab === 'feedback' &&
                  (sellerProfile.feedback.length ? (
                    <div className="feedback-list">
                      {sellerProfile.feedback.map(entry => (
                        <article key={entry.id} className="feedback-card">
                          <div className="feedback-head">
                            <StarRating value={entry.rating} size={14} />
                            <small>{compactDate(entry.createdAt)}</small>
                          </div>
                          <p>{entry.comment}</p>
                          <small className="feedback-source">
                            {entry.auctionTitle}
                          </small>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={<Star size={24} />}
                      title="No feedback yet."
                      text="Buyer feedback is collected after completed auctions."
                    />
                  ))}
              </>
            )}
          </section>
        )}
      
        {path === '/categories' && (
          <section className="page-wrap categories-page">
            <div className="page-intro">
              <div className="section-kicker">BROWSE THE MARKET</div>
              <h1>Categories <em>.</em></h1>
              <p>Jump straight to what you are looking for.</p>
            </div>
            {categories.filter(c => c.active !== false).length ? (
              <div className="category-admin-list categories-grid">
                {categories.filter(c => c.active !== false).map(category => (
                  <button type="button" key={category.id} className="category-card" onClick={() => { setCategoryFilter(category.id); go('/explore'); }}>
                    <span>{category.name}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">No categories yet.</p>
            )}
          </section>
        )}

        {path === '/home' && recentlyListed.length > 0 && (
          <section className="page-section recently-listed-section">
            <div className="section-heading">
              <div>
                <div className="section-kicker">JUST ON THE BLOCK</div>
                <h2>Recently listed <em>.</em></h2>
              </div>
              <button type="button" className="button button-outline" onClick={() => go('/explore')}>View all</button>
            </div>
            <div className="auction-grid">
              {recentlyListed.map(item => (
                <AuctionCard
                  key={item.id}
                  auction={item}
                  watched={watchIds.includes(item.id)}
                  onWatch={toggleWatch}
                  onOpen={id => go('/auction/' + id)}
                />
              ))}
            </div>
          </section>
        )}

        {path === '/home' && (
          <section className="page-section seller-promo-section">
            <div className="seller-promo">
              <div>
                <div className="section-kicker">FOR SELLERS</div>
                <h2>Put your next good find on the block.</h2>
                <p>List clearly, set your own starting bid and duration, and reach buyers across the Philippines. No wallet or online payment — you coordinate handover and payment directly.</p>
              </div>
              <button type="button" className="button button-primary button-large" onClick={() => go('/sell')}>Start selling</button>
            </div>
          </section>
        )}
</main>

      <footer className="site-footer">
        <div className="footer-top">
          <a href="#/home" className="brand-lockup">
            <span className="brand-mark">
              <Gavel size={19} />
            </span>
            <span className="brand-word">
              bid<span>ph</span>
              <i>.</i>
            </span>
          </a>
          <p>
            A marketplace for good finds and fair bidding, made for the
            Philippines.
          </p>
          <div className="footer-links">
            <a href="#/explore">Explore</a>
            <a href="#/sell">Sell on BidPH</a>
            <a href="#/how-it-works">How it works</a>
            {session?.isAdmin && <a href="#/admin">Admin</a>}
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} BidPH. All rights reserved.</span>
          <span>
            Built for the Philippines <span className="footer-star">✳</span> PHP
            · No wallet · No online payments
          </span>
        </div>
      </footer>

      {searchOpen && (
        <div
          className="palette-overlay"
          onMouseDown={() => setSearchOpen(false)}
        >
          <div
            className="palette"
            role="dialog"
            aria-modal="true"
            aria-label="Search BidPH"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="palette-input-row">
              <Search size={18} />
              <input
                ref={paletteInputRef}
                value={globalQuery}
                onChange={event => setGlobalQuery(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setGlobalActive(current =>
                      Math.min(current + 1, Math.max(globalResults.length - 1, 0))
                    );
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setGlobalActive(current => Math.max(current - 1, 0));
                  } else if (event.key === 'Enter') {
                    event.preventDefault();
                    const chosen = globalResults[globalActive];
                    if (chosen) {
                      openSearchResult(chosen);
                    } else if (globalQuery.trim()) {
                      rememberSearch(globalQuery);
                      setSearch(globalQuery.trim());
                      go('/explore');
                    }
                  }
                }}
                placeholder="Search auctions, categories, sellers…"
                aria-label="Search auctions"
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-results"
                aria-autocomplete="list"
                aria-activedescendant={
                  globalResults.length
                    ? 'palette-result-' + globalActive
                    : undefined
                }
              />
              <kbd>ESC</kbd>
            </div>
            <div
              className="palette-body"
              id="palette-results"
              role="listbox"
              aria-label="Search results"
            >
              {globalLoading ? (
                <div className="palette-loading">
                  <Loader2 size={18} className="spin" /> Searching the market…
                </div>
              ) : globalQuery.trim() ? (
                globalResults.length ? (
                  <>
                    <div className="palette-group-label">
                      Live auctions · {globalResults.length}
                    </div>
                    {globalResults.slice(0, 7).map((item, index) => (
                      <button
                        key={item.id}
                        id={'palette-result-' + index}
                        role="option"
                        aria-selected={index === globalActive}
                        className={
                          'palette-result' +
                          (index === globalActive ? ' active' : '')
                        }
                        onMouseEnter={() => setGlobalActive(index)}
                        onClick={() => openSearchResult(item)}
                      >
                        <span className="palette-thumb">
                          {item.images?.[0] ? (
                            <img src={item.images[0]} alt="" />
                          ) : (
                            <Gavel size={15} />
                          )}
                        </span>
                        <span className="palette-result-copy">
                          <strong>{item.title}</strong>
                          <small>
                            {item.categoryName} · {money(item.currentBid)} ·{' '}
                            {item.bidCount}{' '}
                            {item.bidCount === 1 ? 'bid' : 'bids'}
                          </small>
                        </span>
                        <Countdown endAt={item.endAt} />
                      </button>
                    ))}
                    <button
                      className="palette-see-all"
                      onClick={() => {
                        rememberSearch(globalQuery);
                        setSearch(globalQuery.trim());
                        go('/explore');
                      }}
                    >
                      See all results for “{globalQuery.trim()}”
                      <ArrowRight size={15} />
                    </button>
                  </>
                ) : (
                  <div className="palette-empty">
                    <SearchX size={26} />
                    <strong>No live auctions match that.</strong>
                    <p>
                      Try a broader phrase, or browse a category instead.
                    </p>
                    <div className="palette-suggestions">
                      {categories.slice(0, 4).map(category => (
                        <button
                          key={category.id}
                          onClick={() => {
                            setCategoryFilter(category.id);
                            go('/explore');
                          }}
                        >
                          {category.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <>
                  {recentSearches.length > 0 && (
                    <>
                      <div className="palette-group-label">Recent searches</div>
                      <div className="palette-chips">
                        {recentSearches.map(term => (
                          <button
                            key={term}
                            onClick={() => setGlobalQuery(term)}
                          >
                            <Clock3 size={13} /> {term}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <div className="palette-group-label">Browse categories</div>
                  <div className="palette-categories">
                    {categories.slice(0, 8).map(category => (
                      <button
                        key={category.id}
                        onClick={() => {
                          setCategoryFilter(category.id);
                          go('/explore');
                        }}
                      >
                        <Tag size={14} />
                        {category.name}
                        <ChevronRight size={14} />
                      </button>
                    ))}
                  </div>
                  <div className="palette-shortcuts">
                    <span>
                      <kbd>↑</kbd>
                      <kbd>↓</kbd> to move
                    </span>
                    <span>
                      <kbd>↵</kbd> to open
                    </span>
                    <span>
                      <kbd>esc</kbd> to close
                    </span>
                  </div>
                </>
              )}
            </div>
            <div className="palette-footer">
              <span>
                <Command size={12} />K anywhere to search
              </span>
              <span>Live listings only</span>
            </div>
          </div>
        </div>
      )}

      {onboardingOpen && user && (
        <div
          className="onboarding-overlay"
          role="presentation"
        >
          <form
            className="onboarding-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="onboarding-title"
            onSubmit={completeOnboarding}
          >
            <div className="onboarding-user-bar">
              <div className="onboarding-user-info">
                <Avatar
                  name={profileName || user.name}
                  image={user.picture}
                  size="normal"
                />
                <div>
                  <strong>{user.name || 'New member'}</strong>
                  <small>{user.email}</small>
                </div>
              </div>
              <span className="onboarding-step-pill">Account setup</span>
            </div>

            <div className="onboarding-header">
              <h2 id="onboarding-title">Complete your profile</h2>
              <p>
                Verify your contact details so winning bidders and sellers can
                coordinate handovers safely.
              </p>
            </div>

            <label className="field-label">
              Display name
              <input
                value={profileName}
                onChange={event => {
                  setProfileName(event.target.value);
                  setOnboardingError('');
                }}
                placeholder="Your full name or handle"
                minLength={2}
                maxLength={60}
                required
                autoComplete="name"
              />
            </label>

            <div className="onboarding-grid">
              <label className="field-label">
                Mobile number
                <input
                  value={onboardingPhone}
                  onChange={event => {
                    setOnboardingPhone(event.target.value);
                    setOnboardingError('');
                  }}
                  placeholder="0917 123 4567"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                />
              </label>
              <label className="field-label">
                City / province
                <input
                  value={onboardingCity}
                  onChange={event => {
                    setOnboardingCity(event.target.value);
                    setOnboardingError('');
                  }}
                  placeholder="e.g. Quezon City"
                  minLength={2}
                  maxLength={80}
                  required
                  autoComplete="address-level2"
                />
              </label>
            </div>

            <div className="onboarding-city-chips" aria-label="Quick city selection">
              {['Metro Manila', 'Quezon City', 'Makati', 'Cebu City', 'Davao City'].map(
                city => (
                  <button
                    key={city}
                    type="button"
                    className={
                      onboardingCity.toLowerCase() === city.toLowerCase()
                        ? 'active'
                        : ''
                    }
                    onClick={() => {
                      setOnboardingCity(city);
                      setOnboardingError('');
                    }}
                  >
                    {city}
                  </button>
                )
              )}
            </div>

            <div className="onboarding-roles" role="radiogroup" aria-label="Account type">
              <button
                type="button"
                role="radio"
                aria-checked={onboardingRole === 'buyer'}
                className={onboardingRole === 'buyer' ? 'selected' : ''}
                onClick={() => setOnboardingRole('buyer')}
              >
                <span className="role-icon">
                  <Gavel size={16} />
                </span>
                <strong>I want to bid</strong>
                <span>Bid on live auctions &amp; save lots</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={onboardingRole === 'seller'}
                className={onboardingRole === 'seller' ? 'selected' : ''}
                onClick={() => setOnboardingRole('seller')}
              >
                <span className="role-icon">
                  <Store size={16} />
                </span>
                <strong>I want to sell</strong>
                <span>List items &amp; manage auctions</span>
              </button>
            </div>

            {onboardingError && (
              <p className="onboarding-error" role="alert">
                {onboardingError}
              </p>
            )}

            <div className="onboarding-actions">
              <button
                type="button"
                className="button button-quiet"
                onClick={() => void signOut()}
                disabled={onboardingBusy}
              >
                Sign out
              </button>
              <button
                className="button button-primary onboarding-submit"
                type="submit"
                disabled={onboardingBusy}
              >
                {onboardingBusy ? 'Saving profile…' : 'Save & continue'}
                {!onboardingBusy && <ArrowRight size={16} />}
              </button>
            </div>
          </form>
        </div>
      )}

      {lightboxIndex !== null && currentImages.length > 0 && (
        <div
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Listing photos"
          onMouseDown={() => setLightboxIndex(null)}
        >
          <button
            className="lightbox-close"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close photo viewer"
          >
            <X size={20} />
          </button>
          {currentImages.length > 1 && (
            <>
              <button
                className="lightbox-arrow lightbox-prev"
                onClick={() =>
                  setLightboxIndex(current =>
                    current === null
                      ? 0
                      : (current - 1 + currentImages.length) %
                        currentImages.length
                  )
                }
                aria-label="Previous photo"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                className="lightbox-arrow lightbox-next"
                onClick={() =>
                  setLightboxIndex(current =>
                    current === null
                      ? 0
                      : (current + 1) % currentImages.length
                  )
                }
                aria-label="Next photo"
              >
                <ChevronRight size={24} />
              </button>
            </>
          )}
          <figure onMouseDown={event => event.stopPropagation()}>
            <img
              src={currentImages[lightboxIndex]}
              alt={
                (selectedAuction?.title || 'Listing photo') +
                ' ' +
                (lightboxIndex + 1)
              }
            />
            <figcaption>
              <span>{selectedAuction?.title}</span>
              <span>
                {lightboxIndex + 1} / {currentImages.length}
              </span>
            </figcaption>
          </figure>
        </div>
      )}

      {howItWorksModalOpen && (
        <div
          className="how-modal-overlay"
          onMouseDown={event => {
            signinBackdropPressRef.current =
              event.target === event.currentTarget;
          }}
          onMouseUp={event => {
            if (
              signinBackdropPressRef.current &&
              event.target === event.currentTarget
            ) {
              setHowItWorksModalOpen(false);
            }
            signinBackdropPressRef.current = false;
          }}
        >
          <div
            ref={howItWorksDialogRef}
            className="how-modal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <header className="how-modal-header">
              <div>
                <span className="how-modal-kicker">A CLEAR WAY TO BID</span>
                <h2 id="how-modal-title">How BidPH works</h2>
                <p>Four simple steps from finding a lot to a fair close.</p>
              </div>
              <button
                type="button"
                className="how-modal-close"
                aria-label="Close how bidding works"
                onClick={() => setHowItWorksModalOpen(false)}
              >
                <X size={19} />
              </button>
            </header>
            <div className="how-modal-steps">
              <section className="how-modal-step">
                <div className="how-modal-step-icon">
                  <Search size={19} />
                </div>
                <div>
                  <span>01</span>
                  <h3>Discover</h3>
                  <p>
                    Browse active listings, inspect the photos and description,
                    and review the seller&apos;s profile before bidding.
                  </p>
                </div>
              </section>
              <section className="how-modal-step">
                <div className="how-modal-step-icon">
                  <Heart size={19} />
                </div>
                <div>
                  <span>02</span>
                  <h3>Keep watch</h3>
                  <p>
                    Save listings to your watchlist and follow the current bid,
                    accepted bid history and actual closing time.
                  </p>
                </div>
              </section>
              <section className="how-modal-step">
                <div className="how-modal-step-icon">
                  <Gavel size={19} />
                </div>
                <div>
                  <span>03</span>
                  <h3>Make a bid</h3>
                  <p>
                    Choose a quick increment or enter your own amount. The
                    server checks the live price and minimum increment before
                    accepting it.
                  </p>
                </div>
              </section>
              <section className="how-modal-step">
                <div className="how-modal-step-icon">
                  <CheckCircle2 size={19} />
                </div>
                <div>
                  <span>04</span>
                  <h3>Close fairly</h3>
                  <p>
                    When the clock reaches zero, the highest accepted bidder is
                    recorded as the winner. No wallet or in-app payment is
                    collected.
                  </p>
                </div>
              </section>
            </div>
            <div className="how-modal-note">
              <ShieldCheck size={18} />
              <p>
                Buyers and sellers coordinate payment and handover directly.
                BidPH records auction activity, not money transfers or escrow.
              </p>
            </div>
            <footer className="how-modal-actions">
              <button
                type="button"
                className="button button-primary"
                onClick={() => {
                  setHowItWorksModalOpen(false);
                  setSignInMode('signup');
                  setSignInModalOpen(true);
                }}
              >
                Create an account <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="button button-quiet"
                onClick={() => setHowItWorksModalOpen(false)}
              >
                Maybe later
              </button>
            </footer>
          </div>
        </div>
      )}

      {signInModalOpen && (
        <div
          className="signin-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signin-modal-title"
          onMouseDown={event => {
            signinBackdropPressRef.current =
              event.target === event.currentTarget;
          }}
          onMouseUp={event => {
            if (
              !signInBusy &&
              signinBackdropPressRef.current &&
              event.target === event.currentTarget
            ) {
              setSignInModalOpen(false);
            }
            signinBackdropPressRef.current = false;
          }}
        >
          <div
            ref={signInDialogRef}
            className="signin-dialog"
            onMouseDown={event => event.stopPropagation()}
          >
            <aside className="signin-editorial-panel">
              <div className="signin-editorial-brand">
                <span className="brand-mark brand-mark-sm">
                  <Clock3 size={15} strokeWidth={2.5} />
                </span>
                <span className="brand-word brand-word-sm">
                  bid<span>ph</span>
                  <i>.</i>
                </span>
                <span className="signin-editorial-label">PHILIPPINE AUCTIONS</span>
              </div>

              <div className="signin-editorial-intro">
                <h3>
                  Bid with care,
                  <br />
                  <em>down to the final second.</em>
                </h3>
                <p>
                  Follow real listings, clear bid history, and closing times
                  before you make your move.
                </p>
              </div>

              {featuredAuction ? (
                <div className="signin-preview-card">
                  <div className="signin-preview-top">
                    <span><i /> LIVE LOT</span>
                    <span>{featuredRemainingLabel}</span>
                  </div>
                  {featuredAuction.images?.[0] ? (
                    <img
                      className="signin-preview-image"
                      src={featuredAuction.images[0]}
                      alt={featuredAuction.title}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="signin-preview-image signin-preview-placeholder">
                      <Gavel size={24} strokeWidth={1.5} />
                    </div>
                  )}
                  <span className="signin-preview-category">
                    {featuredAuction.categoryName}
                  </span>
                  <strong className="signin-preview-title">
                    {featuredAuction.title}
                  </strong>
                  <div className="signin-preview-bid">
                    <span>Current high bid</span>
                    <strong>{money(featuredAuction.currentBid)}</strong>
                  </div>
                  <span className="signin-preview-count">
                    {featuredAuction.bidCount} accepted bids
                  </span>
                </div>
              ) : (
                <div className="signin-preview-empty">
                  <Gavel size={22} strokeWidth={1.5} />
                  <strong>No live lots right now</strong>
                  <span>Explore the marketplace for upcoming listings.</span>
                </div>
              )}

              <div className="signin-editorial-points">
                <span><CheckCircle2 size={15} /> Transparent bid history</span>
                <span><Timer size={15} /> 60-second anti-snipe protection</span>
                <span><ShieldCheck size={15} /> Arrange payment directly</span>
              </div>
            </aside>

            <div className="signin-form-panel">
            <div className="signin-modal-head">
              <div>
                <h2 id="signin-modal-title">
                  {signInMode === 'signup'
                    ? 'Create your BidPH account'
                    : 'Sign in to BidPH'}
                </h2>
                <p>
                  {signInMode === 'signup'
                    ? 'Join live Philippine auctions as a verified buyer or seller.'
                    : 'Bid on live lots, get outbid alerts, and message sellers.'}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => !signInBusy && setSignInModalOpen(false)}
                aria-label="Close sign in dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="signin-tabs" role="tablist" aria-label="Account action">
              <button
                type="button"
                role="tab"
                aria-selected={signInMode === 'signin'}
                className={signInMode === 'signin' ? 'active' : ''}
                onClick={() => {
                  setSignInMode('signin');
                  setSignInError('');
                  setSignInFieldErrors({});
                  setSignInNotice('');
                  setSignInView('form');
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={signInMode === 'signup'}
                className={signInMode === 'signup' ? 'active' : ''}
                onClick={() => {
                  setSignInMode('signup');
                  setSignInError('');
                  setSignInFieldErrors({});
                  setSignInNotice('');
                  setSignInView('form');
                }}
              >
                Create account
              </button>
            </div>

            <button
              type="button"
              className="button button-google button-large signin-google-full"
              onClick={() => void signInWithGoogle()}
              disabled={signInBusy}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                aria-hidden="true"
                focusable="false"
              >
                <path
                  fill="#4285F4"
                  d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
                />
                <path
                  fill="#34A853"
                  d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
                />
                <path
                  fill="#FBBC05"
                  d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
                />
                <path
                  fill="#EA4335"
                  d="M9 3.58c1.32 0 2.5.45 3.44 1.34l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
                />
              </svg>
              {signInBusy ? 'Connecting to Google…' : 'Continue with Google'}
            </button>

            <div className="signin-divider">
              <span>or continue with email</span>
            </div>

            {signInView === 'confirmation' ? (
              <div className="signin-confirmation" role="status" aria-live="polite">
                <span className="signin-confirmation-icon"><Mail size={22} /></span>
                <h3>Check your email</h3>
                <p>{signInNotice}</p>
                <button type="button" className="button button-outline" onClick={() => {
                  setSignInView('form');
                  setSignInMode('signin');
                  setSignInNotice('');
                }}>
                  Back to sign in
                </button>
              </div>
            ) : signInView === 'password-update' ? (
              <form className="signin-email-form" onSubmit={event => {
                event.preventDefault();
                if (signInPassword.length < 6) {
                  setSignInFieldErrors({ password: 'Password must be at least 6 characters.' });
                  return;
                }
                setSignInFieldErrors({});
                void completeModalSignIn({ action: 'recovery', password: signInPassword });
              }}>
                <h3>Choose a new password</h3>
                <label htmlFor="signin-new-password">New password
                  <input id="signin-new-password" type="password" autoComplete="new-password"
                    value={signInPassword} onChange={event => setSignInPassword(event.target.value)}
                    aria-invalid={Boolean(signInFieldErrors.password)}
                    aria-describedby={signInFieldErrors.password ? 'signin-new-password-error' : undefined}
                    required />
                  {signInFieldErrors.password && <span id="signin-new-password-error" className="field-error" role="alert">{signInFieldErrors.password}</span>}
                </label>
                <button type="submit" className="button button-primary button-large" disabled={signInBusy}>
                  {signInBusy ? 'Updating…' : 'Update password'}
                </button>
              </form>
            ) : signInView === 'recovery' ? (
              <div className="signin-recovery" aria-live="polite">
                <button type="button" className="button button-quiet signin-back-button" onClick={() => setSignInView('form')}>
                  <ArrowLeft size={14} /> Back to sign in
                </button>
                {signInNotice ? (
                  <>
                    <div className="signin-success" role="status">
                      <CheckCircle2 size={18} />
                      <div><strong>Reset email sent</strong><p>{signInNotice}</p></div>
                    </div>
                    <button type="button" className="button button-primary button-large" onClick={() => {
                      setSignInPassword('');
                      setSignInView('password-update');
                    }}>
                      Set new password
                    </button>
                  </>
                ) : (
                  <form className="signin-email-form" onSubmit={event => {
                    event.preventDefault();
                    const email = signInEmail.trim();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                      setSignInFieldErrors({ email: 'Enter a valid email address.' });
                      setSignInError('Please correct the email address.');
                      return;
                    }
                    setSignInFieldErrors({});
                    setSignInError('');
                    void completeModalSignIn({ action: 'recovery', email });
                  }}>
                    <label htmlFor="signin-recovery-email">
                      Email address
                      <input id="signin-recovery-email" type="email" autoComplete="email" value={signInEmail}
                        aria-invalid={Boolean(signInFieldErrors.email)}
                        aria-describedby={signInFieldErrors.email ? 'signin-recovery-email-error' : undefined}
                        onChange={event => setSignInEmail(event.target.value)} placeholder="you@example.com" required />
                    </label>
                    {signInFieldErrors.email && <p id="signin-recovery-email-error" className="field-error" role="alert">{signInFieldErrors.email}</p>}
                    {signInError && <p className="onboarding-error" role="alert">{signInError}</p>}
                    <button type="submit" className="button button-primary button-large" disabled={signInBusy}>
                      {signInBusy ? 'Sending…' : 'Send reset link'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <form className="signin-email-form" onSubmit={event => {
                event.preventDefault();
                const email = signInEmail.trim();
                const errors: Record<string, string> = {};
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
                if (signInMode === 'signup' && signInName.trim().length < 2) errors.name = 'Enter your full name.';
                if (signInEmailMode === 'password' && signInPassword.length < 6) errors.password = 'Password must be at least 6 characters.';
                if (signInMode === 'signup' && signInPasswordConfirm !== signInPassword) errors.confirmPassword = 'Passwords do not match.';
                setSignInFieldErrors(errors);
                if (Object.keys(errors).length) {
                  setSignInError('Please correct the highlighted fields.');
                  return;
                }
                setSignInError('');
                if (signInEmailMode === 'link') {
                  void completeModalSignIn({
                    provider: 'email',
                    email,
                    name: signInName.trim() || email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                    accountType: signInMode === 'signup' ? signInRole : undefined,
                  });
                  return;
                }
                void completeModalSignIn({
                  action: signInMode === 'signup' ? 'password-signup' : 'password-signin',
                  email,
                  password: signInPassword,
                  name: signInName.trim() || email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                  accountType: signInMode === 'signup' ? signInRole : undefined,
                });
              }}>
                {signInMode === 'signup' && (
                  <label htmlFor="signin-name">Full name
                    <input id="signin-name" type="text" autoComplete="name" value={signInName}
                      aria-invalid={Boolean(signInFieldErrors.name)} aria-describedby={signInFieldErrors.name ? 'signin-name-error' : undefined}
                      onChange={event => setSignInName(event.target.value)} placeholder="e.g. Carlo Mendoza" required />
                    {signInFieldErrors.name && <span id="signin-name-error" className="field-error" role="alert">{signInFieldErrors.name}</span>}
                  </label>
                )}
                <label htmlFor="signin-email">Email address
                  <input id="signin-email" type="email" autoComplete="email" value={signInEmail}
                    aria-invalid={Boolean(signInFieldErrors.email)} aria-describedby={signInFieldErrors.email ? 'signin-email-error' : undefined}
                    onChange={event => setSignInEmail(event.target.value)} placeholder="you@example.com" required />
                  {signInFieldErrors.email && <span id="signin-email-error" className="field-error" role="alert">{signInFieldErrors.email}</span>}
                </label>
                {signInEmailMode === 'password' && (
                  <>
                    <label htmlFor="signin-password">Password
                      <div className="signin-password-input">
                        <input id="signin-password" type={showSignInPassword ? 'text' : 'password'}
                          autoComplete={signInMode === 'signup' ? 'new-password' : 'current-password'}
                          value={signInPassword}
                          aria-invalid={Boolean(signInFieldErrors.password)} aria-describedby={signInFieldErrors.password ? 'signin-password-error' : undefined}
                          onChange={event => setSignInPassword(event.target.value)} placeholder="At least 6 characters" required />
                        <button type="button" onClick={() => setShowSignInPassword(value => !value)}
                          aria-label={showSignInPassword ? 'Hide password' : 'Show password'} aria-pressed={showSignInPassword}>
                          {showSignInPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                        </button>
                      </div>
                      {signInFieldErrors.password && <span id="signin-password-error" className="field-error" role="alert">{signInFieldErrors.password}</span>}
                    </label>
                    {signInMode === 'signin' && (
                      <button type="button" className="signin-forgot" onClick={() => {
                        setSignInView('recovery');
                        setSignInNotice('');
                        setSignInFieldErrors({});
                        setSignInError('');
                      }}>
                        Forgot password?
                      </button>
                    )}
                    {signInMode === 'signup' && (
                      <label htmlFor="signin-password-confirm">Confirm password
                        <input id="signin-password-confirm" type={showSignInPassword ? 'text' : 'password'} autoComplete="new-password"
                          value={signInPasswordConfirm}
                          aria-invalid={Boolean(signInFieldErrors.confirmPassword)} aria-describedby={signInFieldErrors.confirmPassword ? 'signin-confirm-error' : undefined}
                          onChange={event => setSignInPasswordConfirm(event.target.value)} required />
                        {signInFieldErrors.confirmPassword && <span id="signin-confirm-error" className="field-error" role="alert">{signInFieldErrors.confirmPassword}</span>}
                      </label>
                    )}
                  </>
                )}

                {signInMode === 'signup' && (
                  <div className="signin-role-picker">
                    <span>I want to</span>
                    <div className="signin-role-pills">
                      <button type="button" className={signInRole === 'buyer' ? 'selected' : ''} onClick={() => setSignInRole('buyer')}>
                        Bid & buy
                      </button>
                      <button type="button" className={signInRole === 'seller' ? 'selected' : ''} onClick={() => setSignInRole('seller')}>
                        Sell & list items
                      </button>
                    </div>
                  </div>
                )}
                <div className="signin-email-modes" aria-label="Email sign-in method">
                  <button type="button" className={signInEmailMode === 'password' ? 'active' : ''} onClick={() => setSignInEmailMode('password')}>
                    Password
                  </button>
                  <button type="button" className={signInEmailMode === 'link' ? 'active' : ''} onClick={() => setSignInEmailMode('link')}>
                    Email link
                  </button>
                </div>
                {signInError && (
                  <p className="onboarding-error" role="alert" aria-live="assertive">{signInError}</p>
                )}
                {signInNotice && <p className="bid-hint bid-hint-leading" role="status">{signInNotice}</p>}
                <button type="submit" className="button button-primary button-large" disabled={signInBusy}>
                  <Mail size={16} />
                  {signInBusy
                    ? 'Please wait…'
                    : signInEmailMode === 'link'
                      ? signInMode === 'signup' ? 'Create account with email link' : 'Send sign-in link'
                      : signInMode === 'signup' ? 'Create account' : 'Sign in'}
                </button>
              </form>
            )}

            <div className="signin-trust-foot">
              <span><ShieldCheck size={13} /> Google OAuth &amp; Magic Link</span>
              <span><Timer size={13} /> 60s anti-snipe</span>
            </div>

            {isDemoMode && (
              <div className="signin-personas">
                <small>Quick demo accounts</small>
                <div className="signin-persona-row">
                  <button
                    type="button"
                    onClick={() =>
                      void completeModalSignIn({
                        userId: 'user-cj',
                        name: 'CJ Reyes',
                        email: 'cj.reyes@example.com',
                        accountType: 'buyer',
                        isAdmin: false,
                      })
                    }
                    disabled={signInBusy}
                  >
                    CJ Reyes · Buyer
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void completeModalSignIn({
                        userId: 'user-mara',
                        name: 'Mara Santos',
                        email: 'mara.santos@example.com',
                        accountType: 'seller',
                        isAdmin: false,
                      })
                    }
                    disabled={signInBusy}
                  >
                    Mara Santos · Seller
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void completeModalSignIn({
                        userId: 'user-admin',
                        name: 'BidPH Moderator',
                        email: 'admin@bidph.local',
                        accountType: 'seller',
                        isAdmin: true,
                      })
                    }
                    disabled={signInBusy}
                  >
                    Admin
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingBidAmount !== null && Boolean(selectedAuction)}
        title="Confirm your bid"
        message={
          pendingBidAmount !== null && selectedAuction
            ? 'You are placing a bid of ' +
              money(pendingBidAmount) +
              ' on “' +
              selectedAuction.title +
              '”. Confirm only if you are ready to compete for this auction.'
            : ''
        }
        confirmLabel={
          pendingBidAmount !== null ? 'Confirm ' + money(pendingBidAmount) : 'Confirm bid'
        }
        cancelLabel="Cancel"
        confirmVariant="primary"
        busy={busyAction}
        onCancel={() => setPendingBidAmount(null)}
        onConfirm={() => {
          if (pendingBidAmount !== null) void placeBid(pendingBidAmount);
        }}
      />

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        title="Withdraw this listing?"
        message={
          withdrawTarget
            ? '“' +
              withdrawTarget.title +
              '” will be removed from the marketplace. Listings with no bids can be withdrawn, and this cannot be undone.'
            : ''
        }
        confirmLabel="Withdraw listing"
        busy={busyAction}
        onCancel={() => setWithdrawTarget(null)}
        onConfirm={() => {
          if (withdrawTarget) void withdrawAuction(withdrawTarget);
        }}
      />

      {toast && (
        <div className="toast-message" role="status" aria-live="polite">
          <span>
            <CheckCircle2 size={17} />
          </span>
          {toast}
          <button onClick={() => setToast('')} aria-label="Dismiss message">
            <X size={15} />
          </button>
        </div>
      )}
      {headerScrolled && (
        <button
          type="button"
          className="back-to-top-pill"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
        >
          <ArrowUpRight size={14} style={{ transform: 'rotate(-45deg)' }} /> Top
        </button>
      )}
      {user &&
        (path === '/home' ||
          path === '/explore' ||
          path.startsWith('/auction/')) && (
          <button
            className="live-connection-pill"
            onClick={() => setConnectionRetry(value => value + 1)}
            title="Reconnect live auction updates"
          >
            <span className={liveReady ? 'live-dot' : 'offline-dot'} />
            {liveReady ? 'LIVE CONNECTED' : 'RECONNECT LIVE'}
          </button>
        )}
    </div>
  );
}

async function compressImage(
  file: File
): Promise<{ base64: string; contentType: string }> {
  const source = await new Promise<HTMLImageElement>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unsupported image format'));
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
  const maxDimension = 1500;
  const ratio = Math.min(
    1,
    maxDimension / Math.max(source.width, source.height)
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * ratio));
  canvas.height = Math.max(1, Math.round(source.height * ratio));
  const context = canvas.getContext('2d');
  if (!context)
    throw new Error('Image compression is unavailable in this browser');
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve =>
    canvas.toBlob(resolve, 'image/jpeg', 0.82)
  );
  if (!blob) throw new Error('Image compression failed');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not prepare image'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
  return { base64: dataUrl.split(',')[1], contentType: 'image/jpeg' };
}

export default App;
