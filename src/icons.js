const Icon=(()=>{
  const d={
    board:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm3 4h3v4H8zM15 8h2m-2 4h2m-9 4h9',
    folder:'M3 16V6a2 2 0 0 1 2-2h5l2.4 3H19a2 2 0 0 1 2 2v1M3 19l2-8h17l-2 8H3Z',
    out:'M12 3v12m-5-5 5 5 5-5M4 15v3q0 2 2 2h12q2 0 2-2v-3',
    down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3q-1 .5-1 1.5M12 16.8v.2',
    spark:'M4 15h5l5-6h6M4 8h5m6 8h5M4 13a2 2 0 1 0 0 4 2 2 0 1 0 0-4M20 7a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
    layers:'m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
    layout:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M15 4v16',
    settings:'M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    x:'m6 6 12 12M6 18 18 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14',
    fit:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',tick:'m5 12 4 4L19 6',
    link:'M9 15l6-6m-4-2 2-2a4.2 4.2 0 1 1 6 6l-2 2m-4 4-2 2a4.2 4.2 0 0 1-6-6l2-2',
    swap:'M3 8h17l-4-4M21 16H4l4 4',file:'M5 3h10l4 4v14H5V3m9 0v5h5M8 12h8m-8 4h6',
    print:'M7 8V3h10v5M6 17H3V8h18v9h-3M7 14h10v7H7zM17 11h1',
    aim:'M12 3v4m0 10v4M3 12h4m10 0h4M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
    warn:'M11 4a1.2 1.2 0 0 1 2 0l9 16H2zM12 10v4m0 3v.1',
    pass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
    cut:'M3 12h4m10 0h4M9 9l6 6m0-6-6 6',wire:'M5 16Q12 0 19 16M3 16a2 2 0 1 1 4 0 2 2 0 1 1-4 0M17 16a2 2 0 1 1 4 0 2 2 0 1 1-4 0'
  };
  const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d[k]+'"/></svg>';
  document.querySelectorAll('[data-ico]').forEach(i=>i.outerHTML=icon(i.dataset.ico));
  return icon;
})();
