document.addEventListener('DOMContentLoaded', () => {
  console.log('✅ BOM정보 컨트롤러 로드 완료');

  const btnSearch = document.getElementById('btnSearch');
  const tableBody = document.querySelector('#bomTable tbody');

  // 조회 버튼 클릭 시
  btnSearch.addEventListener('click', async () => {
    const productCode = document.getElementById('productCode').value.trim();

    try {
      const response = await fetch('/api/bom/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productCode}),
      });

      const data = await response.json();
      renderTable(data);
    } catch (err) {
      console.error('❌ AJAX 요청 오류:', err);
      alert('데이터 조회 중 오류가 발생했습니다.');
    }
  });

  // 테이블 렌더링 함수
  function renderTable(data) {
    tableBody.innerHTML = '';

    if (!data || data.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-3">조회된 데이터가 없습니다.</td></tr>`;
      return;
    }

    data.forEach((row, idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>${row.product_code}</td>
        <td>${row.product_name}</td>
        <td>${row.material_code}</td>
        <td>${row.material_name}</td>
        <td>${row.qty}</td>
        <td>${row.unit}</td>
      `;
      tableBody.appendChild(tr);
    });
  }
});
