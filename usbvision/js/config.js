/* ==========================================================================
   USBVISION Song Contest — Configuration
   ========================================================================== */

window.USB_CONFIG = {
  ADMIN_USERNAME: 's1rok_k',
  DEFAULT_ADMIN_PASSWORD: 'admin2027',
  DEFAULT_EDITION: 'USBVISION 2027',
  DEFAULT_LOGO_PATH: './assets/logo.png',
  HEART_ICON_URL: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/73/Eurovision_Song_Contest_heart_white.svg/3840px-Eurovision_Song_Contest_heart_white.svg.png?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail'
};

// Компактный синхронный хэш (работает на старых устройствах и по file://)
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
