/**
 * Order No 다중 검색 공통 모듈
 * - 9자리 기준 분할
 * - 중복 제거
 * - 형식 검증
 */
window.initOrderMultiSearch = function ({ inputId, hiddenId, addBtnId, msgId }) {
  const input = document.getElementById(inputId);
  const hidden = document.getElementById(hiddenId);
  const addBtn = document.getElementById(addBtnId);
  const msg = document.getElementById(msgId);

  if (!input || !hidden || !addBtn || !msg) {
    console.warn("[orderMultiSearch] element not found", {
      inputId,
      hiddenId,
      addBtnId,
      msgId,
    });
    return;
  }

  /* 🔁 페이지 로드 시 상태 유지 */
  if (hidden.value) {
    const orderList = hidden.value.split(" ");
    const count = orderList.length;
    msg.style.display = "block";
    msg.className = "small fw-semibold text-success";
    msg.innerHTML = `다중검색 적용중 (${count}건)<br>`;

    // 디버깅용으로 order 밑에 출력되게
    msg.innerHTML += `<span class="text-muted">${orderList.join(", ")}</span>`;
  }

  addBtn.addEventListener("click", () => {
    const raw = input.value || "";

    const onlyNums = raw.replace(/[^0-9L]/g, "");
    const chunks = [];

    for (let i = 0; i < onlyNums.length; i += 9) {
      chunks.push(onlyNums.substring(i, i + 9));
    }

    /* ❌ 형식 오류 */
    if (chunks.some((v) => v.length !== 9)) {
      msg.style.display = "block";
      msg.className = "small fw-semibold text-danger";
      msg.textContent = "형식이 올바르지 않습니다. (9자리 오더번호만 가능)";
      return;
    }

    const uniqueList = [...new Set(chunks)];

    if (uniqueList.length === 0) {
      msg.style.display = "block";
      msg.className = "small fw-semibold text-danger";
      msg.textContent = "유효한 오더번호가 없습니다.";
      return;
    }

    hidden.value = uniqueList.join(" ");

    msg.style.display = "block";
    msg.className = "small fw-semibold text-success";
    msg.innerHTML = `다중검색 적용중 (${uniqueList.length}건)<br><span class="text-muted">${uniqueList.join(
      ", "
    )}</span>`;

    input.value = "";
  });
};

/* 적용 html

<!-- 📦 Order No 다중 검색 -->
      <div class="border rounded p-2 mb-3 bg-light">
        <div class="row g-2 align-items-end">

          <div class="col-md-8">
            <label class="form-label fw-semibold mb-1">
              Order No 다중 입력
              <small class="text-secondary ms-1">9자리 기준 자동 분할</small>
            </label>
            <input
              type="text"
              id="multiOrderInput"
              class="form-control form-control-sm"
              placeholder="예: 202600007 202600006"
            >
          </div>

          <div class="col-md-2">
            <button type="button" id="multiAddBtn" class="btn btn-primary btn-sm w-100">
              <i class="bi bi-plus-circle me-1"></i> 추가
            </button>
          </div>

          <div class="col-md-2">
            <div
              id="multiAddResultMsg"
              class="small fw-semibold <%= filters?.order_no_list ? 'text-success' : '' %>"
              style="<%= filters?.order_no_list ? '' : 'display:none;' %>"
            >
              <% if (filters?.order_no_list) { %>
                다중검색 적용중 (<%= filters.order_no_list.split(' ').length %>건)
              <% } %>
            </div>
          </div>
        </div>

        <!-- 서버 전달용 -->
        <input
          type="hidden"
          name="order_no_list"
          id="orderNoList"
          value="<%= filters?.order_no_list || '' %>"
        >
      </div>



      */
