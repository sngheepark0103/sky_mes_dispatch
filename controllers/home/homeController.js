import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

/**
 * 🏠 메인(Home) 페이지
 * - 최근 공지사항 5개
 * - 메인 적용 컨텐츠(use_yn='Y') 1개
 */
export const renderHome = async (req, res) => {
  try {

    
    const [notice_list] = await db_query(`
      SELECT 
        a.id,
        a.title,
        a.content,
        b.user_name,
        a.created_at
      FROM ${TABLE.TB_NOTICE} a
      inner join ${TABLE.TB_USER_INFO} b
      on a.created_user_id = b.user_id
      ORDER BY a.created_at DESC
      LIMIT 4
    `);

    
    const [main_rows] = await db_query(`
      SELECT *
      FROM ${TABLE.TB_MAIN_VIEWS}
      WHERE use_yn = 'Y'
      ORDER BY id DESC
      LIMIT 1
    `);

    const main_content = main_rows.length > 0 ? main_rows[0] : null;
    // 🔹 렌더링
    return res.render("pages/home", {
      title: "Smart MES Platform",
      notice_list,
      main_content
    });

  } catch (err) {
    console.error("❌ Home 페이지 로딩 오류:", err);

    return res.status(500).send(`
      <script>
        alert('메인 페이지 로딩 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};