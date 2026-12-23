class UploadHistory {
  static itemName = "upload-history";

  constructor() {
    this.uploadHistory = [];
    this.load();
  }

  load() {
    try {
      const stored = window.localStorage.getItem(UploadHistory.itemName);
      if (stored === null) {
        this.save(this.uploadHistory);
        return;
      }
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        this.uploadHistory = parsed;
      }
    } catch (_) {}
  }

  list() {
    return this.uploadHistory;
  }

  save(list) {
    try {
      window.localStorage.setItem(UploadHistory.itemName, JSON.stringify(list));
    } catch (_) {}
  }

  add(response) {
    this.load();
    this.uploadHistory.unshift(response);
    if (this.uploadHistory.length > 100) {
      this.uploadHistory.length = 100;
    }
    this.save(this.uploadHistory);
  }

  delete(deleteKey) {
    if (!deleteKey) return;
    this.load();
    this.uploadHistory = this.uploadHistory.filter((v) => {
      try {
        return JSON.parse(v).deleteKey !== deleteKey;
      } catch (_) {
        return true;
      }
    });
    this.save(this.uploadHistory);
  }

  removeEntry(raw) {
    this.load();
    this.uploadHistory = this.uploadHistory.filter((v) => v !== raw);
    this.save(this.uploadHistory);
  }
}

export default UploadHistory;
