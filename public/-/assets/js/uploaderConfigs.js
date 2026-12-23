import { copyWithLabel } from "./clipboard.js";
import { translate } from "./translations.js";

for (const button of document.querySelectorAll("[data-copy-value]")) {
  button.addEventListener("click", () => {
    const value = button.getAttribute("data-copy-value") || "";
    copyWithLabel(button, value, translate("js_copied", "Copied!"), 1500);
  });
}
