(() => {
  'use strict';
  const WD = window.WD ||= {};
  const items = WD.items ||= [];
  const pair = svg => svg + '<g transform="translate(600 0) scale(-1 1)">' + svg + '</g>';
  const add = (id, slot, name, style, color, box, z, svg) =>
    items.push({id, slot, name, style, color, box, layers:[{z,svg}]});
  const cherry = (id, shape) => `<defs>
    <linearGradient id="${id}-leather" x2=".3" y2="1">
    <stop stop-color="#761121"/><stop offset=".16" stop-color="#ca3542"/>
    <stop offset=".45" stop-color="#ae182a"/><stop offset=".9" stop-color="#861326"/><stop offset="1" stop-color="#650f20"/></linearGradient>
    <linearGradient id="${id}-gold" x2=".65" y2="1"><stop stop-color="#a4743b"/><stop offset=".36" stop-color="#ffecb4"/><stop offset="1" stop-color="#b07940"/></linearGradient>
    </defs><g stroke="#66172a" stroke-width="1.6" stroke-linejoin="round" fill="url(#${id}-leather)">${shape}</g>`;
  add('shoes-red','shoes','樱桃玛丽珍','复古','#a21d2b',[182,1062,236,101],20,cherry('shoes-red', pair(`
    <path fill="#492129" d="M203 1131L206 1147Q225 1161 247 1147L263 1122L266 1100L257 1097Z"/>
    <path d="M227 1084Q230 1090 224 1099C213 1114 194 1128 205 1142C212 1151 238 1153 247 1140Q267 1113 265 1081L262 1076Q255 1125 231 1118Q217 1116 227 1084Z"/>
    <path d="M225 1092Q239 1086 261 1098L259 1105Q243 1094 222 1098Z"/>
    <path fill="url(#shoes-red-gold)" d="M223 1089L231 1088L230 1099L221 1100Z"/><path fill="#902532" d="M224 1091L229 1090L228 1097L223 1098Z"/>
    <path fill="none" d="M206 1135Q222 1147 241 1136" stroke="#ff8e80" opacity=".44"/>
    <path fill="#ffc3ae" stroke="none" opacity=".7" d="M211 1128Q218 1118 230 1122L220 1125L216 1131Z"/>
    <path d="M214 1120Q229 1115 252 1127" fill="none" stroke="#7b1024"/>`)));
  add('bag-red','bag','酒红手提包','复古','#9d2232',[35,618,186,184],55,cherry('bag-red',`
    <g transform="rotate(6 130 657)">
    <path d="M93 700C90 613 169 614 169 700H161C161 624 98 627 101 700Z"/>
    <path d="M69 696Q70 688 84 688H176Q187 688 188 697L201 771Q201 780 192 780H61Q53 780 55 771Z"/>
    <path d="M83 694L78 766Q81 772 90 772H196L192 779H60Q77 767 70 713Z" fill="#6c1523"/>
    <path d="M79 699L84 738Q130 750 186 735L188 699Z"/>
    <path d="M83 704L88 735Q130 746 183 732L184 704" stroke="#e37d66" stroke-dasharray="3 3" fill="none"/>
    <path d="M92 695Q126 689 177 694" fill="none" stroke="#f6907a"/>
    <g fill="url(#bag-red-gold)" stroke="#825132"><rect x="125" y="733" width="23" height="15" rx="4"/><circle cx="136.5" cy="740.5" r="4.5"/>
    <rect x="90" y="686" width="13" height="12" rx="3"/><rect x="159" y="686" width="13" height="12" rx="3"/></g>
    <path stroke="#e67360" fill="none" d="M84 755L85 762Q100 768 145 766" opacity=".55"/></g>`));
  add('ornament-bow','ornament','樱桃红发结','复古','#ab132b',[294,31,117,115],80,cherry('ornament-bow',`
    <g transform="rotate(26 352 78)">
    <path d="M346 78Q340 98 322 111L336 108L340 119L356 80M356 78Q362 104 378 111L377 99L391 100Q374 92 364 74Z"/>
    <path d="M352 74Q308 42 307 62Q300 96 315 93Q333 92 353 82Q400 104 396 82Q399 42 376 60Z"/>
    <path d="M349 79Q311 91 313 85Q313 72 349 79M358 77Q389 66 390 79Q389 89 358 77" fill="#791022"/>
    <path stroke="#ff9482" fill="none" d="M311 65Q311 52 337 69M371 67Q393 51 393 70"/>
    <rect x="344" y="70" width="17" height="16" rx="5"/></g>`));
  add('shoes-sport','shoes','海盐运动鞋','运动','#527eac',[174,1036,252,135],20,`
    <defs><linearGradient id="shoes-sport-fabric" x2=".9" y2=".25"><stop stop-color="#d2d8dd"/><stop offset=".4" stop-color="#fffdf5"/><stop offset=".84" stop-color="#ebe8df"/><stop offset="1" stop-color="#abb9ca"/></linearGradient></defs>
    <g stroke="#68798b" stroke-width="1.8" stroke-linejoin="round">${pair(`
    <path d="M224 1049Q246 1057 267 1049L264 1096L222 1092Z" fill="url(#shoes-sport-fabric)"/>
    <path d="M224 1056Q246 1063 266 1056M224 1061Q246 1068 266 1061" stroke="#456b9a" fill="none" stroke-width="3"/>
    <path d="M196 1132L197 1148Q216 1166 249 1150L270 1111L269 1093Z" fill="#33486a"/>
    <path d="M194 1130Q194 1152 229 1151Q246 1150 251 1142L270 1108L270 1098Q240 1129 194 1130Z" fill="#ebeae7"/>
    <path d="M223 1077Q241 1067 255 1084L268 1077L269 1101L249 1139C237 1151 191 1145 194 1131Q196 1123 210 1111Z" fill="url(#shoes-sport-fabric)"/>
    <path d="M200 1122Q228 1106 250 1136Q235 1112 218 1112Z" fill="#7794ba"/>
    <path d="M267 1080L251 1100L237 1112L245 1117L269 1095ZM222 1079L215 1100L205 1116L214 1115L233 1080Z" fill="#456b9a"/>
    <path d="M211 1132L222 1128M220 1137L231 1132M257 1107L250 1126" fill="none" stroke-dasharray="1 3"/>
    <path d="M228 1088L248 1094M224 1095L245 1101M219 1102L240 1108M215 1109L235 1115" fill="none" stroke="#a1afbc" stroke-width="6"/>
    <path d="M228 1087L248 1093M224 1094L245 1100M219 1101L240 1107M215 1108L235 1114" fill="none" stroke="#fffdf6" stroke-width="3.6"/>
    `)}</g>`);
  const flower = (x,y,size) => `<g transform="translate(${x} ${y}) scale(${size})" stroke="#be9e6a" stroke-width="1.3">
    ${Array.from({length:7},(_,i)=>`<path transform="rotate(${51.43*i})" d="M0 0C-12 -10 -8 -26 1 -31Q13 -12 0 0" fill="${i%2?'#fff9e9':'#f6e7cd'}"/>`).join('')}
    <circle r="6" fill="#e1ad62"/><circle cx="-1" cy="-2" r="3" fill="#fff0c1"/></g>`;
  add('shoes-jade','shoes','玉兰绣花鞋','新中式','#9ebbb2',[181,1067,238,100],20,`
    <defs><linearGradient id="shoes-jade-silk" x2=".15" y2="1"><stop stop-color="#38685d"/><stop offset=".45" stop-color="#589985"/><stop offset=".65" stop-color="#75ae9b"/><stop offset="1" stop-color="#214a46"/></linearGradient></defs>
    ${pair(`<path d="M207 1137L209 1148Q225 1159 246 1146L265 1115L265 1090Z" fill="#774e38"/>
    <path d="M228 1080Q217 1109 207 1127Q201 1145 222 1149C256 1156 269 1100 263 1079C248 1128 219 1120 228 1080" fill="url(#shoes-jade-silk)" stroke="#274741" stroke-width="2"/>
    <path d="M225 1093C223 1121 252 1125 261 1089M211 1140Q237 1150 248 1126" fill="none" stroke="#e5cea3" stroke-width="2"/>
    ${flower(228,1124,.47)}`)}`);
  add('bag-sport','bag','靛蓝斜挎包','运动','#304c73',[332,492,195,178],55,`
    <defs><linearGradient id="bag-sport-canvas" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#7188a4"/><stop offset=".35" stop-color="#405e85"/><stop offset=".9" stop-color="#223952"/><stop offset="1" stop-color="#192b45"/></linearGradient></defs>
    <g stroke="#223752" stroke-width="2" stroke-linejoin="round">
      <path d="M202 235Q190 236 187 247Q277 365 372 554L391 545C353 451 256 304 202 235" fill="#354968"/>
      <path d="M194 244Q280 352 382 546" fill="none" stroke="#9faebd" stroke-width="2" stroke-dasharray="4 3"/>
      <path d="M277 350L300 337L313 360L290 374Z" fill="none" stroke="#c8b293" stroke-width="4"/>
      <g transform="rotate(-13 423 574)">
      <rect x="349" y="519" width="151" height="111" rx="24" fill="url(#bag-sport-canvas)"/>
      <rect x="360" y="546" width="129" height="78" rx="17" fill="url(#bag-sport-canvas)"/>
      <path d="M352 544Q398 552 499 545M365 570H484" stroke="#d6dfdf" fill="none" stroke-width="3"/>
      <path d="M377 570V586" stroke="#f6ce88" stroke-width="5"/>
      <path d="M405 585L428 576L414 586L442 582L409 593Z" fill="#ede9df" stroke="none"/>
      <path d="M367 605Q379 618 435 614" stroke="#94adc6" stroke-dasharray="4 3" fill="none"/>
      </g></g>`);
  const pearls = Array.from({length:23},(_,i)=>{
    const a = i*Math.PI/22;
    return `<circle cx="${137+39*Math.cos(a)}" cy="${716-74*Math.sin(a)}" r="5" fill="url(#bag-pearl-bead)" stroke="#c5ac86"/>`;
  }).join('');
  add('bag-pearl','bag','月白珍珠包','新中式','#e1ccaa',[51,625,167,177],55,`
    <defs><radialGradient id="bag-pearl-bead" cx=".35" cy=".3" r=".7"><stop stop-color="white"/><stop offset=".48" stop-color="#fff7e6"/><stop offset="1" stop-color="#c4ab88"/></radialGradient>
    <linearGradient id="bag-pearl-satin" x2=".9" y2=".3"><stop stop-color="#d4c1a0"/><stop offset=".3" stop-color="#fffaf0"/><stop offset=".7" stop-color="#f6ead4"/><stop offset="1" stop-color="#b09971"/></linearGradient>
    <pattern id="bag-pearl-stitch" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M12 0L24 12L12 24L0 12Z" stroke="#b59c70" fill="none" opacity=".36"/><circle cx="12" r="2.8" fill="url(#bag-pearl-bead)"/></pattern></defs>
    <g transform="rotate(7 137 642)">${pearls}
    <rect x="70" y="708" width="138" height="77" rx="24" fill="url(#bag-pearl-satin)" stroke="#af956a" stroke-width="2"/>
    <rect x="73" y="709" width="132" height="74" rx="22" fill="url(#bag-pearl-stitch)"/>
    <path d="M74 725Q78 701 137 708Q196 701 204 725" fill="none" stroke="#af8951" stroke-width="5"/>
    <circle cx="137" cy="707" r="8" fill="url(#bag-pearl-bead)" stroke="#a47d43"/></g>`);
  add('ornament-jade','ornament','玉兰花簪','新中式','#f0dfbd',[308,36,99,109],80,`
    <path d="M325 116L381 51M369 81L379 125" stroke="#c89e59" fill="none" stroke-width="3"/>
    <path d="M356 76Q379 61 391 79Q367 93 356 76M353 75Q330 75 325 54Q350 52 353 75" fill="#669583" stroke="#ab8f63"/>
    ${flower(352,77,.93)}${flower(371,87,.56)}
    <path d="M380 117Q365 141 382 139Q392 135 380 117" fill="#81b2a1" stroke="#c7a669"/>`);
})();
