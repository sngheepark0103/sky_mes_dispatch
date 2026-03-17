import { STATE, TABLE } from "../../constants/constants.js";
import { db_query } from "../../database/connection.js";

const generateEstimateOrderId = async ( offset = 0 ) => {
    const [ rows ] = await db_query(
        `
        SELECT id
        FROM ${TABLE.TB_ESTIMATE_ORDER}
        WHERE id REGEXP '^EST[0-9]{6}$'
        ORDER BY id DESC
        LIMIT 1
        `
    );

    let seq = 1;

    if ( rows.length > 0 ) {
        const last_id = rows[0].id;
        const last_seq = parseInt( last_id.replace( "EST", "" ), 10 );
        seq = last_seq + 1;
    }

    return `EST${String( seq + offset ).padStart( 6, "0" )}`;
};

const normalizeEstimateOrderId = ( id ) => {
    return String( id || "" ).trim().toUpperCase();
};

const isValidEstimateOrderId = ( id ) => {
    return /^EST[0-9]{6}$/.test( normalizeEstimateOrderId( id ) );
};

export const checkEstimateOrderIdExists = async ( req, res ) => {
    try {
        const { id } = req.query;

        if ( !id || !id.trim() ) {
            return res.json( {
                success: false,
                message: "ID가 필요합니다."
            } );
        }

        const normalized_id = normalizeEstimateOrderId( id );

        const [ rows ] = await db_query(
            `
            SELECT id
            FROM ${TABLE.TB_ESTIMATE_ORDER}
            WHERE UPPER( id ) = ?
            `,
            [ normalized_id ]
        );

        return res.json( {
            success: true,
            exists: rows.length > 0
        } );
    } catch ( err ) {
        return res.json( {
            success: false,
            message: err.message
        } );
    }
};

export const renderEstimateOrderPage = ( req, res ) => {
    res.render( "pages/영업관리/예상수주", {
        title: "영업관리 - 예상수주"
    } );
};

export const getEstimateOrderList = async ( req, res ) => {
    try {
        const {
            filterType,
            filterKeyword,
            filterDateType,
            dateStart,
            dateEnd
        } = req.query;

        let where_conditions = [
            `o.order_state_code >= ${STATE.일반수주_등록}`,
            `o.order_state_code != ${STATE.삭제}`
        ];

        let query_params = [];

        if ( filterType && filterKeyword && filterKeyword.trim() ) {
            const keyword = filterKeyword.trim();

            if ( filterType === "id" ) {
                where_conditions.push( `o.id LIKE ?` );
                query_params.push( `%${keyword}%` );
            } else if ( filterType === "product_no" ) {
                where_conditions.push( `o.product_code LIKE ?` );
                query_params.push( `%${keyword}%` );
            } else if ( filterType === "product_name" ) {
                where_conditions.push( `p.product_name LIKE ?` );
                query_params.push( `%${keyword}%` );
            } else if ( filterType === "customer_name" ) {
                where_conditions.push( `c.customer_name LIKE ?` );
                query_params.push( `%${keyword}%` );
            } else if ( filterType === "issue_user_name" ) {
                where_conditions.push( `u.user_name LIKE ?` );
                query_params.push( `%${keyword}%` );
            }
        }

        if ( filterDateType && filterDateType !== "all" ) {
            if ( dateStart ) {
                where_conditions.push( `o.${filterDateType} >= ?` );
                query_params.push( dateStart );
            }

            if ( dateEnd ) {
                where_conditions.push( `o.${filterDateType} <= ?` );
                query_params.push( dateEnd );
            }
        }

        const where_clause = where_conditions.join( " AND " );

        const [ rows ] = await db_query(
            `
            SELECT
                o.*,
                p.product_name,
                c.customer_name,
                u.user_name AS issue_user_name
            FROM ${TABLE.TB_ESTIMATE_ORDER} o
            LEFT JOIN ${TABLE.TB_PRODUCT} p
                ON o.product_code = p.product_code
            LEFT JOIN ${TABLE.TB_CUSTOMER_INFO} c
                ON o.customer_code = c.customer_code
            LEFT JOIN ${TABLE.TB_USER_INFO} u
                ON o.issue_user_id = u.user_id
            WHERE ${where_clause}
            ORDER BY o.created_at DESC
            `,
            query_params
        );

        return res.json( {
            success: true,
            data: rows
        } );
    } catch ( err ) {
        console.error( "예상수주 목록 조회 오류:", err );
        return res.json( {
            success: false,
            message: "조회 실패"
        } );
    }
};

export const renderEstimateOrderInsert = async ( req, res ) => {
    try {
        const [ products ] = await db_query( `
            SELECT *
            FROM ${TABLE.TB_PRODUCT}
            ORDER BY product_code ASC
        ` );

        const [ customers ] = await db_query( `
            SELECT *
            FROM ${TABLE.TB_CUSTOMER_INFO}
            ORDER BY customer_name ASC
        ` );

        const [ users ] = await db_query( `
            SELECT *
            FROM ${TABLE.TB_USER_INFO}
            ORDER BY user_name ASC
        ` );

        res.render( "pages/영업관리/예상수주_INS", {
            title: "예상수주 등록",
            products,
            customers,
            users
        } );
    } catch ( err ) {
        console.error( "예상수주 등록 페이지 로딩 오류:", err );
        res.send( `<pre>${err.message}</pre>` );
    }
};

export const insertEstimateOrder = async ( req, res ) => {
    try {
        const {
            product_code,
            customer_code,
            qty,
            price,
            issue_dt,
            closing_dt,
            remark,
            issue_user_id,
            custom_order_id
        } = req.body;

        const clean_qty = Number( qty ) || 0;
        const clean_price = Number( price ) || 0;

        if ( clean_qty <= 0 || clean_price <= 0 ) {
            return res.send( `
                <script>
                    alert( "수량과 단가를 확인해주세요." );
                    history.back();
                </script>
            ` );
        }

        let order_id;
        const normalized_custom_order_id = normalizeEstimateOrderId( custom_order_id );

        if ( normalized_custom_order_id ) {
            if ( !isValidEstimateOrderId( normalized_custom_order_id ) ) {
                return res.send( `
                    <script>
                        alert( "예상수주 번호는 EST000001 형식으로 입력해주세요." );
                        history.back();
                    </script>
                ` );
            }

            const [ existing ] = await db_query(
                `
                SELECT id
                FROM ${TABLE.TB_ESTIMATE_ORDER}
                WHERE UPPER( id ) = ?
                `,
                [ normalized_custom_order_id ]
            );

            if ( existing.length > 0 ) {
                return res.send( `
                    <script>
                        alert( "이미 존재하는 예상수주 번호입니다." );
                        history.back();
                    </script>
                ` );
            }

            order_id = normalized_custom_order_id;
        } else {
            order_id = await generateEstimateOrderId();
        }

        await db_query(
            `
            INSERT INTO ${TABLE.TB_ESTIMATE_ORDER}
            (
                id,
                order_state_code,
                product_code,
                customer_code,
                qty,
                price,
                issue_user_id,
                issue_dt,
                closing_dt,
                remark,
                created_user_id
            )
            VALUES
            (
                ?,
                ${STATE.일반수주_등록},
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?
            )
            `,
            [
                order_id,
                product_code,
                customer_code || null,
                clean_qty,
                clean_price,
                issue_user_id,
                issue_dt,
                closing_dt,
                remark || "",
                req?.user?.id ?? "system"
            ]
        );

        return res.redirect( "/estimate-orders" );
    } catch ( err ) {
        console.error( "예상수주 등록 오류:", err );
        return res.send( `<pre>${err.message}</pre>` );
    }
};

export const renderEstimateOrderUpdate = async ( req, res ) => {
    try {
        const { id } = req.params;

        const [ orders ] = await db_query(
            `
            SELECT
                a.*,
                b.user_name
            FROM ${TABLE.TB_ESTIMATE_ORDER} a
            INNER JOIN ${TABLE.TB_USER_INFO} b
                ON a.issue_user_id = b.user_id
            WHERE a.id = ?
              AND a.order_state_code != ${STATE.삭제}
            `,
            [ id ]
        );

        if ( orders.length === 0 ) {
            return res.send( `<script>alert("예상수주 정보를 찾을 수 없습니다."); history.back();</script>` );
        }

        res.render( "pages/영업관리/예상수주_UPD", {
            title: "예상수주 수정",
            order: orders[0]
        } );
    } catch ( err ) {
        console.error( "예상수주 수정 페이지 오류:", err );
        res.send( `<pre>${err.message}</pre>` );
    }
};

export const updateEstimateOrder = async ( req, res ) => {
    try {
        const {
            id,
            product_code,
            customer_code,
            qty,
            price,
            issue_dt,
            closing_dt,
            remark
        } = req.body;

        const clean_qty = Number( qty ) || 0;
        const clean_price = Number( price ) || 0;

        if ( !id ) {
            throw new Error( "ID 누락" );
        }

        if ( clean_qty <= 0 || clean_price <= 0 ) {
            return res.send( `
                <script>
                    alert( "수량과 단가를 확인해주세요." );
                    history.back();
                </script>
            ` );
        }

        await db_query(
            `
            UPDATE ${TABLE.TB_ESTIMATE_ORDER}
            SET
                product_code = ?,
                customer_code = ?,
                qty = ?,
                price = ?,
                issue_dt = ?,
                closing_dt = ?,
                remark = ?,
                updated_user_id = ?,
                updated_at = NOW()
            WHERE id = ?
            `,
            [
                product_code,
                customer_code || null,
                clean_qty,
                clean_price,
                issue_dt,
                closing_dt,
                remark || "",
                req?.user?.id ?? "system",
                id
            ]
        );

        return res.redirect( "/estimate-orders" );
    } catch ( err ) {
        console.error( "예상수주 수정 오류:", err );
        return res.send( `<pre>${err.message}</pre>` );
    }
};

export const deleteEstimateOrders = async ( req, res ) => {
    try {
        const { order_ids } = req.body;

        if ( !order_ids?.length ) {
            return res.json( {
                success: false,
                message: "삭제할 항목 없음"
            } );
        }

        const placeholders = order_ids.map( () => "?" ).join( "," );

        const [ rows ] = await db_query(
            `
            SELECT id, order_state_code
            FROM ${TABLE.TB_ESTIMATE_ORDER}
            WHERE id IN (${placeholders})
              AND order_state_code != ${STATE.삭제}
            `,
            order_ids
        );

        if ( !rows.length ) {
            return res.json( {
                success: false,
                message: "존재하지 않는 데이터입니다."
            } );
        }

        const invalid = rows.filter(
            ( row_item ) => row_item.order_state_code > STATE.일반수주_등록
        );

        if ( invalid.length > 0 ) {
            const invalid_list = invalid.map( ( item ) => `"${item.id}"` ).join( ", " );
            return res.json( {
                success: false,
                message: `Order no: [${invalid_list}]는 진행 중이므로 삭제할 수 없습니다.`
            } );
        }

        const valid_ids = rows.map( ( row_item ) => row_item.id );
        const delete_placeholders = valid_ids.map( () => "?" ).join( "," );

        await db_query(
            `
            DELETE FROM ${TABLE.TB_ESTIMATE_ORDER}
            WHERE id IN (${delete_placeholders})
            `,
            valid_ids
        );

        return res.json( { success: true } );
    } catch ( err ) {
        return res.json( {
            success: false,
            message: err.message
        } );
    }
};