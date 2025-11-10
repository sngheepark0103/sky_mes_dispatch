import pool from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 목록 조회 + 검색 */
export const getAllProcesses = async (req, res) => {
  try {
    const { process_code, process_name, work_center } = req.query;

    let query = "SELECT * FROM process_info WHERE 1=1";
    const params = [];

    if (process_code && process_code.trim() !== "") {
      query += " AND process_code LIKE ?";
      params.push(`%${process_code.trim()}%`);
    }
    if (process_name && process_name.trim() !== "") {
      query += " AND process_name LIKE ?";
      params.push(`%${process_name.trim()}%`);
    }
    if (work_center && work_center.trim() !== "") {
      query += " AND work_center LIKE ?";
      params.push(`%${work_center.trim()}%`);
    }

    query += " ORDER BY no DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/공정정보", {
      title: "기준정보 - 공정정보",
      processes: rows,
      filters: { process_code, process_name, work_center },
    });
  } catch (err) {
    await logError({
      message: "공정 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.query,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('공정 목록 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🆕 등록 페이지 */
export const renderProcessInsert = (req, res) => {
  res.render("pages/기준정보/공정정보_INS", {
    title: "기준정보 - 공정등록",
  });
};

/** 🆕 등록 처리 */
export const insertProcess = async (req, res) => {
  try {
    const { process_code, process_name, detail_content, std_time_min, work_center } = req.body;

    if (!process_code || !process_name) {
      return res.send(`
        <script>
          alert('공정코드와 공정명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `INSERT INTO process_info (process_code, process_name, detail_content, std_time_min, work_center)
       VALUES (?, ?, ?, ?, ?)`,
      [process_code, process_name, detail_content, std_time_min || 0, work_center]
    );

    res.send(`
      <script>
        alert('등록 완료');
        window.location.href='/processes';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "공정 등록 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('공정 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 */
export const renderProcessUpdate = async (req, res) => {
  const { no } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM process_info WHERE no = ?", [no]);
    if (rows.length === 0) return res.send("데이터 없음");

    res.render("pages/기준정보/공정정보_UPD", {
      title: "기준정보 - 공정수정",
      process: rows[0],
    });
  } catch (err) {
    await logError({
      message: "공정 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.params,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('공정 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 처리 */
export const updateProcess = async (req, res) => {
  const { no } = req.params;
  try {
    const { process_code, process_name, detail_content, std_time_min, work_center } = req.body;

    await pool.query(
      `UPDATE process_info
       SET process_code=?, process_name=?, detail_content=?, std_time_min=?, work_center=?
       WHERE no=?`,
      [process_code, process_name, detail_content, std_time_min || 0, work_center, no]
    );

    res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/processes';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "공정 수정 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('공정 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteProcesses = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    if (ids.length > 0) {
      await pool.query("DELETE FROM process_info WHERE no IN (?)", [ids]);
    }
    res.send(`<script>alert('삭제 완료'); window.location.href='/processes';</script>`);
  } catch (err) {
    await logError({
      message: "공정 삭제 오류: " + (err?.message ?? String(err)),
      url: req?.originalUrl,
      userName: req?.user ? req.user.name || req.user.username : null,
      ip: req?.ip,
      queryText: req?.body,
      stack: err?.stack,
    });
    return res.status(500).send(`<script>alert('공정 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};
