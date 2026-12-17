import UploadHistory from "./history.js";
import { copyWithLabel } from "./clipboard.js";
import { deleteUpload } from "./deleteUpload.js";
import { translate } from "./translations.js";
import { createQueue } from "./uploadQueue.js";

window.addEventListener("DOMContentLoaded", () => {
  const dropArea = document.getElementById("drop-area");
  const fileInput = document.getElementById("file");
  const uploadStatus = document.getElementById("upload-status-container");
  const history = new UploadHistory();
  const uploadQueue = createQueue(3, uploadFile);

  const showUploadSpeed = Boolean(dropArea?.hasAttribute("data-show-upload-speed"));
  const sizeLimitLabel = dropArea?.dataset.sizeLimit || "";
  const sizeLimitBytes = Number(dropArea?.dataset.sizeLimitBytes || 0);
  const multipartOverheadBytes = 1024;

  const translate_uploadClientError = translate("js_upload_client_error");
  const translate_uploadServerError = translate("js_upload_server_error");
  const translate_uploadUnknownError = translate("js_upload_unknown_error");
  const translate_DeleteError = translate("js_history_delete_error");
  const translate_DeleteError404 = translate("js_history_delete_error_404");
  const translate_DeleteErrorStatusCode = translate(
    "js_history_delete_error_status_code",
  );
  const translate_DeleteErrorUnknown = translate(
    "js_history_delete_error_unknown",
  );
  const translate_DeleteSuccess = translate("js_history_delete_success");
  const translate_LinkCopied = translate("js_generic_link_copied_to_clipboard");
  const translate_buttonDelete = translate("js_btn_delete");
  const translate_buttonCopy = translate("js_btn_copy");
  const translate_buttonCancelUpload = translate("js_btn_cancel_upload");
  const translate_status_uploading = translate("js_status_uploading");
  const translate_status_cancelled = translate("js_status_cancelled");
  const translate_speed = translate("js_speed");
  const translate_speedUnit = translate("js_speed_unit");

  fileInput?.setAttribute("multiple", "");

  if (dropArea) {
    dropArea.setAttribute("role", "button");
    dropArea.setAttribute("tabindex", "0");
    dropArea.setAttribute("aria-labelledby", "drop-area-text");
    dropArea.addEventListener("click", () => fileInput?.click());
    dropArea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fileInput?.click();
      }
    });
  }

  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    dragDepth++;
    dropArea?.classList.add("is-dragging");
  });
  window.addEventListener("dragleave", () => {
    if (--dragDepth <= 0) {
      dragDepth = 0;
      dropArea?.classList.remove("is-dragging");
    }
  });
  window.addEventListener("drop", () => {
    dragDepth = 0;
    dropArea?.classList.remove("is-dragging");
  });

  fileInput?.addEventListener(
    "change",
    () => {
      const files = fileInput.files;
      handleFiles(files);
      fileInput.value = "";
    },
    false,
  );

  ["dragenter", "dragover", "dragleave", "drop"].forEach((eventName) => {
    window.addEventListener(eventName, preventDefaults, false);
  });

  function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener("paste", handlePaste, false);
  document.addEventListener("drop", handleDrop, false);

  function handleDrop(e) {
    const dt = e.dataTransfer;
    const files = dt.files;
    handleFiles(files);
  }

  function handlePaste(e) {
    const items = e.clipboardData?.items ?? [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) handleFiles([file]);
      }
    }
  }

  function handleFiles(files) {
    for (const file of files) {
      uploadQueue.push(file);
    }
  }

  function uploadFile(file, onDone) {
    const url = "/-/upload";
    const xhr = new XMLHttpRequest();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone?.();
    };
    xhr.onabort = finish;

    const uploadContainer = document.createElement("div");
    const statusLink = document.createElement("div");
    const uploadText = document.createElement("span");
    const percentText = document.createElement("span");
    const speedText = document.createElement("span");
    const rightButtons = document.createElement("div");
    const leftButtons = document.createElement("div");
    const copyButton = document.createElement("button");
    const deleteButton = document.createElement("button");
    const cancelUploadButton = document.createElement("button");

    uploadContainer.className = "upload-status";
    rightButtons.className = "buttons-container";
    leftButtons.className = "buttons-container";
    rightButtons.appendChild(copyButton);
    rightButtons.appendChild(cancelUploadButton);
    leftButtons.appendChild(deleteButton);
    uploadContainer.appendChild(leftButtons);
    uploadText.appendChild(percentText);
    uploadText.appendChild(speedText);
    uploadContainer.appendChild(uploadText);
    uploadContainer.appendChild(statusLink);
    uploadContainer.appendChild(rightButtons);
    uploadStatus?.appendChild(uploadContainer);

    percentText.textContent = "0%";
    uploadText.className = "percent";
    speedText.className = "speed";
    speedText.style.marginLeft = "6px";
    speedText.style.display = "none";
    statusLink.className = "status";
    statusLink.setAttribute("aria-live", "polite");
    copyButton.className = "button copy-button";
    copyButton.textContent = translate_buttonCopy;
    deleteButton.className = "button delete-button";
    deleteButton.textContent = translate_buttonDelete;
    cancelUploadButton.className = "button cancel-upload-button";
    cancelUploadButton.textContent = translate_buttonCancelUpload;
    copyButton.style.display = "none";
    deleteButton.style.display = "none";
    cancelUploadButton.style.display = "none";
    leftButtons.style.display = "none";

    if (sizeLimitBytes && file.size + multipartOverheadBytes > sizeLimitBytes) {
      uploadText.style.display = "none";
      statusLink.textContent = `${translate_uploadClientError} (${sizeLimitLabel})`;
      finish();
      return;
    }

    let lastLoadTime = 0;
    let lastLoaded = 0;

    function formatSpeed(bytesPerSecond) {
      if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) {
        return "";
      }
      const speedUnit = translate_speedUnit || "Mbit";
      if (speedUnit === "MB") {
        const mbps = bytesPerSecond / (1000 * 1000);
        if (mbps >= 1) {
          return `(${mbps.toFixed(2)} MB/s)`;
        }
        return `(${(bytesPerSecond / 1000).toFixed(1)} KB/s)`;
      } else if (speedUnit === "MiB") {
        const mibps = bytesPerSecond / (1024 * 1024);
        if (mibps >= 1) {
          return `(${mibps.toFixed(2)} MiB/s)`;
        }
        return `(${(bytesPerSecond / 1024).toFixed(1)} KiB/s)`;
      } else {
        const bitsPerSecond = bytesPerSecond * 8;
        if (bitsPerSecond >= 1000 * 1000) {
          return `(${(bitsPerSecond / (1000 * 1000)).toFixed(2)} Mbit/s)`;
        }
        return `(${(bitsPerSecond / 1000).toFixed(1)} Kbit/s)`;
      }
    }

    xhr.upload.addEventListener("loadstart", (_) => {
      cancelUploadButton.style.display = "inline";
      statusLink.textContent = translate_status_uploading;
      if (showUploadSpeed) {
        speedText.style.display = "inline";
      }
      cancelUploadButton.addEventListener(
        "click",
        () => {
          xhr.abort();
          cancelUploadButton.style.display = "none";
          statusLink.textContent = translate_status_cancelled;
          percentText.textContent = "-";
          speedText.style.display = "none";
          finish();
        },
        { once: true },
      );
    });

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        const percentComplete = Math.round((e.loaded / e.total) * 100);
        percentText.textContent = `${percentComplete}%`;

        const now = performance.now();
        const elapsed = (now - lastLoadTime) / 1000;
        if (lastLoadTime > 0 && elapsed > 0.25) {
          const bytesPerSecond = (e.loaded - lastLoaded) / elapsed;
          const speed = formatSpeed(bytesPerSecond);
          if (showUploadSpeed && speed) {
            speedText.textContent = `${translate_speed} ${speed}`;
          }
          lastLoadTime = now;
          lastLoaded = e.loaded;
        } else if (lastLoadTime === 0) {
          lastLoadTime = now;
          lastLoaded = e.loaded;
        }
      }
    });

    xhr.onerror = () => {
      console.error("Error:", xhr.status, xhr.statusText, xhr.responseText);
      statusLink.textContent = translate_uploadUnknownError;
      cancelUploadButton.style.display = "none";
      percentText.textContent = "-";
      speedText.style.display = "none";
      finish();
    };

    xhr.onload = () => {
      let deleteKey;
      cancelUploadButton.style.display = "none";
      if (xhr.status === 200) {
        const response = xhr.responseText;
        try {
          const parsedResponse = JSON.parse(response);
          const fileLink = parsedResponse.link;
          const deleteLink = parsedResponse.deleteLink;
          deleteKey = parsedResponse.deleteKey;
          const link = document.createElement("a");
          link.href = fileLink;
          link.textContent = fileLink;
          link.target = "_blank";
          link.rel = "noopener";
          statusLink.replaceChildren(link);
          copyButton.style.display = "";
          uploadText.style.display = "none";
          copyButton.onclick = () =>
            copyWithLabel(copyButton, fileLink, translate_LinkCopied, 2000);
          if (deleteKey) {
            deleteButton.style.display = "";
            leftButtons.style.display = "";
            deleteButton.onclick = () =>
              deleteFile(deleteLink, deleteKey, statusLink, deleteButton);
          }
        } catch (_) {
          statusLink.textContent = translate_uploadUnknownError;
          cancelUploadButton.style.display = "none";
          percentText.textContent = "-";
          speedText.style.display = "none";
          finish();
          return;
        }
        history.add(response);
      } else if (xhr.status >= 400 && xhr.status < 500) {
        statusLink.textContent = translate_uploadClientError;
        cancelUploadButton.style.display = "none";
        percentText.textContent = "-";
        speedText.style.display = "none";
      } else {
        statusLink.textContent = translate_uploadServerError;
        cancelUploadButton.style.display = "none";
        percentText.textContent = "-";
        speedText.style.display = "none";
      }
      finish();
    };

    const formData = new FormData();
    formData.append("file", file);
    xhr.open("POST", url, true);
    xhr.send(formData);
  }

  function hideRowButtons(deleteButton) {
    const row = deleteButton?.closest(".upload-status");
    if (!row) return;
    row.querySelectorAll(".buttons-container").forEach((el) => {
      el.style.display = "none";
    });
  }

  function deleteFile(deleteLink, deleteKey, statusLink, deleteButton) {
    deleteButton.disabled = true;
    const enableButton = () => {
      deleteButton.disabled = false;
    };
    deleteUpload(deleteLink, {
      onSuccess() {
        statusLink.textContent = translate_DeleteSuccess;
        history.delete(deleteKey);
        hideRowButtons(deleteButton);
      },
      onNotFound() {
        statusLink.textContent = translate_DeleteError404;
        history.delete(deleteKey);
        hideRowButtons(deleteButton);
      },
      onClientError(xhr) {
        statusLink.textContent = `${translate_DeleteErrorStatusCode}: ${xhr.status}`;
        enableButton();
      },
      onServerError() {
        statusLink.textContent = translate_DeleteErrorUnknown;
        enableButton();
      },
      onNetworkError(xhr) {
        console.error(
          "Error deleting file:",
          xhr.status,
          xhr.statusText,
          xhr.responseText,
        );
        statusLink.textContent = translate_DeleteError;
        enableButton();
      },
    });
  }

  const nojsForm = document.getElementById("nojs-form");
  if (nojsForm) {
    nojsForm.style.display = "none";
  }
});
