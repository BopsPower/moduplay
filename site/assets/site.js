// 모두의음악 학원 사이트 — 공통 동작 (빌드한 페이지들이 같이 씀)
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  var $ = function (s, r) { return (r || document).querySelector(s) }
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)) }
  var phone = function () { return matchMedia('(max-width: 820px)').matches }
  window.onSeen = function (el, fn, th) {
    if (!el) return
    if (reduce || !('IntersectionObserver' in window)) return fn(true)
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { fn(false); io.disconnect() } }, { threshold: th || .35 })
    io.observe(el)
  }

  // 머리줄: 내리면 배경 채움
  var head = $('[data-head]')
  if (head) { var solid = function () { head.classList.toggle('solid', scrollY > 30) }; addEventListener('scroll', solid, { passive: true }); solid() }

  // 휴대폰 메뉴
  var mb = $('[data-menu]'), dr = $('#drawer')
  if (mb && dr) {
    mb.onclick = function () { var o = dr.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.setAttribute('aria-label', o ? '메뉴 닫기' : '메뉴 열기'); head.classList.toggle('open', o) }
    dr.addEventListener('click', function (e) { if (e.target.closest('a')) { dr.classList.remove('open'); mb.setAttribute('aria-expanded', false); head.classList.remove('open') } })
  }

  // 전화: 두 캠퍼스 고르기
  var cb = $('#callBtn'), cs = $('#callsheet')
  if (cb && cs) {
    cb.onclick = function () { cs.hidden = !cs.hidden; cb.setAttribute('aria-expanded', !cs.hidden) }
    document.addEventListener('click', function (e) { if (!cs.hidden && !e.target.closest('#callsheet,#callBtn')) { cs.hidden = true; cb.setAttribute('aria-expanded', false) } })
  }

  // 영상 크게 보기 (학원 영상 mp4 · 유튜브)
  var modal = $('#modal'), mbody = $('#modalBody')
  function openModal(html, port) { modal.classList.toggle('port', !!port); mbody.innerHTML = html; modal.hidden = false; $('#modalX').focus() }
  function closeModal() { modal.hidden = true; mbody.innerHTML = ''; modal.classList.remove('galm'); modal.classList.remove('profm') }
  if (modal) {
    $('#modalX').onclick = closeModal
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal() })
    addEventListener('keydown', function (e) { if (modal.hidden) return; if (e.key === 'Escape') closeModal(); var g = $('#gal'); if (g && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) g.scrollBy({ left: (e.key === 'ArrowLeft' ? -1 : 1) * g.clientWidth }) })
    $$('[data-film]').forEach(function (b) {
      b.onclick = function () { var p = phone(); openModal('<video src="/video/film-' + (p ? 'tall' : 'wide') + '.mp4" controls autoplay playsinline style="position:absolute;inset:0;width:100%;height:100%;background:#000"></video>', p) }
    })
    // 시설 사진 모아 보기
    $$('[data-gallery]').forEach(function (b) {
      b.onclick = function () {
        var list = JSON.parse(b.dataset.gallery)
        openModal('<div class="gal" id="gal">' + list.map(function (u, i) { return '<figure><img src="' + u + '" alt="' + b.dataset.title + ' 사진 ' + (i + 1) + '"' + (i > 1 ? ' loading="lazy"' : '') + '><figcaption>' + b.dataset.title + ' · ' + (i + 1) + '/' + list.length + '</figcaption></figure>' }).join('') + '</div>' + (list.length > 1 ? '<button type="button" class="gnav p" aria-label="이전 사진">‹</button><button type="button" class="gnav n" aria-label="다음 사진">›</button>' : ''), false)
        modal.classList.add('galm')
        var g = $('#gal')
        $$('.gnav', mbody).forEach(function (x) { x.onclick = function () { g.scrollBy({ left: (x.classList.contains('p') ? -1 : 1) * g.clientWidth, behavior: reduce ? 'auto' : 'smooth' }) } })
      }
    })
    // 코치 프로필 크게 보기 (사진·경력·영상)
    var esc = function (x) { return String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }
    var openCoach = function (el) {
      var c = JSON.parse(el.dataset.c)
      var vids = (c.v || []).map(function (id) { return '<button type="button" class="pv" data-v="' + esc(id) + '" aria-label="' + esc(c.n) + ' 코치 영상 보기"><img src="https://i.ytimg.com/vi/' + esc(id) + '/hqdefault.jpg" alt="" loading="lazy"><span class="play" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="#fff"/></svg></span></button>' }).join('')
      openModal('<div class="prof">' + (c.p ? '<div class="pp"><img src="' + esc(c.p) + '" alt="모두의음악 ' + esc(c.m) + ' 코치 ' + esc(c.n) + '"></div>' : '') +
        '<div class="pt"><span class="mj">' + esc(c.m) + '</span><h3>' + esc(c.n) + '</h3>' + (c.e ? '<span class="en">' + esc(c.e) + '</span>' : '') + (c.t ? '<p class="tg">' + esc(c.t) + '</p>' : '') +
        '<ul>' + c.c.map(function (x) { return '<li>' + esc(x) + '</li>' }).join('') + '</ul>' + (vids ? '<div class="pvs"><b>영상</b>' + vids + '</div>' : '') +
        '<a class="btn or sm" href="/contact">이 코치와 상담하기</a></div></div>', false)
      modal.classList.add('profm')
      $$('.pv', mbody).forEach(function (b) { b.onclick = function () { b.outerHTML = '<div class="pvf"><iframe src="https://www.youtube-nocookie.com/embed/' + b.dataset.v + '?autoplay=1&rel=0" title="' + esc(c.n) + ' 코치 영상" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>' } })
    }
    $$('.coach[data-c]').forEach(function (el) {
      el.addEventListener('click', function () { openCoach(el) })
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCoach(el) } })
    })
    $$('[data-yt]').forEach(function (b) {
      b.onclick = function () { openModal('<iframe src="https://www.youtube-nocookie.com/embed/' + b.dataset.yt + '?autoplay=1&rel=0" title="영상" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>', false) }
    })
  }

  // 첫 화면 영상: 화면 폭에 맞는 것 하나만 받음, 화면 밖이면 멈춤
  $$('video[data-hero]').forEach(function (v) {
    var p = phone(), key = p ? 'tall' : 'wide'
    v.poster = '/video/hero-' + key + '.jpg'
    if (reduce) return
    v.src = '/video/hero-' + key + '.mp4'
    v.muted = true; v.loop = true; v.playsInline = true
    var play = function () { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}) }
    play()
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es[0].isIntersecting ? play() : v.pause() }, { threshold: .1 }).observe(v)
  })

  // 가로 줄 넘기기 단추
  $$('[data-scroll]').forEach(function (b) {
    b.onclick = function () { var t = $(b.dataset.scroll); t.scrollBy({ left: Number(b.dataset.dir) * t.clientWidth * .8, behavior: reduce ? 'auto' : 'smooth' }) }
  })

  // 성장 시스템: 내리는 만큼 선이 차오름
  var track = $('#track')
  if (track) {
    var fill = $('.fill', track), steps = $$('.step', track)
    var prog = function () {
      var r = track.getBoundingClientRect(), mid = innerHeight * .6
      fill.style.height = Math.max(0, Math.min(r.height - 40, mid - r.top - 20)) + 'px'
      steps.forEach(function (s) { var n = $('.n', s).getBoundingClientRect(); s.classList.toggle('on', n.top + n.height / 2 < mid) })
    }
    if (reduce) { fill.style.height = 'calc(100% - 40px)'; steps.forEach(function (s) { s.classList.add('on') }) }
    else { addEventListener('scroll', prog, { passive: true }); addEventListener('resize', prog); prog() }
  }

  // 레이팅 표 (예시 값)
  var grid = $('#grid')
  if (grid) {
    // 전공군마다 평가 4영역 (지금 사이트 교육시스템 페이지 기준)
    var AREAS = { '기악': ['테크닉', '즉흥연주', '예술성', '초견'], '보컬': ['보컬테크닉', '액팅', '무대경험', '시창이론'], '싱어송라이터': ['보컬테크닉', '작곡기술', '악기활용', '예술성'], '미디작곡': ['작곡기술', '프로덕션', '악기활용', '예술성'] }
    var EX = { '기악': [[3, 2, 2, 4], [4, 4, 3, 5], [6, 5, 5, 6]], '보컬': [[4, 2, 1, 5], [5, 3, 3, 6], [6, 5, 4, 7]], '싱어송라이터': [[3, 3, 2, 5], [4, 4, 3, 6], [5, 5, 5, 7]], '미디작곡': [[2, 3, 3, 4], [3, 4, 5, 5], [5, 5, 6, 6]] }
    var WHEN = ['처음', '3개월 뒤', '6개월 뒤'], major = '보컬', when = 0
    var mj = $('#majors'), wh = $('#when')
    mj.innerHTML = Object.keys(EX).map(function (k) { return '<button type="button" aria-pressed="' + (k === major) + '">' + k + '</button>' }).join('')
    wh.innerHTML = WHEN.map(function (k, i) { return '<button type="button" aria-pressed="' + (i === when) + '">' + k + '</button>' }).join('')
    var html = '<span></span>'; for (var i = 1; i <= 10; i++) html += '<span class="h">' + (i % 2 ? '' : (i / 4).toFixed(1)) + '</span>'; html += '<span class="h">점</span>'
    var pt = function (x) { return x % 1 === 0 ? x.toFixed(1) : String(+x.toFixed(2)) }
    for (var r = 0; r < 4; r++) { html += '<span class="nm"></span>'; for (var i = 1; i <= 10; i++) html += '<span class="c"></span>'; html += '<span class="lv">0</span>' }
    grid.innerHTML = html
    var cells = $$('.c', grid), lvs = $$('.lv', grid), nms = $$('.nm', grid)
    var draw = function () {
      var v = EX[major][when]
      AREAS[major].forEach(function (a, r) { nms[r].textContent = a; cells.slice(r * 10, r * 10 + 10).forEach(function (c, i) { c.className = 'c' + (i < v[r] ? ' on' : '') + (i === v[r] - 1 ? ' top' : '') }); lvs[r].textContent = pt(v[r] / 4) })
      var sum = v.reduce(function (a, b) { return a + b }, 0) / 4
      $('#board-title').textContent = major + ' 레이팅 ' + pt(sum) + '점 · ' + WHEN[when]
    }
    ;[].forEach.call(mj.children, function (b) { b.onclick = function () { major = b.textContent;[].forEach.call(mj.children, function (x) { x.setAttribute('aria-pressed', x === b) }); draw() } })
    ;[].forEach.call(wh.children, function (b, i) { b.onclick = function () { when = i;[].forEach.call(wh.children, function (x) { x.setAttribute('aria-pressed', x === b) }); draw() } })
    draw()
    onSeen(grid, function (now) { if (now) return; setTimeout(function () { wh.children[1].click() }, 900); setTimeout(function () { wh.children[2].click() }, 1900) }, .5)
  }

  // 탭 (전공별 수업 등): 내용은 모두 HTML에 있고 보이는 것만 바꿈
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[role=tab]', box)
    var pick = function (t) { tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on }) }
    tabs.forEach(function (t, i) {
      t.onclick = function () { pick(t) }
      t.onkeydown = function (e) { var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { var n = tabs[(i + d + tabs.length) % tabs.length]; pick(n); n.focus() } }
    })
    var h = location.hash.slice(1); var byHash = tabs.filter(function (t) { return t.id === h || t.id === 't-' + h })[0]
    pick(byHash || tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true' })[0] || tabs[0])
  })

  // 더 보기 (소식 목록)
  $$('[data-showmore]').forEach(function (b) {
    b.onclick = function () { var l = $(b.dataset.showmore), more = $$('[data-more][hidden]', l); more.slice(0, 24).forEach(function (x) { x.hidden = false }); var left = more.length - 24; if (left > 0) b.textContent = '더 보기 (' + left + '개 더)'; else b.parentNode.remove() }
  })

  // 코치 거르기 (전공 단추)
  $$('[data-coach-filter]').forEach(function (bar) {
    var list = $(bar.dataset.coachFilter)
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return
      $$('button', bar).forEach(function (x) { x.setAttribute('aria-pressed', x === b) })
      var k = b.dataset.k
      $$('[data-major]', list).forEach(function (c) { c.hidden = !(k === 'all' || c.dataset.major.split(' ').indexOf(k) >= 0) })
    })
  })

  // 신청서 → 학원 DB(site_inquiries). data-demo 가 붙어 있으면 보내지 않고 안내만
  var SB_URL = 'https://stnyjclifmcbxeorcoje.supabase.co', SB_KEY = 'sb_publishable_hmkC7AtX0mpLovYJZbRkxA_C7ZQDZXm'
  $$('form[data-apply]').forEach(function (f) {
    f.noValidate = true
    var btn = $('button[type=submit]', f), msg = $('.msg', f), busy = false
    var v = function (n) { var el = f.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : '' }
    f.onsubmit = function (e) {
      e.preventDefault()
      if (busy) return
      var miss = $$('[required]', f).filter(function (x) { return x.type === 'checkbox' ? !x.checked : !x.value.trim() })
      if (miss.length) { msg.textContent = '빈 칸이 있어요: ' + miss.map(function (x) { return x.type === 'checkbox' ? '개인정보 동의' : $('label[for="' + x.id + '"]', f).textContent }).join(', '); miss[0].focus(); return }
      var tel = v('tel').replace(/[^0-9]/g, '')
      if (!/^0\d{8,10}$/.test(tel)) { msg.textContent = '연락처를 다시 확인해 주세요. (예: 010-1234-5678)'; f.querySelector('[name=tel]').focus(); return }
      if (f.hasAttribute('data-demo')) { msg.textContent = '테스트 주소라 아직 보내지지 않아요. 학원 DB 연결 뒤에는 바로 저장되고 담당자에게 알림이 갑니다.'; return }
      if (v('website')) { done(); return }
      busy = true; btn.disabled = true; msg.textContent = '보내는 중이에요…'
      var row = { name: v('name'), grade: v('grade'), major: v('major'), goal: v('goal'), campus: v('campus'), tel: tel.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3'), message: v('message') || null, agreed: true, page: location.pathname }
      // 학원 서버 기능(site-inquiry)이 검사 → 저장 → 담당자 메일
      fetch(SB_URL + '/functions/v1/site-inquiry', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(row) })
        .then(function (r) { if (!r.ok) throw new Error(String(r.status)); done() })
        .catch(function (err) { busy = false; btn.disabled = false; msg.textContent = /429/.test(String(err)) ? '같은 번호로 여러 번 신청되었어요. 잠시 뒤에 다시 해 주세요.' : '보내지 못했어요. 전화(홍대 02-6954-1988 · 광명 02-2685-7888)나 카카오톡으로 알려 주세요.' })
    }
    function done() {
      f.reset(); busy = false; btn.disabled = false
      msg.textContent = '신청이 접수됐어요. 담당자가 확인하고 연락드릴게요.'
      try { if (window.gtag) gtag('event', 'generate_lead', { form: 'rating_test' }); if (window.dataLayer) dataLayer.push({ event: 'apply_submit' }) } catch (x) {}
      // 신청 완료 페이지(/thanks)로 넘김 — 전환을 재는 자리. 개인정보는 주소에 싣지 않음
      setTimeout(function () { location.href = '/thanks' }, 300)
    }
  })

  // 띠 배너·팝업 (관리: 모두플레이 /admin/site/banners). 시작~종료 사이에만, 닫으면 오늘 하루 안 보임
  var besc = function (x) { return String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') }
  var bj = $('#site-banners')
  if (bj) {
    var list = []; try { list = JSON.parse(bj.textContent) } catch (x) {}
    var now = Date.now(), today = new Date().toISOString().slice(0, 10)
    var seen = function (id) { try { return localStorage.getItem('bn' + id) === today } catch (x) { return false } }
    var hide = function (id) { try { localStorage.setItem('bn' + id, today) } catch (x) {} }
    var live = list.filter(function (b) { return Date.parse(b.s) <= now && now < Date.parse(b.e) && !seen(b.id) })
    var bar = live.filter(function (b) { return b.k === 'bar' })[0]
    if (bar) {
      var el = document.createElement('div'); el.className = 'sbar'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '알림')
      el.innerHTML = '<p><b>' + besc(bar.t) + '</b>' + (bar.d ? ' <span>' + besc(bar.d) + '</span>' : '') + (bar.u ? ' <a href="' + besc(bar.u) + '">' + besc(bar.l || '자세히 보기') + '</a>' : '') + '</p><button type="button" aria-label="알림 닫기 (오늘 하루)">✕</button>'
      el.querySelector('button').onclick = function () { hide(bar.id); el.remove() }
      document.body.insertBefore(el, document.body.firstChild)
    }
    var pop = live.filter(function (b) { return b.k === 'popup' })[0]
    if (pop) {
      var pe = document.createElement('div'); pe.className = 'spop'; pe.setAttribute('role', 'dialog'); pe.setAttribute('aria-modal', 'true'); pe.setAttribute('aria-label', pop.t)
      pe.innerHTML = '<div class="spop-in">' + (pop.i ? '<img src="' + besc(pop.i) + '" alt="">' : '') + '<div class="spop-tx"><h2>' + besc(pop.t) + '</h2>' + (pop.d ? '<p>' + besc(pop.d).replace(/\n/g, '<br>') + '</p>' : '') + (pop.u ? '<a class="btn or" href="' + besc(pop.u) + '">' + besc(pop.l || '자세히 보기') + '</a>' : '') + '</div><div class="spop-ft"><button type="button" data-day>오늘 하루 보지 않기</button><button type="button" data-x>닫기</button></div></div>'
      var shut = function () { pe.remove() }
      pe.querySelector('[data-day]').onclick = function () { hide(pop.id); shut() }
      pe.querySelector('[data-x]').onclick = shut
      pe.onclick = function (e) { if (e.target === pe) shut() }
      document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { shut(); document.removeEventListener('keydown', k) } })
      setTimeout(function () { document.body.appendChild(pe); pe.querySelector('[data-x]').focus() }, 600)
    }
  }
})()
