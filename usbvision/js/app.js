/* ==========================================================================
   USBVISION Song Contest — Main Application Controller
   SPA Views | '+' Admin CMS (s1rok_k) | USBFAN Auth | Lite Mode | RU / EN
   ========================================================================== */

(function () {
  var AppState = {
    route: 'home',
    lang: localStorage.getItem('usbvision_lang') || 'ru',
    liteMode: localStorage.getItem('usbvision_lite') === '1',
    user: null,
    menuOpen: false,
    fabOpen: false,
    participantFilter: 'all',
    participantSearch: '',
    newsCategory: 'all'
  };

  function t(key) {
    var dict = window.USB_I18N[AppState.lang] || window.USB_I18N.ru;
    return dict[key] !== undefined ? dict[key] : key;
  }

  function isAdmin() {
    return !!(AppState.user && AppState.user.role === 'admin');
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
      img.onerror = function () {
        callback(ev.target.result);
      };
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

  function getStageLabel(stage) {
    if (stage === 'sf1') return t('filterSf1');
    if (stage === 'sf2') return t('filterSf2');
    if (stage === 'final') return t('filterFinal');
    return stage || '';
  }

  function getShowSectionLabel(sec) {
    if (sec === 'schedule') return t('secSchedule');
    if (sec === 'venue') return t('secVenue');
    if (sec === 'voting') return t('secVoting');
    return t('secFaq');
  }

  function applyBodyModes() {
    document.documentElement.lang = AppState.lang;
    document.body.classList.toggle('lite-mode', !!AppState.liteMode);
  }

  function parseRouteFromLocation() {
    var h = (window.location.hash || '').replace(/^#\/?/, '').toLowerCase();
    var p = (window.location.pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    var target = h || p || 'home';
    if (['home', 'participants', 'news', 'show-info'].indexOf(target) !== -1) {
      return target;
    }
    return 'home';
  }

  function navigate(route) {
    if (['home', 'participants', 'news', 'show-info'].indexOf(route) === -1) {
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
     Render: Header, Mega-Menu, Footer, Admin FAB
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
    document.getElementById('navLinkNews').textContent = t('navNews');
    document.getElementById('navLinkShow').textContent = t('navShowInfo');

    ['Participants', 'News', 'Show'].forEach(function (name) {
      var el = document.getElementById('navLink' + name);
      if (!el) return;
      var r = el.getAttribute('data-route');
      el.classList.toggle('active', AppState.route === r);
    });

    document.getElementById('langBtn').textContent = AppState.lang.toUpperCase();

    var authBtn = document.getElementById('navAuthBtn');
    if (AppState.user) {
      authBtn.textContent = isAdmin() ? ('★ ' + AppState.user.username) : AppState.user.username;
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
      + '      <li><button class="mega-link ' + (AppState.route === 'show-info' ? 'active' : '') + '" data-nav="show-info">' + esc(t('navShowInfo')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'news' ? 'active' : '') + '" data-nav="news">' + esc(t('navNews')) + '</button></li>'
      + '      <li><button class="mega-link ' + (AppState.route === 'participants' ? 'active' : '') + '" data-nav="participants">' + esc(t('navParticipants')) + '</button></li>'
      + '    </ul>'
      + '  </div>'
      + '  <div>'
      + '    <div class="mega-col-title">' + esc(t('megaSettings')) + '</div>'
      + '    <ul class="mega-links">'
      + (AppState.user
          ? '<li><button class="mega-link" data-action="open-auth">' + esc(t('navAccount')) + ': ' + esc(AppState.user.username) + '</button></li>'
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

    document.getElementById('footerCopy').textContent = '© ' + new Date().getFullYear() + ' ' + t('footerRights');
    document.getElementById('footerLinks').innerHTML = ''
      + '<button class="footer-link" data-nav="participants">' + esc(t('navParticipants')) + '</button>'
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
     Render: Views (Home, Participants, News, Show Info)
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
    var heroCtaText = hero.ctaText || t('heroToParticipants');
    var heroCtaRoute = hero.ctaRoute || 'participants';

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

  function renderMain() {
    var container = document.getElementById('appMain');
    if (!container) return;
    var html = '';
    if (AppState.route === 'participants') html = renderParticipantsView();
    else if (AppState.route === 'news') html = renderNewsView();
    else if (AppState.route === 'show-info') html = renderShowInfoView();
    else html = renderHomeView();

    container.innerHTML = '<div class="view-panel">' + html + '</div>';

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
     Modals System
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
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  function openAuthModal(initialTab) {
    if (AppState.user) {
      var favCount = (AppState.user.favorites || []).length;
      var html = ''
        + '<div style="display:flex;flex-direction:column;gap:14px;">'
        + '  <div style="padding:16px;border-radius:14px;background:rgba(255,255,255,0.05);border:1px solid var(--border-subtle);">'
        + '    <div style="font-size:0.8rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.08em;">USBFAN</div>'
        + '    <div style="font-size:1.35rem;font-weight:800;margin-top:4px;">' + esc(AppState.user.username) + (isAdmin() ? ' <span class="stage-tag" style="margin-left:8px;">ADMIN</span>' : '') + '</div>'
        + '    <div style="font-size:0.9rem;color:var(--text-secondary);margin-top:6px;">♥ ' + esc(t('filterFav')) + ': ' + favCount + '</div>'
        + '  </div>'
        + '  <button type="button" class="tg-login-btn" data-action="tg-soon">'
        + '    <span>✈ ' + esc(t('tgLoginLabel')) + '</span><span class="soon-badge">' + esc(t('soonBadge')) + '</span>'
        + '  </button>'
        + '  <div class="form-actions" style="justify-content:space-between;">'
        + (isAdmin() ? '<button class="btn-plus" data-action="open-settings">⚙ ' + esc(t('navAdminSettings')) + '</button>' : '<span></span>')
        + '    <button class="pill-cta ghost-pill" data-action="logout">' + esc(t('navLogout')) + '</button>'
        + '  </div>'
        + '</div>';
      openModal(t('navAccount'), html, false);
      return;
    }

    var mode = initialTab === 'register' ? 'register' : 'login';
    var formHtml = ''
      + '<button type="button" class="tg-login-btn" data-action="tg-soon">'
      + '  <span>✈ ' + esc(t('tgLoginLabel')) + '</span><span class="soon-badge">' + esc(t('soonBadge')) + '</span>'
      + '</button>'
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
      closeModal();
      renderAll();
      showToast(t('toastWelcome') + AppState.user.username + '!');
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
      await window.USB_DB.saveSettings({ hero: nextHero });
      closeModal();
      renderAll();
      showToast(t('toastSaved'));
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
      await window.USB_DB.upsertParticipant(item);
      closeModal();
      renderAll();
      showToast(t('toastSaved'));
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
      await window.USB_DB.upsertNews(item);
      closeModal();
      renderAll();
      showToast(t('toastSaved'));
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
      await window.USB_DB.upsertShowBlock(item);
      closeModal();
      renderAll();
      showToast(t('toastSaved'));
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
      + '    <input class="form-input" id="setEdition" value="' + esc(brand.editionLabel || window.USB_CONFIG.DEFAULT_EDITION) + '">'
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
          logoDataUrl: tempLogo
        },
        socials: {
          telegram: document.getElementById('setTg').value.trim(),
          youtube: document.getElementById('setYt').value.trim()
        }
      };
      if (newPass && newPass.length >= 4) {
        payload.adminPasswordHash = window.usbHashPassword(newPass);
      }
      await window.USB_DB.saveSettings(payload);
      closeModal();
      renderAll();
      showToast(t('toastSaved'));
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
      await window.USB_DB.toggleFavorite(AppState.user.username, favBtn.getAttribute('data-fav'));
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
        AppState.lang = AppState.lang === 'ru' ? 'en' : 'ru';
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
        AppState.menuOpen = false;
        AppState.fabOpen = false;
        closeModal();
        renderAll();
        showToast(t('toastLoggedOut'));
      } else if (action === 'close-modal') {
        closeModal();
      } else if (action === 'tg-soon') {
        showToast(t('toastTgSoon'));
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
    renderAll();
  }

  boot();
})();
