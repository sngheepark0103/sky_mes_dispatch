import { TABLE} from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";


/** 공지사항 목록 조회 */
export const getAllNoticeList = async (req, res) => {
  const { notice_title, create_name} = req.query;

  let query = `select 
                a.id,
                a.title,
                a.content,  
                a.view_count,
                a.created_at,
                b.user_name
            from ${TABLE.TB_NOTICE} a
            inner join ${TABLE.TB_USER_INFO} b
            on a.created_user_id = b.user_id 
            where 1=1
        `;
  
  
  const params = [];
  if (notice_title?.trim()) {
    query += " AND a.title LIKE ?";
    params.push(`%${notice_title.trim()}%`);
  }
  if (create_name?.trim()) {
    query += " AND b.user_name LIKE ?";
    params.push(`%${create_name.trim()}%`);
  }

  query += "ORDER BY a.created_at DESC";

  const [rows] = await db_query(query, params);
  return res.render("pages/기준정보/공지사항", {
    title: "기준정보 - 공지사항",
    notice_list: rows,
    filters: { notice_title, create_name },
  });
};

/** 공지사항 상세정보 조회 */
export const getAllNoticeViewById = async (req, res) => {

  // 조회수 증가
  await db_query(`UPDATE ${TABLE.TB_NOTICE} SET view_count = view_count + 1 WHERE id = ?`, [req.params.id]);

  let query = `select 
                a.id,
                a.title,
                a.content,
                a.view_count,
                a.created_at,
                b.user_name as user_name
            from ${TABLE.TB_NOTICE} a
            inner join ${TABLE.TB_USER_INFO} b
            on a.created_user_id = b.user_id
            where a.id = ?
        `;
  const [rows] = await db_query(query, [req.params.id]);

  return res.render("pages/기준정보/공지사항_상세", {
    title: "기준정보 - 공지사항 상세",
    notice: rows[0],
  });
};

/** 공지사항 상세정보 조회 메인전용 */
export const getAllNoticeDetailViewById = async (req, res) => {

  // 조회수 증가
  await db_query(`UPDATE ${TABLE.TB_NOTICE} SET view_count = view_count + 1 WHERE id = ?`, [req.params.id]);

  let query = `select 
                a.id,
                a.title,
                a.content,
                a.view_count,
                a.created_at,
                b.user_name as user_name
            from ${TABLE.TB_NOTICE} a
            inner join ${TABLE.TB_USER_INFO} b
            on a.created_user_id = b.user_id
            where a.id = ?
        `;
  const [rows] = await db_query(query, [req.params.id]);

  return res.render("pages/기준정보/공지사항_메인", {
    title: "기준정보 - 공지사항 메인",
    notice: rows[0],
  });
};

/** 공지사항 등록 */
export const renderNoticeInsert = async (req, res) => {

  return res.render("pages/기준정보/공지사항_INS", {
    title: "기준정보 - 공지사항",
  });
}
/** 등록 처리 */
export const insertNotice = async (req, res) => {
  try {
    const { title, content } = req.body;
    const created_user_id = req.session?.user?.id;

    let query = `INSERT INTO ${TABLE.TB_NOTICE} (title, content, created_user_id) VALUES (?, ?, ?)`;
    const params = [title, content, created_user_id];

    await db_query(
      query,
      params
    );
    return res.send(`
            <script>
                alert('✅ 글이 등록되었습니다.');
                window.location.href='/notice';
            </script>
        `);
  } catch (err) {
    await logError({
      message: "공지사항 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.session?.user?.name || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('공지사항 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 공지사항 삭제 */
export const batchDeleteNotice = async (req, res) => {
 
  try {
    const ids = req.body.delete_ids || [];
    const id_array = Array.isArray(ids) ? ids : [ids];

    await db_query(`DELETE FROM ${TABLE.TB_NOTICE} WHERE id IN (?)`, [id_array]);

    return res.send(`<script>alert('선택된 공지사항이 삭제되었습니다.'); window.location.href='/notice';</script>`);

  } catch (err) {
    await logError({
      message: "공지사항 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.session?.user?.name || null,
      ip: req.ip,
      stack: err.stack,
    });

    return res.send(`<script>alert('공지사항 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
  
};

/** ✏️ 수정 페이지 */
export const renderNoticeUpdate = async (req, res) => {
  const { id } = req.params;
  let query = `SELECT
                a.id,
                a.title,
                a.content,
                a.view_count,
                a.created_at,
                b.user_name
            FROM ${TABLE.TB_NOTICE} a
            INNER JOIN ${TABLE.TB_USER_INFO} b ON a.created_user_id = b.user_id
            WHERE a.id = ?`;

  const [rows] = await db_query(query, [id]);
  
  if (rows[0].user_name !== req.session?.user?.name) {
    return res.status(403).send(`<script>alert('작성자만 수정할 수 있습니다.'); history.back();</script>`);
  }

  if (rows.length === 0) {
    return res.status(404).send(`<script>alert('해당 공지사항 정보를 찾을 수 없습니다.'); history.back();</script>`);
  }

  const notice = rows[0];
  return res.render("pages/기준정보/공지사항_UPD", {
    title: "기준정보 - 공지사항 수정",
    notice,
  });
};


/** ✏️ 수정 처리 */
export const updateNotice = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;

    let query = `
                UPDATE ${TABLE.TB_NOTICE}
                SET title=?, content=?
                WHERE id=?
            `;
    const params = [title, content, id];

    await db_query(
      query,
      params
    );

    return res.send(`
            <script>
                alert('✅ 수정 완료');
                window.location.href='/notice';
            </script>
        `);
  } catch (err) {
    await logError({
      message: "공지사항 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('공지사항 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};