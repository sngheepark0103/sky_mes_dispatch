// /resources/js/datatables.js
$(document).ready(function () {
  $('.datatable').each(function () {
    const $table = $(this);

    // 중복 초기화 방지
    if (!$.fn.DataTable.isDataTable(this)) {
      const table = $table.DataTable({
        paging: true,
        searching: true,
        ordering: true,
        colReorder: true,
        fixedHeader: true,
        info: true,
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

      // ✅ 행 클릭 시 체크박스 토글 + 선택 효과
      $table.on('click', 'tbody tr', function (e) {
        // 클릭한게 체크박스면 여기선 처리 안함 (중복방지)
        if ($(e.target).is('input[type="checkbox"]')) return;

        const $row = $(this);
        const $checkbox = $row.find('input.row-check');

        const nowChecked = !$checkbox.prop('checked'); // 현재 상태 반전
        $checkbox.prop('checked', nowChecked);         // 상태 변경

        // 선택 스타일 반영
        if (nowChecked) {
          $row.addClass('selected');
        } else {
          $row.removeClass('selected');
        }
      });

      // ✅ 체크박스 직접 클릭 시 행 배경도 동기화
      $table.on('change', 'input.row-check', function () {
        const $row = $(this).closest('tr');
        if ($(this).is(':checked')) {
          $row.addClass('selected');
        } else {
          $row.removeClass('selected');
        }
      });

      // ✅ 전체 선택 체크박스
      $('#checkAll').on('change', function () {
        const isChecked = $(this).is(':checked');
        $table.find('tbody input.row-check').prop('checked', isChecked);
        if (isChecked) {
          $table.find('tbody tr').addClass('selected');
        } else {
          $table.find('tbody tr').removeClass('selected');
        }
      });
    }
  });
});
