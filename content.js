(function () {
  'use strict';

  let enabled = true;
  let format = 'css'; // 'css' | 'xpath' | 'both'
  let highlightEl = null;
  let toastEl = null;
  let hoverTarget = null;

  // ── 初始化 UI ──────────────────────────────────────────
  function createUI() {
    if (!document.getElementById('ces-highlight-overlay')) {
      highlightEl = document.createElement('div');
      highlightEl.id = 'ces-highlight-overlay';
      document.body.appendChild(highlightEl);
    } else {
      highlightEl = document.getElementById('ces-highlight-overlay');
    }

    if (!document.getElementById('ces-toast')) {
      toastEl = document.createElement('div');
      toastEl.id = 'ces-toast';
      document.body.appendChild(toastEl);
    } else {
      toastEl = document.getElementById('ces-toast');
    }
  }

  // ── 高亮 ──────────────────────────────────────────────
  function showHighlight(el) {
    if (!el || el === document.body || el === document.documentElement) {
      hideHighlight();
      return;
    }
    const rect = el.getBoundingClientRect();
    highlightEl.style.left = (rect.left + window.scrollX) + 'px';
    highlightEl.style.top = (rect.top + window.scrollY) + 'px';
    highlightEl.style.width = rect.width + 'px';
    highlightEl.style.height = rect.height + 'px';
    highlightEl.style.display = 'block';
  }

  function hideHighlight() {
    if (highlightEl) {
      highlightEl.style.display = 'none';
    }
  }

  function updateHighlightPos() {
    if (hoverTarget) showHighlight(hoverTarget);
  }

  // ── CSS 选择器生成 ────────────────────────────────────
  function getCssSelector(el) {
    if (el === document.body) return null;

    // 有 ID → #id
    if (el.id) return '#' + CSS.escape(el.id);

    // 有 class → .class1.class2
    if (el.classList.length > 0) {
      return '.' + Array.from(el.classList)
        .filter(c => /^[a-zA-Z_-][\w-]*$/.test(c))
        .map(CSS.escape.bind(CSS))
        .join('.');
    }

    return null;
  }

  // ── XPath 生成 ─────────────────────────────────────────
  function getXPath(el) {
    if (el.id) return '//*[@id="' + el.id + '"]';

    const parts = [];
    let current = el;

    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let idx = 1;
      let sibling = current;
      while ((sibling = sibling.previousElementSibling)) {
        if (sibling.tagName === current.tagName) idx++;
      }

      const tag = current.tagName.toLowerCase();
      parts.unshift(idx > 1 ? tag + '[' + idx + ']' : tag);

      if (current.id) {
        // 有 ID 就停在当前层级
        break;
      }

      current = current.parentNode;
    }

    return '/' + parts.join('/');
  }

  // ── 剪贴板 ─────────────────────────────────────────────
  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('ces-toast--visible');
    clearTimeout(toastEl._timeout);
    toastEl._timeout = setTimeout(() => {
      toastEl.classList.remove('ces-toast--visible');
    }, 2000);
  }

  function hasIdOrClass(el) {
    let current = el;
    while (current && current !== document.body && current !== document.documentElement) {
      if (current.id) return true;
      if (current.classList.length > 0) return true;
      current = current.parentElement;
    }
    return false;
  }

  async function copyToClipboard(el) {
    let cssSelector, xpath;

    try {
      cssSelector = getCssSelector(el);
    } catch (_) {
      cssSelector = null;
    }

    try {
      xpath = getXPath(el);
    } catch (_) {
      xpath = null;
    }

    const useXPath = !hasIdOrClass(el);

    let textToCopy;
    if (useXPath) {
      textToCopy = xpath || cssSelector;
    } else if (format === 'css') {
      textToCopy = cssSelector || xpath;
    } else if (format === 'xpath') {
      textToCopy = xpath || cssSelector;
    } else {
      textToCopy = (cssSelector || '') + '\n' + (xpath || '');
    }

    if (!textToCopy) {
      showToast('⚠ 无法生成选择器');
      return;
    }

    try {
      await navigator.clipboard.writeText(textToCopy);
      showToast('已复制: ' + textToCopy);
    } catch (_) {
      // Fallback: execCommand
      try {
        const ta = document.createElement('textarea');
        ta.value = textToCopy;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('已复制: ' + textToCopy);
      } catch (e) {
        showToast('复制失败，请手动复制');
      }
    }
  }

  // ── 事件处理 ──────────────────────────────────────────
  function onMouseOver(e) {
    if (!enabled) return;
    hoverTarget = e.target;
    showHighlight(hoverTarget);
  }

  function onMouseOut(e) {
    if (e.target === hoverTarget) {
      hoverTarget = null;
      hideHighlight();
    }
  }

  function onClick(e) {
    if (!enabled) return;
    if (!e.ctrlKey) return;
    if (e.button !== 0) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    copyToClipboard(e.target);
  }

  // 防止 Ctrl+Click 时浏览器默认行为（如后台打开链接）
  function onMouseDown(e) {
    if (!enabled) return;
    if (e.ctrlKey && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }

  // ── Storage 同步 ──────────────────────────────────────
  function loadSettings() {
    chrome.storage.local.get(['enabled', 'format'], (data) => {
      if (typeof data.enabled === 'boolean') enabled = data.enabled;
      if (data.format) format = data.format;
    });
  }

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) enabled = changes.enabled.newValue;
    if (changes.format) format = changes.format.newValue;
  });

  // ── 启动 ──────────────────────────────────────────────
  function init() {
    createUI();
    loadSettings();

    document.addEventListener('mouseover', onMouseOver, true);
    document.addEventListener('mouseout', onMouseOut, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('scroll', updateHighlightPos);
    document.addEventListener('scroll', updateHighlightPos, true);
    window.addEventListener('resize', updateHighlightPos);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
