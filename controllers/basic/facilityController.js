import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
// AG그리드추가 (전체 변경소스 복붙했음)
/** 📋 설비 목록 화면 렌더링 */
export const getAllFacilities = async (req, res) => {
  const { facility_code, facility_name, facility_type } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_FACILITY} WHERE 1=1`;
  const params = [];

  if (facility_code?.trim()) {
    query += " AND facility_code LIKE ?";
    params.push(`%${facility_code.trim()}%`);
  }
  if (facility_name?.trim()) {
    query += " AND facility_name LIKE ?";
    params.push(`%${facility_name.trim()}%`);
  }
  if (facility_type?.trim()) {
    query += " AND facility_type LIKE ?";
    params.push(`%${facility_type.trim()}%`);
  }

  const [rows] = await db_query(query, params);

  res.render("pages/기준정보/설비정보", {
    title: "기준정보 - 설비정보",
    facilities: rows,
    filters: { facility_code, facility_name, facility_type },
  });
};

/** 📊 AG Grid 전용 설비 목록 API */
export const getFacilityListApi = async (req, res) => {
  try {
    const { facility_code, facility_name, facility_type } = req.query;
    const standardLaborOnly = req.path.includes("/daily-capacity");

    let query = `SELECT * FROM ${TABLE.TB_FACILITY} WHERE 1=1`;
    const params = [];

    if (facility_code?.trim()) {
      query += " AND facility_code LIKE ?";
      params.push(`%${facility_code.trim()}%`);
    }
    if (facility_name?.trim()) {
      query += " AND facility_name LIKE ?";
      params.push(`%${facility_name.trim()}%`);
    }
    if (facility_type?.trim()) {
      query += " AND facility_type LIKE ?";
      params.push(`%${facility_type.trim()}%`);
    }
    if (standardLaborOnly) {
      query += " AND IFNULL(standard_labor_enabled, 0) = 1";
    }

    query += " ORDER BY facility_code";

    const [rows] = await db_query(query, params);

    // ✅ AG Grid는 배열만 받으면 됨
    return res.json(rows);
  } catch (err) {
    console.error("설비 목록 조회 오류:", err);
    return res.status(500).json([]);
  }
};

/** 🆕 등록 페이지 */
export const renderFacilityInsert = (req, res) => {
  res.render("pages/기준정보/설비정보_INS", {
    title: "기준정보 - 설비등록",
  });
};

/** 🆕 설비 등록 */
export const insertFacility = async (req, res) => {
  const {
    facility_code,
    facility_name,
    facility_type,
    location,
    manufacturer,
    model,
    daily_capacity,
    standard_labor_enabled,
  } = req.body;

  if (!facility_code || !facility_name) {
    return res.send(`
      <script>
        alert('설비코드와 설비명은 필수 입력 항목입니다.');
        history.back();
      </script>
    `);
  }

  const [rows] = await db_query(
    `SELECT id FROM ${TABLE.TB_FACILITY} WHERE facility_code = ?`,
    [facility_code]
  );

  if (rows.length > 0) {
    return res.send(`
      <script>
        alert('이미 존재하는 설비코드입니다.');
        history.back();
      </script>
    `);
  }

  await db_query(
    `
    INSERT INTO ${TABLE.TB_FACILITY}
      (facility_code, facility_name, facility_type, location, manufacturer, model, daily_capacity, standard_labor_enabled, created_user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      facility_code,
      facility_name,
      facility_type,
      location,
      manufacturer,
      model,
      daily_capacity || 0,
      standard_labor_enabled === "1" ? 1 : 0,
      req?.user?.id ?? "system",
    ]
  );

  return res.send(`
    <script>
      alert('✅ 설비가 등록되었습니다.');
      window.location.href='/facilities';
    </script>
  `);
};

/** ✏️ 수정 페이지 */
export const renderFacilityUpdate = async (req, res) => {
  const { facility_id } = req.params;

  const [rows] = await db_query(
    `SELECT * FROM ${TABLE.TB_FACILITY} WHERE id = ?`,
    [facility_id]
  );

  if (rows.length === 0) {
    return res.send(`
      <script>
        alert('해당 설비 정보를 찾을 수 없습니다.');
        history.back();
      </script>
    `);
  }

  res.render("pages/기준정보/설비정보_UPD", {
    title: "기준정보 - 설비수정",
    facility: rows[0],
  });
};

/** ✏️ 설비 수정 */
export const updateFacility = async (req, res) => {
  const { facility_id } = req.params;
  const {
    facility_name,
    facility_type,
    location,
    manufacturer,
    model,
    daily_capacity,
    standard_labor_enabled,
  } = req.body;

  await db_query(
    `
    UPDATE ${TABLE.TB_FACILITY}
    SET facility_name = ?, facility_type = ?, location = ?, manufacturer = ?, model = ?, daily_capacity = ?, standard_labor_enabled = ?, updated_user_id = ?
    WHERE id = ?
    `,
    [
      facility_name,
      facility_type,
      location,
      manufacturer,
      model,
      daily_capacity || 0,
      standard_labor_enabled === "1" ? 1 : 0,
      req?.user?.id ?? "system",
      facility_id,
    ]
  );

  return res.send(`
    <script>
      alert('✅ 설비 정보가 수정되었습니다.');
      window.location.href='/facilities';
    </script>
  `);
};


/** 📅 일자별 설비 가동시간 조회 API */
export const getDailyCapacity = async (req, res) => {
  try {

    const { work_date } = req.query;

    if (!work_date) {
      return res.status(400).json({
        success: false,
        message: "작업 일자를 입력해주세요."
      });
    }

    const sql = `
      SELECT
        f.id,
        f.facility_code,
        f.facility_name,
        IFNULL(dc.work_hours,0) AS work_hours
      FROM ${TABLE.TB_FACILITY} f
      LEFT JOIN ${TABLE.TB_FACILITY_DAILY_CAPACITY} dc
        ON f.facility_code = dc.facility_code
       AND dc.work_date = ?
      WHERE IFNULL(f.standard_labor_enabled, 0) = 1
      ORDER BY f.facility_code
    `;

    const [rows] = await db_query(sql,[work_date]);

    return res.json({
      success:true,
      data:rows
    });

  } catch(err){

    console.error("일자별 가동시간 조회 오류:",err);

    return res.status(500).json({
      success:false,
      message:"조회 중 오류가 발생했습니다."
    });

  }
};

/** 💾 일자별 설비 가동시간 저장 API */
export const saveDailyCapacity = async (req, res) => {

  try {

    const { work_date, facilities } = req.body;
    // facilities = [{ facility_code, work_hours }]

    if(
      !work_date ||
      !Array.isArray(facilities) ||
      facilities.length === 0
    ){
      return res.status(400).json({
        success:false,
        message:"저장할 데이터가 없습니다."
      });
    }

    const userId = req?.user?.id ?? "system";

    for(const fac of facilities){

      const { facility_code, work_hours } = fac;

      const work_hours_val = Number(work_hours ?? 0);

      await db_query(
        `
        INSERT INTO ${TABLE.TB_FACILITY_DAILY_CAPACITY}
          (facility_code, work_date, work_hours, created_user_id, updated_user_id)
        VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          work_hours = VALUES(work_hours),
          updated_user_id = VALUES(updated_user_id)
        `,
        [
          facility_code,
          work_date,
          work_hours_val,
          userId,
          userId
        ]
      );

    }

    return res.json({
      success:true,
      message:`${facilities.length}개 설비의 가동시간이 저장되었습니다.`
    });

  } catch(err){

    console.error("일자별 가동시간 저장 오류:",err);

    return res.status(500).json({
      success:false,
      message:"저장 중 오류가 발생했습니다."
    });

  }

};



/** 🗑️ 선택 삭제 */
export const batchDeleteFacilities = async (req, res) => {
  const ids = req.body.delete_ids || [];
  const idArray = Array.isArray(ids) ? ids : [ids];

  if (idArray.length > 0) {
    await db_query(
      `DELETE FROM ${TABLE.TB_FACILITY} WHERE id IN (?)`,
      [idArray]
    );
  }

  return res.send(`
    <script>
      alert('🗑️ 선택된 설비가 삭제되었습니다.');
      window.location.href='/facilities';
    </script>
  `);
};

/** 📅 표준공수관리 페이지 */
export const renderDailyCapacityPage = async (req, res) => {
  res.render("pages/기준정보/표준공수관리", {
    title: "기준정보 - 표준공수관리",
  });
};
