import connection from "../../database/connection.js";
import { TABLE } from "../../constants/constants.js";

export const getAssmPauseTypes = async ( req, res ) => {
    try {
        const [ rows ] = await connection.query(
            `
            SELECT id, pause_type_code, pause_type_name, is_active, remark, created_at
            FROM ${TABLE.TB_ASSM_PAUSE_TYPE}
            ORDER BY id ASC
            `
        );

        return res.json( { success: true, data: rows } );
    } catch ( err ) {
        console.error( "조립 일시정지 유형 목록 조회 오류:", err );
        return res.status( 500 ).json( { success: false, message: "조립 일시정지 유형 목록 조회 실패" } );
    }
};

export const insertAssmPauseType = async ( req, res ) => {
    const { pause_type_code, pause_type_name, remark } = req.body;
    const user_id = req.session?.user?.id || "system";

    try {
        const [ exists ] = await connection.query(
            `SELECT id FROM ${TABLE.TB_ASSM_PAUSE_TYPE} WHERE pause_type_code = ?`,
            [ pause_type_code ]
        );

        if ( exists.length > 0 ) {
            return res.json( { success: false, message: "이미 존재하는 조립 일시정지 유형 코드입니다." } );
        }

        await connection.query(
            `
            INSERT INTO ${TABLE.TB_ASSM_PAUSE_TYPE}
                ( pause_type_code, pause_type_name, remark, created_user_id )
            VALUES
                ( ?, ?, ?, ? )
            `,
            [ pause_type_code, pause_type_name, remark || "", user_id ]
        );

        return res.json( { success: true, message: "조립 일시정지 유형이 등록되었습니다." } );
    } catch ( err ) {
        console.error( "조립 일시정지 유형 등록 오류:", err );
        return res.status( 500 ).json( { success: false, message: "조립 일시정지 유형 등록 실패" } );
    }
};

export const toggleAssmPauseTypeActive = async ( req, res ) => {
    const { id, is_active } = req.body;
    const user_id = req.session?.user?.id || "system";

    try {
        await connection.query(
            `
            UPDATE ${TABLE.TB_ASSM_PAUSE_TYPE}
            SET is_active = ?, updated_user_id = ?
            WHERE id = ?
            `,
            [ is_active, user_id, id ]
        );

        return res.json( { success: true, message: "사용여부가 변경되었습니다." } );
    } catch ( err ) {
        console.error( "조립 일시정지 유형 사용여부 변경 오류:", err );
        return res.status( 500 ).json( { success: false, message: "사용여부 변경 실패" } );
    }
};

export const deleteAssmPauseType = async ( req, res ) => {
    const { id } = req.body;

    try {
        // 사용 중인지 확인 ( is_active = 1 이면 삭제 불가 )
        const [ used ] = await connection.query(
            `SELECT id FROM ${TABLE.TB_ASSM_PAUSE_TYPE} WHERE id = ? AND is_active = 1 LIMIT 1`,
            [ id ]
        );

        if ( used.length > 0 ) {
            return res.json( { success: false, message: "사용 중인 조립 일시정지 유형은 삭제할 수 없습니다." } );
        }

        await connection.query(
            `DELETE FROM ${TABLE.TB_ASSM_PAUSE_TYPE} WHERE id = ?`,
            [ id ]
        );

        return res.json( { success: true, message: "조립 일시정지 유형이 삭제되었습니다." } );
    } catch ( err ) {
        console.error( "조립 일시정지 유형 삭제 오류:", err );
        return res.status( 500 ).json( { success: false, message: "조립 일시정지 유형 삭제 실패" } );
    }
};
