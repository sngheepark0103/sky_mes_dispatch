$(document).ready(function () {
  $('.datatable').each(function () {
    const $table = $(this);

    // 중복 초기화 방지
    if (!$.fn.DataTable.isDataTable(this)) {
      const table = $table.DataTable({
        paging: true,
        searching: false,
        ordering: true,
        colReorder: true,
        fixedHeader: true,
        info: true,
        lengthChange: false,    // 🔹 "10개씩 보기" 숨김
        responsive: true,
        language: {
          search: '검색:',
          lengthMenu: '_MENU_ 개씩 보기',
          info: '총 _TOTAL_건 중 _START_ ~ _END_',
          infoEmpty: '데이터 없음',
          zeroRecords: '검색 결과가 없습니다.',
          infoFiltered: '(전체 _MAX_건 중 검색 결과)',
          paginate: {
            first: '처음',
            last: '마지막',
            next: '다음',
            previous: '이전'
          }
        }
      });

      // ✅ 공통: 행 클릭 시 체크박스 토글 + 선택 효과
      $table.on('click', 'tbody tr', function (e) {
        if ($(e.target).is('input[type="checkbox"]')) return;

        const $row = $(this);
        const $checkbox = $row.find('input.row-check');

        // ✅ 페이지 한정: 단일 선택 모드
        if (window.location.pathname.includes('/boms')||
            window.location.pathname.includes('/routings')||
            window.location.pathname.includes('/machining-plans')
          ) {
          // 기존 선택 전부 해제
          $table.find('tbody tr').removeClass('selected');
          $table.find('tbody input.row-check').prop('checked', false);

          // 클릭한 행만 선택
          $row.addClass('selected');
          $checkbox.prop('checked', true);
        } else {
          // 다른 페이지: 다중 선택 허용
          const nowChecked = !$checkbox.prop('checked');
          $checkbox.prop('checked', nowChecked);
          $row.toggleClass('selected', nowChecked);
        }
      });

      // ✅ 체크박스 직접 클릭 시 행 배경도 동기화
      $table.on('change', 'input.row-check', function () {
        const $row = $(this).closest('tr');
        $row.toggleClass('selected', $(this).is(':checked'));
      });

      // ✅ 전체 선택 체크박스
      $('#checkAll').on('change', function () {
        const isChecked = $(this).is(':checked');
        $table.find('tbody input.row-check').prop('checked', isChecked);
        $table.find('tbody tr').toggleClass('selected', isChecked);
      });
    }
  });
});
