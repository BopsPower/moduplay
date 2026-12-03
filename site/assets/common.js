// 모두의음악 학원 사이트 — 공통 동작 (시안 A·B·C)
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  var $ = function (s, r) { return (r || document).querySelector(s) }
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)) }

  // 지금 사이트와 같은 Vimeo 영상: 가로(PC) 1237514233, 세로(휴대폰) 1213902071
  // Vimeo 설정상 modu-music.com 에서만 재생됨 → 다른 주소에서는 포스터 사진이 그대로 보임
  var VID_LAND = '1237514233', VID_PORT = '1213902071'
  var portrait = function (el) { var r = el ? el.getBoundingClientRect() : { width: innerWidth, height: innerHeight }; return r.height > r.width * 1.05 }
  $$('[data-bgvid]').forEach(function (box) {
    if (reduce) return
    var p = portrait(box), f = document.createElement('iframe')
    f.className = p ? 'port' : 'land'
    f.title = '모두의음악 소개 영상 (소리 없음)'
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1
    f.allow = 'autoplay; fullscreen; picture-in-picture'
    f.src = 'https://player.vimeo.com/video/' + (p ? VID_PORT : VID_LAND) + '?background=1&autoplay=1&loop=1&muted=1&dnt=1'
    f.onload = function () { setTimeout(function () { f.classList.add('on') }, 900) }
    ;(box.querySelector('.bgvid') || box).appendChild(f)
    // 상자를 꽉 채우게 크기 맞춤 (16:9 / 9:16)
    var fit = function () { var r = box.getBoundingClientRect(), k = p ? 16 / 9 : 9 / 16, w = Math.max(r.width, r.height / k), h = Math.max(r.height, r.width * k); f.style.width = Math.ceil(w) + 'px'; f.style.height = Math.ceil(h) + 'px' }
    fit(); addEventListener('resize', fit)
  })

  // 소리 켜고 영상 보기
  var modal = $('#modal'), mf = $('#modalF')
  function openVideo(src, port) { modal.classList.toggle('port', !!port); mf.src = src; modal.hidden = false; $('#modalX').focus() }
  function closeVideo() { modal.hidden = true; mf.src = 'about:blank' }
  if (modal) {
    $$('[data-watch]').forEach(function (b) { b.onclick = function () { var p = portrait(); openVideo('https://player.vimeo.com/video/' + (p ? VID_PORT : VID_LAND) + '?autoplay=1&dnt=1', p) } })
    $$('[data-yt]').forEach(function (b) { b.onclick = function () { openVideo('https://www.youtube-nocookie.com/embed/' + b.dataset.yt + '?autoplay=1&rel=0', false) } })
    $('#modalX').onclick = closeVideo
    modal.addEventListener('click', function (e) { if (e.target === modal) closeVideo() })
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeVideo() })
  }

  // 가로 줄 넘기기 단추
  $$('[data-scroll]').forEach(function (b) {
    b.onclick = function () { var t = $(b.dataset.scroll); t.scrollBy({ left: Number(b.dataset.dir) * t.clientWidth * .8, behavior: reduce ? 'auto' : 'smooth' }) }
  })

  // 머리줄: 내리면 배경 채움
  var head = $('[data-head]')
  if (head) { var solid = function () { head.classList.toggle('solid', scrollY > 40) }; addEventListener('scroll', solid, { passive: true }); solid() }

  // 휴대폰 메뉴
  var mb = $('[data-menu]'), dr = $('#drawer')
  if (mb && dr) {
    mb.onclick = function () { var o = dr.classList.toggle('open'); mb.setAttribute('aria-expanded', o); mb.setAttribute('aria-label', o ? '메뉴 닫기' : '메뉴 열기'); if (head) head.classList.add('open') }
    dr.addEventListener('click', function (e) { if (e.target.closest('a')) { dr.classList.remove('open'); mb.setAttribute('aria-expanded', false); if (head) head.classList.remove('open') } })
  }

  // 전화: 두 캠퍼스 고르기
  var cb = $('#callBtn'), cs = $('#callsheet')
  if (cb && cs) {
    cb.onclick = function () { cs.hidden = !cs.hidden; cb.setAttribute('aria-expanded', !cs.hidden) }
    document.addEventListener('click', function (e) { if (!cs.hidden && !e.target.closest('#callsheet,#callBtn')) { cs.hidden = true; cb.setAttribute('aria-expanded', false) } })
  }

  // 화면에 들어오면 한 번 실행
  window.onSeen = function (el, fn, th) {
    if (!el) return
    if (reduce || !('IntersectionObserver' in window)) return fn(true)
    var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { fn(false); io.disconnect() } }, { threshold: th || .35 })
    io.observe(el)
  }
  window.REDUCE = reduce

  // 목표별 안내 (문구는 지금 사이트 것)
  window.GOALS = {
    uni: { t: '대입', h: '입시 준비는 하고 있는데, 어느 대학이 가능한지 잘 모르겠다는 말씀을 가장 많이 듣습니다.',
      b: '실기·청음·이론·예술성 4개 영역을 1~10단계 레이팅으로 진단한 뒤, 목표 대학까지의 거리를 기준으로 커리큘럼을 짜고 월간 리포트로 추적합니다.',
      f: [['진단', '4개 영역 레이팅 1~10단계로 현재 위치를 숫자로 확인합니다.'], ['계획', '목표 대학과 실기 일정에서 역산한 커리큘럼을 제안합니다.'], ['추적', '월간 리포트와 월말·분기별 성장평가로 성장을 확인합니다.']],
      p: '2025년 상위권 대학 합격률 43%', a: '대입 가능성 리포트 받기' },
    art: { t: '예고', h: '요즘은 중1, 빠르면 초등학교 고학년부터 시작합니다. “너무 이른 건 아닐까”보다 “지금 어디쯤인가”가 먼저입니다.',
      b: '예고 입시 준비는 대입과 같은 커리큘럼으로 진행됩니다. 지금 시작한 코어뮤직과 실기가 예고 합격 뒤에도 그대로 대입 준비로 이어집니다.',
      f: [['시작', '중1 전후, 빠르면 초등 고학년. 학년보다 현재 레이팅이 기준입니다.'], ['과정', '코어뮤직 4과목과 전공 실기를 함께 배웁니다.'], ['이후', '예고 합격 뒤에도 같은 커리큘럼으로 대입까지 이어집니다.']],
      a: '예고 입시 가능성 리포트 받기' },
    abroad: { t: '유학', h: '해외 음대는 무엇부터 준비해야 하는지 알기 어렵습니다. 오디션 영상, 인터뷰, 서류, 영어까지 한국 입시와 과정이 다릅니다.',
      b: '버클리음대 동문 원장이 설계한 커리큘럼으로, 버클리음대와 국내 대학 출신 코치가 레슨합니다. 파트너 유학원과 함께 준비하며 국내 입시와 병행할 수 있습니다.',
      f: [['학교', '버클리음대, MI, LIPA, 네덜란드 재즈 음악원'], ['준비', '오디션 영상, 인터뷰, 원서와 에세이, 추천서, 영어'], ['병행', '실기와 코어뮤직은 국내 입시와 겹칩니다. 두 길을 함께 봅니다.']],
      a: '유학 상담 신청' },
    hobby: { t: '취미', h: '입시가 아니어도 제대로 배우고 싶은 분을 위한 클래스입니다.',
      b: '입시 커리큘럼과 따로 운영하며, 처음 시작하는 취미 클래스부터 고급취미 클래스까지 있습니다.',
      f: [['클래스', '취미, 고급취미'], ['캠퍼스', '홍대뮤지션센터, 광명뮤지션센터'], ['문의', '홍대 02-6954-1988, 광명 02-2685-7888']],
      a: '취미 클래스 상담 신청' },
    unsure: { t: '아직 몰라요', h: '그래서 무료 레이팅 테스트가 있습니다.',
      b: '4개 전공 영역을 진단하고, 예고·대학·유학 중 무엇이 가능한지 리포트로 드립니다. 현재 실력에 맞는 커리큘럼도 1차로 제안합니다.',
      f: [['시간', '예약제, 30분 이내'], ['비용', '0원, 등록 의무 없음'], ['장소', '홍대, 광명 두 캠퍼스']],
      a: '무료 레이팅 테스트 신청' }
  }

  // 신청서 (시안: 보내지 않음)
  $$('form[data-demo]').forEach(function (f) {
    f.noValidate = true
    f.onsubmit = function (e) {
      e.preventDefault()
      var msg = f.querySelector('.msg')
      var miss = $$('[required]', f).filter(function (x) { return x.type === 'checkbox' ? !x.checked : !x.value.trim() })
      if (miss.length) { msg.textContent = '빈 칸이 있어요: ' + miss.map(function (x) { return x.type === 'checkbox' ? '개인정보 동의' : f.querySelector('label[for="' + x.id + '"]').textContent }).join(', '); miss[0].focus(); return }
      msg.textContent = '시안이라 실제로 보내지지는 않아요. 실제 사이트에서는 학원에 바로 저장되고 담당자에게 알림이 갑니다.'
    }
  })
})()
