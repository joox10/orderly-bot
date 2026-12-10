// Runs jobs one-by-one per key (we use the channel id) so posts keep their order
// and we never hammer the same channel in parallel.
const tails = new Map();

function enqueue(key, job) {
  const prev = tails.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(job);
  tails.set(key, next);
  next
    .catch(() => {})
    .then(() => {
      if (tails.get(key) === next) tails.delete(key);
    });
  return next;
}

module.exports = { enqueue };
