import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/**
 * 생산 / 조립 일시정지 이력 조회 페이지
 * - work_type: 생산 | 조립
 * - Order No 다중검색 + 검색유형 콤보박스 지원
 */
export const renderproductionPauseHistoryPage = async (req, res) => {
  const {
    work_type = "생산",
    order_no_list,
    filter_type,
    filter_keyword
  } = req.query;

  try {
    /* ------------------------------------------------------
       📌 기본 쿼리
    ------------------------------------------------------ */
    let query = `
      SELECT
        pause_id,
        work_type,
        order_no,
        product_code,
        product_name,
        process_code,
        process_name,
        DATE_FORMAT(pause_start_dt, '%Y-%m-%d %H:%i') AS pause_start_dt,
        DATE_FORMAT(pause_end_dt, '%Y-%m-%d %H:%i')   AS pause_end_dt,
        CONCAT(pause_minutes, '분')                   AS pause_minutes,
        pause_reason,
        worker_1,
        worker_2,
        worker_3
      FROM ${TABLE.TB_PAUSE_HISTORY}
      WHERE work_type = ?
    `;
    const params = [work_type];

    /* ------------------------------------------------------
       📌 Order No 다중검색 (IN 조건)
    ------------------------------------------------------ */
    if (order_no_list?.trim()) {
      const cleaned = order_no_list.replace(/\s+/g, "");
      const orderNos = [];

      for (let i = 0; i < cleaned.length; i += 9) {
        const chunk = cleaned.substring(i, i + 9);
        if (chunk.length === 9) {
          orderNos.push(chunk);
        }
      }

      if (orderNos.length > 0) {
        query += ` AND order_no IN (${orderNos.map(() => "?").join(", ")})`;
        params.push(...orderNos);
      }
    }

    /* ------------------------------------------------------
       📌 검색유형 + 검색어
    ------------------------------------------------------ */
    if (filter_type && filter_keyword?.trim()) {
      const keyword = `%${filter_keyword.trim()}%`;

      switch (filter_type) {
        case "order_no":
          query += ` AND order_no LIKE ?`;
          params.push(keyword);
          break;

        case "product_code":
          query += ` AND product_code LIKE ?`;
          params.push(keyword);
          break;

        case "product_name":
          query += ` AND product_name LIKE ?`;
          params.push(keyword);
          break;

        case "process":
          query += ` AND (process_code LIKE ? OR process_name LIKE ?)`;
          params.push(keyword, keyword);
          break;

        case "worker":
          query += `
            AND (
              worker_1 LIKE ?
              OR worker_2 LIKE ?
              OR worker_3 LIKE ?
            )
          `;
          params.push(keyword, keyword, keyword);
          break;
      }
    }

    query += ` ORDER BY pause_start_dt DESC, pause_id DESC`;

    /* ------------------------------------------------------
       📌 실행
    ------------------------------------------------------ */
    const [rows] = await db_query(query, params);

    /* ------------------------------------------------------
       📌 렌더링
    ------------------------------------------------------ */
    return res.render("pages/가공생산관리/생산일시정지현황", {
      title: "가공생산관리 - 생산 일시정지 현황",
      items: rows,
      filters: {
        work_type,
        order_no_list,
        filter_type,
        filter_keyword
      }
    });

  } catch (err) {
    /* ------------------------------------------------------
       ❌ 에러 로그
    ------------------------------------------------------ */
    console.error("❌ 생산/조립 일시정지 조회 오류", {
      page: "renderproductionPauseHistoryPage",
      params: req.query,
      error: err
    });

    return res.status(500).render("error/error", {
      message: "일시정지 이력 조회 중 오류가 발생했습니다.",
      error: err
    });
  }
};
