const levels=['薯条海湾','气泡黄昏','深夜食堂']
const bosses=['堡力全开','肥宅快乐拳','脆皮大魔王']
function foeArt(kind) {
  const boss=kind>=4
  const mirror=art=>art+'<g transform="translate(200 0) scale(-1 1)">'+art+'</g>'
  const shine='<path stroke="#fff" stroke-width="5" d="M58 68Q61 57 74 56"/>'
  const angry=mirror(`<ellipse cx="78" cy="101" rx="16" ry="17" fill="white" stroke-width="4"/>
    <circle cx="84" cy="104" r="6" fill="${ink}" stroke="none"/>
    <path d="M56 82 94 94" stroke-width="9"/>`)
  const teeth=`<path fill="white" d="M71 124 Q96 114 129 124 Q124 150 101 149 Q77 149 71 124Z"/>
    <path stroke-width="3" d="m82 122 8 10 8-10 10 11 10-11"/>`
  const crown=`<path fill="#ffb526" d="M69 54 62 16 86 31 100 6 115 31 138 16 132 54Z"/>
    <path fill="#fff34e" stroke="none" d="M76 37 90 43 100 24 111 43 125 37 122 51H78Z"/>
    <path fill="#ff3551" stroke-width="3" d="m100 32 8 11-8 9-8-9Z"/>`
  const wings=mirror(`<path fill="#5072b7" d="M63 91 8 73 14 100 30 103 24 112 60 125Z"/>
    <path fill="none" stroke="#b2ebff" stroke-width="5" d="m19 83 24 9"/>`)
  const gun=mirror(`<path fill="#51638d" d="M13 110H50L45 169H12Z"/><path fill="#92acc9" d="M7 111 18 98H46L53 112 46 124H13Z"/>
    <path stroke="#a2c3de" d="M21 130V151"/>
    <rect x="6" y="152" rx="7" width="46" height="28" fill="#8899b4"/><ellipse cx="29" cy="166" rx="14" ry="7" fill="#ff4340" stroke-width="5"/>`)
  const designs=[
    `${wings}
    ${[0,1,2,3,4].map(i=>`<g transform="rotate(${(i-2)*11} 100 120)"><rect x="${53+i*19}" y="${i%2?37:22}" width="20" height="84" rx="4" fill="#ffcf26" stroke-width="5"/><path stroke="#fff798" stroke-width="4" d="M${59+i*19} ${i%2?46:31}v19"/></g>`).join('')}
    <path fill="#ff5141" d="M40 74Q96 90 160 74L144 164 Q100 181 56 164Z"/>
    <path fill="#cd283c" stroke="none" d="M57 144Q108 168 140 116L151 82 139 161Q101 174 60 161Z"/>
    ${angry}<path d="M84 144Q100 128 116 144"/>`,
    `<path d="M100 60V27M19 26H181" stroke-width="10"/><ellipse cx="100" cy="26" rx="17" ry="10" fill="#ffff76"/>
    <path fill="#b670ed" d="M99 43Q117 63 147 78C212 139 139 179 100 176C37 177 4 115 52 79Z"/>
    <path fill="#ebafff" stroke-width="4" d="M96 61Q34 111 81 163Q62 104 96 61 M114 76Q159 113 117 167Q189 124 114 76"/>
    ${angry}<ellipse cx="100" cy="140" rx="15" ry="21" fill="#572658"/>
    ${mirror('<path fill="#5beafe" stroke-width="4" d="M64 113Q46 139 60 142Q76 142 64 113Z"/>')}`,
    `${wings}<circle cx="100" cy="103" r="69" fill="#ee8e36"/>
    <path d="M39 99C39 14 157 21 164 96Q167 148 140 125T106 146Q84 178 68 135Q34 142 39 99Z" fill="#ff71ad"/>
    <path stroke="#feff76" d="m69 66 7-4m39 5 8 8m14 26 4-7M66 116l6 6"/>
    <circle cx="101" cy="115" r="18" fill="#5c253f"/>
    <path stroke-width="9" d="m57 83 20 7-18 10m82-19-18 9 20 7"/>`,
    `${mirror('<path fill="#ff4f36" d="M58 104Q41 75 20 71L15 138H57Z"/><path fill="#ffde47" d="M22 140 34 170 45 140Z"/>')}
    <rect x="45" y="30" width="110" height="143" rx="54" fill="#92df4e"/>
    <path d="M41 84Q46 23 101 23Q156 25 159 84Z" fill="#4167b4"/>
    <path stroke="#f9d74f" stroke-width="14" d="M99 29V72"/>
    ${angry}<path fill="#7d3240" d="M83 151Q80 115 100 115Q124 115 117 151Z"/><path stroke="#ff6970" d="M94 142h13"/>`,
    `<rect fill="#f49136" x="27" y="85" rx="36" width="146" height="76"/>
    <rect fill="#863237" x="21" y="99" rx="18" width="158" height="39"/>
    <path fill="#72d33e" d="M24 109Q1 95 26 89H174Q195 98 168 112Q150 103 137 115Q117 105 97 114Q73 103 56 111Z"/>
    <path fill="#ffe137" d="M20 89 61 126 98 95 148 116 180 88Z"/>
    <path fill="#ffae30" d="M20 90C21 10 178 10 180 90Q97 100 20 90Z"/>
    ${shine}${crown}<path stroke="#fff8b9" stroke-width="4" d="m64 71 5-3m62 2 6 3m-36-12h4"/>
    ${angry}${teeth}${gun}`,
    `<path d="M111 61 129 13 162 24" stroke-width="18"/><path stroke="#ff4055" stroke-width="8" d="M111 61 129 13 162 24"/>
    <path fill="#ff4055" d="M37 60H163L143 174Q102 186 57 174Z"/>
    <path fill="#be213d" stroke="none" d="M62 160 149 92 139 171H64Z"/>
    <path fill="white" d="M51 149Q76 118 123 129T153 123L147 152Q118 165 96 151T56 161"/>
    <rect x="29" y="46" width="142" height="21" rx="10" fill="white"/>
    ${mirror(`<path fill="${ink}" d="M45 84 97 91Q90 122 68 114Q54 109 45 84Z"/><path stroke="#60efff" stroke-width="4" d="m58 91 15 4"/>
      <path fill="#fe502e" d="M14 163C-4 102 37 106 51 125Q73 125 59 148L53 169 20 176Z"/>
      <path stroke="#ffae77" d="M22 135q1-9 12-9"/>`)}${teeth}`,
    `${mirror('<path fill="white" d="M47 95 21 54Q-1 44 16 35Q23 18 34 36L59 71Z"/><ellipse cx="41" cy="84" rx="27" ry="40" fill="#ed8123" transform="rotate(-22 41 84)"/>')}
    <path fill="#ce5129" d="M35 130Q33 35 100 35T165 130Q99 223 35 130Z"/>
    <path fill="#ff9331" stroke="none" d="M47 128Q37 59 96 50T143 126Q85 177 47 128Z"/>
    ${shine}${crown}${angry}<path fill="#ffe03d" d="M71 129 100 107 132 129 100 155Z"/><path stroke-width="5" d="M73 129H126"/>
    ${gun}`
  ]
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none" stroke="${ink}" stroke-width="${boss?5:7}" stroke-linejoin="round" stroke-linecap="round">${designs[kind]}</svg>`
}
function sprite(svg,width,height=width) {
  const img=new Image(width,height)
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg width="'+width+'" height="'+height+'" '))
  return img
}
const pilots=hulls.map((_,i)=>sprite(pilotArt(i),380,310))
const food=Array.from({length:7},(_,i)=>sprite(foeArt(i),i<4?180:420))
