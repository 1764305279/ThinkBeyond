(() => {
  "use strict";
  const WD = window.WD ||= {};
  const items = WD.items ||= [];
  const pair = (svg, axis = 300) => svg + `<g transform="translate(${2 * axis} 0) scale(-1 1)">${svg}</g>`;
  const path = (d, fill, stroke = "none", width = 1) =>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
  const line = (d, color, width) => path(d, "none", color, width);
  const shade = (name, colors, radial = false) => {
    const stops = colors.split(" ");
    const type = radial ? "radialGradient" : "linearGradient";
    return `<${type} id="@-${name}" ${radial ? 'cx="36%" cy="28%" r="78%"' : ""}>${
      stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="#${c}"/>`).join("")
    }</${type}>`;
  };
  const fabric = (name, colors) => shade(name, colors) + shade(name + "R", colors.split(" ").reverse().join(" "));
  const sleeves = svg => svg + `<g transform="translate(600 0) scale(-1 1)">${svg.replaceAll("@-arm)", "@-armR)")}</g>`;
  const paint = name => `url(#@-${name})`;
  function top(id, name, style, color, defs, svg, box = [96, 186, 408, 436]) {
    const slot = id.startsWith("outer") ? "outer" : "top";
    const art = `<defs>${defs}</defs><g stroke-linecap="round" stroke-linejoin="round">${svg}</g>`;
    items.push({ id, slot, name, style, color, box,
      layers: [{ z: slot === "outer" ? 50 : 40, svg: art.replaceAll("@-", id + "-") }] });
  }

  const arm = "M194 245 Q155 244 153 290 L132 418 Q121 436 127 450 Q112 522 118 546 Q112 566 122 577 L164 582 Q179 572 175 548 Q186 520 187 476 Q198 447 190 430 L208 343 Q227 272 194 245Z";
  const bodice = "M251 222 Q219 231 181 245 Q209 272 201 320 C187 361 225 404 212 428 Q201 441 215 460 L212 481 Q300 497 388 481 L385 460 Q399 441 388 428 C375 404 413 361 399 320 Q391 272 419 245 Q381 231 349 222";
  const redNeck = " Q347 267 300 274 Q253 267 251 222Z";
  const cuff = "M120 568 Q142 576 165 575 L161 604 Q143 605 122 599Z";
  const pearl = (x, y, r) => `<ellipse cx="${x+1}" cy="${y+2}" rx="${r+1}" ry="${r}" fill="#390f174d"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="${paint("pearl")}" stroke="#ba8f61" stroke-width=".7"/>`;
  const shell = shade("pearl", "ffffff fffce7 d1ac8f f4ddac", true);
  // Broad washes give the cloth volume. Narrow strokes hint at the direction of tension.
  const glow = `<radialGradient id="@-glow"><stop stop-color="#fff6dd" stop-opacity=".48"/>
    <stop offset="1" stop-color="#fff6dd" stop-opacity="0"/></radialGradient>`;
  const wash = (x, y, w, h, tilt) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"
    transform="rotate(${tilt} ${x} ${y})" fill="${paint("glow")}"/>`;
  const wrinkles = (shadow, light) =>
    path("M200 298 Q211 347 190 411 L188 384 Q168 347 200 298 M128 437 Q161 448 179 424 Q171 445 128 437 M126 451 Q157 461 183 451 Q167 462 142 461 M119 548 Q132 560 167 559 Q147 569 119 548 M141 573 Q143 558 162 530 Q149 555 146 573 M156 572 Q168 562 174 548 Q172 563 156 572", shadow) +
    path("M180 253 Q166 270 158 305 Q163 258 180 253 M132 428 Q139 447 177 419 Q141 436 132 428 M130 443 Q150 453 172 447 Q148 456 130 443 M126 529 Q128 473 146 469 Q135 472 126 529 M123 553 Q135 570 152 566 Q133 574 123 553", light) +
    line("M138 528 Q151 484 148 477 M135 416 C165 390 174 382 183 350 M169 418 Q163 425 151 427 M157 553 Q163 550 174 530", light, 1.8) +
    line("M176 456 Q164 479 164 486 M190 435 Q166 449 132 444 M132 424 Q147 426 151 422 M127 544 Q124 562 155 573", shadow, 1.2);
  const drape = (shadow, light) =>
    pair(path("M202 322 Q217 380 280 362 Q240 386 209 366 M209 360 Q217 390 265 392 Q234 395 216 385 M213 428 Q248 432 266 407 Q246 430 218 435 M212 447 Q226 456 270 438 Q247 462 217 456 M221 398 Q245 413 266 409 Q239 419 221 398", shadow) +
      path("M246 262 Q213 271 208 318 Q205 278 246 262 M212 347 Q237 365 275 352 Q250 375 212 347 M231 378 Q249 386 277 379 Q246 393 231 378 M219 441 Q257 434 276 416 Q244 450 219 441", light) +
      line("M213 304 Q214 275 243 263 M259 431 Q238 437 234 440", light, 1.7)) +
    wash(245,327,48,35,-25) + wash(348,323,43,29,15) + wash(256,395,31,18,10);
  const rib = `<pattern id="@-rib" patternUnits="userSpaceOnUse" width="5" height="10">
    <path d="M.6 0V10" stroke="#600519" opacity=".35"/><path d="M2 0V10" stroke="#ffa297" opacity=".39"/>
    <path d="M3 0l1 2 -1 3 1 2 -1 3" stroke="#760d26" opacity=".35" fill="none"/></pattern>`;
  const knit = (d, name) => path(d, paint(name), "#842133", 1.5) + path(d, paint("rib"));
  const redShadow = "#490c254f";
  const redLight = "#ffb7a947";
  const cable = x => `<g transform="translate(${x} 292)">` + Array.from({ length: 11 }, (_, i) =>
    `<g transform="translate(0 ${i*15})">${pair(path("M0 13 Q-7 11 -5 0 Q1 4 0 13Z", "#ffd6bd2a", "#52011445", .9), 0)}</g>`).join("") + "</g>";
  top("top-red", "樱桃红针织衫", "复古", "#ab1f30",
    shell + glow + rib + shade("body", "791529 b32532 d32e3c c31d2a b41927 9f1222 741329") +
    fabric("arm", "911427 c7333b d02c38 b21a2b 701429") + shade("band", "831026 bd1f2c 9f1127 741024"),
    sleeves(knit(arm, "arm") + wrinkles(redShadow, redLight) + knit(cuff, "band") +
      line("M123 598 Q139 602 160 601 M120 571 Q141 578 165 577", "#ffbaa256", 1.8)) +
    knit(bodice + redNeck, "body") + pair(cable(265)) +
    `<g opacity=".72">${drape(redShadow, redLight)}</g>` +
    knit("M212 455 Q300 469 388 455 L388 482 Q300 497 212 482Z", "band") +
    knit("M241 225 L253 220 Q262 266 300 266 Q338 266 347 220 L359 225 Q353 270 310 281 L310 489 L290 489 L290 281 Q247 270 241 225Z", "band") +
    line("M243 226 Q250 268 292 280 V485 M348 223 Q339 264 303 268", "#ffc1ac77", 1.75) +
    line("M312 283 V485 M217 452 Q247 457 290 458 M310 458 Q350 458 383 452", "#74122966", 2.4) +
    line("M215 479 Q249 485 288 485 M312 485 Q350 485 385 479", "#ffc1ac6a", 1.8) +
    [277,316,355,394,433,473].map(y => pearl(300, y, 6.1)).join(""));

  const jadeNeck = " L338 201 Q300 210 262 201Z";
  const frog = (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})">
    ${pair(line("M0 0 C-17 -11 -23 4 -7 2 L0 0 C-14 12 -22 3 -16 0", "#456d5c", 2.7) +
       line("M-2 -2 Q-14 -7 -15 -2 M-5 3 Q-13 9 -16 4", "#f1dfbb", .85), 0)}${pearl(0, 0, 3.3)}</g>`;
  const magnolia = (x, y, s, tilt) => `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})">
    ${path("M0 3 Q3 -19 18 -20 Q14 -4 0 3", "#7b9174")}
    ${path("M0 3 C-7 -4 -6 -21 1 -26 C8 -21 10 -3 0 3", paint("flower"), "#a38970", .6)}
    ${pair(path("M0 4 C-12 3 -16 -11 -16 -18 Q-4 -15 0 4Z", paint("flower"), "#b59783", .7) +
      line("M-11 -10 Q-8 -3 -1 2", "#edd7c5", .9), 0)}
    ${path("M0 6 Q-8 -2 -5 -12 Q10 -8 0 6", "#fffce9", "#b69782", .7)}
    ${line("M-6 0 L0 5 L6 0 M0 4V9", "#897e40", 2.2)}</g>`;
  const embroidery = line("M211 367 Q252 377 272 346 Q288 320 327 317 M235 367 Q234 333 218 316 M234 347 Q260 330 258 301 M280 338 Q291 321 288 301", "#727956", 2.2) +
    path("M240 367 Q248 345 267 342 Q260 361 240 367 M232 340 Q220 322 215 329 Q220 340 232 340 M260 325 Q278 322 276 308 Q259 312 260 325 M265 354 Q284 361 296 348 Q275 345 265 354", "#688163") +
    magnolia(238,353,.97,-25) + magnolia(255,303,.95,-9) + magnolia(218,316,.57,-28) +
    magnolia(290,328,.55,3) + magnolia(315,317,.68,61);
  const jadeArm = "M194 245 Q157 240 151 288 L130 418 Q121 436 126 449 L105 578 Q138 598 172 598 L188 476 Q198 447 192 428 L208 343 Q227 272 194 245Z";
  top("top-jade", "玉兰盘扣衫", "新中式", "#bcc6ab",
    shell + glow + shade("body", "7c9784 b4c3a6 f2edd2 e1e8ca bfcdb6 7d9889") +
    shade("flower", "c8aa94 fdf8ec fffdf2 f0d6c7") +
    fabric("arm", "839986 e1e4cc f9f6da b1c8b1 798c80"),
    sleeves(path(jadeArm, paint("arm"), "#778e79", 1.6) +
      path("M191 313 L193 402 Q181 513 167 592 Q171 513 166 436Z M143 384 L123 557 Q150 414 143 384", "#39604e38") +
      line("M129 444 Q149 456 190 428 M114 533 Q141 478 147 454", "#fffcee92", 2.5) +
      line("M106 573 Q141 594 172 592 M108 561 Q141 581 174 580", "#527568", 2.2) +
      magnolia(135,570,.53,30) + magnolia(150,570,.39,-15)) +
    path(bodice + jadeNeck, paint("body"), "#799185", 1.6) +
    drape("#3b58442b", "#fffde4b0") + embroidery +
    line("M261 201 Q300 210 339 201 M300 207V257 C304 290 365 290 400 337 M213 475 Q300 490 387 475", "#4f7663", 3) +
    line("M262 205 Q300 214 338 205 M297 209V258 C299 294 363 294 397 341 M214 472 Q300 487 386 472", "#eee8b3", 1.6) +
    line("M259 220 Q275 233 300 232 Q325 233 341 220", "#6e8b74", 1.2) +
    frog(300,220) + frog(300,255) + frog(341,293,-68) + frog(378,315,-57));
  // School shirt. The tie's diagonal weave stays inside its cut edges.
  const oxford = `<pattern id="@-stripe" patternUnits="userSpaceOnUse" width="7" height="7">
      <path stroke="#7290af" stroke-opacity=".3" d="M0 0V7 M2 0V7"/>
      <path stroke="#fff" stroke-opacity=".6" d="M3 0V7"/>
    </pattern>`;
  const repp = `<pattern id="@-repp" patternUnits="userSpaceOnUse" width="36" height="36" patternTransform="rotate(-34)">
      <path fill="#2b335c" d="M0 1H36V10H0Z"/>
      <path stroke="#f4c178" stroke-width="1.6" d="M0 3H36 M0 14H36"/>
      <path stroke="#fff7eb" stroke-width="2" d="M0 9H36"/>
    </pattern>`;
  const tie = "M293 270 Q279 363 277 423 L299 449 L320 424 Q316 337 307 270Z";
  const shirtNeck = " L334 205 L300 248 L266 205Z";
  const collar = "M264 199 Q276 221 300 246 L271 282 L237 229Z";
  const shirt = (d, name) => path(d, paint(name), "#7184a2", 1.4) + path(d, paint("stripe"));
  const frenchCuff = "M119 550 Q139 560 170 561 L164 604 Q140 605 117 598Z";
  top("top-shirt", "雾蓝领带衬衫", "学院", "#bfd2eb",
    shell + glow + oxford + repp + shade("body", "7894b4 c2d2e9 ebedfb d3e2f0 b3c5dc 8299b9") +
    fabric("arm", "91a8c2 d8e9fb e5edfa c4d9f0 8ba5c7 627aa0") +
    shade("silk", "672132 9f273b c04454 921e35 64142d"),
    sleeves(shirt(arm, "arm") + wrinkles("#36597948", "#ffffffa6") +
      shirt(frenchCuff, "body") + line("M122 595 Q145 601 161 600 M121 554 Q141 563 169 564", "#8ca8ca", 1.5) +
      line("M150 559 L158 502 M156 558 L164 539", "#415f8659", 2.2) + pearl(150,582,4)) +
    shirt(bodice + shirtNeck, "body") + drape("#355a7b38", "#ffffff9c") +
    shirt("M291 250 L309 250 L310 488 H290Z", "body") +
    pair(line("M183 248 Q206 274 203 317 M215 476 Q253 483 289 484", "#fffefa", 1.6)) +
    pearl(300,467,4) + line("M335 307 L383 302 L378 352 L358 361 L334 354Z M335 314L382 309", "#88a3c2", 1.4) +
    path("M285 257 Q302 271 315 257 Q309 296 326 427 L302 454 L282 433Z", "#32486936") +
    path(tie, paint("silk"), "#501127", 1.5) + path(tie, paint("repp")) +
    path("M285 245 Q300 238 315 245 L308 271 Q300 276 292 271Z", paint("silk"), "#5c2236", 1.4) +
    line("M290 256 L310 246 M292 261 L308 253", "#e9c090", 1.8) +
    pair(path("M240 233 L268 290 L303 249Z", "#293f6852") +
      path(collar, paint("body"), "#7186a3", 1.5) +
      line("M265 205 L244 230 L271 276 L295 247", "#f5f7ff", 2.1)));

  // A lightweight tee with a double-stitched neck and a small embroidered cherry pair.
  const teeSleeve = "M187 243 Q158 242 151 276 L130 350 Q160 369 212 371 L216 312Z";
  const cherry = (x, y) => `<g transform="translate(${x} ${y})">
    ${path("M0 -7 C-12 -12 -15 4 -4 9 C9 15 18 -11 0 -7", paint("fruit"), "#9b2438", 1.4)}
    ${line("M-6 -3 L-5 0", "#ffe6d8", 2.2)}</g>`;
  const cherries = path("M361 296 Q350 282 333 293 Q347 307 361 296 M360 296 Q371 278 382 288 Q373 298 360 296", "#638355", "#436346", 1) +
    line("M344 325 Q353 316 361 292 Q360 312 369 319", "#5e683a", 2.7) +
    line("M339 293 Q352 293 358 296 M365 293 L376 288", "#e3db9b", 1.2) + cherry(344,330) + cherry(369,324);
  top("top-tee", "双樱桃白 T 恤", "运动", "#fcf6ed",
    glow + shade("body", "c7b9ad f8f3e8 fffefa fffaf3 f5ede4 cdbdb7") +
    shade("fruit", "ff9a80 da2841 b2132c 7c1932", true) +
    fabric("arm", "d3c6bf fefbf1 fbf6ef ccc2b8 aea097"),
    sleeves(path(teeSleeve, paint("arm"), "#bda99f", 1.6) +
      path("M143 350 Q169 336 188 295 Q175 337 143 350 M173 356 Q191 351 194 332 L195 354Z", "#ab978e4a") +
      line("M135 344 Q163 360 211 362 M134 347 Q163 363 211 365", "#b4a7a0", 1.2)) +
    path(bodice + redNeck, paint("body"), "#af9b92", 1.7) + drape("#82665833", "#ffffffc6") +
    path("M238 226 L253 221 C257 284 343 284 347 221 L362 226 C351 302 249 302 238 226Z", "#eee5d9", "#c7b7a8", 1.6) +
    line("M241 226 C252 299 348 299 359 226 M215 476 Q299 492 385 476 M215 473 Q299 489 385 473", "#b9a99b", 1.2) +
    cherries, [113,201,374,312]);
  // Open fronts are drawn as two separate halves. No opaque lining across the torso.
  const jacketArm = "M185 236 Q148 236 139 281 L116 410 Q104 431 110 454 Q96 520 98 545 Q91 566 101 581 L100 596 Q129 610 172 608 L181 577 Q191 568 190 544 L201 469 Q213 453 204 421 L219 340 Q229 266 185 236Z";
  const sky = "M130 337 Q169 327 211 348 L201 419 Q204 434 203 443 Q155 458 104 500 Q106 459 114 454 L119 416Z";
  const collarWing = "M262 198 Q225 198 213 225 L186 245 Q242 257 265 301 Q254 258 262 198Z";
  const bomber = "M172 238 L234 218 L262 205 Q256 286 247 355 Q238 420 243 511 Q207 513 176 498 L184 478 Q171 462 182 434 Q192 404 185 362 Q197 285 172 238Z";
  const wind = "M187 339 Q225 328 248 332 Q237 431 241 484 Q209 485 185 475 Q171 462 182 434 Q192 404 185 362Z";
  const stitch = (d, color) => `<path d="${d}" stroke="${color}" stroke-width="1.6" fill="none" stroke-dasharray="3 3"/>`;
  const navy = "#1f3665";
  const zip = "M259 232 Q235 400 242 508";
  const jacketCuff = "M101 572 Q143 588 178 579 L171 608 Q132 609 100 596Z";
  const piping = "M169 243 Q147 250 141 320 L126 421 Q119 440 124 450 Q104 536 114 575";
  top("outer-blue", "海风运动夹克", "运动", "#425c9f",
    glow + shade("body", "2a4177 4c68a8 5472b8 354e95 2a417b") +
    fabric("arm", "273e73 5979c0 4967af 365094 273766") +
    shade("sky", "90a6ca d9e9f7 c9dbef b3c9e3 819bc2") +
    shade("trim", "223362 314e90 455a97 1a3060") +
    shade("zip", "b2b9ca ffffff afb8ce"),
    sleeves(path(jacketArm, paint("arm"), navy, 2) +
      path(sky, paint("sky"), "#627ca6", 1.5) +
      path("M137 336 Q151 343 184 339 L205 351 L206 343 Q151 323 130 336 M103 511 Q147 472 196 455 L199 445 Q147 462 105 500Z", "#eaf0f6") +
      line(piping, "#e4f0fc", 6.5) + stitch(piping, "#788db7") +
      wrinkles("#13234252", "#deedff6e") +
      path("M177 322 Q206 354 185 408 Q196 380 177 322 M107 540 Q115 575 177 563 Q165 587 117 565 M103 558 Q104 570 147 579 Q114 573 103 558", "#192e6359") +
      path(jacketCuff, paint("trim"), navy, 1.8) +
      line("M102 587 Q131 600 173 598 M103 582 Q137 595 174 593", "#dbe8f3", 3.5)) +
    pair(path(bomber, paint("body"), navy, 2) +
      path(wind, paint("sky"), "#27396d", 1.4) +
      path("M188 333 Q204 324 248 325 L249 337 Q209 334 187 346Z", "#fbfcfd") +
      line("M192 351 Q213 340 247 342", "#4466a6", 2.7) +
      path("M191 363 Q215 379 237 378 Q209 384 191 363 M186 429 Q205 442 232 429 Q214 447 186 429 M181 456 Q199 471 238 461 Q211 479 181 456", "#35487540") +
      line("M193 367 Q212 384 228 384 M184 451 Q207 460 236 445", "#ffffff8c", 2.1) +
      path("M187 464 L215 394 L225 398 L199 469Z", paint("trim"), navy, 1.3) +
      line("M194 461 L219 397", "#a6bbd9", 2.5) +
      path("M184 476 Q213 485 242 483 L243 512 Q209 514 176 499Z", paint("trim"), navy, 1.6) +
      line("M182 486 Q213 494 243 493 M181 491 Q212 501 243 499", "#dbe6f9", 3.4) +
      line(zip, "#24376a", 10) + line(zip, "#cad7e4", 4) + stitch(zip, "#4c6591") +
      path(collarWing, paint("body"), navy, 1.5) +
      line("M192 246 Q244 260 262 297 M222 224 Q247 243 255 264", "#abc9eb", 2.5) +
      line("M191 241 Q222 245 248 270", "#f2f7ff", 3.2) +
      path("M177 251 Q201 295 185 349 Q192 284 177 251", "#172e6852")) +
    path("M239 471 L245 471 L250 491 L238 491Z", paint("zip"), navy, 1.5) +
    path("M378 294 L366 310 L359 310 L371 294Z M391 294 L379 310 L372 310 L384 294Z", "#f7f7f4"),
    [80,180,440,448]);

  const camelArm = "M179 234 Q144 237 141 277 L119 418 Q112 431 116 448 L99 596 Q135 610 174 608 L197 470 Q206 449 201 423 L219 339 Q225 272 179 234Z";
  const blazer = "M169 236 Q203 226 240 212 L263 202 L279 436 L277 555 Q271 609 248 621 Q220 626 174 607 Q172 554 185 477 Q180 449 187 418 L178 330 Q192 280 169 236Z";
  const lapel = "M264 202 Q239 203 205 266 L236 275 L199 291 Q251 359 279 439 Q274 335 264 202Z";
  const brown = "#855c44";
  const button = (x, y, r = 6) => `<g transform="translate(${x} ${y}) scale(${r/6})">
    <circle cx="1.5" cy="2" r="6.8" fill="#55301b55"/><circle r="6" stroke="#6b4734" fill="${paint("horn")}"/>
    <circle r="4" stroke="#f6d0a2" fill="none" stroke-width=".7"/>
    <path d="M-1.5 -1.5L1.5 1.5M1.5 -1.5L-1.5 1.5" stroke="#61402d"/></g>`;
  top("outer-camel", "驼色西装", "学院", "#cb9b76",
    shade("body", "a37457 d2a175 e2b78a dcae85 bd8761") +
    fabric("arm", "a27753 d7ab80 e8c097 d2a47a b48562 8e6044") +
    shade("satin", "b5855f e4b78e eac5a1 cba07a") +
    shade("horn", "d3a675 855640 523329 a46f4a", true),
    sleeves(path(camelArm, paint("arm"), brown, 1.9) +
      path("M188 395 Q206 460 170 527 L182 455 L151 428 Q181 436 188 395 M123 426 Q146 449 180 458 Q143 454 123 426", "#60412544") +
      line("M126 421 Q145 444 185 449 M127 445 Q139 439 169 456 M114 552 Q124 492 144 469", "#f8d4b191", 2) +
      line("M137 444 L119 599 M100 592 Q132 603 173 602", "#895f466b", 1.5) +
      stitch("M143 453 L123 598", "#ffdeb989") +
      button(112,579,3.4) + button(114,567,3.4) + button(116,555,3.4)) +
    pair(path(blazer, paint("body"), brown, 1.8) +
      path("M180 331 L188 421 Q220 454 225 456 L191 448 L187 478 Q189 407 180 331 M199 298 Q263 386 277 455 L277 421 L225 285Z", "#7646294f") +
      line("M184 281 Q191 306 181 328 M231 353 Q213 400 231 481 M181 602 Q226 617 245 616 Q272 596 272 536 L274 432", "#95694f99", 1.4) +
      stitch("M178 602 Q225 621 248 615", "#ffebd7") +
      path("M190 480 L255 490 L253 515 Q220 516 187 505Z", "#95644167") +
      path("M190 477 L255 486 L253 507 Q220 508 187 501Z", paint("satin"), "#a17250", 1.5) +
      line("M192 481 L253 490", "#fce1b9", 1.6) +
      path(lapel, paint("satin"), "#865e44", 1.7) +
      line("M258 210 Q234 221 211 263 L245 274 L205 293 Q258 363 274 416", "#f9d3a7", 1.8) +
      stitch("M214 263 L244 272 M211 294 L242 280", "#90674b")) +
    path("M366 343 L415 334 L415 344 L366 352Z", paint("satin"), "#8f6044", 1.2) +
    button(259,443,7) + button(259,541,7) +
    line("M333 444 H349 M333 541 H349 M363 256 L373 251", brown, 2.8),
    [76,184,448,458]);
})();
