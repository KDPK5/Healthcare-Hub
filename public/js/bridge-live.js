/* Live HTTP + PostgreSQL Bridge for Healthcare Hub UK (Strict Authenticated Mode) */
(function () {
  'use strict';

  (function syncInitialVisualScheme() {
    try {
      var defTh = document.documentElement.getAttribute('data-default-theme') || 'light';
      var th = window.localStorage.getItem('hh_cyber_theme_v2_' + defTh) || defTh;
      var pal = window.localStorage.getItem('hh_cyber_pal_v1') || 'pro-v36-blue';
      var ui = window.localStorage.getItem('hh_ui_style_v1') || 'v36-core';
      var fn = window.localStorage.getItem('hh_ui_font_v1') || 'ibm-plex';
      document.documentElement.classList.toggle('dark', th === 'dark');
      document.documentElement.setAttribute('data-pal', pal);
      document.documentElement.setAttribute('data-ui', ui);
      document.documentElement.setAttribute('data-font', fn);
    } catch (_e) {
      /* ignore storage errors */
    }
  })();

  var AUTH_TOKEN = null;
  var ME_USER = null;
  var APP_BOOTED = false;

  function ApiError(status, code, detail) {
    this.status = status;
    this.code = code || 'API_ERROR';
    this.detail = detail || 'Request failed';
    this.message = this.detail;
  }

  function apiFetch(method, path, body, extraHeaders) {
    var headers = Object.assign({}, extraHeaders || {});
    if (!(body instanceof FormData) && body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (AUTH_TOKEN) {
      headers['Authorization'] = 'Bearer ' + AUTH_TOKEN;
    }
    var url = path.indexOf('/api/') === 0 ? path : '/api/v1' + path;
    return fetch(url, {
      method: method,
      headers: headers,
      credentials: 'same-origin',
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body)
    }).then(function (res) {
      if (res.status === 401 && path.indexOf('/auth/') === -1) {
        showLoginGate('Your session has expired. Please sign in again.');
      }
      var ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok) {
        if (ct.indexOf('application/json') >= 0) {
          return res.json().then(function (err) {
            throw new ApiError(res.status, err.code, err.detail);
          });
        }
        return res.text().then(function (t) {
          throw new ApiError(res.status, 'HTTP_' + res.status, t || res.statusText);
        });
      }
      if (ct.indexOf('application/json') >= 0) return res.json();
      return res.blob();
    });
  }

  function installBridge(user) {
    ME_USER = user;
    window.__hhV36 = {
      role: user.role,
      viewAs: false, // Strict auth mode: View-as switcher disabled
      perms: user.perms || [],
      meId: user.id,
      meName: user.name,
      staffId: user.staffId || null,
      orgId: user.orgId,
      orgName: user.orgName || 'Healthcare Hub UK',
      signOut: function () {
        return apiFetch('POST', '/auth/logout').catch(function () {}).then(function () {
          AUTH_TOKEN = null;
          ME_USER = null;
          window.location.reload();
        });
      },
      get: function (docPath) {
        return apiFetch('GET', '/kv/' + encodeURIComponent(docPath));
      },
      put: function (docPath, data) {
        return apiFetch('PUT', '/kv/' + encodeURIComponent(docPath), { data: data });
      },
      state: function (today) {
        return apiFetch('GET', '/state?today=' + encodeURIComponent(today || ''));
      },
      importData: function (payload) {
        return apiFetch('POST', '/state/import', payload || {});
      },
      sync: function (payload) {
        return apiFetch('POST', '/state/sync', payload || {});
      },
      activity: function (payload) {
        return apiFetch('POST', '/activity', payload || {});
      },
      call: function (method, path, body, version) {
        var headers = {};
        if (version !== undefined && version !== null) {
          headers['If-Match'] = String(version);
        }
        return apiFetch(String(method || 'GET').toUpperCase(), String(path || '/'), body, headers);
      },
      upload: function (file, opts) {
        var fd = new FormData();
        fd.append('file', file);
        if (opts && opts.title) fd.append('title', opts.title);
        if (opts && opts.instanceIds) fd.append('instanceIds', JSON.stringify(opts.instanceIds));
        if (opts && opts.exp) fd.append('exp', opts.exp);
        if (opts && opts.note) fd.append('note', opts.note);
        return apiFetch('POST', '/evidence', fd);
      },
      download: function (path) {
        return apiFetch('GET', String(path || ''));
      }
    };
  }

  function removeLoginGate() {
    var el = document.getElementById('hhLoginGate');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function bootWithUser(user) {
    installBridge(user);
    document.body.classList.add('hh-authenticated');
    removeLoginGate();
    if (!APP_BOOTED && typeof window.__hhBootApp === 'function') {
      APP_BOOTED = true;
      window.__hhBootApp();
      if (typeof window.__hhLinkLoad === 'function') {
        window.__hhLinkLoad();
      }
    }
  }

  function showLoginGate(noticeMsg) {
    var existing = document.getElementById('hhLoginGate');
    if (existing) {
      var errEl = existing.querySelector('#hhLoginErr');
      if (errEl && noticeMsg) {
        errEl.textContent = noticeMsg;
        errEl.hidden = false;
      }
      return;
    }

    var wrap = document.createElement('div');
    wrap.id = 'hhLoginGate';
    wrap.className = 'hh-login-gate';
    wrap.innerHTML =
      '<div class="hh-login-card" role="dialog" aria-modal="true" aria-labelledby="hhLoginTitle">' +
      '  <div class="hh-login-brand">' +
      '    <span class="hh-login-badge">CQC · STRICT SESSION</span>' +
      '    <h1 id="hhLoginTitle">Healthcare Hub UK</h1>' +
      '    <p>Sign in with your operational role credentials. Actions are audited and access is enforced server-side.</p>' +
      '  </div>' +
      '  <form id="hhLoginForm" class="hh-login-form" novalidate>' +
      '    <label class="hh-login-lbl">Work email' +
      '      <input id="hhLoginEmail" type="email" autocomplete="username" placeholder="vance@healthcarehub.uk" required />' +
      '    </label>' +
      '    <label class="hh-login-lbl">Password' +
      '      <input id="hhLoginPass" type="password" autocomplete="current-password" placeholder="Enter your password" required />' +
      '    </label>' +
      '    <div id="hhLoginErr" class="hh-login-err"' + (noticeMsg ? '' : ' hidden') + '>' + (noticeMsg || '') + '</div>' +
      '    <button id="hhLoginSubmit" type="submit" class="hh-login-btn">Sign in to Healthcare Hub</button>' +
      '  </form>' +
      '  <div class="hh-login-hint">' +
      '    <span>Seed roles available after <code>npm run db:setup</code>:</span>' +
      '    <div class="hh-login-chips">' +
      '      <button type="button" class="hh-quick-fill" data-email="vance@healthcarehub.uk">Registered Manager</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="jenkins@healthcarehub.uk">HR Lead</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="evans@healthcarehub.uk">Fleet Lead</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="price@healthcarehub.uk">Governance</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="morgan@healthcarehub.uk">Crew (Alex)</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="reed@healthcarehub.uk">Candidate (Jordan)</button>' +
      '      <button type="button" class="hh-quick-fill" data-email="whitmore@cqc-audit.uk">Auditor (RO)</button>' +
      '    </div>' +
      '  </div>' +
      '</div>';

    document.body.appendChild(wrap);

    var quickBtns = wrap.querySelectorAll('.hh-quick-fill');
    for (var i = 0; i < quickBtns.length; i++) {
      quickBtns[i].addEventListener('click', function (e) {
        var em = e.currentTarget.getAttribute('data-email');
        wrap.querySelector('#hhLoginEmail').value = em || '';
        wrap.querySelector('#hhLoginPass').focus();
      });
    }

    var form = wrap.querySelector('#hhLoginForm');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = wrap.querySelector('#hhLoginEmail').value.trim();
      var password = wrap.querySelector('#hhLoginPass').value;
      var errEl = wrap.querySelector('#hhLoginErr');
      var btn = wrap.querySelector('#hhLoginSubmit');
      errEl.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Verifying session...';

      apiFetch('POST', '/auth/login', { email: email, password: password })
        .then(function (data) {
          AUTH_TOKEN = data.token || null;
          bootWithUser(data.user);
        })
        .catch(function (err) {
          errEl.textContent = err.detail || 'Sign in failed';
          errEl.hidden = false;
          btn.disabled = false;
          btn.textContent = 'Sign in to Healthcare Hub';
        });
    });
  }

  function startSessionCheck() {
    apiFetch('GET', '/auth/me')
      .then(function (res) {
        if (res && res.user) {
          bootWithUser(res.user);
        } else {
          showLoginGate();
        }
      })
      .catch(function () {
        showLoginGate();
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startSessionCheck);
  } else {
    startSessionCheck();
  }
})();
