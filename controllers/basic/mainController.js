import { TABLE} from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";


/** 메인관리 목록 조회 */
export const getAllMainList = async (req, res) => {
  const { main_title, create_name} = req.query;

  let query = `select 
                a.id,
                a.title,
                a.content,  
                a.view_count,
                a.created_at,
                b.user_name,
                a.use_yn
            from ${TABLE.TB_MAIN_VIEWS} a
            inner join ${TABLE.TB_USER_INFO} b
            on a.created_user_id = b.user_id 
            where 1=1
        `;
  
  
  const params = [];
  if (main_title?.trim()) {
    query += " AND a.title LIKE ?";
    params.push(`%${main_title.trim()}%`);
  }
  if (create_name?.trim()) {
    query += " AND b.user_name LIKE ?";
    params.push(`%${create_name.trim()}%`);
  }

  query += "ORDER BY a.created_at DESC";

  const [rows] = await db_query(query, params);
  return res.render("pages/기준정보/메인관리", {
    title: "기준정보 - 메인관리",
    main_list: rows,
    filters: { main_title, create_name },
  });
};

/** 메인관리 상세정보 조회 */
export const getAllMainViewById = async (req, res) => {

  // 조회수 증가
  await db_query(`UPDATE ${TABLE.TB_MAIN_VIEWS} SET view_count = view_count + 1 WHERE id = ?`, [req.params.id]);

  let query = `select 
                a.id,
                a.title,
                a.content,
                a.view_count,
                a.created_at,
                b.user_name as user_name,
                a.use_yn
            from ${TABLE.TB_MAIN_VIEWS} a
            inner join ${TABLE.TB_USER_INFO} b
            on a.created_user_id = b.user_id
            where a.id = ?
        `;
  const [rows] = await db_query(query, [req.params.id]);

  return res.render("pages/기준정보/메인관리_상세", {
    title: "기준정보 - 메인관리 상세",
    main: rows[0],
  });
};

/** 메인관리 등록 */
export const renderMainInsert = async (req, res) => {

  return res.render("pages/기준정보/메인관리_INS", {
    title: "기준정보 - 메인관리",
  });
}
/** 등록 처리 */
export const insertMain = async (req, res) => {
  try {
    const { title, content } = req.body;
    const created_user_id = req.session?.user?.id;

    let query = `INSERT INTO ${TABLE.TB_MAIN_VIEWS} (title, content,  created_user_id) VALUES (?, ?, ?)`;
    const params = [title, content, created_user_id];

    await db_query(
      query,
      params
    );
    return res.send(`
            <script>
                alert('✅ 글이 등록되었습니다.');
                window.location.href='/main';
            </script>
        `);
  } catch (err) {
    await logError({
      message: "메인관리 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.session?.user?.name || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('메인관리 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 메인관리 삭제 */
export const batchDeleteMain = async (req, res) => {
 
  try {
    const ids = req.body.delete_ids || [];
    const id_array = Array.isArray(ids) ? ids : [ids];

    await db_query(`DELETE FROM ${TABLE.TB_MAIN_VIEWS} WHERE id IN (?)`, [id_array]);

    return res.send(`<script>alert('선택된 메인관리이 삭제되었습니다.'); window.location.href='/main';</script>`);

  } catch (err) {
    await logError({
      message: "메인관리 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.session?.user?.name || null,
      ip: req.ip,
      stack: err.stack,
    });

    return res.send(`<script>alert('메인관리 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
  
};

/** ✏️ 수정 페이지 */
export const renderMainUpdate = async (req, res) => {
  const { id } = req.params;
  let query = `SELECT
                a.id,
                a.title,
                a.content,
                a.view_count,
                a.created_at,
                b.user_name,
                a.use_yn
            FROM ${TABLE.TB_MAIN_VIEWS} a
            INNER JOIN ${TABLE.TB_USER_INFO} b ON a.created_user_id = b.user_id
            WHERE a.id = ?`;

  const [rows] = await db_query(query, [id]);
  


  if (rows.length === 0) {
    return res.status(404).send(`<script>alert('해당 메인관리 정보를 찾을 수 없습니다.'); history.back();</script>`);
  }

  const main = rows[0];
  return res.render("pages/기준정보/메인관리_UPD", {
    title: "기준정보 - 메인관리 수정",
    main,
  });
};


/** ✏️ 수정 처리 */
export const updateMain = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;
    const use_yn = req.body.use_yn === 'Y' ? 'Y' : 'N';

    let query = `
                UPDATE ${TABLE.TB_MAIN_VIEWS}
                SET title=?, content=?, use_yn=?
                WHERE id=?
            `;
    const params = [title, content, use_yn, id];

    await db_query(
      query,
      params
    );

    return res.send(`
            <script>
                alert('✅ 수정 완료');
                window.location.href='/main';
            </script>
        `);
  } catch (err) {
    await logError({
      message: "메인관리 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('메인관리 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};