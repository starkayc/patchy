import { copyWithLabel } from "./clipboard.js";
import { deleteUpload } from "./deleteUpload.js";
import { formatBytes, formatSpeed } from "./format.js";
import UploadHistory from "./history.js";
import { translate } from "./translations.js";
import { createQueue } from "./uploadQueue.js";

const MULTIPART_OVERHEAD_BYTES = 1024;
const SPEED_SAMPLE_MS = 250;

const dropArea = document.getElementById("drop-area");
const fileInput = document.getElementById("file");
const uploadList = document.getElementById("upload-status-container");
const nojsForm = document.getElementById("nojs-form");

const showUploadSpeed = dropArea.hasAttribute("data-show-upload-speed");
const sizeLimitLabel = dropArea.dataset.sizeLimit || "";
const sizeLimitBytes = Number(dropArea.dataset.sizeLimitBytes || 0);

const history = new UploadHistory();
const queue = createQueue(3, (start, onDone) => start(onDone));
const pending = new Set();

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, label, filename) {
  const node = element("button", `button ${className}`, label);
  node.type = "button";
  node.setAttribute("aria-label", `${label}: ${filename}`);
  node.hidden = true;
  return node;
}

function serverError(xhr) {
  try {
    const { error } = JSON.parse(xhr.responseText);
    if (typeof error === "string" && error) return error;
  } catch (_) {}
  return xhr.status >= 400 && xhr.status < 500
    ? translate("js_upload_client_error")
    : translate("js_upload_server_error");
}

function createUpload(file) {
  const row = element("div", "upload-status");
  const name = element("span", "upload-name", file.name);
  const meta = element("span", "upload-meta", formatBytes(file.size));
  const status = element("div", "status", translate("js_status_queued"));
  const progress = element("progress", "upload-progress");
  const actions = element("div", "buttons-container");
  const copyButton = button("copy-button", translate("js_btn_copy"), file.name);
  const retryButton = button("copy-button", translate("js_btn_retry"), file.name);
  const cancelButton = button(
    "cancel-upload-button",
    translate("js_btn_cancel_upload"),
    file.name,
  );
  const deleteButton = button(
    "delete-button",
    translate("js_btn_delete"),
    file.name,
  );

  name.title = file.name;
  status.setAttribute("aria-live", "polite");
  progress.max = 100;
  progress.value = 0;
  progress.setAttribute("aria-label", file.name);
  actions.append(copyButton, retryButton, cancelButton, deleteButton);
  row.append(name, meta, status, actions, progress);
  uploadList.append(row);

  let xhr = null;
  let currentAttempt = null;

  function setState(state, message) {
    row.dataset.state = state;
    if (message) status.textContent = message;
    const active = state === "queued" || state === "uploading";
    progress.hidden = !active;
    cancelButton.hidden = !active;
    retryButton.hidden = state !== "error" && state !== "cancelled";
    copyButton.hidden = state !== "done";
    deleteButton.hidden = true;
    if (active) {
      pending.add(row);
    } else {
      pending.delete(row);
      meta.textContent = formatBytes(file.size);
    }
  }

  function enqueue() {
    const attempt = {};
    currentAttempt = attempt;
    progress.value = 0;
    setState("queued", translate("js_status_queued"));
    queue.push((onDone) =>
      attempt === currentAttempt ? send(onDone) : onDone(),
    );
  }

  function showProgress(event, sample) {
    if (!event.lengthComputable) return;
    const percent = Math.round((event.loaded / event.total) * 100);
    progress.value = percent;

    const now = performance.now();
    const elapsed = now - sample.time;
    if (elapsed >= SPEED_SAMPLE_MS) {
      const rate = ((event.loaded - sample.loaded) / elapsed) * 1000;
      sample.speed = formatSpeed(rate, translate("js_speed_unit"));
      sample.time = now;
      sample.loaded = event.loaded;
    }
    const speed = showUploadSpeed && sample.speed ? ` · ${sample.speed}` : "";
    meta.textContent = `${percent}% · ${formatBytes(file.size)}${speed}`;
  }

  function showResult(response) {
    const link = element("a", "", response.link);
    link.href = response.link;
    link.target = "_blank";
    link.rel = "noopener";
    setState("done");
    status.replaceChildren(link);
    copyButton.onclick = () =>
      copyWithLabel(
        copyButton,
        response.link,
        translate("js_generic_link_copied_to_clipboard"),
        2000,
      );
    if (response.deleteKey) {
      deleteButton.hidden = false;
      deleteButton.onclick = () => remove(response);
    }
  }

  function remove({ deleteLink, deleteKey }) {
    deleteButton.disabled = true;
    const gone = (key) => () => {
      history.delete(deleteKey);
      setState("deleted", translate(key));
    };
    const failed = (message) => {
      status.textContent = message;
      deleteButton.disabled = false;
    };
    deleteUpload(deleteLink, {
      onSuccess: gone("js_history_delete_success"),
      onNotFound: gone("js_history_delete_error_404"),
      onClientError: ({ status: code }) =>
        failed(`${translate("js_history_delete_error_status_code")}: ${code}`),
      onServerError: () => failed(translate("js_history_delete_error_unknown")),
      onNetworkError: () => failed(translate("js_history_delete_error")),
    });
  }

  function send(onDone) {
    const sample = { time: performance.now(), loaded: 0, speed: "" };
    xhr = new XMLHttpRequest();
    xhr.upload.onprogress = (event) => showProgress(event, sample);
    xhr.onerror = () => setState("error", translate("js_upload_network_error"));
    xhr.onload = () => {
      if (xhr.status !== 200) {
        setState("error", serverError(xhr));
        return;
      }
      let response;
      try {
        response = JSON.parse(xhr.responseText);
      } catch (_) {
        setState("error", translate("js_upload_unknown_error"));
        return;
      }
      history.add(xhr.responseText);
      showResult(response);
    };
    xhr.onloadend = () => {
      xhr = null;
      onDone();
    };

    setState("uploading", translate("js_status_uploading"));
    const formData = new FormData();
    formData.append("file", file);
    xhr.open("POST", "/-/upload", true);
    xhr.send(formData);
  }

  cancelButton.onclick = () => {
    currentAttempt = null;
    setState("cancelled", translate("js_status_cancelled"));
    retryButton.focus();
    xhr?.abort();
  };
  retryButton.onclick = () => {
    enqueue();
    cancelButton.focus();
  };

  if (sizeLimitBytes && file.size + MULTIPART_OVERHEAD_BYTES > sizeLimitBytes) {
    setState(
      "error",
      `${translate("js_upload_too_large")} (${translate("max_file_size")}: ${sizeLimitLabel})`,
    );
    retryButton.hidden = true;
    return;
  }
  enqueue();
}

function handleFiles(files) {
  for (const file of files) createUpload(file);
}

fileInput.multiple = true;
nojsForm.hidden = true;

dropArea.setAttribute("role", "button");
dropArea.setAttribute("tabindex", "0");
dropArea.setAttribute("aria-labelledby", "drop-area-text");
dropArea.addEventListener("click", (event) => {
  if (event.target !== fileInput) fileInput.click();
});
dropArea.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  fileInput.click();
});

fileInput.addEventListener("change", () => {
  handleFiles(fileInput.files);
  fileInput.value = "";
});

let dragDepth = 0;

function setDragDepth(depth) {
  dragDepth = Math.max(0, depth);
  dropArea.classList.toggle("is-dragging", dragDepth > 0);
}

window.addEventListener("dragenter", (event) => {
  event.preventDefault();
  if (event.dataTransfer?.types.includes("Files")) setDragDepth(dragDepth + 1);
});
window.addEventListener("dragover", (event) => event.preventDefault());
window.addEventListener("dragleave", () => setDragDepth(dragDepth - 1));
window.addEventListener("drop", (event) => {
  event.preventDefault();
  setDragDepth(0);
  handleFiles(event.dataTransfer?.files ?? []);
});

document.addEventListener("paste", (event) => {
  handleFiles(event.clipboardData?.files ?? []);
});

window.addEventListener("beforeunload", (event) => {
  if (pending.size > 0) event.preventDefault();
});
