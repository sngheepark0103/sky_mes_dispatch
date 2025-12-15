import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/** 📋 목록 조회 + 검색 */
export const getAllProcesses = async (req, res) => {
  const { process_code, process_name, work_center } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_PROCESS} WHERE 1=1`;
  const params = [];

  // if (process_code?.trim()) {
  //   query += " AND process_code LIKE ?";
  //   params.push(`%${process_code.trim()}%`);
  // }
  // if (process_name?.trim()) {
  //   query += " AND process_name LIKE ?";
  //   params.push(`%${process_name.trim()}%`);
  // }
  // if (work_center?.trim()) {
  //   query += " AND work_center LIKE ?";
  //   params.push(`%${work_center.trim()}%`);
  // }

  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/공정정보", {
    title: "기준정보 - 공정정보",
    processes: rows,
    filters: { process_code, process_name, work_center },
  });
};

/** 🆕 등록 페이지 */
export const renderProcessInsert = (req, res) => {
  res.render("pages/기준정보/공정정보_INS", {
    title: "기준정보 - 공정등록",
  });
};

/** 🆕 등록 처리 */
export const insertProcess = async (req, res) => {
  const { process_code, process_name, description } = req.body;

  if (!process_code || !process_name) {
    return res.send(`
        <script>
          alert('공정코드와 공정명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
  }
  const [rows] = await db_query("select * from " + TABLE.TB_PROCESS + " where process_code = ?", [process_code]);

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
      INSERT INTO ${TABLE.TB_PROCESS}
        (process_code, process_name, description, created_user_id)
      VALUES (?, ?, ?, ?)
      `,
    [process_code, process_name, description, req?.user?.id ?? "test_user"]
  );

  return res.send(`
      <script>
        alert('✅ 공정이 등록되었습니다.');
        window.location.href='/processes';
      </script>
    `);
};

/** ✏️ 수정 페이지 */
export const renderProcessUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_PROCESS} WHERE id = ?`, [id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 공정 정보를 찾을 수 없습니다.'); history.back();</script>`);

  return res.render("pages/기준정보/공정정보_UPD", {
    title: "기준정보 - 공정수정",
    process: rows[0],
  });
};

/** ✏️ 수정 처리 */
export const updateProcess = async (req, res) => {
  const { id } = req.params;
  const { process_name, description } = req.body;

  await db_query(
    `
      UPDATE ${TABLE.TB_PROCESS}
      SET process_name=?, description=?, updated_user_id=?
      WHERE id=?
      `,
    [process_name, description, req?.user?.id ?? "test_user", id]
  );

  return res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/processes';
      </script>
    `);
};

/** 🗑 삭제 */
export const batchDeleteProcesses = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    await db_query(`DELETE FROM ${TABLE.TB_PROCESS} WHERE id IN (?)`, [idArray]);
  }

  return res.send(`<script>alert('🗑️ 선택된 공정이 삭제되었습니다.'); window.location.href='/processes';</script>`);
};
