import pool from "../../database/connection.js";
import connection from "../../database/connection.js";
import { STATE, TABLE } from "../../constants/constants.js";

// ==================== 불량 유형 관리 ====================

// 불량 유형 목록 조회
export const getDefectTypes = async (req, res) => {
  try {
    const [rows] = await connection.query(`
      SELECT id, defect_type_code, defect_type_name, is_active, remark, created_at
      FROM ${TABLE.TB_DEFECT_TYPE}
      ORDER BY id ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("불량 유형 목록 조회 오류:", err);
    res.status(500).json({ success: false, message: "불량 유형 목록 조회 실패" });
  }
};

// 불량 유형 등록
export const insertDefectType = async (req, res) => {
  const { defect_type_code, defect_type_name, remark } = req.body;
  const userId = req.session?.user?.id || "system";

  try {
    // 중복 체크
    const [exists] = await connection.query(`SELECT id FROM ${TABLE.TB_DEFECT_TYPE} WHERE defect_type_code = ?`, [
      defect_type_code,
    ]);
    if (exists.length > 0) {
      return res.json({ success: false, message: "이미 존재하는 불량유형 코드입니다." });
    }

    await connection.query(
      `INSERT INTO ${TABLE.TB_DEFECT_TYPE} (defect_type_code, defect_type_name, remark, created_user_id)
       VALUES (?, ?, ?, ?)`,
      [defect_type_code, defect_type_name, remark || "", userId]
    );
    res.json({ success: true, message: "불량 유형이 등록되었습니다." });
  } catch (err) {
    console.error("불량 유형 등록 오류:", err);
    res.status(500).json({ success: false, message: "불량 유형 등록 실패" });
  }
};

// 불량 유형 사용여부 토글
export const toggleDefectTypeActive = async (req, res) => {
  const { id, is_active } = req.body;
  const userId = req.session?.user?.id || "system";

  try {
    await connection.query(`UPDATE ${TABLE.TB_DEFECT_TYPE} SET is_active = ?, updated_user_id = ? WHERE id = ?`, [
      is_active,
      userId,
      id,
    ]);
    res.json({ success: true, message: "사용여부가 변경되었습니다." });
  } catch (err) {
    console.error("불량 유형 사용여부 변경 오류:", err);
    res.status(500).json({ success: false, message: "사용여부 변경 실패" });
  }
};

// 불량 유형 삭제
export const deleteDefectType = async (req, res) => {
  const { id } = req.body;

  try {
    // 사용 중인지 확인
    const [used] = await connection.query(
      `SELECT id FROM ${TABLE.TB_ORDER_DEFECT_HISTORY} WHERE defect_type_code = (SELECT defect_type_code FROM ${TABLE.TB_DEFECT_TYPE} WHERE id = ?) LIMIT 1`,
      [id]
    );
    if (used.length > 0) {
      return res.json({ success: false, message: "사용 중인 불량 유형은 삭제할 수 없습니다." });
    }

    await connection.query(`DELETE FROM ${TABLE.TB_DEFECT_TYPE} WHERE id = ?`, [id]);
    res.json({ success: true, message: "불량 유형이 삭제되었습니다." });
  } catch (err) {
    console.error("불량 유형 삭제 오류:", err);
    res.status(500).json({ success: false, message: "불량 유형 삭제 실패" });
  }
};

// ==================== 불량관리 페이지 ====================

// 불량관리 페이지 렌더링
export const renderDefectManagePage = async (req, res) => {
  try {
    // 활성화된 불량 유형 목록
    const [defectTypes] = await connection.query(`
      SELECT defect_type_code, defect_type_name 
      FROM ${TABLE.TB_DEFECT_TYPE} 
      WHERE is_active = 1 
      ORDER BY id ASC
    `);

    res.render("pages/품질관리/불량관리_생산", { defectTypes });
  } catch (err) {
    console.error("불량관리 페이지 렌더링 오류:", err);
    res.status(500).send("페이지 로드 실패");
  }
};

// 제품별 불량 현황 조회
export const getProductDefectList = async (req, res) => {
  const { search_type, search_text, defect_type_code, start_date, end_date } = req.query;

  try {
    let whereClause = "WHERE 1=1";
    const params = [];

    if (search_text) {
      if (search_type === "product_code") {
        whereClause += " AND p.product_code LIKE ?";
        params.push(`%${search_text}%`);
      } else if (search_type === "product_name") {
        whereClause += " AND p.product_name LIKE ?";
        params.push(`%${search_text}%`);
      }
    }

    if (defect_type_code) {
      whereClause += " AND dh.defect_type_code = ?";
      params.push(defect_type_code);
    }

    if (start_date) {
      whereClause += " AND dh.created_at >= ?";
      params.push(start_date + " 00:00:00");
    }

    if (end_date) {
      whereClause += " AND dh.created_at <= ?";
      params.push(end_date + " 23:59:59");
    }

    const [rows] = await connection.query(
      `
      SELECT 
        p.product_code,
        MAX(p.product_name) AS product_name,
        COALESCE(MIN(o.qty), 0) AS total_qty,
        COALESCE(SUM(dh.defect_qty), 0) AS defect_qty,
        ROUND(COALESCE(SUM(dh.defect_qty), 0) / NULLIF(SUM(o.qty), 0) * 100, 2) AS defect_rate,
        MAX(dh.created_at) AS last_defect_date
      FROM ${TABLE.TB_ORDER_DEFECT_HISTORY} dh
      INNER JOIN ${TABLE.TB_ORDER} o ON dh.order_id = o.id
      INNER JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
      ${whereClause}
        AND dh.defect_qty > 0
      GROUP BY p.product_code
      ORDER BY defect_qty DESC
    `,
      params
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error("제품별 불량 현황 조회 오류:", err);
    res.status(500).json({ success: false, message: "조회 실패" });
  }
};

// 제품별 불량 이력 조회
export const getProductDefectHistory = async (req, res) => {
  const { product_code } = req.params;

  try {
        const [rows] = await connection.query(
            `
            SELECT 
                dh.id,
                dh.order_id,
                dt.defect_type_name,
                dh.defect_type_code,
                dh.defect_qty,
                pr.process_code,
                pc.process_name,
                dh.created_at,
                dh.action_content,
                pr.worker_user_id,
                pr.sub_worker_user_id,
                u1.user_name AS worker_user_name,
                u2.user_name AS sub_worker_user_name
            FROM ${TABLE.TB_ORDER_DEFECT_HISTORY} dh
            INNER JOIN ${TABLE.TB_ORDER} o 
                ON dh.order_id = o.id
            INNER JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pr 
                ON dh.production_performance_id = pr.id
            LEFT JOIN ${TABLE.TB_PROCESS} pc 
                ON pr.process_code = pc.process_code
            LEFT JOIN ${TABLE.TB_DEFECT_TYPE} dt 
                ON dh.defect_type_code = dt.defect_type_code

            LEFT JOIN ${TABLE.TB_USER_INFO} u1
                ON pr.worker_user_id = u1.user_id
            LEFT JOIN ${TABLE.TB_USER_INFO} u2
                ON pr.sub_worker_user_id = u2.user_id
            WHERE o.product_code = ?
                AND dh.defect_qty > 0
            ORDER BY dh.created_at DESC
            `,
            [product_code]
        );
        return res.json({ success: true, data: rows } );
    } catch ( err ) {
        console.error("제품별 불량 이력 조회 오류:", err);
        return res.status(500).json({success: false, message: "조회 실패"});
    }
};

// 불량 이력 수정
export const updateDefectHistory = async (req, res) => {
  const { id, defect_qty, action_content } = req.body;
  const userId = req.session?.user?.id || "system";

  const conn = await pool.getConnection();

  try {
    // 기존 불량 이력 조회
    let [existing] = await conn.query(
      `SELECT dh.*
        , pp.defect_qty as perf_defect_qty, pp.id as perf_id
        , pp.routing_seq as perf_routing_seq, pp.order_id as perf_order_id
       FROM ${TABLE.TB_ORDER_DEFECT_HISTORY} dh
       INNER JOIN ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} pp ON dh.production_performance_id = pp.id
       WHERE dh.id = ?`,
      [id]
    );

    if (existing.length === 0) {
      conn.release();
      return res.json({ success: false, message: "불량 이력을 찾을 수 없습니다." });
    }

    existing = existing[0];

    const oldQty = existing.defect_qty;
    const qtyDiff = defect_qty - oldQty; // 기존 불량이 5개였다가 0으로 수정하면 diff는 -5

    // 트랜잭션 시작
    await conn.beginTransaction();

    // 불량 이력 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_DEFECT_HISTORY} 
       SET defect_qty = ?, action_content = ?
       WHERE id = ?`,
      [defect_qty, action_content, id]
    );

    // 생산 실적의 불량 수량도 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
         SET defect_qty = defect_qty + ?, updated_user_id = ?
         WHERE id = ?`,
      [qtyDiff, userId, existing.perf_id]
    );

    // 후공정 qty 업데이트
    await conn.query(
      `UPDATE ${TABLE.TB_ORDER_PRODUCTION_PERFORMANCE} 
         SET qty = qty + ?, updated_user_id = ?
         WHERE order_id = ? AND routing_seq > ?`,
      [-qtyDiff, userId, existing.perf_order_id, existing.perf_routing_seq]
    );

    // tb_product_stock(공정 생산 제품 재고) - 불량 이력 수정으로 인한 재고 변경 이력 INSERT
    // qtyDiff > 0: 불량 증가 → 재고 감소 (-qtyDiff)
    // qtyDiff < 0: 불량 감소 → 재고 증가 (-qtyDiff)
    if (qtyDiff !== 0) {
      // 해당 수주의 제품 코드 조회
      const [[orderInfo]] = await conn.query(`SELECT product_code FROM ${TABLE.TB_ORDER} WHERE id = ?`, [
        existing.perf_order_id,
      ]);

      if (orderInfo) {
        await conn.query(
          `INSERT INTO ${TABLE.TB_PRODUCT_STOCK}
            (order_id, product_code, in_qty, current_qty, in_dt, remark, created_user_id)
           VALUES (?, ?, ?, ?, NOW(), ?, ?)`,
          [
            existing.perf_order_id,
            orderInfo.product_code,
            -qtyDiff,
            -qtyDiff,
            `불량 이력 수정: (${action_content})`,
            userId,
          ]
        );
      }
    }

    await conn.commit();
    conn.release();

    res.json({ success: true, message: "불량 이력이 수정되었습니다." });
  } catch (err) {
    await conn.rollback();
    conn.release();
    console.error("불량 이력 수정 오류:", err);
    res.status(500).json({ success: false, message: "수정 실패" });
  }
};

// ==================== 불량현황 페이지 ====================

// 불량현황 페이지 렌더링
export const renderDefectStatusPage = async (req, res) => {
  try {
    const [defectTypes] = await connection.query(`
      SELECT defect_type_code, defect_type_name 
      FROM ${TABLE.TB_DEFECT_TYPE} 
      WHERE is_active = 1 
      ORDER BY id ASC
    `);

    res.render("pages/품질관리/불량현황_생산", { defectTypes });
  } catch (err) {
    console.error("불량현황 페이지 렌더링 오류:", err);
    res.status(500).send("페이지 로드 실패");
  }
};

// 불량 유형별 통계 조회
export const getDefectTypeStats = async (req, res) => {
  const { search_type, search_text, start_date, end_date } = req.query;

  try {
    // 날짜 필터 조건 (dh 테이블용)
    let dateFilter = "";
    const dateParams = [];

    if (start_date) {
      dateFilter += " AND dh.created_at >= ?";
      dateParams.push(start_date + " 00:00:00");
    }

    if (end_date) {
      dateFilter += " AND dh.created_at <= ?";
      dateParams.push(end_date + " 23:59:59");
    }

    // 검색 필터 조건
    let searchFilter = "";
    const searchParams = [];

    if (search_text) {
      if (search_type === "product_code") {
        searchFilter = " AND p.product_code LIKE ?";
        searchParams.push(`%${search_text}%`);
      } else if (search_type === "product_name") {
        searchFilter = " AND p.product_name LIKE ?";
        searchParams.push(`%${search_text}%`);
      } else if (search_type === "defect_type") {
        searchFilter = " AND dt.defect_type_name LIKE ?";
        searchParams.push(`%${search_text}%`);
      }
    }

    // 모든 활성 불량유형을 기준으로 LEFT JOIN
    const [stats] = await connection.query(
      `
      SELECT 
        dt.defect_type_code,
        dt.defect_type_name,
        COUNT(dh.id) AS defect_count,
        COALESCE(SUM(dh.defect_qty), 0) AS total_defect_qty
      FROM ${TABLE.TB_DEFECT_TYPE} dt
      LEFT JOIN (
        SELECT dh.id, dh.defect_type_code, dh.defect_qty
        FROM ${TABLE.TB_ORDER_DEFECT_HISTORY} dh
        INNER JOIN ${TABLE.TB_ORDER} o ON dh.order_id = o.id
        INNER JOIN ${TABLE.TB_PRODUCT} p ON o.product_code = p.product_code
        WHERE 1=1 ${dateFilter} ${searchFilter}
          AND dh.defect_qty > 0
      ) dh ON dt.defect_type_code = dh.defect_type_code
      WHERE dt.is_active = 1
      ${search_type === "defect_type" && search_text ? "AND dt.defect_type_name LIKE ?" : ""}
      GROUP BY dt.defect_type_code, dt.defect_type_name
      ORDER BY total_defect_qty DESC, dt.defect_type_name ASC
    `,
      [...dateParams, ...searchParams, ...(search_type === "defect_type" && search_text ? [`%${search_text}%`] : [])]
    );

    // 전체 불량 수량 계산
    const totalQty = stats.reduce((sum, item) => sum + Number(item.total_defect_qty), 0);

    // 비율 계산
    const result = stats.map((item) => ({
      ...item,
      ratio: totalQty > 0 ? ((Number(item.total_defect_qty) / totalQty) * 100).toFixed(1) : 0,
    }));

    res.json({ success: true, data: result, totalQty });
  } catch (err) {
    console.error("불량 유형별 통계 조회 오류:", err);
    res.status(500).json({ success: false, message: "조회 실패" });
  }
};
