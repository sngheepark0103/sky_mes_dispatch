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

      if (!match) {
        cursor++;
        continue;
      }

      matches.push(match[0]);
      cursor += match[0].length;
    }
    });

    const uniqueList = [...new Set(matches)];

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
  });


};