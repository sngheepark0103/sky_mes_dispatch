const fs = require('fs');
const path = require('path');

function fixRole() {
    const rootDir = "c:/Users/snghe/OneDrive/블루비즈/아인스스카이/sky_mes/";
    const menuGroupsPath = path.join(rootDir, 'constants', 'menuGroups.js');

    let content = fs.readFileSync(menuGroupsPath, 'utf8');
    
    // Change role from "배차정보" to "생산종합현황판" (which they already have permission for)
    content = content.replace(/role: "배차정보"/g, 'role: "생산종합현황판"');
    content = content.replace(/role: "배차등록"/g, 'role: "생산종합현황판"');
    content = content.replace(/role: "배차이력관리"/g, 'role: "생산종합현황판"');

    fs.writeFileSync(menuGroupsPath, content, 'utf8');
}

fixRole();
