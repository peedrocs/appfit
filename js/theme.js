// Tema claro/escuro. Script clássico carregado no <head> para aplicar o tema antes do primeiro desenho.
// Preferência: 'auto' (segue o sistema), 'light' ou 'dark'. Fica no localStorage para leitura síncrona.
(function () {
  var KEY = 'appfit.theme';
  var COLORS = { dark: '#0f1115', light: '#f2f3f7' };
  var mq = window.matchMedia('(prefers-color-scheme: light)');

  function get() {
    var v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  }

  function resolved(pref) {
    return pref === 'auto' ? (mq.matches ? 'light' : 'dark') : pref;
  }

  function setMeta(name, content) {
    var m = document.querySelector('meta[name="' + name + '"]');
    if (m) m.setAttribute('content', content);
  }

  function apply() {
    var t = resolved(get());
    document.documentElement.setAttribute('data-theme', t);
    setMeta('theme-color', COLORS[t]);
    // No iPhone, "black-translucent" deixa o relógio/bateria brancos: no tema claro usamos "default".
    setMeta('apple-mobile-web-app-status-bar-style', t === 'light' ? 'default' : 'black-translucent');
  }

  function set(pref) {
    if (pref === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, pref);
    apply();
  }

  if (mq.addEventListener) mq.addEventListener('change', apply);
  else if (mq.addListener) mq.addListener(apply);

  window.appTheme = { get: get, set: set };
  apply();
})();
