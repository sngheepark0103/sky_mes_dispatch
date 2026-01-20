// controllers/basic/userController.js
import { ACTION, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { resolveIp } from "../../utils/errorLogger.js";
import bcrypt from "bcrypt";

export const renderLoginPage = async (req, res) => {
  res.render("pages/로그인/로그인", {
    title: "로그인 - 로그인",
  });
};

export const authLogin = async (req, res) => {
  const { userId, password } = req.body;

  if (!userId || !password) {
    return res.status(400).send(`
        <script>
          alert('아이디와 비밀번호를 입력해 주세요.');
          history.back();
        </script>
      `);
  }

  const query = `SELECT * FROM ${TABLE.TB_USER_INFO} WHERE user_id = ?`;
  const params = [userId];
  const [rows] = await db_query(query, params);

  if (rows.length === 0) {
    return res.status(401).send(`
        <script>
          alert('존재하지 않는 사용자입니다.');
          history.back();
        </script>
      `);
  }

  const user = rows[0];

  const isPasswordValid = await verifyPassword(password, user.password);
  if (!isPasswordValid) {
    await insertLoginLog(user.user_id, ACTION.로그인_비밀번호_오류, req.ip);
    return res.status(401).send(`
        <script>
          alert('비밀번호가 일치하지 않습니다.');
          history.back();
        </script>
      `);
  }

  req.session.user = {
    id: user.user_id,
    name: user.user_name,
    email: user.email,
    department: user.department,
    position: user.position,
    menu_permissions: user.menu_permissions,
  };

  await insertLoginLog(user.user_id, ACTION.로그인, req.ip);

  return res.redirect("/");
};

export const authLogout = async (req, res) => {
  const userId = req.session.user?.id || null;
  if (userId) {
    await insertLoginLog(userId, ACTION.로그아웃, req.ip);
  }
  await req.session.destroy();
  res.redirect("/auth/login");
};

export const renderPermissionPage = async (req, res) => {
  const { search_field, keyword } = req.query;

  let query = `
    SELECT user_id, user_name, department, position, email, menu_permissions
    FROM ${TABLE.TB_USER_INFO}
    WHERE 1=1
  `;
  const params = [];

  if (search_field && keyword?.trim()) {
    query += ` AND ${search_field} LIKE ?`;
    params.push(`%${keyword.trim()}%`);
  }

  query += " ORDER BY created_at DESC";
  const [rows] = await db_query(query, params);

  /** 사이드바와 동일한 normalize */
  const normalizeMenuValue = (text) =>
    (text || "").replace(/[\[\]\s]/g, "").replace(/\s+/g, "").trim();

  /** 🔥 사이드바 기준 메뉴 정의 (최종) */
  const menuGroups = [
    {
      title: "기준정보",
      items: [
        "[생산] 제품정보",
        "[생산] 공정정보",
        "[생산] BOM정보",
        "[생산] 라우팅정보",
        "[조립] 제품정보",
        "[조립] 공정정보",
        "[조립] BOM정보",
        "[조립] 라우팅정보",
        "자재정보",
        "설비정보",
        "사용자정보",
        "거래처정보",
        "외주업체정보",
        "치공구정보",
        "권한관리",
        "표준공수관리",
      ].map(label => ({
        label,
        value: normalizeMenuValue(label),
      })),
    },

    {
      title: "자재관리",
      items: [
        "원자재관리",
        "부자재관리",
        "하드웨어관리",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "영업관리",
      items: [
        "예상수주",
        "[생산] 일반수주",
        "[조립] 일반수주",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "기술관리",
      items: [
        "도면관리대장",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "생산관리",
      items: [
        "[생산] 생산지시",
        "[생산] 실적등록",
        "[생산] 가공지시현황",
        "[생산] 품목별 공정진행현황",
        "[생산] 공정별 진행현황",
        "[생산] 공정별 생산매출통계",
        "[생산] 설비 부하율",
        "[생산] 예상 설비 부하율",
        "[생산] 일시정지 현황",

        "[조립] 조립지시",
        "[조립] 조립실적등록",
        "[조립] 조립지시현황",
        "[조립] 품목별 공정진행현황",
        "[조립] 공정별 진행현황",
        "[조립] 조립 일시정지 현황",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "출하관리",
      items: [
        "[생산] 출하등록",
        "[생산] 출하현황",
        "[생산] 마감현황",
        "[조립] 출하등록",
        "[조립] 출하현황",
        "[조립] 마감현황",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "재고관리",
      items: [
        "[생산] 제품 재고현황",
        "[조립] 제품 재고현황",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "설비관리",
      items: [
        "설비수리점검이력",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "현장단말기",
      items: [
        "[생산] 실적등록",
        "[조립] 실적등록",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "품질관리",
      items: [
        "[생산] 불량관리",
        "[생산] 불량현황",
        "[조립] 불량관리",
        "[조립] 불량현황",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "시스템관리",
      items: [
        "로그인로그",
        "에러코드관리",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "SCM관리",
      items: [
        "[생산] 외주실적등록",
        "[생산] 외주실적현황",
        "[조립] 외주실적등록",
        "[조립] 외주실적현황",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },

    {
      title: "KPI",
      items: [
        "설비가동률",
        "제조리드타임",
      ].map(label => ({ label, value: normalizeMenuValue(label) })),
    },
  ];

  return res.render("pages/기준정보/권한관리", {
    title: "기준정보 - 권한관리",
    users: rows,
    menuGroups,
    filters: { search_field, keyword },
  });
};



export const updateUserMenuPermissions = async (req, res) => {
  const { user_id, menu_permissions } = req.body;
  if (!user_id) {
    return res.status(400).json({ success: false, message: "user_id required" });
  }

  const query = `UPDATE ${TABLE.TB_USER_INFO} SET menu_permissions = ? WHERE user_id = ?`;
  await db_query(query, [menu_permissions || "", user_id]);
  return res.json({ success: true });
};

/** 사용자 목록 조회 + 검색 */
export const getAllUsers = async (req, res) => {
  const { search_field, keyword } = req.query;

  const fieldMap = {
    user_id: "user_id",
    user_name: "user_name",
    department: "department",
    position: "position",
    phone: "phone",
    email: "email",
  };

  let query = `SELECT * FROM ${TABLE.TB_USER_INFO} WHERE 1=1`;
  const params = [];

  const trimmedKeyword = keyword?.trim();
  if (search_field && trimmedKeyword && fieldMap[search_field]) {
    query += ` AND ${fieldMap[search_field]} LIKE ?`;
    params.push(`%${trimmedKeyword}%`);
  }

  query += " ORDER BY created_at DESC";
  const [rows] = await db_query(query, params);

  return res.render("pages/기준정보/사용자정보", {
    title: "기준정보 - 사용자정보",
    users: rows,
    filters: {
      search_field,
      keyword,
    },
  });
};

/** 사용자 등록 페이지 */
export const renderUserInsert = (req, res) => {
  res.render("pages/기준정보/사용자정보_INS", {
    title: "기준정보 - 사용자등록",
  });
};

/** 사용자 등록 처리 */
export const insertUser = async (req, res) => {
  const { user_id, user_name, department, position, phone, email, password } = req.body;

  if (!user_id || !user_name) {
    return res.send(`
        <script>
          alert('사용자 ID와 사용자명은 필수 입력입니다.');
          history.back();
        </script>
      `);
  }

  const rawPassword = password?.trim() || "123456";
  const hashedPassword = await hashPassword(rawPassword);

  let query = `
      INSERT INTO ${TABLE.TB_USER_INFO} 
        (user_id, user_name, department, position, phone, email, password, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
      `;
  const params = [user_id, user_name, department, position, phone, email, hashedPassword];

  await db_query(query, params);

  return res.send(`
      <script>
        alert('사용자 등록 완료');
        window.location.href='/users';
      </script>
    `);
};

/** 사용자 수정 페이지 */
export const renderUserUpdate = async (req, res) => {
  const { user_id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_USER_INFO} WHERE user_id = ?`, [user_id]);
  if (rows.length === 0)
    return res.status(404).send(`<script>alert('해당 사용자를 찾을 수 없습니다.'); history.back();</script>`);

  return res.render("pages/기준정보/사용자정보_UPD", {
    title: "기준정보 - 사용자수정",
    user: rows[0],
  });
};

/** 사용자 수정 처리 */
export const updateUser = async (req, res) => {
  const { user_id } = req.params;
  const { user_name, department, position, phone, email, password } = req.body;

  // 🔐 보안: 로그인 체크
  if (!req.session.user) {
    return res.status(401).send(`
      <script>
        alert('로그인이 필요합니다.');
        location.href='/auth/login';
      </script>
    `);
  }

  // 비밀번호 입력된 경우만 해시
  let hashedPassword = null;
  if (password && password.trim() !== "") {
    hashedPassword = await hashPassword(password);
  }

  // UPDATE 쿼리 동적 구성 (비밀번호 선택 수정)
  let query = `
    UPDATE ${TABLE.TB_USER_INFO}
    SET user_name=?,
        department=?,
        position=?,
        phone=?,
        email=?
        ${hashedPassword ? ", password=?" : ""}
    WHERE user_id=?
  `;

  const params = [
    user_name,
    department,
    position,
    phone,
    email,
    ...(hashedPassword ? [hashedPassword] : []),
    user_id
  ];

  await db_query(query, params);

  // ✅ 분기 로직
  const isMyPage = req.session.user.id === user_id;
  const redirectUrl = isMyPage ? "/" : "/users";

  return res.send(`
    <script>
      alert('사용자 수정 완료');
      window.location.href='${redirectUrl}';
    </script>
  `);
};


/** 사용자 삭제 */
export const batchDeleteUsers = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    let query = `DELETE FROM ${TABLE.TB_USER_INFO} WHERE user_id IN (?)`;
    const params = [idArray];

    await db_query(query, params);
  }

  return res.send(`
      <script>
        alert('선택한 사용자를 삭제했습니다.');
        window.location.href='/users';
      </script>
    `);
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
  const ipAddr = resolveIp(ip) || null;
  const query = `
      INSERT INTO ${TABLE.TB_USER_HISTORY} (user_id, action, ip)
      VALUES (?, ?, ?)
    `;
  const params = [userId, action, ipAddr];

  await db_query(query, params);
};
