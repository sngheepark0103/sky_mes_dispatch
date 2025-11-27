// controllers/basic/userController.js
import { ACTION, TABLE } from "../../constants/constants.js";
import pool from "../../database/connection.js";
import { logError, resolveIp } from "../../utils/errorLogger.js";
import bcrypt from "bcrypt";

export const renderLoginPage = async (req, res) => {
  res.render("pages/로그인/로그인", {
    title: "로그인 - 로그인",
  });
};

export const authLogin = async (req, res) => {
  let queryText = "";
  try {
    const { userId, password } = req.body;

    if (!userId || !password) {
      return res.status(400).send(`
        <script>
          alert('아이디와 비밀번호를 입력해주세요.');
          history.back();
        </script>
      `);
    }

    // 사용자 조회
    const query = `SELECT * FROM ${TABLE.TB_USER_INFO} WHERE user_id = ?`;
    const params = [userId];
    queryText = `${query} || params :: ${params.join(", ")}`;
    const [rows] = await pool.query(query, params);

    if (rows.length === 0) {
      return res.status(401).send(`
        <script>
          alert('존재하지 않는 사용자입니다.');
          history.back();
        </script>
      `);
    }

    const user = rows[0];

    // 비밀번호 검증
    const isPasswordValid = await verifyPassword(password, user.password);
    if (!isPasswordValid) {
      // 로그 저장
      await insertLoginLog(user.user_id, ACTION.로그인_비밀번호_오류, req.ip);
      return res.status(401).send(`
        <script>
          alert('비밀번호가 일치하지 않습니다.');
          history.back();
        </script>
      `);
    }

    // 세션에 사용자 정보 저장
    req.session.user = {
      id: user.user_id,
      name: user.user_name,
      email: user.email,
      department: user.department,
      position: user.position,
    };

    // 로그 저장
    await insertLoginLog(user.user_id, ACTION.로그인, req.ip);

    res.redirect("/"); // 로그인 성공 시 대시보드로 이동
  } catch (err) {
    await logError({
      message: "로그인 처리 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`
      <script>
        alert('로그인 처리 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};

export const authLogout = async (req, res) => {
  const userId = req.session.user?.id || null;
  if (userId) {
    await insertLoginLog(userId, ACTION.로그아웃, req.ip);
  }
  await req.session.destroy();
  res.redirect("/auth/login");
};

/** 📋 목록 조회 + 검색 */
export const getAllUsers = async (req, res) => {
  let queryText = "";
  try {
    const { user_id, user_name, department, position } = req.query;

    let query = `SELECT * FROM ${TABLE.TB_USER_INFO} WHERE 1=1`;
    const params = [];

    if (user_id?.trim()) {
      query += " AND user_id LIKE ?";
      params.push(`%${user_id.trim()}%`);
    }
    if (user_name?.trim()) {
      query += " AND user_name LIKE ?";
      params.push(`%${user_name.trim()}%`);
    }
    if (department?.trim()) {
      query += " AND department LIKE ?";
      params.push(`%${department.trim()}%`);
    }
    if (position?.trim()) {
      query += " AND position LIKE ?";
      params.push(`%${position.trim()}%`);
    }

    query += " ORDER BY created_at DESC";
    queryText = `${query} || params :: ${params.join(", ")}`;
    const [rows] = await pool.query(query, params);

    res.render("pages/기준정보/사용자정보", {
      title: "기준정보 - 사용자정보",
      users: rows,
      filters: req.query,
    });
  } catch (err) {
    await logError({
      message: "사용자 목록 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('사용자 목록 조회 중 오류가 발생했습니다.'); history.back();</script>`);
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
  let queryText = "";
  try {
    const { user_id, user_name, department, position, phone, email, password } = req.body;

    if (!user_id || !user_name) {
      return res.send(`
        <script>
          alert('사용자ID와 사용자명은 필수 입력 항목입니다.');
          history.back();
        </script>
      `);
    }

    const hashedPassword = await hashPassword(password);

    let query = `
      INSERT INTO ${TABLE.TB_USER_INFO} 
        (user_id, user_name, department, position, phone, email, password, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      `;
    const params = [user_id, user_name, department, position, phone, email, hashedPassword];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await pool.query(query, params);

    res.send(`
      <script>
        alert('✅ 사용자 등록 완료');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "사용자 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('사용자 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 페이지 */
export const renderUserUpdate = async (req, res) => {
  try {
    const { user_id } = req.params;
    const [rows] = await pool.query(`SELECT * FROM ${TABLE.TB_USER_INFO} WHERE user_id = ?`, [user_id]);
    if (rows.length === 0)
      return res.status(404).send(`<script>alert('해당 사용자를 찾을 수 없습니다.'); history.back();</script>`);

    res.render("pages/기준정보/사용자정보_UPD", {
      title: "기준정보 - 사용자수정",
      user: rows[0],
    });
  } catch (err) {
    await logError({
      message: "사용자 단건 조회 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: req.params,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('사용자 조회 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** ✏️ 수정 처리 */
export const updateUser = async (req, res) => {
  let queryText = "";
  const { user_id } = req.params;
  try {
    const { user_name, department, position, phone, email, password } = req.body;

    const hashedPassword = await hashPassword(password);

    let query = `
      UPDATE ${TABLE.TB_USER_INFO}
      SET user_name=?, department=?, position=?, phone=?, email=?, password=?
      WHERE user_id=?
      `;
    const params = [user_name, department, position, phone, email, hashedPassword, user_id];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await pool.query(query, params);

    res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "사용자 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('사용자 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteUsers = async (req, res) => {
  let queryText = "";
  try {
    const ids = req.body.delete_ids || [];
    const idArray = Array.isArray(ids) ? ids : [ids];

    if (idArray.length > 0) {
      let query = `DELETE FROM ${TABLE.TB_USER_INFO} WHERE user_id IN (?)`;
      const params = [idArray];
      queryText = `${query} || params :: ${params.join(", ")}`;

      await pool.query(query, params);
    }

    res.send(`
      <script>
        alert('🗑️ 선택된 사용자가 삭제되었습니다.');
        window.location.href='/users';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "사용자 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      queryText: queryText,
      stack: err.stack,
    });
    res.status(500).send(`<script>alert('사용자 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

const hashPassword = async (password) => {
  const combined = password + process.env.APP_KEY;
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(combined, salt);
};

const verifyPassword = async (inputPassword, hashedPassword) => {
  const combined = inputPassword + process.env.APP_KEY;
  return await bcrypt.compare(combined, hashedPassword);
};

const insertLoginLog = async (userId, action, ip) => {
  let queryText = "";
  try {
    const ipAddr = resolveIp(ip) || null;
    const query = `
      INSERT INTO ${TABLE.TB_USER_HISTORY} (user_id, action, ip)
      VALUES (?, ?, ?)
    `;
    const params = [userId, action, ipAddr];
    queryText = `${query} || params :: ${params.join(", ")}`;

    await pool.query(query, params);
  } catch (err) {
    await logError({
      message: "로그 기록 저장 오류: " + (err?.message ?? String(err)),
      queryText: queryText,
      stack: err.stack,
    });
  }
};
