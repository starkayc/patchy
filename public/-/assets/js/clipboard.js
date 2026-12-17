const resetTimers = new WeakMap();

export function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => legacyCopyText(text),
    );
  }
  return Promise.resolve(legacyCopyText(text));
}

export function copyWithLabel(button, text, message, delayMs = 1500) {
  const original = button.dataset.label || button.textContent;
  button.dataset.label = original;
  const pending = resetTimers.get(button);
  if (pending) {
    clearTimeout(pending);
  }
  return copyText(text).then((copied) => {
    if (!copied) {
      button.textContent = original;
      return;
    }
    button.textContent = message;
    resetTimers.set(
      button,
      setTimeout(() => {
        button.textContent = original;
        resetTimers.delete(button);
      }, delayMs),
    );
  });
}

function legacyCopyText(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "-1000px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  let copied = false;
  try {
    textarea.select();
    copied = document.execCommand("copy");
  } catch (_) {
    copied = false;
  }
  textarea.remove();
  return copied;
}
