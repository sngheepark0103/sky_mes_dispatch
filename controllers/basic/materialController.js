import { TABLE, MATERIAL_TYPE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";
import { logError } from "../../utils/errorLogger.js";

const VIEW_MAP = {
    [MATERIAL_TYPE.원자재]: {
        list: "pages/기준정보/자재정보_원자재",
        ins: "pages/기준정보/자재정보_원자재_INS",
        upd: "pages/기준정보/자재정보_원자재_UPD",
    },
    [MATERIAL_TYPE.부자재]: {
        list: "pages/기준정보/자재정보_부자재",
        ins: "pages/기준정보/자재정보_부자재_INS",
        upd: "pages/기준정보/자재정보_부자재_UPD",
    },
    [MATERIAL_TYPE.하드웨어]: {
        list: "pages/기준정보/자재정보_하드웨어",
        ins: "pages/기준정보/자재정보_하드웨어_INS",
        upd: "pages/기준정보/자재정보_하드웨어_UPD",
    },
};

/** 목록 조회 + 검색 */
export const getAllMaterials = async ( req, res ) => {
    const { material_code, material_name, m_type, hazardous_yn, type } = req.query;

    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type ) ? type : MATERIAL_TYPE.원자재;

    let query = `SELECT * FROM ${TABLE.TB_MATERIAL} WHERE material_type = ?`;
    const params = [ current_type ];

    if ( material_code?.trim() ) {
        query += " AND material_code LIKE ?";
        params.push( `%${material_code.trim()}%` );
    }

    if ( material_name?.trim() ) {
        query += " AND material_name LIKE ?";
        params.push( `%${material_name.trim()}%` );
    }

    if ( m_type?.trim() ) {
        query += " AND m_type LIKE ?";
        params.push( `%${m_type.trim()}%` );
    }

    if ( hazardous_yn?.trim() ) {
        query += " AND hazardous_yn = ?";
        params.push( hazardous_yn.trim() );
    }

    query += " ORDER BY created_at DESC";

    const [ rows ] = await db_query( query, params );

    return res.render( VIEW_MAP[ current_type ].list, {
        title: `기준정보 - 자재정보 (${current_type})`,
        materials: rows,
        filters: { material_code, material_name, m_type, hazardous_yn },
        currentType: current_type,
        MATERIAL_TYPE,
    } );
};

/** 등록 페이지 */
export const renderMaterialInsert = ( req, res ) => {
    const { type } = req.query;
    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type ) ? type : MATERIAL_TYPE.원자재;

    return res.render( VIEW_MAP[ current_type ].ins, {
        title: `기준정보 - ${current_type} 등록`,
        currentType: current_type,
        MATERIAL_TYPE,
    } );
};

/** 등록 처리 */
export const insertMaterial = async ( req, res ) => {
    const { type } = req.query;
    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type ) ? type : MATERIAL_TYPE.원자재;

    const {
        material_code,
        material_name,
        description,
        material_en_name,
        m_type,
        alloy,
        shape,
        ui,
        od,
        wt,
        t,
        w,
        l,
        spec,
        spec2,
        temper,
        temper_s,
        temper_e,
        qty,
        unit,
        unit_twl,
        hazardous_yn,
        product_name_usage,
        usage_amount,
        remark,
    } = req.body;

    if ( !material_code || !material_name ) {
        return res.send( `
            <script>
                alert('자재코드와 자재명은 필수 항목입니다.');
                history.back();
            </script>
        ` );
    }

    try {
        await db_query(
            `
            INSERT INTO ${TABLE.TB_MATERIAL} (
                material_code,
                material_name,
                description,
                material_type,
                material_en_name,
                m_type,
                alloy,
                shape,
                ui,
                od,
                wt,
                t,
                w,
                l,
                spec,
                spec2,
                temper,
                temper_s,
                temper_e,
                qty,
                unit,
                unit_twl,
                hazardous_yn,
                product_name_usage,
                usage_amount,
                remark,
                created_user_id
            ) VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )
            `,
            [
                material_code,
                material_name,
                description || null,
                current_type,
                material_en_name || null,
                m_type || null,
                alloy || null,
                shape || null,
                ui || null,
                od || null,
                wt || null,
                t || null,
                w || null,
                l || null,
                spec || null,
                spec2 || null,
                temper || null,
                temper_s || null,
                temper_e || null,
                qty || 0,
                unit || "EA",
                unit_twl || "T/W/L",
                hazardous_yn || "N",
                product_name_usage || null,
                usage_amount || null,
                remark || null,
                req?.user?.id ?? "system",
            ]
        );

        return res.send( `
            <script>
                alert('✅ ${current_type}가 등록되었습니다.');
                window.location.href='/materials?type=${encodeURIComponent( current_type )}';
            </script>
        ` );
    } catch ( err ) {
        logError( err );
        return res.send( `
            <script>
                alert('❌ 자재 등록 중 오류가 발생했습니다.');
                history.back();
            </script>
        ` );
    }
};

/** 수정 페이지 */
export const renderMaterialUpdate = async ( req, res ) => {
    const { id } = req.params;
    const { type } = req.query;

    const [ rows ] = await db_query( `SELECT * FROM ${TABLE.TB_MATERIAL} WHERE id = ?`, [ id ] );

    if ( rows.length === 0 ) {
        return res
            .status( 404 )
            .send( `<script>alert('해당 자재 정보를 찾을 수 없습니다.'); history.back();</script>` );
    }

    const material = rows[ 0 ];
    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type )
            ? type
            : material.material_type || MATERIAL_TYPE.원자재;

    return res.render( VIEW_MAP[ current_type ].upd, {
        title: `기준정보 - ${current_type} 수정`,
        material,
        currentType: current_type,
        MATERIAL_TYPE,
    } );
};

/** 수정 처리 */
export const updateMaterial = async ( req, res ) => {
    const { id } = req.params;
    const { type } = req.query;

    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type ) ? type : MATERIAL_TYPE.원자재;

    const {
        material_name,
        description,
        material_en_name,
        m_type,
        alloy,
        shape,
        ui,
        od,
        wt,
        t,
        w,
        l,
        spec,
        spec2,
        temper,
        temper_s,
        temper_e,
        qty,
        unit,
        unit_twl,
        hazardous_yn,
        product_name_usage,
        usage_amount,
        remark,
    } = req.body;

    if ( !material_name ) {
        return res.send( `
            <script>
                alert('자재명은 필수 항목입니다.');
                history.back();
            </script>
        ` );
    }

    try {
        await db_query(
            `
            UPDATE ${TABLE.TB_MATERIAL}
            SET
                material_name = ?,
                description = ?,
                material_en_name = ?,
                m_type = ?,
                alloy = ?,
                shape = ?,
                ui = ?,
                od = ?,
                wt = ?,
                t = ?,
                w = ?,
                l = ?,
                spec = ?,
                spec2 = ?,
                temper = ?,
                temper_s = ?,
                temper_e = ?,
                qty = ?,
                unit = ?,
                unit_twl = ?,
                hazardous_yn = ?,
                product_name_usage = ?,
                usage_amount = ?,
                remark = ?,
                updated_user_id = ?
            WHERE id = ?
            `,
            [
                material_name,
                description || null,
                material_en_name || null,
                m_type || null,
                alloy || null,
                shape || null,
                ui || null,
                od || null,
                wt || null,
                t || null,
                w || null,
                l || null,
                spec || null,
                spec2 || null,
                temper || null,
                temper_s || null,
                temper_e || null,
                qty || 0,
                unit || "EA",
                unit_twl || "",
                hazardous_yn || "N",
                product_name_usage || null,
                usage_amount || null,
                remark || null,
                req?.user?.id ?? "system",
                id,
            ]
        );

        return res.send( `
            <script>
                alert('✅ ${current_type} 정보가 수정되었습니다.');
                window.location.href='/materials?type=${encodeURIComponent( current_type )}';
            </script>
        ` );
    } catch ( err ) {
        logError( err );
        return res.send( `
            <script>
                alert('❌ 수정 중 오류가 발생했습니다.');
                history.back();
            </script>
        ` );
    }
};

/** 삭제 */
export const batchDeleteMaterials = async ( req, res ) => {
    const { type } = req.query;
    const current_type =
        type && Object.values( MATERIAL_TYPE ).includes( type ) ? type : MATERIAL_TYPE.원자재;

    const ids = req.body.delete_ids || [];
    const id_array = Array.isArray( ids ) ? ids : [ ids ];

    if ( id_array.length > 0 ) {
        await db_query( `DELETE FROM ${TABLE.TB_MATERIAL} WHERE id IN (?)`, [ id_array ] );
    }

    return res.send(
        `<script>alert('선택된 자재가 삭제되었습니다.'); window.location.href='/materials?type=${encodeURIComponent(
            current_type
        )}';</script>`
    );
};
