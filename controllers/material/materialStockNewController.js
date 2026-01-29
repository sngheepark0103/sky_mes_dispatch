import { TABLE, MATERIAL_TYPE } from "../../constants/constants.js";
import pool, { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import * as XLSX from "xlsx";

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
        unit_twl,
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
        m.unit_twl,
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
        m.usage_amount,
        m.description AS material_description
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
        unit_twl,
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
        usage_amount,
        description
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
    const ioQtyNum = parseFloat(io_qty);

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
        unit_twl,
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
        usage_amount,
        description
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

/**
 * 엑셀 업로드 (다중 등록)
 * - 원자재/부자재/하드웨어 각각 다른 헤더 구조
 * - 모든 항목 유효성 검사 후 일괄 등록 (실패 시 전체 롤백)
 */
export const uploadMaterialExcel = async (req, res) => {
  const { type } = req.params;

  if (!MATERIAL_TYPE_MAP[type]) {
    return res.status(400).json({ success: false, message: "잘못된 자재 유형입니다." });
  }

  if (!req.file) {
    return res.status(400).json({ success: false, message: "엑셀 파일을 선택해주세요." });
  }

  const materialType = MATERIAL_TYPE_MAP[type];
  const materialTypeName = type === "raw" ? "원자재" : type === "sub" ? "부자재" : "하드웨어";

  const connection = await pool.getConnection();

  try {
    // 엑셀 파일 읽기
    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

    if (jsonData.length < 2) {
      return res.status(400).json({ success: false, message: "데이터가 없습니다. (헤더만 있거나 빈 파일)" });
    }

    // 헤더 제외한 데이터 행
    const dataRows = jsonData.slice(1).filter((row) => row.some((cell) => cell !== undefined && cell !== ""));

    if (dataRows.length === 0) {
      return res.status(400).json({ success: false, message: "등록할 데이터가 없습니다." });
    }

    const userId = req.session?.user?.user_id || "system";
    const errors = [];
    const validRows = [];

    // 해당 타입의 자재 목록 조회 (유효성 검사용)
    const [materialList] = await connection.query(
      `SELECT material_code FROM ${TABLE.TB_MATERIAL} WHERE material_type = ?`,
      [materialType]
    );
    const validMaterialCodes = new Set(materialList.map((m) => m.material_code));

    // 엑셀 헤더 매핑 (타입별)
    const headerMappings = {
      raw: [
        "material_code",
        "io_qty",
        "io_dt",
        "biz_name",
        "po_no",
        "material_tag",
        "lot_no",
        "material_location",
        "mfg_vendor",
        "remark",
      ],
      sub: [
        "material_code",
        "io_qty",
        "io_dt",
        "biz_name",
        "po_no",
        "description",
        "lot_no",
        "mfg_vendor",
        "mfg_date",
        "shelf_life",
        "expire_date",
        "remark",
      ],
      hw: [
        "material_code",
        "io_qty",
        "io_dt",
        "biz_name",
        "po_no",
        "description",
        "material_tag",
        "lot_no",
        "mfg_vendor",
        "remark",
      ],
    };

    const headerMap = headerMappings[type];

    // 각 행 유효성 검사
    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      const rowNum = i + 2; // 엑셀에서 실제 행 번호 (헤더 = 1행)
      const rowErrors = [];

      // 행 데이터를 객체로 변환
      const rowData = {};
      headerMap.forEach((key, idx) => {
        rowData[key] = row[idx] !== undefined ? String(row[idx]).trim() : null;
      });

      // 필수값 검사: 자재코드
      if (!rowData.material_code) {
        rowErrors.push("자재코드 누락");
      } else if (!validMaterialCodes.has(rowData.material_code)) {
        rowErrors.push(`자재코드(${rowData.material_code})가 ${materialTypeName}에 존재하지 않음`);
      }

      // 필수값 검사: 수량 (정수 또는 소수점 4자리까지 허용)
      if (!rowData.io_qty && rowData.io_qty !== 0) {
        rowErrors.push("수량 누락");
      } else {
        const qty = parseFloat(rowData.io_qty);
        if (isNaN(qty)) {
          rowErrors.push("수량이 숫자가 아님");
        } else {
          // 소수점 4자리까지 반올림
          rowData.io_qty = Math.round(qty * 10000) / 10000;
        }
      }

      // 필수값 검사: 일자
      if (!rowData.io_dt) {
        rowErrors.push("일자 누락");
      } else {
        // 날짜 파싱 (YYYY.MM.DD 또는 YYYY-MM-DD 또는 엑셀 숫자)
        let parsedDate = null;
        if (typeof row[2] === "number") {
          // 엑셀 날짜 숫자
          parsedDate = XLSX.SSF.parse_date_code(row[2]);
          if (parsedDate) {
            rowData.io_dt = `${parsedDate.y}-${String(parsedDate.m).padStart(2, "0")}-${String(parsedDate.d).padStart(
              2,
              "0"
            )}`;
          }
        } else {
          const dateStr = String(rowData.io_dt).replace(/\./g, "-");
          const dateMatch = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
          if (dateMatch) {
            rowData.io_dt = `${dateMatch[1]}-${String(dateMatch[2]).padStart(2, "0")}-${String(dateMatch[3]).padStart(
              2,
              "0"
            )}`;
          } else {
            rowErrors.push("일자 형식 오류 (YYYY.MM.DD 또는 YYYY-MM-DD)");
          }
        }
      }

      // 부자재: MFG DATE, EXPIRE DATE 파싱
      if (type === "sub") {
        if (rowData.mfg_date) {
          const mfgIdx = headerMap.indexOf("mfg_date");
          if (typeof row[mfgIdx] === "number") {
            const parsed = XLSX.SSF.parse_date_code(row[mfgIdx]);
            if (parsed) {
              rowData.mfg_date = `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(
                2,
                "0"
              )}`;
            }
          } else {
            const dateStr = String(rowData.mfg_date).replace(/\./g, "-");
            const match = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
            if (match) {
              rowData.mfg_date = `${match[1]}-${String(match[2]).padStart(2, "0")}-${String(match[3]).padStart(
                2,
                "0"
              )}`;
            } else {
              rowData.mfg_date = null;
            }
          }
        }
        if (rowData.expire_date) {
          const expIdx = headerMap.indexOf("expire_date");
          if (typeof row[expIdx] === "number") {
            const parsed = XLSX.SSF.parse_date_code(row[expIdx]);
            if (parsed) {
              rowData.expire_date = `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(
                2,
                "0"
              )}`;
            }
          } else {
            const dateStr = String(rowData.expire_date).replace(/\./g, "-");
            const match = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
            if (match) {
              rowData.expire_date = `${match[1]}-${String(match[2]).padStart(2, "0")}-${String(match[3]).padStart(
                2,
                "0"
              )}`;
            } else {
              rowData.expire_date = null;
            }
          }
        }
      }

      if (rowErrors.length > 0) {
        errors.push({ row: rowNum, errors: rowErrors });
      } else {
        validRows.push(rowData);
      }
    }

    // 유효성 검사 실패 시 에러 반환
    if (errors.length > 0) {
      const errorMessages = errors.map((e) => `${e.row}행: ${e.errors.join(", ")}`).join("\n");
      return res.status(400).json({
        success: false,
        message: `유효성 검사 실패:\n${errorMessages}`,
        errors: errors,
      });
    }

    // 트랜잭션 시작
    await connection.beginTransaction();

    // 출고(음수)인 경우 재고 유효성 검사
    // 동일 자재코드의 모든 출고량 합계와 현재 재고를 비교
    const stockChanges = {};
    for (const rowData of validRows) {
      if (!stockChanges[rowData.material_code]) {
        stockChanges[rowData.material_code] = 0;
      }
      stockChanges[rowData.material_code] += rowData.io_qty;
    }

    for (const [materialCode, totalChange] of Object.entries(stockChanges)) {
      const [currentStock] = await connection.query(`SELECT qty FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`, [
        materialCode,
      ]);

      if (currentStock.length === 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `자재코드(${materialCode})가 존재하지 않습니다.`,
        });
      }

      const currentQty = currentStock[0].qty || 0;
      const newQty = currentQty + totalChange;

      if (newQty < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `자재(${materialCode}) 재고 부족. 현재 재고: ${currentQty}, 변경 후 예상 재고: ${newQty}`,
        });
      }
    }

    // 모든 행 INSERT
    for (const rowData of validRows) {
      // tb_material_in_out_history INSERT
      const insertQuery = `
        INSERT INTO ${TABLE.TB_MATERIAL_IN_OUT_HISTORY}
        (material_code, io_qty, io_dt, biz_name, po_no, description, material_tag,
         lot_no, material_location, mfg_date, shelf_life, expire_date, mfg_vendor, remark, created_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      await connection.query(insertQuery, [
        rowData.material_code,
        rowData.io_qty,
        rowData.io_dt,
        rowData.biz_name || null,
        rowData.po_no || null,
        rowData.description || null,
        rowData.material_tag || null,
        rowData.lot_no || null,
        rowData.material_location || null,
        rowData.mfg_date || null,
        rowData.shelf_life || null,
        rowData.expire_date || null,
        rowData.mfg_vendor || null,
        rowData.remark || null,
        userId,
      ]);

      // tb_material qty 업데이트
      await connection.query(
        `UPDATE ${TABLE.TB_MATERIAL} SET qty = qty + ?, updated_at = NOW(), updated_user_id = ? WHERE material_code = ?`,
        [rowData.io_qty, userId, rowData.material_code]
      );
    }

    await connection.commit();

    return res.json({
      success: true,
      message: `${validRows.length}건의 입/출고 등록이 완료되었습니다.`,
    });
  } catch (err) {
    await connection.rollback();
    console.error("❌ 엑셀 업로드 오류", err);

    await logError({
      error_code: "MATERIAL_EXCEL_UPLOAD_ERROR",
      error_message: err.message,
      user_id: req.session?.user?.user_id,
      stack: err.stack,
    });

    return res.status(500).json({
      success: false,
      message: "엑셀 업로드 중 오류가 발생했습니다: " + err.message,
    });
  } finally {
    connection.release();
  }
};
