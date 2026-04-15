// controllers/basic/userController.js
import { ACTION, TABLE } from "../../constants/constants.js";
import { MENU_GROUPS } from "../../constants/menuGroups.js";
import { db_query } from "../../database/connection.js";
import { resolveIp } from "../../utils/errorLogger.js";
import bcrypt from "bcrypt";

export const renderLoginPage = async ( req, res ) => {
    const [user_list] = await db_query(
        `
        SELECT user_id, user_name
        FROM ${TABLE.TB_USER_INFO}
        ORDER BY user_name ASC, user_id ASC
        `
    );

    res.render( "pages/로그인/로그인", {
        title: "로그인 - 로그인",
        user_list,
    } );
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
    auth_level: user.auth_level,
  };
  
  await insertLoginLog(user.user_id, ACTION.로그인, req.ip);
  // 스마트공장 로그 수집 API
  await sendSmartFactoryLog( req, user.user_id, "DO6001" );
  
  return res.redirect("/");
};

export const authLogout = async (req, res) => {
  const userId = req.session.user?.id || null;
  if (userId) {
    await insertLoginLog(userId, ACTION.로그아웃, req.ip);
    // 외부 로그 (로그아웃)
    await sendSmartFactoryLog( req, userId, "DO6002" );
  }
  await req.session.destroy();
  res.redirect("/auth/login");
};

export const renderPermissionPage = async (req, res) => {
  const { search_field, keyword } = req.query;

  let query = `
    SELECT user_id, user_name, department, position, email, menu_permissions, auth_level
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

  return res.render("pages/기준정보/권한관리", {
    title: "기준정보 - 권한관리",
    users: rows,
    menuGroups: MENU_GROUPS,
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

    const trimmed_user_id = String(user_id).trim();

    try {
        const [dup_rows] = await db_query(
            `SELECT 1 FROM ${TABLE.TB_USER_INFO} WHERE user_id = ? LIMIT 1`,
            [trimmed_user_id]
        );

        if (dup_rows.length > 0) {
            return res.send( `
                <script>
                    alert('이미 사용 중인 사용자 ID입니다.');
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
        const params = [trimmed_user_id, user_name, department, position, phone, email, hashedPassword];

        await db_query(query, params);

        return res.send(`
            <script>
                alert('사용자 등록 완료');
                window.location.href='/users';
            </script>
        `);
    } catch (err) {
        // MySQL duplicate key error
        if (err && err.code === "ER_DUP_ENTRY") {
            return res.send( `
                <script>
                    alert('이미 사용 중인 사용자 ID입니다.');
                    history.back();
                </script>
            `);
        }

        console.error("insertUser error:", err);
        return res.status(500).send( `
            <script>
                alert('사용자 등록 중 오류가 발생했습니다.');
                history.back();
            </script>
        `);
    }
};

/** 사용자 수정 페이지 */
export const renderUserUpdate = async (req, res) => {
  const { user_id } = req.params;

  const [rows] = await db_query(
    `SELECT * FROM ${TABLE.TB_USER_INFO} WHERE user_id = ?`,
    [user_id]
  );

  if (rows.length === 0) {
    return res
      .status(404)
      .send(`<script>alert('해당 사용자를 찾을 수 없습니다.'); history.back();</script>`);
  }

  return res.render("pages/기준정보/사용자정보_UPD", {
    title: "기준정보 - 사용자수정",

    /* ✅ 수정 대상 사용자 */
    user: rows[0],

    /* ✅ 로그인 사용자 (사이드바 / 권한 / 상단바용) */
    loginUser: req.session.user
  });
};


/** 사용자 수정 처리 */
export const updateUser = async (req, res) => {
  const { user_id } = req.params;
  const { user_name, department, position, phone, email, password, auth_level } = req.body;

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

  const is_super_admin = String( req.session.user.auth_level || '' ) === '0';
  const auth_level_value = [ '1', '2', '3' ].includes( String( auth_level ) ) ? String( auth_level ) : null;


  // UPDATE 쿼리 동적 구성 (비밀번호 선택 수정)
  let query = `
    UPDATE ${TABLE.TB_USER_INFO}
    SET user_name=?,
        department=?,
        position=?,
        phone=?,
        email=?
        ${hashedPassword ? ", password=?" : ""}
        ${is_super_admin && auth_level_value ? ", auth_level = ?" : ""}
    WHERE user_id=?
  `;

  const params = [
      user_name,
      department,
      position,
      phone,
      email,
      ...( hashedPassword ? [ hashedPassword ] : [] ),
      ...( is_super_admin && auth_level_value ? [ auth_level_value ] : [] ),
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


// 공통 스마트공랑 로그 수집 API 함수
const SMART_FACTORY_LOG_URL = "https://log.smart-factory.kr/apisvc/sendLogData.json";
const SMART_FACTORY_LOG_KEY = "$5$API$A4e8Q0ctVbc8mnqVStllFKeAJ9uI6GgJ8FwOsfyHu/4";

const sendSmartFactoryLog = async ( req, user_id, use_se ) => {
    try {
        const ip_addr = resolveIp( req.ip ) || "";
        const log_dt = formatLogDate( new Date() );

        const param = new URLSearchParams();
        param.append( "crtfcKey", SMART_FACTORY_LOG_KEY );
        param.append( "logDt", log_dt );
        param.append( "useSe", use_se );
        param.append( "sysUser", String( user_id || "" ) );
        param.append( "conectIp", ip_addr );
        param.append( "dataUsgqty", "0" );

        const response = await fetch( SMART_FACTORY_LOG_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            },
            body: param.toString(),
        } );

        const result = await response.json();
        console.log( "smart_factory_log_result:", result );
    } catch ( err ) {
        console.error( "smart_factory_log_error:", err );
    }
};

const formatLogDate = ( date_obj ) => {
    const year = date_obj.getFullYear();
    const month = String( date_obj.getMonth() + 1 ).padStart( 2, "0" );
    const day = String( date_obj.getDate() ).padStart( 2, "0" );
    const hour = String( date_obj.getHours() ).padStart( 2, "0" );
    const minute = String( date_obj.getMinutes() ).padStart( 2, "0" );
    const second = String( date_obj.getSeconds() ).padStart( 2, "0" );
    const millisecond = String( date_obj.getMilliseconds() ).padStart( 3, "0" );

    return `${year}-${month}-${day} ${hour}:${minute}:${second}.${millisecond}`;
};