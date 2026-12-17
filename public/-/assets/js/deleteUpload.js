export function deleteUpload(link, handlers) {
  const xhr = new XMLHttpRequest();
  xhr.onerror = () => handlers.onNetworkError(xhr);
  xhr.onload = () => {
    if (xhr.status === 200) {
      handlers.onSuccess(xhr);
    } else if (xhr.status === 404) {
      handlers.onNotFound(xhr);
    } else if (xhr.status >= 400 && xhr.status < 500) {
      handlers.onClientError(xhr);
    } else {
      handlers.onServerError(xhr);
    }
  };
  xhr.timeout = 30000;
  xhr.ontimeout = () => handlers.onNetworkError(xhr);
  xhr.open("GET", link, true);
  xhr.send();
}
