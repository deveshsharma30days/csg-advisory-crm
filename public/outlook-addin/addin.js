// The CSG CRM panel that runs inside Outlook (an Outlook add-in).
// It is a plain page on the CRM's own address, so it calls the CRM's API
// directly: Outlook comes to the CRM, not the other way round.
// In an email being written it puts a prepared quotation into the email,
// with its pictures and PDF. In an email being read it shows the lead.
(function () {
  'use strict'
  // The live CRM's API is on its own address (crm-api.…), next to the site
  // (crm.…). Anywhere else, such as a local copy, it is on the same address.
  var API = /^crm\./.test(location.hostname) ? 'https://' + location.hostname.replace(/^crm\./, 'crm-api.') + '/api/v1' : '/api/v1'
  var KEY = 'csgcrm.addin.token'
  var app = document.getElementById('app')
  var token = null
  try { token = localStorage.getItem(KEY) } catch (e) { /* storage blocked: sign in each time */ }
  var me = null

  // ---- small helpers -------------------------------------------------------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function show(html) { app.innerHTML = html }
  function on(id, fn) { var el = document.getElementById(id); if (el) el.onclick = fn }
  function call(method, path, body, blob) {
    return fetch(API + path, {
      method: method,
      headers: Object.assign({}, token ? { Authorization: 'Bearer ' + token } : {}, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (res) {
      if (res.ok) return blob ? res.blob() : res.status === 204 ? null : res.json()
      return res.json().catch(function () { return {} }).then(function (data) {
        var e = (data && data.error) || data || {}
        var err = new Error(e.message || 'The CRM answered ' + res.status)
        err.status = res.status; err.code = e.code
        throw err
      })
    })
  }
  function base64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader()
      r.onload = function () { resolve(String(r.result).split(',')[1]) }
      r.onerror = reject
      r.readAsDataURL(blob)
    })
  }
  // Office's calls take a callback; this turns one into a promise.
  function office(fn) {
    return new Promise(function (resolve, reject) {
      fn(function (r) { r.status === Office.AsyncResultStatus.Succeeded ? resolve(r.value) : reject(new Error((r.error && r.error.message) || 'Outlook refused')) })
    })
  }
  function failed(e) {
    if (e.status === 401) { token = null; try { localStorage.removeItem(KEY) } catch (x) { /* nothing */ } return signIn('Please sign in again.') }
    var box = document.getElementById('msg')
    if (box) { box.className = 'notice bad'; box.textContent = e.message } else show('<p class="notice bad">' + esc(e.message) + '</p>')
  }

  // ---- sign in -------------------------------------------------------------
  function signIn(note) {
    show('<h1>CSG CRM</h1><p class="muted">Sign in with your CRM email and password.</p>' +
      (note ? '<p class="notice">' + esc(note) + '</p>' : '') + '<div id="msg"></div>' +
      '<form id="f"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required>' +
      '<label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required>' +
      '<button class="primary block" type="submit">Sign in</button></form>')
    document.getElementById('f').onsubmit = function (ev) {
      ev.preventDefault()
      call('POST', '/auth/login', { email: document.getElementById('em').value.trim(), password: document.getElementById('pw').value }).then(function (r) {
        if (r.user && r.user.must_change_password) return failed(new Error('Change your temporary password in the CRM first, then sign in here.'))
        token = r.token; me = r.user
        try { localStorage.setItem(KEY, token) } catch (x) { /* nothing */ }
        start()
      }, function (e) { failed(e.status === 401 ? new Error('Wrong email or password.') : e) })
    }
  }
  function head() {
    return '<div class="top"><div><h1>CSG CRM</h1><span class="muted small">' + esc(me ? me.name : '') + '</span></div><button class="link small" id="out">Sign out</button></div><div id="msg"></div>'
  }
  function wireHead() {
    on('out', function () {
      call('POST', '/auth/logout').catch(function () {})
      token = null; try { localStorage.removeItem(KEY) } catch (x) { /* nothing */ }
      signIn()
    })
  }

  // ---- an email being written ---------------------------------------------
  var item = null
  function compose() {
    show(head() + '<h2>Quotations waiting to be sent</h2><p class="muted small">Prepared in the CRM with “Send to client”.</p><div id="list"><p class="muted">Loading…</p></div><button id="again">Refresh</button>')
    wireHead(); on('again', compose)
    call('GET', '/quotations?status=ready&limit=50').then(function (r) {
      var list = document.getElementById('list')
      if (!r.data.length) { list.innerHTML = '<p class="notice">Nothing is waiting. In the CRM, open a quotation and press “Send to client” → “Open in Outlook”.</p>'; return }
      list.innerHTML = r.data.map(function (q) {
        return '<div class="item"><b>' + esc(q.company || 'Quotation') + '</b><div class="muted small">' + esc(q.number + (q.revision > 1 ? '-R' + q.revision : '')) + '</div>' +
          '<button class="primary block" data-q="' + esc(q.id) + '">Put it in this email</button></div>'
      }).join('')
      Array.prototype.forEach.call(list.querySelectorAll('button[data-q]'), function (b) { b.onclick = function () { fill(b.getAttribute('data-q'), b) } })
    }, failed)
  }

  // Pictures inside the quotation travel as attachments shown in place
  // (cid:), because mail programs do not show pictures written into the HTML.
  function splitPictures(html) {
    var pictures = [], seen = {}
    var out = html.replace(/(src\s*=\s*["'])data:image\/(png|jpeg|jpg|gif);base64,([^"']+)(["'])/gi, function (_, a, type, data, z) {
      if (!seen[data]) { seen[data] = 'csg-picture-' + (pictures.length + 1) + '.' + (type === 'jpeg' ? 'jpg' : type); pictures.push({ name: seen[data], data: data }) }
      return a + 'cid:' + seen[data] + z
    })
    return { html: out, pictures: pictures }
  }

  function fill(quotationId, button) {
    var buttons = app.querySelectorAll('button')
    Array.prototype.forEach.call(buttons, function (b) { b.disabled = true })
    button.textContent = 'Putting it in…'
    var quotation, mail
    call('GET', '/quotations/' + quotationId).then(function (q) {
      quotation = q
      if (!q.email) throw new Error('This quotation has no prepared email. Press “Send to client” in the CRM again.')
      return call('GET', '/emails/' + q.email.id + '/content')
    }).then(function (m) {
      mail = m
      if (!m.html) throw new Error('The CRM has no copy of this quotation’s email. Press “Send to client” in the CRM again.')
      var parts = splitPictures(m.html)
      // One after another: Outlook must know a picture before the text points at it.
      return parts.pictures.reduce(function (p, pic) {
        return p.then(function () { return office(function (cb) { item.addFileAttachmentFromBase64Async(pic.data, pic.name, { isInline: true }, cb) }) })
      }, Promise.resolve()).then(function () {
        return office(function (cb) { item.body.setAsync(parts.html, { coercionType: Office.CoercionType.Html }, cb) })
      })
    }).then(function () {
      return office(function (cb) { item.subject.setAsync(mail.subject || '', cb) })
    }).then(function () {
      return mail.to && mail.to.length ? office(function (cb) { item.to.setAsync(mail.to, cb) }) : null
    }).then(function () {
      return mail.cc && mail.cc.length ? office(function (cb) { item.cc.setAsync(mail.cc, cb) }) : null
    }).then(function () {
      if (!mail.file_name) return null
      return call('GET', '/emails/' + mail.id + '/pdf', null, true).then(base64).then(function (data) {
        return office(function (cb) { item.addFileAttachmentFromBase64Async(data, mail.file_name, { isInline: false }, cb) })
      })
    }).then(function () { ready(quotation, mail) }, function (e) { compose(); setTimeout(function () { failed(e) }, 0) })
  }

  // The quotation is in the email. Sending is Outlook's; the CRM is told.
  function ready(q, mail) {
    var canSend = typeof item.sendAsync === 'function' && Office.context.requirements.isSetSupported('Mailbox', '1.15')
    show(head() + '<p class="notice ok">The quotation for <b>' + esc(q.company || '') + '</b> is in this email' + (mail.file_name ? ', with the PDF attached' : '') + '. Check it before it goes.</p>' +
      (canSend
        ? '<button class="primary block" id="send">Send and record in the CRM</button><p class="muted small" style="margin-top:8px">Or press Send in Outlook yourself, then “I have sent it” below or on the quotation in the CRM.</p>'
        : '<p>Press <b>Send</b> in Outlook, then record it:</p>') +
      '<button class="block" id="rec">I have sent it</button><button class="block" id="back">Choose another quotation</button>')
    wireHead(); on('back', compose)
    function record(text) {
      return call('POST', '/quotations/' + q.id + '/mark-sent').then(function () {
        show(head() + '<p class="notice ok">' + esc(text) + '</p>'); wireHead()
      }, function (e) { e.code === 'already_sent' ? (show(head() + '<p class="notice ok">The CRM already has it as sent.</p>'), wireHead()) : failed(e) })
    }
    on('rec', function () { record('Recorded in the CRM as sent.') })
    on('send', function () {
      document.getElementById('send').disabled = true
      office(function (cb) { item.sendAsync(cb) }).then(function () { return record('Sent, and recorded in the CRM.') }, failed)
    })
  }

  // ---- an email being read -------------------------------------------------
  function read() {
    var mine = (Office.context.mailbox.userProfile.emailAddress || '').toLowerCase()
    var people = [item.from].concat(item.to || [], item.cc || []).filter(Boolean)
      .map(function (p) { return (p.emailAddress || '').toLowerCase() })
      .filter(function (a, i, all) { return a && a !== mine && all.indexOf(a) === i }).slice(0, 4)
    show(head() + '<h2>In the CRM</h2><div id="list"><p class="muted">Looking…</p></div>')
    wireHead()
    Promise.all(people.map(function (a) { return call('GET', '/leads?q=' + encodeURIComponent(a) + '&limit=5') })).then(function (answers) {
      var leads = [], seen = {}
      answers.forEach(function (r) { r.data.forEach(function (l) { if (!seen[l.id]) { seen[l.id] = 1; leads.push(l) } }) })
      document.getElementById('list').innerHTML = leads.length
        ? leads.map(function (l) {
          return '<div class="item"><b>' + esc(l.company) + '</b><div class="muted small">' + esc((l.contacts && l.contacts[0] && l.contacts[0].name) || '') + '</div>' +
            '<a href="' + location.origin + '/leads/' + encodeURIComponent(l.id) + '" target="_blank" rel="noopener noreferrer">Open the lead in the CRM</a></div>'
        }).join('')
        : '<p class="notice">No lead in the CRM has ' + esc(people.join(', ') || 'this address') + '.</p>'
    }, failed)
  }

  // ---- start ---------------------------------------------------------------
  function start() {
    if (!token) return signIn()
    var go = function () {
      item = Office.context.mailbox && Office.context.mailbox.item
      if (!item) return show(head() + '<p class="notice">Open an email, or start a new one, to use this panel.</p>'), wireHead()
      // In an email being written the subject is an object to set; in one being read it is text.
      item.subject && typeof item.subject.setAsync === 'function' ? compose() : read()
    }
    if (me) return go()
    call('GET', '/auth/me').then(function (u) { me = u.user || u; go() }, failed)
  }

  if (!window.Office) return show('<p class="notice bad">Outlook’s add-in library did not load. Check the internet connection and open the panel again.</p>')
  Office.onReady(function (info) {
    if (info.host !== Office.HostType.Outlook) return show('<h1>CSG CRM</h1><p class="notice">This page is the CSG panel for Outlook. It works when opened inside Outlook, from the Apps button of an email.</p>')
    start()
    // The panel can stay open while the agent moves to another email.
    try { Office.context.mailbox.addHandlerAsync(Office.EventType.ItemChanged, start) } catch (e) { /* older Outlook */ }
  })
})()
