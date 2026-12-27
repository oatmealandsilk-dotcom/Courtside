/*
 * The plain pages' look (home, terms, privacy, support, confirmed): Clean or Night, following the
 * device until someone picks one (Dec 24, owner: "On the website everything should be clean dark or
 * whatever it default phone is. Like Instagram does"). The same site as the web app, so the same
 * saved choice: keep in step with readStored in src/theme/ThemeProvider.tsx. Loaded in the head,
 * before anything is drawn, so a page never opens in the wrong look.
 */
(function () {
  var root = document.documentElement;
  var device = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function save(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  // 'clean', 'night' or 'device'.
  function picked() {
    if (read('courtside-theme') === 'night') return 'night';
    // Without the mark, "off" was decided for this browser before Dec 24, not picked.
    return read('courtside-web-look') === '1' && read('courtside-theme-auto-dark') === '0' ? 'clean' : 'device';
  }
  var choice = picked();
  function show() {
    var night = choice === 'night' || (choice === 'device' && !!device && device.matches);
    root.dataset.theme = night ? 'night' : 'clean';
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute('content', night ? '#0F1412' : '#FFFFFF');
  }
  show();
  if (device && device.addEventListener) device.addEventListener('change', show);

  window.courtsideLook = {
    picked: function () { return choice; },
    pick: function (name) {
      choice = name;
      save('courtside-theme', name === 'night' ? 'night' : 'clean');
      save('courtside-theme-auto-dark', name === 'device' ? '1' : '0');
      save('courtside-web-look', '1');
      show();
    },
  };
})();
