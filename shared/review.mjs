/** Prepares privately, then releases once both review and processing finish. */
export function reviewDelivery({ prepare, release, onReview, onPublishing, onSuccess, onError, delay = 3000, clock = globalThis }) {
  let cancelled = false;
  let released = false;
  let prepared = false;
  let elapsed = delay === 0;
  let remaining = delay;
  async function publish() {
    if (cancelled || released || !prepared || !elapsed) return;
    released = true;
    onPublishing();
    try { await release(); onSuccess(); }
    catch (error) { onError(error); }
  }
  if (delay > 0) onReview(Math.ceil(remaining / 1000));
  const timer = delay > 0 ? clock.setInterval(() => {
    remaining -= 1000;
    if (remaining <= 0) {
      clock.clearInterval(timer);
      elapsed = true;
      void publish();
    } else onReview(Math.ceil(remaining / 1000));
  }, 1000) : null;
  Promise.resolve().then(prepare).then(() => {
    prepared = true;
    void publish();
  }).catch(error => {
    if (timer !== null) clock.clearInterval(timer);
    if (!cancelled) onError(error);
  });
  return { cancel() {
    if (released) return false;
    cancelled = true;
    if (timer !== null) clock.clearInterval(timer);
    return true;
  } };
}
