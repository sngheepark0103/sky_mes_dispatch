import { STATE, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/**
 * 가공생산지시현황 조회 페이지
 */
export const renderMachiningPlanListPage = async (req, res) => {
  let queryText = "";

  try {
    const {
      filter_type,      // product_code | order_no | product_name | customer_name
      filter_keyword,   // 검색어
      date_type,        // order | delivery
      date_from,
      date_to,
      status            // wait | run | done
    } = req.query;

    /* ------------------------------------------------------
     📌 기본 쿼리
    ------------------------------------------------------ */
    let query = `
      SELECT 
        t1.*,
        t2.production_order_date,
        t2.priority,
        t2.priority_reason
      FROM ${TABLE.TB_MAIN} AS t1
      LEFT JOIN ${TABLE.TB_PRODUCTION_INFO} AS t2
        ON t1.main_id = t2.main_id
      WHERE t1.deleted_at IS NULL
        AND t1.state >= ${STATE.일반수주_등록}
        AND t1.state <= ${STATE.생산지시_완료}
    `;

    const params = [];

    /* ------------------------------------------------------
     📌 검색유형 + 검색어 (통합 필터)
    ------------------------------------------------------ */
    if (filter_type && filter_keyword?.trim()) {
      const keyword = `%${filter_keyword.trim()}%`;

      switch (filter_type) {
        case "product_code":   // Part No
          query += " AND t1.product_code LIKE ?";
          params.push(keyword);
          break;

        case "order_no":
          query += " AND t1.order_no LIKE ?";
          params.push(keyword);
          break;

        case "product_name":
          query += " AND t1.product_name LIKE ?";
          params.push(keyword);
          break;

        case "customer_name":
          query += " AND t1.customer_name LIKE ?";
          params.push(keyword);
          break;
      }
    }

    /* ------------------------------------------------------
     📌 날짜 조건
    ------------------------------------------------------ */
    if (date_type && date_from && date_to) {
      if (date_type === "order") {
        query += ` AND DATE(t2.production_order_date) BETWEEN ? AND ?`;
      } else if (date_type === "delivery") {
        query += ` AND DATE(t1.delivery_date) BETWEEN ? AND ?`;
      }
      params.push(date_from, date_to);
    }

    /* ------------------------------------------------------
     📌 상태 필터링
    ------------------------------------------------------ */
    if (status) {
      if (status === "wait") {
        query += ` AND t1.state = ${STATE.일반수주_등록}`;
      } else if (status === "run") {
        query += ` AND t1.state >= ${STATE.생산지시_등록} AND t1.state < ${STATE.생산지시_완료}`;
      } else if (status === "done") {
        query += ` AND t1.state = ${STATE.생산지시_완료}`;
      }
    }

    query += " ORDER BY t1.main_id DESC";

    queryText = `${query} || params :: ${params.join(", ")}`;

    const [rows] = await pool.query(query, params);

    /* ------------------------------------------------------
     📌 렌더링
    ------------------------------------------------------ */
    res.render("pages/가공생산관리/가공생산지시현황", {
      title: "가공생산관리 - 생산지시현황",
      items: rows,
      filters: {
        filter_type,
        filter_keyword,
        date_type,
        date_from,
        date_to,
        status
      },
      state_map: STATE,
    });

  } catch (err) {
    await logError({
      message: "가공생산지시현황 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });

    res.status(500).send(`
      <script>
        alert('조회 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};
