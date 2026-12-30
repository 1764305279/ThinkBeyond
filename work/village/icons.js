// Original enamel badges. Paths use the same 64 unit viewBox as the buttons.
const badgeArt={
 coin:'<circle cx="32" cy="34" r="27" fill="#ed8313"/><circle cx="32" cy="30" r="26" fill="#ffdf40"/><circle cx="32" cy="30" r="20" fill="#ffb512" stroke="#ed8915"/><path fill="#994712" d="M32 18 44 30 32 42 20 30Z"/><path stroke="#fff980" d="M13 21Q18 11 31 9M46 46l4-4"/>',
 rice:'<path fill="#c68337" d="m36 35 7-32 5 1-8 32zm6 1L57 7l4 3-15 28z"/><path fill="#fffce2" d="M8 36Q4 25 13 23q-1-7 8-7 6-11 15-4 10-1 11 9 11-1 9 15Z"/><path fill="#73ddff" d="M6 32h52Q55 51 41 54v4H23v-4Q9 51 6 32Z"/><path fill="#3284e0" stroke="none" d="M10 36Q15 51 25 52v4h14v-5q8-2 12-8-22 8-41-7"/><path d="M10 34h43M15 39l16 1" stroke="#fff"/>',
 trophy:'<path fill="#ffbd10" d="M19 15H4q1 21 20 21l-1-6q-11-1-12-9h8zm26 0h15q-1 21-20 21l1-6q11-1 12-9h-8z"/><path fill="#ffcd24" d="M14 8h36Q49 35 36 39v8l9 4v6H19v-6l9-4v-8Q15 35 14 8Z"/><path stroke="#fff98c" d="M21 14q1 12 5 15"/><path d="M19 53h26" stroke="#bd4b16"/>',
 star:'<path fill="#ffbe00" d="m32 3 9 18 20 3-15 14 4 21-18-10-18 10 4-21L3 24l20-3Z"/><path d="m32 11-6 13-13 2" stroke="#fff983"/>',
 sword:'<g transform="rotate(-43 32 32)"><path fill="#ef8c25" d="M28 39h8v23h-8z"/><path fill="#fcfffe" d="m32-4 8 12v33H24V8Z"/><path fill="#9bd4f9" stroke="none" d="M32 3v36h6V9Z"/><path fill="#ffd42a" d="M17 39h30v6H17z"/></g><g transform="rotate(43 32 32)"><path fill="#ef8c25" d="M28 39h8v23h-8z"/><path fill="#fff" d="m32-4 8 12v33H24V8Z"/><path fill="#84c9fc" stroke="none" d="M32 3v36h6V9Z"/><path fill="#ffbc12" d="M17 39h30v6H17z"/><circle cx="32" cy="42" r="5" fill="#ff5832"/></g>',
 shield:'<path fill="#fff0b7" d="M32 2Q22 9 6 10q0 40 26 51 26-11 26-51Q42 9 32 2Z"/><path fill="#2187e4" d="M32 10Q23 16 13 16q1 26 19 37 18-11 19-37-10 0-19-6Z"/><path fill="#55d4ff" stroke="none" d="M32 13Q23 18 15 18q2 23 17 32Z"/><path fill="#ffdc32" d="m32 18 4 8 9 1-6 7 1 9-8-5-8 5 1-9-6-7 9-1Z"/>',
 build:'<g transform="rotate(38 32 32)"><rect x="26" y="19" width="12" height="44" rx="4" fill="#ee8937"/><rect x="8" y="7" width="48" height="24" rx="4" fill="#faaf54"/><path fill="#91b4cd" d="M13 6h7v26h-7zm31 0h7v26h-7z"/><path stroke="#fff5a8" d="M25 13h12"/></g>',
 quest:'<path fill="#9c552c" d="M8 14q-1-8 7-8h34q8 0 8 8v41H8Z"/><path fill="#ffefa6" d="M13 13q0-7 6-7h31q-6 3-4 13l5 37H14Z"/><path fill="#ffbd56" d="M4 48h39q2 8 10 8H13q-9 0-9-8Z"/><path stroke="#3b8b42" stroke-width="7" fill="none" d="m22 29 7 7 13-16"/>',
 book:'<path fill="#ffd781" d="m6 11 41-6 10 44-43 9z"/><path fill="#fd5842" d="M6 10 46 4l8 40-40 9z"/><path fill="#8e3826" d="m6 10 7-1 8 41-7 3z"/><path stroke="#ffeb96" d="m25 21 14-3m-13 11 10-2"/>',
 plus:'<path fill="#fff" d="M24 7h16v17h17v16H40v17H24V40H7V24h17Z"/>',
 sound:'<path fill="#fff" d="M4 22h12L33 8v48L16 42H4Z"/><path fill="none" stroke="#fff" stroke-width="6" d="M43 21q9 11 0 22m7-32q19 20 0 42"/>',
 mute:'<path fill="#fff" d="M4 22h12L33 8v48L16 42H4Z"/><path stroke="#fff" stroke-width="6" d="m42 24 16 16m-16 0 16-16"/>',
 pause:'<path fill="#fff" d="M10 9h16v46H10zm28 0h16v46H38z"/>',
 hot:'<path fill="#ff441e" d="M6 52q25 2 30-30 24-7 19 9Q49 62 6 52Z"/><path fill="#97da28" d="M35 25q2-9 10-9l-7-9 6-3 8 12q10 3 7 16l-10-7-9 5 2-7Z"/><path stroke="#ffbe44" d="m44 33-7 9"/>',
 close:'<path stroke="white" stroke-width="10" d="m15 15 34 34m0-34L15 49"/>'
}
const icon=name=>'<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="#572b18" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">'+badgeArt[name]+'</svg>'
const pic=src=>'<img draggable="false" alt="" src="'+src+'">'
