    /* v36 API extension core — plain ES2019, no imports. Concatenated by build-v36-app.mjs. */
    (function () {
      'use strict';
      var INTERNAL = 'Internal measure — not a CQC rating';
      var HQ_LABELS = {
        q01: 'Have you been absent from work in the last 12 months due to sickness?',
        q01Days: 'Total number of days absent',
        q02: 'Have you ever left or retired from a job for medical reasons?',
        q03: 'Have you ever had any illness that may have been caused by or made worse by your work?',
        q04: 'Do you consider yourself to have a disability?',
        q06: 'Are you having any treatment or investigation?',
        q07: 'Are you waiting for any treatment or investigation?',
        q08: 'Do you have any eyesight problems not corrected by glasses or lenses?',
        q09: 'Do you have any hearing problems not corrected with a hearing aid?',
        q10: 'Do you have any difficulty in standing, bending, lifting or any other movements?',
        q11: 'Have you ever had any back, shoulder, arm and wrist or neck pain lasting more than four days?',
        q12: 'Have you ever had any problems with your joints, including pain, swelling or stiffness?',
        q13: 'Have you ever abused drugs, alcohol or other substances?',
        q14: 'Have you ever had seizures, epilepsy, blackouts, sudden dizziness or loss of consciousness?',
        q15: 'Do you have any allergies, for example latex?',
        q16: 'Have you ever had asthma, bronchitis or chest problems?',
        q17: 'Have you ever had treatment for tuberculosis (TB)?',
        q18: 'In the last 12 months have you had a cough for more than 3 weeks, ever coughed up blood or had any unexpected weight loss or fever?',
        q19: 'Have you ever had jaundice?',
        q20: 'Have you ever had diabetes, thyroid or gland problems?',
        q21: 'Have you ever been infected by one or more blood-borne viruses (hepatitis B, C or HIV)?',
        q22: 'Have you ever been infected by MRSA?',
        q23: 'Do you have high blood pressure or heart problems?',
        q24: 'Do you have any other medical conditions?',
      };
      var DRIVE_ITEMS = [
        ['VEHICLE_CONDITION_CHECK', 'Vehicle condition check'],
        ['STARTING_OFF', 'Starting off procedure'],
        ['CLUTCH_CONTROL', 'Clutch control'],
        ['ACCELERATOR', 'Use of accelerator'],
        ['GEARS', 'Use of gears'],
        ['BRAKES', 'Use of brakes'],
        ['STEERING', 'Steering'],
        ['MIRRORS', 'Use of mirrors'],
        ['SIGNALLING', 'Signalling'],
        ['POSITIONING', 'Positioning'],
        ['SPEED', 'Speed – limits and progress'],
        ['OBSERVATIONS', 'Observations'],
        ['HAZARD_AWARENESS', 'Hazard awareness'],
        ['PLANNING_AHEAD', 'Planning ahead'],
        ['OVERTAKING', 'Overtaking'],
        ['RESTRAINT', 'Restraint'],
        ['MANOEUVRING', 'Manoeuvring'],
        ['COURTESY', 'Courtesy and consideration'],
        ['CONCENTRATION', 'Concentration'],
        ['HIGHWAY_CODE', 'Highway Code knowledge'],
      ];
      var INTERVIEW_FACTORS = [
        ['ATTIRE_SPEECH', 'Attire / speech'],
        ['FLEXIBILITY', 'Flexibility of hours'],
        ['CQC_KNOWLEDGE', 'CQC knowledge'],
        ['TEAMWORK', 'Working as a team'],
        ['JOB_KNOWLEDGE', 'Job knowledge and skills'],
        ['EXPERIENCE_CQC', 'Overall experience / CQC'],
        ['OVERALL', 'Overall impression / experience'],
      ];

      window.__hhExtModules = window.__hhExtModules || [];

      window.__hhExtInstall = function (X) {
        var bridge = null;
        try {
          bridge = window.__hhV36;
        } catch (_e) {
          bridge = null;
        }
        if (!bridge || !bridge.call) return;

        var cache = {};
        var LOADING = { __hhLoading: 1 };
        var staffMap = null;
        var staffMapP = null;

        function H(s) {
          return X.H ? X.H(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/</g, '&lt;');
        }
        function detailOf(e) {
          if (!e) return 'the server refused this change';
          if (typeof e === 'string') return e;
          return e.detail || e.code || 'the server refused this change';
        }
        function hasPerm(p) {
          var list = bridge.perms || [];
          return list.indexOf(p) >= 0;
        }
        function hasAny(ps) {
          for (var i = 0; i < ps.length; i++) if (hasPerm(ps[i])) return true;
          return false;
        }
        function load(path) {
          if (Object.prototype.hasOwnProperty.call(cache, path)) {
            var cur = cache[path];
            return cur === LOADING ? undefined : cur;
          }
          cache[path] = LOADING;
          bridge
            .call('GET', path)
            .then(function (r) {
              cache[path] = r;
              X.rr();
            })
            .catch(function (e) {
              cache[path] = { error: detailOf(e) };
              X.rr();
            });
          return undefined;
        }
        function invalidate(prefix) {
          Object.keys(cache).forEach(function (k) {
            if (!prefix || k.indexOf(prefix) === 0) delete cache[k];
          });
        }
        function send(method, path, body, okText, version) {
          return bridge
            .call(method, path, body, version)
            .then(function (r) {
              X.toast('<b>Saved</b> · ' + (okText || 'done'));
              invalidate('');
              if (window.__hhRefreshLedger) window.__hhRefreshLedger();
              X.rr();
              return r;
            })
            .catch(function (e) {
              X.toast('<b>Not saved</b> · ' + H(detailOf(e)));
              return false;
            });
        }
        function asyncModal(title, body, ok, fn) {
          X.modal(title, body, ok, function (v) {
            var r = fn(v);
            if (r === false) return false;
            if (r && typeof r.then === 'function') {
              r.then(function (ok2) {
                if (ok2 !== false) {
                  if (window.__hhCloseModal) {
                    var resumed = window.__hhCloseModal();
                    if (!resumed) X.rr();
                  } else {
                    X.UI.modal = null;
                    X.rr();
                  }
                }
              });
              return false;
            }
            return r;
          });
        }
        function rebuildMod(m) {
          m.p = [];
          m.g.forEach(function (g) {
            g[1].forEach(function (x) {
              m.p.push(x);
              X.TITLES[x[0]] = x[1];
            });
          });
        }
        function addPage(n, title, groupPath, renderFn, permsAny) {
          X.VIEWS[n] = renderFn;
          X.TITLES[n] = title;
          X.ACCESS[n] = hasAny(permsAny) ? X.ROLE + ' pres' : '';
          var parts = groupPath.split('/');
          var modName = parts[0];
          var tabLabel = parts[1];
          var m = null;
          for (var i = 0; i < X.MODS.length; i++) if (X.MODS[i].n === modName) m = X.MODS[i];
          if (!m) {
            m = { n: modName, i: 'extension', g: [] };
            X.MODS.push(m);
          }
          var g = null;
          for (var j = 0; j < m.g.length; j++) if (m.g[j][0] === tabLabel) g = m.g[j];
          if (!g) {
            g = [tabLabel, []];
            m.g.push(g);
          }
          var found = false;
          for (var k = 0; k < g[1].length; k++) if (g[1][k][0] === n) {
            g[1][k] = [n, title];
            found = true;
          }
          if (!found) g[1].push([n, title]);
          rebuildMod(m);
        }
        function extendView(n, fn) {
          var o = X.VIEWS[n];
          if (!o) return;
          X.VIEWS[n] = function () {
            return fn(o());
          };
        }
        function extendAct(name, fn) {
          var o = X.ACTS[name];
          X.ACTS[name] = function (d, el) {
            return fn(o, d, el);
          };
        }
        function statusChip(status) {
          var s = String(status || '');
          var k = 'grey';
          var t = s.replace(/_/g, ' ');
          if (/PASS|APPROVED|AUTHORISED|VERIFIED|PUBLISHED|FIT|ACTIVE|OFFERED|GREEN/i.test(s)) k = 'green';
          else if (/PENDING|AWAITING|DRAFT|SUBMITTED|OPEN|AMBER|SHORTLIST|INTERVIEW/i.test(s)) k = 'amber';
          else if (/FAIL|REJECT|VOID|NOT_FIT|RED|WITHDRAW|CLOSED|QUARANTINE/i.test(s)) k = 'red';
          else if (/BLUE|IN_PROGRESS/i.test(s)) k = 'blue';
          if (/PENDING_VERIFICATION|AWAITING/i.test(s)) {
            k = 'amber';
            t = 'Awaiting verification';
          }
          return X.chip(k, t);
        }
        function errBox(r) {
          if (!r || !r.error) return '';
          return '<div class="wf-warn"><span class="ms">error</span><span>' + H(r.error) + '</span></div>';
        }
        function ensureStaffMap() {
          if (staffMap) return Promise.resolve(staffMap);
          if (staffMapP) return staffMapP;
          staffMapP = bridge
            .call('GET', '/staff')
            .then(function (r) {
              staffMap = {};
              var rows = (r && r.data) || [];
              rows.forEach(function (s) {
                if (s.staffNo) staffMap[s.staffNo] = s;
                if (s.id) staffMap[s.id] = s;
              });
              return staffMap;
            })
            .catch(function () {
              staffMap = {};
              return staffMap;
            });
          return staffMapP;
        }
        function staffIdOf(staffNo) {
          var m = staffMap && staffMap[staffNo];
          return m && m.id ? m.id : null;
        }
        function bindSignatures(root) {
          if (!root) return;
          [].forEach.call(root.querySelectorAll('canvas[data-sig]'), function (cv) {
            if (cv.__hhBound) return;
            cv.__hhBound = true;
            var key = cv.getAttribute('data-sig');
            var ctx = cv.getContext('2d');
            var drawing = false;
            function pos(e) {
              var r = cv.getBoundingClientRect();
              var t = e.touches && e.touches[0] ? e.touches[0] : e;
              return { x: ((t.clientX - r.left) / r.width) * cv.width, y: ((t.clientY - r.top) / r.height) * cv.height };
            }
            function start(e) {
              drawing = true;
              var p = pos(e);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              e.preventDefault();
            }
            function move(e) {
              if (!drawing) return;
              var p = pos(e);
              ctx.lineWidth = 2;
              ctx.lineCap = 'round';
              ctx.strokeStyle = '#0f1b2d';
              ctx.lineTo(p.x, p.y);
              ctx.stroke();
              e.preventDefault();
            }
            function end() {
              drawing = false;
              X.UI.sig = X.UI.sig || {};
              X.UI.sig[key] = true;
            }
            cv.addEventListener('mousedown', start);
            cv.addEventListener('mousemove', move);
            cv.addEventListener('mouseup', end);
            cv.addEventListener('mouseleave', end);
            cv.addEventListener('touchstart', start, { passive: false });
            cv.addEventListener('touchmove', move, { passive: false });
            cv.addEventListener('touchend', end);
          });
        }
        function signaturePad(key) {
          return (
            '<div class="fld"><label>Signature</label>' +
            '<canvas data-sig="' +
            H(key) +
            '" width="480" height="140" style="width:100%;max-width:480px;height:140px;border:1px solid var(--hh-line2);border-radius:8px;background:#fff;touch-action:none"></canvas>' +
            '<p class="wf-mut">Or type your name below and use it as the signature.</p>' +
            X.fld('Typed name', X.inp('signedName', bridge.meName || '', '')) +
            X.cb('useTyped', 'Use my typed name as the signature') +
            '</div>'
          );
        }
        function sigToUpload(key, vals) {
          return new Promise(function (ok, no) {
            if (vals.useTyped) {
              if (!vals.signedName || String(vals.signedName).trim().length < 2)
                return no({ detail: 'Type your name to use as the signature' });
              var c = document.createElement('canvas');
              c.width = 480;
              c.height = 140;
              var ctx = c.getContext('2d');
              ctx.fillStyle = '#fff';
              ctx.fillRect(0, 0, 480, 140);
              ctx.fillStyle = '#0f1b2d';
              ctx.font = '28px Manrope, Arial, sans-serif';
              ctx.fillText(String(vals.signedName).trim(), 24, 80);
              c.toBlob(function (b) {
                if (!b) return no({ detail: 'Could not build the signature image' });
                bridge
                  .upload(b, { title: 'Signature' })
                  .then(function (r) {
                    ok({ signedName: String(vals.signedName).trim(), signatureEvidenceItemId: r.itemId, awaiting: true });
                  }, no);
              }, 'image/png');
              return;
            }
            var cv = document.querySelector('canvas[data-sig="' + key + '"]');
            if (!cv) return no({ detail: 'Draw or type a signature' });
            cv.toBlob(function (b) {
              if (!b) return no({ detail: 'Draw or type a signature' });
              bridge
                .upload(b, { title: 'Signature' })
                .then(function (r) {
                  ok({
                    signedName: String(vals.signedName || bridge.meName || 'Signed').trim(),
                    signatureEvidenceItemId: r.itemId,
                    awaiting: true,
                  });
                }, no);
            }, 'image/png');
          });
        }
        function afterRender() {
          var root = X.wfRoot && X.wfRoot();
          bindSignatures(root);
          if (document.querySelector('.wf-modal')) bindSignatures(document.querySelector('.wf-modal'));
        }
        if (!X.__hhSigBound) {
          X.__hhSigBound = true;
          var _rr = X.rr;
          X.rr = function () {
            _rr();
            setTimeout(afterRender, 0);
          };
        }

        var C = {
          bridge: bridge,
          load: load,
          invalidate: invalidate,
          send: send,
          asyncModal: asyncModal,
          addPage: addPage,
          extendView: extendView,
          extendAct: extendAct,
          statusChip: statusChip,
          errBox: errBox,
          ensureStaffMap: ensureStaffMap,
          staffIdOf: staffIdOf,
          signaturePad: signaturePad,
          sigToUpload: sigToUpload,
          hasPerm: hasPerm,
          hasAny: hasAny,
          H: H,
          detailOf: detailOf,
          INTERNAL: INTERNAL,
          HQ_LABELS: HQ_LABELS,
          DRIVE_ITEMS: DRIVE_ITEMS,
          INTERVIEW_FACTORS: INTERVIEW_FACTORS,
          cache: cache,
        };
        X.__ext = C;

        (window.__hhExtModules || []).forEach(function (fn) {
          try {
            fn(X, C);
          } catch (e) {
            console.error('v36 ext module', e);
          }
        });

        ensureStaffMap().then(function () {
          X.rr();
        });

        var hash = (location.hash || '').replace(/^#/, '');
        var n = parseInt(hash, 10);
        if (n >= 60 && n <= 99 && X.VIEWS[n] && X.can(n)) {
          setTimeout(function () {
            X.show(n);
          }, 0);
        }
      };
    })();

    ;
    /* Policies signature ack; incident procedure notes; CQC pages 66–69. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        // Override polAck when requiresSignature
        C.extendAct('polAck', function (orig, d) {
          var p = (X.S.pol || []).filter(function (x) {
            return x.id === d.p;
          })[0];
          if (!p || !p.reqSig) return orig && orig(d);
          C.asyncModal(
            'Read and sign – ' + C.H(p.t),
            '<p class="wf-mut">' +
            C.H(p.code) +
            ' version ' +
            p.v +
            '</p>' +
            (p.summary ? '<div class="wf-note">' + C.H(p.summary) + '</div>' : '') +
            (p.critical ? X.cb('crit', 'I understand this is a critical instruction') : '') +
            C.signaturePad('pol'),
            'Acknowledge',
            function (v) {
              if (p.critical && !v.crit) {
                X.toast('<b>Confirm</b> the critical instruction');
                return false;
              }
              return C.sigToUpload('pol', v).then(
                function (sig) {
                  return C.bridge
                    .call('POST', '/policies/' + encodeURIComponent(p.docId || p.id) + '/acknowledge', {
                      device: 'web',
                      version: p.v ? ('v' + p.v) : 'v1',
                      confirmCritical: true,
                      signedName: sig.signedName,
                      signatureEvidenceItemId: sig.signatureEvidenceItemId,
                    })
                    .then(function () {
                      // Also update local ack so UI refreshes via sync path
                      var ackId = (C.bridge && C.bridge.staffId) || (typeof ME_PID !== 'undefined' ? ME_PID : C.bridge.meId);
                      if (ackId) {
                        p.ack = p.ack || {};
                        p.ack[ackId] = X.TODAY;
                      }
                      if (typeof X.save === 'function') X.save('polAck');
                      C.invalidate('');
                      if (window.__hhRefreshLedger) window.__hhRefreshLedger();
                      X.toast('<b>Saved</b> · policy acknowledged');
                      X.rr();
                      return true;
                    })
                    .catch(function (e) {
                      X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                      return false;
                    });
                },
                function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                },
              );
            },
          );
        });

        // Tag signature-required policies on the list
        C.extendView(27, function (html) {
          return html.replace(/data-act="polAck"/g, function (m) {
            return m;
          }).replace(/(<\/table>)/, function (m) {
            var tags = (X.S.pol || [])
              .filter(function (p) {
                return p.reqSig;
              })
              .map(function (p) {
                return C.H(p.code);
              });
            if (!tags.length) return m;
            return (
              '<p class="wf-mut">Signature required: ' +
              tags.join(', ') +
              '. Readers must sign when acknowledging.</p>' +
              m
            );
          });
        });

        // Incidents — procedure notes
        C.extendView(22, function (html) {
          var sel = X.UI.sel[22];
          if (!sel) return html;
          var notes = C.load('/events/' + encodeURIComponent(sel) + '/procedure-notes');
          var noteList = notes && !notes.error && Array.isArray(notes.data) ? notes.data : [];
          var notesHtml = noteList.length
            ? X.tbl(
              ['Type', 'Summary', 'Recorded'],
              noteList.map(function (n) {
                var p = n.payload || n;
                var sum = n.kind === 'DETERIORATION'
                  ? [p.called999At ? '999 @ ' + String(p.called999At).slice(0, 16).replace('T', ' ') : '', p.whereDescribed, p.symptomsDescribed, Array.isArray(p.firstAid) ? p.firstAid.join(', ') : ''].filter(Boolean).join(' · ')
                  : [p.locationText, p.faultSummary, p.extinguisher ? 'Extinguisher: ' + p.extinguisher : ''].filter(Boolean).join(' · ');
                return '<tr><td>' + C.statusChip(n.kind || 'NOTE') + '</td><td>' + C.H(sum || 'Recorded') + '</td><td>' + C.H(n.author || n.createdBy || '') + ' · ' + X.fd((n.createdAt || '').slice(0, 10)) + '</td></tr>';
              }),
            )
            : (notes === undefined ? '<p class="wf-mut">Loading procedure notes…</p>' : '<p class="wf-mut">No deterioration or vehicle breakdown/fire notes recorded yet.</p>');
          var panel =
            X.card(
              'Procedure notes (' + noteList.length + ')',
              '<p class="wf-mut">No vitals, NEWS or drugs. Deterioration and breakdown / fire only.</p>' +
              notesHtml +
              '<div class="wf-a" style="margin-top:.5rem">' +
              X.btn('Deterioration note (999)', 'incDet', { id: sel }, 'sm') +
              X.btn('Breakdown / fire note', 'incVeh', { id: sel }, 'sm') +
              '</div>',
            );
          return html + panel;
        });
        X.ACTS.incDet = function (d) {
          var eid = d.id;
          C.asyncModal(
            'Deterioration note',
            X.fld('999 called at', X.inp('called999At', '', '', 'datetime-local')) +
            X.fld('Where described', X.inp('whereDescribed', '')) +
            X.fld('Symptoms described (no diagnosis)', X.ta('symptomsDescribed', '')) +
            X.fld(
              'First aid',
              X.sel(
                'firstAid',
                [
                  ['REASSURANCE', 'Reassurance'],
                  ['RECOVERY_POSITION', 'Recovery position'],
                  ['CPR', 'CPR'],
                  ['AED', 'AED'],
                  ['BLEEDING_CONTROL', 'Bleeding control'],
                  ['NONE', 'None'],
                ],
                'REASSURANCE',
              ),
            ) +
            X.fld('Manager told at', X.inp('managerToldAt', '', '', 'datetime-local')),
            'Save',
            function (v) {
              var at = v.called999At;
              if (at && at.indexOf('Z') < 0) at = new Date(at).toISOString();
              var mt = v.managerToldAt;
              if (mt && mt.indexOf('Z') < 0) mt = new Date(mt).toISOString();
              return C.send(
                'POST',
                '/events/' + eid + '/deterioration-note',
                {
                  called999At: at || undefined,
                  whereDescribed: v.whereDescribed || undefined,
                  symptomsDescribed: v.symptomsDescribed || undefined,
                  firstAid: [v.firstAid],
                  managerToldAt: mt || undefined,
                },
                'deterioration note saved',
              );
            },
          );
        };
        X.ACTS.incVeh = function (d) {
          C.asyncModal(
            'Breakdown / vehicle fire note',
            X.fld('Location', X.inp('locationText', '')) +
            X.fld('Fault', X.ta('faultSummary', '')) +
            X.cb('patientsExited', 'Patients out of the vehicle', true) +
            X.fld(
              'Extinguisher used (never water)',
              X.sel(
                'extinguisher',
                [
                  ['NOT_USED', 'Not used'],
                  ['DRY_POWDER', 'Dry powder'],
                  ['FOAM', 'Foam'],
                ],
                'NOT_USED',
              ),
            ),
            'Save',
            function (v) {
              return C.send(
                'POST',
                '/events/' + d.id + '/vehicle-incident-note',
                {
                  locationText: v.locationText,
                  faultSummary: v.faultSummary,
                  patientsExited: !!v.patientsExited,
                  extinguisher: v.extinguisher,
                },
                'vehicle incident note saved',
              );
            },
          );
        };

        function internalBanner() {
          return X.rule(C.INTERNAL);
        }

        C.addPage(
          66,
          'Quality statements',
          'Compliance/CQC evidence',
          function () {
            var cov = C.load('/quality-statements/coverage');
            if (cov === undefined) return X.page(66, '', C.INTERNAL, '', X.empty('Loading…'));
            if (cov.error) return X.page(66, '', '', '', C.errBox(cov));
            var f = X.UI.f.qs66 || { kq: 'All' };
            var lines = cov.lines || cov.data || [];
            if (f.kq !== 'All')
              lines = lines.filter(function (l) {
                return (l.keyQuestion || l.question) === f.kq;
              });
            var rows = lines
              .map(function (l) {
                var ev = l.evidence || l.evidenceItems || [];
                var evTxt = Array.isArray(ev) && ev.length
                  ? ev.length + ' item' + (ev.length === 1 ? '' : 's') + ': ' + ev.slice(0, 2).map(function (x) { return C.H(x.title || x.name || x.evidenceItemId || x.id || 'Item'); }).join(', ')
                  : 'None';
                return (
                  '<tr><td><b>' +
                  C.H(l.code || l.lineCode || l.id) +
                  '</b><span class="sub">' +
                  C.H(l.title || l.label || '') +
                  '</span></td><td>' +
                  C.H(l.keyQuestion || l.question || '') +
                  '</td><td>' +
                  C.statusChip(l.applicability || l.status || 'NOT_REVIEWED') +
                  '</td><td><span class="sub">' + evTxt + '</span>' +
                  '</td><td class="acts">' +
                  X.btn('Review', 'qsReview', { id: l.id, v: l.version }, 'sm') +
                  X.btn('Link evidence', 'qsEv', { id: l.id }, 'sm') +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              66,
              '',
              C.INTERNAL,
              '',
              internalBanner() +
              '<div class="wf-filters"><select data-chg="qs66kq">' +
              ['All', 'SAFE', 'EFFECTIVE', 'CARING', 'RESPONSIVE', 'WELL_LED']
                .map(function (x) {
                  return '<option' + (x === f.kq ? ' selected' : '') + '>' + x + '</option>';
                })
                .join('') +
              '</select></div>' +
              X.card('Coverage', rows ? X.tbl(['Statement', 'Key question', 'Status', 'Evidence', ''], rows) : X.empty('No lines.')),
            );
          },
          ['compliance.audit.view', 'compliance.registration.manage'],
        );
        X.ACTS.qs66kq = function (d, el) {
          X.UI.f.qs66 = { kq: el.value };
          X.rr();
        };
        X.ACTS.qsReview = function (d) {
          C.asyncModal(
            'Review applicability',
            X.fld(
              'Applies?',
              X.sel(
                'applicability',
                [
                  ['APPLIES', 'Applies'],
                  ['NOT_APPLICABLE', 'Not applicable'],
                ],
                'APPLIES',
              ),
            ) +
            X.fld('Reason (required if not applicable, ≥10 characters)', X.ta('reason', '')) +
            X.fld('Review date', X.inp('reviewedOn', X.TODAY, '', 'date')),
            'Save',
            function (v) {
              if (v.applicability === 'NOT_APPLICABLE' && (!v.reason || v.reason.trim().length < 10)) {
                X.toast('<b>Required</b> · reason at least 10 characters');
                return false;
              }
              return C.bridge
                .call(
                  'PUT',
                  '/quality-statements/coverage/' + d.id,
                  {
                    applicability: v.applicability,
                    notApplicableReason: v.reason || undefined,
                    reviewedOn: v.reviewedOn,
                  },
                  d.v,
                )
                .then(function () {
                  C.invalidate('/quality');
                  X.toast('<b>Saved</b> · coverage updated');
                  X.rr();
                  return true;
                })
                .catch(function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                });
            },
          );
        };
        X.ACTS.qsEv = function (d) {
          C.asyncModal(
            'Link evidence',
            '<p class="wf-mut">Upload a file. Linking does not verify it.</p>' +
            '<input type="file" data-f="file" />',
            'Upload and link',
            function (_v) {
              var input = document.querySelector('.wf-modal input[type=file]');
              var file = input && input.files && input.files[0];
              if (!file) {
                X.toast('<b>Required</b> · choose a file');
                return false;
              }
              return C.bridge.upload(file, { title: file.name }).then(
                function (up) {
                  X.toast(X.chip('amber', 'Awaiting verification'));
                  return C.send(
                    'POST',
                    '/quality-statements/coverage/' + d.id + '/evidence',
                    { evidenceItemId: up.itemId },
                    'evidence linked',
                  );
                },
                function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                },
              );
            },
          );
        };

        C.addPage(
          67,
          'Inspections',
          'Compliance/CQC evidence',
          function () {
            var list = C.load('/inspection-engagements');
            if (list === undefined) return X.page(67, '', C.INTERNAL, '', X.empty('Loading…'));
            if (list.error) return X.page(67, '', '', '', C.errBox(list));
            var rows = ((list.data) || list.engagements || [])
              .map(function (e) {
                return (
                  '<tr class="click" data-act="inspOpen" data-id="' +
                  e.id +
                  '"><td><b>' +
                  C.H(e.label || e.stage || e.id.slice(0, 8)) +
                  '</b></td><td>' +
                  C.statusChip(e.status || e.stage) +
                  '</td><td>' +
                  X.fd(e.visitFrom || e.createdAt) +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              67,
              '',
              C.INTERNAL + ' — inspection visit log. The hub does not send factual-accuracy responses.',
              X.btn('Log inspection', 'inspNew', {}, 'pri sm'),
              internalBanner() + X.card('Engagements', rows ? X.tbl(['Visit', 'Status', 'From'], rows) : X.empty('None yet.')),
            );
          },
          ['compliance.audit.view', 'compliance.registration.manage', 'inspection.view'],
        );
        X.ACTS.inspNew = function () {
          C.asyncModal(
            'Log inspection engagement',
            X.fld('Visit from', X.inp('visitFrom', X.TODAY, '', 'date')) +
            X.fld('Visit to', X.inp('visitTo', X.TODAY, '', 'date')) +
            X.fld('Label', X.inp('label', 'CQC visit')),
            'Create',
            function (v) {
              return C.send(
                'POST',
                '/inspection-engagements',
                { visitFrom: v.visitFrom, visitTo: v.visitTo, label: v.label },
                'inspection logged',
              );
            },
          );
        };
        X.ACTS.inspOpen = function (d) {
          var e = C.load('/inspection-engagements/' + d.id);
          if (e === undefined) {
            setTimeout(function () {
              X.ACTS.inspOpen(d);
            }, 400);
            return;
          }
          if (e.error) {
            X.toast('<b>Not opened</b> · ' + C.H(e.error));
            return;
          }
          var reqs = Array.isArray(e.requests) ? e.requests : [];
          var issues = Array.isArray(e.issues) ? e.issues : [];
          var reqHtml = reqs.length
            ? X.tbl(['Request', 'Logged'], reqs.map(function (r) {
              return '<tr><td>' + C.H(typeof r === 'string' ? r : r.text || JSON.stringify(r)) + '</td><td>' + C.H(r.by || '') + ' ' + X.fd((r.at || '').slice(0, 10)) + '</td></tr>';
            }), 'compact')
            : '<p class="wf-mut">No inspector requests logged yet.</p>';
          var issHtml = issues.length
            ? X.tbl(['Issue', 'Logged'], issues.map(function (r) {
              return '<tr><td>' + C.H(typeof r === 'string' ? r : r.text || JSON.stringify(r)) + '</td><td>' + C.H(r.by || '') + ' ' + X.fd((r.at || '').slice(0, 10)) + '</td></tr>';
            }), 'compact')
            : '<p class="wf-mut">No issues raised yet.</p>';
          X.modal(
            'Inspection · ' + C.H(e.label || e.id.slice(0, 8)),
            '<div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-bottom:.6rem">' +
            C.statusChip(e.status) +
            (e.visitFrom ? '<span class="wf-mini">' + X.fd(e.visitFrom) + (e.visitTo ? ' – ' + X.fd(e.visitTo) : '') + '</span>' : '') +
            '</div>' +
            '<div class="wf-a" style="margin-bottom:.8rem">' +
            X.btn('Add request', 'inspReq', { id: e.id }, 'sm') +
            X.btn('Add issue', 'inspIssue', { id: e.id }, 'sm') +
            X.btn('FA ready (second person)', 'inspFaReady', { id: e.id, v: e.version }, 'sm') +
            X.btn('Record FA sent', 'inspFaSent', { id: e.id }, 'sm') +
            '</div>' +
            '<h4>Inspector requests (' + reqs.length + ')</h4>' + reqHtml +
            '<h4 style="margin-top:.8rem">Issues raised (' + issues.length + ')</h4>' + issHtml,
            '',
            null,
            { wide: 1 },
          );
        };
        X.ACTS.inspReq = function (d) {
          C.asyncModal('Inspector request', X.fld('What they asked for (no patient notes)', X.ta('text', '')), 'Log', function (v) {
            return C.send('POST', '/inspection-engagements/' + d.id + '/requests', { text: v.text }, 'request logged');
          });
        };
        X.ACTS.inspIssue = function (d) {
          C.asyncModal('Issue raised', X.fld('Issue', X.ta('text', '')), 'Log', function (v) {
            return C.send('POST', '/inspection-engagements/' + d.id + '/issues', { text: v.text }, 'issue logged');
          });
        };
        X.ACTS.inspFaReady = function (d) {
          return C.send('POST', '/inspection-engagements/' + d.id + '/factual-accuracy/ready', {}, 'marked ready');
        };
        X.ACTS.inspFaSent = function (d) {
          C.asyncModal(
            'Record factual-accuracy sent',
            X.fld('Sent on', X.inp('sentOn', X.TODAY, '', 'date')) + X.fld('Their reference', X.inp('reference', '')),
            'Record',
            function (v) {
              return C.send(
                'POST',
                '/inspection-engagements/' + d.id + '/factual-accuracy/sent',
                { sentOn: v.sentOn, reference: v.reference },
                'recorded as sent outside the hub',
              );
            },
          );
        };

        C.addPage(
          68,
          'Surveys',
          'Compliance/CQC evidence',
          function () {
            var forms = C.load('/survey-forms');
            // GET /survey-campaigns is a known API gap — create still works; list by id only after create
            if (forms === undefined) return X.page(68, '', C.INTERNAL, '', X.empty('Loading…'));
            var formRows = (((forms && forms.data) || forms && forms.forms) || [])
              .map(function (f) {
                return (
                  '<tr><td><b>' +
                  C.H(f.title || f.name || f.id) +
                  '</b></td><td class="acts">' +
                  X.btn('Start campaign', 'surveyStart', { formId: f.id }, 'sm pri') +
                  '</td></tr>'
                );
              })
              .join('');
            var campaignsRes = C.load('/survey-campaigns');
            var campaigns = campaignsRes && !campaignsRes.error && Array.isArray(campaignsRes.data) ? campaignsRes.data : [];
            if (X.UI.surveyId && !campaigns.some(function (c) { return c.id === X.UI.surveyId; })) {
              campaigns = [{ id: X.UI.surveyId, title: 'Active campaign', status: 'OPEN', responseCount: 0 }].concat(campaigns);
            }
            var campRows = campaigns.map(function (c) {
              var st = c.status || 'OPEN';
              var acts =
                (st !== 'CLOSED' ? X.btn('Enter response', 'surveyResp', { id: c.id, formId: c.formId || '' }, 'sm') : '') +
                X.btn('View results', 'surveyGet', { id: c.id }, 'sm') +
                (st !== 'CLOSED' ? X.btn('Close campaign', 'surveyClose', { id: c.id }, 'sm') : '');
              return (
                '<tr><td><b>' +
                C.H(c.title || c.formTitle || c.id.slice(0, 8)) +
                '</b><span class="sub">' +
                C.H((c.openedOn ? X.fd(c.openedOn) + ' · ' : '') + (c.responseCount != null ? c.responseCount + ' response(s)' : '')) +
                '</span></td><td>' +
                C.statusChip(st) +
                '</td><td class="acts">' +
                acts +
                '</td></tr>'
              );
            }).join('');
            return X.page(
              68,
              '',
              C.INTERNAL + ' — results hidden below 5 responses.',
              '',
              internalBanner() +
              X.card('Forms', formRows ? X.tbl(['Form', ''], formRows) : C.errBox(forms) || X.empty('No forms.')) +
              X.card(
                'Campaigns (' + campaigns.length + ')',
                campaignsRes === undefined
                  ? X.empty('Loading campaigns…')
                  : campRows
                    ? X.tbl(['Campaign', 'Status', ''], campRows)
                    : X.empty('No survey campaigns started yet. Click Start campaign on a form above.'),
              ),
            );
          },
          ['compliance.audit.view', 'compliance.registration.manage'],
        );
        X.ACTS.surveyStart = function (d) {
          return C.bridge
            .call('POST', '/survey-campaigns', { formId: d.formId })
            .then(function (r) {
              X.UI.surveyId = r.id;
              C.invalidate('/survey-campaigns');
              if (window.__hhRefreshLedger) window.__hhRefreshLedger();
              X.toast('<b>Saved</b> · campaign started');
              X.rr();
            })
            .catch(function (e) {
              X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
            });
        };
        X.ACTS.surveyResp = function (d) {
          var forms = C.load('/survey-forms');
          var flist = (forms && (forms.data || forms.forms)) || [];
          var form = flist.filter(function (f) { return f.id === d.formId; })[0] || flist[0];
          var qs = form && Array.isArray(form.questions) ? form.questions : null;
          if (qs && qs.length) {
            var fieldsHtml = qs.map(function (q, idx) {
              var key = q.key || q.id || ('q' + idx);
              var label = q.label || q.prompt || q.text || key;
              if (q.type === 'rating' || q.scale) {
                return X.fld(C.H(label), X.sel('ans_' + key, [['5', '5 – Excellent'], ['4', '4 – Good'], ['3', '3 – Satisfactory'], ['2', '2 – Poor'], ['1', '1 – Very poor']], '5'));
              }
              if (q.type === 'boolean') {
                return X.cb('ans_' + key, C.H(label), true);
              }
              return X.fld(C.H(label), X.ta('ans_' + key, ''));
            }).join('');
            C.asyncModal('Survey response (anonymous — no names or NHS numbers)', fieldsHtml, 'Submit', function (v) {
              var answers = {};
              qs.forEach(function (q, idx) {
                var key = q.key || q.id || ('q' + idx);
                var val = v['ans_' + key];
                if (q.type === 'rating' || q.scale) answers[key] = Number(val) || 5;
                else if (q.type === 'boolean') answers[key] = !!val;
                else if (val) answers[key] = val;
              });
              return C.send('POST', '/survey-campaigns/' + d.id + '/responses', { answers: answers }, 'response recorded');
            });
            return;
          }
          C.asyncModal('Survey response', X.fld('Answers (JSON object, no names or NHS numbers)', X.ta('answers', '{}')), 'Submit', function (v) {
            var answers;
            try {
              answers = JSON.parse(v.answers || '{}');
            } catch (_e) {
              X.toast('<b>Invalid</b> · JSON');
              return false;
            }
            return C.send('POST', '/survey-campaigns/' + d.id + '/responses', { answers: answers }, 'response recorded');
          });
        };
        X.ACTS.surveyGet = function (d) {
          // C12: dedicated results report (aggregates + anonymous staff comments; <5 suppressed).
          var c = C.load('/survey-campaigns/' + d.id + '/results');
          if (c && c.error) c = C.load('/survey-campaigns/' + d.id);
          if (c === undefined) {
            setTimeout(function () {
              X.ACTS.surveyGet(d);
            }, 400);
            return;
          }
          if (c.error) {
            X.toast('<b>Not opened</b> · ' + C.H(c.error));
            return;
          }
          var body =
            (c.suppressed
              ? '<p class="wf-mut">Fewer than ' +
              (c.aggregateMinimum || 5) +
              ' responses — counts are hidden.</p>'
              : '') +
            '<pre>' +
            C.H(JSON.stringify(c.aggregates || c, null, 2)) +
            '</pre>' +
            (c.comments && c.comments.length
              ? '<h4>Comments (anonymous)</h4><ul>' +
              c.comments
                .map(function (t) {
                  return '<li>' + C.H(t) + '</li>';
                })
                .join('') +
              '</ul>'
              : '');
          X.modal('Campaign results', body, '', null, { wide: 1 });
        };
        X.ACTS.surveyClose = function (d) {
          return C.send('POST', '/survey-campaigns/' + d.id + '/close', {}, 'campaign closed');
        };

        C.addPage(
          69,
          'Readiness',
          'Compliance/CQC evidence',
          function () {
            var ready = C.load('/registration/readiness');
            var kloe = C.load('/kloe-aliases');
            var law = C.load('/legislation-snapshot');
            if (ready === undefined) return X.page(69, '', C.INTERNAL, '', X.empty('Loading…'));
            var items = (ready && (ready.items || ready.checklist || ready.data)) || [];
            var rows = (Array.isArray(items) ? items : [])
              .map(function (i) {
                return (
                  '<tr><td>' +
                  C.H(i.label || i.code || i.id) +
                  '</td><td>' +
                  C.statusChip(i.status || (i.met ? 'MET' : 'GAP')) +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              69,
              '',
              C.INTERNAL,
              '',
              internalBanner() +
              X.card('Checklist', rows ? X.tbl(['Item', 'Status'], rows) : C.errBox(ready) || X.empty('No items.')) +
              X.card(
                'KLOE aliases',
                kloe === undefined
                  ? X.empty('Loading…')
                  : kloe.error
                    ? C.errBox(kloe)
                    : '<p class="wf-mut">Unmapped is an honest state.</p><pre class="wf-mut">' +
                    C.H(JSON.stringify(kloe.aliases || kloe.data || kloe, null, 2).slice(0, 2000)) +
                    '</pre>',
              ) +
              X.card(
                'Legislation snapshot',
                '<p><b>Snapshot — confirm current law</b></p>' +
                (law === undefined
                  ? X.empty('Loading…')
                  : law.error
                    ? C.errBox(law)
                    : '<pre class="wf-mut">' + C.H(JSON.stringify(law, null, 2).slice(0, 2000)) + '</pre>'),
              ),
            );
          },
          ['compliance.audit.view', 'compliance.registration.manage', 'inspection.view'],
        );
      });
    })();

    ;
    /* Page 65 Fit for duty; extend daily checks (19) with time taken + photo; settings fitness template. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        C.addPage(
          65,
          'Fit for duty',
          'Vehicles/Checks & defects',
          function () {
            var day = (X.UI.f && X.UI.f.fit65 && X.UI.f.fit65.date) || X.TODAY;
            var list = C.load('/fitness-declarations?date=' + encodeURIComponent(day));
            if (list === undefined) return X.page(65, '', 'Fit-for-duty declarations by date.', '', X.empty('Loading…'));
            if (list.error) return X.page(65, '', '', '', C.errBox(list));
            var rows = ((list.data) || [])
              .map(function (d) {
                var bad = d.allOk === false;
                return (
                  '<tr><td>' +
                  C.H(d.staffId) +
                  '</td><td>' +
                  X.fd(d.capturedAt) +
                  '</td><td>' +
                  C.H(d.temperatureBand) +
                  '</td><td>' +
                  (bad
                    ? '<span style="color:var(--rd)"><b>Declared not fit – cannot start</b></span>'
                    : X.chip('green', 'Fit')) +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              65,
              '',
              'Crew fit-for-duty declarations. Not fit blocks shift start.',
              '',
              '<div class="wf-filters"><label>Date <input type="date" value="' +
              C.H(day) +
              '" data-chg="fit65date"></label></div>' +
              X.card('Declarations', rows ? X.tbl(['Staff', 'Captured', 'Temperature', 'Result'], rows) : X.empty('None for this date.')),
            );
          },
          ['fleet.fitness.view'],
        );
        X.ACTS.fit65date = function (d, el) {
          X.UI.f = X.UI.f || {};
          X.UI.f.fit65 = { date: el.value };
          C.invalidate('/fitness-declarations');
          X.rr();
        };

        // Daily checks detail — how long taken + vehicle photo
        C.extendView(19, function (html) {
          var checks = X.S.checks || [];
          var note =
            '<div class="wf-ext">' +
            X.rule('How long taken and vehicle photo come from the submitted check (startedAt → capturedAt).') +
            X.card(
              'Recent checks — time taken',
              X.tbl(
                ['Check', 'Vehicle', 'Time taken', 'Photo'],
                checks
                  .slice(-12)
                  .reverse()
                  .map(function (c) {
                    var secs = c.secsTaken != null ? c.secsTaken : c.durationSecs;
                    var taken =
                      secs != null
                        ? Math.round(Number(secs) / 60) + ' min'
                        : c.startedAt
                          ? 'started ' + C.H(c.startedAt)
                          : '—';
                    var photo = c.vehiclePhotoEvidenceItemId
                      ? X.chip('amber', 'Awaiting verification')
                      : '<span class="wf-mut">None</span>';
                    return (
                      '<tr><td>' +
                      C.H(c.id) +
                      '</td><td>' +
                      C.H(c.veh) +
                      '</td><td>' +
                      taken +
                      '</td><td>' +
                      photo +
                      '</td></tr>'
                    );
                  })
                  .join('') || '<tr><td colspan="4">No checks loaded</td></tr>',
              ),
            ) +
            '</div>';
          return html + note;
        });

        // Organisation › Fit for duty template (page 40)
        C.extendView(40, function (html) {
          if (!C.hasAny(['fleet.fitness.view', 'compliance.registration.manage', 'fleet.vehicle.manage'])) return html;
          var list = C.load('/fitness-declaration-templates');
          var tpls = list && !list.error && Array.isArray(list.data) ? list.data : [];
          var tplRows = tpls.map(function (t) {
            var st = t.status || 'DRAFT';
            var canPub = st === 'DRAFT' && t.createdById !== C.bridge.meId && t.createdBy !== C.bridge.meName;
            return '<tr><td><b>' + C.H(t.id.slice(0, 8)) + '</b><span class="sub">' +
              C.H((t.items || []).length + ' declarations · ' + (t.temperatureBands || []).length + ' bands · by ' + (t.createdBy || '—')) +
              '</span></td><td>' + C.statusChip(st) + '</td><td class="acts">' +
              (canPub ? X.btn('Publish', 'fitTplPub', { id: t.id }, 'sm ok') : (st === 'DRAFT' ? '<span class="wf-mut">Second person publishes</span>' : '')) +
              '</td></tr>';
          }).join('');
          var panel = X.card(
            'Fit for duty template',
            '<p class="wf-mut">Save a draft of declarations and temperature bands. Only a second person can publish.</p>' +
            (tplRows ? X.tbl(['Template', 'Status', ''], tplRows, 'compact') : '') +
            '<div class="wf-a" style="margin-top:.5rem">' +
            X.btn('Save draft template', 'fitTplDraft', {}, 'sm pri') +
            '</div>',
          );
          return html + panel;
        });
        X.ACTS.fitTplDraft = function () {
          C.asyncModal(
            'Draft fit-for-duty template',
            X.fld(
              'Declarations (one per line: code|label|mustBe)',
              X.ta(
                'items',
                'ALCOHOL|Not under the influence of alcohol|true\nDRUGS|Not under the influence of drugs that affect ability|true',
              ),
            ) +
            X.fld(
              'Temperature bands (code|label|ok)',
              X.ta('bands', 'NORMAL|34–37.3 °C|true\nHIGH|Above 37.3 °C|false\nLOW|Below 34 °C|false'),
            ),
            'Save draft',
            function (v) {
              var items = String(v.items || '')
                .split('\n')
                .map(function (line) {
                  var p = line.split('|');
                  if (p.length < 2) return null;
                  return { code: p[0].trim(), label: p[1].trim(), mustBe: String(p[2] || 'true').trim() !== 'false' };
                })
                .filter(Boolean);
              var temperatureBands = String(v.bands || '')
                .split('\n')
                .map(function (line) {
                  var p = line.split('|');
                  if (p.length < 2) return null;
                  return { code: p[0].trim(), label: p[1].trim(), ok: String(p[2] || 'true').trim() !== 'false' };
                })
                .filter(Boolean);
              return C.bridge
                .call('POST', '/fitness-declaration-templates', { items: items, temperatureBands: temperatureBands })
                .then(function (r) {
                  X.UI.fitTplId = r.id;
                  X.UI.fitTplVersion = r.version;
                  C.invalidate('/fitness-declaration-templates');
                  if (window.__hhRefreshLedger) window.__hhRefreshLedger();
                  X.toast('<b>Saved</b> · draft ' + r.id.slice(0, 8) + ' (a second person publishes)');
                  X.rr();
                  return true;
                })
                .catch(function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                });
            },
          );
        };
        X.ACTS.fitTplPub = function (d) {
          return C.send('POST', '/fitness-declaration-templates/' + d.id + '/publish', {}, 'template published');
        };
      });
    })();

    ;
    /* Person-file adapter (mock 15). Sets window.__hhPFApi at top level — before __hhPF runs. */
    (function () {
      'use strict';
      var staffMap = null;
      var staffMapP = null;

      function bridge() {
        try {
          return window.__hhV36 || null;
        } catch (e) {
          return null;
        }
      }

      function fail(e) {
        var d =
          (e && (e.detail || e.message || (e.body && e.body.detail))) ||
          'try again';
        return Promise.reject({ detail: String(d) });
      }

      function ensureStaffMap() {
        if (staffMap) return Promise.resolve(staffMap);
        if (staffMapP) return staffMapP;
        var B = bridge();
        if (!B || !B.call) return Promise.resolve((staffMap = {}));
        staffMapP = B.call('GET', '/staff')
          .then(function (r) {
            staffMap = {};
            ((r && r.data) || []).forEach(function (s) {
              if (s.staffNo) staffMap[s.staffNo] = s;
              if (s.id) staffMap[s.id] = s;
            });
            return staffMap;
          })
          .catch(function () {
            staffMap = {};
            return staffMap;
          });
        return staffMapP;
      }

      function staffId(staffNo) {
        return ensureStaffMap().then(function (m) {
          var s = m[staffNo];
          if (!s || !s.id) return Promise.reject({ detail: 'Staff record not found' });
          return s.id;
        });
      }

      function codeOf(code) {
        return String(code || '').toUpperCase() === 'DA' ? 'DA' : String(code || '').toUpperCase();
      }

      window.__hhPFApi = {
        live: true,
        load: function (staffNo, code) {
          var B = bridge();
          if (!B) return fail({ detail: 'Not connected' });
          return staffId(staffNo)
            .then(function (id) {
              return B.call('GET', '/staff/' + id + '/forms/' + encodeURIComponent(codeOf(code)));
            })
            .catch(fail);
        },
        save: function (staffNo, code, body) {
          var B = bridge();
          if (!B) return fail({ detail: 'Not connected' });
          return staffId(staffNo)
            .then(function (id) {
              return B.call('PUT', '/staff/' + id + '/forms/' + encodeURIComponent(codeOf(code)), body || {});
            })
            .catch(fail);
        },
        upload: function (staffNo, code, file, o) {
          var B = bridge();
          if (!B || !B.upload) return fail({ detail: 'Upload not available' });
          var title = (o && o.title) || (file && file.name) || 'Upload';
          return staffId(staffNo)
            .then(function (id) {
              return B.call('GET', '/staff/' + id + '/forms/' + encodeURIComponent(codeOf(code))).then(
                function (loaded) {
                  var instanceId = loaded && loaded.requirementInstanceId;
                  if (!instanceId)
                    return Promise.reject({ detail: 'This section is not set up for uploads yet' });
                  return B.upload(file, { title: title, instanceIds: [instanceId] }).then(function (up) {
                    return B.call('GET', '/staff/' + id + '/forms/' + encodeURIComponent(codeOf(code))).then(
                      function (again) {
                        var files = (again && again.files) || [];
                        var rec =
                          files.find(function (f) {
                            return f.versionId === up.versionId || f.id === up.itemId;
                          }) || {
                            id: up.itemId,
                            versionId: up.versionId,
                            kind: 'UPLOAD',
                            title: title,
                            name: (file && file.name) || title,
                            mime: (file && file.type) || 'application/octet-stream',
                            sizeBytes: (file && file.size) || 0,
                            at: new Date().toISOString(),
                            by: B.meName || '',
                            state: 'PENDING_VERIFICATION',
                          };
                        if (again && again.item) rec.item = again.item;
                        return rec;
                      },
                    );
                  });
                },
              );
            })
            .catch(fail);
        },
        download: function (fileRec) {
          var B = bridge();
          if (!B || !B.download) return fail({ detail: 'Download not available' });
          if (!fileRec || !fileRec.versionId) return fail({ detail: 'File not available' });
          return B.download('/evidence/' + fileRec.versionId + '/content').catch(fail);
        },
        renderDocument: function (staffNo, code, docKey) {
          var B = bridge();
          if (!B) return fail({ detail: 'Not connected' });
          return staffId(staffNo)
            .then(function (id) {
              return B.call(
                'POST',
                '/staff/' +
                id +
                '/forms/' +
                encodeURIComponent(codeOf(code)) +
                '/documents/' +
                encodeURIComponent(docKey),
                {},
              );
            })
            .catch(fail);
        },
      };

      // Still register as an ext module so ensureStaffMap warms after install (optional).
      // Also wires §7 person-file actions (chase / reference / DBS decision / pay auth / portal).
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        if (C && C.ensureStaffMap) C.ensureStaffMap();

        function today() {
          return X.TODAY || new Date().toISOString().slice(0, 10);
        }
        function curPf(d) {
          var no = (d && d.p) || (X.UI && X.UI.sel && X.UI.sel[16]) || null;
          if (!no) return null;
          C.ensureStaffMap();
          var id = C.staffIdOf(no);
          if (!id) return null;
          return { staffNo: no, id: id };
        }
        function pfVals() {
          try {
            return X.vals() || {};
          } catch (e) {
            return {};
          }
        }
        function detailOf(e) {
          return (e && (e.detail || e.message || (e.body && e.body.detail))) || 'try again';
        }
        function invalidateForm(staffNo, code) {
          // Force person-file ready() to reload module-backed values.
          try {
            if (window.__hhPFInvalidate) window.__hhPFInvalidate(staffNo, code);
          } catch (e) {
            /* ignore */
          }
        }

        // ---- Send reference request → chase-log (+ referee-invite when application linked) ----
        X.ACTS.pfSendRef = function (d) {
          var sel = curPf(d);
          if (!sel || !sel.id)
            return X.toast('<b>Not ready</b> · this person is still loading, try again');
          var slot = (d && d.slot) || 'r1';
          var v = pfVals();
          var name = String(v[slot + 'n'] || '').trim();
          var email = String(v[slot + 'e'] || '').trim();
          if (!name) return X.toast('<b>Required</b> · enter the referee name first');

          var body = {
            kind: 'REFERENCE',
            subject: name,
            requestedOn: today(),
            note: email ? 'Email on file (not logged)' : undefined,
          };
          return C.send(
            'POST',
            '/staff/' + sel.id + '/chase-log',
            body,
            'reference request recorded',
          ).then(function (r) {
            if (r === false) return false;
            var B = bridge();
            if (!B || !B.call || !email) {
              invalidateForm(sel.staffNo, 'REF');
              return r;
            }
            // Best-effort referee email when a converted application exists.
            return B.call('GET', '/recruitment/applications')
              .then(function (apps) {
                var list = (apps && apps.data) || [];
                var app =
                  list.filter(function (a) {
                    return a.staffId === sel.id;
                  })[0] || null;
                if (!app || !app.id) return;
                return B.call('POST', '/referee-invites', {
                  jobApplicationId: app.id,
                  refereeKind: slot === 'r1' ? 'LAST_EMPLOYER' : 'OUTSIDE_EMPLOYER',
                  refereeName: name,
                  refereeEmail: email,
                  expiresInDays: 14,
                }).then(
                  function () {
                    X.toast('<b>Sent</b> · referee invite emailed');
                  },
                  function () {
                    /* chase-log already recorded */
                  },
                );
              })
              .catch(function () {
                /* no linked application — chase-log is the authority */
              })
              .then(function () {
                invalidateForm(sel.staffNo, 'REF');
                return r;
              });
          });
        };

        // ---- Chase reference → patch chase-log chasedOn ----
        X.ACTS.pfChase = function (d) {
          var sel = curPf(d);
          if (!sel || !sel.id)
            return X.toast('<b>Not ready</b> · this person is still loading, try again');
          var slot = (d && d.slot) || 'r1';
          var v = pfVals();
          var chaseId = v['_' + slot + 'ChaseId'];
          var name = String(v[slot + 'n'] || '').trim() || (slot === 'r1' ? 'Reference 1' : 'Reference 2');

          C.asyncModal(
            'Chase reference',
            X.fld('How you chased (optional)', X.ta('note', '')),
            'Record chase',
            function (vv) {
              var done = function (r) {
                if (r !== false) invalidateForm(sel.staffNo, 'REF');
                return r;
              };
              if (chaseId) {
                var patch = { chasedOn: today() };
                if (vv.note) patch.note = String(vv.note).slice(0, 500);
                return C.send(
                  'PATCH',
                  '/staff/' + sel.id + '/chase-log/' + chaseId,
                  patch,
                  'chase recorded',
                ).then(done);
              }
              var body = {
                kind: 'REFERENCE',
                subject: name,
                chasedOn: today(),
                note: vv.note ? String(vv.note).slice(0, 500) : undefined,
              };
              return C.send('POST', '/staff/' + sel.id + '/chase-log', body, 'chase recorded').then(done);
            },
          );
        };

        // ---- DBS referral decision → POST dbs-referrals ----
        X.ACTS.pfDbsRef = function (d) {
          var sel = curPf(d);
          if (!sel || !sel.id)
            return X.toast('<b>Not ready</b> · this person is still loading, try again');
          C.asyncModal(
            'DBS referral consideration',
            '<p class="wf-mut">Local log only — nothing is sent to the DBS from here.</p>' +
            X.fld('Considered on', X.inp('consideredOn', today(), '', 'date')) +
            X.fld(
              'Decision',
              X.sel(
                'decision',
                [
                  ['NOT_REFERRED', 'Not referred'],
                  ['REFERRED', 'Referred'],
                ],
                'NOT_REFERRED',
              ),
            ) +
            X.fld('Reason (at least 10 characters)', X.ta('reason', '')) +
            X.fld('Local reference (optional)', X.inp('localReference', '')),
            'Record decision',
            function (vv) {
              if (!vv.reason || String(vv.reason).trim().length < 10) {
                X.toast('<b>Required</b> · give a reason (at least 10 characters)');
                return false;
              }
              var body = {
                consideredOn: vv.consideredOn || today(),
                decision: vv.decision || 'NOT_REFERRED',
                reason: String(vv.reason).trim(),
              };
              if (vv.localReference) body.localReference = String(vv.localReference).trim();
              return C.send(
                'POST',
                '/staff/' + sel.id + '/dbs-referrals',
                body,
                'DBS referral decision recorded',
              ).then(function (r) {
                if (r !== false) invalidateForm(sel.staffNo, 'DBS');
                return r;
              });
            },
          );
        };

        // ---- Candidate portal view → page 33 ----
        X.ACTS.pfCandPortal = function () {
          if (typeof X.show === 'function') {
            X.toast('<b>Candidate portal</b> · open the health questionnaire from there');
            X.show(33);
            return;
          }
          X.toast('<b>Not available</b> · open Staff › Candidate portal');
        };

        // ---- Pay-rate authorisation → staff-payroll authorise-rate ----
        X.ACTS.pfAuth = function (d) {
          var sel = curPf(d);
          if (!sel || !sel.id)
            return X.toast('<b>Not ready</b> · this person is still loading, try again');
          var v = pfVals();
          var payId = v._payrollId;
          var B = bridge();
          if (!B || !B.call) return X.toast('<b>Not connected</b>');

          var run = function (id) {
            return B.call('POST', '/staff-payroll/' + id + '/authorise-rate', {})
              .then(function () {
                X.toast('<b>Authorised</b> · pay rate authorised by a second person');
                invalidateForm(sel.staffNo, 'EMPD');
                if (C.invalidate) C.invalidate('/staff-payroll');
                if (X.rr) X.rr();
              })
              .catch(function (e) {
                var msg = detailOf(e);
                if (/different person|four.?eyes|entered this rate/i.test(msg)) {
                  X.toast(
                    '<span class="ms">lock</span> <b>Not allowed</b> · you entered this rate: a different person must authorise it',
                  );
                } else {
                  X.toast('<b>Not authorised</b> · ' + C.H(msg));
                }
              });
          };

          if (payId) return run(payId);
          return B.call('GET', '/staff-payroll/' + sel.id)
            .then(function (pay) {
              if (!pay || !pay.id) {
                X.toast('<b>No pay rate</b> · save a rate first');
                return;
              }
              return run(pay.id);
            })
            .catch(function (e) {
              X.toast('<b>Not authorised</b> · ' + C.H(detailOf(e)));
            });
        };
      });
    })();

    ;
    /* Planner: book journey extras + job panel safety stops (escalations, concern, handling). */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        // Override jobNew to collect crew size, handling, stairs, next of kin
        var _jobNew = X.ACTS.jobNew;
        X.ACTS.jobNew = function () {
          if (['disp', 'rm', 'dir'].indexOf(X.ROLE) < 0) {
            X.toast('<b>Not permitted</b> · only the dispatcher or a manager can book journeys');
            return;
          }
          X.modal(
            'Book a journey',
            '<div class="wf-row">' +
            X.fld('Date', X.inp('date', X.TODAY, '', 'date')) +
            X.fld('Pickup time', X.inp('time', '15:00', '', 'time')) +
            '</div><div class="wf-row">' +
            X.fld('Patient reference (never a name)', X.inp('pt', 'PT-45' + (20 + (X.S.jobs || []).length))) +
            X.fld(
              'Mobility',
              X.sel(
                'mob',
                ['Walking', 'Wheelchair', 'Own wheelchair', 'Carry chair', 'Stretcher', 'Bariatric'],
                'Walking',
              ),
            ) +
            '</div><div class="wf-row">' +
            X.fld('Minutes', X.inp('dur', '60', '', 'number')) +
            X.fld('Crew size (1–6)', X.inp('crewSize', '2', '', 'number')) +
            '</div><div class="wf-row">' +
            X.fld(
              'Handling class',
              X.sel(
                'handlingClass',
                [
                  ['NON_BARIATRIC', 'Non-bariatric'],
                  ['BARIATRIC', 'Bariatric'],
                  ['SUPER_BARIATRIC', 'Super-bariatric'],
                ],
                'NON_BARIATRIC',
              ),
            ) +
            X.fld('Stair count', X.inp('stairCount', '0', '', 'number')) +
            '</div>' +
            X.cb('stairTurns', 'Stairs turn') +
            X.fld('Return pickup time (optional)', X.inp('ret', '', '', 'time')) +
            X.cb('r', 'Book a return journey (destination back to pickup)') +
            '<h3 style="margin:1rem 0 .5rem">Next of kin (protected)</h3>' +
            '<div class="wf-row">' +
            X.fld('Name', X.inp('nokName', '')) +
            X.fld('Relationship', X.inp('nokRel', '')) +
            X.fld('Phone', X.inp('nokPhone', '')) +
            '</div>',
            'Book journey',
            function (v) {
              if (!/^PT-\d+$/.test(v.pt)) {
                X.toast('<b>Use a patient reference</b> like PT-4521 – never a name');
                return false;
              }
              if (v.date < X.TODAY) {
                X.toast('<b>Pick today or a future date</b>');
                return false;
              }
              var cs = Math.min(6, Math.max(1, Number(v.crewSize) || 2));
              var mk = function (t, ret) {
                var id = 'J-' + (400 + Math.floor(Math.random() * 500));
                var j = {
                  id: id,
                  veh: null,
                  time: t,
                  dur: +v.dur || 60,
                  crew: null,
                  pt: v.pt,
                  mob: v.mob,
                  crewSize: cs,
                  handlingClass: v.handlingClass,
                  stairCount: Number(v.stairCount) || 0,
                  stairTurns: !!v.stairTurns,
                };
                if (v.nokName && v.nokRel) {
                  j.nokName = v.nokName;
                  j.nokRel = v.nokRel;
                  if (v.nokPhone) j.nokPhone = v.nokPhone;
                }
                if (ret) j.ret = ret;
                if (v.date === X.TODAY) X.S.jobs.push(j);
                else {
                  X.S.fjobs = X.S.fjobs || {};
                  (X.S.fjobs[v.date] = X.S.fjobs[v.date] || []).push(j);
                }
                C.bridge
                  .call('POST', '/jobs', {
                    code: id,
                    date: v.date,
                    time: t,
                    patientRef: v.pt,
                    mobility: v.mob,
                    durationMin: +v.dur || 60,
                    crewSize: cs,
                    handlingClass: v.handlingClass,
                    stairCount: Number(v.stairCount) || 0,
                    stairTurns: !!v.stairTurns,
                    nokName: v.nokName || undefined,
                    nokRel: v.nokRel || undefined,
                    nokPhone: v.nokPhone || undefined,
                  })
                  .then(function (created) {
                    if (created && (created.uuid || created.id)) {
                      j.uuid = created.uuid || created.id;
                    }
                    C.invalidate('/jobs');
                    if (window.__hhRefreshLedger) window.__hhRefreshLedger();
                  })
                  .catch(function () { });
                return id;
              };
              var a = mk(v.time);
              var b = v.r ? mk(v.ret || '17:00', a) : null;
              if (typeof wlog === 'function')
                wlog(
                  'Journey ' + a + ' booked for ' + X.fd(v.date) + ' ' + v.time + ' (' + v.mob + ')' + (b ? ' with return ' + b : ''),
                  a,
                  'Work planner',
                );
              if (typeof done === 'function') done(a + (b ? ' and return ' + b : '') + ' booked');
              else X.toast('<b>Saved</b> · ' + a + ' booked');
            },
          );
        };

        // Extend jobOpen with safety stops panel
        var _jobOpen = X.ACTS.jobOpen;
        X.ACTS.jobOpen = function (d) {
          if (_jobOpen) _jobOpen(d);
          var j = (X.S.jobs || []).filter(function (x) {
            return x.id === d.j;
          })[0];
          if (!j || !X.UI.modal) return;
          // Resolve job UUID via jobs list
          var jobsApi = C.load('/jobs?code=' + encodeURIComponent(j.id));
          var uuid = j.uuid || (jobsApi && jobsApi.data && jobsApi.data[0] && (jobsApi.data[0].uuid || jobsApi.data[0].id));
          if (!uuid) {
            // Try loading job by searching
            C.bridge
              .call('GET', '/jobs')
              .then(function (r) {
                var hit = ((r && r.data) || []).filter(function (x) {
                  return x.code === j.id;
                })[0];
                var hitId = hit && (hit.uuid || hit.id);
                if (hitId) {
                  j.uuid = hitId;
                  X.ACTS.jobOpen(d);
                }
              })
              .catch(function () { });
            return;
          }
          var esc = C.load('/jobs/' + uuid + '/escalations');
          var concern = C.load('/jobs/' + uuid + '/concern-checklist');
          var handling = C.load('/jobs/' + uuid + '/handling');
          var stopOpen =
            esc &&
            esc.data &&
            esc.data.some(function (e) {
              return !e.decision || e.decision === 'OPEN' || e.status === 'OPEN';
            });
          var extra =
            '<div class="wf-ext"><h3 style="margin:1rem 0 .5rem">Safety stops</h3>' +
            (stopOpen
              ? '<div class="wf-warn" style="color:var(--rd)"><b>Patient cannot be taken on board</b> — an open stop must be decided first.</div>'
              : '') +
            '<div class="wf-a">' +
            X.btn('Raise escalation', 'jobEscRaise', { jid: uuid, code: j.id }, 'sm') +
            X.btn('Concern checklist', 'jobConcern', { jid: uuid }, 'sm') +
            X.btn('Add handling entry', 'jobHand', { jid: uuid }, 'sm') +
            '</div>';
          if (esc && esc.data) {
            extra += X.tbl(
              ['Reason', 'Status', ''],
              esc.data
                .map(function (e) {
                  return (
                    '<tr><td>' +
                    C.H(e.reason) +
                    '</td><td>' +
                    C.statusChip(e.decision || e.status || 'OPEN') +
                    '</td><td>' +
                    (!e.decision || e.decision === 'OPEN'
                      ? X.btn('Decide', 'jobEscDecide', { jid: uuid, eid: e.id, reason: e.reason }, 'sm pri')
                      : '') +
                    '</td></tr>'
                  );
                })
                .join(''),
            );
          }
          if (handling && handling.data && handling.data.length) {
            extra +=
              '<h3 style="margin:1rem 0 .5rem">Handling history</h3>' +
              X.tbl(
                ['When', 'Class', 'Result'],
                handling.data
                  .map(function (h) {
                    return (
                      '<tr><td>' +
                      X.fd(h.recordedAt || h.createdAt) +
                      '</td><td>' +
                      C.H(h.handlingClass || '') +
                      '</td><td>' +
                      C.statusChip(h.result || h.outcome || '') +
                      '</td></tr>'
                    );
                  })
                  .join(''),
              );
          }
          if (concern && concern.data && concern.data.length) {
            extra += '<p class="wf-mut">Concern checklists on record: ' + concern.data.length + '</p>';
          }
          extra += '</div>';
          if (String(X.UI.modal.body || '').indexOf('Safety stops') < 0) {
            X.UI.modal.body = (X.UI.modal.body || '') + extra;
          }
          X.rr();
        };

        X.ACTS.jobEscRaise = function (d) {
          C.asyncModal(
            'Raise escalation',
            X.fld(
              'Reason',
              X.sel(
                'reason',
                [
                  ['DETERIORATION', 'Deterioration'],
                  ['DISCREPANCY', 'Discrepancy'],
                  ['SWL', 'SWL'],
                  ['CREW', 'Crew'],
                  ['ENVIRONMENT', 'Environment'],
                  ['SAFEGUARDING', 'Safeguarding'],
                  ['OTHER', 'Other'],
                ],
                'OTHER',
              ),
            ) + X.fld('Note', X.ta('note', '')),
            'Raise',
            function (v) {
              if (!v.note || v.note.trim().length < 3) {
                X.toast('<b>Required</b> · note');
                return false;
              }
              return C.send(
                'POST',
                '/jobs/' + d.jid + '/escalations',
                { reason: v.reason, summary: v.note, note: v.note },
                'escalation raised — patient cannot be taken on board until decided',
              );
            },
          );
        };
        X.ACTS.jobEscDecide = function (d) {
          var opts =
            d.reason === 'DETERIORATION'
              ? [['ABORT', 'Abort']]
              : [
                ['PROCEED', 'Proceed'],
                ['ABORT', 'Abort'],
              ];
          C.asyncModal(
            'Decide escalation',
            (d.reason === 'DETERIORATION'
              ? '<p class="wf-warn">DETERIORATION cannot be decided as Proceed.</p>'
              : '') +
            X.fld('Decision', X.sel('decision', opts, opts[0][0])) +
            X.fld('Note', X.ta('note', '')),
            'Decide',
            function (v) {
              if (d.reason === 'DETERIORATION' && v.decision === 'PROCEED') {
                X.toast('<b>Not saved</b> · DETERIORATION cannot be decided as Proceed');
                return false;
              }
              if (!v.note || v.note.trim().length < 3) {
                X.toast('<b>Required</b> · note');
                return false;
              }
              return C.send(
                'POST',
                '/jobs/' + d.jid + '/escalations/' + d.eid + '/decide',
                { decision: v.decision, note: v.note },
                'decision recorded',
              );
            },
          );
        };
        X.ACTS.jobConcern = function (d) {
          var fields = [
            ['appearsUnstable', 'Appears unstable'],
            ['newChestPain', 'New chest pain'],
            ['breathingDifficulty', 'Breathing difficulty'],
            ['reducedConsciousness', 'Reduced consciousness'],
            ['seizureOrCollapse', 'Seizure or collapse'],
            ['severeBleeding', 'Severe bleeding'],
            ['newConfusion', 'New confusion'],
            ['fastSigns', 'FAST signs'],
            ['beyondFirstAid', 'Beyond first aid'],
          ]
            .map(function (f) {
              return X.cb(f[0], f[1]);
            })
            .join('');
          C.asyncModal('Concern checklist (9 items)', fields, 'Record', function (v) {
            var body = {};
            [
              'appearsUnstable',
              'newChestPain',
              'breathingDifficulty',
              'reducedConsciousness',
              'seizureOrCollapse',
              'severeBleeding',
              'newConfusion',
              'fastSigns',
              'beyondFirstAid',
            ].forEach(function (k) {
              body[k] = !!v[k];
            });
            return C.send('POST', '/jobs/' + d.jid + '/concern-checklist', body, 'concern checklist recorded');
          });
        };
        X.ACTS.jobHand = function (d) {
          C.asyncModal(
            'On-scene handling entry',
            X.fld(
              'Stage',
              X.sel(
                'stage',
                [
                  ['PICKUP', 'Pickup'],
                  ['DESTINATION', 'Destination'],
                ],
                'PICKUP',
              ),
            ) +
            X.fld('Crew count', X.inp('crewCount', '2', '', 'number')) +
            X.fld(
              'Outcome',
              X.sel(
                'outcome',
                [
                  ['PROCEED', 'Proceed'],
                  ['STOP', 'Stop'],
                ],
                'PROCEED',
              ),
            ) +
            X.fld(
              'Stop reason (if Stop)',
              X.sel(
                'stopReason',
                [
                  ['DISCREPANCY', 'Discrepancy'],
                  ['SWL', 'SWL'],
                  ['CREW', 'Crew'],
                  ['ENVIRONMENT', 'Environment'],
                  ['OTHER', 'Other'],
                ],
                'OTHER',
              ),
            ) +
            X.fld('Note', X.ta('note', '')),
            'Append',
            function (v) {
              var body = {
                stage: v.stage,
                crewCount: Math.min(6, Math.max(1, Number(v.crewCount) || 2)),
                outcome: v.outcome,
                note: v.note || undefined,
              };
              if (v.outcome === 'STOP') body.stopReason = v.stopReason;
              return C.send(
                'POST',
                '/jobs/' + d.jid + '/handling',
                body,
                v.outcome === 'STOP' ? 'handling STOP — escalation opened' : 'handling entry saved',
              );
            },
          );
        };

        void _jobNew;
      });
    })();

    ;
    /* Pages 62–64 Leave & pay; extend My record (26) and Shifts (34) for leave / WTD. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        function leaveYear() {
          var t = X.TODAY || '';
          var y = Number(t.slice(0, 4));
          var m = Number(t.slice(5, 7));
          return m >= 4 ? y : y - 1;
        }

        C.addPage(
          62,
          'Leave approvals',
          'Staff/Leave & pay',
          function () {
            var reqs = C.load('/leave-requests?status=REQUESTED');
            if (reqs === undefined) return X.page(62, '', 'Leave requests waiting for a decision.', '', X.empty('Loading…'));
            if (reqs.error) return X.page(62, '', '', '', C.errBox(reqs));
            var rows = ((reqs.data) || [])
              .map(function (r) {
                var mine = r.requestedBy === C.bridge.meId;
                var overlap =
                  r.overlapsShiftIds && r.overlapsShiftIds.length
                    ? X.chip('amber', 'Overlaps a shift')
                    : '';
                return (
                  '<tr><td><b>' +
                  C.H(r.displayName) +
                  '</b><span class="sub">' +
                  C.H(r.staffNo) +
                  '</span></td><td>' +
                  C.H(r.typeName) +
                  '</td><td>' +
                  X.fd(r.startsOn) +
                  ' – ' +
                  X.fd(r.endsOn) +
                  '</td><td>' +
                  r.days +
                  ' days ' +
                  overlap +
                  '</td><td class="acts">' +
                  (mine
                    ? '<span class="wf-mut">You asked for this</span>'
                    : X.btn('Approve', 'leaveApprove', { id: r.id }, 'sm ok') +
                    X.btn('Reject', 'leaveReject', { id: r.id }, 'sm')) +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              62,
              '',
              'A second person approves leave. Overlap with a recorded shift is shown as a warning.',
              '',
              X.card('Waiting for a decision', rows ? X.tbl(['Person', 'Type', 'Dates', 'Days', ''], rows) : X.empty('Nothing waiting.')),
            );
          },
          ['staff.leave.manage'],
        );

        C.addPage(
          63,
          'Entitlements & types',
          'Staff/Leave & pay',
          function () {
            var types = C.load('/leave-types');
            var bal = C.load('/leave-balances?leaveYear=' + leaveYear());
            if (types === undefined || bal === undefined)
              return X.page(63, '', 'Leave types and entitlements (1 April–31 March).', '', X.empty('Loading…'));
            var typeRows = ((types.data) || [])
              .map(function (t) {
                return (
                  '<tr><td><b>' +
                  C.H(t.name) +
                  '</b><span class="sub">' +
                  C.H(t.code) +
                  '</span></td><td>' +
                  (t.paid ? 'Paid' : 'Unpaid') +
                  '</td><td>' +
                  (t.countsAgainstBalance ? 'Counts' : 'Does not count') +
                  '</td><td>' +
                  C.statusChip(t.active ? 'ACTIVE' : 'CLOSED') +
                  '</td></tr>'
                );
              })
              .join('');
            var balRows = ((bal.data) || [])
              .map(function (b) {
                return (
                  '<tr><td><b>' +
                  C.H(b.displayName) +
                  '</b></td><td>' +
                  b.leaveYear +
                  '</td><td>' +
                  ((b.lines) || [])
                    .map(function (l) {
                      return C.H(l.typeName) + ': ' + (l.remainingDays == null ? '—' : l.remainingDays + ' left');
                    })
                    .join('; ') +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              63,
              '',
              'Leave year runs 1 April to 31 March. ' + C.H((bal.data && bal.data[0] && bal.data[0].note) || ''),
              C.hasPerm('staff.leave.manage')
                ? X.btn('Add type', 'leaveTypeNew', {}, 'sm') + X.btn('Set entitlement', 'leaveEntSet', {}, 'sm pri')
                : '',
              X.card('Types', typeRows ? X.tbl(['Type', 'Paid', 'Balance', 'Status'], typeRows) : C.errBox(types) || X.empty('None')) +
              X.card('Balances', balRows ? X.tbl(['Person', 'Year', 'Remaining'], balRows) : C.errBox(bal) || X.empty('None')),
            );
          },
          ['staff.leave.manage', 'staff.leave.request'],
        );

        C.addPage(
          64,
          'Payroll runs',
          'Staff/Leave & pay',
          function () {
            var runs = C.load('/payroll-runs');
            if (runs === undefined) return X.page(64, '', 'Gross pay (not tax or NI).', '', X.empty('Loading…'));
            if (runs.error) return X.page(64, '', '', '', C.errBox(runs));
            var rows = ((runs.data) || [])
              .map(function (r) {
                return (
                  '<tr><td><b>' +
                  X.fd(r.periodStart) +
                  ' – ' +
                  X.fd(r.periodEnd) +
                  '</b></td><td>' +
                  C.statusChip(r.status) +
                  '</td><td class="acts">' +
                  X.btn('Open', 'payOpen', { id: r.id }, 'sm') +
                  (r.status === 'DRAFT' ? X.btn('Authorise', 'payAuth', { id: r.id, v: r.version }, 'sm ok') : '') +
                  (r.status === 'DRAFT' || r.status === 'AUTHORISED'
                    ? X.btn('Void', 'payVoid', { id: r.id }, 'sm')
                    : '') +
                  (r.status === 'AUTHORISED' ? X.btn('CSV', 'payCsv', { id: r.id }, 'sm', 'download') : '') +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              64,
              '',
              'Gross pay (not tax or NI). A second person authorises a draft. CSV only when authorised.',
              C.hasPerm('staff.payroll.manage') ? X.btn('Draft a run', 'payDraft', {}, 'pri', 'task_alt') : '',
              X.rule('Gross pay (not tax or NI)') +
              X.card('Runs', rows ? X.tbl(['Period', 'Status', ''], rows) : X.empty('No payroll runs yet.')),
            );
          },
          ['staff.payroll.view', 'staff.payroll.manage'],
        );

        X.ACTS.leaveApprove = function (d) {
          return C.send('POST', '/leave-requests/' + d.id + '/approve', {}, 'leave approved');
        };
        X.ACTS.leaveReject = function (d) {
          C.asyncModal('Reject leave', X.fld('Reason', X.ta('note', '')), 'Reject', function (v) {
            if (!v.note || v.note.trim().length < 3) {
              X.toast('<b>Required</b> · reason');
              return false;
            }
            return C.send('POST', '/leave-requests/' + d.id + '/reject', { note: v.note }, 'leave rejected');
          });
        };
        X.ACTS.leaveTypeNew = function () {
          C.asyncModal(
            'Add leave type',
            X.fld('Code', X.inp('code', 'OTHER')) +
            X.fld('Name', X.inp('name', '')) +
            X.cb('paid', 'Paid', true) +
            X.cb('countsAgainstBalance', 'Counts against balance'),
            'Add',
            function (v) {
              return C.send(
                'POST',
                '/leave-types',
                {
                  code: String(v.code || '').toUpperCase(),
                  name: v.name,
                  paid: !!v.paid,
                  countsAgainstBalance: !!v.countsAgainstBalance,
                },
                'leave type added',
              );
            },
          );
        };
        X.ACTS.leaveEntSet = function () {
          C.ensureStaffMap().then(function (map) {
            var opts = Object.keys(map)
              .filter(function (k) {
                return map[k].staffNo && map[k].id === map[map[k].staffNo].id;
              })
              .map(function (k) {
                var s = map[k];
                return [s.id, (s.displayName || s.staffNo) + ' (' + s.staffNo + ')'];
              });
            C.asyncModal(
              'Set entitlement',
              X.fld('Person', X.sel('staffId', opts, opts[0] && opts[0][0])) +
              X.fld('Leave year (starts April)', X.inp('leaveYear', String(leaveYear()), '', 'number')) +
              X.fld('Type code', X.inp('typeCode', 'ANNUAL')) +
              X.fld('Days', X.inp('days', '28', '', 'number')),
              'Save',
              function (v) {
                return C.send(
                  'POST',
                  '/leave-entitlements',
                  {
                    staffId: v.staffId,
                    leaveYear: Number(v.leaveYear),
                    typeCode: String(v.typeCode || '').toUpperCase(),
                    days: Number(v.days),
                  },
                  'entitlement set',
                );
              },
            );
          });
        };
        X.ACTS.payDraft = function () {
          C.asyncModal(
            'Draft gross payroll run',
            X.fld('Period start', X.inp('periodStart', '', '', 'date')) + X.fld('Period end', X.inp('periodEnd', '', '', 'date')),
            'Draft',
            function (v) {
              if (!v.periodStart || !v.periodEnd) {
                X.toast('<b>Required</b> · period dates');
                return false;
              }
              return C.send('POST', '/payroll-runs', { periodStart: v.periodStart, periodEnd: v.periodEnd }, 'draft created');
            },
          );
        };
        X.ACTS.payOpen = function (d) {
          var run = C.load('/payroll-runs/' + d.id);
          if (run === undefined) {
            setTimeout(function () {
              X.ACTS.payOpen(d);
            }, 400);
            return;
          }
          if (run.error) {
            X.toast('<b>Not opened</b> · ' + C.H(run.error));
            return;
          }
          var lines = ((run.lines) || [])
            .map(function (l) {
              return (
                '<tr><td>' +
                C.H(l.displayName) +
                '</td><td>' +
                C.H(l.ordinaryHours) +
                '</td><td>' +
                C.H(l.overtimeHours) +
                '</td><td>£' +
                C.H(l.gross) +
                '</td><td>' +
                (l.warnings && l.warnings.length ? X.chip('amber', l.warnings[0]) : '') +
                '</td></tr>'
              );
            })
            .join('');
          X.modal(
            'Gross pay (not tax or NI)',
            C.statusChip(run.status) +
            X.tbl(['Person', 'Ordinary hours', 'Overtime', 'Gross', ''], lines || '<tr><td colspan="5">No lines</td></tr>'),
            '',
            null,
            { wide: 1 },
          );
        };
        X.ACTS.payAuth = function (d) {
          return C.bridge
            .call('POST', '/payroll-runs/' + d.id + '/authorise', {}, d.v)
            .then(function () {
              C.invalidate('/payroll');
              X.toast('<b>Saved</b> · authorised');
              X.rr();
            })
            .catch(function (e) {
              if (e && e.code === 'STALE_VERSION')
                X.toast('<b>Not saved</b> · hours or rates changed — void this draft and redraft');
              else X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
            });
        };
        X.ACTS.payVoid = function (d) {
          C.asyncModal('Void payroll run', X.fld('Reason', X.ta('reason', '')), 'Void', function (v) {
            if (!v.reason || v.reason.trim().length < 3) {
              X.toast('<b>Required</b> · reason');
              return false;
            }
            return C.send('POST', '/payroll-runs/' + d.id + '/void', { reason: v.reason }, 'voided');
          });
        };
        X.ACTS.payCsv = function (d) {
          C.bridge
            .download('/payroll-runs/' + d.id + '/export')
            .then(function (blob) {
              var a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'payroll-' + d.id.slice(0, 8) + '.csv';
              document.body.appendChild(a);
              a.click();
              a.remove();
              X.toast('<b>Downloaded</b> · gross pay CSV');
            })
            .catch(function (e) {
              X.toast('<b>Not downloaded</b> · ' + C.H(C.detailOf(e)));
            });
        };

        // My record — leave + WTD opt-out
        C.extendView(26, function (html) {
          var bal = C.load('/leave-balances?staffId=ME');
          var reqs = C.load('/leave-requests?staffId=ME');
          var panel = '<div class="wf-ext">' + X.rule('Leave year 1 April–31 March');
          if (bal && !bal.error && bal.data && bal.data[0]) {
            panel +=
              X.card(
                'My leave balance',
                ((bal.data[0].lines) || [])
                  .map(function (l) {
                    return (
                      '<div><b>' +
                      C.H(l.typeName) +
                      '</b> · remaining ' +
                      (l.remainingDays == null ? '—' : l.remainingDays) +
                      ' (used ' +
                      l.usedDays +
                      ', pending ' +
                      l.pendingDays +
                      ')</div>'
                    );
                  })
                  .join(''),
              );
          } else if (bal && bal.error) panel += C.errBox(bal);
          else if (bal === undefined) panel += X.empty('Loading leave…');
          panel +=
            '<div class="wf-a">' +
            X.btn('Request leave', 'myLeaveReq', {}, 'pri sm') +
            '</div>';
          if (reqs && reqs.data) {
            panel += X.tbl(
              ['Type', 'Dates', 'Status', ''],
              reqs.data
                .map(function (r) {
                  return (
                    '<tr><td>' +
                    C.H(r.typeName) +
                    '</td><td>' +
                    X.fd(r.startsOn) +
                    ' – ' +
                    X.fd(r.endsOn) +
                    '</td><td>' +
                    C.statusChip(r.status) +
                    '</td><td>' +
                    (r.status === 'REQUESTED' || r.status === 'APPROVED'
                      ? X.btn('Cancel', 'myLeaveCancel', { id: r.id }, 'sm')
                      : '') +
                    '</td></tr>'
                  );
                })
                .join(''),
            );
          }
          panel += '</div>';
          return html + panel;
        });

        X.ACTS.myLeaveReq = function () {
          var types = C.load('/leave-types');
          var opts = (((types && types.data) || [])).map(function (t) {
            return [t.code, t.name];
          });
          if (!opts.length) opts = [['ANNUAL', 'Annual'], ['SICK', 'Sick'], ['UNPAID', 'Unpaid'], ['OTHER', 'Other']];
          C.asyncModal(
            'Request leave',
            X.fld('Type', X.sel('typeCode', opts, opts[0][0])) +
            X.fld('From', X.inp('startsOn', '', '', 'date')) +
            X.fld('To', X.inp('endsOn', '', '', 'date')) +
            X.fld('Reason (optional)', X.ta('reason', '')),
            'Request',
            function (v) {
              return C.send(
                'POST',
                '/leave-requests',
                { typeCode: v.typeCode, startsOn: v.startsOn, endsOn: v.endsOn, reason: v.reason || undefined },
                'leave requested',
              );
            },
          );
        };
        X.ACTS.myLeaveNew = X.ACTS.myLeaveReq;
        X.ACTS.myLeaveCancel = function (d) {
          C.asyncModal('Cancel leave', X.fld('Reason', X.ta('reason', '')), 'Cancel', function (v) {
            if (!v.reason || v.reason.trim().length < 3) {
              X.toast('<b>Required</b> · reason');
              return false;
            }
            return C.send('POST', '/leave-requests/' + d.id + '/cancel', { reason: v.reason }, 'cancelled');
          });
        };
        X.ACTS.wtdSign = function () {
          C.asyncModal(
            '48-hour working time opt-out',
            '<p class="wf-note">I understand this is voluntary; not signing will not lead to unfair treatment; only the 48-hour average is affected; hours remain subject to operational and health and safety requirements; hours must be recorded accurately; another job must be declared where it may affect working time.</p>' +
            C.signaturePad('wtd'),
            'Sign opt-out',
            function (v) {
              return C.sigToUpload('wtd', v).then(
                function (sig) {
                  return C.send(
                    'POST',
                    '/staff/me/working-time-opt-out',
                    { signedName: sig.signedName, signatureEvidenceItemId: sig.signatureEvidenceItemId },
                    'opt-out signed · ' + 'Awaiting verification',
                  );
                },
                function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                },
              );
            },
          );
        };
        X.ACTS.wtdWithdraw = function () {
          var list = C.load('/working-time-opt-outs');
          var mine = (((list && list.data) || [])).filter(function (o) {
            return o.inForce;
          })[0];
          if (!mine) {
            // API gap: GET own WTD — try list; if none visible, ask for id via server refusal
            X.toast('<b>Not found</b> · no in-force opt-out visible (API may not list your own)');
            return;
          }
          C.asyncModal(
            'Withdraw 48-hour opt-out',
            X.fld('Notice date', X.inp('noticeOn', X.TODAY, '', 'date')) +
            '<p class="wf-mut">The 48-hour limit applies again when the 3-month notice ends.</p>',
            'Give notice',
            function (v) {
              return C.send('POST', '/working-time-opt-outs/' + mine.id + '/withdraw', { noticeOn: v.noticeOn }, 'withdrawal notice recorded');
            },
          );
        };

        X.ACTS.wtdCounter = function (d) {
          return C.send('POST', '/working-time-opt-outs/' + d.id + '/countersign', {}, 'countersigned');
        };
      });
    })();

    ;
    /* Page 72 — Leavers as its own top-level tab in Staff (view is defined in the base design). */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        var view = X.VIEWS[72];
        if (typeof view !== 'function') return;
        var access = X.ACCESS[72];
        C.addPage(72, 'Leavers', 'Staff/Leavers', view, ['staff.leave.manage', 'staff.profile.manage', 'staff.profile.view_basic']);
        if (access !== undefined) X.ACCESS[72] = access;
      });
    })();

    ;
    /* Page 61 — Occupational health queue; extend candidate portal (33) for health questionnaire. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        function outcomeChip(o) {
          if (!o) return X.chip('grey', 'Not reviewed');
          if (o === 'FIT') return X.chip('green', 'Fit');
          if (o === 'FIT_WITH_ADJUSTMENTS') return X.chip('amber', 'Fit with adjustments');
          if (o === 'NOT_FIT') return X.chip('red', 'Not fit');
          return X.chip('blue', 'More information needed');
        }
        function answerRows(answers) {
          if (!answers) return '<p class="wf-mut">Answers are only shown with occupational health permission.</p>';
          var keys = Object.keys(C.HQ_LABELS);
          return (
            '<dl class="wf-dl">' +
            keys
              .map(function (k) {
                if (answers[k] === undefined || answers[k] === null) return '';
                var v = answers[k];
                var shown = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
                return '<dt>' + C.H(C.HQ_LABELS[k]) + '</dt><dd>' + C.H(shown) + '</dd>';
              })
              .join('') +
            '</dl>'
          );
        }

        C.addPage(
          61,
          'Occupational health',
          'Staff/Onboarding Pipeline',
          function () {
            var q = C.load('/health-questionnaires');
            if (q === undefined) return X.page(61, '', 'Occupational health questionnaires.', '', X.empty('Loading…'));
            if (q.error) return X.page(61, '', '', '', C.errBox(q));
            var rows = ((q.data) || [])
              .map(function (h) {
                return (
                  '<tr><td><b>' +
                  C.H(h.displayName || h.staffNo || h.staffId) +
                  '</b></td><td>' +
                  X.fd(h.openedAt) +
                  '</td><td>' +
                  (h.submittedAt ? X.fd(h.submittedAt) : '—') +
                  '</td><td>' +
                  C.statusChip(h.status) +
                  '</td><td>' +
                  outcomeChip(h.outcome) +
                  '</td><td class="acts">' +
                  X.btn('Open', 'ohOpen', { id: h.id }, 'sm') +
                  (h.status === 'SUBMITTED' && C.hasPerm('staff.health.manage')
                    ? X.btn('Review', 'ohReview', { id: h.id }, 'sm pri')
                    : '') +
                  '</td></tr>'
                );
              })
              .join('');
            return X.page(
              61,
              '',
              'Open and review pre-employment health questionnaires. A person cannot review their own.',
              C.hasPerm('staff.health.manage') ? X.btn('Open for a person', 'ohStart', {}, 'pri', 'medication') : '',
              X.card(
                'Queue',
                rows
                  ? X.tbl(['Person', 'Opened', 'Submitted', 'Status', 'Outcome', ''], rows)
                  : X.empty('No questionnaires yet.'),
              ),
            );
          },
          ['staff.health.view', 'staff.health.manage'],
        );

        X.ACTS.ohStart = function () {
          C.ensureStaffMap().then(function (map) {
            var opts = Object.keys(map)
              .filter(function (k) {
                return map[k].staffNo && map[k].id === map[map[k].staffNo].id;
              })
              .map(function (k) {
                var s = map[k];
                return [s.id, (s.displayName || s.staffNo) + ' (' + s.staffNo + ')'];
              });
            if (!opts.length) {
              X.toast('<b>Not opened</b> · no staff loaded');
              return;
            }
            C.asyncModal('Open health questionnaire', X.fld('Person', X.sel('staffId', opts, opts[0][0])), 'Open', function (v) {
              return C.send('POST', '/staff/' + v.staffId + '/health-questionnaire', {}, 'questionnaire opened');
            });
          });
        };
        X.ACTS.ohOpen = function (d) {
          var list = C.cache['/health-questionnaires'];
          var row = ((list && list.data) || []).filter(function (x) {
            return x.id === d.id;
          })[0];
          if (!row) {
            X.toast('<b>Not found</b>');
            return;
          }
          X.modal(
            'Health questionnaire',
            answerRows(row.answers) +
            '<dl class="wf-dl"><dt>Status</dt><dd>' +
            C.statusChip(row.status) +
            '</dd><dt>Outcome</dt><dd>' +
            outcomeChip(row.outcome) +
            '</dd>' +
            (row.adjustments ? '<dt>Adjustments</dt><dd>' + C.H(row.adjustments) + '</dd>' : '') +
            '</dl>',
            '',
            null,
            { wide: 1 },
          );
        };
        X.ACTS.ohReview = function (d) {
          C.asyncModal(
            'Review health questionnaire',
            X.fld(
              'Outcome',
              X.sel(
                'outcome',
                [
                  ['FIT', 'Fit'],
                  ['FIT_WITH_ADJUSTMENTS', 'Fit with adjustments'],
                  ['NOT_FIT', 'Not fit'],
                  ['MORE_INFO', 'More information needed'],
                ],
                'FIT',
              ),
            ) +
            X.fld('Adjustments (if any)', X.ta('adjustments', '')) +
            X.fld('OH note', X.ta('reviewNote', '')),
            'Record review',
            function (v) {
              return C.send(
                'POST',
                '/health-questionnaires/' + d.id + '/review',
                {
                  outcome: v.outcome,
                  adjustments: v.adjustments || undefined,
                  reviewNote: v.reviewNote || undefined,
                },
                'review recorded',
              );
            },
          );
        };

        // Candidate portal — health questionnaire sections C–H
        C.extendView(33, function (html) {
          if (!C.hasPerm('staff.health.manage') && !C.hasAny(['staff.leave.request'])) {
            /* candidates may still submit via staff/me */
          }
          var panel =
            X.card(
              'Health questionnaire',
              '<p class="wf-mut">Sections C–H from the Exora Medical form. Upload never turns anything green.</p>' +
              X.btn('Complete health questionnaire', 'candHq', {}, 'pri', 'health_and_safety'),
            );
          return html + panel;
        });

        X.ACTS.candHq = function () {
          var qs = Object.keys(C.HQ_LABELS)
            .filter(function (k) {
              return k.indexOf('q') === 0 && k !== 'q01Days';
            })
            .map(function (k) {
              return (
                X.fld(
                  C.HQ_LABELS[k],
                  X.sel(
                    k,
                    [
                      ['no', 'No'],
                      ['yes', 'Yes'],
                    ],
                    'no',
                  ),
                ) + (k === 'q01' ? X.fld(C.HQ_LABELS.q01Days, X.inp('q01Days', '', '', 'number')) : '')
              );
            })
            .join('');
          C.asyncModal(
            'Health questionnaire',
            qs +
            X.fld('Height (cm)', X.inp('heightCm', '', '', 'number')) +
            X.fld('Weight (kg)', X.inp('weightKg', '', '', 'number')) +
            X.cb('livedAbroad', 'I have lived or worked outside the UK for more than 6 months') +
            X.cb('needleStick', 'I have had a needle-stick or contamination incident in the last 12 months') +
            X.cb('decl', 'I declare that the answers in this questionnaire are correct') +
            C.signaturePad('hq'),
            'Submit',
            function (v) {
              if (!v.decl) {
                X.toast('<b>Confirm</b> the declaration');
                return false;
              }
              var answers = {};
              Object.keys(C.HQ_LABELS).forEach(function (k) {
                if (k.indexOf('q') === 0 && k !== 'q01Days' && v[k] !== undefined) answers[k] = v[k] === 'yes';
              });
              if (v.q01Days) answers.q01Days = Number(v.q01Days);
              return C.sigToUpload('hq', v).then(
                function (sig) {
                  return C.send(
                    'POST',
                    '/staff/me/health-questionnaire',
                    {
                      answers: answers,
                      livedAbroad: !!v.livedAbroad,
                      needleStick: !!v.needleStick,
                      heightCm: v.heightCm ? Number(v.heightCm) : undefined,
                      weightKg: v.weightKg ? Number(v.weightKg) : undefined,
                      signedName: sig.signedName,
                      signatureEvidenceItemId: sig.signatureEvidenceItemId,
                    },
                    'questionnaire submitted · ' + X.chip('amber', 'Awaiting verification').replace(/<\/?span[^>]*>/g, ''),
                  ).then(function (r) {
                    if (r !== false) {
                      var candPid = (C.bridge && C.bridge.staffId) || 'ST-0051';
                      if (X.S && X.S.people && X.S.people[candPid]) {
                        X.S.people[candPid].items = X.S.people[candPid].items || {};
                        X.S.people[candPid].items.OH = {
                          s: 'rcv',
                          by: (C.bridge && C.bridge.meName ? C.bridge.meName + (C.bridge.role === 'cand' ? ' (candidate portal)' : '') : 'Candidate'),
                          rcv: X.TODAY,
                          file: 'Health_Questionnaire_C_H.pdf'
                        };
                      }
                      if (window.__hhPFInvalidate) window.__hhPFInvalidate(candPid, 'OH');
                      if (window.__hhLinkLoad) window.__hhLinkLoad();
                      X.toast('<b>Saved</b> · ' + X.chip('amber', 'Awaiting verification'));
                    }
                    return r;
                  });
                },
                function (e) {
                  X.toast('<b>Not saved</b> · ' + C.H(C.detailOf(e)));
                  return false;
                },
              );
            },
          );
        };
      });
    })();

    ;
    /* Extend person file (pipeline details) with driving, immunisations, payroll, DBS referrals. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        X.ACTS.driveNew = function (d) {
          // Assessor ≠ candidate is enforced by the API (refusal text shown in toast).
          var items = C.DRIVE_ITEMS.map(function (it) {
            return X.fld(
              it[1],
              X.sel(
                'g_' + it[0],
                [
                  ['S', 'S – satisfactory'],
                  ['A', 'A – requires attention'],
                ],
                'S',
              ),
            );
          }).join('');
          C.asyncModal(
            'Driving assessment',
            '<p class="wf-mut">The assessor cannot be the candidate — the server refuses that.</p>' +
            X.fld('Licence last 4', X.inp('licenceLast4', '')) +
            X.fld('Licence expires', X.inp('licenceExpiresOn', '', '', 'date')) +
            X.cb('eyesightOk', 'Eyesight requirement met (read a standard plate at 20.5 m)', true) +
            X.fld('Assessed on', X.inp('assessedOn', X.TODAY, '', 'date')) +
            items +
            X.fld('Comments', X.ta('comments', '')),
            'Save',
            function (v) {
              var grades = C.DRIVE_ITEMS.map(function (it) {
                return { code: it[0], grade: v['g_' + it[0]] || 'S' };
              });
              return C.send(
                'POST',
                '/driving-assessments',
                {
                  staffId: d.sid,
                  licenceLast4: String(v.licenceLast4 || '')
                    .toUpperCase()
                    .slice(0, 4),
                  licenceExpiresOn: v.licenceExpiresOn,
                  eyesightOk: !!v.eyesightOk,
                  assessedOn: v.assessedOn,
                  items: grades,
                  comments: v.comments || undefined,
                },
                'driving assessment recorded',
              );
            },
          );
        };
        X.ACTS.immNew = function (d) {
          C.asyncModal(
            'Record immunisation',
            X.fld(
              'Vaccine',
              X.sel(
                'vaccine',
                [
                  ['TETANUS', 'Tetanus'],
                  ['POLIO', 'Polio'],
                  ['RUBELLA', 'Rubella'],
                  ['TB_TEST', 'TB test'],
                  ['BCG', 'BCG'],
                  ['DIPHTHERIA', 'Diphtheria'],
                  ['HEP_A', 'Hepatitis A'],
                  ['HEP_B', 'Hepatitis B'],
                  ['CHICKENPOX', 'Chickenpox'],
                  ['COVID19', 'COVID-19'],
                ],
                'HEP_B',
              ),
            ) +
            X.fld('Dose label', X.inp('doseLabel', '1')) +
            X.fld('Given on', X.inp('givenOn', X.TODAY, '', 'date')),
            'Save',
            function (v) {
              return C.send(
                'POST',
                '/immunisations',
                { staffId: d.sid, vaccine: v.vaccine, doseLabel: v.doseLabel, givenOn: v.givenOn },
                'immunisation recorded',
              );
            },
          );
        };
        X.ACTS.payUpsert = function (d) {
          C.asyncModal(
            'Payroll / starter details',
            X.fld('NI number', X.inp('niNumber', '')) +
            X.fld('Bank name', X.inp('bankName', '')) +
            X.fld('Account name', X.inp('accountName', '')) +
            X.fld('Sort code', X.inp('sortCode', '')) +
            X.fld('Account number', X.inp('accountNumber', '')) +
            X.fld('UTR (optional)', X.inp('utr', '')) +
            X.fld(
              'Employment status',
              X.sel(
                'employmentStatus',
                [
                  ['BANK', 'Bank'],
                  ['FULL_TIME', 'Full time'],
                  ['PART_TIME', 'Part time'],
                ],
                'FULL_TIME',
              ),
            ) +
            X.fld('Hourly rate', X.inp('payRateHourly', '', '', 'number')) +
            X.fld('Overtime rate', X.inp('overtimeRateHourly', '', '', 'number')) +
            X.fld('Effective from', X.inp('effectiveFrom', X.TODAY, '', 'date')) +
            X.fld('Date of birth', X.inp('dateOfBirth', '', '', 'date')),
            'Save',
            function (v) {
              var body = { staffId: d.sid };
              ['niNumber', 'bankName', 'accountName', 'sortCode', 'accountNumber', 'utr', 'employmentStatus', 'effectiveFrom', 'dateOfBirth'].forEach(
                function (k) {
                  if (v[k]) body[k] = v[k];
                },
              );
              if (v.payRateHourly) body.payRateHourly = Number(v.payRateHourly);
              if (v.overtimeRateHourly) body.overtimeRateHourly = Number(v.overtimeRateHourly);
              return C.send('POST', '/staff-payroll', body, 'payroll saved · rate awaits authorisation');
            },
          );
        };
        X.ACTS.payAuthRate = function (d) {
          return C.send('POST', '/staff-payroll/' + d.id + '/authorise-rate', {}, 'rate authorised');
        };

        /** C13: set operational base (primary location) through the staff PATCH API. */
        X.ACTS.personBase = function (d) {
          var locs = C.load('/locations');
          var opts = (((locs && locs.data) || []).map(function (l) {
            return [l.id, l.name];
          }) || []);
          if (!opts.length) {
            C.toast('No locations available');
            return;
          }
          C.asyncModal(
            'Change base',
            X.fld('Operational base', X.sel('primaryLocationId', opts, d.baseId || opts[0][0])),
            'Save',
            function (v) {
              if (!v.primaryLocationId) return Promise.reject({ detail: 'Choose a base' });
              return C.send(
                'PATCH',
                '/staff/' + d.sid,
                { primaryLocationId: v.primaryLocationId },
                'base updated',
              );
            },
          );
        };
      });
    })();

    ;
    /* Staff Module workflow gaps (blueprints WF-06, WF-12, WF-15, WF-17; PC-05, PC-06, PC-09):
     * - document cards: HR sees Request / Chase / Verify / Reject / Request renewal only. Renewal
     *   sends a request to the employee's app (and email) and the card shows it — no "Received" form.
     * - DVLA check: method (manual or share code), higher-risk 3-monthly checks, block above 6 points.
     * - DBS risk decision with conviction details (person file).
     * - Page 70: absence reported from the crew app, for HR to acknowledge.
     */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        var W = window;
        function today() {
          return X.TODAY;
        }
        function addDays(iso, n) {
          var d = new Date(iso + 'T12:00:00Z');
          d.setUTCDate(d.getUTCDate() + n);
          return d.toISOString().slice(0, 10);
        }
        /** Same rule as packages/rules renewalUploadBy: 14 days, or 7 days before expiry if sooner. */
        function uploadByDefault(exp) {
          var by = addDays(today(), 14);
          if (exp) {
            var before = addDays(exp, -7);
            if (before < by) by = before;
          }
          var tomorrow = addDays(today(), 1);
          return by < tomorrow ? tomorrow : by;
        }
        function reqName(c) {
          return (X.REQ && X.REQ[c] && X.REQ[c].n) || (W.REQ && W.REQ[c] && W.REQ[c].n) || c;
        }

        // ---- PC-09: driving review from above 6 points (was 9 in the prototype) -------------------
        try {
          if (W.RULEDEF) {
            W.RULEDEF.forEach(function (d) {
              if (d[0] === 'dvlaRestr') {
                d[2] = 'Driving review restriction above 6 points, from';
                d[4] = 7;
                d[5] = 'Decision D5 · locked 19 Nov: more than 6 points blocks driving (insurer limit)';
              }
            });
          }
          var r0 = X.S.rules && X.S.rules.dvlaRestr;
          if (r0 && r0.v === 9 && r0.by === 'Product owner') {
            r0.v = 7;
            r0.on = '2026-11-19';
          }
        } catch (_e) {
          /* rules not loaded yet */
        }

        // ---- WF-17: renewal requests ---------------------------------------------------------------
        function renewalsFor(staffNo) {
          var sid = C.staffIdOf(staffNo);
          if (!sid || !C.hasAny(['staff.profile.view_basic', 'staff.profile.manage'])) return null;
          var r = C.load('/staff/' + sid + '/renewal-requests');
          return r && r.data ? r.data : null;
        }
        function openRenewal(staffNo, code) {
          var list = renewalsFor(staffNo);
          if (!list) return null;
          for (var i = 0; i < list.length; i++)
            if (list[i].checkCode === code && list[i].status === 'OPEN') return list[i];
          return null;
        }
        function lastUploaded(staffNo, code) {
          var list = renewalsFor(staffNo);
          if (!list) return null;
          for (var i = 0; i < list.length; i++)
            if (list[i].checkCode === code && list[i].status === 'UPLOADED') return list[i];
          return null;
        }

        if (typeof X.itemActions === 'function') {
          var origItemActions = X.itemActions;
          X.itemActions = function (p, c) {
            if (X.ROLE === 'crew') return origItemActions(p, c);
            if (W.RO && W.RO()) return '';
            var it = p.items[c] || { s: 'none' };
            var d = { p: p.id, c: c };
            var b = [];
            var ren = it.s === 'ok' ? openRenewal(p.id, c) : null;
            if (it.s === 'none' || it.s === 'rej')
              b.push(X.btn(it.s === 'rej' ? 'Request again' : 'Request', 'itReq', d, 'sm', 'send'));
            if (it.s === 'req') b.push(X.btn('Chase', 'itChase', d, 'sm', 'notifications_active'));
            if (it.s === 'rcv') {
              b.push(X.btn('Verify', 'itVer', d, 'sm ok', 'verified'));
              b.push(X.btn('Reject', 'itRej', d, 'sm', 'block'));
            }
            if (it.s === 'ok' && ren) {
              b.push(
                '<span class="sub" style="display:inline-flex;align-items:center;gap:4px">' +
                '<span class="ms" style="font-size:15px">schedule_send</span>' +
                (ren.overdue ? '<b>Renewal overdue</b>' : 'Renewal requested') +
                ' · upload by ' +
                C.H(X.fd(ren.uploadBy)) +
                '</span>',
              );
              b.push(X.btn('Chase', 'renChase', { id: ren.id, p: p.id, c: c }, 'sm', 'notifications_active'));
              b.push(X.btn('Cancel', 'renCancel', { id: ren.id }, 'sm ghost', 'close'));
            } else if (it.s === 'ok') {
              var up = lastUploaded(p.id, c);
              if (up)
                b.push(
                  '<span class="sub"><span class="ms" style="font-size:15px">hourglass_top</span> Renewal uploaded · awaiting verification</span>',
                );
              b.push(X.btn('Request renewal', 'renReq', d, 'sm', 'autorenew'));
            }
            b.push(
              X.btn((it.com && it.com.length ? it.com.length + ' ' : '') + '', 'itCom', d, 'sm ghost', 'chat'),
            );
            return b.join('');
          };
        }

        X.ACTS.renReq = function (d) {
          if (!C.hasPerm('staff.profile.manage'))
            return X.toast('<b>Not allowed</b> · only HR or the Registered Manager can request renewals');
          var p = X.S.people[d.p];
          var it = (p && p.items[d.c]) || {};
          var sid = C.staffIdOf(d.p);
          if (!sid) return X.toast('<b>Not ready</b> · this person is still loading, try again');
          C.asyncModal(
            'Request renewal: ' + C.H(reqName(d.c)),
            '<p class="wf-mut">' +
            C.H(p ? p.name : d.p) +
            ' gets a request in the crew app to upload the renewed document. The card shows the request until they upload it; it then waits for verification.</p>' +
            X.fld('Upload by', X.inp('by', uploadByDefault(it.exp), '', 'date')) +
            X.cb('app', 'Send to the crew app', true) +
            X.cb('email', 'Also send an email reminder', true) +
            X.fld('Message (optional, no health details)', X.ta('msg', '')),
            'Send request',
            function (v) {
              if (!v.app && !v.email) {
                X.toast('<b>Required</b> · choose the app, email or both');
                return false;
              }
              var body = { notifyApp: !!v.app, notifyEmail: !!v.email };
              if (v.by) body.uploadBy = v.by;
              if (v.msg) body.message = String(v.msg).slice(0, 300);
              return C.send(
                'POST',
                '/staff/' + sid + '/checks/' + encodeURIComponent(d.c) + '/renewal-request',
                body,
                'renewal request sent to ' + (p ? p.name : 'the employee'),
              );
            },
          );
        };
        X.ACTS.renChase = function (d) {
          C.asyncModal(
            'Chase renewal: ' + C.H(reqName(d.c)),
            X.fld('New upload-by date', X.inp('by', addDays(today(), 5), '', 'date')) +
            X.fld('How you chased (optional)', X.ta('note', '')),
            'Send reminder',
            function (v) {
              if (!v.by) return false;
              var body = { uploadBy: v.by };
              if (v.note) body.note = String(v.note).slice(0, 300);
              return C.send('POST', '/staff-renewal-requests/' + d.id + '/chase', body, 'reminder sent');
            },
          );
        };
        X.ACTS.renCancel = function (d) {
          C.asyncModal(
            'Cancel renewal request',
            X.fld('Why', X.ta('why', '')),
            'Cancel request',
            function (v) {
              if (!v.why || String(v.why).trim().length < 3) {
                X.toast('<b>Required</b> · a reason');
                return false;
              }
              return C.send('POST', '/staff-renewal-requests/' + d.id + '/cancel', { reason: v.why }, 'request cancelled');
            },
          );
        };

        // ---- WF-06 / PC-05: DVLA check with method and higher-risk flag ---------------------------
        X.ACTS.dvRec = function (d) {
          if (!C.hasAny(['staff.profile.manage', 'fleet.manage']))
            return X.toast('<b>Not allowed</b> · only HR or a manager');
          var lic = X.S.lic && X.S.lic[d.p];
          if (!lic) return X.toast('<b>No licence record</b> · add the driving licence check first');
          var l = lic.dvla || (lic.dvla = { points: 0, cats: 'B' });
          var p = X.S.people[d.p];
          X.modal(
            'DVLA check – ' + C.H(p ? p.name : d.p),
            X.fld(
              'How was it checked?',
              X.sel(
                'm',
                [
                  ['MANUAL', 'Manual check of the DVLA record'],
                  ['SHARE_CODE', 'Share code from the driver'],
                ],
                l.method || 'MANUAL',
              ),
            ) +
            X.fld('Check code / share code from the driver', X.inp('c', '')) +
            '<div class="wf-row">' +
            X.fld('Points', X.inp('pt', String(l.points || 0), '', 'number')) +
            X.fld('Categories', X.inp('ca', l.cats || 'B')) +
            '</div>' +
            X.cb('hi', 'Higher-risk driver (earlier driving offence) – check every 3 months', !!l.hi) +
            '<p class="wf-mini">Rules (D5, locked 19 Nov): every 6 months; every 3 months for higher-risk drivers or from 6 points; more than 6 points blocks driving — no override.</p>',
            'Record check',
            function (v) {
              if (!v.c || String(v.c).trim().length < 4) {
                X.toast('<b>Required</b> · the code from the driver (at least 4 characters)');
                return false;
              }
              var pts = Math.max(0, Math.round(+v.pt || 0));
              var hi = !!v.hi || pts >= 6;
              l.code = String(v.c).trim();
              l.on = today();
              l.points = pts;
              l.cats = v.ca || 'B';
              l.method = v.m === 'SHARE_CODE' ? 'SHARE_CODE' : 'MANUAL';
              if (l.method === 'SHARE_CODE') l.share = l.code;
              else delete l.share;
              l.hi = hi;
              // The API sets the real next-check date; this is the same rule for the page meanwhile.
              var m = hi ? 3 : 6;
              l.next = W.addM ? W.addM(today(), m) : addDays(today(), m * 30);
              if (W.wlog)
                W.wlog(
                  'DVLA licence check (' +
                  (l.method === 'SHARE_CODE' ? 'share code' : 'manual') +
                  '): ' +
                  pts +
                  ' points, categories ' +
                  l.cats +
                  (hi ? ', higher risk' : '') +
                  '; next check ' +
                  X.fd(l.next) +
                  ' [D5]',
                  d.p,
                  'Staff',
                );
              if (pts > 6 && p) {
                p.restr = p.restr || [];
                p.restr.push({ code: 'NO_DRIVING', blocking: true, t: 'Driving blocked – ' + pts + ' points (above 6)', on: today(), by: X.ME().n });
                X.toast('<b>Driving blocked</b> · more than 6 points; allocation as driver is refused');
              } else X.toast('<b>Saved</b> · next check ' + X.fd(l.next));
              if (C.bridge && C.bridge.call) {
                C.bridge.call('POST', '/staff/' + encodeURIComponent(d.p) + '/dvla-checks', {
                  method: l.method,
                  shareCode: l.share || undefined,
                  driverNumber: l.code,
                  points: pts,
                  higherRisk: hi,
                  checkedOn: today()
                }).catch(function () { });
              }
              if (W.save) W.save();
              X.rr();
            },
          );
        };

        // ---- PC-06 / C6 (PC-04): DBS risk decision + red-mark checklist ----------------------------
        var OFFENCES = [
          ['DUI', 'Driving under the influence'],
          ['DRUG', 'Drug offence'],
          ['FRAUD', 'Fraud'],
          ['VIOLENCE', 'Violence'],
          ['THEFT', 'Theft'],
          ['DRIVING_WITHOUT_LICENCE', 'Driving without a licence'],
          ['DRIVING_WITHOUT_INSURANCE', 'Driving without insurance'],
          ['OTHER', 'Other'],
        ];
        var RED_MARK = null;
        function loadRedMark() {
          if (RED_MARK) return RED_MARK;
          var r = C.load('/dbs-red-mark-criteria');
          RED_MARK = {};
          if (r && r.data)
            r.data.forEach(function (c) {
              if (c.active !== false) RED_MARK[c.offenceCategory] = c;
            });
          return RED_MARK;
        }
        function redPrompt(off, custody) {
          var c = loadRedMark()[off];
          if (!c) return '';
          var t = c.checklistPrompt || '';
          if (custody && c.custodyTriggersRed)
            t += ' Custodial sentence recorded — treat as higher risk. Suggested: ' + (c.suggestedDecision || '').replace(/_/g, ' ');
          else if (c.suggestedDecision)
            t += ' Suggested decision: ' + String(c.suggestedDecision).replace(/_/g, ' ');
          return t;
        }
        var DECISIONS = {
          CLEAR: ['green', 'Clear'],
          ACCEPTED_WITH_RISK_ASSESSMENT: ['amber', 'Accepted with risk assessment'],
          NOT_ACCEPTED: ['red', 'Not accepted – cannot be allocated'],
          PENDING: ['blue', 'Decision pending'],
        };
        function dbsCard(sid) {
          if (!C.hasAny(['staff.health.view', 'staff.profile.manage'])) return '';
          var r = C.load('/staff/' + sid + '/dbs');
          var body;
          if (r === undefined) body = X.empty('Loading…');
          else if (r.error) body = C.errBox(r);
          else {
            var cur = ((r.data || []).filter(function (x) {
              return x.current;
            })[0] || null);
            if (!cur) body = X.empty('No DBS certificate recorded yet.');
            else {
              var dd = cur.data || {};
              var dec = DECISIONS[dd.riskDecision] || ['grey', String(dd.riskDecision || '—')];
              var off = OFFENCES.filter(function (o) {
                return o[0] === dd.convictionOffenceCategory;
              })[0];
              body =
                '<dl class="wf-dl">' +
                '<dt>Certificate</dt><dd>' +
                C.H(String(dd.eligibility || '').replace(/_/g, ' ')) +
                ' · issued ' +
                C.H(X.fd(dd.issueDate)) +
                '</dd>' +
                '<dt>What it shows</dt><dd>' +
                (dd.disclosure === 'INFORMATION_DISCLOSED' ? 'Information disclosed' : 'Clear') +
                '</dd>' +
                '<dt>Risk decision</dt><dd>' +
                X.chip(dec[0], dec[1]) +
                '</dd>' +
                (off
                  ? '<dt>Offence</dt><dd>' +
                  C.H(off[1]) +
                  (dd.convictionDate ? ' · ' + C.H(X.fd(dd.convictionDate)) : '') +
                  (dd.servedCustody ? ' · served custody' : '') +
                  (dd.cleanSince ? ' · clean since ' + C.H(X.fd(dd.cleanSince)) : '') +
                  '</dd>'
                  : '') +
                (dd.monitoringReviewOn
                  ? '<dt>Monitoring review</dt><dd>' + C.H(X.fd(dd.monitoringReviewOn)) + '</dd>'
                  : '') +
                '<dt>Policy review</dt><dd>' +
                C.H(X.fd(dd.policyReviewDate)) +
                '</dd></dl>';
            }
          }
          return X.card(
            'DBS risk decision',
            body +
            (C.hasPerm('staff.profile.manage')
              ? '<div class="acts" style="margin-top:8px">' +
              X.btn('Record DBS certificate & decision', 'dbsRisk', { id: sid }, 'sm', 'gavel') +
              '</div>'
              : ''),
          );
        }
        X.ACTS.dbsRisk = function (d) {
          var t = today();
          C.asyncModal(
            'DBS certificate and risk decision',
            '<div class="wf-row">' +
            X.fld(
              'Level',
              X.sel(
                'el',
                [
                  ['ENHANCED_BARRED', 'Enhanced with barred lists'],
                  ['ENHANCED', 'Enhanced'],
                  ['STANDARD', 'Standard'],
                  ['BASIC', 'Basic'],
                ],
                'ENHANCED_BARRED',
              ),
            ) +
            X.fld('Certificate number (12 digits)', X.inp('no', '')) +
            X.fld('Issued', X.inp('iss', t, '', 'date')) +
            '</div>' +
            X.cb('bl', 'Barred lists checked (adults and children)', true) +
            X.cb('us', 'Consent to Update Service checks', true) +
            X.fld(
              'What the certificate shows',
              X.sel(
                'disc',
                [
                  ['CLEAR', 'Clear'],
                  ['INFORMATION_DISCLOSED', 'Information disclosed'],
                ],
                'CLEAR',
              ),
            ) +
            '<p class="wf-mini">If information is disclosed, a named manager makes a case-by-case decision. “Not accepted” blocks allocation with no override.</p>' +
            '<div class="wf-row">' +
            X.fld('Offence', X.sel('off', [['', '—']].concat(OFFENCES), '')) +
            X.fld('Conviction date', X.inp('cd', '', '', 'date')) +
            X.fld('Clean since', X.inp('cs', '', '', 'date')) +
            '</div>' +
            X.cb('cust', 'Served a custodial sentence', false) +
            '<p class="wf-mini" id="wf-red-hint">If information is disclosed, complete the red-mark checklist. The named RM/Director decides — nothing auto-blocks until “Not accepted”.</p>' +
            X.fld('Enquiries with former colleagues (summary, no health details)', X.ta('enq', '')) +
            X.fld(
              'Decision',
              X.sel(
                'dec',
                [
                  ['CLEAR', 'Clear'],
                  ['ACCEPTED_WITH_RISK_ASSESSMENT', 'Accept with a risk assessment'],
                  ['NOT_ACCEPTED', 'Not accepted'],
                  ['PENDING', 'Decision pending'],
                ],
                'CLEAR',
              ),
            ) +
            X.fld('Risk assessment summary', X.ta('ra', '')) +
            '<div class="wf-row">' +
            X.fld('Monitoring review (optional, e.g. 3 months)', X.inp('mon', '', '', 'date')) +
            X.fld('Policy review date', X.inp('rev', W.addM ? W.addM(t, 36) : addDays(t, 1095), '', 'date')) +
            '</div>',
            'Save decision',
            function (v) {
              var disc = v.disc === 'INFORMATION_DISCLOSED';
              if (!/^\d{12}$/.test(String(v.no || '').trim())) {
                X.toast('<b>Required</b> · the 12-digit certificate number');
                return false;
              }
              if (disc && (!v.off || v.dec === 'CLEAR')) {
                X.toast('<b>Required</b> · the offence and a risk decision other than “Clear”');
                return false;
              }
              if (disc && v.off) {
                var hint = redPrompt(v.off, !!v.cust);
                if (hint) X.toast('<b>Red-mark checklist</b> · ' + hint);
              }
              if (v.dec === 'ACCEPTED_WITH_RISK_ASSESSMENT' && !v.ra) {
                X.toast('<b>Required</b> · the risk assessment summary');
                return false;
              }
              var data = {
                eligibility: v.el,
                barredListChecked: !!v.bl,
                certificateNumber: String(v.no).trim(),
                issueDate: v.iss,
                updateServiceConsent: !!v.us,
                disclosure: v.disc,
                riskDecision: v.dec,
                policyReviewDate: v.rev,
              };
              if (v.bl && v.el === 'ENHANCED_BARRED') data.barredLists = ['ADULTS', 'CHILDREN'];
              if (v.ra) data.riskAssessmentSummary = v.ra;
              if (disc) {
                data.convictionOffenceCategory = v.off;
                if (v.cd) data.convictionDate = v.cd;
                data.servedCustody = !!v.cust;
                if (v.cs) data.cleanSince = v.cs;
                if (v.enq) data.colleagueEnquiriesNote = v.enq;
              }
              if (v.mon) data.monitoringReviewOn = v.mon;
              return C.send('POST', '/staff/' + d.id + '/dbs', { data: data }, 'DBS decision recorded');
            },
          );
        };

        C.extendView(16, function (html) {
          var no = X.UI.sel && X.UI.sel[16];
          if (!no || !X.S.people[no]) return html;
          var sid = C.staffIdOf(no);
          if (!sid) return html;
          renewalsFor(no); // warm the cache so document cards can show open requests
          return html;
        });

        // ---- WF-15: absence reported from the crew app ---------------------------------------------
        var CAT = {
          RESPIRATORY: 'Cold, flu or chest',
          GASTRO: 'Stomach bug',
          MUSCULOSKELETAL: 'Back, joints or muscles',
          MENTAL_HEALTH: 'Stress or mental health',
          INJURY: 'Injury',
          FAMILY: 'Family or dependant',
          OTHER: 'Other',
        };
        function stateChip(s) {
          if (s === 'REPORTED') return X.chip('amber', 'Waiting for HR');
          if (s === 'ACKNOWLEDGED') return X.chip('green', 'Acknowledged');
          return X.chip('grey', 'Withdrawn');
        }
        C.addPage(
          70,
          'Absence reports',
          'Staff/Leave & pay',
          function () {
            var q = C.load('/absence-reports');
            var intro = 'People who reported from the crew app that they cannot work. Their future shifts are flagged to control for cover.';
            if (q === undefined) return X.page(70, '', intro, '', X.empty('Loading…'));
            if (q.error) return X.page(70, '', intro, '', C.errBox(q));
            var rows = (q.data || []).map(function (a) {
              return (
                '<tr><td><b>' +
                C.H((a.staff && (a.staff.displayName || a.staff.name)) || '') +
                '</b><span class="sub">' +
                C.H((a.staff && a.staff.staffNo) || '') +
                '</span></td><td>' +
                C.H(X.fd(a.firstDay)) +
                '</td><td>' +
                (a.expectedBack ? C.H(X.fd(a.expectedBack)) : '—') +
                '</td><td>' +
                C.H(CAT[a.category] || a.category || '') +
                '</td><td>' +
                stateChip(a.status) +
                (a.futureShiftsFlagged ? '<span class="sub">' + a.futureShiftsFlagged + ' shift(s) flagged to control</span>' : '') +
                '</td><td class="acts">' +
                (a.status === 'REPORTED' && C.hasPerm('staff.profile.manage')
                  ? X.btn('Acknowledge', 'absAck', { id: a.id }, 'sm pri', 'done')
                  : '') +
                '</td></tr>'
              );
            });
            var open = (q.data || []).filter(function (a) {
              return a.status === 'REPORTED';
            }).length;
            return X.page(
              70,
              '',
              intro,
              '',
              X.rule('Reported by category only. Health details belong in an occupational health referral, not here.') +
              X.card(
                'Reports' + (open ? ' · ' + open + ' waiting' : ''),
                rows.length
                  ? X.tbl(['Person', 'First day', 'Expected back', 'Reason', 'Status', ''], rows)
                  : X.empty('No absence reports.'),
              ),
            );
          },
          ['staff.profile.manage'],
        );
        X.ACTS.absAck = function (d) {
          C.send('POST', '/absence-reports/' + d.id + '/acknowledge', {}, 'absence acknowledged');
        };
      });
    })();

    ;
    /* Staff > Leave & Approvals (73) and Payroll & Overtime (74), each its own tab:
     *   73 Leave = leave approvals + entitlements & types + absence reports (was pages 62, 63, 70)
     *   74 Pay   = shifts worked, hourly rates, overtime and the gross pay run in one place (was page 64, plus new)
     * The old pages are still registered (their handlers are reused) but are no longer in the menu.
     * Runs last (file name sorts after the other staff-*.js files) so it can reuse their views. */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        var TZ = 'Europe/London';

        /** Run an old page's view and keep just its body and header buttons. */
        function capture(n) {
          var view = X.VIEWS[n];
          if (typeof view !== 'function') return { body: '', actions: '' };
          var real = X.page;
          var got = { body: '', actions: '' };
          X.page = function (_n, _e, _d, actions, body) {
            got.actions = actions || '';
            got.body = body || '';
            return got.body;
          };
          try {
            view();
          } catch (e) {
            got.body = X.rule('This section could not be shown.');
          } finally {
            X.page = real;
          }
          return got;
        }

        // ---------------------------------------------------------------- Leave (73)
        C.addPage(
          73,
          'Leave & Approvals',
          'Staff/Leave & Approvals',
          function () {
            var parts = [capture(62), capture(63), capture(70)];
            return X.page(
              73,
              '',
              'Leave requests waiting for a decision, each person’s entitlement and balance, and absence reported from the crew app.',
              parts
                .map(function (p) {
                  return p.actions;
                })
                .join(''),
              parts
                .map(function (p) {
                  return p.body;
                })
                .join(''),
            );
          },
          ['staff.leave.manage', 'staff.profile.manage'],
        );

        // ---------------------------------------------------------------- Pay (74)
        function addDays(iso, n) {
          var d = new Date(iso + 'T00:00:00Z');
          d.setUTCDate(d.getUTCDate() + n);
          return d.toISOString().slice(0, 10);
        }
        function londonDate(iso) {
          return new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
        }
        function weekStart(isoDate) {
          var d = new Date(isoDate + 'T00:00:00Z');
          var back = (d.getUTCDay() + 6) % 7;
          return addDays(isoDate, -back);
        }
        function clock(iso) {
          return new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
        }
        function dayLabel(iso) {
          return new Date(iso).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
        }
        function hrs(min) {
          return (Math.round((min / 60) * 100) / 100).toFixed(2) + ' h';
        }
        function gbp(pence) {
          return '£' + (pence / 100).toFixed(2);
        }
        function pence(rate, minutes) {
          return Math.round((Number(rate) * 100 * minutes) / 60);
        }

        /** Planned vs worked per shift: ordinary = up to the planned length, overtime = beyond it. */
        function shiftRow(e) {
          var plan = Math.max(0, Math.round((Date.parse(e.plannedEnd) - Date.parse(e.plannedStart)) / 60000));
          var en = e.entry;
          var ended = Date.parse(e.plannedEnd) < Date.now();
          if (!en || !en.clockOut) return { e: e, plan: plan, paid: 0, ord: 0, ot: 0, missing: ended };
          var paid = Math.max(
            0,
            Math.round((Date.parse(en.clockOut) - Date.parse(en.clockIn)) / 60000) - (en.breakMinutes || 0),
          );
          var ord = plan > 0 ? Math.min(paid, plan) : paid;
          var ot = plan > 0 ? Math.max(0, paid - plan) : 0;
          return { e: e, plan: plan, paid: paid, ord: ord, ot: ot, missing: false };
        }

        function summarise(people, entries, contractMin) {
          var by = {};
          (people || []).forEach(function (p) {
            by[p.staffId] = { id: p.staffId, name: p.staffName, rows: [], paid: 0, plan: 0, ord: 0, ot: 0, missing: 0, weeks: {} };
          });
          (entries || []).forEach(function (e) {
            var p = by[e.staffId];
            if (!p) return;
            var r = shiftRow(e);
            p.rows.push(r);
            p.plan += r.plan;
            p.paid += r.paid;
            p.ord += r.ord;
            p.ot += r.ot;
            if (r.missing) p.missing += 1;
            if (r.paid && e.entry) {
              var wk = weekStart(londonDate(e.entry.clockIn));
              p.weeks[wk] = (p.weeks[wk] || 0) + r.paid;
            }
          });
          var list = Object.keys(by).map(function (k) {
            var p = by[k];
            var peak = 0;
            var over = 0;
            Object.keys(p.weeks).forEach(function (w) {
              if (p.weeks[w] > peak) peak = p.weeks[w];
              if (contractMin && p.weeks[w] > contractMin) over += 1;
            });
            p.peak = peak;
            p.overWeeks = over;
            return p;
          });
          list.sort(function (a, b) {
            return a.name < b.name ? -1 : 1;
          });
          return list;
        }

        function rateCells(pay, p) {
          // Returns { ordRate, otRate, authorised, text, gross } for one person.
          if (pay === undefined) return { text: '…', gross: null, state: 'loading' };
          if (!pay || pay.error || pay.payRateHourly == null) return { text: '—', gross: null, state: 'none' };
          var auth = !!pay.rateAuthorisedBy;
          var t = '£' + Number(pay.payRateHourly).toFixed(2);
          t += pay.overtimeRateHourly != null ? ' / £' + Number(pay.overtimeRateHourly).toFixed(2) : ' / —';
          var gross = null;
          if (auth) {
            gross = pence(pay.payRateHourly, p.ord);
            if (pay.overtimeRateHourly != null) gross += pence(pay.overtimeRateHourly, p.ot);
          }
          return {
            text: t,
            gross: gross,
            state: auth ? 'ok' : 'pending',
            noOt: pay.overtimeRateHourly == null && p.ot > 0,
            id: pay.id,
          };
        }

        C.addPage(
          74,
          'Payroll & Overtime',
          'Staff/Payroll & Overtime',
          function () {
            var f = X.UI.f.pay || { days: 14 };
            var to = X.TODAY;
            var from = addDays(to, 1 - f.days);
            var intro =
              'Shifts worked, overtime and hourly rates for the period, with the gross pay run below. Gross pay only: no tax, National Insurance or pension.';
            var data = C.load('/shift-time/hours?from=' + from + '&to=' + to);
            var cfg = C.load('/organisation/overtime-config');
            if (data === undefined) return X.page(74, '', intro, '', X.empty('Loading…'));
            if (data.error) return X.page(74, '', intro, '', C.errBox(data));
            var contractMin = cfg && !cfg.error && cfg.weeklyContractMinutes ? cfg.weeklyContractMinutes : 0;
            var people = summarise(data.people, data.entries, contractMin);
            var canManage = C.hasPerm('staff.payroll.manage');

            var totals = { paid: 0, ot: 0, gross: 0, missing: 0, pendingRates: 0 };
            var open = f.open || '';
            var rows = people
              .map(function (p) {
                var pay = C.load('/staff-payroll/' + p.id);
                var rc = rateCells(pay, p);
                totals.paid += p.paid;
                totals.ot += p.ot;
                totals.missing += p.missing;
                if (rc.gross != null) totals.gross += rc.gross;
                if (rc.state === 'pending' || rc.state === 'none') totals.pendingRates += 1;
                var rateChip =
                  rc.state === 'ok'
                    ? X.chip('green', 'Rate authorised')
                    : rc.state === 'pending'
                      ? X.chip('amber', 'Awaiting authorisation')
                      : rc.state === 'none'
                        ? X.chip('grey', 'No rate set')
                        : '';
                var contract = contractMin
                  ? hrs(p.peak) + ' / ' + hrs(contractMin) +
                  (p.overWeeks ? ' ' + X.chip('amber', p.overWeeks + (p.overWeeks > 1 ? ' weeks over' : ' week over')) : '')
                  : hrs(p.peak);
                return (
                  '<tr><td><b>' +
                  C.H(p.name) +
                  '</b>' +
                  (p.missing ? '<span class="sub">' + p.missing + ' shift(s) with no clock-out</span>' : '') +
                  '</td><td>' +
                  p.rows.length +
                  '</td><td>' +
                  hrs(p.paid) +
                  '<span class="sub">planned ' +
                  hrs(p.plan) +
                  '</span></td><td>' +
                  hrs(p.ord) +
                  '</td><td>' +
                  (p.ot ? X.chip('amber', '+' + hrs(p.ot) + ' overtime') : '<span class="wf-mut">None</span>') +
                  '</td><td>' +
                  contract +
                  '</td><td>' +
                  C.H(rc.text) +
                  '<span class="sub">ordinary / overtime per hour</span>' +
                  rateChip +
                  (rc.noOt ? ' ' + X.chip('red', 'Overtime not paid: no overtime rate') : '') +
                  '</td><td>' +
                  (rc.gross != null ? '<b>' + gbp(rc.gross) + '</b>' : '<span class="wf-mut">—</span>') +
                  '</td><td class="acts">' +
                  X.btn('Breakdown', 'payShifts', { id: p.id }, 'sm', 'description') +
                  (canManage ? X.btn(rc.state === 'none' ? 'Set rate' : 'Change rate', 'payUpsert', { sid: p.id }, 'sm') : '') +
                  (canManage && rc.state === 'pending' && rc.id ? X.btn('Authorise rate', 'payAuthRate', { id: rc.id }, 'sm ok') : '') +
                  '</td></tr>'
                );
              })
              .join('');

            var detail = '';

            var daysSel =
              '<div class="wf-a" style="margin-bottom:.7rem"><label class="wf-mini">Period </label>' +
              '<select data-chg="payDays" style="width:auto">' +
              [7, 14, 28]
                .map(function (n) {
                  return '<option value="' + n + '"' + (n === f.days ? ' selected' : '') + '>Last ' + n + ' days</option>';
                })
                .join('') +
              '</select> <span class="wf-mini">' +
              C.H(X.fd(from)) +
              ' – ' +
              C.H(X.fd(to)) +
              '</span></div>';

            var runs = capture(64);
            var body =
              X.kpis([
                ['Estimated gross pay', gbp(totals.gross), 'Authorised rates only. The pay run below is the authorised figure.'],
                [
                  'Hours worked',
                  hrs(totals.paid),
                  'Ordinary ' + hrs(totals.paid - totals.ot) + ' · Overtime ' + hrs(totals.ot) +
                  (totals.paid ? ' (' + Math.round((totals.ot / totals.paid) * 1000) / 10 + '%)' : ''),
                  totals.ot ? 'amber' : '',
                ],
                ['Pay period', C.H(X.fd(from)) + ' – ' + C.H(X.fd(to)), people.length + ' people with shifts'],
                ['Rates to sort', totals.pendingRates, 'No rate, or awaiting authorisation', totals.pendingRates ? 'amber' : 'green'],
              ]) +
              X.card(
                'Hours, overtime and rates',
                daysSel +
                (rows
                  ? X.tbl(
                    ['Person', 'Shifts', 'Worked', 'Ordinary', 'Overtime', 'Busiest week / contract', 'Hourly rate', 'Est. gross', ''],
                    rows,
                  )
                  : X.empty('No shifts in this period.')),
                '<span class="wf-mini">Overtime is counted per shift, beyond the planned length. The busiest week is shown against ' +
                (contractMin ? hrs(contractMin) + ' contracted hours' : 'contracted hours (not set)') +
                '. The estimate is a preview: the pay run below is the authorised figure.</span>',
              ) +
              detail +
              runs.body;

            return X.page(
              74,
              '',
              intro,
              canManage
                ? X.btn('Overtime config', 'payCfg', { m: contractMin || 2250, ot: (cfg && cfg.overtimeMultiplier) || 1.5, wk: (cfg && cfg.weekendMultiplier) || 1.25 }, 'sm', 'tune') +
                X.btn('Draft pay run for this period', 'payDraftPeriod', { from: from, to: to }, 'pri', 'task_alt')
                : '',
              body,
            );
          },
          ['staff.payroll.view', 'staff.payroll.manage'],
        );

        X.ACTS.payCfg = function (d) {
          var hrsDef = Math.round(((Number(d.m) || 2250) / 60) * 10) / 10;
          C.asyncModal(
            'Overtime & contracted hours',
            X.fld('Standard weekly hours', X.inp('stdHrs', String(hrsDef), '', 'number')) +
            X.fld('Overtime multiplier', X.inp('otMult', String(d.ot || 1.5), '', 'number')) +
            X.fld('Weekend multiplier', X.inp('wkMult', String(d.wk || 1.25), '', 'number')),
            'Save',
            function (v) {
              var h = Number(v.stdHrs);
              if (!h || h <= 0) {
                X.toast('<b>Required</b> · weekly hours must be above 0');
                return false;
              }
              return C.send(
                'PUT',
                '/organisation/overtime-config',
                {
                  standardWeeklyHours: h,
                  overtimeMultiplier: Number(v.otMult) || 1.5,
                  weekendMultiplier: Number(v.wkMult) || 1.25,
                },
                'overtime config saved',
              );
            },
          );
        };

        X.ACTS.payDays = function (d, el) {
          X.UI.f.pay = { days: Number(el.value) || 14 };
          X.rr();
        };
        /** Pay breakdown for one person: ordinary and overtime hours at their rates, then every shift. */
        function breakdownHtml(sel, pay) {
          var ordRate = pay && !pay.error && pay.payRateHourly != null ? Number(pay.payRateHourly) : null;
          var otRate = pay && !pay.error && pay.overtimeRateHourly != null ? Number(pay.overtimeRateHourly) : null;
          var authorised = !!(pay && pay.rateAuthorisedBy);
          var ordPence = ordRate != null ? pence(ordRate, sel.ord) : 0;
          var otPence = otRate != null ? pence(otRate, sel.ot) : 0;
          var tiles = X.kpis([
            ['Ordinary hours', hrs(sel.ord), ordRate != null ? '@ £' + ordRate.toFixed(2) + ' an hour = ' + gbp(ordPence) : 'No hourly rate set'],
            [
              'Overtime hours',
              hrs(sel.ot),
              sel.ot
                ? otRate != null
                  ? '@ £' + otRate.toFixed(2) + ' an hour = ' + gbp(otPence)
                  : 'No overtime rate set: not paid'
                : 'Nothing beyond planned shift lengths',
              sel.ot ? 'amber' : '',
            ],
            [
              'Gross pay for the period',
              authorised ? gbp(ordPence + otPence) : '—',
              authorised ? 'Gross only: no tax, National Insurance or pension' : 'Shown once the rate is authorised',
              authorised ? 'green' : 'amber',
            ],
          ]);
          var unchecked = 0;
          var rows = sel.rows
            .slice()
            .sort(function (a, b) {
              return a.e.plannedStart < b.e.plannedStart ? -1 : 1;
            })
            .map(function (r) {
              var en = r.e.entry;
              var st =
                en && en.clockOut
                  ? en.corrected
                    ? X.chip('blue', 'Corrected')
                    : X.chip('green', 'Recorded')
                  : r.missing
                    ? X.chip('red', 'No clock-out: manager check')
                    : '<span class="wf-mut">Not worked yet</span>';
              if (r.missing) unchecked += 1;
              var line = (r.ord && ordRate != null ? pence(ordRate, r.ord) : 0) + (r.ot && otRate != null ? pence(otRate, r.ot) : 0);
              return (
                '<tr><td>' + C.H(dayLabel(r.e.plannedStart)) + '<span class="sub">' + C.H(r.e.vehicleLabel || '') + '</span></td><td>' +
                clock(r.e.plannedStart) + ' – ' + clock(r.e.plannedEnd) + '</td><td>' +
                (en && en.clockOut ? clock(en.clockIn) + ' – ' + clock(en.clockOut) : '—') + '</td><td>' +
                (en && en.breakMinutes ? en.breakMinutes + ' min' : '—') + '</td><td>' +
                (r.ord ? hrs(r.ord) : '—') + '</td><td>' + (r.ot ? '<b>' + hrs(r.ot) + '</b>' : '—') + '</td><td>' + st +
                '</td><td>' + (line ? gbp(line) : '—') + '</td></tr>'
              );
            })
            .join('');
          return (
            tiles +
            (unchecked ? X.rule(unchecked + ' shift(s) have no clock-out. Fix them in Shifts & Rota > Hours before the pay run.') : '') +
            (rows
              ? X.tbl(['Day', 'Planned', 'Clocked in – out', 'Unpaid break', 'Ordinary', 'Overtime', 'Status', 'Pay'], rows)
              : X.empty('No shifts in this period.'))
          );
        }
        X.ACTS.payShifts = function (d) {
          var f = X.UI.f.pay || { days: 14 };
          var to = X.TODAY;
          var from = addDays(to, 1 - f.days);
          var data = C.load('/shift-time/hours?from=' + from + '&to=' + to);
          if (!data || data.error) return;
          var sel = summarise(data.people, data.entries, 0).filter(function (p) {
            return p.id === d.id;
          })[0];
          if (!sel) return;
          X.UI.modal = {
            title: 'Pay breakdown · ' + sel.name + ' · ' + X.fd(from) + ' – ' + X.fd(to),
            wide: 1,
            ok: '',
            body: breakdownHtml(sel, C.load('/staff-payroll/' + sel.id)),
          };
          X.rr();
        };
        X.ACTS.payDraftPeriod = function (d) {
          return C.send('POST', '/payroll-runs', { periodStart: d.from, periodEnd: d.to }, 'draft pay run created');
        };

        // ---------------------------------------------------------------- menu: only Leave and Pay
        (function tidy() {
          for (var i = 0; i < X.MODS.length; i++) {
            var m = X.MODS[i];
            if (m.n !== 'Staff') continue;
            // The old 'Leave & pay' group goes; Leave & Approvals and Payroll & Overtime each get their own tab.
            m.g = m.g.filter(function (g) {
              return g[0] !== 'Leave & pay';
            });
            m.p = [];
            m.g.forEach(function (g) {
              g[1].forEach(function (x) {
                m.p.push(x);
                X.TITLES[x[0]] = x[1];
              });
            });
          }
        })();
      });
    })();

    ;
    /* Staff > Leave & Approvals (73): decisions first, in the layout of the Stitch design.
     *   - summary tiles: waiting, absent today, shifts affected
     *   - one card per request, with a cover note and Approve / Decline on the card
     *   - "Approve all routine" for requests that touch no planned shift
     *   - recent decisions, then entitlements and absence reports (the old Leave page content)
     * Also adds the small amount of CSS the new cards need.
     * Runs after staff-zmerge.js (file name sorts later). */
    (function () {
      'use strict';
      window.__hhExtModules = window.__hhExtModules || [];
      window.__hhExtModules.push(function (X, C) {
        var style = document.createElement('style');
        style.textContent =
          '.st-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:.8rem;margin-bottom:1rem}' +
          '.st-tile{display:flex;align-items:center;gap:.8rem;background:var(--cy-card,#fff);border:1px solid color-mix(in srgb,var(--cy-cyan,#1667d9) 34%,var(--cy-line,#e6e9f0));border-radius:14px;padding:.85rem 1rem;box-shadow:var(--cy-glow,0 1px 3px rgba(15,27,45,.05))}' +
          '.st-tile small{display:block;font-size:.68rem;letter-spacing:.07em;text-transform:uppercase;color:var(--cy-mut,#5b6475);font-weight:700}.st-tile b{font-size:1.35rem;font-weight:800;color:var(--cy-ink,#12224f);font-variant-numeric:tabular-nums}' +
          '.st-tile .st-tm{margin-left:auto;font-size:.78rem;color:var(--cy-mut,#5b6475);text-align:right}' +
          '.st-ti{width:42px;height:42px;border-radius:11px;display:flex;align-items:center;justify-content:center;flex:0 0 auto;border:1px solid transparent}.st-ti.blue{background:var(--cy-prim-bg,#e8edf9);color:var(--cy-cyan,#1b2f6e);border-color:var(--cy-prim-bd,transparent)}.st-ti.red{background:var(--rdb,#fde8e8);color:var(--rd,#b42318);border-color:color-mix(in srgb,var(--cy-coral,#f43f5e) 42%,transparent)}.st-ti.green{background:var(--okb,#e3f6ea);color:var(--ok,#18794e);border-color:color-mix(in srgb,var(--cy-mint,#34d399) 42%,transparent)}' +
          '.st-h{display:flex;justify-content:space-between;align-items:center;margin:1.1rem 0 .6rem}.st-h h3{margin:0;font-size:1.05rem;display:flex;align-items:center;gap:.45rem;color:var(--cy-ink,#12224f);letter-spacing:-.01em}' +
          '.st-badge{background:var(--cy-prim-bg,#1b2f6e);color:var(--cy-prim,#fff);border:1px solid var(--cy-prim-bd,transparent);border-radius:99px;font-size:.74rem;font-weight:700;padding:.08rem .55rem}' +
          '.st-card{display:flex;gap:.9rem;border:1px solid color-mix(in srgb,var(--cy-sky,#60a5fa) 32%,var(--cy-line,#e6e9f0));border-left:4px solid var(--cy-sky,#1b2f6e);border-radius:14px;background:var(--cy-card,#fff);padding:.95rem 1.05rem;margin-bottom:.8rem;box-shadow:var(--cy-glow,0 1px 3px rgba(15,27,45,.05))}' +
          '.st-card.red{border-color:color-mix(in srgb,var(--cy-coral,#f43f5e) 38%,var(--cy-line,#e6e9f0));border-left-color:var(--cy-coral,#b42318)}.st-card.amber{border-color:color-mix(in srgb,var(--cy-amber,#f59e0b) 38%,var(--cy-line,#e6e9f0));border-left-color:var(--cy-amber,#b7791f)}' +
          '.st-av{flex:0 0 auto;width:46px;height:46px;border-radius:11px;background:var(--cy-prim-bg,#e8edf9);color:var(--cy-cyan,#1b2f6e);border:1px solid var(--cy-prim-bd,transparent);font-weight:800;display:flex;align-items:center;justify-content:center}.st-av.sm{width:34px;height:34px;font-size:.8rem}' +
          '.st-card.red .st-av{background:var(--rdb,#fde8e8);color:var(--rd,#b42318);border-color:color-mix(in srgb,var(--cy-coral,#f43f5e) 42%,transparent)}' +
          '.st-main{flex:1;min-width:0}.st-top{display:flex;flex-wrap:wrap;gap:.4rem .6rem;align-items:center}.st-name{font-size:1.02rem;font-weight:700;color:var(--cy-ink,#12224f)}' +
          '.st-chip{font-size:.72rem;background:var(--cy-raise,#eef1f8);color:var(--cy-mut,#33415f);border:1px solid var(--cy-line2,#dfe3ea);border-radius:6px;padding:.08rem .45rem;font-weight:600}' +
          '.st-pill{margin-left:auto;display:inline-flex;align-items:center;gap:.25rem;font-size:.74rem;font-weight:700;border-radius:99px;padding:.15rem .65rem;background:var(--cy-prim-bg,#e8edf9);color:var(--cy-cyan,#33415f);border:1px solid var(--cy-prim-bd,transparent)}.st-pill.red{background:var(--rdb,#fde8e8);color:var(--rd,#b42318);border-color:color-mix(in srgb,var(--cy-coral,#f43f5e) 42%,transparent)}.st-pill.amber{background:var(--amb,#fdf1d8);color:var(--am,#8a5a00);border-color:color-mix(in srgb,var(--cy-amber,#f59e0b) 42%,transparent)}.st-pill .ms{font-size:14px}' +
          '.st-meta{color:var(--cy-mut,#5b6475);font-size:.86rem;margin-top:.25rem;display:flex;align-items:center;gap:.3rem;flex-wrap:wrap}.st-meta .ms{font-size:15px}' +
          '.st-cover{display:flex;flex-wrap:wrap;gap:.7rem;align-items:center;justify-content:space-between;background:var(--cy-raise,#f1f5fd);border:1px solid var(--cy-line,#e6e9f0);border-radius:10px;padding:.7rem .85rem;margin-top:.65rem}' +
          '.st-card.red .st-cover{background:color-mix(in srgb,var(--cy-coral,#f43f5e) 9%,var(--cy-card,#fff));border-color:color-mix(in srgb,var(--cy-coral,#f43f5e) 32%,var(--cy-line,#e6e9f0))}.st-cover b.k{display:block;font-size:.68rem;letter-spacing:.07em;text-transform:uppercase;color:var(--cy-cyan,#1b2f6e)}.st-card.red .st-cover b.k{color:var(--rd,#b42318)}' +
          '.st-note{display:block;color:var(--cy-mut,#5b6475);font-size:.82rem;margin-top:.25rem}.st-cover .acts{display:flex;gap:.45rem;flex-wrap:wrap}' +
          '.st-recent{background:var(--cy-card,#fff);border:1px solid var(--cy-line,#e6e9f0);border-radius:14px;padding:.2rem 1rem;margin-bottom:1rem;box-shadow:var(--cy-glow,none)}' +
          '.st-done{display:flex;align-items:center;gap:.8rem;padding:.65rem 0;border-top:1px solid var(--cy-line,#eef0f4)}.st-done:first-child{border-top:0}.st-dmain{flex:1;min-width:0;color:var(--cy-ink,#12224f)}.st-when{min-width:150px;text-align:right;color:var(--cy-mut,#5b6475);font-size:.84rem}' +
          '.wk-c.night{background:color-mix(in srgb,var(--cy-orchid,#a855f7) 10%,var(--cy-card,#eef1fb));border-color:color-mix(in srgb,var(--cy-orchid,#a855f7) 35%,var(--cy-line,#dfe3ea))}.wk-c.bad{background:var(--rdb,#fdf1f0);border:1px solid color-mix(in srgb,var(--cy-coral,#f43f5e) 50%,transparent)}' +
          '.wk-c .nc{display:block;color:var(--rd,#b42318);font-size:.68rem;font-weight:700;letter-spacing:.05em;text-transform:uppercase;margin-top:.15rem}' +
          '.uc-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:.7rem}' +
          '.uc{border:1px solid var(--cy-line2,#dfe3ea);border-radius:12px;padding:.75rem;display:flex;flex-direction:column;gap:.3rem;background:var(--cy-raise,#fff)}' +
          '.uc small{color:var(--cy-mut,#5b6475)}.uc .acts{display:flex;gap:.4rem;margin-top:.3rem}.uc-t{display:flex;justify-content:space-between;gap:.5rem}';
        document.head.appendChild(style);

        function capture(n) {
          var view = X.VIEWS[n];
          if (typeof view !== 'function') return { body: '', actions: '' };
          var real = X.page;
          var got = { body: '', actions: '' };
          X.page = function (_n, _e, _d, actions, body) {
            got.actions = actions || '';
            got.body = body || '';
            return got.body;
          };
          try {
            view();
          } catch (e) {
            got.body = X.rule('This section could not be shown.');
          } finally {
            X.page = real;
          }
          return got;
        }

        function addDays(iso, n) {
          var d = new Date(iso + 'T00:00:00Z');
          d.setUTCDate(d.getUTCDate() + n);
          return d.toISOString().slice(0, 10);
        }
        function initials(name) {
          return String(name || '?')
            .split(/\s+/)
            .slice(0, 2)
            .map(function (w) {
              return w.charAt(0).toUpperCase();
            })
            .join('');
        }
        function list(r) {
          return r && !r.error && Array.isArray(r.data) ? r.data : [];
        }
        function isSick(r) {
          return r.typeCode === 'SICK';
        }
        function soon(r) {
          return r.startsOn <= addDays(X.TODAY, 3);
        }
        function isRoutine(r) {
          return !(r.overlapsShiftIds && r.overlapsShiftIds.length) && !soon(r) && r.requestedBy !== C.bridge.meId;
        }

        function ic(n) {
          return '<span class="ms">' + n + '</span>';
        }
        function range(r) {
          return X.fd(r.startsOn) + (r.endsOn !== r.startsOn ? ' – ' + X.fd(r.endsOn) : '');
        }
        function who(r) {
          return (
            '<div class="st-av">' + C.H(initials(r.displayName)) + '</div>'
          );
        }

        X.VIEWS[73] = function () {
          var pend = C.load('/leave-requests?status=REQUESTED');
          var appr = C.load('/leave-requests?status=APPROVED');
          var rej = C.load('/leave-requests?status=REJECTED');
          var intro = 'Review and decide leave and absence, with the effect on the rota in front of you.';
          if (pend === undefined || appr === undefined || rej === undefined) return X.page(73, '', intro, '', X.empty('Loading…'));
          if (pend.error) return X.page(73, '', intro, '', C.errBox(pend));

          var P = list(pend);
          var apprList = list(appr);
          if (X.S) X.S.approvedLeave = apprList;
          var today = X.TODAY;
          var away = apprList.filter(function (r) {
            return r.startsOn <= today && r.endsOn >= today;
          });
          var sickAway = away.filter(isSick).length;
          function isOwnLeave(r) {
            return r.requestedBy === C.bridge.meId || (C.bridge.staffId && r.staffId === C.bridge.staffId);
          }
          var urgent = P.filter(function (r) {
            return !isRoutine(r) && !isOwnLeave(r);
          }).length;
          var affected = P.reduce(function (n, r) {
            return n + ((r.overlapsShiftIds && r.overlapsShiftIds.length) || 0);
          }, 0);
          var routine = P.filter(function (r) { return isRoutine(r) && !isOwnLeave(r); });
          var canDecide = C.hasPerm('staff.leave.manage');

          var tiles =
            '<div class="st-tiles">' +
            '<div class="st-tile"><span class="st-ti blue">' + ic('inbox') + '</span><div><small>PENDING ACTION</small><b>' + P.length + ' Request' + (P.length === 1 ? '' : 's') + '</b></div>' +
            '<span class="st-tm">' + routine.length + ' Routine · ' + (P.length - routine.length) + ' To check</span></div>' +
            '<div class="st-tile"><span class="st-ti red">' + ic('person_off') + '</span><div><small>CURRENTLY ABSENT</small><b>' + away.length + ' Staff</b></div>' +
            '<span class="st-tm">' + sickAway + ' Sick · ' + (away.length - sickAway) + ' Leave</span></div>' +
            '<div class="st-tile"><span class="st-ti ' + (affected ? 'red' : 'green') + '">' + ic('event_busy') + '</span><div><small>SHIFTS AFFECTED</small><b>' + affected + ' Shift' + (affected === 1 ? '' : 's') + '</b></div>' +
            '<span class="st-tm">' + (affected ? 'Need cover before approving' : 'None affected') + '</span></div>' +
            '</div>';

          var cards = P.map(function (r) {
            var n = (r.overlapsShiftIds && r.overlapsShiftIds.length) || 0;
            var mine = isOwnLeave(r);
            var sick = isSick(r);
            var tone = n ? 'red' : sick || soon(r) ? 'amber' : '';
            var pill = n
              ? '<span class="st-pill red">' + ic('warning') + 'Shift needs cover</span>'
              : sick
                ? '<span class="st-pill red">' + ic('medical_services') + 'Sickness</span>'
                : soon(r)
                  ? '<span class="st-pill amber">' + ic('schedule') + 'Starts soon</span>'
                  : '<span class="st-pill">' + ic('event_available') + 'Planned leave</span>';
            var head =
              n
                ? '<b class="k">STAFFING ALERT: SHIFT UNCOVERED</b>' + n + ' planned shift' + (n > 1 ? 's fall' : ' falls') + ' in these dates. Arrange cover' + (sick ? '' : ' before approving') + '.'
                : '<b class="k">NO SHIFTS AFFECTED</b>Nothing is planned for <b>' + C.H(r.displayName) + '</b> on these dates.';
            var acts = '';
            if (mine) acts = '<span class="wf-mut">Your request: someone else decides</span>';
            else if (canDecide) {
              if (n) acts += X.btn('Assign cover', 'leaveCover', {}, 'sm', 'person_add');
              if (!sick) acts = X.btn('Decline', 'leaveReject', { id: r.id }, 'sm') + acts;
              acts += X.btn(sick ? 'Acknowledge sickness' : 'Approve leave', 'leaveApprove', { id: r.id }, 'sm ok', 'check');
            }
            return (
              '<div class="st-card ' + tone + '">' + who(r) + '<div class="st-main">' +
              '<div class="st-top"><b class="st-name">' + C.H(r.displayName) + '</b><span class="st-chip">' + C.H(r.staffNo) + '</span>' + pill + '</div>' +
              '<div class="st-meta"><b>' + C.H(r.typeName) + '</b> (' + r.days + ' day' + (r.days > 1 ? 's' : '') + ') · ' + ic('schedule') + ' ' + range(r) + '</div>' +
              '<div class="st-cover"><div><div>' + head + '</div>' +
              (r.reason ? '<i class="st-note">Note: “' + C.H(r.reason) + '”</i>' : '') + '</div>' +
              '<span class="acts">' + acts + '</span></div></div></div>'
            );
          }).join('');

          var done = list(appr)
            .concat(list(rej))
            .sort(function (a, b) {
              return a.createdAt < b.createdAt ? 1 : -1;
            })
            .slice(0, 6)
            .map(function (r) {
              return (
                '<div class="st-done"><div class="st-av sm">' + C.H(initials(r.displayName)) + '</div><div class="st-dmain"><b>' + C.H(r.displayName) +
                '</b> <span class="wf-mut">· ' + C.H(r.staffNo) + '</span><div class="st-meta">' + C.H(r.typeName) + ' · ' + range(r) +
                ' (' + r.days + ' day' + (r.days > 1 ? 's' : '') + ')' +
                (r.status === 'REJECTED' && r.decisionNote ? ' · Reason: ' + C.H(r.decisionNote) : '') + '</div></div>' +
                '<span>' + (r.status === 'APPROVED' ? X.chip('green', 'Approved') : X.chip('red', 'Declined')) + '</span>' +
                '<span class="st-when">Requested ' + X.fd(String(r.createdAt || '').slice(0, 10)) + '</span></div>'
              );
            })
            .join('');

          var old = [capture(63), capture(70)];
          var head2 = '';
          if (canDecide) {
            head2 += X.btn('Record emergency leave', 'leaveEmergency', {}, '', 'warning');
            if (routine.length)
              head2 += X.btn('Approve all routine (' + routine.length + ')', 'leaveApproveRoutine', { ids: routine.map(function (r) { return r.id; }).join(',') }, 'pri', 'task_alt');
          }
          return X.page(
            73,
            '',
            intro,
            head2 + old.map(function (p) { return p.actions; }).join(''),
            tiles +
            '<div class="st-h"><h3>' + ic('inbox') + ' Decisions required <span class="st-badge">' + P.length + '</span></h3><span class="wf-mut">Shifts checked against the rota</span></div>' +
            (cards || X.card('', X.empty('Nothing waiting for a decision.'))) +
            '<div class="st-h"><h3>' + ic('history') + ' Recent decisions</h3><span class="wf-mut">Every decision is audited</span></div>' +
            '<div class="st-recent">' + (done || X.empty('No decisions yet.')) + '</div>' +
            old.map(function (p) { return p.body; }).join(''),
          );
        };

        X.ACTS.leaveCover = function () {
          X.UI.tab.t34 = 'open';
          X.show(34);
        };
        X.ACTS.leaveEmergency = function () {
          var staff = C.load('/staff');
          var types = C.load('/leave-types');
          var people = ((staff && staff.data) || []).map(function (s) {
            return [s.id, (s.displayName || s.staffNo || s.id) + (s.staffNo ? ' (' + s.staffNo + ')' : '')];
          });
          if (!people.length) {
            X.toast('<b>Loading people</b> · try again in a moment');
            return;
          }
          var opts = ((types && types.data) || []).map(function (t) {
            return [t.code, t.name];
          });
          if (!opts.length) opts = [['SICK', 'Sick'], ['ANNUAL', 'Annual'], ['OTHER', 'Other'], ['UNPAID', 'Unpaid']];
          C.asyncModal(
            'Record emergency leave',
            '<p class="wf-mut">Records the leave now for the person. A second person still has to approve it.</p>' +
            X.fld('Person', X.sel('staffId', people, people[0][0])) +
            X.fld('Type', X.sel('typeCode', opts, 'SICK')) +
            '<div class="wf-row">' + X.fld('From', X.inp('startsOn', X.TODAY, '', 'date')) + X.fld('To', X.inp('endsOn', X.TODAY, '', 'date')) + '</div>' +
            X.fld('Reason', X.ta('reason', '')),
            'Record',
            function (v) {
              return C.send('POST', '/leave-requests', { staffId: v.staffId, typeCode: v.typeCode, startsOn: v.startsOn, endsOn: v.endsOn, reason: v.reason || undefined }, 'emergency leave recorded');
            },
          );
        };

        X.ACTS.leaveApproveRoutine = function (d) {
          var ids = String(d.ids || '').split(',').filter(Boolean);
          if (!ids.length) return;
          C.asyncModal(
            'Approve all routine requests',
            '<p>Approve ' + ids.length + ' request' + (ids.length > 1 ? 's' : '') +
            '? Each one has no planned shift in its dates, starts more than 3 days away, and was not asked for by you. Each approval is recorded with your name.</p>',
            'Approve ' + ids.length,
            function () {
              return ids.reduce(function (p, id) {
                return p.then(function (ok) {
                  if (ok === false) return false;
                  return C.send('POST', '/leave-requests/' + id + '/approve', {}, 'leave approved');
                });
              }, Promise.resolve(true));
            },
          );
        };

        X.TITLES[73] = 'Leave & Approvals';
        X.TITLES[74] = 'Payroll & Overtime';

        // ---- Baked-in Crew App (View 8) Mobile Self-Service Workflows: Fit-for-Duty, Clock-In/Out, Absence, Renewals, Leave, Corrections ----
        C.extendView(8, function (html) {
          var t = (X.UI.tab && X.UI.tab.ph) || 'shift';
          var navAdd =
            '<button class="' + (t === 'fit' ? 'on' : '') + '" data-act="tab" data-k="ph" data-v="fit"><span class="ms">favorite</span>Fit</button>' +
            '<button class="' + (t === 'me' ? 'on' : '') + '" data-act="tab" data-k="ph" data-v="me"><span class="ms">person</span>Me</button>';
          var out = html.replace('</nav></div></div>', navAdd + '</nav></div></div>');

          if (t === 'fit') {
            var myFit = (C.load('/fitness-declarations?staffId=ME&date=' + encodeURIComponent(X.TODAY)) || {}).data || [];
            var fitBody =
              '<div class="ph-sec">Pre-Shift Fit-for-Duty Declaration</div>' +
              '<label class="ph-fld">Temperature band<select id="crewFitTemp"><option value="NORMAL">Normal (34.0–37.3 °C)</option><option value="HIGH">Fever / High (&gt; 37.3 °C)</option></select></label>' +
              '<label class="ph-fld" style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="crewFitAlc" checked style="width:auto"> Free from alcohol or impairing medicine</label>' +
              '<label class="ph-fld" style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="crewFitRest" checked style="width:auto"> Had ≥ 11 hours rest &amp; fit for patient handling</label>' +
              '<button class="ph-cta" data-act="crewFitSubmit">Submit Fit-for-Duty</button>' +
              '<div class="ph-sec" style="margin-top:12px">Today’s Declarations (' + myFit.length + ')</div>' +
              (myFit.slice(0, 4).map(function (r) {
                return '<div class="ph-gate ' + (r.allOk === false ? 'bad' : 'ok') + '"><span class="ms">' + (r.allOk === false ? 'error' : 'check_circle') + '</span><div><b>' + C.H(r.staffId) + '</b><small>' + C.H(r.temperatureBand) + ' · ' + (r.allOk === false ? 'Not fit (blocked)' : 'Fit for duty') + '</small></div></div>';
              }).join('') || '<p class="ph-note">No declarations logged yet today.</p>');
            out = out.replace(/<div class="ph-body">[\s\S]*?<\/div><nav class="ph-nav">/, '<div class="ph-body">' + fitBody + '</div><nav class="ph-nav">');
          }

          if (t === 'me') {
            var myPid = (C.bridge && C.bridge.staffId) || 'ST-0042';
            var myP = (X.S && X.S.people && X.S.people[myPid]) || null;
            var rqs = ((C.load('/staff/me/renewal-requests') || {}).data) || [];
            var abs = ((C.load('/staff/me/absence-reports') || {}).data) || [];
            var openRqs = rqs.filter(function (r) { return r.status === 'OPEN' || r.status === 'REQUESTED'; });
            var selfCodes = ['ID', 'RTW', 'DL', 'QUAL', 'DBS', 'CONF', 'ICT', 'EMPD'];
            var compRows = myP ? selfCodes.map(function (c) {
              var it = (myP.items && myP.items[c]) || { s: 'none' };
              var isForm = (c === 'CONF' || c === 'ICT' || c === 'EMPD');
              var stTxt = it.s === 'ok' ? 'Verified' : it.s === 'rcv' ? 'Awaiting verification' : it.s === 'rej' ? 'Rejected' : it.s === 'req' ? 'Requested' : 'Missing';
              var cls = it.s === 'ok' ? 'ok' : it.s === 'rej' ? 'bad' : 'ok';
              var actBtn = isForm
                ? '<button class="ph-btn" data-act="secOpen" data-p="' + C.H(myPid) + '" data-c="' + c + '">' + (it.s === 'ok' ? 'View' : 'Fill / Sign') + '</button>'
                : (it.s !== 'rcv' ? '<button class="ph-btn" data-act="itUp" data-p="' + C.H(myPid) + '" data-c="' + c + '">' + (it.s === 'ok' ? 'Renewal' : 'Upload') + '</button>' : '<small>Pending HR</small>');
              return '<div class="ph-gate ' + cls + '"><span class="ms">' + (isForm ? 'edit_document' : 'badge') + '</span><div><b>' + C.H(c) + ' · ' + stTxt + '</b><small>' + C.H(it.file || (it.rej && it.rej.why) || 'Tap to update') + '</small></div>' + actBtn + '</div>';
            }).join('') : '';
            var meBody =
              '<div class="ph-sec">Crew Self-Service Actions</div>' +
              '<div style="display:grid;gap:8px">' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="crewAbsNew">Report sickness / absence</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="myLeaveNew">Request annual / special leave</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="crewCorrNew">Request profile / pay correction</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="wtdSign">Sign 48h WTD opt-out</button>' +
              '</div>' +
              '<div class="ph-sec" style="margin-top:12px">Personal Forms &amp; Agreements</div>' +
              '<div style="display:grid;gap:8px">' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="secOpen" data-p="' + C.H(myPid) + '" data-c="CONF">Confidentiality &amp; NDA (CONF)</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="secOpen" data-p="' + C.H(myPid) + '" data-c="ICT">ICT Code of Conduct (ICT)</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="secOpen" data-p="' + C.H(myPid) + '" data-c="EMPD">Personal &amp; Bank Details (EMPD)</button>' +
              '  <button class="ph-btn" style="width:100%;justify-content:center" data-act="go" data-n="26">Open Full My Record</button>' +
              '</div>' +
              '<div class="ph-sec" style="margin-top:12px">Open Renewal Requests (' + openRqs.length + ')</div>' +
              (openRqs.map(function (r) {
                return '<div class="ph-gate bad"><span class="ms">upload_file</span><div><b>' + C.H(r.checkCode) + '</b><small>Due ' + C.H(r.uploadBy || 'soon') + '</small></div><button class="ph-btn" data-act="crewRenewUp" data-id="' + C.H(r.id) + '" data-code="' + C.H(r.checkCode) + '">Upload</button></div>';
              }).join('') || '<p class="ph-note">No open document renewals.</p>') +
              '<div class="ph-sec" style="margin-top:12px">Compliance Documents &amp; Forms</div>' +
              (compRows || '<p class="ph-note">Loading profile checklist…</p>') +
              '<div class="ph-sec" style="margin-top:12px">My Recent Absences (' + abs.length + ')</div>' +
              (abs.slice(0, 3).map(function (a) {
                return '<div class="ph-gate ok"><span class="ms">sick</span><div><b>' + C.H(a.category) + '</b><small>' + C.H(a.firstDay) + ' · ' + C.H(a.status) + '</small></div></div>';
              }).join('') || '<p class="ph-note">No absence reports on file.</p>');
            out = out.replace(/<div class="ph-body">[\s\S]*?<\/div><nav class="ph-nav">/, '<div class="ph-body">' + meBody + '</div><nav class="ph-nav">');
          }

          return out;
        });

        C.extendAct('phStart', function (orig, d, el) {
          var myFit = (C.load('/fitness-declarations?staffId=ME&date=' + encodeURIComponent(X.TODAY)) || {}).data || [];
          var latestFit = myFit[0] || null;
          if (myFit.some(function (r) { return r.allOk === false; }) && (!latestFit || latestFit.allOk === false)) {
            X.toast('<b>Shift start blocked</b> · not-fit fit-for-duty declaration on file today');
            return;
          }
          var res = orig ? orig(d, el) : undefined;
          if (C.bridge && C.bridge.role === 'crew') {
            C.bridge.call('POST', '/shift-time/clock-in', {
              staffId: C.bridge.staffId || 'ST-0042',
              shiftId: 'sh-' + (C.bridge.staffId || 'ST-0042') + '-' + X.TODAY
            }).catch(function () { });
          }
          return res;
        });

        C.extendAct('phEnd', function (orig, d, el) {
          var res = orig ? orig(d, el) : undefined;
          if (C.bridge && C.bridge.role === 'crew') {
            C.bridge.call('POST', '/shift-time/clock-out', {
              shiftId: 'sh-' + (C.bridge.staffId || 'ST-0042') + '-' + X.TODAY
            }).catch(function () { });
          }
          return res;
        });

        X.ACTS.crewFitSubmit = function () {
          if (C.bridge.role !== 'crew' && C.bridge.role !== 'rm') {
            X.toast('<b>Sign in as Crew</b> to submit fit-for-duty');
            return;
          }
          var tEl = document.getElementById('crewFitTemp');
          var aEl = document.getElementById('crewFitAlc');
          var rEl = document.getElementById('crewFitRest');
          var temp = tEl ? tEl.value : 'NORMAL';
          var alc = aEl ? !!aEl.checked : true;
          var rest = rEl ? !!rEl.checked : true;
          return C.send('POST', '/fitness-declarations', {
            date: X.TODAY,
            temperatureBand: temp,
            alcoholClear: alc,
            medsClear: rest,
            allOk: temp === 'NORMAL' && alc && rest
          }, 'Fit-for-duty declaration saved');
        };

        X.ACTS.crewAbsNew = function () {
          C.asyncModal(
            'Report Sickness / Absence (Crew App)',
            X.fld('Category', X.sel('category', [
              ['ILLNESS', 'General illness'],
              ['RESPIRATORY', 'Cold, flu or chest'],
              ['GASTRO', 'Stomach bug'],
              ['MUSCULOSKELETAL', 'Back, joints or muscles'],
              ['MENTAL_HEALTH', 'Stress or mental health'],
              ['INJURY', 'Injury'],
              ['FAMILY', 'Family / dependant']
            ], 'ILLNESS')) +
            '<div class="wf-row">' +
            X.fld('First day', X.inp('firstDay', X.TODAY, '', 'date')) +
            X.fld('Expected return', X.inp('expectedBack', X.TODAY, '', 'date')) +
            '</div>' +
            '<p class="wf-mini">Category only — medical details go to Occupational Health separately.</p>',
            'Send absence report',
            function (v) {
              return C.send('POST', '/staff/me/absence-reports', {
                category: v.category,
                firstDay: v.firstDay,
                expectedBack: v.expectedBack
              }, 'absence reported to HR & control');
            }
          );
        };

        X.ACTS.crewCorrNew = function () {
          X.modal(
            'Request Record Correction (Crew App)',
            X.fld('Field to update', X.sel('what', ['Phone number', 'Home address', 'Emergency contact', 'Preferred name', 'Bank details', 'Driving licence'], 'Phone number')) +
            X.fld('Updated value', X.inp('should', '')) +
            X.fld('Reason', X.inp('why', '')),
            'Submit correction',
            function (v) {
              if (!v.should || !v.why) return false;
              X.S.corr = X.S.corr || [];
              X.S.corr.push({
                id: 'COR-' + String(Date.now()).slice(-4),
                who: C.bridge.staffId || 'ST-0042',
                what: v.what,
                should: v.should,
                why: v.why,
                state: 'Waiting for HR',
                on: X.TODAY + ' 09:00'
              });
              if (window.__hhOnSave) window.__hhOnSave();
              X.toast('<b>Saved</b> · correction sent to HR');
              X.rr();
            }
          );
        };

        X.ACTS.itUp = function (d) {
          var pid = (d && d.p) || (C.bridge && C.bridge.staffId) || 'ST-0042';
          var c = d && d.c;
          var p = X.S && X.S.people && X.S.people[pid];
          if (!p || !c) return;
          if (C.bridge && C.bridge.role === 'crew' && pid !== (C.bridge.staffId || 'ST-0042')) {
            return X.toast('<b>Not allowed</b> · you can only upload to your own record');
          }
          var lbl = (X.REQ && X.REQ[c] && X.REQ[c].n) || c;
          C.asyncModal(
            'Upload document: ' + C.H(lbl),
            '<p class="wf-mut">Select a PDF or image (PNG, JPEG, WebP up to 50 MB). It stays <b>Awaiting verification</b> until someone else checks it.</p>' +
            '<input type="file" id="hhItemFile" accept="application/pdf,image/png,image/jpeg,image/webp" />' +
            X.fld('Expiry date (if applicable)', X.inp('exp', (p.items[c] && p.items[c].exp) || '', '', 'date')) +
            X.fld('Note (optional)', X.ta('note', '')),
            'Upload – send for verification',
            function (v) {
              var fi = document.getElementById('hhItemFile');
              var file = fi && fi.files && fi.files[0];
              if (!file) { X.toast('<b>Required</b> · select a file to upload'); return false; }
              return C.bridge.upload(file, {
                title: lbl + ' – ' + file.name,
                instanceIds: ['ri-' + pid + '-' + c],
                exp: v.exp || '',
                note: v.note || ''
              }).then(function (up) {
                p.items = p.items || {};
                p.items[c] = up.item || { s: 'rcv', by: C.bridge.meName, rcv: X.TODAY, file: file.name, versionId: up.versionId, exp: v.exp || null, note: v.note || '' };
                if (window.__hhPFInvalidate) window.__hhPFInvalidate(pid, c);
                if (window.__hhLinkLoad) window.__hhLinkLoad();
                X.toast('<b>Uploaded</b> · ' + C.H(file.name) + ' awaiting verification');
                X.rr();
                return true;
              }, function (e) {
                X.toast('<b>Upload failed</b> · ' + C.H(C.detailOf(e)));
                return false;
              });
            }
          );
        };

        X.ACTS.candUp = function (d) {
          var pid = (d && d.p) || (C.bridge && C.bridge.staffId) || 'ST-0051';
          var c = d && d.c;
          if (!c) return;
          if (c === 'REF') return X.ACTS.secOpen({ p: pid, c: 'REF' });
          return X.ACTS.itUp({ p: pid, c: c });
        };

        X.ACTS.crewRenewUp = function (d) {
          C.asyncModal(
            'Upload Renewal Document (' + C.H(d.code) + ')',
            '<p class="wf-mut">Uploading sets status to Awaiting verification until HR verifies it.</p><input type="file" id="crewRenewFile" />',
            'Upload',
            function () {
              var fi = document.getElementById('crewRenewFile');
              var file = fi && fi.files && fi.files[0];
              if (!file) { X.toast('<b>Required</b> · select a file'); return false; }
              return C.bridge.upload(file, { title: d.code + ' renewal' }).then(function (up) {
                return C.send('POST', '/staff/me/renewal-requests/' + d.id + '/complete', {
                  evidenceVersionId: up.versionId,
                  filename: file.name
                }, 'renewal uploaded (awaiting verification)').then(function (ok) {
                  var myPid = (C.bridge && C.bridge.staffId) || (typeof ME_PID !== 'undefined' ? ME_PID : 'ST-0042');
                  if (ok !== false && X.S && X.S.people && X.S.people[myPid]) {
                    X.S.people[myPid].items = X.S.people[myPid].items || {};
                    X.S.people[myPid].items[d.code] = { s: 'rcv', by: C.bridge.meName || 'Crew', rcv: X.TODAY, file: file.name };
                  }
                  C.invalidate('/staff/me/renewal-requests');
                  if (X.rr) X.rr();
                  return ok;
                });
              });
            }
          );
        };
      });
    })();

    (function () {
      'use strict';
      function enhanceDateInputs() {
        var inputs = document.querySelectorAll('input[type="date"]:not([data-hh-dp])');
        for (var i = 0; i < inputs.length; i++) {
          (function (el) {
            el.setAttribute('data-hh-dp', '1');
            if (el.id === 'dateB' || (el.closest && el.closest('#dateW'))) return;
            if (!el.parentNode) return;
            var wrap = document.createElement('span');
            wrap.className = 'hh-date-wrap';
            el.parentNode.insertBefore(wrap, el);
            wrap.appendChild(el);
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'hh-cal-btn';
            btn.tabIndex = -1;
            btn.setAttribute('aria-label', 'Open calendar');
            btn.title = 'Open calendar';
            btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 960 960" fill="currentColor" aria-hidden="true"><path d="M200 880q-33 0-56.5-23.5T120 800V240q0-33 23.5-56.5T200 160h40v-80h80v80h320v-80h80v80h40q33 0 56.5 23.5T840 240v560q0 33-23.5 56.5T760 880H200Zm0-80h560V400H200v400Zm0-480h560V240H200v80Zm0 0v-80 80Z"/></svg>';
            wrap.appendChild(btn);
            function openCal(e) {
              try {
                if (e && e.currentTarget === btn) e.preventDefault();
                el.focus({ preventScroll: true });
                if (typeof el.showPicker === 'function') el.showPicker();
              } catch (err) { }
            }
            btn.addEventListener('click', openCal);
            el.addEventListener('click', openCal);
          })(inputs[i]);
        }
      }
      function startDateObserver() {
        enhanceDateInputs();
        if (typeof MutationObserver !== 'undefined' && document.body) {
          new MutationObserver(enhanceDateInputs).observe(document.body, { childList: true, subtree: true });
        }
      }
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startDateObserver);
      } else {
        startDateObserver();
      }
    })();
