export function createQueue(limit, worker) {
  const items = [];
  let active = 0;
  let pumping = false;

  function pump() {
    if (pumping) return;
    pumping = true;
    while (active < limit && items.length > 0) {
      const item = items.shift();
      active += 1;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        active -= 1;
        pump();
      };
      try {
        worker(item, finish);
      } catch (_) {
        finish();
      }
    }
    pumping = false;
  }

  return {
    push(item) {
      items.push(item);
      pump();
    },
  };
}
