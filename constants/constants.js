export const TABLE = {
  TB_ORDER: "tb_order", // 수주 정보
  TB_ORDER_STATE_HISTORY: "tb_order_state_history", // 수주 상태 변경 이력

  TB_PRODUCT: "tb_product", // 제품 정보
  TB_MATERIAL: "tb_material", // 자재 정보
  TB_PROCESS: "tb_process", // 공정 정보
  TB_CUSTOMER_INFO: "tb_customer_info", // 거래처 정보
  TB_FACILITY: "tb_facility", // 설비 정보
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
};

export const STATE = {
  일반수주_등록: 100,
  // 생산지시_등록: 200,
  // 첫공정작업시작: 210, // 다음공정 갈때마다 10씩 증가. 예)5번째 공정 시작시 250 / 최대 29번의 공정까지 가능하도록.
  // 마지막공정작업완료: 500,
  // 생산_강제실적처리: 510, // 생산실적등록(다중) 에서 생산강제실적처리
  // 출하_강제실적처리: 520,
  // 출하_등록: 600,
  // 출하_마감: 800,
  삭제: 900, // 200미만 일때만 삭제 가능.
};

/*
export const STATE = {
  일반수주_등록: 100,
  일반수주_수정: 110,
  생산지시_등록: 200,
  생산지시_완료: 280,
  출하_등록: 400,
  출하_강제실적처리: 401,
  출하_마감: 410,
  삭제: 900,
};
*/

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
