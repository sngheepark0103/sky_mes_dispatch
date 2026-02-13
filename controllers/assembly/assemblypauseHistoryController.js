import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/**
 * 조립 / 조립 일시정지 이력 조회 페이지
 * - work_type: 조립 | 조립
 * - Order No 다중검색 + 검색유형 콤보박스 지원
 */
export const renderassemblyPauseHistoryPage = async (req, res) => {
  const { work_type = "ASSEMBLY", order_no_list, filter_type, filter_keyword, pause_type_code } = req.query;

  try {
    /* ------------------------------------------------------
       📌 일시정지 유형 버튼 데이터
    ------------------------------------------------------ */
    const [pause_types_rows] = await db_query(
      `
      SELECT pause_type_code, pause_type_name
      FROM ${TABLE.TB_ASSM_PAUSE_TYPE}
      WHERE is_active = 1
      ORDER BY id ASC
      `,
      []
    );

    /* ------------------------------------------------------
       📌 기본 쿼리 - 관련 테이블 JOIN
    ------------------------------------------------------ */
    let query = `
      SELECT
        ph.pause_id,
        ph.work_type,
        ph.order_no,
        ph.product_code,
        COALESCE(p.product_name, ph.product_name) AS product_name,
        ph.process_code,
        COALESCE(pr.process_name, ph.process_name) AS process_name,
        DATE_FORMAT(ph.pause_start_dt, '%Y-%m-%d %H:%i') AS pause_start_dt,
        DATE_FORMAT(ph.pause_end_dt, '%Y-%m-%d %H:%i')   AS pause_end_dt,
        CASE
          WHEN ph.pause_minutes IS NOT NULL THEN CONCAT(ph.pause_minutes, '분')
          ELSE NULL
        END AS pause_minutes,
        ph.pause_reason,
        ph.worker_1,
        ph.worker_2,
        ph.worker_3,
        u1.user_name AS worker_1_name,
        u2.user_name AS worker_2_name,
        u3.user_name AS worker_3_name,
        o.qty AS order_qty,
        DATE_FORMAT(o.closing_dt, '%Y-%m-%d') AS closing_dt
      FROM ${TABLE.TB_PAUSE_HISTORY} ph
      LEFT JOIN ${TABLE.TB_ASSM_ORDER} o ON ph.order_no COLLATE utf8mb4_general_ci = o.id COLLATE utf8mb4_general_ci
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON ph.product_code COLLATE utf8mb4_general_ci = p.product_code COLLATE utf8mb4_general_ci
      LEFT JOIN ${TABLE.TB_ASSM_PROCESS} pr ON ph.process_code COLLATE utf8mb4_general_ci = pr.process_code COLLATE utf8mb4_general_ci
      LEFT JOIN ${TABLE.TB_USER_INFO} u1 ON ph.worker_1 COLLATE utf8mb4_general_ci = u1.user_id COLLATE utf8mb4_general_ci
      LEFT JOIN ${TABLE.TB_USER_INFO} u2 ON ph.worker_2 COLLATE utf8mb4_general_ci = u2.user_id COLLATE utf8mb4_general_ci
      LEFT JOIN ${TABLE.TB_USER_INFO} u3 ON ph.worker_3 COLLATE utf8mb4_general_ci = u3.user_id COLLATE utf8mb4_general_ci
      WHERE ph.work_type = ?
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
        query += ` AND ph.order_no IN (${orderNos.map(() => "?").join(", ")})`;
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
          query += ` AND ph.order_no LIKE ?`;
          params.push(keyword);
          break;

        case "product_code":
          query += ` AND ph.product_code LIKE ?`;
          params.push(keyword);
          break;

        case "product_name":
          query += ` AND (ph.product_name LIKE ? OR p.product_name LIKE ?)`;
          params.push(keyword, keyword);
          break;

        case "process":
          query += ` AND (ph.process_code LIKE ? OR ph.process_name LIKE ? OR pr.process_name LIKE ?)`;
          params.push(keyword, keyword, keyword);
          break;

        case "worker":
          query += `
            AND (
              ph.worker_1 LIKE ?
              OR ph.worker_2 LIKE ?
              OR ph.worker_3 LIKE ?
              OR u1.user_name LIKE ?
              OR u2.user_name LIKE ?
              OR u3.user_name LIKE ?
            )
          `;
          params.push(keyword, keyword, keyword, keyword, keyword, keyword);
          break;
      }
    }

    // 일시정지 유형 필터: code -> name 매핑 후 pause_reason로 필터
    if (pause_type_code && String(pause_type_code ).trim()) {
            const pause_type_code_str = String(pause_type_code).trim();

            const [pause_type_name_rows] = await db_query(
                `
                SELECT pause_type_name
                FROM ${TABLE.TB_ASSM_PAUSE_TYPE}
                WHERE pause_type_code = ?
                  AND is_active = 1
                LIMIT 1
                `,
                [pause_type_code_str]
            );

            const pause_type_name =
                (pause_type_name_rows && pause_type_name_rows[0] && pause_type_name_rows[0].pause_type_name)
                    ? String(pause_type_name_rows[0].pause_type_name).trim()
                    : "";

            if ( pause_type_name ) {
                query += ` AND TRIM( ph.pause_reason ) = ?`;
                params.push( pause_type_name );
            } else {
                return res.render("pages/조립생산관리/조립일시정지현황", {
                    title: "조립생산관리 - 조립 일시정지 현황",
                    items: [],
                    pause_types: pause_types_rows,
                    filters: {
                        work_type,
                        order_no_list,
                        filter_type,
                        filter_keyword,
                        pause_type_code,
                    },
                } );
            }
    }

    query += ` ORDER BY ph.pause_start_dt DESC, ph.pause_id DESC`;

    /* ------------------------------------------------------
       📌 실행
    ------------------------------------------------------ */
    const [rows] = await db_query(query, params);

    /* ------------------------------------------------------
       📌 렌더링
    ------------------------------------------------------ */
    return res.render("pages/조립생산관리/조립일시정지현황", {
      title: "조립생산관리 - 조립 일시정지 현황",
      items: rows,
      pause_types: pause_types_rows,
      filters: {
        work_type,
        order_no_list,
        filter_type,
        filter_keyword,
        pause_type_code,
      },
    });
  } catch (err) {
    /* ------------------------------------------------------
       ❌ 에러 로그
    ------------------------------------------------------ */
    console.error("❌ 조립/조립 일시정지 조회 오류", {
      page: "renderassemblyPauseHistoryPage",
      params: req.query,
      error: err,
    });

    return res.status(500).send("일시정지 이력 조회 중 오류가 발생했습니다.");
  }
};
