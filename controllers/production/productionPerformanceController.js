import { STATE, TABLE, PERFORMANCE_STATE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { insertMainHistory } from "../../utils/mainHisotry.js";

/* ==========================================================
   📌 다중 생산실적등록 페이지 렌더링
========================================================== */
export const renderMultiplePerformancePage = async (req, res) => {
  try {
    const rows = [];
    //     const [rows] = await pool.query(`
    //   SELECT
    //     p.prod_id,
    //     p.main_id,
    //     m.product_code,
    //     m.order_no,
    //     m.qty,
    //     m.state,
    //     p.priority,
    //     p.priority_reason,
    //     p.production_order_date,
    //     p.created_at,
    //     m.delivery_date
    //   FROM tb_production_info p
    //   JOIN tb_main m ON p.main_id = m.main_id
    //   WHERE m.state >= 200ㅅ
    //     AND m.state < 600
    //   ORDER BY p.prod_id DESC
    // `);

    res.render("pages/가공생산관리/생산실적등록(다중)", {
      title: "생산관리 - 생산실적등록",
      items: rows,
      STATE,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

/* ==========================================================
   📌 리스트 조회 API (검색 필터)
========================================================== */
export const fetchMultiplePerformanceList = async (req, res) => {
  try {
    const { filter_type, filter_keyword, status, date_type, date_from, date_to } = req.query;

    let where = "WHERE 1=1";
    const params = [];

    /* 검색유형 */
    if (filter_keyword && filter_keyword.trim()) {
      if (filter_type === "part_no") {
        where += " AND m.product_code LIKE ?";
      } else if (filter_type === "order_no") {
        where += " AND m.order_no LIKE ?";
      }
      // product_name은 컬럼 자체가 없으므로 제거
      params.push(`%${filter_keyword}%`);
    }

    /* 상태 필터 */
    if (status) {
      if (status === "waiting") {
        where += " AND m.state < ?";
        params.push(STATE.첫공정작업시작);
      } else if (status === "run") {
        where += " AND m.state >= ? AND m.state < ?";
        params.push(STATE.첫공정작업시작, STATE.마지막공정작업완료);
      } else if (status === "done") {
        where += " AND m.state >= ?";
        params.push(STATE.마지막공정작업완료);
      }
    }

    /* 날짜 필터 */
    if (date_type === "start") {
      if (date_from) {
        where += " AND p.production_order_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND p.production_order_date <= ?";
        params.push(date_to);
      }
    } else if (date_type === "end") {
      if (date_from) {
        where += " AND m.delivery_date >= ?";
        params.push(date_from);
      }
      if (date_to) {
        where += " AND m.delivery_date <= ?";
        params.push(date_to);
      }
    }

    const sql = `
      SELECT 
        p.prod_id,
        p.main_id,
        m.product_code,
        m.order_no,
        m.qty,
        m.state,
        p.priority,
        p.priority_reason,
        p.production_order_date,
        p.created_at,
        m.delivery_date
      FROM tb_production_info p
      JOIN tb_main m ON p.main_id = m.main_id
      ${where}
       AND m.state >= 200 
       AND m.state < 600
      ORDER BY p.prod_id DESC
    `;

    const [rows] = await pool.query(sql, params);

    res.json({ success: true, items: rows });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "조회 중 오류 발생" });
  }
};

/* ==========================================================
   📌 다중 작업완료 → state = 510
========================================================== */
export const completeMultiplePerformances = async (req, res) => {
  try {
    const { main_ids } = req.body;

    if (!Array.isArray(main_ids) || main_ids.length === 0) {
      return res.json({ success: false, message: "선택된 항목이 없습니다." });
    }

    const sqlMain = `
      UPDATE tb_main
      SET state = ?
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlMain, [STATE.생산_강제실적처리, ...main_ids]);

    const sqlProd = `
      UPDATE tb_production_info
      SET created_at = NOW()
      WHERE main_id IN (${main_ids.map(() => "?").join(",")})
    `;
    await pool.query(sqlProd, [...main_ids]);

    for (const id of main_ids) {
      await insertMainHistory(id, STATE.생산_강제실적처리);
    }

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "강제실적처리 중 오류 발생" });
  }
};

export const renderPerformancePage = async (req, res) => {
  try {
    // 사용자 목록 조회
    const [users] = await db_query(`SELECT user_id, user_name FROM ${TABLE.TB_USER_INFO}`);

    res.render("pages/현장단말기/생산실적등록", {
      title: "현장단말기 - 생산실적등록",
      users,
      STATE,
      PERFORMANCE_STATE,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("페이지 로딩 오류");
  }
};

/* ==========================================================
   📌 QR코드 검색 API - 수주 및 라우팅 정보 조회
========================================================== */
export const searchByQrCode = async (req, res) => {
  try {
    const { qr_code } = req.query;

    if (!qr_code || !qr_code.trim()) {
      return res.json({ success: false, message: "QR코드를 입력해주세요." });
    }

    // QR코드에서 order_id 추출 (order_id-XXX 형식인 경우 하이픈 앞만 사용)
    const orderId = qr_code.trim().split("-").slice(0, -1).join("-") || qr_code.trim();

    // order_id가 숫자로만 이루어진 경우 (L3000000001 또는 202500001 형식)
    // 하이픈이 없으면 전체가 order_id
    const finalOrderId = qr_code.includes("-")
      ? qr_code.split("-").slice(0, -1).join("-") || qr_code.split("-")[0]
      : qr_code.trim();

    // tb_order 테이블에서 유효성 검증
    const [orders] = await db_query(
      `SELECT o.*, p.product_name 
       FROM ${TABLE.TB_ORDER} o
       LEFT JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
       WHERE o.id = ?
         AND o.order_state_code != ${STATE.삭제}`,
      [finalOrderId]
    );

    if (orders.length === 0) {
      return res.json({ success: false, message: "올바르지 않은 QR코드입니다. 유효한 수주 정보가 없습니다." });
    }

    const order = orders[0];

    // tb_order_production_performance에서 실적 정보 조회 (라우팅 정보 포함)
    const [performances] = await db_query(
      `SELECT pp.*, 
              pr.process_name,
              f.facility_name,
              r.labor
       FROM ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp
       LEFT JOIN ${TABLE.TB_PROCESS} pr ON pp.process_code = pr.process_code
       LEFT JOIN ${TABLE.TB_PRODUCT_ROUTING} r ON pp.order_id = ? AND r.product_code = ? AND r.routing_seq = pp.routing_seq
       LEFT JOIN ${TABLE.TB_FACILITY} f ON r.facility_code = f.facility_code
       WHERE pp.order_id = ?
       ORDER BY pp.routing_seq ASC`,
      [finalOrderId, order.product_code, finalOrderId]
    );

    // 결과 데이터 조합
    const resultList = performances.map((p) => {
      return {
        order_id: finalOrderId,
        product_code: order.product_code,
        product_name: order.product_name,
        routing_seq: p.routing_seq,
        process_code: p.process_code,
        process_name: p.process_name || "",
        facility_name: p.facility_name || "",
        labor: p.labor || 0,
        state_code: p.state_code ?? 0,
        start_dt: p.start_dt || null,
        end_dt: p.end_dt || null,
        defect_qty: p.defect_qty || 0,
        performance_id: p.id || null,
      };
    });

    return res.json({
      success: true,
      order: {
        id: order.id,
        product_code: order.product_code,
        product_name: order.product_name,
        qty: order.qty,
        current_routing_seq: order.current_routing_seq,
      },
      performances: resultList,
    });
  } catch (err) {
    console.error("QR코드 검색 오류:", err);
    return res.json({ success: false, message: "QR코드 검색 중 오류가 발생했습니다." });
  }
};
