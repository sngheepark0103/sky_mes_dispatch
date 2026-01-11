export const TABLE = {
  TB_ORDER: "tb_order", // 수주 정보
  TB_ORDER_STATE_HISTORY: "tb_order_state_history", // 수주 상태 변경 이력
  TB_ORDER_PRODUCTION_PERFORMANCE: "tb_order_production_performance", // 수주-라우팅 이력 테이블
  TB_ORDER_DEFECT_HISTORY: "tb_order_defect_history", // 수주 불량 이력 테이블

  TB_PRODUCT: "tb_product", // 제품 정보
  TB_MATERIAL: "tb_material", // 자재 정보
  TB_PROCESS: "tb_process", // 공정 정보
  TB_CUSTOMER_INFO: "tb_customer_info", // 거래처 정보
  TB_FACILITY: "tb_facility", // 설비 정보
  TB_FACILITY_DAILY_CAPACITY: "tb_facility_daily_capacity", // 설비 일자별 가동시간
  TB_WORK_CENTER: "tb_work_center", // 작업장 정보
  TB_WAREHOUSE: "tb_warehouse", // 창고 정보

  TB_BOM: "tb_bom", // BOM 정보
  TB_BOM_MATERIAL: "tb_bom_material", // BOM 자재 목록 정보

  TB_PRODUCT_ROUTING: "tb_product_routing", // 라우팅 정보 (제품-공정 연계)

  TB_SHIPMENT_INFO: "tb_shipment_info", // 출하 정보

  TB_USER_INFO: "tb_user_info", // 유저 정보
  TB_USER_HISTORY: "tb_user_history", // 유저 로그인 이력

  TB_ERROR_LOGS: "tb_error_logs", // 에러 로그

  TB_DOCUMENT: "tb_document", // 문서 정보
  TB_PROCESS_DOCUMENT: "tb_process_document", // 공정-문서 연계 테이블

  TB_PRODUCT_STOCK: "tb_product_stock", // 제품 재고
  TB_PRODUCT_STOCK_OUT_HISTORY: "tb_product_stock_out_history", // 제품 재고 출고 이력
};

export const STATE = {
  일반수주_등록: 100,
  생산_지시등록: 200,
  생산_공정시작: 210,
  생산_공정완료: 250,
  // 생산_강제공정완료: 255, // PERFORMANCE_STATE 로
  출하_등록: 300,
  출하_강제실적처리: 370,
  출하_마감_등록: 400,
  삭제: 900, // 200미만 일때만 삭제 가능.
};

export const PERFORMANCE_STATE = {
  작업_대기: 10,
  작업_시작: 20,
  작업_일시정지: 50,
  작업_완료: 90,
  작업_강제완료: 92,
};

export const ACTION = {
  로그인: "login",
  로그인_비밀번호_오류: "login_error-password",
  로그아웃: "logout",
};

export const ACTION_NAME = {
  [ACTION.로그인]: "로그인",
  [ACTION.로그인_비밀번호_오류]: "로그인 비밀번호 오류",
  [ACTION.로그아웃]: "로그아웃",
};
