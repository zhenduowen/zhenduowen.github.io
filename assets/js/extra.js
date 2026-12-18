---
---

/* An Easter egg for casual browsing. The static page is still public. */
(() => {
  const subtitle = document.querySelector('#sidebar .site-subtitle');
  if (!subtitle) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = subtitle.textContent;
  subtitle.replaceChildren(button);

  let taps = 0;
  let started = 0;
  button.addEventListener('click', () => {
    const now = performance.now();
    if (!taps || now - started > 4000) {
      taps = 0;
      started = now;
    }
    if (++taps === 5) {
      taps = 0;
      sessionStorage.setItem('reveal-extra', 'once');
      location.assign({{ '/extras/' | relative_url | jsonify }});
    }
  });
})();
