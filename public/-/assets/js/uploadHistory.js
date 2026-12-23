import { copyWithLabel } from "./clipboard.js";
import { deleteUpload } from "./deleteUpload.js";
import UploadHistory from "./history.js";
import { translate } from "./translations.js";

const container = document.getElementById("file-history");
const { thumbnailsEnabled } = JSON.parse(
  document.getElementById("patchy-config").textContent,
);
const history = new UploadHistory();
const now = Date.now() / 1000;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function externalLink(className, href, text) {
  const link = element("a", className, text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

function actionButton(className, label, filename) {
  const button = element("button", `button ${className}`, label);
  button.type = "button";
  button.setAttribute("aria-label", `${label}: ${filename}`);
  return button;
}

function parseEntry(raw) {
  try {
    const entry = JSON.parse(raw);
    if (entry?.link && !(entry.expiresAt && entry.expiresAt < now)) return entry;
  } catch (_) {}
  history.removeEntry(raw);
  return null;
}

function renderPreview(entry) {
  const label = (entry.ext || "").replace(/^\./, "").slice(0, 5) || "?";
  const preview = element("div", "file-preview", label);
  preview.setAttribute("aria-hidden", "true");
  if (thumbnailsEnabled && entry.thumbnailLink) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    img.onerror = () => img.remove();
    img.src = entry.thumbnailLink;
    preview.append(img);
  }
  return preview;
}

function renderDates({ uploadedAt, expiresAt }) {
  const dates = element("div", "file-dates");
  for (const [key, seconds] of [
    ["js_history_uploaded_at", uploadedAt],
    ["js_history_expires_at", expiresAt],
  ]) {
    if (!seconds) continue;
    const date = new Date(seconds * 1000).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
    dates.append(element("span", "", `${translate(key)}: ${date}`));
  }
  return dates;
}

function renderEntry(entry) {
  const name = entry.name || entry.id;
  const card = element("div", "file-info");
  const details = element("div", "file-info-box");
  const actions = element("div", "file-actions");
  const status = element("span", "delete-status");
  const copyButton = actionButton("copy-button", translate("js_btn_copy"), name);

  status.setAttribute("aria-live", "polite");
  copyButton.onclick = () =>
    copyWithLabel(
      copyButton,
      entry.link,
      translate("js_generic_link_copied_to_clipboard"),
      2000,
    );
  actions.append(copyButton);
  if (entry.directLink) {
    const direct = externalLink(
      "button copy-button",
      entry.directLink,
      translate("js_history_direct_link"),
    );
    direct.setAttribute("aria-label", `${direct.textContent}: ${name}`);
    actions.append(direct);
  }

  if (entry.deleteKey) {
    const label = translate("js_btn_delete");
    const deleteButton = actionButton("delete-button", label, name);
    const removed = (message) => {
      history.delete(entry.deleteKey);
      card.classList.add("is-deleted");
      actions.remove();
      status.textContent = message;
      card.tabIndex = -1;
      card.focus({ preventScroll: true });
    };
    const failed = (message) => {
      status.textContent = message;
      deleteButton.disabled = false;
      deleteButton.textContent = label;
    };
    deleteButton.onclick = () => {
      deleteButton.disabled = true;
      deleteButton.textContent = translate("js_history_delete_deleting_file");
      status.textContent = "";
      deleteUpload(entry.deleteLink, {
        onSuccess: () => removed(translate("js_history_delete_success")),
        onNotFound: () =>
          removed(
            `${translate("js_history_delete_error_404")}, ${translate("js_history_delete_from_history")}`,
          ),
        onClientError: (xhr) =>
          failed(
            `${translate("js_history_delete_error_status_code")}: ${xhr.status}`,
          ),
        onServerError: () =>
          failed(translate("js_history_delete_error_unknown")),
        onNetworkError: () =>
          failed(translate("js_history_delete_error_server_down")),
      });
    };
    actions.append(deleteButton);
  }

  details.append(
    element("span", "file-name", name),
    externalLink("file-link", entry.link, entry.link),
    renderDates(entry),
    status,
  );
  card.append(renderPreview(entry), details, actions);
  return card;
}

const cards = [...history.list()].map(parseEntry).filter(Boolean).map(renderEntry);
container.replaceChildren(
  ...(cards.length
    ? cards
    : [element("span", "", translate("js_history_empty"))]),
);
