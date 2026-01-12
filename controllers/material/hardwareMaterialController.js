import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";

/**
 * 자재관리 > 하드웨어 관리
 * - 1. 입/출고 이력 조회
 * - 2. 재고 현황 집계
 */
export const renderHardwareMaterialPage = async (req, res) => {
  const {
    part_name,
    material_tag,
    lot_no,
    date_from,
    date_to
  } = req.query;

  try {
    /* ======================================================
       📌 1. 입/출고 이력 조회
    ====================================================== */
    let historyQuery = `
      SELECT *
      FROM ${TABLE.TB_MATERIAL_HW_STOCK}
      WHERE 1=1
    `;
    const params = [];

    if (part_name?.trim()) {
      historyQuery += ` AND part_name LIKE ?`;
      params.push(`%${part_name.trim()}%`);
    }

    if (material_tag?.trim()) {
      historyQuery += ` AND material_tag LIKE ?`;
      params.push(`%${material_tag.trim()}%`);
    }

    if (lot_no?.trim()) {
      historyQuery += ` AND lot_no LIKE ?`;
      params.push(`%${lot_no.trim()}%`);
    }

    if (date_from && date_to) {
      historyQuery += ` AND DATE(real_in_dt) BETWEEN ? AND ?`;
      params.push(date_from, date_to);
    }

    historyQuery += ` ORDER BY created_at DESC`;

    const [items] = await db_query(historyQuery, params);

    /* ======================================================
       📌 2. 재고 현황 집계
       - Part + TAG + LOT 기준
    ====================================================== */
    const stockQuery = `
      SELECT
        biz_name,
        po_no,
        part_name,
        description,
        material_tag,
        lot_no,
        unit,
        mfg_vendor,
        SUM(io_qty) AS total_stock
      FROM ${TABLE.TB_MATERIAL_HW_STOCK}
      GROUP BY
        biz_name,
        po_no,
        part_name,
        description,
        material_tag,
        lot_no,
        unit,
        mfg_vendor
      HAVING SUM(io_qty) > 0
      ORDER BY part_name, lot_no
    `;

    const [stockItems] = await db_query(stockQuery);

    /* ======================================================
       📌 3. 렌더링
    ====================================================== */
    return res.render("pages/자재관리/하드웨어관리", {
      title: "자재관리 - 하드웨어",
      items,
      stockItems,
      filters: {
        part_name,
        material_tag,
        lot_no,
        date_from,
        date_to
      }
    });

  } catch (err) {
    console.error("❌ 하드웨어 조회 오류", err);
    return res.status(500).render("error/error", {
      message: "하드웨어 조회 중 오류가 발생했습니다.",
      error: err
    });
  }
};



/* ======================================================
   ✅ 선택 삭제 (입/출고 이력)
====================================================== */
export const deleteHwMaterialHistory = async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.json({ success: false, message: "삭제할 항목이 없습니다." });
  }

  try {
    const placeholders = ids.map(() => "?").join(",");

    await db_query(
      `DELETE FROM ${TABLE.TB_MATERIAL_HW_STOCK}
       WHERE id IN (${placeholders})`,
      ids
    );

    return res.json({ success: true });

  } catch (err) {
    console.error("❌ 하드웨어 삭제 오류", err);
    return res.json({
      success: false,
      message: "삭제 중 오류가 발생했습니다."
    });
  }
};

export const hwstockdownloadSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/xlsx/하드웨어_업로드_양식.xlsx");

    return res.download(filePath, "하드웨어_업로드_양식.xlsx", (err) => {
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