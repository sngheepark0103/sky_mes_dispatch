const fs = require('fs');
const path = require('path');

function revertRole() {
    const rootDir = "c:/Users/snghe/OneDrive/블루비즈/아인스스카이/sky_mes/";
    const menuGroupsPath = path.join(rootDir, 'constants', 'menuGroups.js');

    let content = fs.readFileSync(menuGroupsPath, 'utf8');
    
    // The previous script replaced "배차정보" etc. with "생산종합현황판" but only for the role property.
    // Let's replace the whole block to be safe.
    
    const targetBlock = `
  {
    title: "배차관리",
    items: [
      { label: "배차정보", role: "생산종합현황판", href: "/dispatch/info", icon: "car-front" },
      { label: "배차등록", role: "생산종합현황판", href: "/dispatch/register", icon: "calendar-check" },
      { label: "배차이력관리", role: "생산종합현황판", href: "/dispatch/history", icon: "clock-history" }
    ]
  },`;

    const properBlock = `
  {
    title: "배차관리",
    items: [
      { label: "배차정보", role: "배차정보", href: "/dispatch/info", icon: "car-front" },
      { label: "배차등록", role: "배차등록", href: "/dispatch/register", icon: "calendar-check" },
      { label: "배차이력관리", role: "배차이력관리", href: "/dispatch/history", icon: "clock-history" }
    ]
  },`;

    if (content.includes('role: "생산종합현황판", href: "/dispatch/info"')) {
        content = content.replace(targetBlock, properBlock);
    } else {
        // Fallback regex replacement for just that section
        content = content.replace(/\{ label: "배차정보", role: "생산종합현황판"/g, '{ label: "배차정보", role: "배차정보"');
        content = content.replace(/\{ label: "배차등록", role: "생산종합현황판"/g, '{ label: "배차등록", role: "배차등록"');
        content = content.replace(/\{ label: "배차이력관리", role: "생산종합현황판"/g, '{ label: "배차이력관리", role: "배차이력관리"');
    }

    fs.writeFileSync(menuGroupsPath, content, 'utf8');
}

revertRole();
