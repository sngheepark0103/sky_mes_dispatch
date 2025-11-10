import pool from "../../database/connection.js";

/** 📋 목록 조회 + 검색 */
export const getAllUsers = async (req, res) => {
  try {
    const { user_id, user_name, department, position } = req.query;

    let query = "SELECT * FROM user_info WHERE 1=1";
    const params = [];

    if (user_id && user_id.trim() !== "") {
      query += " AND user_id LIKE ?";
      params.push(`%${user_id.trim()}%`);
    }
    if (user_name && user_name.trim() !== "") {
      query += " AND user_name LIKE ?";
      params.push(`%${user_name.trim()}%`);
    }
    if (department && department.trim() !== "") {
      query += " AND department LIKE ?";
      params.push(`%${department.trim()}%`);
    }
    if (position && position.trim() !== "") {
      query += " AND position LIKE ?";
      params.push(`%${position.trim()}%`);
    }

    query += " ORDER BY created_at DESC";
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/사용자정보", {
      title: "기준정보 - 사용자정보",
      users: rows,
      filters: { user_id, user_name, department, position },
    });
  } catch (err) {
    console.error("❌ 사용자정보 조회 오류:", err);
    res.send("조회 중 오류 발생");
  }
};

/** 🆕 등록 페이지 */
export const renderUserInsert = (req, res) => {
  res.render("pages/기준정보/사용자정보_INS", {
    title: "기준정보 - 사용자등록",
  });
};

/** 🆕 등록 처리 */
export const insertUser = async (req, res) => {
  try {
    const { user_id, user_name, department, position, phone, email } = req.body;

    if (!user_id || !user_name) {
      return res.send(`
        <script>
          alert('사용자ID와 사용자명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    await pool.query(
      `INSERT INTO user_info (user_id, user_name, department, position, phone, email)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [user_id, user_name, department, position, phone, email]
    );

    res.send(`
      <script>
        alert('등록 완료');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    console.error("❌ 사용자등록 오류:", err);
    res.send(`
      <script>
        alert('등록 중 오류 발생: ${err.message}');
        history.back();
      </script>
    `);
  }
};

/** ✏️ 수정 페이지 */
export const renderUserUpdate = async (req, res) => {
  const { user_id } = req.params;
  try {
    const [rows] = await pool.query("SELECT * FROM user_info WHERE user_id = ?", [user_id]);
    if (rows.length === 0) return res.send("데이터 없음");

    res.render("pages/기준정보/사용자정보_UPD", {
      title: "기준정보 - 사용자수정",
      user: rows[0],
    });
  } catch (err) {
    console.error("❌ 사용자 단건 조회 오류:", err);
    res.send("조회 중 오류 발생");
  }
};

/** ✏️ 수정 처리 */
export const updateUser = async (req, res) => {
  const { user_id } = req.params;
  try {
    const { user_name, department, position, phone, email } = req.body;

    await pool.query(
      `UPDATE user_info
       SET user_name=?, department=?, position=?, phone=?, email=?
       WHERE user_id=?`,
      [user_name, department, position, phone, email, user_id]
    );

    res.send(`
      <script>
        alert('수정 완료');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    console.error("❌ 사용자 수정 오류:", err);
    res.send(`
      <script>
        alert('수정 중 오류 발생: ${err.message}');
        history.back();
      </script>
    `);
  }
};

/** 🗑 삭제 */
export const batchDeleteUsers = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    if (ids.length > 0) {
      await pool.query("DELETE FROM user_info WHERE user_id IN (?)", [ids]);
    }
    res.send(`
      <script>
        alert('삭제 완료');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    console.error("❌ 사용자 삭제 오류:", err);
    res.send("삭제 중 오류 발생");
  }
};
