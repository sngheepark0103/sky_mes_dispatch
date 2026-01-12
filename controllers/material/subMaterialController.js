import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import { fileURLToPath } from "url";

/**
 * 자재관리 > 부자재 관리
 */
export const renderSubMaterialPage = async (req, res) => {
  const {
    material_code,
    part_name
  } = req.query;

  try {
    /* =================================================
       공통 WHERE 조건
    ================================================= */
    let whereSql = ` WHERE 1=1 `;
    const params = [];

    if (material_code?.trim()) {
      whereSql += ` AND material_code LIKE ? `;
      params.push(`%${material_code.trim()}%`);
    }

    if (part_name?.trim()) {
      whereSql += ` AND part_name LIKE ? `;
      params.push(`%${part_name.trim()}%`);
    }

    /* =================================================
       1️⃣ 입/출고 이력
    ================================================= */
    const [items] = await db_query(
      `
      SELECT *
      FROM ${TABLE.TB_MATERIAL_SUB_STOCK}
      ${whereSql}
      ORDER BY created_at DESC
      `,
      params
    );

    /* =================================================
       2️⃣ 재고 현황 (집계)
       - 자재코드 + LOT 기준
    ================================================= */
    const [stockItems] = await db_query(
      `
      SELECT
        biz_name,
        po_no,
        material_code,
        part_name,
        description,
        material_type,
        lot_no,
        unit,
        SUM(io_qty) AS total_stock,
        mfg_date,
        shelf_life_days,
        expire_date,
        mfg_vendor,
        hazard_yn,
        product_alias,
        usage_amount
      FROM ${TABLE.TB_MATERIAL_SUB_STOCK}
      ${whereSql}
        AND (
          expire_date IS NULL
          OR expire_date >= CURDATE()
        )
      GROUP BY material_code, lot_no
      HAVING total_stock > 0
      ORDER BY expire_date ASC
      `,
      params
    );

    /* =================================================
       렌더링
    ================================================= */
    return res.render("pages/자재관리/부자재관리", {
      title: "자재관리 - 부자재",
      items,
      stockItems,
      filters: {
        material_code,
        part_name
      }
    });

  } catch (err) {
    console.error("❌ 부자재 조회 오류", {
      page: "renderSubMaterialPage",
      query: req.query,
      error: err
    });

    return res.status(500).render("error/error", {
      message: "부자재 조회 중 오류가 발생했습니다."
    });
  }
};



/* ======================================================
   ✅ 선택 삭제 (입/출고 이력)
====================================================== */
export const deleteSubMaterialHistory = async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.json({ success: false, message: "삭제할 항목이 없습니다." });
  }

  try {
    const placeholders = ids.map(() => "?").join(",");

    await db_query(
      `DELETE FROM ${TABLE.TB_MATERIAL_SUB_STOCK}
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


export const substockdownloadSampleExcel = async (req, res) => {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const filePath = path.resolve(__dirname, "../../resources/xlsx/부자재_업로드_양식.xlsx");

    return res.download(filePath, "부자재_업로드_양식.xlsx", (err) => {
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