const seeds=[
 ['sky','collect','星屿邮差','阿洛',1,12840,86,'驾驶纸飞机，穿过落日的云海。把散落的星光送回远处的灯塔。',45,10,'star',2,true],
 ['neon','avoid','霓虹夜航','Kiro',2,9502,52,'霓虹熄灭前，躲过迎面而来的尖刺，在城市上空坚持到最后。',30,8,'gem',3,true],
 ['wood','tap','萤火森语','青栗',4,8149,36,'用指尖点亮林间的萤火虫，留心藏在暗处的红色尖刺。',30,12,'light',1,true],
 ['sea','collect','深蓝回声','澄空',3,6900,0,'跟随鲸群潜入古老遗迹，找回八颗失落的水晶。',40,8,'gem',1,false]
].map(([theme,mode,title,author,avatar,plays,forks,intro,time,target,item,speed,allow])=>({id:theme,pid:theme,title,author,avatar,plays,forks,intro,allow,cfg:{...defaults,theme,mode,time,target,item,speed},v:1,line:[]}))
