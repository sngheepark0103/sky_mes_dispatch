import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllFacilities = async (req, res) => {
  try {
    const { facility_code, facility_name, facility_type, location } = req.query;

    let query = "SELECT * FROM facility_info WHERE 1=1";
    const params = [];

    if (facility_code && facility_code.trim() !== "") {
      query += " AND facility_code LIKE ?";
      params.push(`%${facility_code.trim()}%`);
    }
    if (facility_name && facility_name.trim() !== "") {
      query += " AND facility_name LIKE ?";
      params.push(`%${facility_name.trim()}%`);
    }
    if (facility_type && facility_type.trim() !== "") {
      query += " AND facility_type LIKE ?";
      params.push(`%${facility_type.trim()}%`);
    }
    if (location && location.trim() !== "") {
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
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.query,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('설비 목록 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🆕 등록 페이지 */
export const renderFacilityInsert = (req, res) => {
  res.render("pages/기준정보/설비정보_INS", {
    title: "기준정보 - 설비등록",
  });
};

/** 🆕 등록 처리 */
export const insertFacility = async (req, res) => {
  try {
    const { facility_code, facility_name } = req.body;

    if (!facility_code || !facility_name) {
      return res.send(`
        <script>
          alert('설비코드와 설비명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `INSERT INTO facility_info (facility_code, facility_name, created_at)
       VALUES (?, ?, NOW())`,
      [facility_code, facility_name]
    );

    res.send(`
      <script>
        alert('등록 완료');
        window.location.href='/facilities';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "설비 등록 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('설비 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 */
export const renderFacilityUpdate = async (req, res) => {
  try {
    const { facility_id } = req.params;
    const [rows] = await pool.query("SELECT * FROM facility_info WHERE facility_id = ?", [facility_id]);
    if (rows.length === 0) return res.status(404).send("데이터 없음");

    res.render("pages/기준정보/설비정보_UPD", {
      title: "기준정보 - 설비수정",
      facility: rows[0],
    });
  } catch (err) {
    await logError({
      message: "설비 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.params,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('설비 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 처리 */
export const updateFacility = async (req, res) => {
  try {
    const { facility_code, facility_name, facility_type, location, manufacturer, model_name } = req.body;

    await pool.query(
      `UPDATE facility_info
       SET facility_code=?, facility_name=?, facility_type=?, location=?, manufacturer=?, model_name=?
       WHERE facility_id=?`,
      [facility_code, facility_name, facility_type, location, manufacturer, model_name, facility_id]
    );

    res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/facilities';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "설비 수정 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('설비 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteFacilities = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    if (ids.length > 0) {
      await pool.query("DELETE FROM facility_info WHERE facility_id IN (?)", [ids]);
    }
    res.send(`<script>alert('삭제 완료'); window.location.href='/facilities';</script>`);
  } catch (err) {
    await logError({
      message: "설비 삭제 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('설비 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
