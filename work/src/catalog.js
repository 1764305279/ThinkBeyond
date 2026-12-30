// Shared by the offline editor and the publication review service.
const designOptions={
 skin:{glass:'柔光',pixel:'像素',clean:'简约'},
 tone:{mint:'薄荷绿',blue:'天蓝',lilac:'丁香紫',peach:'珊瑚橙',gold:'日光黄'},
 dock:{tr:'右上',tl:'左上',br:'右下',bl:'左下'},
 align:{center:'居中',left:'靠左',right:'靠右'},
 loader:{beam:'流光',dots:'跳动方块',off:'关闭动画'},
 display:{fill:'界面内全屏',inline:'嵌入页面'}
}
const seedData=[
 ['sky','collect','星屿邮差','阿洛',1,12840,86,'驾驶纸飞机，穿过落日的云海。把散落的星光送回远处的灯塔。',45,10,'star',2,true],
 ['neon','avoid','霓虹夜航','Kiro',2,9502,52,'霓虹熄灭前，躲过迎面而来的尖刺，在城市上空坚持到最后。',30,8,'gem',3,true],
 ['wood','tap','萤火森语','青栗',4,8149,36,'用指尖点亮林间的萤火虫，留心藏在暗处的红色尖刺。',30,12,'light',1,true],
 ['sea','collect','深蓝回声','澄空',3,6900,0,'跟随鲸群潜入古老遗迹，找回八颗失落的水晶。',40,8,'gem',1,false]
]
if(typeof module!=='undefined' && module.exports)module.exports={seedData,designOptions}
