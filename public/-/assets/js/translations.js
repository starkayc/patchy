export function translate(elementId, fallback = `_translate-${elementId}`) {
  const element = document.getElementById(`_translate-${elementId}`);

  if (element) {
    try {
      return JSON.parse(element.textContent).msg;
    } catch (_) {
      return fallback;
    }
  }
  return fallback;
}
