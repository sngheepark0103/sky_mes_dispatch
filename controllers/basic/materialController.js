import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllMaterials = async (req, res) => {
  try {
    const { material_code, material_name, material_type } = req.query;

    let query = "SELECT * FROM material_info WHERE 1=1";
    const params = [];

    if (material_code && material_code.trim() !== "") {
      query += " AND material_code LIKE ?";
      params.push(`%${material_code.trim()}%`);
    }
    if (material_name && material_name.trim() !== "") {
      query += " AND material_name LIKE ?";
      params.push(`%${material_name.trim()}%`);
    }
    if (material_type && material_type.trim() !== "") {
      query += " AND material_type = ?";
      params.push(material_type.trim());
    }

    query += " ORDER BY no DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/자재정보", {
      title: "기준정보 - 자재정보",
      materials: rows,
      filters: { material_code, material_name, material_type },
    });
  } catch (err) {
    await logError({
      message: "자재 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.query,
      stack: err?.stack,
    });
    return res.status(500).send(`
      <script>
        alert('자재 목록 조회 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🆕 등록 페이지 */
export const renderMaterialInsert = (req, res) => {
  res.render("pages/기준정보/자재정보_INS", {
    title: "기준정보 - 자재등록",
  });
};

/** 🆕 등록 처리 */
export const insertMaterial = async (req, res) => {
  try {
    const { material_code, material_name, material_type, unit, spec, unit_price } = req.body;

    if (!material_code || !material_name) {
      return res.send(`
        <script>
          alert('자재코드와 자재명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `INSERT INTO material_info (material_code, material_name, material_type, unit, spec, unit_price)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [material_code, material_name, material_type, unit, spec, unit_price || 0]
    );

    res.send(`<script>alert('등록 완료'); window.location.href='/materials';</script>`);
  } catch (err) {
    await logError({
      message: "자재 등록 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('자재 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 */
export const renderMaterialUpdate = async (req, res) => {
  const { no } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM material_info WHERE no = ?", [no]);
    if (rows.length === 0) return res.send("데이터 없음");

    res.render("pages/기준정보/자재정보_UPD", {
      title: "기준정보 - 자재수정",
      material: rows[0],
    });
  } catch (err) {
    await logError({
      message: "자재 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.params,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('자재 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 처리 */
export const updateMaterial = async (req, res) => {
  const { no } = req.params;
  try {
    const { material_code, material_name, material_type, unit, spec, unit_price } = req.body;

    await pool.query(
      `UPDATE material_info
       SET material_code=?, material_name=?, material_type=?, unit=?, spec=?, unit_price=?
       WHERE no=?`,
      [material_code, material_name, material_type, unit, spec, unit_price || 0, no]
    );

    res.send(`<script>alert('수정 완료'); window.location.href='/materials';</script>`);
  } catch (err) {
    await logError({
      message: "자재 수정 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('자재 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteMaterials = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    if (ids.length > 0) {
      await pool.query("DELETE FROM material_info WHERE no IN (?)", [ids]);
    }
    res.send(`<script>alert('삭제 완료'); window.location.href='/materials';</script>`);
  } catch (err) {
    await logError({
      message: "자재 삭제 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('자재 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
