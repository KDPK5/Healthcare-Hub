(function () {
  var B = null;
  function bridge() {
    try { B = B || window.__hhV36 || null; } catch (e) { }
    return B;
  }
  function waitB() {
    return new Promise(function (ok, no) {
      var n = 0;
      (function t() {
        if (bridge()) return ok(B);
        if (++n > 100) return no(new Error('no bridge'));
        setTimeout(t, 50);
      })();
    });
  }

  var ready = false, de = document.documentElement;
  function snap(p) {
    return bridge().get(p).then(function (r) {
      return { exists: !!r.exists, data: function () { return r.data; } };
    });
  }
  var db = {
    doc: function (p) {
      return {
        get: function () {
          return snap(p).then(function (s) {
            if (p === 'demo/meta' && !s.exists) ready = true;
            return s;
          });
        },
        set: function (d) {
          return ready ? bridge().put(p, d) : Promise.resolve();
        },
        onSnapshot: function (cb, err) {
          var on = true, last = null;
          ready = true;
          var lk = function () { if (window.__hhLinkLoad) return window.__hhLinkLoad(); };
          (function tick() {
            if (!on) return;
            snap(p).then(function (s) {
              var v = s.exists ? JSON.stringify(s.data()) : '';
              if (v !== last) {
                last = v;
                cb(s);
                setTimeout(lk, 1500);
              }
            }, function (e) { if (err) err(e); }).then(function () {
              if (on) setTimeout(tick, 3000);
            });
          })();
          return function () { on = false; };
        }
      };
    }
  };
  window.claude = {
    use: function (k) {
      return k === 'db' ? waitB().then(function () { return db; }) : Promise.reject(new Error('not available'));
    }
  };

  window.__hhAttachSignOut = function () {
    waitB().then(function () {
      var me = document.querySelector('.me');
      if (!me || !bridge().signOut || document.getElementById('hhSignOut')) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'hhSignOut';
      b.className = 'ant-btn ant-btn-default ant-btn-color-default ant-btn-variant-outlined';
      b.textContent = 'Sign out';
      b.style.marginLeft = '8px';
      b.onclick = function () { bridge().signOut(); };
      me.parentNode.insertBefore(b, me.nextSibling);
    }, function () { });
  };

  var st = document.createElement('style');
  st.textContent = '#shB{display:none!important}.viewas{display:none!important}';
  de.appendChild(st);
})();

(function () {
  var B = null, H = null, L = { on: false, meta: {}, snap: {}, q: Promise.resolve(), act: null };
  function ready() {
    try { B = window.__hhV36 || null; } catch (e) { B = null; }
    H = window.__HH;
    return !!(B && H && H.S);
  }
  function recs(k) {
    var m = L.meta[k], v = H.S[k];
    if (!m) return {};
    if (m.shape === 'value') return v === undefined || v === null ? {} : { _: v };
    if (!v) return {};
    if (m.shape === 'map') return typeof v === 'object' && !Array.isArray(v) ? v : {};
    if (!Array.isArray(v)) return {};
    var o = {};
    v.forEach(function (r) { if (r && typeof r === 'object') { var kid = r[m.idField] !== undefined ? r[m.idField] : Object.keys(o).length; o[String(kid)] = r; } });
    return o;
  }
  function snap(k) {
    var o = {}, r = recs(k);
    for (var id in r) o[id] = JSON.stringify(r[id]);
    L.snap[k] = o;
  }
  function overlay(d) {
    for (var k in d) {
      H.S[k] = d[k];
      snap(k);
      if (k === 'veh') H.veh();
    }
  }
  function hasSeed(v) {
    if (v == null) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.keys(v).length > 0;
    return true;
  }
  function load() {
    if (!ready()) return Promise.resolve();
    return B.state(H.TODAY).then(function (r) {
      (r.connected || []).forEach(function (c) { L.meta[c.key] = c; });
      if (!B.viewAs && r.me) H.me(r.me.name, r.me.initials, r.me.staffNo);
      if (!r.needsImport || !r.needsImport.length) {
        overlay(r.data);
        L.on = true;
        H.rr();
        return;
      }
      var seed;
      try { seed = JSON.parse(JSON.stringify(H.S)); } catch (e) { seed = H.S; }
      var useful = r.needsImport.some(function (k) { return hasSeed(seed[k]); });
      overlay(r.data);
      L.on = true;
      H.rr();
      if (!useful) return;
      return B.importData({ today: H.TODAY, data: seed }).then(function (x) {
        overlay(x.data);
        H.rr();
      }, function (e) {
        H.toast('<b>Not fully imported</b> · ' + String((e && e.detail) || 'some saved records could not move in').replace(/</g, '&lt;'));
      });
    });
  }
  function diff() {
    var ch = [];
    for (var k in L.meta) {
      var cur = recs(k), old = L.snap[k] || {}, id;
      for (id in cur) {
        var j = JSON.stringify(cur[id]);
        if (old[id] !== j) ch.push({ key: k, id: id, before: old[id] ? JSON.parse(old[id]) : null, after: JSON.parse(j) });
      }
      for (id in old) {
        if (!(id in cur)) ch.push({ key: k, id: id, before: JSON.parse(old[id]), after: null });
      }
    }
    return ch;
  }
  function send() {
    if (!L.on) return;
    var ch = diff();
    if (!ch.length) return;
    var act = L.act;
    return B.sync({ act: act, today: H.TODAY, changes: ch }).then(function (r) {
      overlay(r.data);
      H.rr();
    }, function (e) {
      H.toast('<b>Not saved</b> · ' + String((e && e.detail) || 'the server refused this change').replace(/</g, '&lt;'));
      return load();
    });
  }
  window.__hhOnSave = function () { L.q = L.q.then(send, send); };
  window.__hhLinkLoad = function () { L.q = L.q.then(load, load); return L.q; };
  function refreshLedger() {
    if (B && B.call) {
      return B.call('GET', '/ledger').then(function (r) {
        if (r && Array.isArray(r.entries) && window.__hhLoadServerLedger) {
          window.__hhLoadServerLedger(r.entries);
        }
      }).catch(function () { });
    }
  }
  window.__hhRefreshLedger = refreshLedger;
  function armLedger() {
    if (window.__hhLedgerArmed) return;
    window.__hhLedgerArmed = true;
    window.__hhOnLedger = function (mod, act, rec) {
      try {
        ready();
        if (B && B.activity && L.on) {
          Promise.resolve(B.activity({ mod: String(mod || 'General'), act: String(act || ''), rec: String(rec || '') }))
            .then(function () { refreshLedger(); })
            .catch(function () { });
        }
      } catch (e) { }
    };
    refreshLedger();
  }
  var _load = load;
  load = function () {
    return Promise.resolve(_load()).then(function (x) { armLedger(); return x; }, function (e) { armLedger(); throw e; });
  };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest && e.target.closest('[data-act]');
    if (a) L.act = a.getAttribute('data-act');
  }, true);
})();
