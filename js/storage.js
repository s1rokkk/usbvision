/* ==========================================================================
   USBVISION Song Contest — Unified Data Layer (Supabase PostgreSQL + Local)
   Automatically connects to Supabase when SUPABASE_URL & SUPABASE_ANON_KEY
   are configured via Vercel Environment Variables (/api/config) or config.js.
   Falls back cleanly to localStorage if no database keys are set yet.
   ========================================================================== */

(function () {
  var LS_KEY = 'usbvision_db_v3';
  var SESSION_KEY = 'usbvision_session_v3';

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

  window.USB_DB = {
    mode: 'local', // 'local' | 'supabase'
    supabaseUrl: '',
    supabaseAnonKey: '',
    telegramBotUsername: '',
    state: readLocalState(),

    async init() {
      var cfg = window.USB_CONFIG || {};
      this.supabaseUrl = (cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
      this.supabaseAnonKey = (cfg.SUPABASE_ANON_KEY || '').trim();
      this.telegramBotUsername = (cfg.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@+/, '');

      // Load public config from Vercel Serverless Function (/api/config)
      if (!this.supabaseUrl && window.location && window.location.protocol.indexOf('http') === 0) {
        try {
          var res = await fetch('/api/config', { cache: 'no-store' });
          if (res.ok) {
            var env = await res.json();
            if (env && env.supabaseUrl && env.supabaseAnonKey) {
              this.supabaseUrl = env.supabaseUrl.replace(/\/+$/, '');
              this.supabaseAnonKey = env.supabaseAnonKey;
            }
            if (env && env.telegramBotUsername) {
              this.telegramBotUsername = env.telegramBotUsername.replace(/^@+/, '');
            }
          }
        } catch (e) {
          // Static / offline environment — use localStorage
        }
      }

      if (this.supabaseUrl && this.supabaseAnonKey) {
        this.mode = 'supabase';
        try {
          await this.syncFromSupabase();
        } catch (e) {
          console.warn('Supabase sync failed, falling back to local cache:', e);
          this.mode = 'local';
        }
      }

      // Apply env Telegram Bot username if brand setting is empty
      if (this.telegramBotUsername && !this.state.settings.brand.telegramBotUsername) {
        this.state.settings.brand.telegramBotUsername = this.telegramBotUsername;
      }

      return this.state;
    },

    _headers(extra) {
      return Object.assign({
        'apikey': this.supabaseAnonKey,
        'Authorization': 'Bearer ' + this.supabaseAnonKey,
        'Content-Type': 'application/json'
      }, extra || {});
    },

    async _sbRequest(path, options) {
      var opts = options || {};
      var res = await fetch(this.supabaseUrl + '/rest/v1/' + path, {
        method: opts.method || 'GET',
        headers: this._headers(opts.headers),
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
      if (!res.ok) {
        var text = await res.text();
        throw new Error('Supabase HTTP ' + res.status + ': ' + text);
      }
      var ct = res.headers.get('content-type') || '';
      return ct.indexOf('application/json') !== -1 ? res.json() : null;
    },

    async syncFromSupabase() {
      var results = await Promise.all([
        this._sbRequest('site_settings?id=eq.main&select=*'),
        this._sbRequest('participants?select=*&order=sort_order.asc,created_at.desc'),
        this._sbRequest('news?select=*&order=created_at.desc'),
        this._sbRequest('show_blocks?select=*&order=sort_order.asc,created_at.asc'),
        this._sbRequest('usbfan_users?select=*'),
        this._sbRequest('jury_votes?select=*'),
        this._sbRequest('televote_votes?select=*')
      ]);

      var base = createEmptyState();
      var rowSettings = results[0] && results[0][0];
      if (rowSettings) {
        base.settings.hero = Object.assign({}, base.settings.hero, rowSettings.hero || {});
        base.settings.brand = Object.assign({}, base.settings.brand, rowSettings.brand || {});
        base.settings.socials = Object.assign({}, base.settings.socials, rowSettings.socials || {});
        base.settings.voting = Object.assign({}, base.settings.voting, rowSettings.voting || {});
        if (rowSettings.admin_password_hash) {
          base.settings.adminPasswordHash = rowSettings.admin_password_hash;
        }
      }

      base.participants = (results[1] || []).map(function (r) {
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

      base.news = (results[2] || []).map(function (r) {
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

      base.showBlocks = (results[3] || []).map(function (r) {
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
      (results[4] || []).forEach(function (u) {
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
      (results[5] || []).forEach(function (jv) {
        base.votes.jury[jv.user_key] = {
          userKey: jv.user_key,
          username: jv.username,
          displayName: jv.display_name || jv.username,
          stage: jv.stage || 'all',
          points: jv.points || {},
          updatedAt: jv.updated_at || ''
        };
      });
      (results[6] || []).forEach(function (tv) {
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

    async _syncSettingsRow() {
      if (this.mode !== 'supabase') return;
      await this._sbRequest('site_settings?on_conflict=id', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: {
          id: 'main',
          hero: this.state.settings.hero,
          brand: this.state.settings.brand,
          socials: this.state.settings.socials,
          voting: this.state.settings.voting,
          admin_password_hash: this.state.settings.adminPasswordHash,
          updated_at: new Date().toISOString()
        }
      });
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
      await this._syncSettingsRow();
    },

    async saveVotingConfig(votingPatch) {
      this.state.settings.voting = Object.assign({}, this.state.settings.voting, votingPatch);
      writeLocalState(this.state);
      await this._syncSettingsRow();
    },

    async upsertParticipant(item) {
      var idx = this.state.participants.findIndex(function (p) { return p.id === item.id; });
      if (idx >= 0) this.state.participants[idx] = item;
      else this.state.participants.unshift(item);
      writeLocalState(this.state);

      if (this.mode === 'supabase') {
        await this._sbRequest('participants?on_conflict=id', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: {
            id: item.id,
            country: item.country,
            flag: item.flag || '',
            artist: item.artist,
            song: item.song,
            stage: item.stage || 'sf1',
            image: item.image || '',
            bio: item.bio || '',
            youtube_url: item.youtubeUrl || ''
          }
        });
      }
    },

    async deleteParticipant(id) {
      this.state.participants = this.state.participants.filter(function (p) { return p.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'supabase') {
        await this._sbRequest('participants?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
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

      if (this.mode === 'supabase') {
        if (item.featured) {
          await this._sbRequest('news?featured=eq.true', {
            method: 'PATCH',
            body: { featured: false }
          });
        }
        await this._sbRequest('news?on_conflict=id', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: {
            id: item.id,
            title: item.title,
            category: item.category || 'News',
            date_label: item.dateLabel || '',
            excerpt: item.excerpt || '',
            body: item.body || '',
            image: item.image || '',
            featured: !!item.featured
          }
        });
      }
    },

    async deleteNews(id) {
      this.state.news = this.state.news.filter(function (n) { return n.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'supabase') {
        await this._sbRequest('news?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
      }
    },

    async upsertShowBlock(item) {
      var idx = this.state.showBlocks.findIndex(function (b) { return b.id === item.id; });
      if (idx >= 0) this.state.showBlocks[idx] = item;
      else this.state.showBlocks.push(item);
      writeLocalState(this.state);

      if (this.mode === 'supabase') {
        await this._sbRequest('show_blocks?on_conflict=id', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: {
            id: item.id,
            section: item.section || 'schedule',
            badge: item.badge || '',
            title: item.title,
            subtitle: item.subtitle || '',
            content: item.content || ''
          }
        });
      }
    },

    async deleteShowBlock(id) {
      this.state.showBlocks = this.state.showBlocks.filter(function (b) { return b.id !== id; });
      writeLocalState(this.state);
      if (this.mode === 'supabase') {
        await this._sbRequest('show_blocks?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
      }
    },

    // --- Voting Persistence ---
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

      if (this.mode === 'supabase') {
        await this._sbRequest('jury_votes?on_conflict=user_key', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: {
            user_key: ballot.userKey,
            username: ballot.username,
            display_name: ballot.displayName,
            stage: ballot.stage,
            points: ballot.points,
            updated_at: ballot.updatedAt
          }
        });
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

      if (this.mode === 'supabase') {
        await this._sbRequest('televote_votes?on_conflict=user_key', {
          method: 'POST',
          headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
          body: {
            user_key: ballot.userKey,
            username: ballot.username,
            display_name: ballot.displayName,
            stage: ballot.stage,
            allocations: ballot.allocations,
            updated_at: ballot.updatedAt
          }
        });
      }
    },

    async resetAllVotes() {
      this.state.votes = { jury: {}, televote: {} };
      writeLocalState(this.state);

      if (this.mode === 'supabase') {
        await Promise.all([
          this._sbRequest('jury_votes?user_key=neq.__none__', { method: 'DELETE' }),
          this._sbRequest('televote_votes?user_key=neq.__none__', { method: 'DELETE' })
        ]);
      }
    },

    // --- Auth (Username/Password + Telegram) ---
    async _upsertUserRow(userObj) {
      if (this.mode !== 'supabase') return;
      await this._sbRequest('usbfan_users?on_conflict=user_key', {
        method: 'POST',
        headers: { 'Prefer': 'resolution=merge-duplicates,return=minimal' },
        body: {
          user_key: userObj.key,
          username: userObj.username,
          display_name: userObj.displayName || userObj.username,
          password_hash: userObj.passwordHash || null,
          role: userObj.role || 'fan',
          auth_provider: userObj.authProvider || 'password',
          telegram_id: userObj.telegramId || null,
          photo_url: userObj.photoUrl || '',
          favorites: Array.isArray(userObj.favorites) ? userObj.favorites : []
        }
      });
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
      await this._upsertUserRow(userObj);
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

    async loginWithTelegram(tgUser) {
      var tgUsername = (tgUser.username || '').trim();
      var adminName = window.USB_CONFIG.ADMIN_USERNAME.toLowerCase();
      var isTgAdmin = tgUsername && tgUsername.toLowerCase() === adminName;
      var key = isTgAdmin ? adminName : ('tg_' + String(tgUser.id));
      var existing = this.state.users[key] || {};
      var fullName = [tgUser.first_name || '', tgUser.last_name || ''].join(' ').trim();

      var userObj = Object.assign({}, existing, {
        key: key,
        username: tgUsername || ('tg_' + tgUser.id),
        displayName: fullName || (tgUsername ? '@' + tgUsername : 'Telegram User'),
        telegramId: String(tgUser.id),
        photoUrl: tgUser.photo_url || existing.photoUrl || '',
        role: isTgAdmin ? 'admin' : (existing.role || 'fan'),
        authProvider: 'telegram',
        favorites: Array.isArray(existing.favorites) ? existing.favorites : []
      });

      this.state.users[key] = userObj;
      writeLocalState(this.state);
      await this._upsertUserRow(userObj);
      this.setSession(key);
      return userObj;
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

      if (this.mode === 'supabase') {
        await this._sbRequest('usbfan_users?user_key=eq.' + encodeURIComponent(userKey), {
          method: 'PATCH',
          body: { favorites: favs }
        });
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

      if (this.mode === 'supabase') {
        await this._syncSettingsRow();
        for (var i = 0; i < this.state.participants.length; i++) {
          await this.upsertParticipant(this.state.participants[i]);
        }
        for (var j = 0; j < this.state.news.length; j++) {
          await this.upsertNews(this.state.news[j]);
        }
        for (var k = 0; k < this.state.showBlocks.length; k++) {
          await this.upsertShowBlock(this.state.showBlocks[k]);
        }
      }
    }
  };
})();
