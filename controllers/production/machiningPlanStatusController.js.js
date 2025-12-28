import { STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/**
 * 가공생산지시현황 조회 페이지
 * - STATE: 생산_지시등록(200) ~ 출하_등록(300) 미만
 */
export const renderMachiningPlanListPage = async (req, res) => {
  const { filter_type, filter_keyword, date_type, date_from, date_to, status } = req.query;

  /* ------------------------------------------------------
     📌 기본 쿼리: tb_order + tb_product + tb_customer_info 조인
     - 생산_지시등록(200) ~ 출하_등록(300) 미만만 조회
    ------------------------------------------------------ */
  let query = `
      SELECT
        o.id AS order_no,
        o.product_code,
        p.product_name,
        o.qty,
        DATE_FORMAT(o.instruction_dt, '%Y-%m-%d') AS production_order_date,
        DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS delivery_date,
        o.order_state_code AS state,
        o.urgency AS priority,
        o.urgency_reason AS priority_reason,
        c.customer_name
      FROM ${TABLE.TB_ORDER} AS o
      LEFT JOIN ${TABLE.TB_PRODUCT} AS p
        ON o.product_code = p.product_code
      LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} AS c
        ON o.customer_code = c.customer_code
      WHERE o.order_state_code >= ${STATE.생산_지시등록}
        AND o.order_state_code < ${STATE.출하_등록}
    `;
  const params = [];

  /* ------------------------------------------------------
     📌 검색유형 필터
    ------------------------------------------------------ */
  if (filter_type && filter_keyword?.trim()) {
    const keyword = `%${filter_keyword.trim()}%`;

    switch (filter_type) {
      case "product_code":
        query += " AND o.product_code LIKE ?";
        params.push(keyword);
        break;

      case "order_no":
        query += " AND o.id LIKE ?";
        params.push(keyword);
        break;

      case "product_name":
        query += " AND p.product_name LIKE ?";
        params.push(keyword);
        break;

      case "customer_name":
        query += " AND c.customer_name LIKE ?";
        params.push(keyword);
        break;
    }
  }

  /* ------------------------------------------------------
     📌 날짜 필터
    ------------------------------------------------------ */
  if (date_type && date_from && date_to) {
    if (date_type === "order") {
      query += ` AND DATE(o.instruction_dt) BETWEEN ? AND ?`;
    } else if (date_type === "delivery") {
      query += ` AND DATE(o.closing_dt) BETWEEN ? AND ?`;
    }
    params.push(date_from, date_to);
  }

  /* ------------------------------------------------------
     📌 상태 필터
     - wait: 생산_지시등록(200)
     - run: 생산_공정시작(210) ~ 생산_공정완료(250) 미만
     - done: 생산_공정완료(250)
    ------------------------------------------------------ */
  if (status) {
    if (status === "wait") {
      query += ` AND o.order_state_code = ${STATE.생산_지시등록}`;
    } else if (status === "run") {
      query += ` AND o.order_state_code >= ${STATE.생산_공정시작} AND o.order_state_code < ${STATE.생산_공정완료}`;
    } else if (status === "done") {
      query += ` AND o.order_state_code = ${STATE.생산_공정완료}`;
    }
  }

  query += " ORDER BY o.instruction_dt DESC, o.id DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/가공생산관리/가공생산지시현황", {
    title: "가공생산관리 - 생산지시현황",
    items: rows,
    filters: { filter_type, filter_keyword, date_type, date_from, date_to, status },
    state_map: STATE,
  });
};
