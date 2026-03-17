export const TABLE = {
  TB_ORDER: "tb_order", // 수주 정보
  TB_ORDER_STATE_HISTORY: "tb_order_state_history", // 수주 상태 변경 이력
  TB_ORDER_PRODUCTION_PERFORMANCE: "tb_order_production_performance", // 수주-라우팅 이력 테이블
  TB_ORDER_DEFECT_HISTORY: "tb_order_defect_history", // 수주 불량 이력 테이블
  TB_DEFECT_TYPE: "tb_defect_type", // 불량 유형 (가공/생산용)

  TB_PRODUCT: "tb_product", // 제품 정보

  TB_MATERIAL: "tb_material", // 자재 정보
  TB_MATERIAL_IN_OUT_HISTORY: "tb_material_in_out_history", // 자재 입출고 이력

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
  
  TB_DRAWINGS: "tb_drawings", // 도면 정보
  TB_PRODUCT_DRAWING: "tb_product_drawing", // 제품-도면 연계 테이블

  TB_PRODUCT_STOCK: "tb_product_stock", // 제품 재고
  TB_PRODUCT_STOCK_OUT_HISTORY: "tb_product_stock_out_history", // 제품 재고 출고 이력

  TB_PAUSE_HISTORY: "tb_pause_history", // 일시정지 현황
  TB_PAUSE_TYPE: "tb_pause_type", // 일시정지 유형

  TB_NOTICE: "tb_notice", // 공지사항 정보
  TB_MAIN_VIEWS: "tb_main_views", // 메인뷰 관리

  TB_ESTIMATE_ORDER: "tb_estimate_order", // 예상 수주
  
  // 조립(Assembly) 테이블
  TB_ASSM_ORDER: "tb_assm_order", // 조립 수주 정보
  TB_ASSM_ORDER_STATE_HISTORY: "tb_assm_order_state_history", // 조립 수주 상태 변경 이력
  TB_ASSM_ORDER_PRODUCTION_PERFORMANCE: "tb_assm_order_production_performance", // 조립 수주 생산 실적
  TB_ASSM_ORDER_DEFECT_HISTORY: "tb_assm_order_defect_history", // 조립 수주 불량 이력
  TB_ASSM_DEFECT_TYPE: "tb_assm_defect_type", // 불량 유형 (조립용)
  TB_ASSM_PRODUCT: "tb_assm_product", // 조립 제품 정보
  TB_ASSM_PROCESS: "tb_assm_process", // 조립 공정 정보
  TB_ASSM_BOM: "tb_assm_bom", // 조립 BOM 정보
  TB_ASSM_BOM_MATERIAL: "tb_assm_bom_material", // 조립 BOM 자재 목록 정보
  TB_ASSM_PROCESS_DOCUMENT: "tb_assm_process_document", // 조립 공정-문서 연계 테이블
  TB_ASSM_PRODUCT_ROUTING: "tb_assm_product_routing", // 조립 라우팅 정보 (제품-공정 연계)
  TB_ASSM_PRODUCT_DRAWING: "tb_assm_product_drawing", // 조립 제품-도면 연계 테이블
  TB_ASSM_PRODUCT_STOCK: "tb_assm_product_stock", // 조립 제품 재고
  TB_ASSM_PRODUCT_STOCK_OUT_HISTORY: "tb_assm_product_stock_out_history", // 조립 제품 재고 출고 이력
  TB_FACILITY_REPAIR_CHECK: "tb_facility_repair_check", // 설비수리점검이력
  TB_ASSM_PAUSE_TYPE: "tb_assm_pause_type", // 조립 일시정지 유형

  
  TB_QUALITY_DOCUMENT: "tb_quality_document", // 품질문서관리 테이블
  TB_TOOL: "tb_tool", // 치공구 정보
  TB_HOLIDAY: "tb_holiday", // 공휴일 관리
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
  작업_대기_외주: 11,
  작업_시작: 20,
  작업_시작_외주반출: 21,
  작업_일시정지: 50,
  작업_완료: 90,
  작업_완료_외주반입: 91,
  작업_강제완료: 92,
};

export const ASSEMBLY_BOM_MATERIAL_TYPE = {
  제품재고: "product", // 생산 완료 제품
  자재: "material", // 자재
};

export const CUSTOMER_TYPE = {
  매출: "매출",
  매입: "매입",
  외주: "외주",
};

export const MATERIAL_TYPE = {
  원자재: "원자재",
  부자재: "부자재",
  하드웨어: "하드웨어",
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
