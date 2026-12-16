/* ==========================================================================
   USBVISION Song Contest — Async Data Layer
   Сейчас хранит данные локально (localStorage) + экспорт/импорт JSON.
   Когда решите подключить БД (внешнюю БД или собственный API),
   достаточно обновить методы ниже — остальной код сайта (app.js) менять не нужно.
   ========================================================================== */

(function () {
  var LS_KEY = 'usbvision_db_v2';
  var SESSION_KEY = 'usbvision_session_v2';

  function createEmptyState() {
    var cfg = window.USB_CONFIG;
    return {
      settings: {
        hero: {
          title: '',
          subtitle: '',
          ctaText: '',
          ctaRoute: 'participants',
          image: '',
          photoCredit: ''
        },
        brand: {
          editionLabel: cfg.DEFAULT_EDITION,
          logoDataUrl: ''
        },
        socials: {
          telegram: '',
          youtube: ''
        },
        adminPasswordHash: window.usbHashPassword(cfg.DEFAULT_ADMIN_PASSWORD)
      },
      participants: [],
      news: [],
      showBlocks: [],
      users: {}
    };
  }

  function ensureAdminUser(state) {
    var cfg = window.USB_CONFIG;
    var adminKey = cfg.ADMIN_USERNAME.toLowerCase();
    var adminHash = (state.settings && state.settings.adminPasswordHash) || window.usbHashPassword(cfg.DEFAULT_ADMIN_PASSWORD);
    if (!state.users) state.users = {};
    if (!state.users[adminKey]) {
      state.users[adminKey] = {
        username: cfg.ADMIN_USERNAME,
        passwordHash: adminHash,
        role: 'admin',
        favorites: []
      };
    } else {
      state.users[adminKey].role = 'admin';
      state.users[adminKey].passwordHash = adminHash;
    }
    return state;
  }

  function readLocalState() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return ensureAdminUser(createEmptyState());
      var parsed = JSON.parse(raw);
      var base = createEmptyState();
      var merged = {
        settings: Object.assign({}, base.settings, parsed.settings || {}),
        participants: Array.isArray(parsed.participants) ? parsed.participants : [],
        news: Array.isArray(parsed.news) ? parsed.news : [],
        showBlocks: Array.isArray(parsed.showBlocks) ? parsed.showBlocks : [],
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {}
      };
      merged.settings.hero = Object.assign({}, base.settings.hero, (parsed.settings && parsed.settings.hero) || {});
      merged.settings.brand = Object.assign({}, base.settings.brand, (parsed.settings && parsed.settings.brand) || {});
      merged.settings.socials = Object.assign({}, base.settings.socials, (parsed.settings && parsed.settings.socials) || {});
      return ensureAdminUser(merged);
    } catch (e) {
      return ensureAdminUser(createEmptyState());
    }
  }

  function writeLocalState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('Storage write warning:', e);
    }
  }

  window.USB_DB = {
    state: readLocalState(),

    async init() {
      // Точка подключения будущей внешней БД (fetch / API)
      this.state = readLocalState();
      return this.state;
    },

    getSession() {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.username) return null;
        return this.state.users[parsed.username.toLowerCase()] || null;
      } catch (e) {
        return null;
      }
    },

    setSession(username) {
      if (!username) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify({ username: username }));
    },

    async saveSettings(newSettings) {
      this.state.settings = Object.assign({}, this.state.settings, newSettings);
      ensureAdminUser(this.state);
      writeLocalState(this.state);
    },

    async upsertParticipant(item) {
      var idx = this.state.participants.findIndex(function (p) { return p.id === item.id; });
      if (idx >= 0) this.state.participants[idx] = item;
      else this.state.participants.unshift(item);
      writeLocalState(this.state);
    },

    async deleteParticipant(id) {
      this.state.participants = this.state.participants.filter(function (p) { return p.id !== id; });
      writeLocalState(this.state);
    },

    async upsertNews(item) {
      if (item.featured) {
        this.state.news.forEach(function (n) {
          if (n.id !== item.id) n.featured = false;
        });
      }
      var idx = this.state.news.findIndex(function (n) { return n.id === item.id; });
      if (idx >= 0) this.state.news[idx] = item;
      else this.state.news.unshift(item);
      writeLocalState(this.state);
    },

    async deleteNews(id) {
      this.state.news = this.state.news.filter(function (n) { return n.id !== id; });
      writeLocalState(this.state);
    },

    async upsertShowBlock(item) {
      var idx = this.state.showBlocks.findIndex(function (b) { return b.id === item.id; });
      if (idx >= 0) this.state.showBlocks[idx] = item;
      else this.state.showBlocks.push(item);
      writeLocalState(this.state);
    },

    async deleteShowBlock(id) {
      this.state.showBlocks = this.state.showBlocks.filter(function (b) { return b.id !== id; });
      writeLocalState(this.state);
    },

    async registerUser(username, password) {
      var clean = username.trim();
      var key = clean.toLowerCase();
      if (this.state.users[key]) return { ok: false, errorKey: 'errUserExists' };
      var userObj = {
        username: clean,
        passwordHash: window.usbHashPassword(password),
        role: key === window.USB_CONFIG.ADMIN_USERNAME.toLowerCase() ? 'admin' : 'fan',
        favorites: []
      };
      this.state.users[key] = userObj;
      writeLocalState(this.state);
      this.setSession(userObj.username);
      return { ok: true, user: userObj };
    },

    async authenticate(username, password) {
      var u = this.state.users[username.trim().toLowerCase()];
      if (!u || u.passwordHash !== window.usbHashPassword(password)) {
        return { ok: false, errorKey: 'errInvalidCreds' };
      }
      this.setSession(u.username);
      return { ok: true, user: u };
    },

    async toggleFavorite(username, participantId) {
      var u = this.state.users[username.toLowerCase()];
      if (!u) return [];
      var favs = Array.isArray(u.favorites) ? u.favorites.slice() : [];
      var idx = favs.indexOf(participantId);
      if (idx >= 0) favs.splice(idx, 1);
      else favs.push(participantId);
      u.favorites = favs;
      writeLocalState(this.state);
      return favs;
    },

    exportBackupJSON() {
      return JSON.stringify(this.state, null, 2);
    },

    async importBackupJSON(jsonText) {
      var parsed = JSON.parse(jsonText);
      var base = createEmptyState();
      var next = {
        settings: Object.assign({}, base.settings, parsed.settings || {}),
        participants: Array.isArray(parsed.participants) ? parsed.participants : [],
        news: Array.isArray(parsed.news) ? parsed.news : [],
        showBlocks: Array.isArray(parsed.showBlocks) ? parsed.showBlocks : [],
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : this.state.users
      };
      next.settings.hero = Object.assign({}, base.settings.hero, (parsed.settings && parsed.settings.hero) || {});
      next.settings.brand = Object.assign({}, base.settings.brand, (parsed.settings && parsed.settings.brand) || {});
      next.settings.socials = Object.assign({}, base.settings.socials, (parsed.settings && parsed.settings.socials) || {});
      this.state = ensureAdminUser(next);
      writeLocalState(this.state);
    }
  };
})();
