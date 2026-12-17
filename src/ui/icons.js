const glyphs={
  recording:'<path d="M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-10v6"/>',
  add:'<path d="M12 4v16M4 12h16"/>',
  train:'<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M12 3v8M9 15h.1m5.9 0h.1M8 18l-3 3m11-3 3 3"/>',
  shelf:'<path d="M4 4v16M8 4v16M12 6v14M15 4l5 15"/>',
  search:'<circle cx="10.5" cy="10.5" r="7.2"/><path d="M16 16l5 5"/>',
  bookmark:'<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.8L5 21V4a1 1 0 0 1 1-1Z"/>',
  edit:'<path d="M14 5l4 4m-2-6 4 4L8 19l-5 1 1-5Z"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/>',
  heart:'<path d="M12 20.7c-2-2-9.5-7.4-9.5-12A5.3 5.3 0 0 1 12 5.4a5.3 5.3 0 0 1 9.5 3.3c0 4.6-7.5 10-9.5 12Z"/>',
  right:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  undo:'<path d="M9 5l-6 6 6 6m-6-6h12q6 0 6 7"/>',
  magic:'<path d="M10 3c.8 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v6m-3-3h6m-3 11v4m-2-2h4"/>',
  upload:'<path d="M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/>',
  play:'<path d="M6 4.9a1.6 1.6 0 0 1 2.5-1.4l11.1 7.1a1.6 1.6 0 0 1 0 2.8L8.5 20.5A1.6 1.6 0 0 1 6 19.1Z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" stroke="none"/>',
  prev:'<path d="M5 5v14" stroke-width="2.4"/><path d="M19 5.3v13.4c0 1-1 1.3-1.8.8l-10-6.6a1.1 1.1 0 0 1 0-1.8l10-6.6c.8-.5 1.8-.2 1.8.8" stroke="none" fill="currentColor"/>',
  next:'<path d="M19 5v14" stroke-width="2.4"/><path d="M5 5.3v13.4c0 1 1 1.3 1.8.8l10-6.6a1.1 1.1 0 0 0 0-1.8l-10-6.6C6 4 5 4.3 5 5.3" stroke="none" fill="currentColor"/>',
  clock:'<circle cx="12" cy="12" r="8.7"/><path d="M12 6.8v5.6l3.5 2.1"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a1.6 1.6 0 0 0 1.6 1.6h12.8A1.6 1.6 0 0 0 20 19v-4"/>',
  expand:'<path d="M3 9V4h5M16 4h5v5m0 6v5h-5M8 20H3v-5"/>',
  contract:'<path d="M8 4v5H3m18 0h-5V4m0 16v-5h5M3 15h5v5"/>',
  mail:'<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3 6.5 9 7 9-7"/>',
  shuffle:'<path d="M3 6h2.5C11 6 13 18 18 18h3m-3-3 3 3-3 3M3 18h2.5c2 0 3.4-1.5 4.7-3.6M14 9c1.5-2.1 2.1-3 4-3h3m-3-3 3 3-3 3"/>',
  reset:'<path d="M4 4v5h5M4.4 8.5a8.5 8.5 0 1 1-.2 6.3"/>',
  rain:'<path d="M5.6 14a4.2 4.2 0 0 1-.4-8.1 6 6 0 0 1 11.1.6A4 4 0 1 1 19 14M10 12l-1.5 4.2m6-4.2L13 16.2m-5 2.6-1 2.4m5-2.4-1 2.4m5-2.4-1 2.4"/>',
  wind:'<path d="M2 8h9a3 3 0 1 0-3-3M2 12h17a2.8 2.8 0 1 0-2.8-2.8M4 16h8a2.8 2.8 0 1 1-2.8 2.8"/>',
  tide:'<path d="M2 6q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 18q2.5-3 5 0t5 0 5 0 5 0"/>',
  melody:'<path d="M9 17.5V5l11-2v12.5M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  volume:'<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3zm13 1 5 5m-5 0 5-5"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  radio:'<circle cx="12" cy="12" r="2.5"/><path d="M7 7a7 7 0 0 0 0 10m10 0a7 7 0 0 0 0-10M4 4a11 11 0 0 0 0 16m16 0a11 11 0 0 0 0-16"/>'
};
function icon(node,key){
  node.dataset.icon=key;
  node.setAttribute('aria-hidden','true');
  node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.75">'+glyphs[key]+'</svg>';
}
