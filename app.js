(function () {
  'use strict';

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(function () {
        return true;
      }, function () {
        return fallbackCopy(text);
      });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function showStatus(message) {
    var status = document.getElementById('copyStatus');
    if (!status) return;
    status.textContent = message;
    window.clearTimeout(showStatus.timer);
    showStatus.timer = window.setTimeout(function () {
      status.textContent = '';
    }, 2600);
  }

  function initCopy() {
    var controls = document.querySelectorAll('[data-copy], [data-copy-target]');
    Array.prototype.forEach.call(controls, function (button) {
      button.addEventListener('click', function () {
        var text = '';
        var targetId = button.getAttribute('data-copy-target');
        if (targetId) {
          var target = document.getElementById(targetId);
          text = target ? target.textContent : '';
        } else {
          text = button.getAttribute('data-copy') || '';
        }
        text = String(text || '').trim();
        if (!text) return;

        var initial = button.getAttribute('data-label') || button.textContent;
        button.setAttribute('data-label', initial);
        copyText(text).then(function (ok) {
          if (ok) {
            button.textContent = 'Скопировано';
            showStatus('Скопировано в буфер обмена');
          } else {
            button.textContent = 'Не удалось';
            showStatus('Не удалось скопировать — выделите текст вручную');
          }
          window.setTimeout(function () {
            button.textContent = initial;
          }, 1600);
        });
      });
    });
  }

  function initNav() {
    var toggle = document.getElementById('navToggle');
    var nav = document.getElementById('headerNav');
    if (!toggle || !nav) return;

    function close() {
      toggle.setAttribute('aria-expanded', 'false');
      nav.classList.remove('open');
      document.body.classList.remove('nav-open');
    }

    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      nav.classList.toggle('open', open);
      document.body.classList.toggle('nav-open', open);
    });

    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (link) {
      link.addEventListener('click', function () {
        if (link.getAttribute('href').charAt(0) === '#') close();
      });
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        close();
        toggle.focus();
      }
    });
  }

  function initProgress() {
    var bar = document.getElementById('readingProgress');
    if (!bar) return;

    function update() {
      var doc = document.documentElement;
      var scrollable = doc.scrollHeight - window.innerHeight;
      var ratio = scrollable > 0 ? window.scrollY / scrollable : 0;
      bar.style.width = Math.max(0, Math.min(1, ratio)) * 100 + '%';
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function initSpy() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.toc-nav a[href^="#"]'));
    if (!links.length) return;

    var entries = [];
    links.forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      var section = document.getElementById(id);
      if (section) entries.push({ link: link, section: section });
    });
    if (!entries.length) return;

    function update() {
      var doc = document.documentElement;
      var marker = window.scrollY + (window.innerHeight || doc.clientHeight) * 0.28 + 80;
      var current = entries[0];

      entries.forEach(function (item) {
        var top = item.section.getBoundingClientRect().top + window.scrollY;
        if (top <= marker) current = item;
      });

      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) {
        current = entries[entries.length - 1];
      }

      entries.forEach(function (item) {
        item.link.classList.toggle('active', item === current);
      });
    }

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function initFaqSingleOpen() {
    var items = document.querySelectorAll('.faq-list details');
    Array.prototype.forEach.call(items, function (item) {
      item.addEventListener('toggle', function () {
        if (!item.open) return;
        Array.prototype.forEach.call(items, function (other) {
          if (other !== item) other.open = false;
        });
      });
    });
  }

  initCopy();
  initNav();
  initProgress();
  initSpy();
  initFaqSingleOpen();
})();
