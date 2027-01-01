// Use the same pages for local builds, the Windows shell and source checks.
function game(dir, title, genre, method, filename) {
  const mod = require('./' + dir + '/build.cjs')
  return {dir, title, genre, cover: 'art/standalone/' + dir + '.webp',
    name: filename || mod.name, build: method ? mod[method] : mod, threeFiles: mod.threeFiles}
}

module.exports = [
  game('clockout', '加班？门都没有！', '萌兽塔防', 'build'),
  game('flight', '机长，我的咖啡呢？', '机组合作', 'buildFlight'),
  game('overtime', '鹅要下班！', '办公室射击', 'buildOvertime'),
  game('capy', '豚门！起飞！', '海岛弹射', 'buildCapy'),
  game('cloud', '西游·破云行', '动作闯关', 'buildCloud'),
  game('starfall', '冒险王：星冠远征', '像素冒险', 'buildStarfall'),
  game('sausage', '放开那根肠！', '路线塔防', 'buildDefense'),
  game('hotpot', '别煮我兄弟！', '双人合作', 'buildHotpot'),
  game('village', '村口争霸：鹅又来啦！', '村庄经营', 'buildVillage'),
  game('snack', '蛋定个葱！', '弹弓防守', null, 'ThinkBeyond-Snack.html'),
  game('heist', '鼠鼠我啊，就吃亿口！', '潜行解谜', 'buildHeist'),
  game('turtle', '龟速？我装的！', '沙滩竞速', 'buildTurtle'),
  game('dive', '摸鱼还要打卡？', '潜水经营', 'buildDive'),
  game('legday', '鸡腿长脚了！', '街头跑酷', 'buildRun'),
  game('chick', '菜鸡起飞！', '街机射击', 'buildChick'),
  game('rabbit', '兔子快跑！谁把我挂上外卖了？', '派对跑酷', 'build'),
  game('cowrun', '牛马大逃班！', '城市跑酷', 'buildCowRun'),
  game('ski', '雪脊回响', '高山滑雪', 'buildSki'),
  game('dorm', '已读乱睡！', '宿舍塔防', 'build'),
  game('wardrobe', '衣橱画报', '换装设计', 'build'),
  game('shrine', '众智神殿', '互动展厅', 'build'),
]
