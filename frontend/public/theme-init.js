try {
  const preference = localStorage.getItem("queueless-theme");
  if (preference === "light" || preference === "dark") {
    document.documentElement.dataset.theme = preference;
  }
} catch {
  // CSS defaults to light when storage is unavailable.
}
