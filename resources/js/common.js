// ─────────────────────────────────────────────
// 공통 스크립트 (사이드바 드롭다운 + 활성 메뉴 표시)
// ─────────────────────────────────────────────
$(function () {

  
    
  const currentPath = window.location.pathname; // 현재 경로
  const $menuLinks = $('.menu-link');
  const $subLinks = $('.submenu a');

  // ─────────────── 메뉴 토글 ───────────────
  $menuLinks.on('click', function () {
    const $submenu = $(this).next('.submenu');

    // 다른 메뉴 닫기
    $('.submenu').not($submenu).slideUp(200);
    $menuLinks.not(this).removeClass('active');

    // 현재 메뉴 토글
    $(this).toggleClass('active');
    $submenu.slideToggle(200);

    // 화살표 전환
    const $arrow = $(this).find('.arrow');
    if ($arrow.length) {
      $arrow.text($(this).hasClass('active') ? '▾' : '▸');
    }
  });

  // ─────────────── 현재 페이지 강조 ───────────────
  $subLinks.each(function () {
    const $link = $(this);
    const href = $link.attr('href');

    if (href && currentPath === href) {
      // 현재 클릭된 메뉴 강조
      $link.addClass('active-sub');

      // 상위 메뉴 자동으로 펼침
      const $submenu = $link.closest('.submenu');
      const $parentMenu = $submenu.prev('.menu-link');

      $submenu.show();
      $parentMenu.addClass('active');

      // 화살표 표시 전환
      const $arrow = $parentMenu.find('.arrow');
      if ($arrow.length) $arrow.text('▾');
    }
  });

  // ─────────────── 클릭 시 상태 저장 ───────────────
  $subLinks.on('click', function () {
    $subLinks.removeClass('active-sub');
    $(this).addClass('active-sub');
    localStorage.setItem('activeLink', $(this).attr('href'));
  });

  // ─────────────── 새로고침 시 마지막 활성 메뉴 복원 ───────────────
  const lastActive = localStorage.getItem('activeLink');
  if (lastActive) {
    $subLinks.each(function () {
      const $link = $(this);
      if ($link.attr('href') === lastActive) {
        $link.addClass('active-sub');
        const $submenu = $link.closest('.submenu');
        const $menuLink = $submenu.prev('.menu-link');
        $submenu.show();
        $menuLink.addClass('active');

        const $arrow = $menuLink.find('.arrow');
        if ($arrow.length) $arrow.text('▾');
      }
    });
  }

  

  // ★★★ 메인 페이지에서는 모든 메뉴 강제 초기화 ★★★
  if (window.location.pathname === "/") {
    $('.submenu').hide();
    $('.menu-link').removeClass('active');
    $('.submenu a').removeClass('active-sub');
    $('.menu-link .arrow').text('▸');
    localStorage.removeItem('activeLink');

    return;
  }

});


