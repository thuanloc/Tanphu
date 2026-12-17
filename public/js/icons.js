/* Bộ icon phong cảnh Hồng Lĩnh: núi xanh, mặt trời vàng, sông, mây, hoa đào, viền vàng */
(function () {
  let n = 0;

  const scene = (id) => `
    <defs>
      <linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff7de"/><stop offset="1" stop-color="#ffd27a"/>
      </linearGradient>
      <radialGradient id="sun${id}" cx=".45" cy=".4" r=".6">
        <stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#ffb627"/><stop offset="1" stop-color="#f07b12"/>
      </radialGradient>
      <linearGradient id="ma${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8fd18a"/><stop offset="1" stop-color="#2f7d46"/>
      </linearGradient>
      <linearGradient id="mb${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2f9a5c"/><stop offset="1" stop-color="#0c4527"/>
      </linearGradient>
    </defs>
    <rect x="-10" y="-10" width="120" height="120" fill="url(#sky${id})"/>
    <circle cx="62" cy="30" r="13" fill="url(#sun${id})"/>
    <path d="M-10 62 L14 40 L28 50 L46 26 L62 46 L76 36 L110 60 V110 H-10Z" fill="url(#ma${id})"/>
    <path d="M30 41 L46 26 L52 34 L44 32Z M70 41 L76 36 L84 42Z" fill="#d9f2c9" opacity=".8"/>
    <path d="M-10 74 L18 56 L36 66 L54 50 L72 64 L88 55 L110 68 V110 H-10Z" fill="url(#mb${id})"/>
    <path d="M28 110 C40 92 60 88 52 76 C48 70 60 66 70 64 C62 72 72 78 66 88 C62 96 50 100 46 110Z" fill="#a8e2f7" opacity=".95"/>
    <path d="M4 44 q5 -6 11 -2 q4 -6 11 -1 q6 0 5 5 h-29z" fill="#fff" opacity=".92"/>
    <path d="M70 52 q4 -4 9 -1 q4 -4 9 0 q4 0 3 3 h-22z" fill="#fff" opacity=".85"/>
    <g transform="translate(84 82)">
      <circle r="4" cx="0" cy="-5" fill="#f7a1c4"/><circle r="4" cx="5" cy="-1" fill="#f48fb8"/>
      <circle r="4" cx="3" cy="5" fill="#f7a1c4"/><circle r="4" cx="-3" cy="5" fill="#f48fb8"/>
      <circle r="4" cx="-5" cy="-1" fill="#f7a1c4"/><circle r="2.2" fill="#ffd54a"/>
    </g>`;

  const gold = (id) => `
    <linearGradient id="g${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff1b8"/><stop offset=".35" stop-color="#e8bd57"/>
      <stop offset=".7" stop-color="#b8821f"/><stop offset="1" stop-color="#f3d27a"/>
    </linearGradient>`;

  const SHAPES = {
    heart: 'M50 90 C22 70 6 54 6 34 C6 18 17 8 31 8 C40 8 46 13 50 21 C54 13 60 8 69 8 C83 8 94 18 94 34 C94 54 78 70 50 90Z',
    bubble: 'M16 12 H84 Q94 12 94 22 V62 Q94 72 84 72 H42 L22 90 L26 72 H16 Q6 72 6 62 V22 Q6 12 16 12Z',
    bookmark: 'M16 6 H84 V94 L50 72 L16 94Z',
    share: 'M58 10 L96 44 L58 78 V60 C34 60 18 68 6 90 C10 60 28 38 58 32Z',
    house: 'M50 6 L96 44 H86 V94 H14 V44 H4Z',
    mail: 'M6 20 H94 V84 H6Z',
    person: 'M50 6 A20 20 0 1 1 49.9 6Z M12 96 C12 68 30 54 50 54 C70 54 88 68 88 96Z',
    friends:
      'M34 12 A16 16 0 1 1 33.9 12Z M4 94 C4 70 18 58 34 58 C50 58 64 70 64 94Z ' +
      'M68 8 A15 15 0 1 1 67.9 8Z M58 54 C62 52 64 51 68 51 C84 51 96 62 96 86 H70 C70 72 66 62 58 54Z',
  };

  const EXTRA = {
    bubble: (id) => `
      <circle cx="30" cy="40" r="8.5" fill="#fff" stroke="url(#g${id})" stroke-width="2.5"/>
      <circle cx="50" cy="40" r="8.5" fill="#fff" stroke="url(#g${id})" stroke-width="2.5"/>
      <circle cx="70" cy="40" r="8.5" fill="#fff" stroke="url(#g${id})" stroke-width="2.5"/>`,
    mail: (id) => `<path d="M6 20 L50 56 L94 20" fill="none" stroke="#3a2a10" stroke-width="6" stroke-linejoin="round"/>
      <path d="M6 20 L50 56 L94 20" fill="none" stroke="url(#g${id})" stroke-width="3.5" stroke-linejoin="round"/>`,
    house: (id) => `
      <g transform="translate(50 62)">
        <path d="M-16 -6 Q0 -16 16 -6 L12 -6 L12 4 L-12 4 L-12 -6Z" fill="#7a2416" stroke="url(#g${id})" stroke-width="1.5"/>
        <path d="M-20 -6 Q0 -20 20 -6" fill="none" stroke="url(#g${id})" stroke-width="2.5"/>
        <rect x="-4" y="-3" width="8" height="7" fill="#f9d36b"/>
      </g>`,
  };

  function icon(shape, cls = '') {
    const id = 'hl' + ++n;
    const P = SHAPES[shape];
    return `<svg class="hl-icon ${cls}" viewBox="-6 -6 112 112" aria-hidden="true">
      <defs><clipPath id="c${id}"><path d="${P}"/></clipPath>${gold(id)}</defs>
      <g clip-path="url(#c${id})">${scene(id)}<path class="tint" d="${P}"/></g>
      <path d="${P}" fill="none" stroke="#2a1d08" stroke-width="8" stroke-linejoin="round"/>
      <path d="${P}" fill="none" stroke="url(#g${id})" stroke-width="4.5" stroke-linejoin="round"/>
      ${EXTRA[shape] ? EXTRA[shape](id) : ''}
    </svg>`;
  }

  function disc() {
    const id = 'hl' + ++n;
    return `<svg class="hl-icon disc" viewBox="0 0 100 100" aria-hidden="true">
      <defs><clipPath id="c${id}"><circle cx="50" cy="50" r="24"/></clipPath>${gold(id)}</defs>
      <circle cx="50" cy="50" r="47" fill="#151515" stroke="url(#g${id})" stroke-width="3"/>
      <circle cx="50" cy="50" r="40" fill="none" stroke="#333" stroke-width="1.5"/>
      <circle cx="50" cy="50" r="33" fill="none" stroke="#2a2a2a" stroke-width="1.5"/>
      <g clip-path="url(#c${id})"><g transform="translate(26 26) scale(.48)">${scene(id)}</g></g>
      <circle cx="50" cy="50" r="24" fill="none" stroke="url(#g${id})" stroke-width="2"/>
      <circle cx="50" cy="50" r="5" fill="#c62828" stroke="#fff" stroke-width="1.5"/>
    </svg>`;
  }

  function plusButton() {
    const id = 'hl' + ++n;
    const P = 'M18 6 H122 Q134 6 134 18 V72 Q134 84 122 84 H18 Q6 84 6 72 V18 Q6 6 18 6Z';
    return `<svg class="hl-icon plus" viewBox="0 0 140 90" aria-hidden="true">
      <defs><clipPath id="c${id}"><path d="${P}"/></clipPath>${gold(id)}</defs>
      <g clip-path="url(#c${id})">
        <rect width="140" height="90" fill="#fffaf0"/>
        <g transform="translate(0 18) scale(1.4 .75)">${scene(id)}</g>
        <rect width="140" height="44" fill="#fffaf0" opacity=".85"/>
      </g>
      <path d="${P}" fill="none" stroke="#2a1d08" stroke-width="8"/>
      <path d="${P}" fill="none" stroke="url(#g${id})" stroke-width="5"/>
      <path d="M70 18 V58 M50 38 H90" stroke="#1e5e36" stroke-width="9" stroke-linecap="round"/>
    </svg>`;
  }

  function logo() {
    const id = 'hl' + ++n;
    return `<svg class="logo-mark" viewBox="0 0 220 70" aria-hidden="true">
      <defs>${gold(id)}
        <radialGradient id="ls${id}" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#fff3b0"/><stop offset=".6" stop-color="#ffb627"/><stop offset="1" stop-color="#f07b12"/></radialGradient>
        <linearGradient id="la${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb873"/><stop offset="1" stop-color="#1d5e36"/></linearGradient>
        <linearGradient id="lb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a8a52"/><stop offset="1" stop-color="#0b3a20"/></linearGradient>
      </defs>
      <circle cx="132" cy="22" r="15" fill="url(#ls${id})"/>
      <path d="M40 58 L70 38 L84 44 L108 18 L124 34 L140 26 L180 58Z" fill="url(#la${id})" stroke="url(#g${id})" stroke-width="1.5"/>
      <path d="M100 26 L108 18 L114 25 L106 24Z M136 30 L140 26 L146 31Z" fill="#e8f7d8"/>
      <path d="M30 62 L62 48 L82 56 L104 40 L128 52 L150 44 L190 62Z" fill="url(#lb${id})" stroke="url(#g${id})" stroke-width="1.5"/>
      <path d="M96 62 C104 54 116 54 112 48 C120 50 124 56 118 62Z" fill="#a8e2f7"/>
      <path d="M14 56 q8 -8 16 -3 q6 -7 14 -1 q8 0 7 6 h-37z" fill="#fff" opacity=".95"/>
      <path d="M176 54 q6 -6 13 -2 q5 -6 12 -1 q7 0 6 5 h-31z" fill="#fff" opacity=".95"/>
    </svg>`;
  }

  function ornament(flip) {
    const id = 'hl' + ++n;
    return `<svg class="ornament${flip ? ' flip' : ''}" viewBox="0 0 90 16" aria-hidden="true">
      <defs>${gold(id)}</defs>
      <path d="M2 8 H58" stroke="url(#g${id})" stroke-width="1.6"/>
      <path d="M58 8 C64 2 74 2 76 8 C78 13 70 14 68 10 C67 7 71 6 72 8" fill="none" stroke="url(#g${id})" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M76 8 H88" stroke="url(#g${id})" stroke-width="1.6"/>
    </svg>`;
  }

  window.HLIcons = { icon, disc, plusButton, logo, ornament };
})();
