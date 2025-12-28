import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 설비 목록 조회 + 검색 */
export const getAllFacilities = async (req, res) => {
  const { facility_code, facility_name, facility_type, location } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_FACILITY} WHERE 1=1`;
  const params = [];

  if (facility_code?.trim()) {
    query += " AND facility_code LIKE ?";
    params.push(`%${facility_code.trim()}%`);
  }
  if (facility_name?.trim()) {
    query += " AND facility_name LIKE ?";
    params.push(`%${facility_name.trim()}%`);
  }
  if (facility_type?.trim()) {
    query += " AND facility_type LIKE ?";
    params.push(`%${facility_type.trim()}%`);
  }

  const [rows] = await db_query(query, params);

  res.render("pages/기준정보/설비정보", {
    title: "기준정보 - 설비정보",
    facilities: rows,
    filters: { facility_code, facility_name, facility_type },
  });
};

/** 🆕 등록 페이지 렌더링 */
export const renderFacilityInsert = (req, res) => {
  res.render("pages/기준정보/설비정보_INS", {
    title: "기준정보 - 설비등록",
  });
};

/** 🆕 설비 등록 처리 */
export const insertFacility = async (req, res) => {
  const { facility_code, facility_name, facility_type, location, manufacturer, model, daily_capacity } = req.body;

  if (!facility_code || !facility_name) {
    return res.send(`
        <script>
          alert('설비코드와 설비명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }

  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_FACILITY} WHERE facility_code = ?`, [facility_code]);

  if (rows.length > 0) {
    return res.send(`
        <script>  
          alert('이미 존재하는 설비코드입니다.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_FACILITY}
        (facility_code, facility_name, facility_type, location, manufacturer, model, daily_capacity, created_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
    [
      facility_code,
      facility_name,
      facility_type,
      location,
      manufacturer,
      model,
      daily_capacity || 0,
      req?.user?.id ?? "system",
    ]
  );

  return res.send(`
      <script>
        alert('✅ 설비가 등록되었습니다.');
        window.location.href='/facilities';
      </script>
    `);
};

/** ✏️ 수정 페이지 렌더링 */
export const renderFacilityUpdate = async (req, res) => {
  const { facility_id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_FACILITY} WHERE id = ?`, [facility_id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 설비 정보를 찾을 수 없습니다.'); history.back();</script>`);

  return res.render("pages/기준정보/설비정보_UPD", {
    title: "기준정보 - 설비수정",
    facility: rows[0],
  });
};

/** ✏️ 설비 수정 처리 */
export const updateFacility = async (req, res) => {
  const { facility_id } = req.params;
  const { facility_name, facility_type, location, manufacturer, model, daily_capacity } = req.body;

  await db_query(
    `
      UPDATE ${TABLE.TB_FACILITY}
      SET facility_name=?, facility_type=?, location=?, manufacturer=?, model=?, daily_capacity=?, updated_user_id=?
      WHERE id=?
      `,
    [
      facility_name,
      facility_type,
      location,
      manufacturer,
      model,
      daily_capacity || 0,
      req?.user?.id ?? "system",
      facility_id,
    ]
  );

  return res.send(`
      <script>
        alert('✅ 설비 정보가 수정되었습니다.');
        window.location.href='/facilities';
      </script>
    `);
};

/** 🗑️ 선택 삭제 */
export const batchDeleteFacilities = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_FACILITY} WHERE id IN (?)`, [idArray]);
  }

  return res.send(`<script>alert('🗑️ 선택된 설비가 삭제되었습니다.'); window.location.href='/facilities';</script>`);
};
