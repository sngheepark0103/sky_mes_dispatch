import { db_query } from './database/connection.js';

async function updatePermissions() {
    try {
        const query = `
            UPDATE tb_user_info
            SET menu_permissions = CONCAT(IFNULL(menu_permissions, ''), '/배차정보/배차등록/배차이력관리')
            WHERE user_name IN ('박승희', '황지황')
              AND IFNULL(menu_permissions, '') NOT LIKE '%배차정보%';
        `;
        
        const [result] = await db_query(query);
        console.log("권한 업데이트 성공:", result.affectedRows, "건 처리됨");
    } catch (err) {
        console.error("DB 업데이트 에러:", err);
    }
    process.exit(0);
}

updatePermissions();
