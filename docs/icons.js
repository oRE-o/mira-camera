const paths = {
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
  '<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  "</svg>";
