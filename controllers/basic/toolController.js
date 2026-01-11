import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

/** 📋 치공구 목록 조회 + 검색 */
export const getAllTools = async (req, res) => {
  const { tool_code, tool_number, property } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_TOOL} WHERE 1=1`;
  const params = [];

  if (tool_code?.trim()) {
    query += " AND tool_code LIKE ?";
    params.push(`%${tool_code.trim()}%`);
  }
  if (tool_number?.trim()) {
    query += " AND tool_number LIKE ?";
    params.push(`%${tool_number.trim()}%`);
  }
  if (property?.trim()) {
    query += " AND property LIKE ?";
    params.push(`%${property.trim()}%`);
  }

  query += " ORDER BY created_at DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/치공구정보", {
    title: "기준정보 - 치공구정보",
    tools: rows,
    filters: { tool_code, tool_number, property },
  });
};

/** 🆕 등록 페이지 */
export const renderToolInsert = (req, res) => {
  res.render("pages/기준정보/치공구정보_INS", {
    title: "기준정보 - 치공구등록",
  });
};

/** 🆕 등록 처리 */
export const insertTool = async (req, res) => {
  const { oper, tool_number, customer_tool_number, tool_code, property, remark } = req.body;

  if (!tool_code || !tool_number) {
    return res.send(`
      <script>
        alert('Tool Code와 Tool Number는 필수 항목입니다.');
        history.back();
      </script>
    `);
  }

  try {
    // 중복 체크
    const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_TOOL} WHERE tool_code = ?`, [tool_code]);
    if (existing.length > 0) {
      return res.send(`
        <script>
          alert('이미 존재하는 Tool Code입니다.');
          history.back();
        </script>
      `);
    }

    await db_query(
      `INSERT INTO ${TABLE.TB_TOOL} (oper, tool_number, customer_tool_number, tool_code, property, remark, created_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [oper, tool_number, customer_tool_number, tool_code, property, remark, req?.user?.id ?? "system"]
    );

    return res.send(`
      <script>
        alert('✅ 치공구가 등록되었습니다.');
        window.location.href='/tools';
      </script>
    `);
  } catch (err) {
    logError(err);
    return res.send(`
      <script>
        alert('❌ 치공구 등록 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** ✏️ 수정 페이지 */
export const renderToolUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_TOOL} WHERE id = ?`, [id]);
  if (rows.length === 0) {
    return res.status(404).send(`<script>alert('해당 치공구 정보를 찾을 수 없습니다.'); history.back();</script>`);
  }

  return res.render("pages/기준정보/치공구정보_UPD", {
    title: "기준정보 - 치공구수정",
    tool: rows[0],
  });
};

/** ✏️ 수정 처리 */
export const updateTool = async (req, res) => {
  const { id } = req.params;
  const { oper, tool_number, customer_tool_number, tool_code, property, remark } = req.body;

  if (!tool_code || !tool_number) {
    return res.send(`
      <script>
        alert('Tool Code와 Tool Number는 필수 항목입니다.');
        history.back();
      </script>
    `);
  }

  try {
    // 중복 체크 (자기 자신 제외)
    const [existing] = await db_query(`SELECT id FROM ${TABLE.TB_TOOL} WHERE tool_code = ? AND id != ?`, [
      tool_code,
      id,
    ]);
    if (existing.length > 0) {
      return res.send(`
        <script>
          alert('이미 존재하는 Tool Code입니다.');
          history.back();
        </script>
      `);
    }

    await db_query(
      `UPDATE ${TABLE.TB_TOOL}
       SET oper = ?, tool_number = ?, customer_tool_number = ?, tool_code = ?, property = ?, remark = ?, updated_user_id = ?
       WHERE id = ?`,
      [oper, tool_number, customer_tool_number, tool_code, property, remark, req?.user?.id ?? "system", id]
    );

    return res.send(`
      <script>
        alert('✅ 치공구가 수정되었습니다.');
        window.location.href='/tools';
      </script>
    `);
  } catch (err) {
    logError(err);
    return res.send(`
      <script>
        alert('❌ 치공구 수정 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

/** 🗑️ 일괄 삭제 */
export const batchDeleteTools = async (req, res) => {
  const { ids } = req.body;

  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.send(`
      <script>
        alert('삭제할 항목을 선택하세요.');
        history.back();
      </script>
    `);
  }

  try {
    const placeholders = ids.map(() => "?").join(",");
    await db_query(`DELETE FROM ${TABLE.TB_TOOL} WHERE id IN (${placeholders})`, ids);

    return res.send(`
      <script>
        alert('✅ 선택된 치공구가 삭제되었습니다.');
        window.location.href='/tools';
      </script>
    `);
  } catch (err) {
    logError(err);
    return res.send(`
      <script>
        alert('❌ 치공구 삭제 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};
