import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/* ────────────────────────────────
 📦 전역 테이블명 상수
──────────────────────────────── */
const TB_FACILITY = "tb_facility_info";

/** 📋 설비 목록 조회 + 검색 */
export const getAllFacilities = async (req, res) => {
  try {
    const { facility_code, facility_name, facility_type, location } = req.query;

    let query = `SELECT * FROM ${TB_FACILITY} WHERE 1=1`;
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
    if (location?.trim()) {
      query += " AND location LIKE ?";
      params.push(`%${location.trim()}%`);
    }

    query += " ORDER BY facility_id DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/설비정보", {
      title: "기준정보 - 설비정보",
      facilities: rows,
      filters: { facility_code, facility_name, facility_type, location },
    });
  } catch (err) {
    await logError({
      message: "설비 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.query,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('설비 목록 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🆕 등록 페이지 렌더링 */
export const renderFacilityInsert = (req, res) => {
  res.render("pages/기준정보/설비정보_INS", {
    title: "기준정보 - 설비등록",
  });
};

/** 🆕 설비 등록 처리 */
export const insertFacility = async (req, res) => {
  try {
    const { facility_code, facility_name, facility_type, location, manufacturer, model_name } = req.body;

    if (!facility_code || !facility_name) {
      return res.send(`
        <script>
          alert('설비코드와 설비명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `
      INSERT INTO ${TB_FACILITY}
        (facility_code, facility_name, facility_type, location, manufacturer, model_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NOW())
      `,
      [facility_code, facility_name, facility_type, location, manufacturer, model_name]
    );

    res.send(`
      <script>
        alert('✅ 설비가 등록되었습니다.');
        window.location.href='/facilities';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "설비 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('설비 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 렌더링 */
export const renderFacilityUpdate = async (req, res) => {
  try {
    const { facility_id } = req.params;
    const [rows] = await pool.query(`SELECT * FROM ${TB_FACILITY} WHERE facility_id = ?`, [facility_id]);
    if (rows.length === 0)
      return res.status(404).send(`<script>alert('해당 설비 정보를 찾을 수 없습니다.'); history.back();</script>`);

    res.render("pages/기준정보/설비정보_UPD", {
      title: "기준정보 - 설비수정",
      facility: rows[0],
    });
  } catch (err) {
    await logError({
      message: "설비 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.params,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('설비 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 설비 수정 처리 */
export const updateFacility = async (req, res) => {
  try {
    const { facility_id } = req.params;
    const { facility_code, facility_name, facility_type, location, manufacturer, model_name } = req.body;

    await pool.query(
      `
      UPDATE ${TB_FACILITY}
      SET facility_code=?, facility_name=?, facility_type=?, location=?, manufacturer=?, model_name=?
      WHERE facility_id=?
      `,
      [facility_code, facility_name, facility_type, location, manufacturer, model_name, facility_id]
    );

    res.send(`
      <script>
        alert('✅ 설비 정보가 수정되었습니다.');
        window.location.href='/facilities';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "설비 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('설비 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑️ 선택 삭제 */
export const batchDeleteFacilities = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    const idArray = Array.isArray(ids) ? ids : [ids];

    if (idArray.length > 0) {
      await pool.query(`DELETE FROM ${TB_FACILITY} WHERE facility_id IN (?)`, [idArray]);
    }

    res.send(`<script>alert('🗑️ 선택된 설비가 삭제되었습니다.'); window.location.href='/facilities';</script>`);
  } catch (err) {
    await logError({
      message: "설비 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.body,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('설비 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
