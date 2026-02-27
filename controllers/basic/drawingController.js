import { TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath( import.meta.url );
const __dirname = path.dirname( __filename );

// 파일 저장 디렉토리
const upload_dir = path.resolve( __dirname, "../../uploads/drawings" );

// 디렉토리 생성
if ( !fs.existsSync( upload_dir ) ) {
    fs.mkdirSync( upload_dir, { recursive: true } );
}

const getTableName = () => {
    return TABLE?.TB_DRAWINGS || "tb_drawings";
};

/** 목록 조회 + 검색 */
export const getAllDrawings = async ( req, res ) => {
    const drawing_code = req.query?.drawing_code;
    const drawing_type = req.query?.drawing_type;
    const drawing_name = req.query?.drawing_name;
    const rev = req.query?.rev;
    const zone = req.query?.zone;
    const sheet = req.query?.sheet;

    let query = `SELECT * FROM ${getTableName()} WHERE 1=1`;
    const params = [];

    if ( drawing_code?.trim() ) {
        query += " AND drawing_code LIKE ?";
        params.push( `%${drawing_code.trim()}%` );
    }

    if ( drawing_type?.trim() ) {
        query += " AND drawing_type LIKE ?";
        params.push( `%${drawing_type.trim()}%` );
    }

    if ( drawing_name?.trim() ) {
        query += " AND drawing_name LIKE ?";
        params.push( `%${drawing_name.trim()}%` );
    }

    if ( rev?.trim() ) {
        query += " AND rev LIKE ?";
        params.push( `%${rev.trim()}%` );
    }

    if ( zone?.trim() ) {
        query += " AND zone LIKE ?";
        params.push( `%${zone.trim()}%` );
    }

    if ( sheet?.trim() ) {
        query += " AND sheet LIKE ?";
        params.push( `%${sheet.trim()}%` );
    }

    query += " ORDER BY created_at DESC, id DESC, rev DESC";

    const [rows] = await db_query( query, params );

    return res.render( "pages/기술관리/도면관리대장", {
        title: "기준정보 - 도면관리대장",
        drawings: rows,
        filters: {
            drawing_code,
            drawing_type,
            drawing_name,
            rev,
            zone,
            sheet,
        },
    } );
};

/** 등록 페이지 */
export const renderDrawingInsert = async ( req, res ) => {
    return res.render( "pages/기술관리/도면관리대장_INS", {
        title: "기준정보 - 도면등록",
    } );
};

/** 등록 처리 */
export const insertDrawing = async ( req, res ) => {
    try {
        const drawing_code = req.body?.drawing_code;
        const drawing_type = req.body?.drawing_type;
        const drawing_name = req.body?.drawing_name;
        const rev = req.body?.rev || null;
        const adcn_rev = req.body?.adcn_rev || null;
        const zone = req.body?.zone || null;
        const sheet = req.body?.sheet || null;
        const remark = req.body?.remark || "";
        const file = req.file;

        if ( !drawing_code ) {
            return res.send( `<script>alert('도면코드는 필수 입력 항목입니다.'); history.back();</script>` );
        }

        if ( !drawing_type ) {
            return res.send( `<script>alert('도면유형은 필수 입력 항목입니다.'); history.back();</script>` );
        }

        // rev 필수
        if (!rev || !rev.trim()) {
            return res.send( `<script>alert('REV는 필수 입력 항목입니다.'); history.back();</script>` );
        }


        // (drawing_code + rev) 중복 체크
        const [exist_rows] = await db_query(
            `SELECT id FROM ${getTableName()} WHERE drawing_code = ? AND IFNULL(rev,'') = IFNULL(?, '')`,
            [ drawing_code, rev ]
        );

        if ( exist_rows.length > 0 ) {
            return res.send( `<script>alert('이미 등록된 도면코드 + REV 조합입니다.'); history.back();</script>` );
        }

        let file_path = null;
        let file_name = null;

        // 파일 저장
        if ( file ) {
            const original_name = Buffer.from( file.originalname, "latin1" ).toString( "utf8" );
            const ext = path.extname( original_name );
            const saved_file_name = `${drawing_code}_${Date.now()}${ext}`;
            const full_path = path.join( upload_dir, saved_file_name );

            fs.writeFileSync( full_path, file.buffer );

            file_path = `/uploads/drawings/${saved_file_name}`;
            file_name = original_name;
        }

        await db_query(
            `INSERT INTO ${getTableName()}
            (
                drawing_code,
                drawing_type,
                drawing_name,
                rev,
                adcn_rev,
                zone,
                sheet,
                file_path,
                file_name,
                remark,
                created_user_id
            )
            VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )`,
            [
                drawing_code,
                drawing_type,
                drawing_name || "",
                rev,
                adcn_rev,
                zone,
                sheet,
                file_path,
                file_name,
                remark,
                req?.user?.id ?? "system",
            ]
        );

        return res.send( `
            <script>
                alert('도면이 등록되었습니다.');
                window.location.href='/drawings';
            </script>
        ` );
    } catch ( err ) {
        await logError( {
            message: "도면 등록 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.send( `<script>alert('도면 등록 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};

/** 수정 페이지 */
export const renderDrawingUpdate = async ( req, res ) => {
    const id = req.params?.id;

    const [rows] = await db_query(
        `SELECT * FROM ${getTableName()} WHERE id = ?`,
        [id]
    );

    if ( rows.length === 0 ) {
        return res
            .status( 404 )
            .send( `<script>alert('해당 도면 정보를 찾을 수 없습니다.'); history.back();</script>` );
    }

    return res.render( "pages/기술관리/도면관리대장_UPD", {
        title: "기준정보 - 도면수정",
        drawing: rows[0],
    } );
};

/** 수정 처리 */
export const updateDrawing = async ( req, res ) => {
    try {
        const id = req.params?.id;

        const drawing_type = req.body?.drawing_type || null;
        const drawing_name = req.body?.drawing_name || "";
        const rev = req.body?.rev || null;
        const adcn_rev = req.body?.adcn_rev || null;
        const zone = req.body?.zone || null;
        const sheet = req.body?.sheet || null;
        const remark = req.body?.remark || "";
        const file = req.file;

        const [exist_rows] = await db_query(
            `SELECT * FROM ${getTableName()} WHERE id = ?`,
            [id]
        );

        if ( exist_rows.length === 0 ) {
            return res.send( `<script>alert('해당 도면을 찾을 수 없습니다.'); history.back();</script>` );
        }

        const exist_drawing = exist_rows[0];

        let file_path = exist_drawing.file_path;
        let file_name = exist_drawing.file_name;

        if ( file ) {
            if ( exist_drawing.file_path ) {
                const old_full_path = path.join( __dirname, "../../", exist_drawing.file_path );
                if ( fs.existsSync( old_full_path ) ) {
                    fs.unlinkSync( old_full_path );
                }
            }

            const original_name = Buffer.from( file.originalname, "latin1" ).toString( "utf8" );
            const ext = path.extname( original_name );
            const saved_file_name = `${exist_drawing.drawing_code}_${Date.now()}${ext}`;
            const new_full_path = path.join( upload_dir, saved_file_name );

            fs.writeFileSync( new_full_path, file.buffer );

            file_path = `/uploads/drawings/${saved_file_name}`;
            file_name = original_name;
        }

        await db_query(
            `UPDATE ${getTableName()}
            SET
                drawing_type = ?,
                drawing_name = ?,
                rev = ?,
                adcn_rev = ?,
                zone = ?,
                sheet = ?,
                file_path = ?,
                file_name = ?,
                remark = ?,
                updated_user_id = ?
            WHERE id = ?`,
            [
                drawing_type,
                drawing_name,
                rev,
                adcn_rev,
                zone,
                sheet,
                file_path,
                file_name,
                remark,
                req?.user?.id ?? "system",
                id,
            ]
        );

        return res.send( `
            <script>
                alert('수정 완료');
                window.location.href='/drawings';
            </script>
        ` );
    } catch ( err ) {
        await logError( {
            message: "도면 수정 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.send( `<script>alert('도면 수정 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};

/** 삭제 */
export const batchDeleteDrawings = async ( req, res ) => {
    try {
        const ids = req.body?.delete_ids || [];
        const id_array = Array.isArray( ids ) ? ids : [ids];

        if ( id_array.length > 0 ) {
            const [rows] = await db_query(
                `SELECT file_path FROM ${getTableName()} WHERE id IN (?)`,
                [id_array]
            );

            for ( const row of rows ) {
                if ( row.file_path ) {
                    const full_path = path.join( __dirname, "../../", row.file_path );
                    if ( fs.existsSync( full_path ) ) {
                        fs.unlinkSync( full_path );
                    }
                }
            }

            await db_query(
                `DELETE FROM ${getTableName()} WHERE id IN (?)`,
                [id_array]
            );
        }

        return res.send( `<script>alert('선택된 도면이 삭제되었습니다.'); window.location.href='/drawings';</script>` );
    } catch ( err ) {
        await logError( {
            message: "도면 삭제 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.send( `<script>alert('도면 삭제 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};

/** 파일 다운로드 */
export const downloadDrawing = async ( req, res ) => {
    try {
        const id = req.params?.id;

        const [rows] = await db_query(
            `SELECT * FROM ${getTableName()} WHERE id = ?`,
            [id]
        );

        if ( rows.length === 0 || !rows[0].file_path ) {
            return res.status( 404 ).send( `<script>alert('파일을 찾을 수 없습니다.'); history.back();</script>` );
        }

        const drawing = rows[0];
        const full_path = path.join( __dirname, "../../", drawing.file_path );

        if ( !fs.existsSync( full_path ) ) {
            return res.status( 404 ).send( `<script>alert('파일이 서버에 존재하지 않습니다.'); history.back();</script>` );
        }

        return res.download( full_path, drawing.file_name || path.basename( full_path ) );
    } catch ( err ) {
        await logError( {
            message: "도면 파일 다운로드 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.status( 500 ).send( `<script>alert('파일 다운로드 중 오류가 발생했습니다.'); history.back();</script>` );
    }
};

/** 파일 미리보기 (PDF, 이미지) */
export const viewDrawing = async ( req, res ) => {
    try {
        const id = req.params?.id;

        const [rows] = await db_query(
            `SELECT * FROM ${getTableName()} WHERE id = ?`,
            [id]
        );

        if ( rows.length === 0 || !rows[0].file_path ) {
            return res.status( 404 ).json( { success: false, message: "파일을 찾을 수 없습니다." } );
        }

        const drawing = rows[0];
        const full_path = path.join( __dirname, "../../", drawing.file_path );

        if ( !fs.existsSync( full_path ) ) {
            return res.status( 404 ).json( { success: false, message: "파일이 서버에 존재하지 않습니다." } );
        }

        const ext = path.extname( full_path ).toLowerCase();
        let content_type = "application/octet-stream";

        if ( ext === ".pdf" ) { content_type = "application/pdf"; }
        else if ( [".jpg", ".jpeg"].includes( ext ) ) { content_type = "image/jpeg"; }
        else if ( ext === ".png" ) { content_type = "image/png"; }
        else if ( ext === ".gif" ) { content_type = "image/gif"; }

        res.setHeader( "Content-Type", content_type );
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${encodeURIComponent( drawing.file_name || "file" )}"`
        );

        const file_stream = fs.createReadStream( full_path );
        file_stream.pipe( res );
    } catch ( err ) {
        await logError( {
            message: "도면 파일 미리보기 오류: " + ( err?.message ?? String( err ) ),
            url: req.originalUrl,
            userName: req.user?.name || req.user?.username || null,
            ip: req.ip,
            stack: err.stack,
        } );

        return res.status( 500 ).json( { success: false, message: "파일 조회 중 오류가 발생했습니다." } );
    }
};
