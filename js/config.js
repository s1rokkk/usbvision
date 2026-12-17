/* ==========================================================================
   USBVISION Song Contest — Configuration
   ========================================================================== */

window.USB_CONFIG = {
  ADMIN_USERNAME: 's1rok_k',
  DEFAULT_ADMIN_PASSWORD: 'admin2027',
  DEFAULT_EDITION: 'Host City 2027',
  DEFAULT_LOGO_PATH: './assets/logo.png',
  HEART_ICON_URL: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Eurovision_Song_Contest_heart_white.svg/3840px-Eurovision_Song_Contest_heart_white.svg.png?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail',

  // Leave empty when deploying on Vercel (keys are loaded from /api/config).
  // For static hosting without serverless functions, you can paste public keys here.
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  // Enter your Telegram Bot username (without @) here, in Vercel env, or in Admin Settings
  TELEGRAM_BOT_USERNAME: '',

  // Jury points: 1-8, 10, 12 WITHOUT 3 and 5 (8 countries total)
  JURY_POINTS: [12, 10, 8, 7, 6, 4, 2, 1],

  // Televote rules: 8 votes distributed among 3 countries
  TELEVOTE_MAX_VOTES: 8,
  TELEVOTE_REQUIRED_COUNTRIES: 3
};

// Compact synchronous hash (works on old devices and file://)
window.usbHashPassword = function usbHashPassword(str) {
  var input = 'usbvision_v1::' + String(str || '');
  var h1 = 0xdeadbeef ^ input.length;
  var h2 = 0x41c6ce57 ^ input.length;
  for (var i = 0; i < input.length; i++) {
    var ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 'h1_' + (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
};
