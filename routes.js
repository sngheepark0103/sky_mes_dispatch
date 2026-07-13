import express from "express";
import path from "path";
import multer from "multer";

const upload = multer({
  storage: multer.memoryStorage(), // 파일을 메모리로 받음
  limits: { fileSize: 65 * 1024 * 1024 }, // 65MB 제한
});
const router = express.Router();

router.use(isLoggedIn); // 모든 라우트에 로그인 체크 미들웨어 적용

import { renderHome } from "./controllers/home/homeController.js";
router.get("/", renderHome);

/* 기준정보 - 자재정보*/
import {
  getAllMaterials,
  renderMaterialInsert,
  insertMaterial,
  renderMaterialUpdate,
  updateMaterial,
  batchDeleteMaterials,
  uploadBasicMaterialExcel,
} from "./controllers/basic/materialController.js";

router.get("/materials", getAllMaterials);
router.get("/materials/ins", renderMaterialInsert);
router.post("/materials/ins", insertMaterial);
router.get("/materials/upd/:id", renderMaterialUpdate);
router.post("/materials/upd/:id", updateMaterial);
router.post("/materials/delete", batchDeleteMaterials);
router.post("/materials/upload-excel", upload.single("file"), uploadBasicMaterialExcel);

// 기준정보 - 제품정보
import {
  getAllProducts,
  batchDeleteProducts,
  renderProductInsert,
  insertProduct,
  renderProductUpdate,
  updateProduct,
} from "./controllers/basic/productController.js";

router.get("/products", getAllProducts);
router.post("/products/delete", batchDeleteProducts);
router.get("/products/ins", renderProductInsert);
router.post("/products/ins", insertProduct);
router.get("/products/upd/:product_id", renderProductUpdate);
router.post("/products/upd/:product_id", updateProduct);

// 기준정보 - 조립 제품정보
import {
  getAllAssmProducts,
  renderAssmProductInsert,
  insertAssmProduct,
  renderAssmProductUpdate,
  updateAssmProduct,
  batchDeleteAssmProducts,
} from "./controllers/assembly/assmProductController.js";

router.get("/assm-products", getAllAssmProducts);
router.post("/assm-products/delete", batchDeleteAssmProducts);
router.get("/assm-products/ins", renderAssmProductInsert);
router.post("/assm-products/ins", insertAssmProduct);
router.get("/assm-products/upd/:product_id", renderAssmProductUpdate);
router.post("/assm-products/upd/:product_id", updateAssmProduct);

// 기준정보 - 조립 공정정보
import {
  getAllAssmProcesses,
  renderAssmProcessInsert,
  insertAssmProcess,
  renderAssmProcessUpdate,
  updateAssmProcess,
  batchDeleteAssmProcesses,
  addAssmProcessDocument,
  removeAssmProcessDocument,
  getAssmProcessDocuments,
} from "./controllers/assembly/assmProcessController.js";

router.get("/assm-processes", getAllAssmProcesses);
router.get("/assm-processes/ins", renderAssmProcessInsert);
router.post("/assm-processes/ins", insertAssmProcess);
router.get("/assm-processes/upd/:id", renderAssmProcessUpdate);
router.post("/assm-processes/upd/:id", updateAssmProcess);
router.post("/assm-processes/delete", batchDeleteAssmProcesses);

// 조립 공정-문서 연결 관리
router.post("/assm-processes/documents/add", addAssmProcessDocument);
router.post("/assm-processes/documents/remove", removeAssmProcessDocument);
router.get("/assm-processes/documents/:process_code", getAssmProcessDocuments);

// 기준정보 - KAI제품정보
import {
  getAllKaiProducts,
  renderKaiProductInsert,
  insertKaiProduct,
  renderKaiProductUpdate,
  updateKaiProduct,
  batchDeleteKaiProducts,
} from "./controllers/basic/kaiProductController.js";

router.get("/kai-products", getAllKaiProducts);
router.get("/kai-products/ins", renderKaiProductInsert);
router.post("/kai-products/ins", insertKaiProduct);
router.get("/kai-products/upd/:product_id", renderKaiProductUpdate);
router.post("/kai-products/upd/:product_id", updateKaiProduct);
router.post("/kai-products/delete", batchDeleteKaiProducts);

// 기준정보 - 공정정보
import {
  getAllProcesses,
  renderProcessInsert,
  insertProcess,
  renderProcessUpdate,
  updateProcess,
  batchDeleteProcesses,
  addProcessDocument,
  removeProcessDocument,
  getProcessDocuments,
} from "./controllers/basic/processController.js";

router.get("/processes", getAllProcesses);
router.get("/processes/ins", renderProcessInsert);
router.post("/processes/ins", insertProcess);
router.get("/processes/upd/:id", renderProcessUpdate);
router.post("/processes/upd/:id", updateProcess);
router.post("/processes/delete", batchDeleteProcesses);

// 공정-문서 연결 관리
router.post("/processes/documents/add", addProcessDocument);
router.post("/processes/documents/remove", removeProcessDocument);
router.get("/processes/documents/:process_code", getProcessDocuments);

// AG그리드추가
// 기준정보 - 설비정보
import {
  getAllFacilities,
  renderFacilityInsert,
  insertFacility,
  renderFacilityUpdate,
  updateFacility,
  batchDeleteFacilities,
  renderDailyCapacityPage,
  getFacilityListApi,
  getDailyCapacity,
  saveDailyCapacity,
} from "./controllers/basic/facilityController.js";

// 화면 렌더
router.get("/facilities", getAllFacilities);

// 🔥 AG Grid 데이터 전용 (기존 API 재사용)
router.get("/facilities/list.json", getFacilityListApi);

// CRUD
router.get("/facilities/ins", renderFacilityInsert);
router.post("/facilities/ins", insertFacility);
router.get("/facilities/upd/:facility_id", renderFacilityUpdate);
router.post("/facilities/upd/:facility_id", updateFacility);
router.post("/facilities/delete", batchDeleteFacilities);

// 기준정보 - 표준공수관리
router.get("/daily-capacity", renderDailyCapacityPage);
router.get("/daily-capacity/facilities", getFacilityListApi);
router.get("/daily-capacity/data", getDailyCapacity);
router.post("/daily-capacity/save", saveDailyCapacity);

// 기준정보 - 사용자정보
import {
  getAllUsers,
  renderUserInsert,
  insertUser,
  renderUserUpdate,
  updateUser,
  batchDeleteUsers,
  renderLoginPage,
  authLogin,
  authLogout,
  renderPermissionPage,
  updateUserMenuPermissions,
} from "./controllers/basic/userController.js";

router.get("/users", getAllUsers);
router.get("/users/ins", renderUserInsert);
router.post("/users/ins", insertUser);
router.get("/users/upd/:user_id", renderUserUpdate);
router.post("/users/upd/:user_id", updateUser);
router.post("/users/delete", batchDeleteUsers);

// 권한관리
router.get("/permissions", renderPermissionPage);
router.post("/permissions/update", updateUserMenuPermissions);

router.get("/auth/login", renderLoginPage);
router.post("/auth/login", authLogin);
router.get("/auth/logout", authLogout);
router.post("/auth/logout", authLogout);

// 기준정보 - 거래처정보
import {
  getAllCustomers,
  renderCustomerInsert,
  insertCustomer,
  renderCustomerUpdate,
  updateCustomer,
  batchDeleteCustomers,
} from "./controllers/basic/customerController.js";

router.get("/customers", getAllCustomers);
router.get("/customers/ins", renderCustomerInsert);
router.post("/customers/ins", insertCustomer);
router.get("/customers/upd/:customer_id", renderCustomerUpdate);
router.post("/customers/upd/:customer_id", updateCustomer);
router.post("/customers/delete", batchDeleteCustomers);

// 기준정보 - 치공구정보
import {
  getAllTools,
  renderToolInsert,
  insertTool,
  renderToolUpdate,
  updateTool,
  batchDeleteTools,
} from "./controllers/basic/toolController.js";

router.get("/tools", getAllTools);
router.get("/tools/ins", renderToolInsert);
router.post("/tools/ins", insertTool);
router.get("/tools/upd/:id", renderToolUpdate);
router.post("/tools/upd/:id", updateTool);
router.post("/tools/delete", batchDeleteTools);

/* 🧾 기준정보 - BOM정보 */
import { getAllBoms, saveBom } from "./controllers/basic/bomController.js";

router.get("/boms", getAllBoms);
router.post("/boms/save", saveBom);
/* 🧶 기준정보 - 조립 BOM정보 */
import { getAllAssmBoms, saveAssmBom } from "./controllers/assembly/assmBomController.js";

router.get("/assm-boms", getAllAssmBoms);
router.post("/assm-boms/save", saveAssmBom);
/* ⚙ 기준정보 - 라우팅정보 */
import {
  getAllRoutings,
  getRoutingsByProduct,
  saveRoutingRows,
  getProcessList,
  getFacilityList,
  viewOrderSheetPreview,
} from "./controllers/basic/routingController.js";

router.get("/routings", getAllRoutings);
// router.get("/routings/:product_code", getRoutingsByProduct);
router.post("/routings/save", saveRoutingRows);
// PDF 지시서 조회/다운로드
router.get("/routings/sheet/:product_code", viewOrderSheetPreview);

/* 기준정보 - 공지사항 */
import {
  getAllNoticeList,
  getAllNoticeViewById,
  insertNotice,
  renderNoticeInsert,
  batchDeleteNotice,
  renderNoticeUpdate,
  updateNotice
} from "./controllers/basic/noticeController.js";

// 조회
router.get("/notice", getAllNoticeList);
router.get("/notice", getAllNoticeList);
router.get("/notice/ins", renderNoticeInsert);
router.get("/notice/:id", getAllNoticeViewById);
router.get("/notice/upd/:id", renderNoticeUpdate);

// 등록/수정/삭제
router.post("/notice/ins", insertNotice);
router.post("/notice/delete", batchDeleteNotice);
router.post("/notice/upd/:id", updateNotice);

/* 기준정보 - 메인화면관리 */
import {
  getAllMainList,
  getAllMainViewById,  
  insertMain,
  renderMainInsert,
  batchDeleteMain,
  renderMainUpdate,
  updateMain
} from "./controllers/basic/mainController.js";
router.get("/main", getAllMainList);
router.get("/main/ins", renderMainInsert);
router.get("/main/:id", getAllMainViewById);
router.get("/main/upd/:id", renderMainUpdate);
router.post("/main/ins", insertMain);
router.post("/main/delete", batchDeleteMain);
router.post("/main/upd/:id", updateMain);




/* ⚙ 기준정보 - 조립 라우팅정보 */
import {
  getAllAssmRoutings,
  getAssmRoutingsByProduct,
  saveAssmRoutingRows,
  getAssmProcessList,
  getToolList,
} from "./controllers/assembly/assmRoutingController.js";

router.get("/assm-routings", getAllAssmRoutings);
router.get("/assm-routings/:product_code", getAssmRoutingsByProduct);
router.post("/assm-routings/save", saveAssmRoutingRows);

// 조립 라우팅용 콤보박스 AJAX
router.get("/assm-processes/list", getAssmProcessList);
router.get("/tools/list", getToolList);

// 콤보박스용 AJAX 라우트
router.get("/processes/list", getProcessList);
router.get("/facilities/list", getFacilityList);

/* 📄 문서관리 - 기술자료 */
import {
  getAllDocuments,
  renderDocumentInsert,
  insertDocument,
  renderDocumentUpdate,
  updateDocument,
  batchDeleteDocuments,
  downloadDocument,
  viewDocument,
} from "./controllers/basic/documentController.js";

router.get("/documents", getAllDocuments);
router.get("/documents/insert", renderDocumentInsert);
router.post("/documents/insert", upload.single("file"), insertDocument);
router.get("/documents/update/:id", renderDocumentUpdate);
router.post("/documents/update/:id", upload.single("file"), updateDocument);
router.post("/documents/batch-delete", batchDeleteDocuments);
router.get("/documents/download/:id", downloadDocument);
router.get("/documents/view/:id", viewDocument);


/* 📄 문서관리 - 도면관리대장 */
import {
    getAllDrawings,
    renderDrawingInsert,
    insertDrawing,
    renderDrawingUpdate,
    updateDrawing,
    batchDeleteDrawings,
    downloadDrawing,
    viewDrawing,
} from "./controllers/basic/drawingController.js";

router.get( "/drawings", getAllDrawings );
router.get( "/drawings/insert", renderDrawingInsert );
router.post( "/drawings/insert", upload.single( "file" ), insertDrawing );
router.get( "/drawings/update/:id", renderDrawingUpdate );
router.post( "/drawings/update/:id", upload.single( "file" ), updateDrawing );
router.post( "/drawings/batch-delete", batchDeleteDrawings );
router.get( "/drawings/download/:id", downloadDrawing );
router.get( "/drawings/view/:id", viewDrawing );


/* ────────────────────────────────
   자재관리
──────────────────────────────── */
import {
  renderMaterialStockNewPage,
  renderMaterialInOutInsertPage,
  insertMaterialInOut,
  deleteMaterialInOut,
  getMaterialListByType,
  uploadMaterialExcel,
} from "./controllers/material/materialStockNewController.js";

router.get("/material-stock/:type", renderMaterialStockNewPage);
router.get("/material-stock/:type/insert", renderMaterialInOutInsertPage);
router.post("/material-stock/:type/inout", insertMaterialInOut);
router.post("/material-stock/:type/inout/delete", deleteMaterialInOut);
router.get("/material-stock/:type/materials", getMaterialListByType);
router.post("/material-stock/:type/upload-excel", upload.single("file"), uploadMaterialExcel);

/* ────────────────────────────────
   재고관리
──────────────────────────────── */
/* 재고관리 - 제품 재고현황 */
import {
  renderProductStockPage,
  getProductStockInHistory,
  getProductStockOutHistory,
} from "./controllers/material/productStockController.js";

router.get("/product-stock", renderProductStockPage);
router.get("/product-stock/in-history", getProductStockInHistory);
router.get("/product-stock/out-history", getProductStockOutHistory);

/* 재고관리 - [조립] 제품 재고현황 */
import {
  renderAssmProductStockPage,
  getAssmProductStockInHistory,
  getAssmProductStockOutHistory,
} from "./controllers/material/assmProductStockController.js";

router.get("/assm-product-stock", renderAssmProductStockPage);
router.get("/assm-product-stock/in-history", getAssmProductStockInHistory);
router.get("/assm-product-stock/out-history", getAssmProductStockOutHistory);


/* ────────────────────────────────
   📊 영업관리 - 예상수주
──────────────────────────────── */
import {
    renderEstimateOrderPage,
    getEstimateOrderList,
    renderEstimateOrderInsert,
    insertEstimateOrder,
    renderEstimateOrderUpdate,
    updateEstimateOrder,
    deleteEstimateOrders,
    checkEstimateOrderIdExists
} from "./controllers/sales/estimateOrderController.js";
router.get( "/estimate-orders", renderEstimateOrderPage );
router.get( "/estimate-orders/list", getEstimateOrderList );
router.get( "/estimate-orders/api/check-id", checkEstimateOrderIdExists );
router.get( "/estimate-orders/ins", renderEstimateOrderInsert );
router.post( "/estimate-orders/ins", insertEstimateOrder );
router.get( "/estimate-orders/upd/:id", renderEstimateOrderUpdate );
router.post( "/estimate-orders/upd", updateEstimateOrder );
router.post( "/estimate-orders/delete", deleteEstimateOrders );

/* ────────────────────────────────
   📊 영업관리 - 일반수주
──────────────────────────────── */
import {
  renderOrderPage,
  getOrderList,
  renderOrderInsert,
  insertOrder,
  renderOrderUpdate,
  updateOrder,
  deleteOrders,
  getProductList,
  getCustomerList,
  checkOrderIdExists,
  viewOrderSheet,
} from "./controllers/sales/orderController.js";
import { downloadSampleExcel } from "./controllers/sales/orderController.js";
import { uploadOrdersExcel } from "./controllers/sales/orderController.js";
router.get("/orders", renderOrderPage);
router.get("/orders/list", getOrderList);
// 제품/거래처 자동완성용 API
router.get("/orders/api/products", getProductList);
router.get("/orders/api/customers", getCustomerList);
router.get("/orders/api/check-id", checkOrderIdExists);
router.get("/orders/ins", renderOrderInsert);
router.post("/orders/ins", insertOrder);
router.post("/orders/delete", deleteOrders);
// 수정
router.get("/orders/upd/:id", renderOrderUpdate);
router.post("/orders/upd/:id", updateOrder);

// 샘플 엑셀 다운로드
router.get("/orders/sample-excel", downloadSampleExcel);
// 엑셀 업로드 (field name: file)
router.post("/orders/upload", upload.single("file"), uploadOrdersExcel);
// PDF 지시서 조회/다운로드
router.get("/orders/sheet/:orderId", viewOrderSheet);

/* ────────────────────────────────
   📊 영업관리 - 조립 일반수주
──────────────────────────────── */
import {
  renderAssmOrderPage,
  getAssmOrderList,
  renderAssmOrderInsert,
  insertAssmOrder,
  renderAssmOrderUpdate,
  updateAssmOrder,
  deleteAssmOrders,
  getAssmProductList,
  getAssmCustomerList,
  checkAssmOrderIdExists,
  downloadAssmSampleExcel,
  uploadAssmOrdersExcel,
} from "./controllers/sales/assmOrderController.js";

router.get("/assm-orders", renderAssmOrderPage);
router.get("/assm-orders/list", getAssmOrderList);
// 제품/거래처 자동완성용 API
router.get("/assm-orders/api/products", getAssmProductList);
router.get("/assm-orders/api/customers", getAssmCustomerList);
router.get("/assm-orders/api/check-id", checkAssmOrderIdExists);
router.get("/assm-orders/ins", renderAssmOrderInsert);
router.post("/assm-orders/ins", insertAssmOrder);
router.post("/assm-orders/delete", deleteAssmOrders);
// 수정
router.get("/assm-orders/upd/:id", renderAssmOrderUpdate);
router.post("/assm-orders/upd/:id", updateAssmOrder);
// 샘플 엑셀 다운로드
router.get("/assm-orders/sample-excel", downloadAssmSampleExcel);
// 엑셀 업로드 (field name: file)
router.post("/assm-orders/upload", upload.single("file"), uploadAssmOrdersExcel);

/* ────────────────────────────────
   시스템 관리
──────────────────────────────── */
import { renderErrorLogPage, renderLoginLogPage } from "./controllers/system/errorController.js";
router.get("/system/error-logs", renderErrorLogPage);
router.get("/system/login-logs", renderLoginLogPage);

router.get("/pages/:category/:page", (req, res) => {
  const { category, page } = req.params;
  const viewPath = path.join("pages", category, `${page}.ejs`);
  res.render(viewPath, { title: `${category} - ${page}` });
});

/* 가공생산관리 > 가공생산지시 */
import {
  renderPlanPage,
  registerMachiningPlans,
  cancelMachiningPlans,
  updatePriority,
  viewOrderSheetMulti,
} from "./controllers/production/productionPlanController.js";
router.get("/machining-plans", renderPlanPage);
router.post("/machining-plans/register", registerMachiningPlans);
router.post("/machining-plans/cancel", cancelMachiningPlans);
router.post("/machining-plans/update-priority", updatePriority);
router.get("/orders/sheet-print", viewOrderSheetMulti);

/* 생산관리 > 생산실적등록(다중) */
import {
  renderMultiplePerformancePage,
  renderHeatTreatmentMultiplePerformancePage,
  fetchMultiplePerformanceList,
  startMultipleWork,
  startHeatTreatmentMultipleWork,
  endMultipleWork,
  rollbackWork,
} from "./controllers/production/multipleProductionPerformanceController.js";

router.get("/multiple-performance", renderMultiplePerformancePage);
router.get("/multiple-performance/list", fetchMultiplePerformanceList);
router.post("/multiple-performance/start", startMultipleWork);
router.post("/multiple-performance/end", endMultipleWork);
router.post("/multiple-performance/rollback", rollbackWork);
router.get("/heat-treatment-performance", renderHeatTreatmentMultiplePerformancePage);
router.post("/heat-treatment-performance/start", startHeatTreatmentMultipleWork);
router.post("/heat-treatment-performance/end", endMultipleWork);
router.post("/heat-treatment-performance/rollback", rollbackWork);

// 가공생산지시 현황
import {
  renderMachiningPlanListPage,
  renderProductProcessStatusPage,
  renderProcessStatusPage,
  downloadProcessStatusExcel,
  getProductProcessStatusDetail,
  renderProcessSalesStatPage,
  renderFacilityLoadRatePage,
} from "./controllers/production/machiningPlanStatusController.js.js";
router.get("/machining-plans-list", renderMachiningPlanListPage);
router.get("/product-process-status", renderProductProcessStatusPage);
router.get(
    "/product-process-status/detail",
    getProductProcessStatusDetail
);
router.get("/process-status", renderProcessStatusPage); // 공정별진행현황
router.get( "/process-status/excel", downloadProcessStatusExcel); // 전체 데이터 엑셀 다운로드
router.get("/process-load-rate", renderProcessSalesStatPage); // 공정별생산매출통계
router.get("/facility-load-rate", renderFacilityLoadRatePage);

/* ────────────────────────────────
   📊 [조립] 생산관리 - 생산지시
──────────────────────────────── */
import {
  renderAssmPlanPage,
  registerAssmMachiningPlans,
  cancelAssmMachiningPlans,
  updateAssmPriority,
  viewAssmOrderSheetMulti,
} from "./controllers/assembly/assmProductionPlanController.js";
router.get("/assm-machining-plans", renderAssmPlanPage);
router.post("/assm-machining-plans/register", registerAssmMachiningPlans);
router.post("/assm-machining-plans/cancel", cancelAssmMachiningPlans);
router.post("/assm-machining-plans/update-priority", updateAssmPriority);
router.get("/assm-orders/sheet-print", viewAssmOrderSheetMulti);

/* [조립] 생산관리 - 생산실적등록(다중) */
import {
  renderAssmMultiplePerformancePage,
  searchAssmPerformanceByOrderId,
  startAssmMultipleWork,
  endAssmMultipleWork,
  rollbackAssmWork,
} from "./controllers/assembly/assmMultiplePerformanceController.js";
router.get("/assm-multiple-performance", renderAssmMultiplePerformancePage);
router.get("/assm-performance/search", searchAssmPerformanceByOrderId);
router.post("/assm-multiple-performance/start", startAssmMultipleWork);
router.post("/assm-multiple-performance/end", endAssmMultipleWork);
router.post("/assm-multiple-performance/rollback", rollbackAssmWork);

/* [조립] 생산관리 - 현황 페이지들 */
import {
  renderAssmMachiningPlanListPage,
  renderAssmProductProcessStatusPage,
  renderAssmProcessStatusPage,
  getAssmProductProcessStatusDetail,
  downloadAssmProcessStatusExcel,
  renderAssmProcessSalesStatPage,
} from "./controllers/assembly/assmMachiningPlanStatusController.js";
router.get("/assm-machining-plans-list", renderAssmMachiningPlanListPage);
router.get("/assm-product-process-status", renderAssmProductProcessStatusPage);
router.get("/assm-product-process-status/detail", getAssmProductProcessStatusDetail);
router.get("/assm-process-status", renderAssmProcessStatusPage);
router.get( "/assm-process-status/excel", downloadAssmProcessStatusExcel); // 전체 데이터 엑셀 다운로드
router.get("/assm-process-sales-stat", renderAssmProcessSalesStatPage);

/** 출하관리 */
import {
  registerShip,
  renderShipListPage,
  renderShipPage,
  closeShipments,
  renderShipClosedPage,
} from "./controllers/ship/shipController.js";

/** [조립] 출하관리 */
import {
  renderAssmShipPage,
  registerAssmShip,
  renderAssmShipListPage,
  closeAssmShipments,
  renderAssmShipClosedPage,
} from "./controllers/ship/assmShipController.js";

import { isLoggedIn } from "./middlewares/authMiddleware.js";

// [생산] 출하등록
router.get("/ships", renderShipPage);
router.post("/ships/register", registerShip);

// [생산] 출하현황
router.get("/ships/list", renderShipListPage);
router.post("/ships/close", closeShipments);

// [생산] 마감현황
router.get("/ships/closed", renderShipClosedPage);

// [조립] 출하등록
router.get("/assm-ships", renderAssmShipPage);
router.post("/assm-ships/register", registerAssmShip);

// [조립] 출하현황
router.get("/assm-ships/list", renderAssmShipListPage);
router.post("/assm-ships/close", closeAssmShipments);

// [조립] 마감현황
router.get("/assm-ships/closed", renderAssmShipClosedPage);

/* 현장단말기 > 생산실적등록 */
import {
  renderPerformancePage,
  searchByOrderId,
  searchByOrderIdAndRoutingSeq,
  startWork,
  pauseWork,
  resumeWork,
  registerDefect,
  endWork,
  getWorkPlanStatus,
} from "./controllers/production/productionPerformanceController.js";
router.get("/performance", renderPerformancePage);
router.get("/performance/search", searchByOrderId);
router.get("/performance/search-single", searchByOrderIdAndRoutingSeq);
router.post("/performance/start", startWork);
router.post("/performance/pause", pauseWork);
router.post("/performance/resume", resumeWork);
router.post("/performance/defect", registerDefect);
router.post("/performance/end", endWork);
router.get("/performance/work-plan-status", getWorkPlanStatus);

router.get("/sheet1", (req, res) => {
  res.render("pages/가공생산관리/시트1");
});

// 설비관리 > 설비수리이력
import {
  renderFacilityRepairPage,
  insertFacilityCheck,
} from "./controllers/facilityRepair/facilityRepairController.js";
router.get("/facility-repair", renderFacilityRepairPage);
router.post("/api/facility-checks", upload.single("file"), insertFacilityCheck);


// 설비관리 > 설비가동현황
import {
  renderFacilityreportPage,
  getFacilityDetail,
} from "./controllers/facilityRepair/facilityreportController.js";
router.get("/facility-report", renderFacilityreportPage); // 메인 조회
router.post("/facility/report/detail", getFacilityDetail); // 상세 현황


/* 현장단말기 > [조립] 생산실적등록 */
import {
  renderAssmPerformancePage,
  searchAssmByOrderId,
  searchAssmByOrderIdAndRoutingSeq,
  startAssmWork,
  pauseAssmWork,
  resumeAssmWork,
  registerAssmDefect,
  endAssmWork,
  getAssmWorkPlanStatus,
} from "./controllers/assembly/assmPerformanceController.js";
router.get("/assm-performance", renderAssmPerformancePage);
router.get("/assm-performance/search", searchAssmByOrderId);
router.get("/assm-performance/search-single", searchAssmByOrderIdAndRoutingSeq);
router.post("/assm-performance/start", startAssmWork);
router.post("/assm-performance/pause", pauseAssmWork);
router.post("/assm-performance/resume", resumeAssmWork);
router.post("/assm-performance/defect", registerAssmDefect);
router.post("/assm-performance/end", endAssmWork);
router.get("/assm-performance/work-plan-status", getAssmWorkPlanStatus);

// ==================== 생산관리 - 생산 일시정지 ====================
import { renderproductionPauseHistoryPage } from "./controllers/production/productionpauseHistoryController.js";
router.get("/production-pause-history", renderproductionPauseHistoryPage);

import {
    getPauseTypes,
    insertPauseType,
    togglePauseTypeActive,
    deletePauseType
} from "./controllers/production/productionPauseController.js";

router.get( "/pause/types", getPauseTypes );
router.post( "/pause/types/insert", insertPauseType );
router.post( "/pause/types/toggle", togglePauseTypeActive );
router.post( "/pause/types/delete", deletePauseType );

// ==================== 생산관리 - 조립 일시정지 ====================
import { renderassemblyPauseHistoryPage } from "./controllers/assembly/assemblypauseHistoryController.js";
router.get("/assembly-pause-history", renderassemblyPauseHistoryPage);

import {
    getAssmPauseTypes,
    insertAssmPauseType,
    toggleAssmPauseTypeActive,
    deleteAssmPauseType
} from "./controllers/assembly/assemblyPauseController.js";

router.get( "/assm/pause/types", getAssmPauseTypes );
router.post( "/assm/pause/types/insert", insertAssmPauseType );
router.post( "/assm/pause/types/toggle", toggleAssmPauseTypeActive );
router.post( "/assm/pause/types/delete", deleteAssmPauseType );


// ==================== 품질관리 - 생산 불량관리 ====================
import {
  renderDefectManagePage,
  getProductDefectList,
  getProductDefectHistory,
  updateDefectHistory,
  renderDefectStatusPage,
  getDefectTypeStats,
  getDefectTypes,
  insertDefectType,
  toggleDefectTypeActive,
  deleteDefectType,
} from "./controllers/quality/defectController.js";

// 생산 불량관리
router.get("/defect", renderDefectManagePage);
router.get("/defect/product-list", getProductDefectList);
router.get("/defect/history/:product_code", getProductDefectHistory);
router.post("/defect/update", updateDefectHistory);

// 생산 불량현황
router.get("/defect-status", renderDefectStatusPage);
router.get("/defect/stats", getDefectTypeStats);

// 생산 불량유형 관리
router.get("/defect/types", getDefectTypes);
router.post("/defect/types/insert", insertDefectType);
router.post("/defect/types/toggle", toggleDefectTypeActive);
router.post("/defect/types/delete", deleteDefectType);

/* 📄 품질관리 - 품질문서관리 */
import {
  getAllQualityDocuments,
  renderQualityDocumentInsert,
  insertQualityDocument,
  renderQualityDocumentUpdate,
  updateQualityDocument,
  batchDeleteQualityDocuments,
  downloadQualityDocument,
  viewQualityDocument,
} from "./controllers/quality/qualityDocument.js";

router.get("/quality-document", getAllQualityDocuments);
router.get("/quality-document/insert", renderQualityDocumentInsert);
router.post("/quality-document/insert", upload.single("file"), insertQualityDocument);
router.get("/quality-document/update/:id", renderQualityDocumentUpdate);
router.post("/quality-document/update/:id", upload.single("file"), updateQualityDocument);
router.post("/quality-document/batch-delete", batchDeleteQualityDocuments);
router.get("/quality-document/download/:id", downloadQualityDocument);
router.get("/quality-document/view/:id", viewQualityDocument);

// ==================== 품질관리 - 조립 불량관리 ====================
import {
  renderAssmDefectManagePage,
  getAssmProductDefectList,
  getAssmProductDefectHistory,
  updateAssmDefectHistory,
  renderAssmDefectStatusPage,
  getAssmDefectTypeStats,
  getAssmDefectTypes,
  insertAssmDefectType,
  toggleAssmDefectTypeActive,
  deleteAssmDefectType,
} from "./controllers/quality/assmDefectController.js";

// 조립 불량관리
router.get("/assm-defect", renderAssmDefectManagePage);
router.get("/assm-defect/product-list", getAssmProductDefectList);
router.get("/assm-defect/history/:product_code", getAssmProductDefectHistory);
router.post("/assm-defect/update", updateAssmDefectHistory);

// 조립 불량현황
router.get("/assm-defect-status", renderAssmDefectStatusPage);
router.get("/assm-defect/stats", getAssmDefectTypeStats);

// 조립 불량유형 관리
router.get("/assm-defect/types", getAssmDefectTypes);
router.post("/assm-defect/types/insert", insertAssmDefectType);
router.post("/assm-defect/types/toggle", toggleAssmDefectTypeActive);
router.post("/assm-defect/types/delete", deleteAssmDefectType);

/* 외주실적등록 */
import {
  renderOutsourcingPage,
  fetchOutsourcingList,
  registerOutsourceSend,
  registerOutsourceReceive,
  renderOutsourcingStatusPage,
  fetchOutsourcingStatusList,
} from "./controllers/production/outsourcingController.js";

router.get("/outsourcing", renderOutsourcingPage);
router.get("/outsourcing/list", fetchOutsourcingList);
router.post("/outsourcing/send", registerOutsourceSend);
router.post("/outsourcing/receive", registerOutsourceReceive);

/* 외주실적현황 */
router.get("/outsourcing-status", renderOutsourcingStatusPage);
router.get("/outsourcing-status/list", fetchOutsourcingStatusList);

/* 조립 외주실적등록 */
import {
  renderAssmOutsourcingPage,
  fetchAssmOutsourcingList,
  registerAssmOutsourceSend,
  registerAssmOutsourceReceive,
  renderAssmOutsourcingStatusPage,
  fetchAssmOutsourcingStatusList,
} from "./controllers/assembly/assmOutsourcingController.js";

router.get("/assm-outsourcing", renderAssmOutsourcingPage);
router.get("/assm-outsourcing/list", fetchAssmOutsourcingList);
router.post("/assm-outsourcing/send", registerAssmOutsourceSend);
router.post("/assm-outsourcing/receive", registerAssmOutsourceReceive);

/* 조립 외주실적현황 */
router.get("/assm-outsourcing-status", renderAssmOutsourcingStatusPage);
router.get("/assm-outsourcing-status/list", fetchAssmOutsourcingStatusList);

router.get("/worker-performance", (req, res) => {
  res.render("pages/영업관리/작업자별실적집계");
});

router.get("/facility-report", (req, res) => {
  res.render("pages/설비관리/설비가동현황");
});

/* 고객별 매출 집계 레포트 */ 
import { 
  renderCustomerSalesReportPage , 
} from 
"./controllers/kpi/customerReportController.js"; 
router.get("/customer-summary", renderCustomerSalesReportPage );

/* 외주별 매입 집계 레포트 */
import {
  renderOutsourceSummaryPage
} from
"./controllers/kpi/outsourceReportController.js"
router.get("/outsource-summary", renderOutsourceSummaryPage)

/* KPI 설비가동률 */
import { 
  renderFacilityKpiPage,
  getFacilityKpiData
} from "./controllers/kpi/facilityKpiController.js";
router.get("/oee-utilization", renderFacilityKpiPage);
router.post("/kpi/facility/utilization", getFacilityKpiData);


router.get("/production-lead-time", (req, res) => {
  res.render("pages/KPI/제조리드타임");
});



/* 현황판 */
router.get("/dashboard/production", (req, res) => {
  res.render("pages/현황판/생산종합현황");
});
router.get("/dashboard/facility", (req, res) => {
  res.render("pages/현황판/설비현황");
});
router.get("/dashboard/shipping", (req, res) => {
  res.render("pages/현황판/출하현황");
});
router.get("/dashboard/quality", (req, res) => {
  res.render("pages/현황판/품질현황");
});



export default router;
