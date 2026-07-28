/**
 * Order No 다중 검색 공통 모듈
 * - 9자리 기준 분할
 * - 중복 제거
 * - 형식 검증
 */
window.initOrderMultiSearch = function ({ inputId, hiddenId, addBtnId, msgId, resetBtnId }) {
  let input = document.getElementById(inputId);
  const hidden = document.getElementById(hiddenId);
  const addBtn = document.getElementById(addBtnId);
  const msg = document.getElementById(msgId);
  const resetBtn = resetBtnId ? document.getElementById(resetBtnId) : null;

  if (!input || !hidden || !addBtn || !msg) {
    console.warn("[orderMultiSearch] element not found", {
      inputId,
      hiddenId,
      addBtnId,
      msgId,
      resetBtnId,
    });
    return;
  }

  if (input.tagName.toLowerCase() === "input") {
    const textarea = document.createElement("textarea");

    Array.from(input.attributes).forEach((attr) => {
      if (attr.name !== "type" && attr.name !== "value") {
        textarea.setAttribute(attr.name, attr.value);
      }
    });

    textarea.value = input.value || "";
    textarea.rows = 2;
    textarea.style.resize = "vertical";
    input.parentNode.replaceChild(textarea, input);
    input = textarea;
  }

  /* 🔁 페이지 로드 시 상태 유지 */
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      input.value = "";
      hidden.value = "";
      msg.style.display = "none";
      msg.innerHTML = "";

      // 입력값 리셋 후 폼을 제출하여 화면(조회결과)도 함께 리셋되도록 처리
      const form = hidden.closest("form");
      if (form) {
        form.submit();
      }
    });
  }
  if (hidden.value) {
    const orderList = hidden.value.split(" ");
    const count = orderList.length;
    msg.style.display = "block";
    msg.className = "small fw-semibold text-success";
    msg.innerHTML = `다중검색 적용중 (${count}건)<br>`;

    // 디버깅용으로 order 밑에 출력되게
    msg.innerHTML += `<span class="text-muted">${orderList.join(", ")}</span>`;
  }

  const applyOrderNoList = () => {
    const raw = input.value || "";

    // 🔒 최종 규칙 적용
    const rawValue = raw.toUpperCase().replace(/[,\n\r\t]+/g, " ").trim();
    const matches = [];
    const parts = rawValue.split(/\s+/).filter(Boolean);

    parts.forEach((part) => {
      let cursor = 0;

      while (cursor < part.length) {
      const remain = part.substring(cursor);

      let match = remain.match(/^[A-Z]{2}\d{7}/);

      if (!match) {
        match = remain.match(/^[A-Z]\d{8}(?:[A-Z](?!\d{8}))?/);
      }

      if (!match) {
        match = remain.match(/^\d{3}[A-Z]\d{5}(?:[A-Z](?!\d{8}))?/);
      }

      if (!match) {
        match = remain.match(/^\d{9}(?:[A-Z](?!\d{8}))?/);
      }

      // 🧩 SCRAP 등 영문/숫자 혼합 9자리 오더번호 지원 (예: 0SCRAP301)
      if (!match) {
        match = remain.match(/^[A-Z0-9]{9}(?:[A-Z](?!\d{8}))?/);
      }

      if (!match) {
        cursor++;
        continue;
      }

      matches.push(match[0]);
      cursor += match[0].length;
    }
    });

    const existingList = hidden.value.trim().split(/\s+/).filter(Boolean);
    const uniqueList = [...new Set([...existingList, ...matches])];

    if (uniqueList.length === 0) {
      msg.style.display = "block";
      msg.className = "small fw-semibold text-danger";
      msg.textContent = "유효한 오더번호가 없습니다.";
      return;
    }

    hidden.value = uniqueList.join(" ");

    msg.style.display = "block";
    msg.className = "small fw-semibold text-success";
    msg.innerHTML = `다중검색 적용중 (${uniqueList.length}건)<br>
      <span class="text-muted">${uniqueList.join(", ")}</span>`;

    input.value = "";
  };

  addBtn.addEventListener("click", applyOrderNoList);

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") {
      return;
    }

    const target = event.target;
    const tagName = target?.tagName?.toLowerCase();

    if (target === input || tagName === "textarea" || target?.isContentEditable) {
      return;
    }

    if (tagName === "button" || tagName === "a") {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    addBtn.click();
  }, true);


};
