function initAutocompleteAll(dataMap) {
  document.querySelectorAll('[data-autocomplete]').forEach(wrapper => {

    const sourceKey = wrapper.dataset.source;
    const valueKey  = wrapper.dataset.valueKey;
    const labelKey  = wrapper.dataset.labelKey;

    const data = dataMap[sourceKey];
    if (!data) return;

    const inputEl  = wrapper.querySelector('.autocomplete-input');
    const hiddenEl = wrapper.querySelector('.autocomplete-hidden');
    const listEl   = wrapper.querySelector('.autocomplete-list');

    const renderList = () => {
      const keyword = inputEl.value.trim().toLowerCase();
      listEl.innerHTML = "";
      hiddenEl.value = "";

      const filtered = keyword
        ? data.filter(item =>
            (item[labelKey] || "").toLowerCase().includes(keyword) ||
            (item[valueKey] || "").toLowerCase().includes(keyword)
          )
        : data;

      if (!filtered.length) {
        listEl.classList.add("d-none");
        return;
      }

      filtered.forEach(item => {
        const div = document.createElement("div");
        div.className = "autocomplete-item";
        div.innerHTML = `
          <strong>${item[labelKey] || item[valueKey]}</strong><br>
          <small>${item[valueKey]}</small>
        `;

        div.addEventListener("click", () => {
          inputEl.value = item[labelKey] || item[valueKey];
          hiddenEl.value = item[valueKey];
          hiddenEl.dispatchEvent(new Event("change"));
          listEl.classList.add("d-none");
        });

        listEl.appendChild(div);
      });

      listEl.classList.remove("d-none");
    };

    inputEl.addEventListener("input", renderList);
    inputEl.addEventListener("focus", renderList);

    document.addEventListener("click", e => {
      if (!wrapper.contains(e.target)) {
        listEl.classList.add("d-none");
      }
    });
  });
}
