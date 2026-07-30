function escapeText(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function renderSyntheticContextMarkup(context = {}) {
  const name = escapeText(context.syntheticDisplayName);
  return `<p class="synthetic-context" dir="auto">${name}</p>`;
}
