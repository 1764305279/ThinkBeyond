// The hangar and the battle share the same artwork. Battle sprites are rasterized
// from these paths once. The larger hangar model keeps its moving parts.
const ink = '#142546'
const hulls = [
  {name:'泡面战斗鸡', weapon:'双管煎蛋炮', coat:'#ff493c', shade:'#c42038', wing:'#ffcf32', trim:'#ff8418', lens:'#00dbed', scarf:'#ff344b'},
  {name:'乌鸡鲅鱼', weapon:'超频穿云炮', coat:'#526284', shade:'#233258', wing:'#69eeff', trim:'#009bcf', lens:'#ffc933', scarf:'#00cae6'},
  {name:'尖椒鸡', weapon:'追踪小辣椒', coat:'#ef3170', shade:'#a51a57', wing:'#99e645', trim:'#41b650', lens:'#ff85bc', scarf:'#82e238'}
]
const starPath='M0 -20 Q2 -2 15 0 Q2 2 0 20 Q-2 2 -15 0 Q-2 -2 0 -20'
function pilotArt(index) {
  const {coat,shade,wing,trim,lens,scarf}=hulls[index]
  const side=right=>`<g transform="${right?'translate(760 0) scale(-1 1)':''}">
    <!-- swept wing, flaps, nav lamp -->
    <path fill="${trim}" d="M289 355 63 325 Q28 320 31 351 L40 375 Q42 387 72 396 L252 461Z"/>
    <path fill="${wing}" d="M270 341 67 314 Q38 311 31 331 L33 353 Q34 366 56 373 L256 427Z"/>
    <path stroke="none" fill="#fff6b2" d="M46 333 Q46 322 69 323 L218 342 66 333 45 341"/>
    <path fill="none" stroke-width="4" d="m71 320 6 57 m35-51 7 63"/>
    <path fill="${coat}" stroke-width="6" d="m74 316 12 64 27 8-10-68Z"/>
    <path fill="#ff5d3a" stroke-width="5" d="M30 350 Q11 322 31 293 Q57 302 51 355Z"/>
    <path fill="none" stroke="white" stroke-width="5" d="m32 307 -2 12"/>
    <!-- turbine exhaust -->
    <g transform="translate(146 471)">
      <g class="burn">
        <path fill="#1bafff" stroke-width="6" d="M-46 -25 Q-58 13 -31 51 L-25 40 Q-14 89 0 114 Q21 79 23 46 L31 55 Q56 6 45 -25Z"/>
        <path fill="#68fcff" stroke="none" d="M-35 -5 Q-39 11 -26 29 L-20 14 Q-14 55 1 83 Q22 41 21 18 L30 27 Q40 8 30 -5Z"/>
        <path fill="white" stroke="none" d="M-16 -9 Q-21 19 0 49 Q14 19 16 -9Z"/>
      </g>
      <path fill="#7d96b9" d="M-48 -71 -44 -5 Q3 22 49 -5 L43 -71Z"/>
      <path fill="none" stroke-width="5" d="m-25 -4 1 -24 M0 3v-25 M24 -6v-19"/>
    </g>
    <path fill="${coat}" d="M80 371 91 441 Q151 498 211 434 L221 374Z"/>
    <path fill="${shade}" stroke="none" d="M94 422 Q155 450 208 410 L205 430 Q153 486 96 439Z"/>
    <ellipse cx="150" cy="372" rx="72" ry="66" fill="#f6fcff"/>
    <path fill="#a6c3de" stroke="none" d="M86 374 Q144 455 215 366 Q215 426 155 433 Q93 433 86 374"/>
    <ellipse cx="150" cy="373" rx="54" ry="49" fill="#234268" stroke-width="7"/>
    <g transform="translate(150 373)">
      <g class="spin">
        ${Array.from({length:6},(_,i)=>`<path transform="rotate(${i*60})" stroke-width="3" fill="#7a9cb7" d="M-2 1 Q-30 -13 -19 -37 L2 -44 Q-8 -16 5 -8Z"/>`).join('')}
      </g>
      <circle r="19" fill="${wing}" stroke-width="6"/><circle cx="-5" cy="-5" r="6" fill="white" stroke="none"/>
    </g>
  </g>`
  const goggle=right=>`<g transform="${right?'translate(724 0) scale(-1 1)':''}">
    <path fill="#9b5429" d="M361 150 Q366 111 310 100 Q225 85 221 152 Q216 206 277 207 Q351 209 361 150Z"/>
    <path fill="#ffca56" stroke-width="6" d="M356 144 Q358 108 302 102 Q233 92 225 147 Q220 193 277 194 Q342 194 356 144Z"/>
    <path fill="#18649c" stroke-width="7" d="M342 142 Q343 119 303 115 Q249 106 239 146 Q237 180 279 181 Q331 181 342 142Z"/>
    <path fill="${lens}" stroke="none" d="M244 155 Q270 140 336 138 Q326 172 286 176 Q251 179 244 155Z"/>
    <path d="M251 138Q266 117 292 124" stroke="#fff" stroke-width="8" fill="none"/>
    <path fill="#fff" stroke="none" opacity=".55" d="m309 121 13 4-45 51-15-2Z M327 129l6 4-35 40-10 2Z"/>
  </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 620" fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <!-- chopsticks -->
    <path fill="#ffb451" stroke-width="6" d="M459 386 620 112 Q632 107 640 124 L478 385Z M473 395 672 179 Q689 177 687 197 L494 402Z"/>
    <path stroke="#bc5633" stroke-width="6" d="m614 142 7 5 m-14 6 6 4 m35 62 8 5 m1-15 7 5"/>
    ${side(false)}${side(true)}
    <g class="scarf">
      <path fill="${scarf}" d="M454 284 Q516 218 602 241 T738 222 Q733 252 704 270 L739 280 Q693 313 620 285 Q582 270 555 289 L460 329Z"/>
      <path fill="#ffffff" stroke="none" opacity=".75" d="M649 256 Q666 256 675 253 L658 286 636 280Z"/>
      <path fill="#4b1747" opacity=".28" stroke="none" d="M540 279 Q576 249 628 268 T722 280 Q674 299 618 278 Q580 264 540 293Z"/>
    </g>
    <!-- scarlet comb -->
    <g class="comb">
      <path fill="#fe3746" d="M293 127 C231 61 302 21 329 72 C306 -3 426 -13 401 67 C459 7 516 85 436 128Z"/>
      <path fill="#bb1e42" stroke="none" d="M288 93 Q377 83 456 68 Q471 89 424 126 L313 140Z"/>
      <path stroke="#ffaaa1" d="M353 51 Q354 37 372 34 M292 72l6 -3 M438 65l7 -2"/>
    </g>
    <!-- chicken and flight gear -->
    <path fill="${index===1?'#535879':'#fffdf2'}" d="M216 249 Q207 106 358 101 Q491 75 529 211 Q547 216 562 239 L540 242 Q565 258 567 278 L547 273 C565 395 445 418 344 405 Q175 401 193 281 L169 290 Q170 265 197 252 L180 242 Q198 232 216 249Z"/>
    <path fill="${index===1?'#303756':'#cbe2f6'}" stroke="none" d="M204 310 Q303 388 465 321 Q531 290 520 249 L538 267 Q554 360 442 388 Q303 422 204 310Z"/>
    <path fill="#7d4129" d="M202 216 Q345 179 521 156 L534 207 Q344 193 200 257Z"/>
    <path fill="#ffb44e" d="M218 217 Q346 177 518 167" stroke="#f99232" stroke-width="7"/>
    <g transform="rotate(-7 358 157)">
      <path fill="#ffd054" d="M332 126 H392 V164 H332Z"/>
      ${goggle(false)}${goggle(true)}
    </g>
    <path fill="${scarf}" d="M214 318 Q319 397 530 291 L532 331 Q362 427 205 348Z"/>
    <path fill="${scarf}" d="M476 315q14-34 55-18t-19 46q-39 10-36-28Z"/>
    <!-- profoundly overconfident expression -->
    <g transform="rotate(-6 345 261)">
      <path stroke="#ef907b" stroke-width="10" d="m213 275 -5 10 m19 -10 -4 12 m237 -9 -5 13 m19 -13 -5 12 m20 -14 -5 10"/>
      <g fill="white" stroke-width="7">
        <ellipse cx="272" cy="253" rx="41" ry="44"/>
        <ellipse cx="409" cy="250" rx="49" ry="48"/>
      </g>
      ${index===2?`<g fill="#ff3372" stroke="none"><path id="hearteye" d="M274 248 C245 222 241 263 274 276 C310 249 295 228 274 248Z"/><use href="#hearteye" x="124"/></g>`:
        `<g fill="${ink}" stroke="none"><ellipse cx="284" cy="263" rx="9" ry="15"/><ellipse cx="391" cy="260" rx="10" ry="16"/></g>`}
      <path stroke="${ink}" stroke-width="16" d="M223 210 Q245 223 312 235 M363 235 Q419 221 464 194"/>
      <path fill="#ff9d19" d="M300 289 Q302 356 341 356 Q386 349 382 287Z"/>
      <path fill="#742133" stroke-width="5" d="M313 295 Q321 346 341 345 Q363 341 369 293Z"/>
      <path fill="#ff5160" stroke="none" d="M325 327 Q343 316 359 326 Q342 359 325 327Z"/>
      <path fill="#ffba19" stroke-width="8" d="M291 291 Q325 245 357 265 Q380 275 388 294 Q361 287 341 304 Q311 292 291 291Z"/>
      <path stroke="#fff586" stroke-width="6" d="M321 277q8-7 19-6"/>
      <path stroke="#b4601a" stroke-width="5" d="m351 276 3 3"/>
      <path fill="#5bebff" stroke-width="5" d="M491 214 Q463 250 495 251 Q515 246 491 214Z"/>
    </g>
    <!-- striped ramen tub and pilot's mitts -->
    <path fill="${coat}" d="M201 384 Q381 444 575 371 L524 527 Q497 566 369 568 Q254 567 242 536Z"/>
    <path fill="${shade}" stroke="none" d="M465 414 L568 386 518 525 Q488 553 410 555Q483 529 465 414"/>
    <path fill="none" stroke="#ffefcb" stroke-width="18" d="M224 434 Q363 494 556 422 M244 503 Q381 557 528 497"/>
    <path fill="#ffd765" stroke-width="6" d="M202 380 Q213 351 244 372 Q273 342 293 377 Q304 359 342 380 Q370 359 393 378 Q407 350 443 370 Q454 344 480 357 Q497 337 525 357 Q537 329 574 364 L563 397 Q364 457 211 398Z"/>
    <path stroke="#ff8c29" stroke-width="6" d="M241 390 Q266 371 282 394 T327 395 M376 394 Q412 372 433 390 T473 378"/>
    <path fill="#fff9de" d="M200 373 Q352 428 567 355 Q589 353 587 373 L582 389 Q573 407 414 427 Q282 443 194 402 Q173 389 184 378Z"/>
    <path fill="#fffeee" d="M214 315 Q183 290 157 310 Q135 331 161 347 Q153 371 180 372 Q198 397 220 380 Q242 385 251 364 Q260 335 214 315Z M510 307 Q545 266 588 283 Q623 293 613 318 Q634 334 607 348 Q600 375 575 366 Q554 385 537 359 Q488 366 510 307Z"/>
    <path stroke-width="6" d="m159 348q13 3 26-7 m-4 32 18-14 m411-41-16 6 m12 26-19-6"/>
    <path fill="#fffbeb" stroke-width="7" d="M316 452 Q329 397 376 428 Q428 411 426 469 Q457 505 402 521 Q368 559 336 528 Q283 530 297 483 Q286 459 316 452Z"/>
    <circle cx="364" cy="480" r="34" fill="#ffad14" stroke-width="6"/>
    <path stroke="#fff7b1" stroke-width="8" d="M346 476q3-12 16-13"/>
    <path fill="#ffe579" stroke-width="7" d="M244 537 Q380 586 524 526 L516 548 Q391 603 253 555Z"/>
  </svg>`
}
