import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 파일 저장 디렉토리
const UPLOAD_DIR = path.resolve(__dirname, "../../uploads/quality-document");

// 디렉토리 생성
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/** 📋 목록 조회 + 검색 */
export const getAllQualityDocuments = async (req, res) => {
  const { document_code, document_type, document_name, rev } = req.query;

  let query = `SELECT * FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE 1=1`;
  const params = [];

  if (document_code?.trim()) {
    query += " AND document_code LIKE ?";
    params.push(`%${document_code.trim()}%`);
  }
  if (document_type?.trim()) {
    query += " AND document_type LIKE ?";
    params.push(`%${document_type.trim()}%`);
  }
  if (document_name?.trim()) {
    query += " AND document_name LIKE ?";
    params.push(`%${document_name.trim()}%`);
  }
  if (rev?.trim()) {
        query += " AND rev LIKE ?";
        params.push(`%${rev.trim()}%`);
  }

  query += " ORDER BY created_at DESC, id DESC, rev DESC";

  const [rows] = await db_query(query, params);

  return res.render("pages/품질관리/품질문서관리", {
    title: "품질관리 - 품질문서관리",
    documents: rows,
    filters: { document_code, document_type, document_name },
  });
};

/** 🆕 등록 페이지 */
export const renderQualityDocumentInsert = async (req, res) => {
  return res.render("pages/품질관리/품질문서관리_INS", {
    title: "품질관리 - 품질문서등록",
  });
};

/** 🆕 등록 처리 */
/** 🆕 등록 처리 */
export const insertQualityDocument = async (req, res) => {
  try {
    const { document_code, document_type, rev, adcn_rev, document_name, remark } = req.body;
    const file = req.file;

    if (!document_code) {
      return res.send(`<script>alert('문서코드는 필수 입력 항목입니다.'); history.back();</script>`);
    }

    // rev 필수
    if (!rev || !rev.trim()) {
      return res.send( `<script>alert('REV는 필수 입력 항목입니다.'); history.back();</script>` );
    }

    // (document_code + rev) 중복 체크
    const [exist_rows] = await db_query(
      `SELECT id FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE document_code = ? AND IFNULL(rev,'') = IFNULL(?, '')`,
      [ document_code, rev ]
      );
    
      if ( exist_rows.length > 0 ) {
        return res.send( `<script>alert('이미 등록된 도면코드 + REV 조합입니다.'); history.back();</script>` );
    }

    let filePath = null;
    let fileName = null;

    // 📌 파일 저장
    if (file) {
      // ✅ 한글 파일명 인코딩 복구
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');

      const ext = path.extname(originalName);
      const savedFileName = `${document_code}_${Date.now()}${ext}`;

      const fullPath = path.join(UPLOAD_DIR, savedFileName);

      fs.writeFileSync(fullPath, file.buffer);

      filePath = `/uploads/quality-document/${savedFileName}`; // DB 저장용
      fileName = originalName;                          // 원본 파일명 (한글 정상)
    }

    await db_query(
      `INSERT INTO ${TABLE.TB_QUALITY_DOCUMENT}
        (document_code, document_type, rev, adcn_rev, document_name,
         file_path, file_name, remark, created_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        document_code,
        document_type || null,
        rev || null,
        adcn_rev || null,
        document_name || "",
        filePath,
        fileName,
        remark || "",
        req?.user?.id ?? "system",
      ]
    );

    return res.send(`
      <script>
        alert('✅ 문서가 등록되었습니다.');
        window.location.href='/quality-document';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "문서 등록 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('문서 등록 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};


/** ✏️ 수정 페이지 */
export const renderQualityDocumentUpdate = async (req, res) => {
  const { id } = req.params;
  const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id = ?`, [id]);

  if (rows.length === 0) {
    return res.status(404).send(`<script>alert('해당 문서 정보를 찾을 수 없습니다.'); history.back();</script>`);
  }

  return res.render("pages/품질관리/품질문서관리_UPD", {
    title: "품질관리 - 품질문서수정",
    document: rows[0],
  });
};

/** ✏️ 수정 처리 */
export const updateQualityDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { document_type, rev, adcn_rev, document_name, remark } = req.body;
    const file = req.file;

    // 기존 문서 조회
    const [existRows] = await db_query(`SELECT * FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id = ?`, [id]);
    if (existRows.length === 0) {
      return res.send(`<script>alert('해당 문서를 찾을 수 없습니다.'); history.back();</script>`);
    }

    const existDoc = existRows[0];
    let filePath = existDoc.file_path;
    let fileName = existDoc.file_name;

    // 새 파일이 업로드되면 기존 파일 삭제 후 새 파일 저장
    if (file) {
      // 기존 파일 삭제
      if (existDoc.file_path) {
        const oldFilePath = path.join(__dirname, "../../", existDoc.file_path);
        if (fs.existsSync(oldFilePath)) {
          fs.unlinkSync(oldFilePath);
        }
      }

      // 새 파일 저장
      const ext = path.extname(file.originalname);
      const savedFileName = `${existDoc.document_code}_${Date.now()}${ext}`;
      const fullPath = path.join(UPLOAD_DIR, savedFileName);
      fileName = file.originalname;

      fs.writeFileSync(fullPath, file.buffer);
      filePath = `/uploads/quality-document/${savedFileName}`;
    }

    await db_query(
      `UPDATE ${TABLE.TB_QUALITY_DOCUMENT}
       SET document_type=?, rev=?, adcn_rev=?, document_name=?, file_path=?, file_name=?, remark=?, updated_user_id=?
       WHERE id=?`,
      [
        document_type || null,
        rev || null,
        adcn_rev || null,
        document_name || "",
        filePath,
        fileName,
        remark || "",
        req?.user?.id ?? "system",
        id,
      ]
    );

    return res.send(`
      <script>
        alert('✅ 수정 완료');
        window.location.href='/quality-document';
      </script>
    `);
  } catch (err) {
    await logError({
      message: "문서 수정 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('문서 수정 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 🗑 삭제 */
export const batchDeleteQualityDocuments = async (req, res) => {
  try {
    const ids = req.body.delete_ids || [];
    const idArray = Array.isArray(ids) ? ids : [ids];

    if (idArray.length > 0) {
      // 파일 삭제
      const [docs] = await db_query(`SELECT file_path FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id IN (?)`, [idArray]);
      for (const doc of docs) {
        if (doc.file_path) {
          const fullPath = path.join(__dirname, "../../", doc.file_path);
          if (fs.existsSync(fullPath)) {
            fs.unlinkSync(fullPath);
          }
        }
      }

      // DB 삭제
      await db_query(`DELETE FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id IN (?)`, [idArray]);
    }

    return res.send(`<script>alert('🗑️ 선택된 문서가 삭제되었습니다.'); window.location.href='/quality-document';</script>`);
  } catch (err) {
    await logError({
      message: "문서 삭제 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.send(`<script>alert('문서 삭제 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 📥 파일 다운로드 */
export const downloadQualityDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id = ?`, [id]);

    if (rows.length === 0 || !rows[0].file_path) {
      return res.status(404).send(`<script>alert('파일을 찾을 수 없습니다.'); history.back();</script>`);
    }

    const doc = rows[0];
    const fullPath = path.join(__dirname, "../../", doc.file_path);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).send(`<script>alert('파일이 서버에 존재하지 않습니다.'); history.back();</script>`);
    }

    return res.download(fullPath, doc.file_name || path.basename(fullPath));
  } catch (err) {
    await logError({
      message: "파일 다운로드 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).send(`<script>alert('파일 다운로드 중 오류가 발생했습니다.'); history.back();</script>`);
  }
};

/** 👁 파일 미리보기 (PDF, 이미지) */
export const viewQualityDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db_query(`SELECT * FROM ${TABLE.TB_QUALITY_DOCUMENT} WHERE id = ?`, [id]);

    if (rows.length === 0 || !rows[0].file_path) {
      return res.status(404).json({ success: false, message: "파일을 찾을 수 없습니다." });
    }

    const doc = rows[0];
    const fullPath = path.join(__dirname, "../../", doc.file_path);

    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "파일이 서버에 존재하지 않습니다." });
    }

    const ext = path.extname(fullPath).toLowerCase();
    let contentType = "application/octet-stream";

    if (ext === ".pdf") contentType = "application/pdf";
    else if ([".jpg", ".jpeg"].includes(ext)) contentType = "image/jpeg";
    else if (ext === ".png") contentType = "image/png";
    else if (ext === ".gif") contentType = "image/gif";

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(doc.file_name || "file")}"`);

    const fileStream = fs.createReadStream(fullPath);
    fileStream.pipe(res);
  } catch (err) {
    await logError({
      message: "파일 미리보기 오류: " + (err?.message ?? String(err)),
      url: req.originalUrl,
      userName: req.user?.name || req.user?.username || null,
      ip: req.ip,
      stack: err.stack,
    });
    return res.status(500).json({ success: false, message: "파일 조회 중 오류가 발생했습니다." });
  }
};
