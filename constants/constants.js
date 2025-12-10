export const TABLE = {
  TB_BOM_INFO: "tb_bom_info",
  TB_BOM_REV_INFO: "tb_bom_rev_info",

  TB_PRODUCT_INFO: "tb_product_info",

  TB_MATERIAL_INFO: "tb_material_info",

  TB_ROUTING_INFO: "tb_routing_info",

  TB_PROCESS_INFO: "tb_process_info",

  TB_FACILITY_INFO: "tb_facility_info",

  TB_KAI_PRODUCT_INFO: "tb_kai_product_info",

  TB_CUSTOMER_INFO: "tb_customer_info",

  TB_MAIN: "tb_main",
  TB_MIAN_HISTORY: "tb_main_history",

  TB_USER_INFO: "tb_user_info",

  TB_ERROR_LOGS: "tb_error_logs",

  TB_PRODUCTION_INFO: "tb_production_info", // 생산 지시 테이블

  TB_SHIPMENT_INFO: "tb_shipment_info", // 출하 정보 테이블

  TB_USER_HISTORY: "tb_user_history", // 로그인 로그 테이블
};

export const STATE = {
  일반수주_등록: 100,
  일반수주_수정: 110,
  생산지시_등록: 200,
  첫공정작업시작: 210, // 다음공정 갈때마다 10씩 증가. 예)5번째 공정 시작시 250 / 최대 29번의 공정까지 가능하도록.
  마지막공정작업완료: 500,
  생산_강제실적처리: 510, // 생산실적등록(다중) 에서 생산강제실적처리
  출하_강제실적처리: 520,
  출하_등록: 600,
  출하_마감: 800,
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
