import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/** 📋 조립 공정 목록 조회 + 검색 */
export const getAllAssmProcesses = async (req, res) => {
  const { process_code, process_name } = req.query;

  let query = `SELECT
      p.*,
      created_user.user_name AS created_user_name,
      updated_user.user_name AS updated_user_name
    FROM ${TABLE.TB_ASSM_PROCESS} AS p
      LEFT JOIN ${TABLE.TB_USER_INFO} AS created_user ON p.created_user_id = created_user.user_id
      LEFT JOIN ${TABLE.TB_USER_INFO} AS updated_user ON p.updated_user_id = updated_user.user_id
    WHERE 1=1`;
  const params = [];

  if (process_code?.trim()) {
    query += " AND p.process_code LIKE ?";
    params.push(`%${process_code.trim()}%`);
  }
  if (process_name?.trim()) {
    query += " AND p.process_name LIKE ?";
    params.push(`%${process_name.trim()}%`);
  }

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/조립공정정보", {
    title: "기준정보 - 조립 공정정보",
    processes: rows,
    filters: { process_code, process_name },
  });
};

/** 🆕 조립 공정 등록 페이지 */
export const renderAssmProcessInsert = async (req, res) => {
  // 전체 문서 목록 (연결용)
  const [allDocs] = await db_query(`SELECT * FROM ${TABLE.TB_DOCUMENT} ORDER BY document_code`);

  res.render("pages/기준정보/조립공정정보_INS", {
    title: "기준정보 - 조립 공정등록",
    allDocs,
    login_user_name: req?.user?.user_name || req?.user?.name || req?.user?.username || req?.session?.user?.user_name || req?.session?.user?.name || req?.session?.user?.username || req?.user?.user_id || req?.user?.id || req?.session?.user?.user_id || req?.session?.user?.id || "",
  });
};

/** 🆕 조립 공정 등록 처리 */
export const insertAssmProcess = async (req, res) => {
  const { process_code, process_name, description, daily_capacity } = req.body;
  let { document_ids, document_remarks } = req.body;

  const login_user_id = req?.user?.user_id || req?.user?.id || req?.session?.user?.user_id || req?.session?.user?.id || "system";

  if (!process_code || !process_name) {
    return res.send(`
        <script>
          alert('공정코드와 공정명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }
  const [rows] = await db_query("select * from " + TABLE.TB_ASSM_PROCESS + " where process_code = ?", [process_code]);

  if (rows.length > 0) {
    return res.send(`
        <script>
          alert('이미 존재하는 공정코드입니다. 다른 코드로 입력해주세요.');
          history.back();
        </script>
      `);
  }

  await db_query(
    `
      INSERT INTO ${TABLE.TB_ASSM_PROCESS}
        (process_code, process_name, description, daily_capacity, created_user_id)
      VALUES (?, ?, ?, ?, ?)
      `,
    [process_code, process_name, description, daily_capacity || 0, login_user_id]
  );

  // 문서 연결 처리
  if (document_ids) {
    const docIdArray = Array.isArray(document_ids) ? document_ids : [document_ids];
    const docRemarkArray = Array.isArray(document_remarks) ? document_remarks : [document_remarks];

    for (let i = 0; i < docIdArray.length; i++) {
      if (docIdArray[i]) {
        await db_query(
          `INSERT INTO ${TABLE.TB_ASSM_PROCESS_DOCUMENT} (process_code, document_id, remark, created_user_id)
           VALUES (?, ?, ?, ?)`,
          [process_code, docIdArray[i], docRemarkArray[i] || "", login_user_id]
        );
      }
    }
  }

  return res.send(`
      <script>
        alert('✅ 조립 공정이 등록되었습니다.');
        window.location.href='/assm-processes';
      </script>
    `);
};

/** ✏️ 조립 공정 수정 페이지 */
export const renderAssmProcessUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_ASSM_PROCESS} WHERE id = ?`, [id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 조립 공정 정보를 찾을 수 없습니다.'); history.back();</script>`);

  const process = rows[0];

  // 해당 공정에 연결된 문서 목록 조회
  const [linkedDocs] = await db_query(
    `SELECT pd.id as pivot_id, pd.remark as pivot_remark, d.*
     FROM ${TABLE.TB_ASSM_PROCESS_DOCUMENT} pd
     JOIN ${TABLE.TB_DOCUMENT} d ON pd.document_id = d.id
     WHERE pd.process_code = ?`,
    [process.process_code]
  );

  // 전체 문서 목록 (연결용)
  const [allDocs] = await db_query(`SELECT * FROM ${TABLE.TB_DOCUMENT} ORDER BY document_code`);

  return res.render("pages/기준정보/조립공정정보_UPD", {
    title: "기준정보 - 조립 공정수정",
    process,
    linkedDocs,
    allDocs,
    login_user_name: req?.user?.user_name || req?.user?.name || req?.user?.username || req?.session?.user?.user_name || req?.session?.user?.name || req?.session?.user?.username || req?.user?.user_id || req?.user?.id || req?.session?.user?.user_id || req?.session?.user?.id || "",
  });
};

/** ✏️ 조립 공정 수정 처리 */
export const updateAssmProcess = async (req, res) => {
  const { id } = req.params;
  const { process_name, description, daily_capacity } = req.body;

  const login_user_id = req?.user?.user_id || req?.user?.id || req?.session?.user?.user_id || req?.session?.user?.id || "system";

  await db_query(
    `
      UPDATE ${TABLE.TB_ASSM_PROCESS}
      SET process_name=?, description=?, daily_capacity=?, updated_user_id=?
      WHERE id=?
      `,
    [process_name, description, daily_capacity || 0, login_user_id, id]
  );

  return res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/assm-processes';
      </script>
    `);
};

/** 🗑 조립 공정 삭제 */
export const batchDeleteAssmProcesses = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    // 공정코드 조회 후 연결된 문서 관계도 삭제
    const [processes] = await db_query(`SELECT process_code FROM ${TABLE.TB_ASSM_PROCESS} WHERE id IN (?)`, [idArray]);
    const processCodes = processes.map((p) => p.process_code);
    if (processCodes.length > 0) {
      await db_query(`DELETE FROM ${TABLE.TB_ASSM_PROCESS_DOCUMENT} WHERE process_code IN (?)`, [processCodes]);
    }
    await db_query(`DELETE FROM ${TABLE.TB_ASSM_PROCESS} WHERE id IN (?)`, [idArray]);
  }

  return res.send(
    `<script>alert('🗑️ 선택된 조립 공정이 삭제되었습니다.'); window.location.href='/assm-processes';</script>`
  );
};

/** 📎 조립 공정-문서 연결 추가 */
export const addAssmProcessDocument = async (req, res) => {
  const { process_code, document_id, remark } = req.body;

  const login_user_id = req?.user?.user_id || req?.user?.id || req?.session?.user?.user_id || req?.session?.user?.id || "system";

  if (!process_code || !document_id) {
    return res.status(400).json({ success: false, message: "공정코드와 문서ID는 필수입니다." });
  }

  try {
    // 중복 체크
    const [existing] = await db_query(
      `SELECT id FROM ${TABLE.TB_ASSM_PROCESS_DOCUMENT} WHERE process_code = ? AND document_id = ?`,
      [process_code, document_id]
    );
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: "이미 연결된 문서입니다." });
    }

    await db_query(
      `INSERT INTO ${TABLE.TB_ASSM_PROCESS_DOCUMENT} (process_code, document_id, remark, created_user_id)
       VALUES (?, ?, ?, ?)`,
      [process_code, document_id, remark || "", login_user_id]
    );

    return res.json({ success: true, message: "문서가 연결되었습니다." });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/** 🗑 조립 공정-문서 연결 삭제 */
export const removeAssmProcessDocument = async (req, res) => {
  const { pivot_id } = req.body;

  if (!pivot_id) {
    return res.status(400).json({ success: false, message: "삭제할 항목을 선택해주세요." });
  }

  try {
    const idArray = Array.isArray(pivot_id) ? pivot_id : [pivot_id];
    await db_query(`DELETE FROM ${TABLE.TB_ASSM_PROCESS_DOCUMENT} WHERE id IN (?)`, [idArray]);
    return res.json({ success: true, message: "연결이 삭제되었습니다." });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

/** 📋 조립 공정에 연결된 문서 목록 조회 (AJAX) */
export const getAssmProcessDocuments = async (req, res) => {
  const { process_code } = req.params;

  try {
    const [rows] = await db_query(
      `SELECT pd.id as pivot_id, pd.remark as pivot_remark, d.*
       FROM ${TABLE.TB_ASSM_PROCESS_DOCUMENT} pd
       JOIN ${TABLE.TB_DOCUMENT} d ON pd.document_id = d.id
       WHERE pd.process_code = ?
       ORDER BY pd.id ASC`,
      [process_code]
    );
    return res.json({ success: true, data: rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
