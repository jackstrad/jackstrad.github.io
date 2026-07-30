function finiteOr(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function calculateSwipeGeometry({ controlWidth, inset, thumbSize, value }) {
  const safeWidth = Math.max(0, finiteOr(controlWidth));
  const safeInset = Math.max(0, finiteOr(inset));
  const safeThumbSize = Math.max(0, finiteOr(thumbSize));
  const safeValue = Math.max(0, Math.min(100, finiteOr(value)));
  const travel = Math.max(0, safeWidth - (safeInset * 2) - safeThumbSize);

  return {
    value: safeValue,
    progress: `${safeValue}%`,
    thumbX: travel * (safeValue / 100),
  };
}
