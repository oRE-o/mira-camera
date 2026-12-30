const paths = {
  lashes: '<path d="M3 15q9-9 18 0M5 13l-2-3m6 1L8 7m4 3V5m3 6 1-4m3 6 2-3M8 16q4 4 8 0"/>',
  lipTint: '<path d="M2 12c5-2 6-7 10-4 4-3 5 2 10 4-4 9-16 9-20 0Zm0 0q4 2 10 0 6 2 10 0"/>',
  bloom: '<circle cx="12" cy="12" r="3.5"/><path d="M8 3.5Q13 1 17 4m4 5q2 5-1.5 9M16 21q-5 2-9-1.5M3 15Q1 10 4.5 6M18 1v5m-2.5-2.5h5"/>',
  grain: '<g fill="currentColor" stroke="none"><circle cx="5" cy="6" r="1.5"/><circle cx="12" cy="5" r="2"/><circle cx="19" cy="6" r="1.7"/><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.2"/><circle cx="5" cy="18" r="1.1"/><circle cx="12" cy="19" r="1.1"/><circle cx="19" cy="18" r="1.1"/></g>',
  iris: '<circle cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="4.4"/><path d="M12 3v2m0 14v2m-9-9h2m14 0h2m-3-6-1.5 1.5M7.5 16.5 6 18M6 6l1.5 1.5m9 9L18 18"/><circle cx="10.4" cy="10.3" r="1" fill="currentColor"/>',
  magnify: '<circle cx="10" cy="10" r="6.7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  fit: '<path d="M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3"/>',
  pin: '<path d="m10 3 11 11-3.7.2-4.8 4.9-1.8-4.5-1.3-1.3-4.5-1.8 4.9-4.8L10 3ZM3 21l6.5-6.5"/>',
  area: '<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3"/><ellipse cx="12" cy="12" rx="6" ry="4.5" stroke-dasharray="2 3"/>',
  mesh: '<path d="M4 3Q8 12 4 21Q12 18 20 21Q16 12 20 3Q12 6 4 3ZM12 5V19M6 12H18"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
  copyColor:
    '<rect x="8" y="8" width="12" height="13" rx="3"/><path d="M15 5v-.5A2.5 2.5 0 0 0 12.5 2H6a3 3 0 0 0-3 3v8a3 3 0 0 0 2 2.8M12 14h4m-2-2v4"/>',
  pasteColor:
    '<rect x="8" y="2" width="8" height="5" rx="2"/><path d="M8 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M9 14l2 2 4-5"/>',
  shield: '<path d="M12 2 3.5 5.8V11q.1 7 8.5 11 8.4-4 8.5-11V5.8Z"/><path d="m8 11.5 3 3 5-5"/>',
  mask: '<path d="M5 8.4 12 6l7 2.4v8Q12 22 5 16.4Z"/><path d="M5 9C0 5 0 15 5 15M19 9c5-4 5 6 0 6M8 11h8m-7 3h6"/>',
  size: '<path d="M3 9V3h6m6 18h6v-6M3 3l6 6m6 6 6 6m-6-18h6v6M9 21H3v-6m0 6 6-6m6-6 6-6"/>',
  wand: '<path d="m3 17.5 11-11 3.5 3.5-11 11a1 1 0 0 1-1.5 0l-2-2a1 1 0 0 1 0-1.5ZM11 10l3 3M7 3v4M5 5h4M19 2v4m-2-2h4m-2 10v6m-3-3h6"/>',
  moon: '<path d="M21.5 13.7A9.6 9.6 0 0 1 10.3 2.5a9.6 9.6 0 1 0 11.2 11.2Z"/><path d="M17 3v6m-3-3h6"/>',
  system: '<circle cx="12" cy="12" r="9"/><path fill="currentColor" d="M12 3a9 9 0 0 1 0 18Z"/>',
  back: '<path d="m15.5 4-8 8 8 8"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></g>',
  settings:
    '<path d="m9.4 4 .7-2h3.8l.7 2 2 .9 2-.8 2.4 2.8-1 2 .7 2.1 1.5 1v3l-2.4.8-.9 1.5.1 2.5-2.7 1.6-2.1-1.3H10l-2 1.3-2.8-1.6.2-2.5-1.3-1.7-2.1-.5V12l1.7-1 .6-2.2-1-1.8 2.3-2.9 2 .8z"/><circle cx="12" cy="12" r="3.7"/>',
  globe:
    '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9.5"/><path d="M2.5 12h19"/>',
  home: '<path d="M3 10q0-1.6 1.2-2.5l6-4.4q1.8-1.3 3.6 0l6 4.4Q21 8.4 21 10v8q0 3-3 3H6q-3 0-3-3Z"/><path d="M9 17h6"/>',
  gallery:
    '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="8.5" cy="8.5" r="1.65"/><path d="m3 15 2-2q1.3-1.3 2.9 0l3.6 3.1m-2-1.8 5-4.5q1.4-1.2 2.8 0l3.7 3.4"/>',
  user: '<circle cx="12" cy="8" r="4.5"/><path d="M3.5 21a8.55 7 0 0 1 17 0Z"/>',
  group:
    '<circle cx="9" cy="8" r="4"/><path d="M2 20q.6-6 7-6t7 6zM15 4a4 4 0 0 1 0 8M17 14q4.5.6 5 6h-3"/>',
  face: '<path d="M4.5 11.5V9A7.3 7.3 0 0 1 12 2c4.1 0 7.5 2.8 7.5 7v2.5c0 4.7-4.6 10-7.5 10s-7.5-5.3-7.5-10Z"/><path d="M8.8 11v1m6.4-1v1M10 16q2 1.6 4 0M2 3v3m-1.5-1.5h3M20 16v5m-2.5-2.5h5"/>',
  eyes: '<path d="M2 12q9-12 20 0-10 11-20 0ZM5 8 3.5 6M10 6.5 9.5 4M16 7l1-2.5M20 9l1.5-2"/><circle cx="12" cy="11.8" r="3.6"/>',
  jaw: '<path d="M4 4v6q0 7 8 11 8-4 8-11V4M9 15q3 1 6 0M1 14l1 5 4-1m17-4-1 5-4-1"/>',
  nose: '<path d="M10 3c0 7-6 9-6 13q0 3 4 3m6-15c0 8 6 8 6 12q0 3-4 3M8 17q4 4 8 0"/>',
  lips: '<path d="M2 12c3-1 5-6 8-5q2 1.5 4 0c3-1 5 4 8 5-5 9-15 9-20 0Zm0 0q4.5 1 10 0 5 1 10 0"/>',
  shoulders: '<path d="M9 3v5q-1 2-5 3T1.5 18m13.5-15v5q1 2 5 3t2 7M7 13l4 2m6-2-4 2M1 7l4-3M23 7l-4-3"/>',
  chest: '<path d="M5 3c0 4-3 7-3 10 0 6 9 6 10 2 2 4 10 4 10-2 0-3-3-6-3-10M6 18v3m12-3v3M8 6l4 2 4-2"/>',
  waist:
    '<path d="M6 2c4 8-1 12-2 19m14-19c-4 8 1 12 2 19M1 10h5L3 7m3 3-3 3m20-3h-5l3-3m-3 3 3 3M12 15v1"/>',
  hips: '<path d="M7 2C7 9 1 10 4 22M17 2c0 7 6 8 3 20M6 7q6 4 12 0M4 13l8 5 8-5m-8 5v4"/>',
  arms: '<path d="M14 3q-5-1-6 4L4 18l3 3 6-11m0 3 4 7M20 3q-6 3-4 9M3 6l2 2-3 2"/>',
  thighs:
    '<path d="M5 3q-2 4 2 18m12-18q2 4-2 18M5 5l7 3 7-3M12 8l-2 13m2-13 2 13M1 10l2 2-2 2m22-4-2 2 2 2"/>',
  calves:
    '<path d="M9 2Q5 9 9 16l-3 4q-1 2 1 2h6l1-5c0-5 4-9 1-15M2 9h3L3 7m2 2-2 2m19-2h-3l2-2m-2 2 2 2"/>',
  free: '<path d="M9 3q10 0 10 9v4a4 4 0 1 1-8 0q0-4 4-4t5-5M6 15a6 6 0 1 1 5-10M3 10l4 4m-5 0 4-4"/>',
  soft: '<path d="M20 12a8.5 8.5 0 1 1-9-9M4 14q4-5 8-2t8-1M17 2q1 5 5 5-4 0-5 5-1-5-5-5 4 0 5-5Z"/>',
  glow: '<path d="M12 2Q5 10 5 14a7 7 0 0 0 14 0Q19 10 12 2ZM8.5 14q0 3 3 3M18 4h4m-2-2v4"/>',
  blush:
    '<path d="M3 11a9 7 0 1 0 18 0M3 11A9 8 0 0 1 21 11Z"/><ellipse cx="12" cy="15" rx="6.8" ry="4.5"/><path d="m8 8 2-2m1 2 2-2"/>',
  glitter:
    '<path d="M2 8q7 7 15 0M5 10l-2 3m6-2v3m5-4 2 2M17.5 13q.5 4 4.5 4-4 0-4.5 4.5Q17 17 13 17q4 0 4.5-4ZM20 2v5m-2.5-2.5h5"/>',
  a1: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18" fill="currentColor"/>',
  a2: '<path d="M12 2C5 11 4 12 4 15a8 7 0 0 0 16 0c0-3-1-4-8-13ZM4 15q5-4 8-1t8 1"/>',
  a3: '<path d="M9 4a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0V4ZM12 9v9M18 5h3m-3 4h2"/><circle cx="12" cy="17" r="1.3"/>',
  a4: '<circle cx="12" cy="12" r="9"/><path d="m12 12-8-4m8 4 8-4m-8 4v9"/><circle cx="12" cy="12" r="4"/>',
  a5: '<path d="M3 4v16m4-16v16m4-16v16m4-16v16m4-16v16" stroke-width="2.8" stroke-dasharray="1 3"/><path d="M3 4v16m4-16v16m4-16v8" stroke-width="2.8"/>',
  eyeSize: '<path d="M2 12Q12 1 22 12 12 23 2 12ZM4 7V3h4m8 0h4v4M4 17v4h4m8 0h4v-4"/><circle cx="12" cy="12" r="3.3"/>',
  eyeWidth: '<path d="M3 9Q12 0 21 9 12 18 3 9ZM3 19H21M6 16l-3 3 3 3m12-6 3 3-3 3"/><circle cx="12" cy="9" r="2.8"/>',
  eyeOpen: '<path d="M2 12Q12 2 22 12 12 22 2 12ZM9 5l3-3 3 3M9 19l3 3 3-3"/><circle cx="12" cy="12" r="2.7"/>',
  tip: '<path d="M10 3q0 8-5 12-2 4 3 4m6-16q0 8 5 12 2 4-3 4M9 16l3-3 3 3m-3-3v8"/>',
  tilt: '<path d="M2.5 14Q11 4 21 8Q13 21 2.5 14ZM17.5 4H22v4.5"/><path d="M9 9q-1 6 4 5t1-6"/>',
  spacing: '<ellipse cx="5.5" cy="15" rx="4" ry="3.5"/><ellipse cx="18.5" cy="15" rx="4" ry="3.5"/><path d="M6 5h12M9 2 6 5l3 3m6-6 3 3-3 3"/>',
  lift: '<path d="M7 8 12 3l5 5M7 16l5 5 5-5M4 12h16"/>',
  cheek: '<path d="M5 4v7q0 7 7 10 7-3 7-10V4M1 10l4 3 4-3M15 10l4 3 4-3"/>',
  chin: '<path d="M4 4q0 12 8 14 8-2 8-14M7 21h10"/>',
  bridge: '<path d="M10 3Q10 12 6 16q-1 3 3 3m5-16q0 9 4 13 1 3-3 3M3 8h4L5 6m2 2-2 2m16-2h-4l2-2m-2 2 2 2"/>',
  smile: '<path d="M3 11q9 13 18 0M2 13V8h5m10 0h5v5"/>',
  upperLip: '<path d="M2 13q5-8 10-5 5-3 10 5-10 4-20 0Z"/><path d="M5 16q7 6 14 0" opacity=".45"/>',
  lowerLip: '<path d="M2 12q10 3 20 0-10 13-20 0Z"/><path d="M3 10q5-7 9-4 4-3 9 4" opacity=".45"/>',
  slope: '<path d="M9 5v4L2 14v5M15 5v4l7 5v5M2 9h3M19 9h3"/>',
  curve: '<path d="M6 3q6 9 0 18M18 3q-6 9 0 18M1 12h5L4 10m2 2-2 2m19-2h-5l2-2m-2 2 2 2"/>',
  taper: '<path d="M6 3q0 8 3 18m9-18q0 8-3 18M1 16h5l-2-2m2 2-2 2m19-2h-5l2-2m-2 2 2 2"/>',
  width: '<path d="M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5"/>',
  height: '<path d="M12 3v18m-5-5 5 5 5-5M7 8l5-5 5 5"/>',
  radius: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="2 3"/><circle cx="12" cy="12" r="3.8"/>',

  layers: '<path d="M12 2 1.5 8 12 14 22.5 8 12 2ZM2 12l10 6 10-6M2 16l10 6 10-6"/>',
  share:
    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-3m-6 7 6 3"/>',
  link: '<path d="m10 14 4-4m-6 1-3 3a4 4 0 0 0 6 6l3-3m-4-10 3-3a4 4 0 0 1 6 6l-3 3"/>',
  target:
    '<circle cx="12" cy="12" r="8"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1"/>',
  trash: '<path d="M3 6h18M9 3h6M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',

  camera:
    '<path d="M4 6.8h3l2-3h6l2 3h3a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
  edit: '<path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M10 11l8-8q1-1 3 1t0 3l-8 8-5 1Z"/>',
  lab: '<path d="M9 3h6m-5 0v6l-7 10q-1 2 2 2h14q3 0 2-2L14 9V3M7 14q3-2 6 0t5 0M19 4v4m-2-2h4"/>',
  book: '<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
  filters:
    '<circle cx="12" cy="8" r="6"/><circle cx="7.5" cy="15.5" r="6"/><circle cx="16.5" cy="15.5" r="6"/>',
  beauty:
    '<path d="M16 3a9 9 0 0 0-13 8c0 5 4 11 9 11s9-6 9-11M7.5 11v1m8-1v1M10 16q2 2 4 0M20 1q0 4 4 4-4 0-4 4 0-4-4-4 4 0 4-4"/>',
  body: '<path d="M6 2q4 8 0 13-2 3-1 7M18 2q-4 8 0 13 2 3 1 7M2 10h7L6 7m3 3-3 3m16-3h-7l3-3m-3 3 3 3M12 16v.3"/>',
  stars: '<path d="M10 3q1.5 8 9 9-7.5 1-9 9-1-8-9-9 8-1 9-9ZM19 1v6m-3-3h6m-3 13v5m-2.5-2.5h5"/>',
  adjust:
    '<path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9"/><circle cx="8.5" cy="6" r="2.4"/><circle cx="15.5" cy="12" r="2.4"/><circle cx="9.5" cy="18" r="2.4"/>',
  undo: '<path d="M4 10h10c9 0 9 10 1 10M9 5l-5 5 5 5"/>',
  redo: '<path d="M20 10H10c-9 0-9 10-1 10M15 5l5 5-5 5"/>',
  reset: '<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>',
  compare:
    '<path d="M12 2v20M9 5H5q-2 0-2 2v10q0 2 2 2h4M15 5h4q2 0 2 2v10q0 2-2 2h-4"/><path d="M15 8h3v8h-3Z" fill="currentColor" stroke="none"/>',
  heart:
    '<path d="M20.5 5.8a5.5 5.5 0 0 0-8.5.8 5.5 5.5 0 0 0-8.5-.8C-2 12 9 19 12 21c3-2 14-9 8.5-15.2Z"/>',
  photo:
    '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m4 18 4-4 3 3 5-6 5 5"/>',
  grid: '<path d="M8 3v18M16 3v18M3 8h18M3 16h18"/>',
  flip: '<path d="M3 10a9 9 0 0 1 17-2m1-5v6h-6m6 5a9 9 0 0 1-17 2m-1 5v-6h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m5 5 14 14M5 19 19 5"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 4v4l3 1"/>',
  mirror: '<path d="M12 3v18M8 5 2 19h6V5Zm8 0 6 14h-6V5Z"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  full: '<path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/>',
  sun: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
  bubbles: '<circle cx="9" cy="15" r="6"/><circle cx="17" cy="7" r="4"/><path d="M6 15q0-2 2-2"/>',
  vignette: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/>',
  none: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
};
export const icon = (name) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  "</svg>";
