// Original lettering, with separate strokes for the navy bevel and the face.
function wordmark(id) {
  const glyphs=[
    ['translate(73 46) rotate(-4 90 90)', 'M9 25H164 M50 9V40 M125 9V40 M23 62L150 50 M29 81L37 93 M80 76L86 87 M144 74L132 89 M9 112H166 M88 99V172 M76 117Q56 144 14 160 M102 118Q124 147 161 157'],
    ['translate(266 29) rotate(4 90 90)', 'M10 33H69Q68 120 10 157 M10 65L70 138 M123 9L114 28 M95 109V31H160L155 87H133 M115 52L125 65 M95 110H176L169 164H141 M83 138H138'],
    ['translate(100 232) rotate(-4 90 90)', 'M16 39H82 M49 9V77 M9 78H89 M53 81V147 M58 112H84 M24 108L9 168 M22 132Q43 163 101 163H177 M107 23H166V76H110V132H171V112'],
    ['translate(299 218) rotate(4 90 90)','M5 29H75Q74 144 148 164L168 132 M149 50L95 84 M97 86L162 113'],
    ['translate(487 202) rotate(10)','M20 15L14 101 M12 138L12 147']
  ]
  const letters=(offset,width,color)=>`<g transform="translate(0 ${offset})" fill="none" stroke-width="${width}">
    ${glyphs.map(([t,d],i)=>`<path transform="${t}" d="${d}" stroke="${color||'url(#'+id+(i<2?'white':'gold')+')'}" />`).join('')}
  </g>`
  return `<svg viewBox="-24 -7 615 468" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="square" aria-hidden="true">
    <defs>
      <linearGradient id="${id}white" x1="0" y1="0" x2="0.15" y2="1">
        <stop offset=".54" stop-color="#fff"/><stop offset=".55" stop-color="#e1f9ff"/><stop offset="1" stop-color="#aeeaff"/>
      </linearGradient>
      <linearGradient id="${id}gold" x1="0" y1="0" x2=".12" y2="1">
        <stop stop-color="#fff991"/><stop offset=".5" stop-color="#ffe02f"/><stop offset=".51" stop-color="#ffca19"/><stop offset="1" stop-color="#ff9811"/>
      </linearGradient>
    </defs>
    <g transform="skewX(-7) translate(29 1)">
      <path d="M115 138 6 93Q9 131 42 146L16 141 Q21 173 58 184H39Q52 213 96 213M414 114 559 53 Q555 98 522 115L552 103 Q542 144 491 153L525 149Q501 184 427 184" fill="#fff" stroke="${ink}" stroke-width="12"/>
      <path d="M440 123 535 81 478 119 522 125 454 156 M93 139 31 113 82 154 41 157 102 185" fill="#aae1ff"/>
      <path d="M104 84 C39 63 64 15 108 46 C88 -7 167 -10 152 46 C190 11 214 52 180 77Z" fill="#ff3648" stroke="${ink}" stroke-width="11"/>
      <path fill="#ff4452" stroke="${ink}" stroke-width="10" d="M78 382 392 329 546 335 510 376 572 387 361 402 332 431 100 424 155 410 34 422Z"/>
      <path fill="${ink}" d="M71 83 386 34 456 56 477 265 409 337 118 357 81 229Z"/>
      ${letters(17,49,ink)}${letters(0,49,ink)}
      ${letters(9,27,'#26569a')+letters(3,25,ink)+letters(0,24)}
      <path d="M56 255 3 263 55 271 M52 285 -18 295 49 302 M46 313 8 320 43 329" fill="white"/>
    </g>
    <g fill="#ffdc29" stroke="${ink}" stroke-width="7">
      <path d="M49 5 55 26 76 37 55 44 44 64 37 43 16 32 38 25Z"/>
      <path d="M528 121 539 147 566 154 546 172 545 198 522 185 496 192 502 167 485 144 515 144Z"/>
    </g>
    <path d="${starPath}" transform="translate(346 209) scale(1.36)" fill="white"/>
    <path d="${starPath}" transform="translate(90 255)" fill="white"/>
  </svg>`
}

const paths={
  sound:'<path d="M4 13h5l8-7v20l-8-7H4z" fill="currentColor"/><path d="M22 11q5 5 0 10 M26 7q9 9 0 18"/>',
  mute:'<path d="M4 13h5l8-7v20l-8-7H4z" fill="currentColor"/><path d="m22 12 8 8m-8 0 8-8"/>',
  help:'<path d="M10 11a6 6 0 1 1 9 5q-3 1-3 4" stroke-width="4"/><circle cx="16" cy="26" r="2.4" fill="currentColor" stroke="none"/>',
  full:'<path d="M5 12V5h7m8 0h7v7m0 8v7h-7m-8 0H5v-7"/>',
  small:'<path d="M11 5v6H5m16-6v6h6M5 21h6v6m16-6h-6v6"/>',
  play:'<path d="M8 5Q8 2 11 4L28 14Q31 16 28 18L11 28Q8 30 8 27Z" fill="currentColor"/>',
  pause:'<path d="M11 7v18m10-18v18" stroke-width="6"/>',
  prev:'<path d="M20 7 10 16 20 25" stroke-width="5"/>',
  next:'<path d="M12 7 22 16 12 25" stroke-width="5"/>',
  close:'<path d="M8 8 24 24M24 8 8 24" stroke-width="4"/>',
  cup:'<g stroke-width="2"><path fill="#ffb320" d="M9 7H2Q2 18 12 18M23 7h7q0 11-10 11M13 17v9h6v-9"/><path fill="#ffdf39" d="M7 4q0 17 9 17t9-17ZM9 25h14v4H9z"/><path d="M11 8l1 5" stroke="white"/></g>',
  bolt:'<path d="M19 2 5 19H14L12 30 27 12H17Z" fill="#fff16e"/>'
}
function icon(key){
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" aria-hidden="true">${paths[key]}</svg>`
}
