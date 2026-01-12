import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";


/**
 * 자재관리 > 원자재 입/출고 + 재고현황
 */
export const renderRawMaterialPage = async (req, res) => {
  const {
    material_code,
    material_name,
    lot_no,
    tag_no,
    io_type,
    date_from,
    date_to
  } = req.query;

  try {
    /* ======================================================
       1. 입/출고 이력
    ====================================================== */
    let historyQuery = `
      SELECT *
      FROM ${TABLE.TB_MATERIAL_RAW_STOCK}
      WHERE 1=1
    `;
    const params = [];

    if (material_code?.trim()) {
      historyQuery += ` AND material_code LIKE ?`;
      params.push(`%${material_code.trim()}%`);
    }

    if (material_name?.trim()) {
      historyQuery += ` AND material_name LIKE ?`;
      params.push(`%${material_name.trim()}%`);
    }

    if (io_type === "IN") historyQuery += ` AND io_qty > 0`;
    if (io_type === "OUT") historyQuery += ` AND io_qty < 0`;

    if (date_from && date_to) {
      historyQuery += ` AND DATE(real_in_dt) BETWEEN ? AND ?`;
      params.push(date_from, date_to);
    }

    historyQuery += ` ORDER BY created_at DESC`;

    const [items] = await db_query(historyQuery, params);

    /* ======================================================
       2. 재고현황 집계
    ====================================================== */
    const stockQuery = `
      SELECT
        material_code,
        material_name,
        material_type,
        alloy,
        temper,
        spec_1,
        shape,
        unit,
        material_location,
        SUM(io_qty) AS total_stock
      FROM ${TABLE.TB_MATERIAL_RAW_STOCK}
      GROUP BY
        material_code,
        material_name,
        material_type,
        alloy,
        temper,
        spec_1,
        shape,
        unit,
        material_location
      HAVING SUM(io_qty) <> 0
      ORDER BY material_code
    `;
    const [stockItems] = await db_query(stockQuery);

    return res.render("pages/자재관리/원자재관리", {
      title: "자재관리 - 원자재",
      items,
      stockItems,
      filters: {
        material_code,
        material_name,
        lot_no,
        tag_no,
        io_type,
        date_from,
        date_to
      }
    });

  } catch (err) {
    console.error("❌ 원자재 조회 오류", err);
    return res.status(500).render("error/error", {
      message: "원자재 조회 중 오류가 발생했습니다.",
      error: err
    });
  }
};

/* ======================================================
   ✅ 선택 삭제 (입/출고 이력)
====================================================== */
export const deleteRawMaterialHistory = async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.json({ success: false, message: "삭제할 항목이 없습니다." });
  }

  try {
    const placeholders = ids.map(() => "?").join(",");

    await db_query(
      `DELETE FROM ${TABLE.TB_MATERIAL_RAW_STOCK}
       WHERE id IN (${placeholders})`,
      ids
    );

    return res.json({ success: true });

  } catch (err) {
    console.error("❌ 원자재 삭제 오류", err);
    return res.json({
      success: false,
      message: "삭제 중 오류가 발생했습니다."
    });
  }
};


export const rawstockdownloadSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/xlsx/원자재_업로드_양식.xlsx");

    return res.download(filePath, "원자재_업로드_양식.xlsx", (err) => {
      if (err) {
        throw err;
      }
    });
  } catch (err) {
    await logError({
      message: "샘플 엑셀 다운로드 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res
      .status(500)
      .send(`<script>alert('샘플 파일 다운로드 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
