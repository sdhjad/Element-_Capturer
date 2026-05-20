const toggleEl = document.getElementById('toggle');
const formatEl = document.getElementById('format');

chrome.storage.local.get(['enabled', 'format'], (data) => {
  toggleEl.checked = data.enabled !== false;
  formatEl.value = data.format || 'css';
});

toggleEl.addEventListener('change', () => {
  chrome.storage.local.set({ enabled: toggleEl.checked });
});

formatEl.addEventListener('change', () => {
  chrome.storage.local.set({ format: formatEl.value });
});
