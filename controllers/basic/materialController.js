import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllMaterials = async (req, res) => {
  const { material_code, material_name, material_type } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_MATERIAL} WHERE 1=1`;
  const params = [];

  if (material_code?.trim()) {
    query += " AND material_code LIKE ?";
    params.push(`%${material_code.trim()}%`);
  }
  if (material_name?.trim()) {
    query += " AND material_name LIKE ?";
    params.push(`%${material_name.trim()}%`);
  }
  if (material_type?.trim()) {
    query += " AND material_type = ?";
    params.push(material_type.trim());
  }

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/자재정보", {
    title: "기준정보 - 자재정보",
    materials: rows,
    filters: { material_code, material_name, material_type },
  });
};

/** 🆕 등록 페이지 */
export const renderMaterialInsert = (req, res) => {
  res.render("pages/기준정보/자재정보_INS", {
    title: "기준정보 - 자재등록",
  });
};

/** 🆕 등록 처리 */
export const insertMaterial = async (req, res) => {
  const {
    material_code,
    material_name,
    material_en_name,
    material_type,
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
    await db_query(
      `
      INSERT INTO ${TABLE.TB_MATERIAL} (
        material_code, material_name, material_en_name, material_type,
        m_type, alloy, shape, ui,
        od, wt, t, w, l,
        spec, spec2,
        temper, temper_s, temper_e,
        remark, created_user_id
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `,
      [
        material_code,
        material_name,
        material_en_name,
        material_type,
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
        remark,
        req?.user?.id ?? "system",
      ]
    );

    return res.send(`
      <script>
        alert('✅ 자재가 등록되었습니다.');
        window.location.href='/materials';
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


/** ✏️ 수정 페이지 */
export const renderMaterialUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_MATERIAL} WHERE id = ?`, [id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 자재 정보를 찾을 수 없습니다.'); history.back();</script>`);

  return res.render("pages/기준정보/자재정보_UPD", {
    title: "기준정보 - 자재수정",
    material: rows[0],
  });
};

/** ✏️ 수정 처리 */
export const updateMaterial = async (req, res) => {
  const { id } = req.params;

  const {
    material_name,
    material_en_name,
    material_type,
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
        material_en_name = ?,
        material_type = ?,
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
        remark = ?,
        updated_user_id = ?
      WHERE id = ?
      `,
      [
        material_name,
        material_en_name,
        material_type,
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
        remark,
        req?.user?.id ?? "system",
        id,
      ]
    );

    return res.send(`
      <script>
        alert('✅ 자재 정보가 수정되었습니다.');
        window.location.href='/materials';
      </script>
    `);
  } catch (err) {
    logError(err);
    return res.send(`
      <script>
        alert('❌ 수정 중 오류가 발생했습니다.');
        history.back();
      </cript>
    `);
  }
};


/** 🗑 삭제 */
export const batchDeleteMaterials = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_MATERIAL} WHERE id IN (?)`, [idArray]);
  }

  return res.send(`<script>alert('🗑️ 선택된 자재가 삭제되었습니다.'); window.location.href='/materials';</script>`);
};
