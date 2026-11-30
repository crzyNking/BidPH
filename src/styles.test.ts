import { describe, it, expect } from 'vitest';
// (hover + google tests appended below)
import { readFileSync } from 'node:fs';
// node:fs
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, 'index.css'), 'utf8');
const app = readFileSync(resolve(here, 'App.tsx'), 'utf8');

describe('refine + polish + perf + a11y', () => {
  it('smooth scrolling is enabled but disabled under reduced-motion', () => {
    expect(css).toMatch(/scroll-behavior:\s*smooth/);
    // reduced-motion block resets scroll behaviour
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(reduced).toMatch(/scroll-behavior:\s*auto/);
  });

  it('buttons expose active, focus-visible and disabled states', () => {
    expect(css).toMatch(/\.button:focus-visible/);
    expect(css).toMatch(/\.button:active/);
    expect(css).toMatch(/\.button:disabled/);
  });

  it('auction cards use content-visibility for render perf', () => {
    const block = css.slice(css.indexOf('.auction-card'));
    expect(block).toMatch(/content-visibility:\s*auto/);
  });

  it('product images keep stable aspect-ratio', () => {
    expect(css).toMatch(/aspect-ratio:\s*1\.25\s*\/\s*1/);
  });

  it('images decode async and stay lazy; alt preserved', () => {
    expect(app).toMatch(/loading="lazy" decoding="async"/);
    expect(app).toMatch(/alt=\{auction\.title\}/);
  });
});

describe('header refine', () => {
  it('sticky header does not obscure focus/content (scroll-padding-top)', () => {
    expect(css).toMatch(/scroll-padding-top:\s*\d+px/);
  });
  it('header icon buttons meet 44px touch target', () => {
    expect(css).toMatch(/\.header-icon[^{]*\{[^}]*min-width:\s*44px/);
    expect(css).toMatch(/\.header-icon[^{]*\{[^}]*min-height:\s*44px/);
  });
  it('mobile menu button meets 44px target', () => {
    expect(css).toMatch(/\.mobile-menu-button[^{]*\{[^}]*min-(width|height):\s*44px/);
  });
  it('header search label does not wrap', () => {
    expect(css).toMatch(/\.header-search\s*\{[^}]*white-space:\s*nowrap/);
  });
  it('scrolled header elevation state exists', () => {
    expect(css).toMatch(/\.site-header\.is-scrolled/);
  });
  it('active nav is exposed to assistive tech', () => {
    expect(app).toMatch(/aria-current=\{[^}]*'page'/);
  });
  it('notification trigger announces unread count', () => {
    expect(app).toMatch(/unread/i);
    expect(app).toMatch(/aria-label=\{[^}]*unreadCount/);
  });
  it('scroll state toggles is-scrolled class', () => {
    expect(app).toMatch(/is-scrolled/);
  });
});

describe('mobile layout', () => {
  const mobileStyles = css.slice(
    css.indexOf('@media (max-width: 760px)'),
    css.indexOf('@media (max-width: 420px)')
  );

  it('keeps mobile header controls easy to reach and popovers on-screen', () => {
    expect(mobileStyles).toMatch(/\.header-search\s*\{[^}]*width:\s*44px[^}]*height:\s*44px/);
    expect(mobileStyles).toMatch(/\.notification-popover\s*\{[^}]*right:\s*0/);
    expect(mobileStyles).toMatch(/\.main-nav a\s*\{[^}]*min-height:\s*44px/);
  });

  it('prevents mobile form controls from zooming on focus', () => {
    expect(mobileStyles).toMatch(/input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\), select, textarea\s*\{[^}]*font-size:\s*16px/);
  });
});

describe('profile hover + google sign-in', () => {
  it('account dropdown has no hover-breaking gap (bridge)', () => {
    expect(css).toMatch(/\.account-dropdown::before/);
  });
  it('account menu opens on hover and focus-within', () => {
    expect(css).toMatch(/\.account-menu:hover \.account-dropdown/);
    expect(css).toMatch(/\.account-menu:focus-within \.account-dropdown/);
  });
  it('explicit Google sign-in is present', () => {
    expect(app).toMatch(/Continue with Google/i);
    expect(app).toMatch(/signInWithGoogle/);
  });
});

describe('marketplace authentication redesign', () => {
  it('uses password auth contract methods alongside password recovery', () => {
    expect(app).toMatch(/signInWithPassword/);
    expect(app).toMatch(/signUpWithPassword/);
    expect(app).toMatch(/resetPasswordForEmail/);
  });

  it('shows password visibility controls and recovery affordances', () => {
    expect(app).toMatch(/showSignInPassword/);
    expect(app).toMatch(/Forgot password/);
  });

  it('locks body scroll while the auth modal is open', () => {
    expect(app).toMatch(/document\.body\.style\.overflow/);
  });

  it('restores focus to the dialog trigger after close', () => {
    expect(app).toMatch(/signInTriggerRef/);
  });
});

describe('bidding and listing presentation', () => {
  it('shows an explicit one-of bid state banner', () => {
    expect(app).toMatch(/highest bidder|been outbid|own listing|Sign in to bid/i);
  });

  it('uses a numeric bid field with a minimum hint', () => {
    expect(app).toMatch(/inputMode="numeric"/);
    expect(app).toMatch(/aria-describedby="bid-minimum-hint"/);
  });

  it('uses semantic card titles and clear bid/results actions', () => {
    expect(app).toMatch(/<h3 className="card-title"/);
    expect(app).toMatch(/View results|Bid now/i);
  });

  it('enforces a 4:3 listing card image ratio', () => {
    expect(css).toMatch(/aspect-ratio:\s*4\s*\/\s*3/);
  });
});

describe('optional listing condition', () => {
  it('renders condition only as live seller-provided data', () => {
    expect(app).toMatch(/condition\?/);
    expect(app).toMatch(/auction\.condition/);
  });

  it('offers condition choices in seller listing forms', () => {
    expect(app).toMatch(/condition:\s*''/);
    expect(app).toMatch(/Choose condition/);
  });

  it('migrates existing Supabase auction tables without recreating them', () => {
    const schema = readFileSync(resolve(here, '../supabase/schema.sql'), 'utf8');
    expect(schema).toMatch(/alter table.*auctions.*add column if not exists condition/is);
  });
});

describe('recovery completion and lifecycle guards', () => {
  it('calls updatePassword for recovery completion', () => {
    expect(app).toMatch(/updatePassword\(.*signInPassword/);
  });

  it('maps concurrent bid conflict to an actionable minimum-bid message', () => {
    expect(app).toMatch(/another_bid_was_accepted_first/);
  });

  it('distinguishes explicit auction lifecycle states in cards', () => {
    expect(app).toMatch(/auction\.status === 'ended'/);
    expect(app).toMatch(/auction\.status === 'pending'/);
  });

  it('handles Supabase PASSWORD_RECOVERY events before showing updatePassword', () => {
    expect(app).toMatch(/PASSWORD_RECOVERY/);
  });

  it('treats elapsed auction deadlines as ended', () => {
    expect(app).toMatch(/endAt.*Date\.now/);
  });

  it('persists expired Supabase auctions without rolling back the status update', () => {
    const schema = readFileSync(resolve(here, '../supabase/schema.sql'), 'utf8');
    const backend = readFileSync(
      resolve(here, 'lib/supabase-backend.ts'),
      'utf8'
    );
    const expiryBranch =
      schema.match(
        /if v_auction\.status = 'active'[\s\S]*?end_at <= v_now then[\s\S]*?\n  end if;/
      )?.[0] || '';

    expect(expiryBranch).toMatch(
      /return jsonb_build_object\(\s*'ok', false,\s*'error', 'auction_is_not_live'/
    );
    expect(expiryBranch).not.toMatch(/raise exception/);
    expect(backend).toMatch(
      /result\?\.ok === false[\s\S]*makeError\(String\(result\.error/
    );
  });
});

describe('modern header and 3D hero', () => {
  it('uses a calm underline-style primary navigation', () => {
    expect(css).toMatch(/\.main-nav\s*\{[^}]*border:\s*0/);
    expect(css).toMatch(/\.main-nav\s+a\.nav-active::after/);
  });

  it('keeps the header utilities inside a 44px control system', () => {
    expect(css).toMatch(/\.header-search\s*\{[^}]*height:\s*44px/);
    expect(css).toMatch(/\.account-trigger\s*\{[^}]*min-height:\s*44px/);
  });

  it('gives the home hero a two-column showcase composition', () => {
    expect(css).toMatch(/\.hero-section\s*\{[^}]*grid-template-columns:/);
    expect(css).toMatch(/\.hero-art\s*\{[^}]*min-height:/);
  });

  it('uses a restrained live lot card and removes competing hero badges', () => {
    expect(app).toMatch(/hero-feature-card/);
    expect(css).toMatch(/\.hero-status-badge\s*\{[^}]*display:\s*none/);
  });

  it('does not mount the 3D hero model behind the live item', () => {
    expect(app).not.toMatch(/import Hero3D/);
    expect(app).not.toMatch(/<Hero3D\s*\/>/);
  });

  it('stacks the hero cleanly on mobile', () => {
    const mobile = css.slice(css.indexOf('@media (max-width: 760px)'), css.indexOf('@media (max-width: 420px)'));
    expect(mobile).toMatch(/\.hero-section\s*\{[^}]*grid-template-columns:\s*1fr/);
  });

  it('uses a neutral empty hero state instead of a live lot', () => {
    expect(app).toMatch(/hero-feature-card-empty[\s\S]*No live auctions/);
  });

  it('protects the centered header navigation at intermediate widths', () => {
    const tablet = css.slice(css.indexOf('@media (max-width: 1050px)'), css.indexOf('@media (max-width: 760px)'));
    expect(tablet).toMatch(/\.main-nav\s*\{[^}]*gap:\s*(?:16px|18px|20px)/);
    expect(tablet).toMatch(/\.account-trigger-label\s*\{[^}]*display:\s*none/);
  });
});

describe('primary navigation destinations', () => {
  it('labels the existing sell and how-it-works routes accurately', () => {
    const sellLink = app.match(/<a[^>]*href="#\/sell"[^>]*>[\s\S]*?<\/a>/)?.[0];
    const howItWorksLink = app.match(/<a[^>]*href="#\/how-it-works"[^>]*>[\s\S]*?<\/a>/)?.[0];

    expect(sellLink).toContain('Sell');
    expect(howItWorksLink).toContain('How it works');
  });
});

describe('split-screen BidPH authentication modal', () => {
  const authModal = app.slice(
    app.indexOf('{signInModalOpen && ('),
    app.indexOf('<ConfirmDialog')
  );

  it('previews the live BidPH lot and provides a no-lot fallback', () => {
    expect(authModal).toMatch(/className="signin-editorial-panel"/);
    expect(authModal).toMatch(/className="signin-form-panel"/);
    expect(authModal).toMatch(/featuredAuction\s*\?/);
    expect(authModal).toMatch(/featuredAuction\.title/);
    expect(authModal).toMatch(/money\(featuredAuction\.currentBid\)/);
    expect(authModal).toMatch(/featuredAuction\.bidCount/);
    expect(authModal).toMatch(/featuredRemainingLabel/);
    expect(authModal).toMatch(/signin-preview-empty/);
  });

  it('does not present the reference’s demo branding or unsupported claims', () => {
    expect(authModal).not.toMatch(/Lotclock|\$25,000|escrow|insured dispatch|30-second anti-snipe/i);
  });

  it('keeps the form usable on small screens by hiding the editorial panel', () => {
    const authStyles = css.slice(css.indexOf('.signin-dialog'));
    const mobileModalStyles = authStyles.slice(
      authStyles.indexOf('@media (max-width: 760px)')
    );
    expect(mobileModalStyles).toMatch(/\.signin-editorial-panel\s*\{[^}]*display:\s*none/);
    expect(mobileModalStyles).toMatch(/\.signin-form-panel\s*\{/);
  });
});

describe('How bidding works modal', () => {
  const howModal = app.slice(
    app.indexOf('{howItWorksModalOpen && ('),
    app.indexOf('{signInModalOpen && (')
  );

  it('opens from the hero while keeping the full guide route available', () => {
    expect(app).toMatch(/onClick=\{\(\) => setHowItWorksModalOpen\(true\)\}[\s\S]*?How BidPH works/);
    expect(app).toMatch(/href="#\/how-it-works"/);
    expect(app).toMatch(/\{path === '\/how-it-works' &&/);
  });

  it('presents the real guide steps in an accessible dialog', () => {
    expect(howModal).toMatch(/role="dialog"/);
    expect(howModal).toMatch(/aria-modal="true"/);
    expect(howModal).toMatch(/aria-labelledby=/);
    expect(howModal).toMatch(/Close how bidding works/);
    expect(howModal).toMatch(/Discover/);
    expect(howModal).toMatch(/Keep watch/);
    expect(howModal).toMatch(/Make a bid/);
    expect(howModal).toMatch(/Close fairly/);
    expect(howModal).not.toMatch(/Lotclock|30-second|escrow service|insured dispatch/i);
  });

  it('switches directly from the guide dialog to the existing sign-up flow', () => {
    expect(howModal).toMatch(/setHowItWorksModalOpen\(false\)/);
    expect(howModal).toMatch(/setSignInMode\('signup'\)/);
    expect(howModal).toMatch(/setSignInModalOpen\(true\)/);
  });

  it('shares keyboard and scroll-lock handling across both dialogs', () => {
    expect(app).toMatch(/if \(!activeDialog\) return/);
    expect(app).toMatch(/howItWorksDialogRef/);
    expect(app).toMatch(/event\.key === 'Escape'/);
    expect(app).toMatch(/document\.body\.style\.overflow = 'hidden'/);
    expect(app).toMatch(/signinBackdropPressRef/);
  });

  it('constrains the guide dialog to the viewport on mobile', () => {
    expect(css).toMatch(/\.how-modal-overlay\s*\{[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.how-modal-dialog\s*\{[^}]*max-height:\s*calc\(100vh - \d+px\)/);
    expect(css).toMatch(/\.how-modal-dialog\s*\{[^}]*width:\s*min\(\d+px,\s*100%\)/);
  });
});

describe('pasted editorial auction layout', () => {
  it('uses a utility ticker with a live countdown', () => {
    expect(app).toMatch(/auction-ticker-bar/);
    expect(app).toMatch(/auction-ticker-countdown/);
  });

  it('renders the featured chronometer card', () => {
    expect(app).toMatch(/hero-chronometer-card/);
    expect(app).toMatch(/hero-dial-ticks/);
  });

  it('uses BidPH real lot switching and watch actions', () => {
    expect(app).toMatch(/heroFeaturedIndex/);
    expect(app).toMatch(/toggleWatch/);
  });

  it('uses the warm paper and vermilion palette tokens', () => {
    expect(css).toMatch(/--paper-warm:/);
    expect(css).toMatch(/--vermilion:/);
  });
});

describe('cycleable live-auction ticker', () => {
  it('provides accessible controls that wrap through all ticker auctions', () => {
    expect(app).toMatch(/aria-label="Previous live auction"/);
    expect(app).toMatch(/aria-label="Next live auction"/);
    expect(app).toMatch(/tickerIndex/);
    expect(app).toMatch(/tickerAuctions/);
  });

  it('shows the selected auction title and countdown, then jumps to its detail route', () => {
    expect(app).toMatch(/selectedTickerAuction\.title/);
    expect(app).toMatch(/Countdown endAt=\{selectedTickerAuction\.endAt\}/);
    expect(app).toMatch(/go\('\/auction\/' \+ selectedTickerAuction\.id\)/);
  });

  it('explains when there are no live auctions and disables ticker controls', () => {
    expect(app).toMatch(/No live auctions right now/);
    expect(app).toMatch(/disabled=\{tickerAuctions\.length === 0\}/);
  });

  it('does not announce an empty market while auctions are loading', () => {
    expect(app).toMatch(
      /loading \? 'Checking live auctions…' : 'No live auctions right now'/
    );
  });

  it('keeps the selected auction title visible on narrow screens', () => {
    const narrowStyles = css.slice(css.indexOf('@media (max-width: 420px)'));
    expect(narrowStyles).toMatch(/\.auction-ticker-title\s*\{\s*display:\s*block/);
  });
});

describe('functional high-utility header', () => {
  it('keeps header counts independent of Explore filters', () => {
    expect(app).toMatch(
      /const \[marketAuctions, setMarketAuctions\] = useState<Auction\[\]>\(\[\]\)/
    );
    expect(app).toMatch(
      /api\.get\('\/api\/auctions',\s*\{\s*params:\s*\{\s*status:\s*'active'\s*\}\s*\}\)/
    );
    expect(app).toMatch(
      /const liveAuctions = useMemo\([\s\S]*?marketAuctions\.filter/
    );
  });

  it('derives Live and Closing counts from current auction data', () => {
    expect(app).toMatch(/liveAuctions\.length/);
    expect(app.match(/isClosingWithin15Minutes\(/g)?.length).toBeGreaterThanOrEqual(
      2
    );
    expect(app).toMatch(/closingAuctions\.length/);
  });

  it('lists live departments and clears quick filters when one is selected', () => {
    expect(app).toMatch(/categories\.map\(category/);
    expect(app).toMatch(/liveAuctions\.filter\([\s\S]*?category\.id/);
    expect(app).toMatch(/selectDepartment/);
    expect(app).toMatch(/setCategoryFilter\(category\.id\)/);
    expect(app).toMatch(/setExploreQuickFilter\('all'\)/);
  });

  it('counts unique bids and opens the existing account bids tab', () => {
    expect(app).toMatch(/new Set\(myBids\.map\(bid => bid\.auctionId\)\)\.size/);
    expect(app).toMatch(/setAccountTab\('bids'\);\s*go\('\/account'\)/);
    expect(app).toMatch(/if \(!user\)[\s\S]*?signIn\(\)/);
  });

  it('reuses search, authentication, watchlist, and notification controls', () => {
    expect(app).toMatch(/className="header-search"/);
    expect(app).toMatch(/onClick=\{\(\) => setSearchOpen\(true\)\}/);
    expect(app).toMatch(/watchlist-trigger/);
    expect(app).toMatch(/notification-trigger/);
    expect(app).toMatch(/header-register-button/);
  });

  it('exposes and dismisses the Departments menu accessibly', () => {
    expect(app).toMatch(/aria-expanded=\{departmentsOpen\}/);
    expect(app).toMatch(/departmentMenuRef/);
    expect(app).toMatch(/event\.key === 'Escape'[\s\S]*?setDepartmentsOpen\(false\)/);
    expect(app).toMatch(/addEventListener\('pointerdown'/);
  });

  it('keeps moved utility links available from the mobile menu', () => {
    expect(app).toMatch(/mobile-nav-only/);
    const mobileStyles = css.slice(
      css.indexOf('@media (max-width: 760px)'),
      css.indexOf('@media (max-width: 420px)')
    );
    expect(mobileStyles).toMatch(
      /\.main-nav a\.mobile-nav-only\s*\{[^}]*display:\s*flex/
    );
    expect(mobileStyles).toMatch(
      /\.main-nav a,\s*\.main-nav > button,\s*\.main-nav \.department-trigger\s*\{[^}]*min-height:\s*44px/
    );
  });
});
