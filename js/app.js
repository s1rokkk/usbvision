/* ==========================================================================
   USBVISION Song Contest — Main Application Controller
   EN primary / RU translation | Always-Centered Logo | Telegram Login |
   Jury (12,10,8,7,6,4,2,1) & Televote (8 votes / 3 countries) | '+' Admin CMS
   ========================================================================== */

(function () {
  var JURY_POINTS = window.USB_CONFIG.JURY_POINTS || [12, 10, 8, 7, 6, 4, 2, 1];
  var TELE_MAX = window.USB_CONFIG.TELEVOTE_MAX_VOTES || 8;
  var TELE_COUNTRIES = window.USB_CONFIG.TELEVOTE_REQUIRED_COUNTRIES || 3;

  var AppState = {
    route: 'home',
    lang: localStorage.getItem('usbvision_lang') || 'en',
    liteMode: localStorage.getItem('usbvision_lite') === '1',
    user: null,
    menuOpen: false,
    fabOpen: false,
    participantFilter: 'all',
    participantSearch: '',
    newsCategory: 'all',
    votingTab: 'jury', // 'jury' | 'televote' | 'results'
    juryDraft: [],     // array of length 8 (participantId or null)
    teleDraft: {},     // { [participantId]: number }
    draftLoadedForKey: null,
    dragPayload: null
  };

  function t(key) {
    var dict = window.USB_I18N[AppState.lang] || window.USB_I18N.en;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function isAdmin() {
    return !!(AppState.user && AppState.user.role === 'admin');
  }

  function getUserKey() {
    if (!AppState.user) return null;
    return AppState.user.key || AppState.user.username.toLowerCase();
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function showToast(msg) {
    var wrap = document.getElementById('toastContainer');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 220);
    }, 2600);
  }

  function readImageFile(file, maxWidth, keepPng, callback) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxWidth / (img.width || maxWidth));
        var w = Math.max(1, Math.round(img.width * scale));
        var h = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var out = keepPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.82);
        callback(out);
      };
      img.onerror = function () { callback(ev.target.result); };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function getLogoSrc() {
    var brand = window.USB_DB.state.settings.brand || {};
    return brand.logoDataUrl || window.USB_CONFIG.DEFAULT_LOGO_PATH;
  }

  function getEditionLabel() {
    var brand = window.USB_DB.state.settings.brand || {};
    return brand.editionLabel || window.USB_CONFIG.DEFAULT_EDITION;
  }

  function getTelegramBotUsername() {
    var brand = window.USB_DB.state.settings.brand || {};
    return (brand.telegramBotUsername || window.USB_CONFIG.TELEGRAM_BOT_USERNAME || '').replace(/^@+/, '').trim();
  }

  function getStageLabel(stage) {
    if (stage === 'sf1') return t('filterSf1');
    if (stage === 'sf2') return t('filterSf2');
    if (stage === 'final') return t('filterFinal');
    return t('filterAll');
  }

  function getShowSectionLabel(sec) {
    if (sec === 'schedule') return t('secSchedule');
    if (sec === 'venue') return t('secVenue');
    if (sec === 'voting') return t('secVoting');
    return t('secFaq');
  }

  function getEligibleParticipants() {
    var all = window.USB_DB.state.participants || [];
    var stage = (window.USB_DB.state.settings.voting && window.USB_DB.state.settings.voting.activeStage) || 'all';
    if (stage === 'all') return all;
    return all.filter(function (p) { return p.stage === stage; });
  }

  function syncDraftsForCurrentUser() {
    var uKey = getUserKey();
    if (AppState.draftLoadedForKey === uKey && AppState.juryDraft.length === JURY_POINTS.length) {
      return;
    }
    AppState.draftLoadedForKey = uKey;
    AppState.juryDraft = JURY_POINTS.map(function () { return null; });
    AppState.teleDraft = {};

    if (!uKey) return;

    var savedJury = window.USB_DB.state.votes.jury[uKey];
    if (savedJury && savedJury.points) {
      JURY_POINTS.forEach(function (pts, idx) {
        var foundId = Object.keys(savedJury.points).find(function (pid) {
          return Number(savedJury.points[pid]) === pts;
        });
        if (foundId) AppState.juryDraft[idx] = foundId;
      });
    }

    var savedTele = window.USB_DB.state.votes.televote[uKey];
    if (savedTele && savedTele.allocations) {
      AppState.teleDraft = Object.assign({}, savedTele.allocations);
    }
  }

  function applyBodyModes() {
    document.documentElement.lang = AppState.lang;
    document.body.classList.toggle('lite-mode', !!AppState.liteMode);
    document.title = 'USBVISION — ' + getEditionLabel();
  }

  function parseRouteFromLocation() {
    var h = (window.location.hash || '').replace(/^#\/?/, '').toLowerCase();
    var p = (window.location.pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    var target = h || p || 'home';
    if (['home', 'participants', 'news', 'show-info', 'voting'].indexOf(target) !== -1) {
      return target;
    }
    return 'home';
  }

  function navigate(route) {
    if (['home', 'participants', 'news', 'show-info', 'voting'].indexOf(route) === -1) {
      route = 'home';
    }
    AppState.route = route;
    AppState.menuOpen = false;
    AppState.fabOpen = false;
    var nextHash = route === 'home' ? '#/' : '#/' + route;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    renderAll();
    window.scrollTo({ top: 0, behavior: AppState.liteMode ? 'auto' : 'smooth' });
  }

  /* ========================================================================
     Telegram Login Global Callback (called by Telegram Login Widget)
     ======================================================================== */
  window.onTelegramAuth = async function onTelegramAuth(tgUser) {
    if (!tgUser || !tgUser.id) return;
    try {
      // Optional server-side verification when deployed on Vercel with TELEGRAM_BOT_TOKEN
      if (window.location && window.location.protocol.indexOf('http') === 0) {
        try {
          var verifyRes = await fetch('/api/telegram-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(tgUser)
          });
          if (verifyRes.status === 401) {
            showToast('Telegram signature verification failed.');
            return;
          }
        } catch (e) {
          // Local / static environment without serverless function — proceed client-side
        }
      }

      var logged = await window.USB_DB.loginWithTelegram(tgUser);
      AppState.user = logged;
      AppState.draftLoadedForKey = null;
      syncDraftsForCurrentUser();
      closeModal();
      renderAll();
      showToast(t('toastWelcome') + (logged.displayName || logged.username) + '!');
    } catch (err) {
      showToast('Telegram login error.');
    }
  };

  /* ========================================================================
     Render: Header (Logo Always Dead-Center), Mega-Menu, Footer, Admin FAB
     ======================================================================== */
  function renderHeader() {
    var navShell = document.getElementById('navShell');
    if (!navShell) return;
    navShell.classList.toggle('menu-open', AppState.menuOpen);

    var heartImg = document.getElementById('navHeartImg');
    if (heartImg && heartImg.getAttribute('src') !== window.USB_CONFIG.HEART_ICON_URL) {
      heartImg.src = window.USB_CONFIG.HEART_ICON_URL;
    }

    var logoSrc = getLogoSrc();
    var navLogo = document.getElementById('navBrandLogo');
    var footerLogo = document.getElementById('footerBrandLogo');
    if (navLogo) navLogo.src = logoSrc;
    if (footerLogo) footerLogo.src = logoSrc;

    document.getElementById('editionLabel').textContent = getEditionLabel();
    document.getElementById('navTriggerContest').setAttribute('aria-expanded', AppState.menuOpen ? 'true' : 'false');
    document.getElementById('navLinkParticipants').textContent = t('navParticipants');
    document.getElementById('navLinkVoting').textContent = t('navVoting');

    ['Participants', 'Voting'].forEach(function (name) {
      var el = document.getElementById('navLink' + name);
      if (!el) return;
      var r = el.getAttribute('data-route');
      el.classList.toggle('active', AppState.route === r);
    });

    document.getElementById('langBtn').textContent = AppState.lang.toUpperCase();

    var authBtn = document.getElementById('navAuthBtn');
    if (AppState.user) {
      var label = AppState.user.displayName || AppState.user.username;
      var avatarHtml = AppState.user.photoUrl
        ? '<img class="nav-avatar" src="' + esc(AppState.user.photoUrl) + '" alt="">'
        : (isAdmin() ? '★ ' : '');
      authBtn.innerHTML = avatarHtml + '<span>' + esc(label) + '</span>';
      authBtn.classList.toggle('admin-pill', isAdmin());
    } else {
      authBtn.textContent = t('navJoinUsbfan');
      authBtn.classList.remove('admin-pill');
    }

    var socials = window.USB_DB.state.settings.socials || {};
    var tgUrl = socials.telegram || '#';
    var ytUrl = socials.youtube || '#';

    var megaHtml = ''
      + '<div class="mega-menu-grid">'
      + '  <div>'
      + '    <div class="mega-col-title">' + esc(getEditionLabel()) + '</div>'
      + '    <ul class="mega-links">'
      + '      <li><button class="mega-link ' + (AppState.route === 'home' ? 'active' : '') + '" data-nav="home">' + esc(t('navHome')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'participants' ? 'active' : '') + '" data-nav="participants">' + esc(t('navParticipants')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'voting' ? 'active' : '') + '" data-nav="voting">' + esc(t('navVoting')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'news' ? 'active' : '') + '" data-nav="news">' + esc(t('navNews')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'show-info' ? 'active' : '') + '" data-nav="show-info">' + esc(t('navShowInfo')) + '</button></li>'
      + '    </ul>'
      + '  </div>'
      + '  <div>'
      + '    <div class="mega-col-title">' + esc(t('megaSettings')) + '</div>'
      + '    <ul class="mega-links">'
      + (AppState.user
          ? '<li><button class="mega-link" data-action="open-auth">' + esc(t('navAccount')) + ': ' + esc(AppState.user.displayName || AppState.user.username) + '</button></li>'
            + (isAdmin() ? '<li><button class="mega-link" data-action="open-settings">⚙ ' + esc(t('navAdminSettings')) + '</button></li>' : '')
            + '<li><button class="mega-link" data-action="logout">' + esc(t('navLogout')) + '</button></li>'
          : '<li><button class="mega-link" data-action="open-auth">' + esc(t('navJoinUsbfan')) + '</button></li>'
        )
      + '    </ul>'
      + '    <div class="lite-switch-row" style="margin-top:14px;">'
      + '      <div>'
      + '        <div style="font-size:0.9rem;font-weight:700;">' + esc(t('liteMode')) + '</div>'
      + '        <div style="font-size:0.75rem;color:var(--text-muted);">' + esc(t('liteModeDesc')) + '</div>'
      + '      </div>'
      + '      <button type="button" class="switch-pill ' + (AppState.liteMode ? 'on' : '') + '" data-action="toggle-lite" aria-label="Lite Mode"></button>'
      + '    </div>'
      + '  </div>'
      + '  <div>'
      + '    <div class="mega-col-title">' + esc(t('megaFollow')) + '</div>'
      + '    <ul class="mega-links">'
      + '      <li><a class="mega-link" href="' + esc(tgUrl) + '" ' + (socials.telegram ? 'target="_blank" rel="noopener noreferrer"' : 'data-action="no-social"') + '>Telegram</a></li>'
      + '      <li><a class="mega-link" href="' + esc(ytUrl) + '" ' + (socials.youtube ? 'target="_blank" rel="noopener noreferrer"' : 'data-action="no-social"') + '>YouTube</a></li>'
      + '    </ul>'
      + '  </div>'
      + '</div>';

    document.getElementById('megaMenuInner').innerHTML = megaHtml;
  }

  function renderFooter() {
    var socials = window.USB_DB.state.settings.socials || {};
    var tgUrl = socials.telegram || '#';
    var ytUrl = socials.youtube || '#';

    document.getElementById('footerCopy').textContent = '© ' + new Date().getFullYear() + ' ' + getEditionLabel() + ' · ' + t('footerRights');
    document.getElementById('footerLinks').innerHTML = ''
      + '<button class="footer-link" data-nav="participants">' + esc(t('navParticipants')) + '</button>'
      + '<button class="footer-link" data-nav="voting">' + esc(t('navVoting')) + '</button>'
      + '<button class="footer-link" data-nav="news">' + esc(t('navNews')) + '</button>'
      + '<button class="footer-link" data-nav="show-info">' + esc(t('navShowInfo')) + '</button>'
      + '<a class="social-pill" href="' + esc(tgUrl) + '" ' + (socials.telegram ? 'target="_blank" rel="noopener noreferrer"' : 'data-action="no-social"') + '>Telegram</a>'
      + '<a class="social-pill" href="' + esc(ytUrl) + '" ' + (socials.youtube ? 'target="_blank" rel="noopener noreferrer"' : 'data-action="no-social"') + '>YouTube</a>';
  }

  function renderAdminFab() {
    var wrap = document.getElementById('adminFabWrap');
    if (!wrap) return;
    if (!isAdmin()) {
      wrap.style.display = 'none';
      return;
    }
    wrap.style.display = 'flex';
    wrap.classList.toggle('open', AppState.fabOpen);
    document.getElementById('adminFabMenu').innerHTML = ''
      + '<button class="fab-item" data-action="edit-hero">+ ' + esc(t('fabBanner')) + '</button>'
      + '<button class="fab-item" data-action="add-participant">+ ' + esc(t('fabParticipant')) + '</button>'
      + '<button class="fab-item" data-action="add-news">+ ' + esc(t('fabNews')) + '</button>'
      + '<button class="fab-item" data-action="add-show">+ ' + esc(t('fabShowBlock')) + '</button>'
      + '<button class="fab-item" data-action="open-settings">⚙ ' + esc(t('fabSettings')) + '</button>';
  }

  /* ========================================================================
     Render: Cards & Standard Views
     ======================================================================== */
  function renderParticipantCard(p) {
    var favs = (AppState.user && Array.isArray(AppState.user.favorites)) ? AppState.user.favorites : [];
    var isFav = favs.indexOf(p.id) !== -1;

    return ''
      + '<article class="card">'
      + (isAdmin()
          ? '<div class="admin-card-actions">'
            + '  <button class="admin-mini-btn" title="Edit" data-edit-participant="' + esc(p.id) + '">✎</button>'
            + '  <button class="admin-mini-btn danger" title="Delete" data-del-participant="' + esc(p.id) + '">✕</button>'
            + '</div>'
          : '')
      + '  <button class="fav-btn ' + (isFav ? 'active' : '') + '" data-fav="' + esc(p.id) + '" aria-label="Favorite">'
      + '    <svg width="17" height="17" viewBox="0 0 24 24" fill="' + (isFav ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>'
      + '  </button>'
      + '  <div class="card-media portrait" style="cursor:pointer;" data-view-participant="' + esc(p.id) + '">'
      + (p.image
          ? '<img src="' + esc(p.image) + '" alt="' + esc(p.artist) + '" loading="lazy">'
          : '<div class="card-media-placeholder">' + esc(p.flag || '🎤') + '</div>')
      + '  </div>'
      + '  <div class="card-body">'
      + '    <div class="card-meta-row">'
      + '      <span>' + esc((p.flag ? p.flag + ' ' : '') + p.country) + '</span>'
      + '      <span class="stage-tag">' + esc(getStageLabel(p.stage)) + '</span>'
      + '    </div>'
      + '    <h3 class="card-title" style="cursor:pointer;" data-view-participant="' + esc(p.id) + '">' + esc(p.artist) + '</h3>'
      + '    <div class="card-sub">«' + esc(p.song) + '»</div>'
      + '    <div class="card-footer">'
      + '      <button class="pill-cta ghost-pill sm" data-view-participant="' + esc(p.id) + '">' + esc(t('detailsBtn')) + '</button>'
      + (p.youtubeUrl ? '<a class="footer-link" href="' + esc(p.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">YouTube ↗</a>' : '')
      + '    </div>'
      + '  </div>'
      + '</article>';
  }

  function renderNewsCard(n, isFeatured) {
    return ''
      + '<article class="card ' + (isFeatured ? 'featured-news-card' : '') + '">'
      + (isAdmin()
          ? '<div class="admin-card-actions">'
            + '  <button class="admin-mini-btn" title="Edit" data-edit-news="' + esc(n.id) + '">✎</button>'
            + '  <button class="admin-mini-btn danger" title="Delete" data-del-news="' + esc(n.id) + '">✕</button>'
            + '</div>'
          : '')
      + '  <div class="card-media" style="cursor:pointer;" data-view-news="' + esc(n.id) + '">'
      + (n.image
          ? '<img src="' + esc(n.image) + '" alt="' + esc(n.title) + '" loading="lazy">'
          : '<div class="card-media-placeholder">📰</div>')
      + '  </div>'
      + '  <div class="card-body">'
      + '    <div class="card-meta-row">'
      + '      <span class="stage-tag">' + esc(n.category || 'News') + '</span>'
      + '      <span>' + esc(n.dateLabel || '') + '</span>'
      + '    </div>'
      + '    <h3 class="card-title" style="cursor:pointer;" data-view-news="' + esc(n.id) + '">' + esc(n.title) + '</h3>'
      + (n.excerpt ? '<p class="card-text">' + esc(n.excerpt) + '</p>' : '')
      + '    <div class="card-footer">'
      + '      <button class="pill-cta ' + (isFeatured ? '' : 'ghost-pill') + ' sm" data-view-news="' + esc(n.id) + '">' + esc(t('readMore')) + '</button>'
      + '    </div>'
      + '  </div>'
      + '</article>';
  }

  function renderHomeView() {
    var st = window.USB_DB.state;
    var hero = st.settings.hero || {};
    var hasHero = !!(hero.title || hero.subtitle || hero.image);

    var heroTitle = hero.title || t('heroEmptyTitle');
    var heroSubtitle = hero.subtitle || t('heroEmptySub');
    var heroCtaText = hero.ctaText || t('heroToVoting');
    var heroCtaRoute = hero.ctaRoute || 'voting';

    var html = ''
      + '<section class="hero">'
      + (hero.image ? '<img class="hero-bg-img" src="' + esc(hero.image) + '" alt="' + esc(heroTitle) + '">' : '')
      + '  <div class="hero-scrim"></div>'
      + '  <div class="hero-inner">'
      + '    <div class="hero-copy">'
      + '      <div class="hero-badge">' + esc(getEditionLabel()) + '</div>'
      + '      <h1 class="hero-title">' + esc(heroTitle) + '</h1>'
      + '      <p class="hero-subtitle">' + esc(heroSubtitle) + '</p>'
      + '      <div class="hero-actions">'
      + '        <button class="pill-cta" data-nav="' + esc(heroCtaRoute) + '">' + esc(heroCtaText) + '</button>'
      + '        <button class="pill-cta ghost-pill" data-nav="participants">' + esc(t('heroToParticipants')) + '</button>'
      + '        <button class="pill-cta ghost-pill" data-nav="show-info">' + esc(t('heroToShowInfo')) + '</button>'
      + (isAdmin()
          ? '<button class="btn-plus" data-action="edit-hero">' + esc(hasHero ? ('✎ ' + t('heroEditBtn')) : t('heroConfigureBtn')) + '</button>'
          : '')
      + '      </div>'
      + '    </div>'
      + '  </div>'
      + (hero.photoCredit ? '<div class="hero-credit">' + esc(hero.photoCredit) + '</div>' : '')
      + '</section>';

    var previewParticipants = st.participants.slice(0, 4);
    html += ''
      + '<section class="section-block">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('homeParticipantsEyebrow')) + '</span>'
      + '        <h2 class="section-title">' + esc(t('homeParticipantsTitle')) + '</h2>'
      + '      </div>'
      + '      <div class="header-actions">'
      + (isAdmin() ? '<button class="btn-plus" data-action="add-participant">' + esc(t('addParticipantBtn')) + '</button>' : '')
      + '        <button class="pill-cta ghost-pill sm" data-nav="participants">' + esc(t('viewAll')) + '</button>'
      + '      </div>'
      + '    </div>';

    if (previewParticipants.length === 0) {
      html += ''
        + '    <div class="empty-state">'
        + '      <div class="empty-icon">🎤</div>'
        + '      <div class="empty-title">' + esc(t('emptyParticipantsTitle')) + '</div>'
        + '      <p class="empty-desc">' + esc(isAdmin() ? t('emptyParticipantsAdmin') : t('emptyParticipantsDesc')) + '</p>'
        + (isAdmin() ? '<button class="btn-plus" data-action="add-participant">' + esc(t('addParticipantBtn')) + '</button>' : '')
        + '    </div>';
    } else {
      html += '<div class="grid-participants">' + previewParticipants.map(renderParticipantCard).join('') + '</div>';
    }
    html += '  </div></section>';

    var previewNews = st.news.slice(0, 3);
    html += ''
      + '<section class="section-block" style="padding-top:12px;">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('homeNewsEyebrow')) + '</span>'
      + '        <h2 class="section-title">' + esc(t('homeNewsTitle')) + '</h2>'
      + '      </div>'
      + '      <div class="header-actions">'
      + (isAdmin() ? '<button class="btn-plus" data-action="add-news">' + esc(t('addNewsBtn')) + '</button>' : '')
      + '        <button class="pill-cta ghost-pill sm" data-nav="news">' + esc(t('viewAll')) + '</button>'
      + '      </div>'
      + '    </div>';

    if (previewNews.length === 0) {
      html += ''
        + '    <div class="empty-state">'
        + '      <div class="empty-icon">📰</div>'
        + '      <div class="empty-title">' + esc(t('emptyNewsTitle')) + '</div>'
        + '      <p class="empty-desc">' + esc(isAdmin() ? t('emptyNewsAdmin') : t('emptyNewsDesc')) + '</p>'
        + (isAdmin() ? '<button class="btn-plus" data-action="add-news">' + esc(t('addNewsBtn')) + '</button>' : '')
        + '    </div>';
    } else {
      html += '<div class="grid-news">' + previewNews.map(function (n) { return renderNewsCard(n, false); }).join('') + '</div>';
    }
    html += '  </div></section>';

    return html;
  }

  function renderParticipantsView() {
    var all = window.USB_DB.state.participants || [];
    var favs = (AppState.user && Array.isArray(AppState.user.favorites)) ? AppState.user.favorites : [];
    var q = (AppState.participantSearch || '').trim().toLowerCase();

    var list = all.filter(function (p) {
      if (AppState.participantFilter === 'fav' && favs.indexOf(p.id) === -1) return false;
      if (['sf1', 'sf2', 'final'].indexOf(AppState.participantFilter) !== -1 && p.stage !== AppState.participantFilter) return false;
      if (q) {
        var hay = (p.country + ' ' + p.artist + ' ' + p.song).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var filters = [
      { id: 'all', label: t('filterAll') },
      { id: 'sf1', label: t('filterSf1') },
      { id: 'sf2', label: t('filterSf2') },
      { id: 'final', label: t('filterFinal') },
      { id: 'fav', label: '♥ ' + t('filterFav') }
    ];

    var html = ''
      + '<section class="page-section">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('participantsEyebrow')) + '</span>'
      + '        <h1 class="section-title">' + esc(t('participantsTitle')) + '</h1>'
      + '        <p class="section-subtitle">' + esc(t('participantsSub')) + '</p>'
      + '      </div>'
      + (isAdmin() ? '<button class="btn-plus" data-action="add-participant">' + esc(t('addParticipantBtn')) + '</button>' : '')
      + '    </div>'
      + '    <div class="toolbar">'
      + '      <div class="filter-pills">'
      + filters.map(function (f) {
          return '<button class="filter-pill ' + (AppState.participantFilter === f.id ? 'active' : '') + '" data-pfilter="' + f.id + '">' + esc(f.label) + '</button>';
        }).join('')
      + '      </div>'
      + '      <div class="search-box">'
      + '        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>'
      + '        <input type="search" id="participantSearchInput" class="search-input" value="' + esc(AppState.participantSearch) + '" placeholder="' + esc(t('searchPlaceholder')) + '">'
      + '      </div>'
      + '    </div>';

    if (list.length === 0) {
      var isFavEmpty = AppState.participantFilter === 'fav' && all.length > 0;
      html += ''
        + '    <div class="empty-state">'
        + '      <div class="empty-icon">' + (isFavEmpty ? '♥' : '🎤') + '</div>'
        + '      <div class="empty-title">' + esc(isFavEmpty ? t('emptyFavTitle') : t('emptyParticipantsTitle')) + '</div>'
        + '      <p class="empty-desc">' + esc(isFavEmpty ? t('emptyFavDesc') : (isAdmin() ? t('emptyParticipantsAdmin') : t('emptyParticipantsDesc'))) + '</p>'
        + (isAdmin() && !isFavEmpty ? '<button class="btn-plus" data-action="add-participant">' + esc(t('addParticipantBtn')) + '</button>' : '')
        + '    </div>';
    } else {
      html += '<div class="grid-participants">' + list.map(renderParticipantCard).join('') + '</div>';
    }

    html += '  </div></section>';
    return html;
  }

  function renderNewsView() {
    var all = window.USB_DB.state.news || [];
    var cats = ['all'];
    all.forEach(function (n) {
      if (n.category && cats.indexOf(n.category) === -1) cats.push(n.category);
    });
    if (cats.indexOf(AppState.newsCategory) === -1) AppState.newsCategory = 'all';

    var list = AppState.newsCategory === 'all'
      ? all
      : all.filter(function (n) { return n.category === AppState.newsCategory; });

    var featured = list.find(function (n) { return n.featured; }) || (list.length > 0 ? list[0] : null);
    var rest = featured ? list.filter(function (n) { return n.id !== featured.id; }) : [];

    var html = ''
      + '<section class="page-section">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('newsEyebrow')) + '</span>'
      + '        <h1 class="section-title">' + esc(t('newsTitle')) + '</h1>'
      + '        <p class="section-subtitle">' + esc(t('newsSub')) + '</p>'
      + '      </div>'
      + (isAdmin() ? '<button class="btn-plus" data-action="add-news">' + esc(t('addNewsBtn')) + '</button>' : '')
      + '    </div>';

    if (cats.length > 1) {
      html += '<div class="toolbar"><div class="filter-pills">'
        + cats.map(function (c) {
            return '<button class="filter-pill ' + (AppState.newsCategory === c ? 'active' : '') + '" data-ncat="' + esc(c) + '">' + esc(c === 'all' ? t('filterAll') : c) + '</button>';
          }).join('')
        + '</div></div>';
    }

    if (list.length === 0) {
      html += ''
        + '    <div class="empty-state">'
        + '      <div class="empty-icon">📰</div>'
        + '      <div class="empty-title">' + esc(t('emptyNewsTitle')) + '</div>'
        + '      <p class="empty-desc">' + esc(isAdmin() ? t('emptyNewsAdmin') : t('emptyNewsDesc')) + '</p>'
        + (isAdmin() ? '<button class="btn-plus" data-action="add-news">' + esc(t('addNewsBtn')) + '</button>' : '')
        + '    </div>';
    } else {
      if (featured) html += renderNewsCard(featured, true);
      if (rest.length > 0) {
        html += '<div class="grid-news">' + rest.map(function (n) { return renderNewsCard(n, false); }).join('') + '</div>';
      }
    }

    html += '  </div></section>';
    return html;
  }

  function renderShowInfoView() {
    var blocks = window.USB_DB.state.showBlocks || [];
    var sectionsOrder = ['schedule', 'venue', 'voting', 'faq'];

    var html = ''
      + '<section class="page-section">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('showInfoEyebrow')) + '</span>'
      + '        <h1 class="section-title">' + esc(t('showInfoTitle')) + '</h1>'
      + '        <p class="section-subtitle">' + esc(t('showInfoSub')) + '</p>'
      + '      </div>'
      + (isAdmin() ? '<button class="btn-plus" data-action="add-show">' + esc(t('addShowBlockBtn')) + '</button>' : '')
      + '    </div>';

    if (blocks.length === 0) {
      html += ''
        + '    <div class="empty-state">'
        + '      <div class="empty-icon">✨</div>'
        + '      <div class="empty-title">' + esc(t('emptyShowTitle')) + '</div>'
        + '      <p class="empty-desc">' + esc(isAdmin() ? t('emptyShowAdmin') : t('emptyShowDesc')) + '</p>'
        + (isAdmin() ? '<button class="btn-plus" data-action="add-show">' + esc(t('addShowBlockBtn')) + '</button>' : '')
        + '    </div>';
    } else {
      sectionsOrder.forEach(function (secKey) {
        var group = blocks.filter(function (b) { return b.section === secKey; });
        if (group.length === 0) return;
        html += ''
          + '<div style="margin-bottom:40px;">'
          + '  <h2 class="section-title" style="font-size:1.55rem;margin-bottom:18px;">' + esc(getShowSectionLabel(secKey)) + '</h2>'
          + '  <div class="grid-show">'
          + group.map(function (b) {
              return ''
                + '<article class="card">'
                + (isAdmin()
                    ? '<div class="admin-card-actions">'
                      + '  <button class="admin-mini-btn" title="Edit" data-edit-show="' + esc(b.id) + '">✎</button>'
                      + '  <button class="admin-mini-btn danger" title="Delete" data-del-show="' + esc(b.id) + '">✕</button>'
                      + '</div>'
                    : '')
                + '  <div class="card-body" style="' + (isAdmin() ? 'padding-top:52px;' : '') + '">'
                + (b.badge ? '<div class="card-meta-row"><span class="stage-tag">' + esc(b.badge) + '</span></div>' : '')
                + '    <h3 class="card-title">' + esc(b.title) + '</h3>'
                + (b.subtitle ? '<div class="card-sub">' + esc(b.subtitle) + '</div>' : '')
                + (b.content ? '<p class="card-text">' + esc(b.content) + '</p>' : '')
                + '  </div>'
                + '</article>';
            }).join('')
          + '  </div>'
          + '</div>';
      });
    }

    html += '  </div></section>';
    return html;
  }

  /* ========================================================================
     Render: VOTING VIEW (Jury 12,10,8,7,6,4,2,1 + Televote 8 votes/3 countries)
     ======================================================================== */
  function renderVotingView() {
    syncDraftsForCurrentUser();
    var vCfg = window.USB_DB.state.settings.voting || { juryOpen: true, televoteOpen: true, showResultsPublic: true, activeStage: 'all' };
    var eligible = getEligibleParticipants();
    var eligibleMap = {};
    eligible.forEach(function (p) { eligibleMap[p.id] = p; });

    // Clean stale IDs in drafts
    AppState.juryDraft = AppState.juryDraft.map(function (id) { return (id && eligibleMap[id]) ? id : null; });
    Object.keys(AppState.teleDraft).forEach(function (id) {
      if (!eligibleMap[id] || AppState.teleDraft[id] <= 0) delete AppState.teleDraft[id];
    });

    var html = ''
      + '<section class="page-section">'
      + '  <div class="container">'
      + '    <div class="section-header">'
      + '      <div>'
      + '        <span class="section-eyebrow">' + esc(t('votingEyebrow')) + '</span>'
      + '        <h1 class="section-title">' + esc(t('votingTitle')) + '</h1>'
      + '        <p class="section-subtitle">' + esc(t('votingSub')) + '</p>'
      + '      </div>'
      + '      <span class="stage-tag">' + esc(t('voteStageLabel')) + ': ' + esc(getStageLabel(vCfg.activeStage)) + '</span>'
      + '    </div>';

    // Admin Voting Controls Bar
    if (isAdmin()) {
      html += ''
        + '<div class="vote-admin-panel">'
        + '  <div style="font-weight:800;font-size:0.95rem;">★ ' + esc(t('voteAdminTitle')) + '</div>'
        + '  <div class="vote-admin-controls">'
        + '    <button class="pill-cta sm ' + (vCfg.juryOpen ? '' : 'ghost-pill') + '" data-vadmin="toggle-jury">' + esc(vCfg.juryOpen ? t('voteOpenJury') : t('voteClosedJury')) + '</button>'
        + '    <button class="pill-cta sm ' + (vCfg.televoteOpen ? '' : 'ghost-pill') + '" data-vadmin="toggle-tele">' + esc(vCfg.televoteOpen ? t('voteOpenTele') : t('voteClosedTele')) + '</button>'
        + '    <button class="pill-cta sm ' + (vCfg.showResultsPublic ? '' : 'ghost-pill') + '" data-vadmin="toggle-results">' + esc(vCfg.showResultsPublic ? t('votePublicRes') : t('voteHiddenRes')) + '</button>'
        + '    <select id="voteStageSelect" class="form-select" style="width:auto;padding:7px 12px;font-size:0.82rem;">'
        + '      <option value="all" ' + (vCfg.activeStage === 'all' ? 'selected' : '') + '>' + esc(t('filterAll')) + '</option>'
        + '      <option value="sf1" ' + (vCfg.activeStage === 'sf1' ? 'selected' : '') + '>' + esc(t('filterSf1')) + '</option>'
        + '      <option value="sf2" ' + (vCfg.activeStage === 'sf2' ? 'selected' : '') + '>' + esc(t('filterSf2')) + '</option>'
        + '      <option value="final" ' + (vCfg.activeStage === 'final' ? 'selected' : '') + '>' + esc(t('filterFinal')) + '</option>'
        + '    </select>'
        + '    <button class="pill-cta sm danger-pill" data-vadmin="reset-votes">' + esc(t('voteResetBtn')) + '</button>'
        + '  </div>'
        + '</div>';
    }

    // Tabs
    html += ''
      + '<div class="toolbar">'
      + '  <div class="filter-pills">'
      + '    <button class="filter-pill ' + (AppState.votingTab === 'jury' ? 'active' : '') + '" data-vtab="jury">🏆 ' + esc(t('tabJury')) + '</button>'
      + '    <button class="filter-pill ' + (AppState.votingTab === 'televote' ? 'active' : '') + '" data-vtab="televote">⚡ ' + esc(t('tabTelevote')) + '</button>'
      + '    <button class="filter-pill ' + (AppState.votingTab === 'results' ? 'active' : '') + '" data-vtab="results">📊 ' + esc(t('tabResults')) + '</button>'
      + '  </div>'
      + '</div>';

    if (AppState.votingTab === 'results') {
      html += renderVotingResultsTab(eligible, vCfg);
    } else if (eligible.length === 0) {
      html += ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">🎤</div>'
        + '  <div class="empty-title">' + esc(t('voteNoEntriesTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('voteNoEntriesDesc')) + '</p>'
        + (isAdmin() ? '<button class="btn-plus" data-action="add-participant">' + esc(t('addParticipantBtn')) + '</button>' : '')
        + '</div>';
    } else if (!AppState.user) {
      html += ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">✈</div>'
        + '  <div class="empty-title">' + esc(t('voteNeedLoginTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('voteNeedLoginDesc')) + '</p>'
        + '  <button class="pill-cta" data-action="open-auth">' + esc(t('navJoinUsbfan')) + '</button>'
        + '</div>';
    } else if (AppState.votingTab === 'jury') {
      html += renderJuryTab(eligible, eligibleMap, vCfg);
    } else {
      html += renderTelevoteTab(eligible, vCfg);
    }

    html += '  </div></section>';
    return html;
  }

  function renderJuryTab(eligible, eligibleMap, vCfg) {
    if (!vCfg.juryOpen && !isAdmin()) {
      return ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">🔒</div>'
        + '  <div class="empty-title">' + esc(t('voteClosedTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('voteClosedDesc')) + '</p>'
        + '</div>';
    }

    var requiredSlots = Math.min(JURY_POINTS.length, eligible.length);
    var filledCount = AppState.juryDraft.slice(0, requiredSlots).filter(Boolean).length;
    var uKey = getUserKey();
    var hasSubmitted = !!(uKey && window.USB_DB.state.votes.jury[uKey]);
    var ready = filledCount === requiredSlots && requiredSlots > 0;

    // Map participantId -> assigned slot index
    var assignedMap = {};
    AppState.juryDraft.forEach(function (pid, idx) {
      if (pid) assignedMap[pid] = idx;
    });

    var html = ''
      + '<div class="vote-banner-bar">'
      + '  <div class="vote-stats-group">'
      + '    <span class="stat-chip ' + (ready ? 'ready' : '') + '">' + esc(t('juryAssignedCount')) + ': ' + filledCount + ' / ' + requiredSlots + '</span>'
      + (hasSubmitted ? '<span class="stage-tag">✓ ' + esc(t('jurySubmittedBadge')) + '</span>' : '')
      + '  </div>'
      + '  <div class="header-actions">'
      + '    <button class="pill-cta ghost-pill sm" data-jury-action="clear">' + esc(t('juryClearBtn')) + '</button>'
      + '    <button class="pill-cta sm" data-jury-action="submit" ' + (ready ? '' : 'disabled') + '>' + esc(hasSubmitted ? t('juryUpdateBtn') : t('jurySubmitBtn')) + '</button>'
      + '  </div>'
      + '</div>'
      + '<div class="jury-layout">';

    // Left column: Top 8 ranking slots (Drag & Drop + ▲ / ▼)
    html += ''
      + '  <div class="vote-panel-box">'
      + '    <h2 class="vote-panel-title">' + esc(t('juryTopTitle')) + '</h2>'
      + '    <p class="vote-panel-hint">' + esc(t('juryTopHint')) + '</p>'
      + '    <div class="jury-slots-list">';

    JURY_POINTS.forEach(function (pts, idx) {
      if (idx >= requiredSlots) return;
      var pid = AppState.juryDraft[idx];
      var p = pid ? eligibleMap[pid] : null;
      var badgeClass = pts === 12 ? 'pts-12' : (pts === 10 ? 'pts-10' : (pts === 8 ? 'pts-8' : ''));

      html += ''
        + '<div class="jury-slot ' + (p ? 'filled' : '') + '" data-jury-slot="' + idx + '" ' + (p ? 'draggable="true" data-drag-type="slot" data-drag-idx="' + idx + '"' : '') + '>'
        + '  <div class="pts-badge ' + badgeClass + '">' + pts + '</div>'
        + '  <div class="slot-info">'
        + (p
            ? '  <div class="slot-country">' + esc((p.flag ? p.flag + ' ' : '') + p.country) + ' — ' + esc(p.artist) + '</div>'
              + '<div class="slot-song">«' + esc(p.song) + '»</div>'
            : '  <div class="slot-placeholder">' + esc(t('jurySlotEmpty')) + '</div>')
        + '  </div>'
        + (p
            ? '<div class="slot-controls">'
              + '  <button class="slot-ctrl-btn" title="Move Up" data-jury-up="' + idx + '" ' + (idx === 0 ? 'disabled' : '') + '>▲</button>'
              + '  <button class="slot-ctrl-btn" title="Move Down" data-jury-down="' + idx + '" ' + (idx === requiredSlots - 1 ? 'disabled' : '') + '>▼</button>'
              + '  <button class="slot-ctrl-btn" title="Remove" data-jury-remove="' + idx + '">✕</button>'
              + '</div>'
            : '')
        + '</div>';
    });

    html += '    </div></div>';

    // Right column: Country list with direct point-picker buttons + draggable
    html += ''
      + '  <div class="vote-panel-box">'
      + '    <h2 class="vote-panel-title">' + esc(t('juryPoolTitle')) + '</h2>'
      + '    <p class="vote-panel-hint">' + esc(t('juryPoolHint')) + '</p>'
      + '    <div class="pool-list">';

    eligible.forEach(function (p) {
      var curSlot = assignedMap[p.id];
      var isAssigned = curSlot !== undefined;

      html += ''
        + '<div class="pool-item ' + (isAssigned ? 'assigned' : '') + '">'
        + '  <div class="pool-item-top" draggable="true" data-drag-type="pool" data-drag-pid="' + esc(p.id) + '" data-jury-quick="' + esc(p.id) + '">'
        + '    <div class="slot-info">'
        + '      <div class="slot-country">' + esc((p.flag ? p.flag + ' ' : '') + p.country) + ' — ' + esc(p.artist) + '</div>'
        + '      <div class="slot-song">«' + esc(p.song) + '»</div>'
        + '    </div>'
        + (isAssigned ? '<span class="stage-tag">' + JURY_POINTS[curSlot] + ' pts</span>' : '<span style="color:var(--text-muted);font-size:0.8rem;">⋮⋮</span>')
        + '  </div>'
        + '  <div class="pool-pts-row">'
        + JURY_POINTS.slice(0, requiredSlots).map(function (pts, sIdx) {
            var active = curSlot === sIdx;
            return '<button type="button" class="pt-pick-btn ' + (active ? 'active' : '') + '" data-jury-assign="' + esc(p.id) + '" data-slot-idx="' + sIdx + '">' + pts + '</button>';
          }).join('')
        + '  </div>'
        + '</div>';
    });

    html += '    </div></div></div>';
    return html;
  }

  function renderTelevoteTab(eligible, vCfg) {
    if (!vCfg.televoteOpen && !isAdmin()) {
      return ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">🔒</div>'
        + '  <div class="empty-title">' + esc(t('voteClosedTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('voteClosedDesc')) + '</p>'
        + '</div>';
    }

    var reqCountries = Math.min(TELE_COUNTRIES, eligible.length);
    var totalVotes = 0;
    var chosenCountries = 0;
    Object.keys(AppState.teleDraft).forEach(function (pid) {
      var val = Number(AppState.teleDraft[pid]) || 0;
      if (val > 0) {
        totalVotes += val;
        chosenCountries += 1;
      }
    });

    var ready = (totalVotes === TELE_MAX) && (chosenCountries === reqCountries);
    var uKey = getUserKey();
    var hasSubmitted = !!(uKey && window.USB_DB.state.votes.televote[uKey]);

    var html = ''
      + '<div class="vote-banner-bar">'
      + '  <div>'
      + '    <div style="font-weight:700;margin-bottom:8px;">' + esc(t('teleBannerHint')) + '</div>'
      + '    <div class="vote-stats-group">'
      + '      <span class="stat-chip ' + (totalVotes === TELE_MAX ? 'ready' : '') + '">' + esc(t('teleVotesUsed')) + ': ' + totalVotes + ' / ' + TELE_MAX + '</span>'
      + '      <span class="stat-chip ' + (chosenCountries === reqCountries ? 'ready' : '') + '">' + esc(t('teleCountriesUsed')) + ': ' + chosenCountries + ' / ' + reqCountries + '</span>'
      + (hasSubmitted ? '<span class="stage-tag">✓ ' + esc(t('teleSubmittedBadge')) + '</span>' : '')
      + '    </div>'
      + '  </div>'
      + '  <div class="header-actions">'
      + '    <button class="pill-cta ghost-pill sm" data-tele-action="clear">' + esc(t('juryClearBtn')) + '</button>'
      + '    <button class="pill-cta sm" data-tele-action="submit" ' + (ready ? '' : 'disabled') + '>' + esc(hasSubmitted ? t('teleUpdateBtn') : t('teleSubmitBtn')) + '</button>'
      + '  </div>'
      + '</div>'
      + '<div class="televote-grid">';

    eligible.forEach(function (p) {
      var count = Number(AppState.teleDraft[p.id]) || 0;
      var canInc = (totalVotes < TELE_MAX) && (count > 0 || chosenCountries < reqCountries);
      var canDec = count > 0;

      html += ''
        + '<div class="televote-card ' + (count > 0 ? 'selected' : '') + '">'
        + '  <div class="slot-info">'
        + '    <div class="slot-country">' + esc((p.flag ? p.flag + ' ' : '') + p.country) + '</div>'
        + '    <div class="slot-song">' + esc(p.artist) + ' — «' + esc(p.song) + '»</div>'
        + '  </div>'
        + '  <div class="stepper">'
        + '    <button type="button" class="step-btn" data-tele-dec="' + esc(p.id) + '" ' + (canDec ? '' : 'disabled') + '>−</button>'
        + '    <span class="step-val">' + count + '</span>'
        + '    <button type="button" class="step-btn" data-tele-inc="' + esc(p.id) + '" ' + (canInc ? '' : 'disabled') + '>+</button>'
        + '  </div>'
        + '</div>';
    });

    html += '</div>';
    return html;
  }

  function renderVotingResultsTab(eligible, vCfg) {
    if (!vCfg.showResultsPublic && !isAdmin()) {
      return ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">🔒</div>'
        + '  <div class="empty-title">' + esc(t('resultsHiddenTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('resultsHiddenDesc')) + '</p>'
        + '</div>';
    }

    if (eligible.length === 0) {
      return ''
        + '<div class="empty-state">'
        + '  <div class="empty-icon">📊</div>'
        + '  <div class="empty-title">' + esc(t('voteNoEntriesTitle')) + '</div>'
        + '  <p class="empty-desc">' + esc(t('voteNoEntriesDesc')) + '</p>'
        + '</div>';
    }

    var juryBallots = Object.values(window.USB_DB.state.votes.jury || {});
    var teleBallots = Object.values(window.USB_DB.state.votes.televote || {});

    var rows = eligible.map(function (p) {
      var juryTotal = 0;
      juryBallots.forEach(function (b) {
        if (b.points && b.points[p.id]) juryTotal += Number(b.points[p.id]) || 0;
      });
      var teleTotal = 0;
      teleBallots.forEach(function (b) {
        if (b.allocations && b.allocations[p.id]) teleTotal += Number(b.allocations[p.id]) || 0;
      });
      return {
        p: p,
        jury: juryTotal,
        tele: teleTotal,
        total: juryTotal + teleTotal
      };
    });

    rows.sort(function (a, b) {
      if (b.total !== a.total) return b.total - a.total;
      if (b.tele !== a.tele) return b.tele - a.tele;
      return b.jury - a.jury;
    });

    var html = ''
      + '<div class="vote-banner-bar">'
      + '  <div class="vote-stats-group">'
      + '    <span class="stat-chip">🏆 ' + esc(t('ballotsCountJury')) + ': ' + juryBallots.length + '</span>'
      + '    <span class="stat-chip">⚡ ' + esc(t('ballotsCountTele')) + ': ' + teleBallots.length + '</span>'
      + '  </div>'
      + '</div>'
      + '<div class="scoreboard-wrap">'
      + '  <table class="scoreboard-table">'
      + '    <thead><tr>'
      + '      <th>' + esc(t('colRank')) + '</th>'
      + '      <th>' + esc(t('colEntry')) + '</th>'
      + '      <th>' + esc(t('colJury')) + '</th>'
      + '      <th>' + esc(t('colTele')) + '</th>'
      + '      <th>' + esc(t('colTotal')) + '</th>'
      + '    </tr></thead>'
      + '    <tbody>'
      + rows.map(function (r, idx) {
          var rk = idx + 1;
          var rkClass = rk === 1 ? 'rank-1' : (rk === 2 ? 'rank-2' : (rk === 3 ? 'rank-3' : ''));
          return ''
            + '<tr>'
            + '  <td><span class="rank-num ' + rkClass + '">' + rk + '</span></td>'
            + '  <td><div class="slot-country">' + esc((r.p.flag ? r.p.flag + ' ' : '') + r.p.country) + ' — ' + esc(r.p.artist) + '</div><div class="slot-song">«' + esc(r.p.song) + '»</div></td>'
            + '  <td><strong>' + r.jury + '</strong></td>'
            + '  <td><strong>' + r.tele + '</strong></td>'
            + '  <td class="total-score-cell">' + r.total + '</td>'
            + '</tr>';
        }).join('')
      + '    </tbody>'
      + '  </table>'
      + '</div>';

    if (isAdmin() && (juryBallots.length > 0 || teleBallots.length > 0)) {
      var pMap = {};
      eligible.forEach(function (p) { pMap[p.id] = p; });
      html += '<div class="vote-panel-box" style="margin-top:24px;"><h3 class="vote-panel-title">★ ' + esc(t('adminBallotsTitle')) + '</h3>';
      juryBallots.forEach(function (b) {
        var summary = Object.keys(b.points || {})
          .sort(function (a, c) { return b.points[c] - b.points[a]; })
          .map(function (pid) { return (pMap[pid] ? pMap[pid].country : pid) + ': ' + b.points[pid]; })
          .join(', ');
        html += '<div style="padding:8px 0;border-bottom:1px solid var(--border-subtle);font-size:0.86rem;"><strong>🏆 ' + esc(b.displayName || b.username) + '</strong>: ' + esc(summary) + '</div>';
      });
      teleBallots.forEach(function (b) {
        var summary = Object.keys(b.allocations || {})
          .map(function (pid) { return (pMap[pid] ? pMap[pid].country : pid) + ': ' + b.allocations[pid]; })
          .join(', ');
        html += '<div style="padding:8px 0;border-bottom:1px solid var(--border-subtle);font-size:0.86rem;"><strong>⚡ ' + esc(b.displayName || b.username) + '</strong>: ' + esc(summary) + '</div>';
      });
      html += '</div>';
    }

    return html;
  }

  /* ========================================================================
     Jury Drag & Drop Binding
     ======================================================================== */
  function bindVotingInteractions() {
    var stageSel = document.getElementById('voteStageSelect');
    if (stageSel) {
      stageSel.onchange = async function (e) {
        await window.USB_DB.saveVotingConfig({ activeStage: e.target.value });
        renderMain();
      };
    }

    var draggables = document.querySelectorAll('[draggable="true"]');
    draggables.forEach(function (el) {
      el.addEventListener('dragstart', function (e) {
        AppState.dragPayload = {
          type: el.getAttribute('data-drag-type'),
          idx: el.getAttribute('data-drag-idx') !== null ? Number(el.getAttribute('data-drag-idx')) : null,
          pid: el.getAttribute('data-drag-pid') || null
        };
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          try { e.dataTransfer.setData('text/plain', 'usbvision-drag'); } catch (err) {}
        }
      });
    });

    var slots = document.querySelectorAll('[data-jury-slot]');
    slots.forEach(function (slotEl) {
      slotEl.addEventListener('dragover', function (e) {
        e.preventDefault();
        slotEl.classList.add('drag-over');
      });
      slotEl.addEventListener('dragleave', function () {
        slotEl.classList.remove('drag-over');
      });
      slotEl.addEventListener('drop', function (e) {
        e.preventDefault();
        slotEl.classList.remove('drag-over');
        if (!AppState.dragPayload) return;
        var targetIdx = Number(slotEl.getAttribute('data-jury-slot'));
        if (AppState.dragPayload.type === 'slot' && AppState.dragPayload.idx !== null) {
          var fromIdx = AppState.dragPayload.idx;
          if (fromIdx !== targetIdx) {
            var tmp = AppState.juryDraft[targetIdx];
            AppState.juryDraft[targetIdx] = AppState.juryDraft[fromIdx];
            AppState.juryDraft[fromIdx] = tmp;
            renderMain();
          }
        } else if (AppState.dragPayload.type === 'pool' && AppState.dragPayload.pid) {
          assignJurySlot(AppState.dragPayload.pid, targetIdx);
          renderMain();
        }
        AppState.dragPayload = null;
      });
    });
  }

  function assignJurySlot(pid, targetIdx) {
    var existingIdx = AppState.juryDraft.indexOf(pid);
    if (existingIdx === targetIdx) {
      AppState.juryDraft[targetIdx] = null;
      return;
    }
    var displaced = AppState.juryDraft[targetIdx];
    if (existingIdx !== -1) {
      AppState.juryDraft[existingIdx] = displaced;
    }
    AppState.juryDraft[targetIdx] = pid;
  }

  function renderMain() {
    var container = document.getElementById('appMain');
    if (!container) return;
    var html = '';
    if (AppState.route === 'participants') html = renderParticipantsView();
    else if (AppState.route === 'news') html = renderNewsView();
    else if (AppState.route === 'show-info') html = renderShowInfoView();
    else if (AppState.route === 'voting') html = renderVotingView();
    else html = renderHomeView();

    container.innerHTML = '<div class="view-panel">' + html + '</div>';

    if (AppState.route === 'voting') {
      bindVotingInteractions();
    }

    var searchEl = document.getElementById('participantSearchInput');
    if (searchEl) {
      searchEl.addEventListener('input', function (e) {
        AppState.participantSearch = e.target.value;
        var pos = e.target.selectionStart;
        renderMain();
        var re = document.getElementById('participantSearchInput');
        if (re) {
          re.focus();
          try { re.setSelectionRange(pos, pos); } catch (err) {}
        }
      });
    }
  }

  function renderAll() {
    applyBodyModes();
    renderHeader();
    renderMain();
    renderFooter();
    renderAdminFab();
  }

  /* ========================================================================
     Modals System (USBFAN + Real Telegram Login Widget + Admin CMS)
     ======================================================================== */
  function openModal(title, bodyHtml, isWide) {
    var backdrop = document.getElementById('modalBackdrop');
    var card = document.getElementById('modalCard');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    card.classList.toggle('wide', !!isWide);
    backdrop.classList.add('open');
  }

  function closeModal() {
    stopTelegramPolling();
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  var tgPollTimer = null;

  function stopTelegramPolling() {
    if (tgPollTimer) {
      clearInterval(tgPollTimer);
      tgPollTimer = null;
    }
  }

  function makeLocalSixDigitCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async function initTelegramBotLogin(containerId) {
    stopTelegramPolling();
    var box = document.getElementById(containerId);
    if (!box) return;
    var botUser = getTelegramBotUsername();

    var code = makeLocalSixDigitCode();
    var deepLink = botUser ? ('https://t.me/' + botUser + '?start=' + code) : '';
    var hasServerApi = false;

    if (window.location && window.location.protocol.indexOf('http') === 0) {
      try {
        var res = await fetch('/api/telegram-login', { method: 'POST' });
        if (res.ok) {
          var data = await res.json();
          if (data && data.ok && data.code) {
            code = data.code;
            botUser = data.botUsername || botUser;
            deepLink = data.deepLink || (botUser ? ('https://t.me/' + botUser + '?start=' + code) : '');
            hasServerApi = true;
          }
        }
      } catch (e) {}
    }

    var formatted = code.slice(0, 3) + ' ' + code.slice(3);
    box.innerHTML = ''
      + '<div style="font-size:0.9rem;font-weight:700;color:#bae6fd;">✈ ' + esc(t('tgBotTitle')) + '</div>'
      + '<div style="font-size:0.8rem;color:var(--text-secondary);">' + esc(t('tgBotHint')) + '</div>'
      + '<div class="tg-code-display" id="tgCodeValue">' + esc(formatted) + '</div>'
      + '<div class="tg-btn-row">'
      + (deepLink
          ? '<a class="tg-open-btn" href="' + esc(deepLink) + '" target="_blank" rel="noopener noreferrer">' + esc(t('tgOpenBotBtn')) + '</a>'
          : '')
      + '  <button type="button" class="pill-cta ghost-pill sm" id="tgCopyCodeBtn">' + esc(t('tgCopyCodeBtn')) + '</button>'
      + '  <button type="button" class="pill-cta ghost-pill sm" id="tgNewCodeBtn">↻ ' + esc(t('tgNewCodeBtn')) + '</button>'
      + '</div>'
      + '<div class="tg-status-line" id="tgStatusLine">' + esc(hasServerApi ? t('tgWaitingStatus') : t('tgNeedDbNote')) + '</div>';

    var copyBtn = document.getElementById('tgCopyCodeBtn');
    if (copyBtn) {
      copyBtn.onclick = function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).catch(function () {});
        }
        showToast(t('tgCodeCopied'));
      };
    }

    var newBtn = document.getElementById('tgNewCodeBtn');
    if (newBtn) {
      newBtn.onclick = function () {
        initTelegramBotLogin(containerId);
      };
    }

    if (hasServerApi) {
      tgPollTimer = setInterval(async function () {
        var backdrop = document.getElementById('modalBackdrop');
        if (!backdrop || !backdrop.classList.contains('open')) {
          stopTelegramPolling();
          return;
        }
        try {
          var pollRes = await fetch('/api/telegram-login?code=' + encodeURIComponent(code), { cache: 'no-store' });
          if (!pollRes.ok) return;
          var pollData = await pollRes.json();
          if (!pollData || !pollData.ok) return;

          if (pollData.status === 'expired') {
            stopTelegramPolling();
            var stEl = document.getElementById('tgStatusLine');
            if (stEl) stEl.textContent = t('tgCodeExpired');
            return;
          }

          if (pollData.status === 'verified' && pollData.user) {
            stopTelegramPolling();
            var u = pollData.user;
            var uKey = u.key || u.username.toLowerCase();
            window.USB_DB.state.users[uKey] = u;
            window.USB_DB.setSession(uKey);
            AppState.user = u;
            AppState.draftLoadedForKey = null;
            syncDraftsForCurrentUser();
            closeModal();
            renderAll();
            showToast(t('toastWelcome') + (u.displayName || u.username) + '!');
          }
        } catch (e) {}
      }, 2000);
    }
  }

  function openAuthModal(initialTab) {
    if (AppState.user) {
      var favCount = (AppState.user.favorites || []).length;
      var html = ''
        + '<div style="display:flex;flex-direction:column;gap:14px;">'
        + '  <div style="padding:16px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid var(--border-subtle);display:flex;align-items:center;gap:14px;">'
        + (AppState.user.photoUrl ? '<img src="' + esc(AppState.user.photoUrl) + '" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;">' : '')
        + '    <div>'
        + '      <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.08em;">' + esc(AppState.user.authProvider === 'telegram' ? t('tgConnectedBadge') : 'USBFAN') + '</div>'
        + '      <div style="font-size:1.3rem;font-weight:800;margin-top:2px;">' + esc(AppState.user.displayName || AppState.user.username) + (isAdmin() ? ' <span class="stage-tag" style="margin-left:8px;">ADMIN</span>' : '') + '</div>'
        + '      <div style="font-size:0.88rem;color:var(--text-secondary);margin-top:4px;">@' + esc(AppState.user.username) + ' · ♥ ' + favCount + '</div>'
        + '    </div>'
        + '  </div>'
        + '  <div class="form-actions" style="justify-content:space-between;">'
        + (isAdmin() ? '<button class="btn-plus" data-action="open-settings">⚙ ' + esc(t('navAdminSettings')) + '</button>' : '<span></span>')
        + '    <button class="pill-cta ghost-pill" data-action="logout">' + esc(t('navLogout')) + '</button>'
        + '  </div>'
        + '</div>';
      openModal(t('navAccount'), html, false);
      return;
    }

    var mode = initialTab === 'register' ? 'register' : 'login';
    var botUser = getTelegramBotUsername();

    var tgSection = '<div class="tg-widget-box" id="tgBotMount"></div>';

    var formHtml = ''
      + tgSection
      + '<div class="divider-or">' + esc(t('orWithPassword')) + '</div>'
      + '<div class="auth-tabs">'
      + '  <button type="button" class="auth-tab ' + (mode === 'login' ? 'active' : '') + '" id="tabLogin">' + esc(t('authLoginTab')) + '</button>'
      + '  <button type="button" class="auth-tab ' + (mode === 'register' ? 'active' : '') + '" id="tabRegister">' + esc(t('authRegisterTab')) + '</button>'
      + '</div>'
      + '<div id="authError" class="form-error" style="display:none;"></div>'
      + '<form id="authForm" data-mode="' + mode + '">'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('labelUsername')) + '</label>'
      + '    <input class="form-input" id="authUsername" autocomplete="username" required>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('labelPassword')) + '</label>'
      + '    <input class="form-input" id="authPassword" type="password" autocomplete="current-password" required>'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="pill-cta" id="authSubmitBtn">' + esc(mode === 'login' ? t('btnSignIn') : t('btnRegister')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(t('authTitle'), formHtml, false);
    initTelegramBotLogin('tgBotMount');

    document.getElementById('tabLogin').onclick = function () { openAuthModal('login'); };
    document.getElementById('tabRegister').onclick = function () { openAuthModal('register'); };
    document.getElementById('authForm').onsubmit = async function (e) {
      e.preventDefault();
      var currentMode = e.target.getAttribute('data-mode');
      var u = document.getElementById('authUsername').value.trim();
      var p = document.getElementById('authPassword').value;
      var errEl = document.getElementById('authError');

      function showErr(k) {
        errEl.textContent = t(k);
        errEl.style.display = 'block';
      }

      if (!u || !p) return showErr('errFillFields');
      if (currentMode === 'register') {
        if (u.length < 3) return showErr('errShortUsername');
        if (p.length < 4) return showErr('errShortPass');
        var reg = await window.USB_DB.registerUser(u, p);
        if (!reg.ok) return showErr(reg.errorKey);
        AppState.user = reg.user;
      } else {
        var res = await window.USB_DB.authenticate(u, p);
        if (!res.ok) return showErr(res.errorKey);
        AppState.user = res.user;
      }
      AppState.draftLoadedForKey = null;
      syncDraftsForCurrentUser();
      closeModal();
      renderAll();
      showToast(t('toastWelcome') + (AppState.user.displayName || AppState.user.username) + '!');
    };
  }

  function openHeroModal() {
    if (!isAdmin()) return;
    var hero = window.USB_DB.state.settings.hero || {};
    var tempImage = hero.image || '';

    var html = ''
      + '<form id="heroForm">'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldHeroTitle')) + '</label>'
      + '    <input class="form-input" id="heroTitleIn" value="' + esc(hero.title || '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldHeroSubtitle')) + '</label>'
      + '    <textarea class="form-textarea" id="heroSubIn">' + esc(hero.subtitle || '') + '</textarea>'
      + '  </div>'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldHeroCta')) + '</label>'
      + '      <input class="form-input" id="heroCtaIn" value="' + esc(hero.ctaText || '') + '">'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldHeroRoute')) + '</label>'
      + '      <select class="form-select" id="heroRouteIn">'
      + '        <option value="voting" ' + (!hero.ctaRoute || hero.ctaRoute === 'voting' ? 'selected' : '') + '>' + esc(t('navVoting')) + '</option>'
      + '        <option value="participants" ' + (hero.ctaRoute === 'participants' ? 'selected' : '') + '>' + esc(t('navParticipants')) + '</option>'
      + '        <option value="news" ' + (hero.ctaRoute === 'news' ? 'selected' : '') + '>' + esc(t('navNews')) + '</option>'
      + '        <option value="show-info" ' + (hero.ctaRoute === 'show-info' ? 'selected' : '') + '>' + esc(t('navShowInfo')) + '</option>'
      + '      </select>'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoUrl')) + '</label>'
      + '    <input class="form-input" id="heroImgUrl" value="' + esc(hero.image && hero.image.indexOf('data:') !== 0 ? hero.image : '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoFile')) + '</label>'
      + '    <input class="form-input" type="file" id="heroImgFile" accept="image/*">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldHeroCredit')) + '</label>'
      + '    <input class="form-input" id="heroCreditIn" value="' + esc(hero.photoCredit || '') + '">'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="btn-plus">' + esc(t('btnSave')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(t('modalHeroEdit'), html, false);

    document.getElementById('heroImgFile').onchange = function (e) {
      readImageFile(e.target.files[0], 1440, false, function (dataUrl) {
        tempImage = dataUrl;
        showToast('✓');
      });
    };

    document.getElementById('heroForm').onsubmit = async function (e) {
      e.preventDefault();
      var urlVal = document.getElementById('heroImgUrl').value.trim();
      var nextHero = {
        title: document.getElementById('heroTitleIn').value.trim(),
        subtitle: document.getElementById('heroSubIn').value.trim(),
        ctaText: document.getElementById('heroCtaIn').value.trim(),
        ctaRoute: document.getElementById('heroRouteIn').value,
        image: urlVal || tempImage,
        photoCredit: document.getElementById('heroCreditIn').value.trim()
      };
      try {
        await window.USB_DB.saveSettings({ hero: nextHero });
        closeModal();
        renderAll();
        showToast(t('toastSaved'));
      } catch (err) {
        showToast(t('toastSaveError') + (err.message || err));
      }
    };
  }

  function openParticipantModal(existingId) {
    if (!isAdmin()) return;
    var p = existingId ? window.USB_DB.state.participants.find(function (x) { return x.id === existingId; }) : null;
    var tempImage = p ? (p.image || '') : '';

    var html = ''
      + '<form id="participantForm">'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldCountry')) + ' *</label>'
      + '      <input class="form-input" id="pCountry" value="' + esc(p ? p.country : '') + '" required>'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldFlag')) + '</label>'
      + '      <input class="form-input" id="pFlag" value="' + esc(p ? p.flag : '') + '" placeholder="🇧🇬">'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldArtist')) + ' *</label>'
      + '      <input class="form-input" id="pArtist" value="' + esc(p ? p.artist : '') + '" required>'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldSong')) + ' *</label>'
      + '      <input class="form-input" id="pSong" value="' + esc(p ? p.song : '') + '" required>'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldStage')) + '</label>'
      + '      <select class="form-select" id="pStage">'
      + '        <option value="sf1" ' + (!p || p.stage === 'sf1' ? 'selected' : '') + '>' + esc(t('filterSf1')) + '</option>'
      + '        <option value="sf2" ' + (p && p.stage === 'sf2' ? 'selected' : '') + '>' + esc(t('filterSf2')) + '</option>'
      + '        <option value="final" ' + (p && p.stage === 'final' ? 'selected' : '') + '>' + esc(t('filterFinal')) + '</option>'
      + '      </select>'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldYoutube')) + '</label>'
      + '      <input class="form-input" id="pYoutube" type="url" value="' + esc(p ? p.youtubeUrl : '') + '" placeholder="https://youtube.com/...">'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoUrl')) + '</label>'
      + '    <input class="form-input" id="pImgUrl" value="' + esc(p && p.image && p.image.indexOf('data:') !== 0 ? p.image : '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoFile')) + '</label>'
      + '    <input class="form-input" type="file" id="pImgFile" accept="image/*">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldBio')) + '</label>'
      + '    <textarea class="form-textarea" id="pBio">' + esc(p ? p.bio : '') + '</textarea>'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="btn-plus">' + esc(t('btnSave')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(p ? t('modalParticipantEdit') : t('modalParticipantNew'), html, false);

    document.getElementById('pImgFile').onchange = function (e) {
      readImageFile(e.target.files[0], 900, false, function (dataUrl) {
        tempImage = dataUrl;
        showToast('✓');
      });
    };

    document.getElementById('participantForm').onsubmit = async function (e) {
      e.preventDefault();
      var urlVal = document.getElementById('pImgUrl').value.trim();
      var item = {
        id: p ? p.id : uid('part'),
        country: document.getElementById('pCountry').value.trim(),
        flag: document.getElementById('pFlag').value.trim(),
        artist: document.getElementById('pArtist').value.trim(),
        song: document.getElementById('pSong').value.trim(),
        stage: document.getElementById('pStage').value,
        youtubeUrl: document.getElementById('pYoutube').value.trim(),
        image: urlVal || tempImage,
        bio: document.getElementById('pBio').value.trim(),
        createdAt: p ? p.createdAt : new Date().toISOString()
      };
      try {
        await window.USB_DB.upsertParticipant(item);
        closeModal();
        renderAll();
        showToast(t('toastSaved'));
      } catch (err) {
        showToast(t('toastSaveError') + (err.message || err));
      }
    };
  }

  function openNewsModal(existingId) {
    if (!isAdmin()) return;
    var n = existingId ? window.USB_DB.state.news.find(function (x) { return x.id === existingId; }) : null;
    var tempImage = n ? (n.image || '') : '';
    var todayStr = new Date().toLocaleDateString(AppState.lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

    var html = ''
      + '<form id="newsForm">'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldNewsTitle')) + ' *</label>'
      + '    <input class="form-input" id="nTitle" value="' + esc(n ? n.title : '') + '" required>'
      + '  </div>'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldCategory')) + '</label>'
      + '      <input class="form-input" id="nCategory" value="' + esc(n ? n.category : (AppState.lang === 'ru' ? 'Анонс' : 'Announcement')) + '">'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldDate')) + '</label>'
      + '      <input class="form-input" id="nDate" value="' + esc(n ? n.dateLabel : todayStr) + '">'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldExcerpt')) + '</label>'
      + '    <input class="form-input" id="nExcerpt" value="' + esc(n ? n.excerpt : '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldBody')) + '</label>'
      + '    <textarea class="form-textarea" id="nBody" style="min-height:130px;">' + esc(n ? n.body : '') + '</textarea>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoUrl')) + '</label>'
      + '    <input class="form-input" id="nImgUrl" value="' + esc(n && n.image && n.image.indexOf('data:') !== 0 ? n.image : '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldPhotoFile')) + '</label>'
      + '    <input class="form-input" type="file" id="nImgFile" accept="image/*">'
      + '  </div>'
      + '  <div class="form-group" style="display:flex;align-items:center;gap:10px;">'
      + '    <input type="checkbox" id="nFeatured" ' + (n && n.featured ? 'checked' : '') + ' style="width:18px;height:18px;">'
      + '    <label for="nFeatured" style="font-size:0.9rem;cursor:pointer;">' + esc(t('fieldFeatured')) + '</label>'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="btn-plus">' + esc(t('btnSave')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(n ? t('modalNewsEdit') : t('modalNewsNew'), html, false);

    document.getElementById('nImgFile').onchange = function (e) {
      readImageFile(e.target.files[0], 1100, false, function (dataUrl) {
        tempImage = dataUrl;
        showToast('✓');
      });
    };

    document.getElementById('newsForm').onsubmit = async function (e) {
      e.preventDefault();
      var urlVal = document.getElementById('nImgUrl').value.trim();
      var item = {
        id: n ? n.id : uid('news'),
        title: document.getElementById('nTitle').value.trim(),
        category: document.getElementById('nCategory').value.trim() || 'News',
        dateLabel: document.getElementById('nDate').value.trim(),
        excerpt: document.getElementById('nExcerpt').value.trim(),
        body: document.getElementById('nBody').value.trim(),
        image: urlVal || tempImage,
        featured: document.getElementById('nFeatured').checked,
        createdAt: n ? n.createdAt : new Date().toISOString()
      };
      try {
        await window.USB_DB.upsertNews(item);
        closeModal();
        renderAll();
        showToast(t('toastSaved'));
      } catch (err) {
        showToast(t('toastSaveError') + (err.message || err));
      }
    };
  }

  function openShowBlockModal(existingId) {
    if (!isAdmin()) return;
    var b = existingId ? window.USB_DB.state.showBlocks.find(function (x) { return x.id === existingId; }) : null;

    var html = ''
      + '<form id="showForm">'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldSection')) + '</label>'
      + '      <select class="form-select" id="sSection">'
      + '        <option value="schedule" ' + (!b || b.section === 'schedule' ? 'selected' : '') + '>' + esc(t('secSchedule')) + '</option>'
      + '        <option value="venue" ' + (b && b.section === 'venue' ? 'selected' : '') + '>' + esc(t('secVenue')) + '</option>'
      + '        <option value="voting" ' + (b && b.section === 'voting' ? 'selected' : '') + '>' + esc(t('secVoting')) + '</option>'
      + '        <option value="faq" ' + (b && b.section === 'faq' ? 'selected' : '') + '>' + esc(t('secFaq')) + '</option>'
      + '      </select>'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldBadge')) + '</label>'
      + '      <input class="form-input" id="sBadge" value="' + esc(b ? b.badge : '') + '">'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldBlockTitle')) + ' *</label>'
      + '    <input class="form-input" id="sTitle" value="' + esc(b ? b.title : '') + '" required>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldBlockSubtitle')) + '</label>'
      + '    <input class="form-input" id="sSubtitle" value="' + esc(b ? b.subtitle : '') + '">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldBlockContent')) + '</label>'
      + '    <textarea class="form-textarea" id="sContent" style="min-height:120px;">' + esc(b ? b.content : '') + '</textarea>'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="btn-plus">' + esc(t('btnSave')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(b ? t('modalShowEdit') : t('modalShowNew'), html, false);

    document.getElementById('showForm').onsubmit = async function (e) {
      e.preventDefault();
      var item = {
        id: b ? b.id : uid('show'),
        section: document.getElementById('sSection').value,
        badge: document.getElementById('sBadge').value.trim(),
        title: document.getElementById('sTitle').value.trim(),
        subtitle: document.getElementById('sSubtitle').value.trim(),
        content: document.getElementById('sContent').value.trim(),
        createdAt: b ? b.createdAt : new Date().toISOString()
      };
      try {
        await window.USB_DB.upsertShowBlock(item);
        closeModal();
        renderAll();
        showToast(t('toastSaved'));
      } catch (err) {
        showToast(t('toastSaveError') + (err.message || err));
      }
    };
  }

  function openSettingsModal() {
    if (!isAdmin()) return;
    var st = window.USB_DB.state.settings;
    var brand = st.brand || {};
    var socials = st.socials || {};
    var tempLogo = brand.logoDataUrl || '';

    var html = ''
      + '<form id="settingsForm">'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldEdition')) + '</label>'
      + '    <input class="form-input" id="setEdition" value="' + esc(brand.editionLabel || window.USB_CONFIG.DEFAULT_EDITION) + '" placeholder="Burgas 2027">'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldTgBot')) + '</label>'
      + '    <input class="form-input" id="setTgBot" value="' + esc(brand.telegramBotUsername || '') + '" placeholder="usbvision_bot">'
      + '    <div class="form-hint">' + esc(t('fieldTgBotHint')) + '</div>'
      + '  </div>'
      + '  <div class="form-row">'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldTelegramUrl')) + '</label>'
      + '      <input class="form-input" id="setTg" type="url" value="' + esc(socials.telegram || '') + '" placeholder="https://t.me/...">'
      + '    </div>'
      + '    <div class="form-group">'
      + '      <label class="form-label">' + esc(t('fieldYoutubeUrl')) + '</label>'
      + '      <input class="form-input" id="setYt" type="url" value="' + esc(socials.youtube || '') + '" placeholder="https://youtube.com/...">'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldLogoUpload')) + '</label>'
      + '    <div style="display:flex;gap:8px;align-items:center;">'
      + '      <input class="form-input" type="file" id="setLogoFile" accept="image/png,image/svg+xml,image/webp">'
      + '      <button type="button" class="pill-cta ghost-pill sm" id="resetLogoBtn">' + esc(t('btnResetLogo')) + '</button>'
      + '    </div>'
      + '  </div>'
      + '  <div class="form-group">'
      + '    <label class="form-label">' + esc(t('fieldNewAdminPass')) + '</label>'
      + '    <input class="form-input" id="setAdminPass" type="password" autocomplete="new-password">'
      + '  </div>'
      + '  <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;padding-top:16px;border-top:1px solid var(--border-subtle);">'
      + '    <button type="button" class="pill-cta ghost-pill sm" id="exportJsonBtn">↓ ' + esc(t('btnExportJson')) + '</button>'
      + '    <label class="pill-cta ghost-pill sm" style="cursor:pointer;">↑ ' + esc(t('btnImportJson')) + '<input type="file" id="importJsonInput" accept="application/json" style="display:none;"></label>'
      + '  </div>'
      + '  <div class="form-actions">'
      + '    <button type="button" class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '    <button type="submit" class="btn-plus">' + esc(t('btnSave')) + '</button>'
      + '  </div>'
      + '</form>';

    openModal(t('modalSettingsTitle'), html, false);

    document.getElementById('setLogoFile').onchange = function (e) {
      readImageFile(e.target.files[0], 680, true, function (dataUrl) {
        tempLogo = dataUrl;
        showToast('✓');
      });
    };

    document.getElementById('resetLogoBtn').onclick = function () {
      tempLogo = '';
      showToast('✓');
    };

    document.getElementById('exportJsonBtn').onclick = function () {
      var blob = new Blob([window.USB_DB.exportBackupJSON()], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'usbvision-backup.json';
      a.click();
    };

    document.getElementById('importJsonInput').onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = async function (ev) {
        try {
          await window.USB_DB.importBackupJSON(ev.target.result);
          closeModal();
          renderAll();
          showToast(t('toastSaved'));
        } catch (err) {
          showToast('JSON error');
        }
      };
      reader.readAsText(file);
    };

    document.getElementById('settingsForm').onsubmit = async function (e) {
      e.preventDefault();
      var newPass = document.getElementById('setAdminPass').value;
      var payload = {
        brand: {
          editionLabel: document.getElementById('setEdition').value.trim() || window.USB_CONFIG.DEFAULT_EDITION,
          logoDataUrl: tempLogo,
          telegramBotUsername: document.getElementById('setTgBot').value.trim().replace(/^@+/, '')
        },
        socials: {
          telegram: document.getElementById('setTg').value.trim(),
          youtube: document.getElementById('setYt').value.trim()
        }
      };
      if (newPass && newPass.length >= 4) {
        payload.adminPasswordHash = window.usbHashPassword(newPass);
      }
      try {
        await window.USB_DB.saveSettings(payload);
        closeModal();
        renderAll();
        showToast(t('toastSaved'));
      } catch (err) {
        showToast(t('toastSaveError') + (err.message || err));
      }
    };
  }

  function openParticipantDetail(id) {
    var p = window.USB_DB.state.participants.find(function (x) { return x.id === id; });
    if (!p) return;
    var html = ''
      + (p.image ? '<img class="detail-cover" src="' + esc(p.image) + '" alt="' + esc(p.artist) + '">' : '')
      + '<div class="card-meta-row" style="margin-bottom:10px;">'
      + '  <span>' + esc((p.flag ? p.flag + ' ' : '') + p.country) + '</span>'
      + '  <span class="stage-tag">' + esc(getStageLabel(p.stage)) + '</span>'
      + '</div>'
      + '<div style="font-size:1.15rem;font-weight:700;color:var(--accent-pink);">«' + esc(p.song) + '»</div>'
      + (p.bio ? '<div class="detail-body">' + esc(p.bio) + '</div>' : '')
      + '<div class="form-actions">'
      + (p.youtubeUrl ? '<a class="pill-cta" href="' + esc(p.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(t('watchVideo')) + ' ↗</a>' : '')
      + '  <button class="pill-cta ghost-pill" data-action="close-modal">' + esc(t('btnCancel')) + '</button>'
      + '</div>';
    openModal(p.artist, html, true);
  }

  function openNewsDetail(id) {
    var n = window.USB_DB.state.news.find(function (x) { return x.id === id; });
    if (!n) return;
    var html = ''
      + (n.image ? '<img class="detail-cover" src="' + esc(n.image) + '" alt="' + esc(n.title) + '">' : '')
      + '<div class="card-meta-row">'
      + '  <span class="stage-tag">' + esc(n.category || 'News') + '</span>'
      + '  <span>' + esc(n.dateLabel || '') + '</span>'
      + '</div>'
      + '<div class="detail-body">' + esc(n.body || n.excerpt || '') + '</div>';
    openModal(n.title, html, true);
  }

  /* ========================================================================
     Global Delegated Event Listener
     ======================================================================== */
  document.addEventListener('click', async function (e) {
    var target = e.target;

    if (AppState.menuOpen && !target.closest('#navShell')) {
      AppState.menuOpen = false;
      renderHeader();
    }

    var navEl = target.closest('[data-nav]');
    if (navEl) {
      e.preventDefault();
      navigate(navEl.getAttribute('data-nav'));
      return;
    }

    // --- Voting Tabs & Admin Controls ---
    var vTab = target.closest('[data-vtab]');
    if (vTab) {
      AppState.votingTab = vTab.getAttribute('data-vtab');
      renderMain();
      return;
    }

    var vAdmin = target.closest('[data-vadmin]');
    if (vAdmin && isAdmin()) {
      var vAct = vAdmin.getAttribute('data-vadmin');
      var cur = window.USB_DB.state.settings.voting;
      if (vAct === 'toggle-jury') await window.USB_DB.saveVotingConfig({ juryOpen: !cur.juryOpen });
      else if (vAct === 'toggle-tele') await window.USB_DB.saveVotingConfig({ televoteOpen: !cur.televoteOpen });
      else if (vAct === 'toggle-results') await window.USB_DB.saveVotingConfig({ showResultsPublic: !cur.showResultsPublic });
      else if (vAct === 'reset-votes') {
        if (confirm(t('voteResetConfirm'))) {
          await window.USB_DB.resetAllVotes();
          AppState.draftLoadedForKey = null;
          syncDraftsForCurrentUser();
          showToast(t('toastVotesReset'));
        }
      }
      renderMain();
      return;
    }

    // --- Jury Actions ---
    var jAssign = target.closest('[data-jury-assign]');
    if (jAssign) {
      assignJurySlot(jAssign.getAttribute('data-jury-assign'), Number(jAssign.getAttribute('data-slot-idx')));
      renderMain();
      return;
    }

    var jQuick = target.closest('[data-jury-quick]');
    if (jQuick && !target.closest('[data-jury-assign]')) {
      var pidQ = jQuick.getAttribute('data-jury-quick');
      var reqSlots = Math.min(JURY_POINTS.length, getEligibleParticipants().length);
      if (AppState.juryDraft.indexOf(pidQ) === -1) {
        var openIdx = AppState.juryDraft.slice(0, reqSlots).indexOf(null);
        if (openIdx !== -1) {
          AppState.juryDraft[openIdx] = pidQ;
          renderMain();
        }
      }
      return;
    }

    var jUp = target.closest('[data-jury-up]');
    if (jUp) {
      var iUp = Number(jUp.getAttribute('data-jury-up'));
      if (iUp > 0) {
        var tUp = AppState.juryDraft[iUp - 1];
        AppState.juryDraft[iUp - 1] = AppState.juryDraft[iUp];
        AppState.juryDraft[iUp] = tUp;
        renderMain();
      }
      return;
    }

    var jDown = target.closest('[data-jury-down]');
    if (jDown) {
      var iDn = Number(jDown.getAttribute('data-jury-down'));
      var maxIdx = Math.min(JURY_POINTS.length, getEligibleParticipants().length) - 1;
      if (iDn < maxIdx) {
        var tDn = AppState.juryDraft[iDn + 1];
        AppState.juryDraft[iDn + 1] = AppState.juryDraft[iDn];
        AppState.juryDraft[iDn] = tDn;
        renderMain();
      }
      return;
    }

    var jRem = target.closest('[data-jury-remove]');
    if (jRem) {
      AppState.juryDraft[Number(jRem.getAttribute('data-jury-remove'))] = null;
      renderMain();
      return;
    }

    var jAct = target.closest('[data-jury-action]');
    if (jAct) {
      var ja = jAct.getAttribute('data-jury-action');
      if (ja === 'clear') {
        AppState.juryDraft = JURY_POINTS.map(function () { return null; });
        renderMain();
      } else if (ja === 'submit' && AppState.user) {
        var eligibleCount = getEligibleParticipants().length;
        var req = Math.min(JURY_POINTS.length, eligibleCount);
        var ptsMap = {};
        var count = 0;
        for (var k = 0; k < req; k++) {
          if (AppState.juryDraft[k]) {
            ptsMap[AppState.juryDraft[k]] = JURY_POINTS[k];
            count++;
          }
        }
        if (count < req) {
          showToast(t('juryNeedAllSlots'));
          return;
        }
        await window.USB_DB.saveJuryBallot(getUserKey(), AppState.user, ptsMap);
        renderMain();
        showToast(t('toastVoteSaved'));
      }
      return;
    }

    // --- Televote Actions (8 votes / 3 countries) ---
    var tInc = target.closest('[data-tele-inc]');
    if (tInc) {
      var pidInc = tInc.getAttribute('data-tele-inc');
      var curVal = Number(AppState.teleDraft[pidInc]) || 0;
      var tot = Object.values(AppState.teleDraft).reduce(function (s, v) { return s + (Number(v) || 0); }, 0);
      var cnt = Object.keys(AppState.teleDraft).filter(function (k) { return (Number(AppState.teleDraft[k]) || 0) > 0; }).length;
      var reqC = Math.min(TELE_COUNTRIES, getEligibleParticipants().length);
      if (tot < TELE_MAX && (curVal > 0 || cnt < reqC)) {
        AppState.teleDraft[pidInc] = curVal + 1;
        renderMain();
      }
      return;
    }

    var tDec = target.closest('[data-tele-dec]');
    if (tDec) {
      var pidDec = tDec.getAttribute('data-tele-dec');
      var cv = Number(AppState.teleDraft[pidDec]) || 0;
      if (cv > 1) AppState.teleDraft[pidDec] = cv - 1;
      else delete AppState.teleDraft[pidDec];
      renderMain();
      return;
    }

    var tAct = target.closest('[data-tele-action]');
    if (tAct) {
      var ta = tAct.getAttribute('data-tele-action');
      if (ta === 'clear') {
        AppState.teleDraft = {};
        renderMain();
      } else if (ta === 'submit' && AppState.user) {
        var reqCountries = Math.min(TELE_COUNTRIES, getEligibleParticipants().length);
        var cleanAlloc = {};
        var totalV = 0;
        var totalC = 0;
        Object.keys(AppState.teleDraft).forEach(function (pid) {
          var v = Number(AppState.teleDraft[pid]) || 0;
          if (v > 0) {
            cleanAlloc[pid] = v;
            totalV += v;
            totalC += 1;
          }
        });
        if (totalV !== TELE_MAX || totalC !== reqCountries) {
          showToast(t('teleNeedExact'));
          return;
        }
        await window.USB_DB.saveTelevoteBallot(getUserKey(), AppState.user, cleanAlloc);
        renderMain();
        showToast(t('toastVoteSaved'));
      }
      return;
    }

    // --- Filters, Favorites, Details, Admin CRUD ---
    var pFilter = target.closest('[data-pfilter]');
    if (pFilter) {
      AppState.participantFilter = pFilter.getAttribute('data-pfilter');
      renderMain();
      return;
    }

    var nCat = target.closest('[data-ncat]');
    if (nCat) {
      AppState.newsCategory = nCat.getAttribute('data-ncat');
      renderMain();
      return;
    }

    var favBtn = target.closest('[data-fav]');
    if (favBtn) {
      e.stopPropagation();
      if (!AppState.user) {
        showToast(t('toastLoginForFav'));
        openAuthModal('login');
        return;
      }
      await window.USB_DB.toggleFavorite(getUserKey(), favBtn.getAttribute('data-fav'));
      AppState.user = window.USB_DB.getSession();
      renderMain();
      return;
    }

    var viewP = target.closest('[data-view-participant]');
    if (viewP) {
      openParticipantDetail(viewP.getAttribute('data-view-participant'));
      return;
    }

    var viewN = target.closest('[data-view-news]');
    if (viewN) {
      openNewsDetail(viewN.getAttribute('data-view-news'));
      return;
    }

    var editP = target.closest('[data-edit-participant]');
    if (editP) {
      e.stopPropagation();
      openParticipantModal(editP.getAttribute('data-edit-participant'));
      return;
    }

    var delP = target.closest('[data-del-participant]');
    if (delP) {
      e.stopPropagation();
      if (confirm(t('confirmDelete'))) {
        await window.USB_DB.deleteParticipant(delP.getAttribute('data-del-participant'));
        renderAll();
        showToast(t('toastDeleted'));
      }
      return;
    }

    var editN = target.closest('[data-edit-news]');
    if (editN) {
      e.stopPropagation();
      openNewsModal(editN.getAttribute('data-edit-news'));
      return;
    }

    var delN = target.closest('[data-del-news]');
    if (delN) {
      e.stopPropagation();
      if (confirm(t('confirmDelete'))) {
        await window.USB_DB.deleteNews(delN.getAttribute('data-del-news'));
        renderAll();
        showToast(t('toastDeleted'));
      }
      return;
    }

    var editS = target.closest('[data-edit-show]');
    if (editS) {
      e.stopPropagation();
      openShowBlockModal(editS.getAttribute('data-edit-show'));
      return;
    }

    var delS = target.closest('[data-del-show]');
    if (delS) {
      e.stopPropagation();
      if (confirm(t('confirmDelete'))) {
        await window.USB_DB.deleteShowBlock(delS.getAttribute('data-del-show'));
        renderAll();
        showToast(t('toastDeleted'));
      }
      return;
    }

    var actEl = target.closest('[data-action]');
    if (actEl) {
      var action = actEl.getAttribute('data-action');
      if (action === 'toggle-menu') {
        AppState.menuOpen = !AppState.menuOpen;
        renderHeader();
      } else if (action === 'toggle-lang') {
        AppState.lang = AppState.lang === 'en' ? 'ru' : 'en';
        localStorage.setItem('usbvision_lang', AppState.lang);
        renderAll();
      } else if (action === 'toggle-lite') {
        AppState.liteMode = !AppState.liteMode;
        localStorage.setItem('usbvision_lite', AppState.liteMode ? '1' : '0');
        renderAll();
      } else if (action === 'open-auth') {
        AppState.menuOpen = false;
        renderHeader();
        openAuthModal('login');
      } else if (action === 'logout') {
        window.USB_DB.setSession(null);
        AppState.user = null;
        AppState.draftLoadedForKey = null;
        AppState.menuOpen = false;
        AppState.fabOpen = false;
        closeModal();
        renderAll();
        showToast(t('toastLoggedOut'));
      } else if (action === 'close-modal') {
        closeModal();
      } else if (action === 'no-social') {
        e.preventDefault();
        showToast(isAdmin() ? t('navAdminSettings') : 'Soon');
      } else if (action === 'toggle-fab') {
        AppState.fabOpen = !AppState.fabOpen;
        renderAdminFab();
      } else if (action === 'edit-hero') {
        AppState.fabOpen = false;
        renderAdminFab();
        openHeroModal();
      } else if (action === 'add-participant') {
        AppState.fabOpen = false;
        renderAdminFab();
        openParticipantModal(null);
      } else if (action === 'add-news') {
        AppState.fabOpen = false;
        renderAdminFab();
        openNewsModal(null);
      } else if (action === 'add-show') {
        AppState.fabOpen = false;
        renderAdminFab();
        openShowBlockModal(null);
      } else if (action === 'open-settings') {
        AppState.menuOpen = false;
        AppState.fabOpen = false;
        renderHeader();
        renderAdminFab();
        openSettingsModal();
      }
    }
  });

  document.getElementById('modalBackdrop').addEventListener('click', function (e) {
    if (e.target.id === 'modalBackdrop') closeModal();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal();
      if (AppState.menuOpen) {
        AppState.menuOpen = false;
        renderHeader();
      }
    }
  });

  window.addEventListener('hashchange', function () {
    AppState.route = parseRouteFromLocation();
    renderAll();
  });

  async function boot() {
    AppState.route = parseRouteFromLocation();
    applyBodyModes();
    await window.USB_DB.init();
    AppState.user = window.USB_DB.getSession();
    syncDraftsForCurrentUser();
    renderAll();
  }

  boot();
})();
