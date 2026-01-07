/* =========================
   AG Grid 공통 옵션
========================= */
window.AG_GRID_COMMON_OPTIONS = {
  defaultColDef: {
    resizable: true,
    sortable: true,
    cellStyle: { textAlign: 'center' },
    headerClass: 'ag-header-center'
  },
  rowSelection: 'multiple',
  suppressRowClickSelection: false,
};

/* =========================
   컬럼 자동 사이즈
========================= */
window.autoSizeAllColumns = function (gridApi) {
  if (!gridApi) return;
  const cols = gridApi.getAllColumns();
  if (!cols) return;
  gridApi.autoSizeColumns(cols.map(c => c.getId()));
};
