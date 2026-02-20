import { TABLE, MATERIAL_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import XLSX from "xlsx";

const VIEW_MAP = {
  [MATERIAL_TYPE.원자재]: {
    list: "pages/기준정보/자재정보_원자재",
    ins: "pages/기준정보/자재정보_원자재_INS",
    upd: "pages/기준정보/자재정보_원자재_UPD",
  },
  [MATERIAL_TYPE.부자재]: {
    list: "pages/기준정보/자재정보_부자재",
    ins: "pages/기준정보/자재정보_부자재_INS",
    upd: "pages/기준정보/자재정보_부자재_UPD",
  },
  [MATERIAL_TYPE.하드웨어]: {
    list: "pages/기준정보/자재정보_하드웨어",
    ins: "pages/기준정보/자재정보_하드웨어_INS",
    upd: "pages/기준정보/자재정보_하드웨어_UPD",
  },
};

/** 목록 조회 + 검색 */
export const getAllMaterials = async (req, res) => {
  const { material_code, material_name, m_type, hazardous_yn, type } = req.query;

  const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

  let query = `SELECT * FROM ${TABLE.TB_MATERIAL} WHERE material_type = ?`;
  const params = [current_type];

  if (material_code?.trim()) {
    query += " AND material_code LIKE ?";
    params.push(`%${material_code.trim()}%`);
  }

  if (material_name?.trim()) {
    query += " AND material_name LIKE ?";
    params.push(`%${material_name.trim()}%`);
  }

  if (m_type?.trim()) {
    query += " AND m_type LIKE ?";
    params.push(`%${m_type.trim()}%`);
  }

  if (hazardous_yn?.trim()) {
    query += " AND hazardous_yn = ?";
    params.push(hazardous_yn.trim());
  }

  query += " ORDER BY created_at DESC";

  const [rows] = await db_query(query, params);

  return res.render(VIEW_MAP[current_type].list, {
    title: `기준정보 - 자재정보 (${current_type})`,
    materials: rows,
    filters: { material_code, material_name, m_type, hazardous_yn },
    currentType: current_type,
    MATERIAL_TYPE,
  });
};

/** 등록 페이지 */
export const renderMaterialInsert = (req, res) => {
  const { type } = req.query;
  const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

  return res.render(VIEW_MAP[current_type].ins, {
    title: `기준정보 - ${current_type} 등록`,
    currentType: current_type,
    MATERIAL_TYPE,
  });
};

/** 등록 처리 */
export const insertMaterial = async (req, res) => {
  const { type } = req.query;
  const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

  const {
    material_code,
    material_name,
    description,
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
    spec,
    spec2,
    temper,
    temper_s,
    temper_e,
    qty,
    unit,
    unit_twl,
    hazardous_yn,
    product_name_usage,
    usage_amount,
    remark,
  } = req.body;


  if (!material_code || !material_name) {
    return res.send(`
            <script>
                alert('자재코드와 자재명은 필수 항목입니다.');
                history.back();
            </script>
        `);
  }

  try {

    // 중복 체크 
    const [existing] = await db_query(
        `SELECT material_type
        FROM ${TABLE.TB_MATERIAL}
        WHERE material_code = ?
        LIMIT 1`,
        [material_code]
    );

    if (existing.length > 0) {
        const existing_type = existing[0].material_type;
        return res.send(`
          <script>
            alert('이미 ${existing_type}에 등록된 자재코드입니다. (${material_code})');
            history.back();
          </script>
      `);
    }

    await db_query(
      `
            INSERT INTO ${TABLE.TB_MATERIAL} (
                material_code,
                material_name,
                description,
                material_type,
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
                spec,
                spec2,
                temper,
                temper_s,
                temper_e,
                qty,
                unit,
                unit_twl,
                hazardous_yn,
                product_name_usage,
                usage_amount,
                remark,
                created_user_id
            ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
            `,
      [
        material_code,
        material_name,
        description || null,
        current_type,
        material_en_name || null,
        m_type || null,
        alloy || null,
        shape || null,
        ui || null,
        od || null,
        wt || null,
        t || null,
        w || null,
        l || null,
        spec || null,
        spec2 || null,
        temper || null,
        temper_s || null,
        temper_e || null,
        qty || 0,
        unit || "EA",
        unit_twl || "T/W/L",
        hazardous_yn || "N",
        product_name_usage || null,
        usage_amount || null,
        remark || null,
        req?.user?.id ?? "system",
      ]
    );

    return res.send(`
            <script>
                alert('✅ ${current_type}가 등록되었습니다.');
                window.location.href='/materials?type=${encodeURIComponent(current_type)}';
            </script>
        `);
  } catch (err) {
    logError(err);
    
    return res.send(`
            <script>
                alert('❌ 자재 등록 중 오류가 발생했습니다.');
                history.back();
            </script>
        `);
  }
};

/** 수정 페이지 */
export const renderMaterialUpdate = async (req, res) => {
  const { id } = req.params;
  const { type } = req.query;

  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_MATERIAL} WHERE id = ?`, [id]);

  if (rows.length === 0) {
    return res.status(404).send(`<script>alert('해당 자재 정보를 찾을 수 없습니다.'); history.back();</script>`);
  }

  const material = rows[0];
  const current_type =
    type && Object.values(MATERIAL_TYPE).includes(type) ? type : material.material_type || MATERIAL_TYPE.원자재;

  return res.render(VIEW_MAP[current_type].upd, {
    title: `기준정보 - ${current_type} 수정`,
    material,
    currentType: current_type,
    MATERIAL_TYPE,
  });
};

/** 수정 처리 */
export const updateMaterial = async (req, res) => {
  const { id } = req.params;
  const { type } = req.query;

  const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

  const {
    material_name,
    description,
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
    spec,
    spec2,
    temper,
    temper_s,
    temper_e,
    qty,
    unit,
    unit_twl,
    hazardous_yn,
    product_name_usage,
    usage_amount,
    remark,
  } = req.body;

  if (!material_name) {
    return res.send(`
            <script>
                alert('자재명은 필수 항목입니다.');
                history.back();
            </script>
        `);
  }

  try {
    await db_query(
      `
            UPDATE ${TABLE.TB_MATERIAL}
            SET
                material_name = ?,
                description = ?,
                material_en_name = ?,
                m_type = ?,
                alloy = ?,
                shape = ?,
                ui = ?,
                od = ?,
                wt = ?,
                t = ?,
                w = ?,
                l = ?,
                spec = ?,
                spec2 = ?,
                temper = ?,
                temper_s = ?,
                temper_e = ?,
                qty = ?,
                unit = ?,
                unit_twl = ?,
                hazardous_yn = ?,
                product_name_usage = ?,
                usage_amount = ?,
                remark = ?,
                updated_user_id = ?
            WHERE id = ?
            `,
      [
        material_name,
        description || null,
        material_en_name || null,
        m_type || null,
        alloy || null,
        shape || null,
        ui || null,
        od || null,
        wt || null,
        t || null,
        w || null,
        l || null,
        spec || null,
        spec2 || null,
        temper || null,
        temper_s || null,
        temper_e || null,
        qty || 0,
        unit || "EA",
        unit_twl || "",
        hazardous_yn || "N",
        product_name_usage || null,
        usage_amount || null,
        remark || null,
        req?.user?.id ?? "system",
        id,
      ]
    );

    return res.send(`
            <script>
                alert('✅ ${current_type} 정보가 수정되었습니다.');
                window.location.href='/materials?type=${encodeURIComponent(current_type)}';
            </script>
        `);
  } catch (err) {
    logError(err);
    return res.send(`
            <script>
                alert('❌ 수정 중 오류가 발생했습니다.');
                history.back();
            </script>
        `);
  }
};

/** 삭제 */
export const batchDeleteMaterials = async (req, res) => {
  const { type } = req.query;
  const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

  const ids = req.body.delete_ids || [];
  const id_array = Array.isArray(ids) ? ids : [ids];

  if (id_array.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_MATERIAL} WHERE id IN (?)`, [id_array]);
  }

  return res.send(
    `<script>alert('선택된 자재가 삭제되었습니다.'); window.location.href='/materials?type=${encodeURIComponent(
      current_type
    )}';</script>`
  );
};

/** 엑셀 업로드 (원자재/하드웨어) */
export const uploadBasicMaterialExcel = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { type } = req.query;
    const current_type = type && Object.values(MATERIAL_TYPE).includes(type) ? type : MATERIAL_TYPE.원자재;

    const file = req.file;
    if (!file) {
      conn.release();
      return res.status(400).json({ success: false, message: "파일이 업로드되지 않았습니다." });
    }

    // 메모리 버퍼에서 워크북 로드
    const workbook = XLSX.read(file.buffer, {
      type: "buffer",
      cellDates: true,
    });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];

    // 시트 데이터를 JSON으로 변환
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

    if (rows.length === 0) {
      conn.release();
      return res.json({ success: false, message: "업로드할 데이터가 없습니다." });
    }

    // 열 매핑 (엑셀 헤더 -> DB 필드) - 자재 타입별 분기
    const parsed = rows.map((r, idx) => {
      const material_code = String(r["자재코드"] ?? "").trim();
      const material_name = String(r["MATERIAL"] ?? "").trim();
      const unit = String(r["단위"] ?? "").trim();

      if (current_type === MATERIAL_TYPE.하드웨어) {
        // 하드웨어: 자재코드, MATERIAL, 단위, Description
        const description = String(r["Description"] ?? "").trim();

        return {
          material_code,
          material_name,
          description,
          unit,
          row_index: idx + 2,
        };
      } else {
        // 원자재: 기존 16개 컬럼
        const m_type = String(r["M-TYPE"] ?? "").trim();
        const alloy = String(r["ALLOY"] ?? "").trim();
        const temper = String(r["TEMPER"] ?? "").trim();
        const shape = String(r["SHAPE"] ?? "").trim();
        const spec = String(r["SPEC(1)"] ?? "").trim();
        const spec2 = String(r["SPEC(2)"] ?? "").trim();
        const ui = String(r["UI"] ?? "").trim();
        const od = String(r["OD"] ?? "").trim();
        const wt = String(r["WT"] ?? "").trim();
        const t = String(r["T"] ?? "").trim();
        const w = String(r["W"] ?? "").trim();
        const l = String(r["L"] ?? "").trim();
        const unit_twl = String(r["단위(T/W/L)"] ?? "").trim();

        return {
          material_code,
          material_name,
          m_type,
          alloy,
          temper,
          shape,
          spec,
          spec2,
          ui,
          od,
          wt,
          t,
          w,
          l,
          unit,
          unit_twl,
          row_index: idx + 2,
        };
      }
    });

    // 유효성 검사 오류 목록
    const errors = [];

    // 자재코드 중복 체크용 Set (엑셀 내 중복 방지)
    const materialCodeSet = new Set();

    // 1단계: 유효성 검사 (전체 데이터)
    for (const p of parsed) {
      // 필수값 검사 - 자재코드
      if (!p.material_code) {
        errors.push({ row: p.row_index, reason: "자재코드는 필수값입니다." });
        continue;
      }

      // 필수값 검사 - MATERIAL
      if (!p.material_name) {
        errors.push({ row: p.row_index, reason: "MATERIAL은 필수값입니다." });
        continue;
      }

      // 엑셀 내 자재코드 중복 체크
      if (materialCodeSet.has(p.material_code)) {
        errors.push({ row: p.row_index, reason: `엑셀 내 중복된 자재코드입니다. (${p.material_code})` });
        continue;
      }
      materialCodeSet.add(p.material_code);

      // DB 중복 확인
      const [existing] = await db_query(`SELECT material_code FROM ${TABLE.TB_MATERIAL} WHERE material_code = ?`, [
        p.material_code,
      ]);
      if (existing.length > 0) {
        errors.push({ row: p.row_index, reason: `이미 등록된 자재코드입니다. (${p.material_code})` });
        continue;
      }

      // 유효성 검사 통과 표시
      p.validated = true;
    }

    // 유효성 검사 실패 시 오류 반환 (트랜잭션 시작 전)
    if (errors.length > 0) {
      conn.release();
      const errorMessages = errors.map((e) => `${e.row}행: ${e.reason}`).join("\n");
      return res.json({
        success: false,
        message: `유효성 검사 실패로 전체 업로드가 취소되었습니다.\n\n${errorMessages}`,
        errors,
      });
    }

    // 유효성 검사 통과한 항목만 필터링
    const validItems = parsed.filter((p) => p.validated);

    // 2단계: 트랜잭션 시작 및 데이터 삽입
    await conn.beginTransaction();

    let insertedCount = 0;
    for (const p of validItems) {
      if (current_type === MATERIAL_TYPE.하드웨어) {
        // 하드웨어: 4개 필드만 INSERT
        await conn.query(
          `INSERT INTO ${TABLE.TB_MATERIAL} (
            material_code,
            material_name,
            description,
            material_type,
            unit,
            created_user_id
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            p.material_code,
            p.material_name,
            p.description || null,
            current_type,
            p.unit || "EA",
            req?.user?.id ?? "system",
          ]
        );
      } else {
        // 원자재: 기존 18개 필드 INSERT
        await conn.query(
          `INSERT INTO ${TABLE.TB_MATERIAL} (
            material_code,
            material_name,
            material_type,
            m_type,
            alloy,
            temper,
            shape,
            spec,
            spec2,
            ui,
            od,
            wt,
            t,
            w,
            l,
            unit,
            unit_twl,
            created_user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.material_code,
            p.material_name,
            current_type,
            p.m_type || null,
            p.alloy || null,
            p.temper || null,
            p.shape || null,
            p.spec || null,
            p.spec2 || null,
            p.ui || null,
            p.od || null,
            p.wt || null,
            p.t || null,
            p.w || null,
            p.l || null,
            p.unit || "EA",
            p.unit_twl || null,
            req?.user?.id ?? "system",
          ]
        );
      }
      insertedCount++;
    }

    await conn.commit();
    conn.release();

    return res.json({
      success: true,
      message: `✅ ${insertedCount}건의 ${current_type} 데이터가 성공적으로 등록되었습니다.`,
      count: insertedCount,
    });
  } catch (err) {
    await conn.rollback();
    conn.release();

    await logError({
      message: "엑셀 업로드 처리 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "엑셀 업로드 중 오류가 발생했습니다." });
  }
};
