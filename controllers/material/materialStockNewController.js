import { TABLE, MATERIAL_TYPE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/**
 * 자재관리 > 원자재/부자재/하드웨어 관리 (new 버전)
 * - material_type 파라미터에 따라 분기 처리
 * - 재고현황 + 입/출고 이력 데이터 바인딩
 */

// material_type 매핑
const MATERIAL_TYPE_MAP = {
  raw: MATERIAL_TYPE.원자재, // 원자재
  sub: MATERIAL_TYPE.부자재, // 부자재
  hw: MATERIAL_TYPE.하드웨어, // 하드웨어
};

// 역방향 매핑 (material_type -> url type)
const MATERIAL_TYPE_REVERSE_MAP = {
  [MATERIAL_TYPE.원자재]: "raw",
  [MATERIAL_TYPE.부자재]: "sub",
  [MATERIAL_TYPE.하드웨어]: "hw",
};

// 페이지 뷰 매핑
const VIEW_MAP = {
  raw: "pages/자재관리/원자재관리new",
  sub: "pages/자재관리/부자재관리new",
  hw: "pages/자재관리/하드웨어관리new",
};

// 등록 페이지 뷰 매핑
const INSERT_VIEW_MAP = {
  raw: "pages/자재관리/원자재관리new_INS",
  sub: "pages/자재관리/부자재관리new_INS",
  hw: "pages/자재관리/하드웨어관리new_INS",
};

// 페이지 타이틀 매핑
const TITLE_MAP = {
  raw: "자재관리 - 원자재",
  sub: "자재관리 - 부자재",
  hw: "자재관리 - 하드웨어",
};

// 등록 페이지 타이틀 매핑
const INSERT_TITLE_MAP = {
  raw: "원자재 입/출고 등록",
  sub: "부자재 입/출고 등록",
  hw: "하드웨어 입/출고 등록",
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

  // 검색 조건
  const { material_code, material_name } = req.query;
  const searchParams = {
    material_code: material_code || "",
    material_name: material_name || "",
  };

  try {
    /* ======================================================
       재고현황 조회 (tb_material 테이블에서 material_type 기준)
    ====================================================== */
    let stockQuery = `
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
    `;
    const stockParams = [materialType];

    // 검색 조건 추가
    if (searchParams.material_code) {
      stockQuery += ` AND material_code LIKE ?`;
      stockParams.push(`%${searchParams.material_code}%`);
    }
    if (searchParams.material_name) {
      stockQuery += ` AND material_name LIKE ?`;
      stockParams.push(`%${searchParams.material_name}%`);
    }

    stockQuery += ` ORDER BY created_at DESC`;

    const [stockItems] = await db_query(stockQuery, stockParams);

    /* ======================================================
       입/출고 이력 조회 (tb_material_in_out_history JOIN tb_material)
    ====================================================== */
    let historyQuery = `
      SELECT
        h.id,
        h.material_code,
        h.io_qty,
        h.io_dt,
        h.biz_name,
        h.po_no,
        h.description,
        h.material_tag,
        h.lot_no,
        h.material_location,
        h.mfg_date,
        h.shelf_life,
        h.expire_date,
        h.mfg_vendor,
        h.remark,
        h.created_at,
        h.created_user_id,
        m.material_name,
        m.unit,
        m.m_type,
        m.alloy,
        m.temper,
        m.spec,
        m.spec2,
        m.shape,
        m.ui,
        m.od,
        m.wt,
        m.t,
        m.w,
        m.l,
        m.hazardous_yn,
        m.product_name_usage,
        m.usage_amount
      FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY} h
      LEFT JOIN ${TABLE.TB_MATERIAL} m ON h.material_code = m.material_code
      WHERE m.material_type = ?
    `;
    const historyParams = [materialType];

    // 검색 조건 추가
    if (searchParams.material_code) {
      historyQuery += ` AND h.material_code LIKE ?`;
      historyParams.push(`%${searchParams.material_code}%`);
    }
    if (searchParams.material_name) {
      historyQuery += ` AND m.material_name LIKE ?`;
      historyParams.push(`%${searchParams.material_name}%`);
    }

    historyQuery += ` ORDER BY h.io_dt DESC, h.id DESC`;

    const [historyItems] = await db_query(historyQuery, historyParams);

    return res.render(viewPath, {
      title: pageTitle,
      stockItems,
      historyItems,
      materialType: type,
      searchParams,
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

/**
 * 입/출고 등록 페이지 렌더링
 */
export const renderMaterialInOutInsertPage = async (req, res) => {
  const { type } = req.params; // raw, sub, hw

  if (!MATERIAL_TYPE_MAP[type]) {
    return res.status(404).render("pages/에러", {
      title: "오류",
      message: "잘못된 자재 유형입니다.",
    });
  }

  const materialType = MATERIAL_TYPE_MAP[type];
  const viewPath = INSERT_VIEW_MAP[type];
  const pageTitle = INSERT_TITLE_MAP[type];

  try {
    // 해당 자재 유형의 자재 목록 조회 (등록 시 선택용)
    const materialListQuery = `
      SELECT
        id,
        material_code,
        material_name,
        unit,
        m_type,
        alloy,
        temper,
        spec,
        spec2,
        shape,
        ui,
        od, wt, t, w, l,
        hazardous_yn,
        product_name_usage,
        usage_amount
      FROM ${TABLE.TB_MATERIAL}
      WHERE material_type = ?
      ORDER BY material_name ASC
    `;

    const [materialList] = await db_query(materialListQuery, [materialType]);

    return res.render(viewPath, {
      title: pageTitle,
      materialList,
      materialType: type,
    });
  } catch (err) {
    console.error("❌ 입/출고 등록 페이지 오류", err);

    await logError({
      error_code: "MATERIAL_INOUT_INSERT_PAGE_ERROR",
      error_message: err.message,
      user_id: req.session?.user?.user_id,
      stack: err.stack,
    });

    return res.status(500).render("pages/에러", {
      title: "오류",
      message: "입/출고 등록 페이지 로드 중 오류가 발생했습니다.",
    });
  }
};

/**
 * 입/출고 등록 처리
 */
export const insertMaterialInOut = async (req, res) => {
  const { type } = req.params;
  const {
    material_code,
    io_qty,
    io_dt,
    biz_name,
    po_no,
    description,
    material_tag,
    lot_no,
    material_location,
    mfg_date,
    shelf_life,
    expire_date,
    mfg_vendor,
    remark,
  } = req.body;

  if (!MATERIAL_TYPE_MAP[type]) {
    return res.status(400).json({ success: false, message: "잘못된 자재 유형입니다." });
  }

  if (!material_code || !io_qty) {
    return res.status(400).json({ success: false, message: "자재코드와 수량은 필수입니다." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const userId = req.session?.user?.user_id || "system";
    const ioQtyNum = parseInt(io_qty);

    // 출고(음수)인 경우 재고 유효성 검사
    if (ioQtyNum < 0) {
      const [currentStock] = await connection.query(`SELECT qty FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`, [
        material_code,
      ]);

      if (!currentStock || currentStock.length === 0) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: "존재하지 않는 자재입니다." });
      }

      const currentQty = currentStock[0].qty || 0;
      const newQty = currentQty + ioQtyNum;

      if (newQty < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `재고가 부족합니다. 현재 재고: ${currentQty}, 출고 요청: ${Math.abs(ioQtyNum)}`,
        });
      }
    }

    // 1. tb_material_in_out_history에 INSERT
    const insertQuery = `
      INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY}
      (material_code, io_qty, io_dt, biz_name, po_no, description, material_tag,
       lot_no, material_location, mfg_date, shelf_life, expire_date, mfg_vendor, remark, created_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await connection.query(insertQuery, [
      material_code,
      ioQtyNum,
      io_dt || new Date(),
      biz_name || null,
      po_no || null,
      description || null,
      material_tag || null,
      lot_no || null,
      material_location || null,
      mfg_date || null,
      shelf_life || null,
      expire_date || null,
      mfg_vendor || null,
      remark || null,
      userId,
    ]);

    // 2. tb_material의 qty 업데이트
    const updateQtyQuery = `
      UPDATE ${TABLE.TB_MATERIAL}
      SET qty = qty + ?
      WHERE material_code = ?
    `;
    await connection.query(updateQtyQuery, [ioQtyNum, material_code]);

    await connection.commit();

    return res.json({ success: true, message: "입/출고 등록이 완료되었습니다." });
  } catch (err) {
    await connection.rollback();
    console.error("❌ 입/출고 등록 오류", err);

    await logError({
      error_code: "MATERIAL_INOUT_INSERT_ERROR",
      error_message: err.message,
      user_id: req.session?.user?.user_id,
      stack: err.stack,
    });

    return res.status(500).json({ success: false, message: "입/출고 등록 중 오류가 발생했습니다." });
  } finally {
    connection.release();
  }
};

/**
 * 입/출고 선택 삭제
 */
export const deleteMaterialInOut = async (req, res) => {
  const { ids } = req.body; // 삭제할 이력 ID 배열

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ success: false, message: "삭제할 항목을 선택해주세요." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    // 1. 삭제 대상 이력 조회 (qty 복구용)
    const placeholders = ids.map(() => "?").join(",");
    const selectQuery = `
      SELECT id, material_code, io_qty
      FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY}
      WHERE id IN (${placeholders})
    `;
    const [historyRows] = await connection.query(selectQuery, ids);

    // 2. 각 이력의 수량만큼 tb_material의 qty에서 차감 (원복)
    for (const row of historyRows) {
      const revertQty = -row.io_qty; // 입고면 차감, 출고면 복구
      const updateQtyQuery = `
        UPDATE ${TABLE.TB_MATERIAL}
        SET qty = qty + ?
        WHERE material_code = ?
      `;
      await connection.query(updateQtyQuery, [revertQty, row.material_code]);
    }

    // 3. tb_material_in_out_history에서 DELETE
    const deleteQuery = `
      DELETE FROM ${TABLE.TB_MATERIAL_IN_OUT_HISTORY}
      WHERE id IN (${placeholders})
    `;
    const [deleteResult] = await connection.query(deleteQuery, ids);

    await connection.commit();

    return res.json({
      success: true,
      message: `${deleteResult.affectedRows}건이 삭제되었습니다.`,
      deletedCount: deleteResult.affectedRows,
    });
  } catch (err) {
    await connection.rollback();
    console.error("❌ 입/출고 삭제 오류", err);

    await logError({
      error_code: "MATERIAL_INOUT_DELETE_ERROR",
      error_message: err.message,
      user_id: req.session?.user?.user_id,
      stack: err.stack,
    });

    return res.status(500).json({ success: false, message: "삭제 중 오류가 발생했습니다." });
  } finally {
    connection.release();
  }
};

/**
 * 자재 목록 API (등록 페이지에서 사용)
 */
export const getMaterialListByType = async (req, res) => {
  const { type } = req.params;

  if (!MATERIAL_TYPE_MAP[type]) {
    return res.status(400).json({ success: false, message: "잘못된 자재 유형입니다." });
  }

  const materialType = MATERIAL_TYPE_MAP[type];

  try {
    const query = `
      SELECT
        id,
        material_code,
        material_name,
        unit,
        m_type,
        alloy,
        temper,
        spec,
        spec2,
        shape,
        ui,
        od, wt, t, w, l,
        hazardous_yn,
        product_name_usage,
        usage_amount
      FROM ${TABLE.TB_MATERIAL}
      WHERE material_type = ?
      ORDER BY material_name ASC
    `;

    const [rows] = await db_query(query, [materialType]);

    return res.json({ success: true, data: rows });
  } catch (err) {
    console.error("❌ 자재 목록 조회 오류", err);
    return res.status(500).json({ success: false, message: "자재 목록 조회 중 오류가 발생했습니다." });
  }
};
