$(document).ready(function () {
  $('.datatable').each(function () {
    const $table = $(this);

    if (!$.fn.DataTable.isDataTable(this)) {
      const table = $table.DataTable({
        paging: true,
        searching: false,
        ordering: true,
        fixedHeader: true,
        info: true,
        lengthChange: false,
        responsive: true,
        colReorder: true,
        pageLength: 10,
      });

      let selectedCell = null;

      /* ✅ 헤더 왼쪽에 햄버거(≡) 아이콘 추가 */
      $table.find('thead th').each(function () {
        const $th = $(this);
        // 첫 번째 열(체크박스 등)은 제외
        if ($th.index() > 0 && !$th.find('.header-icon').length) {
          $th.prepend('<span class="header-icon">≡</span>');
        } else{
           $th.prepend('<span class="header-icon">  </span>');
        }
      });

      /* ✅ 행 클릭 시 (체크박스 포함 동작) */
      $table.on('click', 'tbody tr', function (e) {
        const $row = $(this);
        if ($row.hasClass('empty-row')) return;

        const $checkbox = $row.find('input.row-check');
        const isCheckboxClick = $(e.target).is('input[type="checkbox"]');

        // ✅ 체크박스 직접 클릭한 경우엔 중복 처리 방지
        if (!isCheckboxClick) {
          const nowChecked = !$checkbox.prop('checked');
          $checkbox.prop('checked', nowChecked);
        }

        // ✅ 전체 행 중 선택상태 업데이트
        $table.find('tbody tr').removeClass('selected');
        $table.find('tbody input.row-check').prop('checked', false);
        $row.addClass('selected');
        $checkbox.prop('checked', true);

        // ✅ 셀 테두리 선택
        const $cell = $(e.target).closest('td');
        if (selectedCell) selectedCell.removeClass('cell-selected');
        selectedCell = $cell;
        selectedCell.addClass('cell-selected');
      });

      /* ✅ 개별 체크박스 클릭 시 행 색상 동기화 */
      $table.on('change', 'input.row-check', function () {
        const $row = $(this).closest('tr');
        if ($row.hasClass('empty-row')) return;
        const checked = $(this).is(':checked');
        $row.toggleClass('selected', checked);
      });

      /* ✅ 전체 선택 체크박스 */
      $(document).on('change', '#checkAll', function () {
        const isChecked = $(this).is(':checked');
        $table.find('tbody tr:not(.empty-row) input.row-check')
          .prop('checked', isChecked);
        $table.find('tbody tr:not(.empty-row)')
          .toggleClass('selected', isChecked);
      });

      /* ✅ Ctrl + C 복사 */
      $(document).on('keydown', function (e) {
        if (e.ctrlKey && e.key.toLowerCase() === 'c') {
          if (selectedCell && !selectedCell.closest('tr').hasClass('empty-row')) {
            const text = selectedCell.text().trim();
            if (text) {
              navigator.clipboard.writeText(text).then(() => {
                selectedCell.addClass('copied');
                setTimeout(() => selectedCell.removeClass('copied'), 300);
              });
            }
          }
        }
      });

      /* ✅ 우클릭 시 복사 메뉴 */
      $table.on('contextmenu', 'tbody td', function (e) {
        e.preventDefault();

        const $cell = $(this);
        const $row = $cell.closest('tr');
        if ($row.hasClass('empty-row')) return;

        selectedCell = $cell;
        $('.custom-context-menu').remove();

        const menuHtml = `
          <div class="custom-context-menu">
            <ul class="list-unstyled mb-0">
              <li data-action="copy-cell">셀 복사</li>
              <li data-action="copy-row">행 전체 복사</li>
            </ul>
          </div>
        `;
        $('body').append(menuHtml);

        $('.custom-context-menu')
          .css({
            top: e.pageY + 'px',
            left: e.pageX + 'px',
            position: 'absolute',
            background: '#fff',
            border: '1px solid #ccc',
            'border-radius': '4px',
            'box-shadow': '0 2px 6px rgba(0,0,0,0.15)',
            'z-index': 9999,
          })
          .find('li')
          .css({
            padding: '6px 12px',
            cursor: 'pointer',
          })
          .hover(
            function () { $(this).css('background', '#eaf2ff'); },
            function () { $(this).css('background', '#fff'); }
          );
      });

      /* ✅ 메뉴 클릭 동작 */
      $(document).on('click', '.custom-context-menu li', function () {
        const action = $(this).data('action');
        const text = selectedCell ? selectedCell.text().trim() : '';

        if (action === 'copy-cell') {
          navigator.clipboard.writeText(text);
        } else if (action === 'copy-row') {
          const rowText = selectedCell.closest('tr').text().trim();
          navigator.clipboard.writeText(rowText);
        }

        $('.custom-context-menu').remove();
      });

      /* ✅ 메뉴 외부 클릭 시 닫기 */
      $(document).on('click', function (e) {
        if (!$(e.target).closest('.custom-context-menu').length) {
          $('.custom-context-menu').remove();
        }
      });

      /* ✅ CSS */
      const style = `
        <style>
          .cell-selected {
            outline: 2px solid #007bff !important;
            outline-offset: -2px;
            background-color: #eaf2ff !important;
          }
          .copied {
            background-color: #d1ffd6 !important;
            transition: background-color 0.3s;
          }
          .custom-context-menu {
            font-size: 14px;
            min-width: 140px;
          }
          .custom-context-menu li {
            user-select: none;
          }

          /* ✅ 헤더 햄버거 아이콘 스타일 */
          .header-icon {
            display: inline-block;
            margin-right: 6px;
            color: #777;
            font-size: 13px;
            opacity: 0.7;
            vertical-align: middle;
            cursor: move;
            transition: opacity 0.2s;
          }
          .header-icon:hover {
            opacity: 1;
          }
        </style>
      `;
      $('head').append(style);
    }
  });
});
