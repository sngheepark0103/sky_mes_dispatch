import { db_query } from "../../database/connection.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { TABLE } from "../../constants/constants.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOAD_DIR = path.resolve(__dirname, "../../uploads/facility");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/* =========================================================
   📘 설비수리·점검이력 페이지 렌더 (SSR)
========================================================= */
export const renderFacilityRepairPage = async (req, res) => {
  const { facilityId } = req.query;

  const [facilities] = await db_query(`
    SELECT id, facility_code, facility_name, facility_type
    FROM ${TABLE.TB_FACILITY}
    ORDER BY facility_code
  `);

  let checks = [];
  let selectedFacility = null;

  if (facilityId) {
    const [facilityRows] = await db_query(
      `SELECT * FROM ${TABLE.TB_FACILITY} WHERE id = ?`,
      [facilityId]
    );
    selectedFacility = facilityRows[0] || null;

    const [checkRows] = await db_query(
      `
      SELECT *
      FROM ${TABLE.TB_FACILITY_REPAIR_CHECK}
      WHERE facility_id = ?
      ORDER BY check_datetime DESC
      `,
      [facilityId]
    );
    checks = checkRows;
  }

  res.render("pages/설비관리/설비수리점검이력", {
    title: "설비수리점검이력",
    facilities,
    checks,
    selectedFacilityId: facilityId ? Number(facilityId) : null,
    selectedFacility,
  });
};

/* =========================================================
   🆕 점검 등록 (✅ 단건 등록)
========================================================= */
export const insertFacilityCheck = async (req, res) => {
  try {
    const {
      facility_id,
      check_type,
      check_status,
      check_datetime,
      worker,
      check_note,
    } = req.body;

    const file = req.file;

    /* ===========================
       1️⃣ 필수값 체크
    =========================== */
    if (!facility_id) {
      return res.send(`
        <script>
          alert('설비가 선택되지 않았습니다.');
          history.back();
        </script>
      `);
    }

    // ⭐ 배열 대응 (1건만 등록)
    const typeVal   = Array.isArray(check_type) ? check_type[0] : check_type;
    const statusVal = Array.isArray(check_status) ? check_status[0] : check_status;
    const datetimeVal = Array.isArray(check_datetime) ? check_datetime[0] : check_datetime;
    const workerVal = Array.isArray(worker) ? worker[0] : worker;
    const noteVal   = Array.isArray(check_note) ? check_note[0] : check_note;

    if (!typeVal || !statusVal || !datetimeVal || !workerVal || !noteVal) {
      return res.send(`
        <script>
          alert('모든 항목을 입력해야 등록할 수 있습니다.');
          history.back();
        </script>
      `);
    }

    /* ===========================
       2️⃣ 파일 처리 (문서등록과 동일)
    =========================== */
    let filePath = null;
    let fileName = null;

    if (file) {
      const originalName = Buffer
        .from(file.originalname, "latin1")
        .toString("utf8");

      const ext = path.extname(originalName);
      const savedFileName = `${facility_id}_${Date.now()}${ext}`;
      const fullPath = path.join(UPLOAD_DIR, savedFileName);

      fs.writeFileSync(fullPath, file.buffer);

      filePath = `/uploads/facility/${savedFileName}`;
      fileName = originalName;
    }

    /* ===========================
       3️⃣ datetime 보정 (⭐ 핵심)
    =========================== */
    const fixedDatetime = datetimeVal.replace("T", " ");

    /* ===========================
       4️⃣ DB INSERT
    =========================== */
    await db_query(
      `
      INSERT INTO ${TABLE.TB_FACILITY_REPAIR_CHECK}
        (facility_id,
         check_type,
         check_status,
         check_datetime,
         worker,
         check_note,
         file_path,
         file_name,
         created_user_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        facility_id,
        typeVal,
        statusVal,
        fixedDatetime, // ✅ 절대 NULL 아님
        workerVal,
        noteVal,
        filePath,
        fileName,
        req?.user?.id ?? "system",
      ]
    );

    /* ===========================
       5️⃣ 완료 후 이동
    =========================== */
    return res.send(`
      <script>
        alert('✅ 설비 점검이 등록되었습니다.');
        window.location.href='/facility-repair?facilityId=${facility_id}';
      </script>
    `);

  } catch (err) {
    console.error("설비 점검 등록 오류:", err);
    return res.send(`
      <script>
        alert('설비 점검 등록 중 오류가 발생했습니다.');
        history.back();
      </script>
    `);
  }
};
