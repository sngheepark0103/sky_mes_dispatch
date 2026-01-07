// /resources/js/datatables/datatables.js
$(document).ready(function () {

  $(".datatable").each(function () {
    const $table = $(this);

    /* --------------------------------------------------
      ⭐ 이미 초기화된 DataTable이면 재초기화 방지
    -------------------------------------------------- */
    if ($.fn.DataTable.isDataTable($table)) {
      return;
    }

    /* --------------------------------------------------
 ⭐ table-scroll-x 자동 래핑
    -------------------------------------------------- */
    if (!$table.parent().hasClass("table-scroll-x")) {
      $table.wrap(`
        <div class="table-scroll-x"></div>
      `);
    }


    /* --------------------------------------------------
      ⭐ DataTable 초기화
    -------------------------------------------------- */
    const table = $table.DataTable({
      paging: true,
      searching: false,
      ordering: true,
      fixedHeader: true,
      info: true,
      lengthChange: false,
      responsive: true,
      autoWidth: false,   
      //colReorder: {fixedColumnsLeft: 1},
      pageLength: 15,

      language: {
        emptyTable: "데이터가 없습니다.",
        info: "총 _TOTAL_개 중 _START_ ~ _END_ 표시",
        infoEmpty: "표시할 데이터가 없습니다.",
        infoFiltered: "(_MAX_개 중 검색됨)",
        lengthMenu: "_MENU_ 개씩 보기",
        loadingRecords: "로딩 중...",
        processing: "처리 중...",
        zeroRecords: "검색된 데이터가 없습니다.",
        paginate: {
          first: "첫 페이지",
          last: "마지막 페이지",
          next: "다음",
          previous: "이전",
        },
      },
    });

    /* --------------------------------------------------
      ⭐ 헤더 아이콘
    -------------------------------------------------- */
    /*
    $table.find("thead th").each(function (i) {
      const $th = $(this);
      if (!$th.find(".header-icon").length) {
        const icon = (i === 0) ? " " : "≡";
        $th.prepend(`<span class="header-icon">${icon}</span>`);
      }
    });
*/
    /* --------------------------------------------------
      ⭐ 여러 개 행 선택 가능 + 토글 선택
    -------------------------------------------------- */
    let selectedCell = null;

   $table.on("click", "tbody tr", function (e) {
  
  // 🔥 특정 페이지에서 선택 비활성화
  if (window.disableRowSelect) return;

  const $row = $(this);
  if ($row.hasClass("empty-row")) return;

  const $checkbox = $row.find("input.row-check");
  const isCheckbox = $(e.target).is('input[type="checkbox"]');

  if (isCheckbox) {
    $row.toggleClass("selected", $checkbox.is(":checked"));
  }

  if (!isCheckbox) {
    const newState = !$checkbox.prop("checked");
    $checkbox.prop("checked", newState);
    $row.toggleClass("selected", newState);
  }

});


    /* --------------------------------------------------
      ⭐ 개별 체크박스
    -------------------------------------------------- */
    $table.on("change", "input.row-check", function () {
      const $row = $(this).closest("tr");
      $row.toggleClass("selected", $(this).is(":checked"));
    });

    /* --------------------------------------------------
      ⭐ 전체 선택 / 전체 해제
    -------------------------------------------------- */
    $(document).on("change", "#checkAll", function () {
      const check = $(this).is(":checked");
      $table.find("tbody input.row-check").prop("checked", check);
      $table.find("tbody tr").toggleClass("selected", check);
    });

    /* --------------------------------------------------
      ⭐ Ctrl + C → 셀 복사
    -------------------------------------------------- */
    $(document).on("keydown", function (e) {
      if (e.ctrlKey && e.key.toLowerCase() === "c") {
        if (selectedCell && !selectedCell.closest("tr").hasClass("empty-row")) {
          navigator.clipboard.writeText(selectedCell.text().trim());
          selectedCell.addClass("copied");
          setTimeout(() => selectedCell.removeClass("copied"), 300);
        }
      }
    });

    /* --------------------------------------------------
      ⭐ 우클릭 메뉴
    -------------------------------------------------- */
    $table.on("contextmenu", "tbody td", function (e) {
      e.preventDefault();

      const $cell = $(this);
      if ($cell.closest("tr").hasClass("empty-row")) return;

      selectedCell = $cell;
      $(".custom-context-menu").remove();

      const menuHTML = `
        <div class="custom-context-menu">
          <ul class="list-unstyled mb-0">
            <li data-action="copy-cell">셀 복사</li>
            <li data-action="copy-row">행 전체 복사</li>
          </ul>
        </div>
      `;

      $("body").append(menuHTML);

      $(".custom-context-menu")
        .css({
          top: e.pageY,
          left: e.pageX,
          position: "absolute",
          background: "#fff",
          border: "1px solid #ccc",
          "border-radius": "4px",
          "box-shadow": "0 2px 6px rgba(0,0,0,0.15)",
          "z-index": 9999,
        });
    });

    /* --------------------------------------------------
      ⭐ 우클릭 메뉴 기능
    -------------------------------------------------- */
    $(document).on("click", ".custom-context-menu li", function () {
      const action = $(this).data("action");
      const text = selectedCell ? selectedCell.text().trim() : "";

      if (action === "copy-cell") {
        navigator.clipboard.writeText(text);
      } else if (action === "copy-row") {
        navigator.clipboard.writeText(selectedCell.closest("tr").text().trim());
      }

      $(".custom-context-menu").remove();
    });

    /* --------------------------------------------------
      ⭐ 메뉴 영역 밖 클릭 → 닫기
    -------------------------------------------------- */
    $(document).on("click", function (e) {
      if (!$(e.target).closest(".custom-context-menu").length) {
        $(".custom-context-menu").remove();
      }
    });

    /* --------------------------------------------------
      ⭐ CSS 추가
    -------------------------------------------------- */
    const css = `
      <style>
        .cell-selected {
          outline: 2px solid #007bff !important;
          outline-offset: -2px;
          background-color: #eaf2ff !important;
        }
        .selected {
          background-color: #ffe7aa !important;
        }
        .copied {
          background-color: #d1ffd6 !important;
          transition: background-color 0.3s;
        }
        .custom-context-menu { font-size: 14px; min-width: 140px; }
        .custom-context-menu li { user-select: none; padding: 6px 12px; cursor: pointer; }
        .custom-context-menu li:hover { background: #eaf2ff; }
        .header-icon {
          margin-right: 6px;
          color: #777;
          font-size: 13px;
          opacity: 0.7;
        }
      </style>
    `;
    $("head").append(css);
  });
});
