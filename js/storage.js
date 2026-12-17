/* ==========================================================================
   USBVISION Song Contest — Unified Data Layer (Neon PostgreSQL + Local)
   Uses Vercel Serverless /api/data when DATABASE_URL is configured on Vercel.
   Falls back cleanly to localStorage if running locally without a database.
   ========================================================================== */

(function () {
  var LS_KEY = 'usbvision_db_v4';
  var SESSION_KEY = 'usbvision_session_v4';

  function createEmptyState() {
    var cfg = window.USB_CONFIG;
    return {
      settings: {
        hero: {
          title: '',
          subtitle: '',
          ctaText: '',
          ctaRoute: 'voting',
          image: '',
          photoCredit: ''
        },
        brand: {
          editionLabel: cfg.DEFAULT_EDITION,
          logoDataUrl: '',
          telegramBotUsername: cfg.TELEGRAM_BOT_USERNAME || ''
        },
        socials: {
          telegram: '',
          youtube: ''
        },
        voting: {
          juryOpen: true,
          televoteOpen: true,
          showResultsPublic: true,
          activeStage: 'all'
        },
        adminPasswordHash: window.usbHashPassword(cfg.DEFAULT_ADMIN_PASSWORD)
      },
      participants: [],
      news: [],
      showBlocks: [],
      votes: {
        jury: {},
        televote: {}
      },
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
        key: adminKey,
        username: cfg.ADMIN_USERNAME,
        displayName: cfg.ADMIN_USERNAME,
        passwordHash: adminHash,
        role: 'admin',
        authProvider: 'password',
        favorites: []
      };
    } else {
      state.users[adminKey].key = adminKey;
      state.users[adminKey].role = 'admin';
      if (!state.users[adminKey].passwordHash) {
        state.users[adminKey].passwordHash = adminHash;
      }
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
        votes: {
          jury: (parsed.votes && parsed.votes.jury && typeof parsed.votes.jury === 'object') ? parsed.votes.jury : {},
          televote: (parsed.votes && parsed.votes.televote && typeof parsed.votes.televote === 'object') ? parsed.votes.televote : {}
        },
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {}
      };
      merged.settings.hero = Object.assign({}, base.settings.hero, (parsed.settings && parsed.settings.hero) || {});
      merged.settings.brand = Object.assign({}, base.settings.brand, (parsed.settings && parsed.settings.brand) || {});
      merged.settings.socials = Object.assign({}, base.settings.socials, (parsed.settings && parsed.settings.socials) || {});
      merged.settings.voting = Object.assign({}, base.settings.voting, (parsed.settings && parsed.settings.voting) || {});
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

  async function apiPost(action, payload) {
    var res = await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: action, payload: payload || {} })
    });
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok || (data && data.ok === false)) {
      throw new Error((data && data.error) || ('HTTP ' + res.status));
    }
    return data;
  }

  window.USB_DB = {
    mode: 'local', // 'local' | 'neon'
    telegramBotUsername: '',
    state: readLocalState(),

    async init() {
      var cfg = window.USB_CONFIG || {};
      this.telegramBotUsername = (cfg.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');

      if (window.location && window.location.protocol.indexOf('http') === 0) {
        try {
          var res = await fetch('/api/config', { cache: 'no-store' });
          if (res.ok) {
            var env = await res.json();
            if (env && env.telegramBotUsername) {
              this.telegramBotUsername = env.telegramBotUsername.replace(/^@+/, '');
            }
            if (env && env.dbMode === 'neon') {
              this.mode = 'neon';
              await this.syncFromNeon();
            }
          }
        } catch (e) {
          console.warn('API init fallback to local:', e);
          this.mode = 'local';
        }
      }

      if (this.telegramBotUsername && !this.state.settings.brand.telegramBotUsername) {
        this.state.settings.brand.telegramBotUsername = this.telegramBotUsername;
      }

      return this.state;
    },

    async syncFromNeon() {
      var res = await fetch('/api/data', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Neon load failed: HTTP ' + res.status);
      }
      var data = await res.json();
      if (!data || !data.ok) {
        throw new Error((data && data.error) || 'Neon payload error');
      }

      var base = createEmptyState();
      if (data.settings) {
        base.settings.hero = Object.assign({}, base.settings.hero, data.settings.hero || {});
        base.settings.brand = Object.assign({}, base.settings.brand, data.settings.brand || {});
        base.settings.socials = Object.assign({}, base.settings.socials, data.settings.socials || {});
        base.settings.voting = Object.assign({}, base.settings.voting, data.settings.voting || {});
        if (data.settings.admin_password_hash) {
          base.settings.adminPasswordHash = data.settings.admin_password_hash;
        }
      }

      base.participants = (data.participants || []).map(function (r) {
        return {
          id: r.id,
          country: r.country || '',
          flag: r.flag || '',
          artist: r.artist || '',
          song: r.song || '',
          stage: r.stage || 'sf1',
          image: r.image || '',
          bio: r.bio || '',
          youtubeUrl: r.youtube_url || '',
          createdAt: r.created_at || ''
        };
      });

      base.news = (data.news || []).map(function (r) {
        return {
          id: r.id,
          title: r.title || '',
          category: r.category || 'News',
          dateLabel: r.date_label || '',
          excerpt: r.excerpt || '',
          body: r.body || '',
          image: r.image || '',
          featured: !!r.featured,
          createdAt: r.created_at || ''
        };
      });

      base.showBlocks = (data.showBlocks || []).map(function (r) {
        return {
          id: r.id,
          section: r.section || 'schedule',
          badge: r.badge || '',
          title: r.title || '',
          subtitle: r.subtitle || '',
          content: r.content || '',
          createdAt: r.created_at || ''
        };
      });

      base.users = {};
      (data.users || []).forEach(function (u) {
        var uKey = (u.user_key || u.username || '').toLowerCase();
        if (!uKey) return;
        base.users[uKey] = {
          key: uKey,
          username: u.username,
          displayName: u.display_name || u.username,
          passwordHash: u.password_hash || '',
          role: u.role || 'fan',
          authProvider: u.auth_provider || 'password',
          telegramId: u.telegram_id || '',
          photoUrl: u.photo_url || '',
          favorites: Array.isArray(u.favorites) ? u.favorites : []
        };
      });

      base.votes = { jury: {}, televote: {} };
      (data.juryVotes || []).forEach(function (jv) {
        base.votes.jury[jv.user_key] = {
          userKey: jv.user_key,
          username: jv.username,
          displayName: jv.display_name || jv.username,
          stage: jv.stage || 'all',
          points: jv.points || {},
          updatedAt: jv.updated_at || ''
        };
      });
      (data.televoteVotes || []).forEach(function (tv) {
        base.votes.televote[tv.user_key] = {
          userKey: tv.user_key,
          username: tv.username,
          displayName: tv.display_name || tv.username,
          stage: tv.stage || 'all',
          allocations: tv.allocations || {},
          updatedAt: tv.updated_at || ''
        };
      });

      this.state = ensureAdminUser(base);
      writeLocalState(this.state);
    },

    getSession() {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        var parsed = JSON.parse(raw);
        if (!parsed || !parsed.key) return null;
        return this.state.users[parsed.key] || null;
      } catch (e) {
        return null;
      }
    },

    setSession(userKey) {
      if (!userKey) localStorage.removeItem(SESSION_KEY);
      else localStorage.setItem(SESSION_KEY, JSON.stringify({ key: userKey }));
    },

    async saveSettings(newSettings) {
      this.state.settings = Object.assign({}, this.state.settings, newSettings);
      if (newSettings.adminPasswordHash) {
        var adminKey = window.USB_CONFIG.ADMIN_USERNAME.toLowerCase();
        if (this.state.users[adminKey]) {
          this.state.users[adminKey].passwordHash = newSettings.adminPasswordHash;
        }
      }
      ensureAdminUser(this.state);
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('save_settings', this.state.settings);
      }
    },

    async saveVotingConfig(votingPatch) {
      this.state.settings.voting = Object.assign({}, this.state.settings.voting, votingPatch);
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('save_settings', this.state.settings);
      }
    },

    async upsertParticipant(item) {
      var idx = this.state.participants.findIndex(function (p) { return p.id === item.id; });
      if (idx >= 0) this.state.participants[idx] = item;
      else this.state.participants.unshift(item);
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('upsert_participant', item);
      }
    },

    async deleteParticipant(id) {
      this.state.participants = this.state.participants.filter(function (p) { return p.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('delete_participant', { id: id });
      }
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

      if (this.mode === 'neon') {
        await apiPost('upsert_news', item);
      }
    },

    async deleteNews(id) {
      this.state.news = this.state.news.filter(function (n) { return n.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('delete_news', { id: id });
      }
    },

    async upsertShowBlock(item) {
      var idx = this.state.showBlocks.findIndex(function (b) { return b.id === item.id; });
      if (idx >= 0) this.state.showBlocks[idx] = item;
      else this.state.showBlocks.push(item);
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('upsert_show_block', item);
      }
    },

    async deleteShowBlock(id) {
      this.state.showBlocks = this.state.showBlocks.filter(function (b) { return b.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('delete_show_block', { id: id });
      }
    },

    async saveJuryBallot(userKey, userObj, pointsMap) {
      var ballot = {
        userKey: userKey,
        username: userObj.username,
        displayName: userObj.displayName || userObj.username,
        stage: this.state.settings.voting.activeStage || 'all',
        points: pointsMap,
        updatedAt: new Date().toISOString()
      };
      this.state.votes.jury[userKey] = ballot;
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('save_jury_vote', ballot);
      }
    },

    async saveTelevoteBallot(userKey, userObj, allocationsMap) {
      var ballot = {
        userKey: userKey,
        username: userObj.username,
        displayName: userObj.displayName || userObj.username,
        stage: this.state.settings.voting.activeStage || 'all',
        allocations: allocationsMap,
        updatedAt: new Date().toISOString()
      };
      this.state.votes.televote[userKey] = ballot;
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('save_televote', ballot);
      }
    },

    async resetAllVotes() {
      this.state.votes = { jury: {}, televote: {} };
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('reset_votes', {});
      }
    },

    async registerUser(username, password) {
      var clean = username.trim();
      var key = clean.toLowerCase();
      if (this.state.users[key]) return { ok: false, errorKey: 'errUserExists' };
      var userObj = {
        key: key,
        username: clean,
        displayName: clean,
        passwordHash: window.usbHashPassword(password),
        role: key === window.USB_CONFIG.ADMIN_USERNAME.toLowerCase() ? 'admin' : 'fan',
        authProvider: 'password',
        favorites: []
      };
      this.state.users[key] = userObj;
      writeLocalState(this.state);
      if (this.mode === 'neon') {
        await apiPost('upsert_user', userObj);
      }
      this.setSession(key);
      return { ok: true, user: userObj };
    },

    async authenticate(username, password) {
      var key = username.trim().toLowerCase();
      var u = this.state.users[key];
      if (!u || !u.passwordHash || u.passwordHash !== window.usbHashPassword(password)) {
        return { ok: false, errorKey: 'errInvalidCreds' };
      }
      u.key = key;
      this.setSession(key);
      return { ok: true, user: u };
    },

    async toggleFavorite(userKey, participantId) {
      var u = this.state.users[userKey];
      if (!u) return [];
      var favs = Array.isArray(u.favorites) ? u.favorites.slice() : [];
      var idx = favs.indexOf(participantId);
      if (idx >= 0) favs.splice(idx, 1);
      else favs.push(participantId);
      u.favorites = favs;
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('update_favorites', { userKey: userKey, favorites: favs });
      }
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
        votes: {
          jury: (parsed.votes && parsed.votes.jury) || {},
          televote: (parsed.votes && parsed.votes.televote) || {}
        },
        users: parsed.users && typeof parsed.users === 'object' ? parsed.users : this.state.users
      };
      next.settings.hero = Object.assign({}, base.settings.hero, (parsed.settings && parsed.settings.hero) || {});
      next.settings.brand = Object.assign({}, base.settings.brand, (parsed.settings && parsed.settings.brand) || {});
      next.settings.socials = Object.assign({}, base.settings.socials, (parsed.settings && parsed.settings.socials) || {});
      next.settings.voting = Object.assign({}, base.settings.voting, (parsed.settings && parsed.settings.voting) || {});
      this.state = ensureAdminUser(next);
      writeLocalState(this.state);

      if (this.mode === 'neon') {
        await apiPost('save_settings', this.state.settings);
        for (var i = 0; i < this.state.participants.length; i++) {
          await apiPost('upsert_participant', this.state.participants[i]);
        }
        for (var j = 0; j < this.state.news.length; j++) {
          await apiPost('upsert_news', this.state.news[j]);
        }
        for (var k = 0; k < this.state.showBlocks.length; k++) {
          await apiPost('upsert_show_block', this.state.showBlocks[k]);
        }
      }
    }
  };
})();
