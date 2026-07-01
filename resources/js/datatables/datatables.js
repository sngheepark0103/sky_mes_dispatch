// /resources/js/datatables/datatables.js
$(document).ready(function () {
  const getDataTableExcelFilename = () => {
    const cleanText = (value) => {
      return String(value || "")
        .replace(/\s+/g, " ")
        .replace(/[\\/:*?"<>|]/g, "")
        .trim();
    };

    const getElementText = ($element) => {
      const $clone = $element.clone();
      $clone.find("span.arrow, i").remove();
      return cleanText($clone.text());
    };

    const currentPath = window.location.pathname;
    let $currentMenu = $(".sidebar .submenu a.active-sub").first();

    if (!$currentMenu.length) {
      $currentMenu = $(".sidebar .submenu a").filter(function () {
        return this.pathname === currentPath;
      }).first();
    }

    if ($currentMenu.length) {
      const parentMenuName = getElementText($currentMenu.closest(".menu-item").find(".menu-link").first());
      const currentMenuName = getElementText($currentMenu);
      const menuName = [parentMenuName, currentMenuName].filter(Boolean).join("-");

      if (menuName) {
        return `${menuName}_엑셀내려받기`;
      }
    }

    const title = cleanText($("head > title").text()) || "datatable";
    return `${title}_엑셀내려받기`;
  };

  $(".datatable").each(function () {
    const $table = $(this);
    let selectedCell = null;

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
      lengthChange: true,
      lengthMenu: [10, 25, 50, 100],
      dom: 'lBfrtip',   
      responsive: true,
      autoWidth: false,   
      //colReorder: {fixedColumnsLeft: 1},
      pageLength: 10,
      colResize: true,
       buttons: [
          {
            extend: 'excelHtml5',
            title: null,
            filename: getDataTableExcelFilename,
            text: '',
            className: 'dt-excel-only',
            customizeData: function (data) {
              if (!data.header) {
                data.header = [];
              }
              if (!data.body) {
                data.body = [];
              }

              const noColumnIndex = data.header.findIndex(function (header) {
                return String(header || "").trim().toLowerCase() === "no";
              });

              const normalizeExcelExportData = function () {
                data.header = data.header.map(function (header) {
                  return header === null || header === undefined ? "" : String(header);
                });

                if (data.footer) {
                  while (data.footer.length < data.header.length) {
                    data.footer.push("");
                  }
                  data.footer = data.footer.slice(0, data.header.length).map(function (footer) {
                    return footer === null || footer === undefined ? "" : String(footer);
                  });
                }

                data.body.forEach(function (row) {
                  while (row.length < data.header.length) {
                    row.push("");
                  }
                  if (row.length > data.header.length) {
                    row.splice(data.header.length);
                  }
                });
              };

              if (noColumnIndex === 0) {
                normalizeExcelExportData();
                return;
              }

              if (noColumnIndex > 0) {
                data.header.splice(0, noColumnIndex);
                data.body.forEach(function (row) {
                  row.splice(0, noColumnIndex);
                });
                if (data.footer) {
                  data.footer.splice(0, noColumnIndex);
                }
                normalizeExcelExportData();
                return;
              }

              if (String(data.header[0] || "").trim() === "") {
                data.header[0] = "No";
                data.body.forEach(function (row, index) {
                  row[0] = index + 1;
                });
                if (data.footer) {
                  data.footer[0] = "";
                }
                normalizeExcelExportData();
                return;
              }

              data.header.unshift("No");
              data.body.forEach(function (row, index) {
                row.unshift(index + 1);
              });
              if (data.footer) {
                data.footer.unshift("");
              }
              normalizeExcelExportData();
            }
          }
        ],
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

    const copyTextToClipboard = (text) => {
      if (!text) return;

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text);
        return;
      }

      const $temp = $("<textarea>");
      $("body").append($temp);
      $temp.val(text).trigger("select");
      document.execCommand("copy");
      $temp.remove();
    };

    const enableColResize = ($table) => {
      const $thead = $table.find("thead");
      const $headerCells = $thead.find("th");
      if (!$headerCells.length) return;

      let $colgroup = $table.find("colgroup");
      if (!$colgroup.length) {
        $colgroup = $("<colgroup></colgroup>");
        $headerCells.each(() => $colgroup.append("<col>"));
        $table.prepend($colgroup);
      }

      $headerCells.each((i, th) => {
        const $th = $(th);
        const $col = $colgroup.find("col").eq(i);
        if (!$col.attr("style")) {
          $col.css("width", $th.outerWidth());
        }

        if ($th.find(".col-resize-handle").length) return;
        $th.css("position", "relative");

        const $handle = $("<span class=\"col-resize-handle\"></span>");
        $th.append($handle);

        $handle.on("mousedown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.pageX;
          const startWidth = $th.outerWidth();
          const minWidth = 30;

          $(document).on("mousemove.colresize", (ev) => {
            const diff = ev.pageX - startX;
            const newWidth = Math.max(minWidth, startWidth + diff);
            $col.css("width", newWidth);
          });

          $(document).on("mouseup.colresize", () => {
            $(document).off(".colresize");
          });
        });
      });
    };

    enableColResize($table);

     /* ==================================================
       ✅ 셀 단위 선택 (핵심)
    ================================================== */
    $table.on("click", "tbody td", function (e) {

      // 체크박스 / 빈 row 무시
      // if ($(e.target).is('input[type="checkbox"]')) return;
      const $cell = $(this);
      const $row = $cell.closest("tr");
      if ($row.hasClass("empty-row")) return;

      const isCheckbox = $(e.target).is('input[type="checkbox"]');
      const $checkbox = $row.find("input.row-check");

      if (!isCheckbox && $checkbox.length && $checkbox.prop("checked")) {
        selectedCell && selectedCell.css("box-shadow", "");
        selectedCell && selectedCell.removeAttr("data-selected-cell");
        selectedCell = null;
        $checkbox.prop("checked", false).trigger("change");
        e.stopPropagation();
        return;
      }

      // 🔥 기존 선택 셀 제거
      if (selectedCell) {
        selectedCell.css("box-shadow", "");
        selectedCell.removeAttr("data-selected-cell");
      }

      // 🔥 현재 셀만 선택
      $cell
        .attr("data-selected-cell", "Y")
        .css("box-shadow", "inset 0 0 0 2px #0d6efd");

      selectedCell = $cell;

      if ($checkbox.length && !isCheckbox) {
        if (!$checkbox.prop("checked")) {
          $checkbox.prop("checked", true).trigger("change");
        } else {
          $row.addClass("selected");
        }
      }


      // ❗ row 클릭 이벤트로 전파 차단 (중요)
      e.stopPropagation();
    });

    /* ==================================================
       ✅ 테이블 밖 클릭 → 셀 선택 해제
    ================================================== */
    $(document).on("click", function (e) {
      if ($(e.target).closest(".datatable").length) return;
      if (!selectedCell) return;

      selectedCell.css("box-shadow", "");
      selectedCell.removeAttr("data-selected-cell");
      selectedCell = null;
    });

    /* --------------------------------------------------
      ⭐ 여러 개 행 선택 가능 + 토글 선택
    -------------------------------------------------- */


   $table.on("click", "tbody tr", function (e) {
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

/* ==================================================
       체크박스 row 선택 (기존 로직 유지)
    ================================================== */
    $table.on("change", "input.row-check", function () {
      const $row = $(this).closest("tr");
      $row.toggleClass("selected", $(this).is(":checked"));
    });

    $(document).on("change", "#checkAll", function () {
      const check = $(this).is(":checked");
      $table.find("tbody input.row-check").prop("checked", check);
      $table.find("tbody tr").toggleClass("selected", check);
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
          copyTextToClipboard(selectedCell.text().trim());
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
            <li data-action="excel-download">엑셀 다운로드</li>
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
        copyTextToClipboard(text);
      } else if (action === "copy-row") {
        copyTextToClipboard(selectedCell.closest("tr").text().trim());
      } else if (action === "excel-download") {
        if (table && table.button) {
          table.button(".buttons-excel").trigger();
        }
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
        .col-resize-handle {
          position: absolute;
          right: 0;
          top: 0;
          height: 100%;
          width: 6px;
          cursor: col-resize;
          z-index: 2;
        }
      </style>
    `;
    $("head").append(css);
  });
});
