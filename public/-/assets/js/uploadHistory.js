import UploadHistory from "./history.js";
import { deleteUpload } from "./deleteUpload.js";
import { translate } from "./translations.js";

window.addEventListener("DOMContentLoaded", () => {
  const CONFIGElement = document.getElementById("patchy-config");
  let CONFIG;
  if (CONFIGElement) {
    try {
      CONFIG = JSON.parse(CONFIGElement.textContent);
    } catch (_) {
      CONFIG = {};
    }
  }
  CONFIG = CONFIG || {};

  const fileHistoryContainer = document.getElementById("file-history");
  if (fileHistoryContainer == null) {
    throw new Error("'file-history' element id not found");
  }
  const history = new UploadHistory();
  const currentTime = Math.ceil(Date.now() / 1000);

  const translate_Filename = translate("js_history_filename");
  const translate_Link = translate("js_history_link");
  const translate_Empty = translate("js_history_empty");
  const translate_uploadedAt = translate("js_history_uploaded_at");
  const translate_expiresAt = translate("js_history_expires_at");
  const translate_DirectLink = translate("js_history_direct_link");
  const translate_DeletingFile = translate("js_history_delete_deleting_file");
  const translate_DeleteSuccess = translate("js_history_delete_success");
  const translate_DeleteErrorServerDown = translate(
    "js_history_delete_error_server_down",
  );
  const translate_DeleteErrorStatusCode = translate(
    "js_history_delete_error_status_code",
  );
  const translate_DeleteError404 = translate("js_history_delete_error_404");
  const translate_DeleteErrorUnknown = translate(
    "js_history_delete_error_unknown",
  );
  const translate_DeleteFromHistory = translate(
    "js_history_delete_from_history",
  );
  const translate_buttonDelete = translate("js_btn_delete");

  const historyList = [...history.list()];
  const renderedContainer = document.createDocumentFragment();
  let renderedCount = 0;

  function showEmptyState() {
    const empty = document.createElement("span");
    empty.textContent = translate_Empty;
    fileHistoryContainer.replaceChildren(empty);
  }

  function renderEntry(raw) {
    let fileinfo;
    try {
      fileinfo = JSON.parse(raw);
    } catch (_) {
      history.removeEntry(raw);
      return false;
    }
    if (!fileinfo || typeof fileinfo !== "object") {
      history.removeEntry(raw);
      return false;
    }

    const expiresAt = fileinfo.expiresAt;
    const uploadedAt = fileinfo.uploadedAt;

    if (expiresAt) {
      if (expiresAt < currentTime) {
        history.removeEntry(raw);
        return false;
      }
    }

    const fileinfoContainer = document.createElement("div");
    fileinfoContainer.className = "file-info";

    const fileinfobox = document.createElement("div");
    fileinfobox.className = "file-info-box";

    const linkContainer = document.createElement("span");
    const linkText = document.createElement("span");
    linkText.textContent = `${translate_Link}: `;
    const link = document.createElement("a");
    link.href = fileinfo.link;
    link.textContent = fileinfo.link;
    link.target = "_blank";
    link.rel = "noopener";
    linkContainer.appendChild(linkText);
    linkContainer.appendChild(link);

    const directLinkContainer = document.createElement("span");
    const directLinkText = document.createElement("span");
    directLinkText.textContent = `${translate_DirectLink}: `;
    const directLink = document.createElement("a");
    directLink.href = fileinfo.directLink;
    directLink.textContent = fileinfo.directLink;
    directLink.target = "_blank";
    directLink.rel = "noopener";
    directLinkContainer.appendChild(directLinkText);
    directLinkContainer.appendChild(directLink);

    const id = document.createElement("span");
    id.textContent = `ID: ${fileinfo.id}`;

    const filename = document.createElement("span");
    filename.textContent = `${translate_Filename}: ${fileinfo.name}`;

    fileinfobox.appendChild(linkContainer);
    fileinfobox.appendChild(directLinkContainer);
    fileinfobox.appendChild(id);
    fileinfobox.appendChild(filename);

    if (uploadedAt) {
      const uploadedAtElement = document.createElement("span");
      const uploadedAtDate = new Date(fileinfo.uploadedAt * 1000);
      uploadedAtElement.textContent = `${translate_uploadedAt}: ${uploadedAtDate.toLocaleString()}`;
      fileinfobox.appendChild(uploadedAtElement);
    }

    if (expiresAt) {
      const expiresAtElement = document.createElement("span");
      const expiresAtDate = new Date(expiresAt * 1000);
      expiresAtElement.textContent = `${translate_expiresAt}: ${expiresAtDate.toLocaleString()}`;
      fileinfobox.appendChild(expiresAtElement);
    }

    if (CONFIG.thumbnailsEnabled && fileinfo.thumbnailLink) {
      const img = document.createElement("img");
      img.className = "img";
      img.loading = "lazy";
      img.decoding = "async";
      img.alt = `${translate_Filename}: ${fileinfo.name}`;
      img.src = fileinfo.thumbnailLink;

      fileinfoContainer.appendChild(img);
    }

    fileinfoContainer.appendChild(fileinfobox);

    if (fileinfo.deleteKey) {
      const buttons = document.createElement("div");
      const deleteButton = document.createElement("button");
      const deleteStatus = document.createElement("span");
      deleteStatus.className = "delete-status";
      deleteStatus.setAttribute("aria-live", "polite");
      buttons.appendChild(deleteButton);
      buttons.appendChild(deleteStatus);
      deleteButton.className = "button delete-button";
      deleteButton.textContent = translate_buttonDelete;

      function restore(message) {
        deleteStatus.textContent = message;
        deleteButton.disabled = false;
        deleteButton.textContent = translate_buttonDelete;
      }

      function removeCard(message) {
        deleteButton.remove();
        deleteStatus.textContent = message;
        fileinfoContainer.tabIndex = -1;
        fileinfoContainer.focus({ preventScroll: true });
      }

      deleteButton.onclick = () => {
        deleteButton.disabled = true;
        deleteButton.textContent = translate_DeletingFile;
        deleteStatus.textContent = "";

        deleteUpload(fileinfo.deleteLink, {
          onSuccess() {
            history.delete(fileinfo.deleteKey);
            removeCard(translate_DeleteSuccess);
          },
          onNotFound() {
            history.delete(fileinfo.deleteKey);
            removeCard(
              `${translate_DeleteError404}, ${translate_DeleteFromHistory}`,
            );
          },
          onClientError(xhr) {
            restore(`${translate_DeleteErrorStatusCode}: ${xhr.status}`);
          },
          onServerError() {
            restore(translate_DeleteErrorUnknown);
          },
          onNetworkError(xhr) {
            console.error("Error:", xhr.status, xhr.statusText, xhr.responseText);
            restore(translate_DeleteErrorServerDown);
          },
        });
      };

      fileinfoContainer.appendChild(buttons);
    }

    renderedContainer.appendChild(fileinfoContainer);
    return true;
  }

  for (const raw of historyList) {
    if (renderEntry(raw)) {
      renderedCount += 1;
    }
  }

  if (renderedCount === 0) {
    showEmptyState();
  } else {
    fileHistoryContainer.replaceChildren(renderedContainer);
  }
});
