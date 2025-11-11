$(document).ready(function () {
  $('.datatable').each(function () {
    const $table = $(this);

    // 중복 초기화 방지
    if (!$.fn.DataTable.isDataTable(this)) {
      const table = $table.DataTable({
        paging: true,
        searching: false,
        ordering: true,
        fixedHeader: true,
        info: true,
        lengthChange: false,
        responsive: true,
        colReorder: true,   // ✅ 컬럼 순서 변경
        pageLength: 10,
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

      /* ✅ [추가] 헤더에 드래그 핸들 아이콘 표시 */
      $table.find('thead th').each(function () {
        const $th = $(this);
        // 이미 아이콘이 없을 때만 추가
        if ($th.find('.drag-icon').length === 0) {
          $th.prepend('<span class="drag-icon">≡</span>');
        }
      });

      // ✅ 공통: 행 클릭 시 체크박스 토글 + 선택 효과
      $table.on('click', 'tbody tr', function (e) {
        if ($(e.target).is('input[type="checkbox"]')) return;

        const $row = $(this);
        const $checkbox = $row.find('input.row-check');

        if (
          window.location.pathname.includes('/boms') ||
          window.location.pathname.includes('/routings') ||
          window.location.pathname.includes('/machining-plans')
        ) {
          $table.find('tbody tr').removeClass('selected');
          $table.find('tbody input.row-check').prop('checked', false);
          $row.addClass('selected');
          $checkbox.prop('checked', true);
        } else {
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

      // ✅ [추가] 데이터 10줄 고정용 빈행 채우기 함수
      function fillEmptyRows() {
        const fixedRows = 10;
        const currentRows = table.rows({ page: 'current' }).count();
        const colCount = $table.find('thead th').length;
        const $tbody = $table.find('tbody');
        $tbody.find('tr.empty-row').remove();

        if (currentRows < fixedRows) {
          const emptyCount = fixedRows - currentRows;
          for (let i = 0; i < emptyCount; i++) {
            const emptyCells = Array(colCount).fill('&nbsp;').join('</td><td>');
            $tbody.append(`<tr class="empty-row"><td>${emptyCells}</td></tr>`);
          }
        }
      }

      table.on('draw', fillEmptyRows);
      fillEmptyRows();
    }
  });
});
