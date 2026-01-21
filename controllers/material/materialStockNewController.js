import { TABLE, MATERIAL_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/**
 * 자재관리 > 원자재/부자재/하드웨어 관리 (new 버전)
 * - material_type 파라미터에 따라 분기 처리
 * - 재고현황 데이터만 바인딩 (입/출고 이력은 추후 추가 예정)
 */

// material_type 매핑
const MATERIAL_TYPE_MAP = {
  raw: MATERIAL_TYPE.원자재, // 원자재
  sub: MATERIAL_TYPE.부자재, // 부자재
  hw: MATERIAL_TYPE.하드웨어, // 하드웨어
};

// 페이지 뷰 매핑
const VIEW_MAP = {
  raw: "pages/자재관리/원자재관리new",
  sub: "pages/자재관리/부자재관리new",
  hw: "pages/자재관리/하드웨어관리new",
};

// 페이지 타이틀 매핑
const TITLE_MAP = {
  raw: "자재관리 - 원자재",
  sub: "자재관리 - 부자재",
  hw: "자재관리 - 하드웨어",
};

export const renderMaterialStockNewPage = async (req, res) => {
  const { type } = req.params; // raw, sub, hw

  // 유효한 타입인지 확인
  if (!MATERIAL_TYPE_MAP[type]) {
    return res.status(404).render("pages/에러", {
      title: "오류",
      message: "잘못된 자재 유형입니다.",
    });
  }

  const materialType = MATERIAL_TYPE_MAP[type];
  const viewPath = VIEW_MAP[type];
  const pageTitle = TITLE_MAP[type];

  try {
    /* ======================================================
       재고현황 조회 (tb_material 테이블에서 material_type 기준)
    ====================================================== */
    const stockQuery = `
      SELECT
        id,
        material_code,
        material_name,
        material_type,
        qty,
        unit,
        material_en_name,
        m_type,
        alloy,
        shape,
        ui,
        od,
        wt,
        t,
        w,
        l,
        hazardous_yn,
        product_name_usage,
        usage_amount,
        spec,
        spec2,
        temper,
        remark,
        created_at
      FROM ${TABLE.TB_MATERIAL}
      WHERE material_type = ?
      ORDER BY created_at DESC
    `;

    const [stockItems] = await db_query(stockQuery, [materialType]);

    return res.render(viewPath, {
      title: pageTitle,
      stockItems,
      materialType: type,
    });
  } catch (err) {
    console.error("❌ 자재관리new 조회 오류", {
      page: "renderMaterialStockNewPage",
      type,
      error: err,
    });

    await logError({
      error_code: "MATERIAL_STOCK_NEW_FETCH_ERROR",
      error_message: err.message,
      user_id: req.session?.user?.user_id,
      stack: err.stack,
    });

    return res.status(500).render("pages/에러", {
      title: "오류",
      message: "자재 조회 중 오류가 발생했습니다.",
    });
  }
};
