(() => {
  'use strict';
  const WD = window.WD ||= {};
  const add = (id, name, style, color, box, svg) => {
    const dress = id.startsWith('dress-');
    (WD.items ||= []).push({
      id, slot: dress ? 'dress' : 'bottom', name, style, color, box,
      layers: [{ z: dress ? 40 : 30, svg: svg.replaceAll('@', id + '-') }],
    });
  };
  const gradient = (name, colors, axis = '') =>
    `<linearGradient id="@${name}" ${axis}>` + colors.map((entry, i) => {
      const [color, opacity = 1, offset = Math.round(100 * i / (colors.length - 1))] = entry.split('/');
      return `<stop offset="${offset}%" stop-color="${color}" stop-opacity="${opacity}"/>`;
    }).join('') + '</linearGradient>';
  const vertical = 'x2="0" y2="1"';
  const both = svg => svg + `<g transform="translate(600 0) scale(-1 1)">${svg}</g>`;
  const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
  const waistband = (fill, thread, light) => `
    <path d="M216 462Q300 474 384 462L389 498Q300 513 211 498Z"
      fill="${fill}" stroke="${thread}" stroke-width="1.5"/>
    <path d="M213 494Q300 508 387 494M216 467Q300 480 384 467"
      stroke="${light}" stroke-width="1.8" fill="none" opacity=".7"/>`;

  // Each pleat fans out from the waist. The two sides share a seam and the
  // exposed underside at the hem curls back behind the next fold.
  function ivory() {
    const seams = [95, 112, 135, 168, 194, 229, 258, 297, 334, 369, 398, 434, 467, 492, 507];
    const heights = [916, 929, 926, 944, 943, 960, 953, 964, 955, 960, 946, 948, 934, 936, 916];
    const folds = seams.map((x, i) => {
      const start = Math.round(300 + (x - 300) * .436);
      const a = Math.round(300 + (x - 300) * .60 + Math.sin(i * 2) * 4);
      const b = Math.round(300 + (x - 300) * .84 + Math.cos(i * 2) * 7);
      return {
        x, y: heights[i], start,
        down: `C${a} 562 ${b} 808 ${x} ${heights[i]}`,
        up: `C${b} 808 ${a} 562 ${start} 493`,
      };
    });
    return `<defs>
      ${gradient('cloth', ['#e3ccbc','#f8e8db','#fff4e7','#fffaef','#fbecdf','#f2decf','#d4bbab'])}
      ${gradient('wash', ['#976e57/.25','#ffedc6/0/18','#fff9df/.04/74','#b07c5e/.12/95','#ffffed/.25'], vertical)}
    </defs>
    <g stroke-linejoin="round">
      <path fill="#c2a88b" stroke="#a78a73" stroke-width="1.4"
        d="M95 916Q280 840 507 916Q492 939 436 950Q324 979 198 950Q114 933 95 916Z"/>
      <path d="M210 490Q300 498 390 490C430 580 467 807 507 916Q306 1007 95 916C132 797 164 580 210 490Z"
        fill="url(#@cloth)" stroke="#ba9c88" stroke-width="1.7"/>
      ${repeat(folds.length - 1, i => {
        const f = folds[i], g = folds[i + 1], mid = Math.round((f.x + g.x) / 2);
        // Tilt the gradient to follow the seam instead of the bounding box.
        const slope = ((f.x-f.start)/(f.y-493)).toFixed(4);
        const axis = `gradientUnits="userSpaceOnUse" x1="${f.start}" x2="${f.start+g.x-f.x}" gradientTransform="matrix(1 0 ${slope} 1 ${-493*slope} 0)"`;
        return `<path d="M${f.start} 493${f.down}Q${mid} ${Math.max(f.y, g.y) + 6} ${g.x} ${g.y}${g.up}Z"
          fill="url(#@wash)" stroke="#b2987d" stroke-width=".75"/>
          <defs>${gradient('flute' + i, ['#946549/.44','#cb9981/.21/18','#fff7e8/.1/49','#ffffff/.55/80','#f3dfc9/.26'], axis)}</defs>
          <path d="M${f.start} 493${f.down}Q${mid} ${Math.max(f.y,g.y)+6} ${g.x} ${g.y}${g.up}Z"
            fill="url(#@flute${i})"/>
          <path d="M${f.start} 493${f.down}l${i % 2 ? 9 : 6} -3Q${(f.x+f.start)/2} 670 ${f.start} 493"
            fill="#966b58" opacity="${i % 3 ? .11 : .21}"/>
          <path d="M${f.x+2} ${f.y-11}Q${mid} ${Math.max(f.y,g.y)-5} ${g.x-2} ${g.y-11}"
            stroke="#b39879" stroke-width="1.4" fill="none" opacity=".56"/>`;
      })}
      ${waistband('url(#@cloth)', '#aa8c71', '#fffef3')}
    </g>`;
  }
  add('bottom-ivory', '象牙白高腰褶裙', '复古', '#f8edd9', [76, 448, 450, 536], ivory());

  const cargo = `<defs>
    ${gradient('cloth', ['#3f3c3e','#686462','#897f7b','#756e6c','#514e4c','#353238'])}
    ${gradient('flap', ['#85807a','#68615f','#393638'], vertical)}
    ${gradient('belt', ['#3d393a','#797575','#585450','#302e2e'])}
  </defs>
  <path d="M215 490Q300 495 385 490L412 632H188Z" fill="url(#@belt)"/>
  ${both(`<g stroke="#26272d" stroke-width="2" stroke-linejoin="round">
    <path fill="url(#@cloth)" d="M214 488Q184 548 185 604L188 653L181 763L189 791L183 810
      L199 841L189 859L194 903L200 995L194 1017L217 1038L215 1079Q242 1087 274 1079L278 1050
      L290 1026L284 1009L291 893L284 835L294 815L289 763L300 621V494Z"/>
    <path d="M202 533Q205 508 212 503Q207 534 196 559L189 583L237 532L206 575L252 560L198 590Z
      M298 620L251 602L289 626L259 644L293 635L282 732Z
      M191 785Q242 829 281 810L202 813L245 861L199 842L216 831Z
      M200 985L241 1011L205 1004L259 1031L219 1044L195 1018Z
      M244 1044L284 993L290 1023L277 1047Z" fill="#1a1923" opacity=".39" stroke="none"/>
    <path d="M190 606L191 771L202 796M202 868L211 991M289 644L282 804L275 842L279 990"
      stroke="#aaa8a3" stroke-width="1.5" fill="none" opacity=".6"/>
    <path d="M209 515L189 574M211 518L193 575M196 844L257 826M202 867L244 851M205 1017L247 1034
      M214 1047Q251 1059 278 1049" fill="none"/>
    <path d="M179 664L249 675L248 768L237 781L179 769L175 755Z" fill="url(#@cloth)"/>
    <path d="M191 693L186 763L235 772L237 697" stroke="#bebfbe" stroke-width="1.3" stroke-dasharray="3 3" fill="none"/>
    <path d="M176 657L251 668L251 699L214 708L175 694Z" fill="url(#@flap)"/>
    <path d="M179 687L214 700L247 694M201 810Q230 816 269 806M207 1022L241 1039"
      stroke="#b3afb1" stroke-width="1.3" fill="none"/>
    <path d="M215 1054Q244 1060 277 1054L274 1080Q243 1088 215 1080Z" fill="url(#@belt)"/>
    <circle cx="213" cy="688" r="4" fill="#c7bca9"/>
    <path d="M222 494L217 527M228 494L223 527" fill="none" stroke="#393a40" stroke-width="4"/>
  </g>`)}
  <path d="M272 499L271 560Q269 601 301 607V499" fill="#35363d" stroke="#282930" stroke-width="2"/>
  <path d="M278 504L277 561Q276 592 296 599" fill="none" stroke="#929197" stroke-dasharray="3 3"/>
  ${waistband('url(#@belt)', '#282a31', '#949599')}
  ${both('<path d="M236 465L232 504L245 505L249 466Z" fill="#585a61" stroke="#262932" stroke-width="2"/>')}
  <circle cx="298" cy="485" r="7" fill="#c1b7a0" stroke="#242528" stroke-width="3"/>`;
  add('bottom-cargo', '炭灰工装裤', '运动', '#45464e', [157, 440, 286, 667], cargo);

  function magnolia(x, y, scale, angle) {
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})" stroke="#dbba80" stroke-width="1.1">
      <path d="M0 1Q-24 -3 -32 -31Q-5 -29 0 1M0 1Q22 -6 31 -34Q5 -30 0 1" fill="#e5c59f"/>
      <path d="M-3 1Q-22 -18 4 -47Q19 -26 1 0Z" fill="#fff6df"/>
      <path d="M0 0Q-20 -1 -23 -30Q-1 -21 0 0M0 0Q19 -1 23 -28Q6 -23 0 0" fill="#f6dfbc"/>
      <path d="M-13 -6L-20 -21M0 -12L4 -36M11 -8L18 -23M-5 2Q0 -6 6 0" fill="none"/>
    </g>`;
  }
  const teal = `<defs>
    ${gradient('satin', ['#1d3537','#3b6767','#77a09c','#315d5c','#285352','#5b8580','#3b6462','#18383b'])}
    ${gradient('panel', ['#285153','#5d8782','#729590','#537e7c','#30585a'])}
    ${gradient('shade', ['#15282d/.63','#26534c/.02/23','#f0f2d1/.09/65','#102d2d/.38'], vertical)}
    ${gradient('trim', ['#ac8556','#e4ce92','#fff3c3','#c19c61'])}
  </defs>
  <g stroke="#1c4243" stroke-width="1.8" stroke-linejoin="round">
    <path fill="url(#@satin)" d="M210 489Q175 583 173 705Q161 894 121 1003
      Q166 1024 207 1020Q225 1034 270 1037Q319 1030 357 1037Q377 1037 400 1025
      Q441 1028 482 1004C444 892 441 796 429 706Q426 579 390 488Z"/>
    <path d="M221 498Q191 747 145 1010L158 1016Q205 767 221 498M379 498Q412 730 451 1016
      L463 1010Q417 744 379 498M369 655Q384 905 404 1025L389 1027Z" fill="#133436" opacity=".6"/>
    <path d="M228 493Q208 753 197 1019L214 1023Q226 747 228 493M367 514Q383 765 427 1021
      L441 1019Q398 816 367 514" fill="#9dc6b8" stroke="none" opacity=".45"/>
    <path d="M235 490C240 628 226 835 207 1027Q300 1057 395 1027Q363 778 365 490Z"
      fill="url(#@panel)"/>
    <path d="M210 490Q181 577 173 705Q161 894 121 1003Q300 1066 482 1004Q443 856 429 706Q423 563 390 488Z"
      fill="url(#@shade)" stroke="none"/>
  </g>
  <g fill="none" stroke="url(#@trim)">
    <path d="M239 498C245 627 230 833 212 1022Q300 1050 389 1023Q361 768 361 498"
      stroke-width="3"/>
    <path d="M245 500C250 676 232 863 218 1015Q300 1040 383 1016Q359 797 355 502"
      stroke-width="1.3" stroke-dasharray="6 3"/>
    <path d="M129 989Q157 1001 207 1004M393 1004Q443 1001 472 990" stroke-width="4"/>
    <path d="M225 997Q311 948 326 795M265 961Q302 840 264 806M287 940Q307 882 356 886
      M317 855Q308 815 288 789M320 828Q342 815 352 784" stroke-width="2.4"/>
  </g>
  <path fill="#a0b9a0" stroke="#debd83" stroke-width="1.2" d="M284 890Q277 859 246 845Q250 870 284 890
    M314 893Q356 869 361 848Q337 852 314 893M313 870Q325 838 350 827Q347 844 313 870
    M271 968Q279 929 250 916Q255 943 271 968M327 819Q308 789 323 766Q331 795 327 819"/>
  ${magnolia(286,790,.87,-30)}${magnolia(265,807,.61,-38)}
  ${magnolia(356,886,.69,49)}${magnolia(351,784,.58,30)}${magnolia(291,917,.93,5)}
  ${waistband('url(#@panel)', '#183b40', '#ddbe82')}
  <path d="M356 492Q400 587 371 740M358 494Q371 585 355 666" fill="none" stroke="#cdad73" stroke-width="3"/>
  <circle cx="358" cy="495" r="7" fill="#ffedb9" stroke="#bb8b5b"/>
  <path d="M348 702L354 659L361 664L360 704ZM360 779L368 733L375 734L373 781Z" fill="url(#@trim)"/>`;
  add('bottom-teal', '墨绿玉兰长裙', '新中式', '#365d5c', [105, 442, 390, 624], teal);

  function plaid() {
    // Tilt each woven panel separately so the tartan follows the pleats.
    const fabric = `<pattern id="@tartan" patternUnits="userSpaceOnUse" width="49" height="49">
      <rect width="49" height="49" fill="#906e5d"/>
      <path d="M13 0V49M0 13H49" stroke="#402f30" stroke-width="17" opacity=".69"/>
      <path d="M13 0V49M0 13H49" stroke="#523838" stroke-width="6"/>
      <path d="M26 0V49M30 0V49M0 26H49M0 30H49" stroke="#e3b797" stroke-width="1.25"/>
      <path d="M40 0V49M0 40H49" stroke="#442d28" stroke-width="3"/>
      <path d="M39 0V49M0 39H49" stroke="#bb7763" stroke-width="1.4"/>
      <path d="M13 0V49M0 13H49" stroke="#e3ba83" stroke-width="1"/>
    </pattern>`;
    const edges = [131,159,195,230,264,303,344,377,414,447,469];
    const panels = edges.map((x, i) => ({
      x, y: Math.round(743 - .0009 * (x-300) ** 2 + Math.sin(i*4.35)*3),
      start: Math.round(300+(x-300)*.588),
    }));
    return `<defs>
      ${fabric}
      ${gradient('belt', ['#493434','#725146','#8d6b5a','#654536','#422e29'])}
      ${gradient('wash', ['#462f29/.6','#684436/.06/30','#ffc597/.02/66','#311c1c/.38'], vertical)}
    </defs>
    <path d="M211 481Q196 507 183 562L132 717Q300 785 468 717L417 562Q401 508 389 481Z" fill="url(#@tartan)"/>
    ${repeat(edges.length-1, i => {
      const p = panels[i], q = panels[i+1];
      const shape = `M${p.start} 544L${p.x} ${p.y}l${q.x-p.x} ${q.y-p.y}L${q.start} 544Z`;
      const shear = ((p.x-p.start)/(p.y-544)).toFixed(3);
      const matrix = `matrix(1 0 ${shear} 1 ${-544*shear} 0)`;
      return `
        <defs>
          <pattern id="@stripe${i}" href="#@tartan" patternTransform="${matrix}"/>
          ${gradient('fold'+i, ['#1b1118/.79','#281824/.18/26','#ffc591/.07/67','#ffe4cc/.32'],
            `gradientUnits="userSpaceOnUse" x1="${p.start}" x2="${p.start+q.x-p.x}" gradientTransform="${matrix}"`)}
        </defs>
        <path d="${shape}" fill="url(#@stripe${i})" stroke="#402d2b" stroke-width="2"/>
        <path d="${shape}" fill="url(#@fold${i})"/>
        <path d="M${p.x} ${p.y}l9 -3L${p.start} 544Z" fill="#291b1c" opacity=".5"/>
        <path d="M${p.x+2} ${p.y-9}L${q.x-2} ${q.y-9}" stroke="#e8c298" stroke-dasharray="3 3"/>`;
    })}
    <path d="M211 486Q193 517 185 553Q300 581 415 553Q407 515 389 486Z"
      fill="url(#@tartan)" stroke="#412b2c" stroke-width="2"/>
    <path d="M211 481Q196 507 183 562L132 717Q300 775 468 717L417 562Q401 508 389 481Z" fill="url(#@wash)"/>
    <path d="M191 547Q300 571 409 547" stroke="#dfa478" stroke-dasharray="3 3" fill="none"/>
    ${waistband('url(#@belt)', '#392322', '#ae806a')}
    <path d="M211 487Q300 504 389 487L394 505Q300 524 206 505Z" fill="#432d28" stroke="#2b1e1c"/>
    ${both('<path d="M238 486L234 517L246 518L251 488Z" fill="url(#@tartan)" stroke="#382524"/>')}
    <rect x="278" y="493" width="44" height="22" rx="5" fill="none" stroke="#ebc18d" stroke-width="4"/>
    <path d="M301 493L301 517M297 505H326" fill="none" stroke="#fbd598" stroke-width="3"/>
    <path d="M351 507Q358 565 411 584M351 507Q354 586 415 593" fill="none" stroke="#e4ba7a" stroke-width="3" stroke-dasharray="3 2"/>
    <path d="M358 563l4 10 10 2-9 6 2 11-9-6-10 5 3-11-7-8 11-1Z" fill="#f8dfae" stroke="#996a46"/>`;
  }
  add('bottom-plaid', '可可格纹学院裙', '学院', '#765044', [116, 447, 368, 326], plaid());

  // Soft gathers follow a curved path from the cinched waist to the hem.
  function gathers(edges, hem, dark, light) {
    return edges.map((x, i) => {
      const x0 = Math.round(300 + (x-300)*79 / (300-edges[0]));
      const y = Math.round(hem - .0007*(x-300)**2 - 12*Math.sin(i*2.12));
      const a = Math.round(x0 + (x-x0)*.5 + 7*Math.sin(i*2));
      const b = Math.round(x + (Math.cos(i)*11));
      const mid = Math.round(476 + (hem-476)*.52);
      const offset = 8 + i % 3 * 7;
      return `<path fill="${dark}" opacity="${i%2 ? .32 : .52}"
        d="M${x0} 468C${a} 560 ${b} ${mid} ${x} ${y}l${offset} 3Q${b-offset} ${mid+44} ${x0} 468"/>
        <path fill="${light}" opacity="${i%3 ? .17 : .25}"
        d="M${x0} 465Q${a} 563 ${x} ${y}l-18 -4Q${b+8} ${mid-58} ${x0} 465"/>`;
    }).join('');
  }
  function night() {
    const bodice = 'M205 239Q224 225 241 222L255 278Q289 290 300 311Q311 290 345 278L359 222Q376 224 395 239L401 320Q421 361 401 392Q389 424 385 472Q300 498 215 472Q211 424 199 392Q179 361 199 320Z';
    const train = 'M210 462C142 586 144 831 37 1065Q92 1106 160 1091Q234 1121 299 1116Q341 1129 415 1104Q504 1113 565 1063C464 843 455 591 390 462Z';
    const sleeve = 'M213 235Q165 226 153 272Q136 316 137 361L204 376Q198 327 225 305Z';
    const star = (x,y,r) => `<use href="#@spark" transform="translate(${x} ${y}) scale(${r})"/>`;
    // Deterministic positions keep the constellations still as the player edits.
    const sky = repeat(97, i => {
      const t = ((i*173+39)%397)/397;
      const y = Math.round(492+t*600);
      const x = Math.round(300+(64+158*t)*Math.sin(117*i));
      return i%4 ? `<circle cx="${x}" cy="${y}" r="${i%3+1}" opacity="${i%2 ? .61 : .92}"/>`
        : star(x,y,(.32+(i%7)*.09).toFixed(2));
    });
    return `<defs>
      ${gradient('velvet', ['#1d2347','#394574','#6476a2','#384279','#212953','#4a5983','#2d345d','#212548'])}
      ${gradient('midnight', ['#161834/.77','#364169/.15/32','#7c83b3/.17/69','#c6cbfb/.56'], vertical)}
      ${gradient('veil', ['#777ea6/.76','#c1c5ed/.53','#626fa2/.58','#2b3457/.69','#bac8ec/.59','#464f84/.65'])}
      ${gradient('moon', ['#b9bad9','#fff9dd','#faedba','#e9bf88'])}
      <path id="@spark" d="M0 -14Q1 -1 10 0Q1 1 0 14Q-1 1 -10 0Q-1 -1 0 -14Z" fill="#fff8d8"/>
      <clipPath id="@train"><path d="${train}"/></clipPath>
    </defs>
    <g stroke-linejoin="round" stroke-linecap="round">
      <path d="M211 455C147 599 155 831 78 1038Q111 1068 193 1065Q272 1103 363 1075Q405 1081 450 1066Q500 1064 526 1038C452 835 454 583 389 455Z"
        fill="url(#@velvet)" stroke="#2a3058" stroke-width="2"/>
      <path d="${train}" fill="url(#@veil)" stroke="#5b6386" stroke-width="2"/>
      <g clip-path="url(#@train)">
        <path d="${train}" fill="url(#@midnight)"/>
        ${gathers([70,104,159,191,241,271,320,369,404,453,481,526],1117,'#15193d','#c2dbff')}
        <path fill="url(#@veil)" opacity=".58" d="M192 449Q264 754 555 1101L589 1111L402 448Z"/>
        <path d="M225 467Q277 768 531 1094M219 478Q280 801 517 1093" stroke="#cfdaff" opacity=".64" fill="none" stroke-width="1.75"/>
        <path d="M19 1035Q99 1086 163 1076Q234 1106 297 1100Q344 1116 415 1087Q503 1095 573 1036"
          fill="none" stroke="#dfd2bb" stroke-width="2.5"/>
        <path d="M32 1034Q98 1074 163 1067Q249 1094 297 1090Q354 1103 415 1077Q503 1083 572 1033"
          fill="none" stroke="#f4ead4" stroke-width="2" stroke-dasharray="1 8"/>
        <g fill="#f7f2ea">${sky}</g>
        <path d="M242 846Q152 890 223 969Q275 1005 315 944C253 977 199 904 242 846Z"
          fill="url(#@moon)" stroke="#e9dcb9" stroke-width="1.4"/>
        <path d="M132 968L171 880L222 836L282 885L326 830M330 917L391 864L458 936L410 992L426 1041"
          fill="none" stroke="#fcf4dd" stroke-width="1.36" opacity=".82"/>
        ${star(132,968,1.1)}${star(171,880,.76)}${star(222,836,.72)}${star(282,885,1.6)}${star(326,830,1)}
        ${star(330,917,.9)}${star(391,864,1.3)}${star(458,936,.78)}${star(410,992,1.4)}${star(426,1041,.7)}
      </g>
      ${both(`<path d="${sleeve}" fill="url(#@veil)" stroke="#595b80" stroke-width="1.7"/>
        <path d="M182 244Q150 302 158 363L168 365Q163 288 182 244M197 242Q178 312 189 371L199 372Z" fill="#262c53" opacity=".37"/>
        <path d="M137 352Q156 366 205 368L202 379Q171 381 136 364Z" fill="url(#@velvet)"/>
        <path d="M137 362Q169 375 201 376" stroke="#efdeb4" fill="none" stroke-width="2.5" stroke-dasharray="1 5"/>
        ${star(165,317,.75)}${star(192,341,.5)}${star(188,287,.62)}`)}
      <path d="${bodice}" fill="url(#@velvet)" stroke="#1a1d3e" stroke-width="2"/>
      <path d="M206 239Q224 223 241 223L255 277Q287 286 300 310Q313 286 345 277L359 223Q377 222 395 239"
        stroke="#ecddb5" fill="none" stroke-width="2.5"/>
      ${both(`<path d="M233 230L248 288Q275 292 300 323" fill="none" stroke="#fff2ce" stroke-dasharray="1 6" stroke-width="3.8"/>
        <path d="M212 295Q258 370 361 385L240 391Q187 365 212 295" fill="#c5d3f5" opacity=".12"/>
        <path d="M263 303Q213 377 249 465M203 351Q242 390 300 402M218 413L280 455"
          stroke="#9babd8" fill="none" opacity=".7" stroke-width="1.6"/>
        <path d="M205 371Q222 423 280 465L225 469Z" fill="#191c40" opacity=".4"/>
        ${star(237,330,.64)}${star(245,398,.5)}${star(273,360,.98)}`)}
      <path d="M217 451Q300 467 383 451L389 477L300 494L211 477Z"
        fill="url(#@velvet)" stroke="#d2c4ad" stroke-width="2"/>
      <path d="M216 465Q300 484 384 465M215 478Q297 559 385 478"
        fill="none" stroke="#fcf1ca" stroke-width="3" stroke-dasharray="1 6"/>
      <path d="M300 450L311 470L300 494L289 470Z" fill="url(#@moon)" stroke="#ffffe4"/>
      <path d="M300 457L305 470L300 486L295 470Z" fill="#445f96"/>
      ${star(300,330,1.2)}${star(300,520,.85)}
    </g>`;
  }
  add('dress-night', '星月蓝纱礼服', '晚宴', '#3b456e', [22, 197, 556, 945], night());

  function yellow() {
    const sleeve = 'M209 241Q177 226 160 260C140 265 139 283 142 300Q122 316 140 337Q135 357 153 368L209 374Q227 321 224 278Z';
    const bodice = 'M187 246L247 219Q250 266 300 316Q350 266 353 219L413 246L406 311C442 364 389 398 383 473Q300 493 217 473C211 398 158 364 194 311Z';
    const skirt = 'M210 460C166 545 173 701 95 886Q152 916 220 912Q300 941 382 918Q460 923 504 888C428 704 434 547 390 460Z';
    const ruffle = 'M115 829Q307 886 485 830Q509 880 546 932Q525 961 473 956Q432 987 371 969Q329 994 273 975Q226 988 171 958Q124 970 56 933Q93 883 115 829Z';
    const print = (d, line, opacity) => `<path d="${d}" fill="url(#@cotton)" stroke="#b38856" stroke-width="${line}"/>
      <path d="${d}" fill="url(#@sprig)" opacity="${opacity}"/>`;
    return `<defs>
      ${gradient('cotton', ['#deb86e','#f2d699','#ffe9b9','#fff0cc','#f9e0a5','#f3ce88','#cf9e52'])}
      ${gradient('shade', ['#ae7333/.53','#fff6d8/0/26','#ffefc2/.18/67','#be8244/.2'], vertical)}
      ${gradient('ribbon', ['#c89552','#ffebac','#f4ce78','#bb833b'])}
      <g id="@posy">
        <path d="M3 4Q16 13 12 29" fill="none" stroke="#858346" stroke-width="1.6"/>
        <path d="M12 24Q-1 24 0 14Q10 14 12 24M11 18Q11 4 21 4Q23 12 11 18" fill="#91a068" stroke="#657d46"/>
        <g stroke="#bf8b47" stroke-width="1.1">
          ${repeat(6, i => `<ellipse cx="0" cy="-7" rx="4.8" ry="6.6" transform="rotate(${i*60})" fill="#fffcf2"/>`)}
          <circle r="4.6" fill="#d99741"/>
        </g>
      </g>
      <pattern id="@sprig" patternUnits="userSpaceOnUse" width="83" height="83" patternTransform="rotate(-14)">
        <use href="#@posy" transform="translate(22 18) rotate(-9) scale(.91)"/>
        <use href="#@posy" transform="translate(60 64) rotate(150) scale(.69)"/>
        <path d="M57 19q-12 -5 -2 -10q-2 -11 7 -4q9 -5 7 6q9 5 -2 7q-5 9 -10 1M15 57q-7 -8 2 -7q7 -9 8 2q9 5 -2 8q-2 9 -8 -3" fill="#cc7f51"/>
        <circle cx="61" cy="13" r="3" fill="#fff0bb"/>
        <circle cx="20" cy="55" r="2.7" fill="#fff0bb"/>
      </pattern>
      <clipPath id="@skirt"><path d="${skirt}"/></clipPath>
      <clipPath id="@ruffle"><path d="${ruffle}"/></clipPath>
    </defs>
    <g stroke-linecap="round" stroke-linejoin="round">
      ${print(skirt,2,.88)}
      <g clip-path="url(#@skirt)">
        ${gathers([125,167,205,259,304,343,387,440,479],940,'#b67735','#fff7e8')}
        <path d="${skirt}" fill="url(#@shade)"/>
        <path d="M360 461Q251 578 209 889M355 463Q247 571 203 887" stroke="#b68545" stroke-width="1.7" fill="none"/>
      </g>
      ${print(ruffle,2,.84)}
      <g clip-path="url(#@ruffle)">
        <path d="${ruffle}" fill="url(#@shade)"/>
        ${repeat(16,i => {
          const x = 128+i*23;
          const xx = Math.round(300+(x-300)*1.36);
          return `<path d="M${x} 831Q${xx} 895 ${xx-17} 987L${xx+4} 988Q${xx-6} 923 ${x} 831" fill="#b17734" opacity=".29"/>`;
        })}
        <path d="M60 921Q124 959 171 946Q226 976 273 963Q329 982 371 957Q432 975 473 944Q525 949 542 920"
          stroke="#fff4df" stroke-width="5" stroke-dasharray="1 6" fill="none"/>
      </g>
      <path d="M118 824Q294 875 482 824L486 838Q302 890 112 837Z" fill="url(#@ribbon)" stroke="#a3793f"/>
      ${both(`${print(sleeve,1.8,.88)}
        <path d="M149 356Q174 328 165 276Q187 343 166 362M178 359Q191 346 192 323L190 363"
          fill="#ab6f34" opacity=".37"/>
        <path d="M141 354Q176 367 210 366L207 388Q179 391 143 373Z" fill="url(#@ribbon)" stroke="#b88847" stroke-width="1.5"/>
        <path d="M145 369Q168 380 207 383" stroke="#fff9d8" stroke-width="4" stroke-dasharray="1 5" fill="none"/>`)}
      ${print(bodice,2,.95)}
      ${both(`<path d="M194 360Q227 421 282 455L216 443ZM210 389L272 411L203 380"
        fill="#ab662f" opacity=".27"/>
        <path d="M237 292Q200 389 248 449" stroke="#c38c4d" stroke-width="1.4" fill="none"/>`)}
      <path d="M249 224Q255 279 376 380" fill="none" stroke="#a77641" stroke-width="2.5"/>
      <path d="M353 221C347 311 246 324 221 447L244 459Q270 362 356 284L368 227Z"
        fill="url(#@cotton)" stroke="#af7c45" stroke-width="1.7"/>
      <path d="M243 224Q245 269 294 314M355 222C344 301 246 328 225 448"
        stroke="#fff7e1" stroke-width="6" stroke-dasharray="1 7" fill="none"/>
      ${repeat(4,i => `<circle cx="${290-14*i}" cy="${345+28*i}" r="5.5" fill="#fff6da" stroke="#b88e57" stroke-width="2"/>`)}
      <path d="M213 440Q299 461 387 440L392 476Q302 496 208 475Z" fill="url(#@ribbon)" stroke="#b77d48" stroke-width="1.8"/>
      <g transform="rotate(13 237 469)" fill="url(#@cotton)" stroke="#ab793f" stroke-width="1.8">
        <path d="M230 467Q213 513 177 557L200 549L211 564Q234 502 239 467L243 467Q247 520 238 599L254 582L267 590Q272 509 243 462Z"/>
        <path d="M237 464Q171 417 189 483Q199 491 237 467Q293 497 296 470Q306 428 237 464Z"/>
        <path d="M199 461Q214 455 237 465Q212 468 199 461M240 465Q268 453 279 462Q269 473 240 465" fill="#c59654"/>
        <rect x="227" y="453" width="21" height="24" rx="7"/>
      </g>
    </g>`;
  }
  add('dress-yellow', '淡黄碎花裙', '田园', '#f6db9c', [38, 194, 525, 813], yellow());
})();
