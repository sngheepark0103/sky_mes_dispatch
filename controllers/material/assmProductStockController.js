import { TABLE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/**
 * 📦 [조립] 제품 재고현황 페이지 렌더링
 * - 상단: 제품별 재고 목록 (product_code GROUP BY)
 * - 하단: 선택한 제품의 입/출고 이력
 */
export const renderAssmProductStockPage = async (req, res) => {
  try {
    const { filter_type, filter_keyword, date_from, date_to } = req.query;

    // 제품별 재고 현황 조회 (product_code로 GROUP BY)
    let stockQuery = `
      SELECT 
        ps.product_code,
        p.product_name,
        p.cost,
        SUM(ps.in_qty) AS total_in_qty,
        SUM(ps.current_qty) AS total_current_qty,
        COUNT(ps.id) AS stock_count,
        MAX(ps.in_dt) AS last_in_dt
      FROM ${TABLE.TB_ASSM_PRODUCT_STOCK} ps
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON ps.product_code = p.product_code
      WHERE 1=1
    `;

    const params = [];

    // 검색 필터
    if (filter_type && filter_keyword?.trim()) {
      const keyword = filter_keyword.trim();

      switch (filter_type) {
        case "product_code":
          stockQuery += " AND ps.product_code LIKE ?";
          params.push(`%${keyword}%`);
          break;
        case "product_name":
          stockQuery += " AND p.product_name LIKE ?";
          params.push(`%${keyword}%`);
          break;
        case "order_id":
          // 다중검색: 공백 제거 후 9자리씩 분할
          const cleanKeyword = keyword.replace(/\s+/g, "");
          const orderNos = [];
          for (let i = 0; i < cleanKeyword.length; i += 9) {
            const chunk = cleanKeyword.substring(i, i + 9);
            if (chunk.length > 0) {
              orderNos.push(chunk);
            }
          }
          if (orderNos.length > 0) {
            stockQuery += ` AND ps.order_id IN (${orderNos.map(() => "?").join(", ")})`;
            params.push(...orderNos);
          }
          break;
      }
    }

    // 기간 필터 (입고일 기준)
    if (date_from && date_to) {
      stockQuery += " AND DATE(ps.in_dt) BETWEEN ? AND ?";
      params.push(date_from, date_to);
    }

    stockQuery += `
      GROUP BY ps.product_code, p.product_name, p.cost
      ORDER BY MAX(ps.in_dt) DESC
    `;

    const [stockList] = await db_query(stockQuery, params);

    res.render("pages/재고관리/조립제품재고현황", {
      title: "재고관리 - 조립 제품재고현황",
      stockList: stockList || [],
      filters: req.query,
    });
  } catch (err) {
    await logError({
      message: "[조립] 제품 재고현황 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/**
 * 📥 [조립] 제품별 입고 이력 조회 API
 * - product_code로 필터링 (GROUP BY 없이 개별 입고 건별)
 */
export const getAssmProductStockInHistory = async (req, res) => {
  try {
    const { product_code } = req.query;

    if (!product_code) {
      return res.json({ success: false, message: "product_code가 필요합니다." });
    }

    const sql = `
      SELECT 
        ps.id AS stock_id,
        ps.order_id,
        ps.product_code,
        p.product_name,
        ps.in_qty,
        ps.current_qty,
        DATE_FORMAT(ps.in_dt, '%Y-%m-%d %H:%i:%s') AS in_dt,
        ps.remark,
        ps.created_user_id,
        DATE_FORMAT(ps.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
      FROM ${TABLE.TB_ASSM_PRODUCT_STOCK} ps
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON ps.product_code = p.product_code
      WHERE ps.product_code = ?
      ORDER BY ps.in_dt DESC
    `;

    const [rows] = await db_query(sql, [product_code]);

    return res.json({
      success: true,
      data: rows || [],
    });
  } catch (err) {
    console.error("[조립] 입고 이력 조회 오류:", err);
    return res.json({ success: false, message: "조회 중 오류가 발생했습니다." });
  }
};

/**
 * 📤 [조립] 제품별 출고 이력 조회 API
 * - product_code로 필터링 (tb_assm_product_stock_out_history)
 */
export const getAssmProductStockOutHistory = async (req, res) => {
  try {
    const { product_code } = req.query;

    if (!product_code) {
      return res.json({ success: false, message: "product_code가 필요합니다." });
    }

    const sql = `
      SELECT 
        oh.id AS out_history_id,
        oh.stock_id,
        ps.order_id AS in_order_id,
        oh.ship_order_id,
        ps.product_code,
        p.product_name,
        oh.out_qty,
        DATE_FORMAT(oh.out_dt, '%Y-%m-%d %H:%i:%s') AS out_dt,
        oh.remark,
        oh.created_user_id,
        DATE_FORMAT(oh.created_at, '%Y-%m-%d %H:%i:%s') AS created_at
      FROM ${TABLE.TB_ASSM_PRODUCT_STOCK_OUT_HISTORY} oh
      INNER JOIN ${TABLE.TB_ASSM_PRODUCT_STOCK} ps ON oh.stock_id = ps.id
      LEFT JOIN ${TABLE.TB_ASSM_PRODUCT} p ON ps.product_code = p.product_code
      WHERE ps.product_code = ?
      ORDER BY oh.out_dt DESC
    `;

    const [rows] = await db_query(sql, [product_code]);

    return res.json({
      success: true,
      data: rows || [],
    });
  } catch (err) {
    console.error("[조립] 출고 이력 조회 오류:", err);
    return res.json({ success: false, message: "조회 중 오류가 발생했습니다." });
  }
};
