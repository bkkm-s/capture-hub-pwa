(() => {
  'use strict';

  const SETTINGS_KEY = 'hub_settings_v1';
  const QUEUE_KEY = 'hub_offline_queue_v1';
  const LIB_SETTINGS_KEY = 'hub_library_settings_v1';
  const RECENT_BOOKS_KEY = 'hub_recent_books_v1';

  const CALIL_POLL_INTERVAL_MS = 2300;
  const CALIL_TIMEOUT_MS = 60000;
  const AVAILABILITY_CACHE_TTL_MS = 5 * 60 * 1000;
  const MAX_RECENT_BOOKS = 5;

  const JAPAN_PREFECTURES = [
    '北海道',
    '青森県',
    '岩手県',
    '宮城県',
    '秋田県',
    '山形県',
    '福島県',
    '茨城県',
    '栃木県',
    '群馬県',
    '埼玉県',
    '千葉県',
    '東京都',
    '神奈川県',
    '新潟県',
    '富山県',
    '石川県',
    '福井県',
    '山梨県',
    '長野県',
    '岐阜県',
    '静岡県',
    '愛知県',
    '三重県',
    '滋賀県',
    '京都府',
    '大阪府',
    '兵庫県',
    '奈良県',
    '和歌山県',
    '鳥取県',
    '島根県',
    '岡山県',
    '広島県',
    '山口県',
    '徳島県',
    '香川県',
    '愛媛県',
    '高知県',
    '福岡県',
    '佐賀県',
    '長崎県',
    '熊本県',
    '大分県',
    '宮崎県',
    '鹿児島県',
    '沖縄県',
  ];

  const els = {
    sourceBadge: document.getElementById('source-badge'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    tabCapture: document.getElementById('tab-capture'),
    tabLibrary: document.getElementById('tab-library'),
    panelCapture: document.getElementById('panel-capture'),
    panelLibrary: document.getElementById('panel-library'),
    queueBanner: document.getElementById('queue-banner'),
    queueCountText: document.getElementById('queue-count-text'),
    retryQueueBtn: document.getElementById('retry-queue-btn'),
    sharePreview: document.getElementById('share-preview'),
    clearShareBtn: document.getElementById('clear-share-btn'),
    previewTitle: document.getElementById('preview-title'),
    previewUrl: document.getElementById('preview-url'),
    shareBookActions: document.getElementById('share-book-actions'),
    searchSharedBookBtn: document.getElementById('search-shared-book-btn'),
    toggleUrlEditorBtn: document.getElementById('toggle-url-editor-btn'),
    urlEditorPanel: document.getElementById('url-editor-panel'),
    urlInput: document.getElementById('url-input'),
    titleInput: document.getElementById('title-input'),
    timestampInput: document.getElementById('timestamp-input'),
    captureForm: document.getElementById('capture-form'),
    memoInput: document.getElementById('memo-input'),
    voiceBtn: document.getElementById('voice-btn'),
    voiceBtnLabel: document.getElementById('voice-btn-label'),
    submitBtn: document.getElementById('submit-btn'),
    submitBtnText: document.getElementById('submit-btn-text'),
    submitSpinner: document.getElementById('submit-spinner'),
    statusBanner: document.getElementById('status-banner'),
    statusTitle: document.getElementById('status-title'),
    statusDetail: document.getElementById('status-detail'),
    // Library Tab Elements
    libTargetsSummary: document.getElementById('lib-targets-summary'),
    libOpenSettingsBtn: document.getElementById('lib-open-settings-btn'),
    libSetupCallout: document.getElementById('lib-setup-callout'),
    libGotoSettingsBtn: document.getElementById('lib-goto-settings-btn'),
    libSearchForm: document.getElementById('lib-search-form'),
    libSearchInput: document.getElementById('lib-search-input'),
    libSearchBtn: document.getElementById('lib-search-btn'),
    libHintRow: document.getElementById('lib-hint-row'),
    libRecentWrap: document.getElementById('lib-recent-wrap'),
    libRecentChips: document.getElementById('lib-recent-chips'),
    libStatus: document.getElementById('lib-status'),
    libCandidates: document.getElementById('lib-candidates'),
    libResults: document.getElementById('lib-results'),
    // Settings Modal Elements
    settingsModal: document.getElementById('settings-modal'),
    modalSheet: document.getElementById('modal-sheet'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    settingsForm: document.getElementById('settings-form'),
    gasUrlInput: document.getElementById('gas-url-input'),
    tokenInput: document.getElementById('token-input'),
    toggleTokenVisibilityBtn: document.getElementById('toggle-token-visibility-btn'),
    testConnectionBtn: document.getElementById('test-connection-btn'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    settingsFeedback: document.getElementById('settings-feedback'),
    settingsLibrarySection: document.getElementById('settings-library-section'),
    pwaSelectedCount: document.getElementById('pwa-selected-count'),
    pwaClearLibsBtn: document.getElementById('pwa-clear-libs-btn'),
    pwaSelectedLibs: document.getElementById('pwa-selected-libs'),
    pwaPrefSelect: document.getElementById('pwa-pref-select'),
    pwaLoadPrefBtn: document.getElementById('pwa-load-pref-btn'),
    pwaLibFilter: document.getElementById('pwa-lib-filter'),
    pwaIncludeSpecialCheckbox: document.getElementById('pwa-include-special-checkbox'),
    pwaLibListFeedback: document.getElementById('pwa-lib-list-feedback'),
    pwaLibList: document.getElementById('pwa-lib-list'),
  };

  const availabilityCache = new Map();

  let state = {
    activeTab: 'capture',
    sharedUrl: '',
    sharedTitle: '',
    isSubmitting: false,
    recognition: null,
    isRecording: false,
    // Library tab state
    activeSearchId: 0,
    bookSearchId: 0,
    activeAbortController: null,
    currentBook: null,
    librarySourceUrl: '',
    lastCheckResponse: null,
    expandedSystems: {},
  };

  /* ------------------------------------------------------------------------ */
  /* DOM Helpers (Safe, zero raw HTML interpolation)                          */
  /* ------------------------------------------------------------------------ */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearChildren(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Storage Helpers                                                          */
  /* ------------------------------------------------------------------------ */

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { gasUrl: '', token: '' };
      const parsed = JSON.parse(raw);
      return {
        gasUrl: String(parsed.gasUrl || '').trim(),
        token: String(parsed.token || '').trim(),
      };
    } catch (_err) {
      return { gasUrl: '', token: '' };
    }
  }

  function saveSettings(gasUrl, token) {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        gasUrl: String(gasUrl || '').trim(),
        token: String(token || '').trim(),
      })
    );
  }

  function loadQueue() {
    try {
      const raw = localStorage.getItem(QUEUE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_err) {
      return [];
    }
  }

  function saveQueue(items) {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items || []));
    renderQueueBanner();
  }

  function enqueuePayload(payload) {
    const queue = loadQueue();
    queue.push({
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      createdAt: new Date().toISOString(),
      payload,
    });
    saveQueue(queue);
  }

  function loadLibrarySettings() {
    try {
      const raw = localStorage.getItem(LIB_SETTINGS_KEY);
      if (!raw) return { selectedSystems: [], prefCache: {} };
      const parsed = JSON.parse(raw);
      return {
        selectedSystems: Array.isArray(parsed.selectedSystems) ? parsed.selectedSystems : [],
        prefCache:
          parsed.prefCache && typeof parsed.prefCache === 'object' ? parsed.prefCache : {},
      };
    } catch (_err) {
      return { selectedSystems: [], prefCache: {} };
    }
  }

  function saveLibrarySettings(next) {
    localStorage.setItem(
      LIB_SETTINGS_KEY,
      JSON.stringify({
        selectedSystems: Array.isArray(next.selectedSystems) ? next.selectedSystems : [],
        prefCache: next.prefCache && typeof next.prefCache === 'object' ? next.prefCache : {},
      })
    );
  }

  function loadRecentBooks() {
    try {
      const raw = localStorage.getItem(RECENT_BOOKS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_err) {
      return [];
    }
  }

  function saveRecentBook(book) {
    if (!book || !book.isbn13) return;
    const prev = loadRecentBooks().filter((item) => item.isbn13 !== book.isbn13);
    const entry = {
      isbn13: book.isbn13,
      isbn10: book.isbn10 || '',
      title: book.title || book.isbn13,
      authors: Array.isArray(book.authors) ? book.authors : [],
      publisher: book.publisher || '',
      publishedDate: book.publishedDate || '',
      searchedAt: Date.now(),
    };
    const next = [entry, ...prev].slice(0, MAX_RECENT_BOOKS);
    localStorage.setItem(RECENT_BOOKS_KEY, JSON.stringify(next));
    renderRecentBooks();
  }

  /* ------------------------------------------------------------------------ */
  /* ISBN & Book Helpers                                                      */
  /* ------------------------------------------------------------------------ */

  function normalizeIsbn(raw) {
    return String(raw || '')
      .toUpperCase()
      .replace(/[^0-9X]/g, '');
  }

  function isValidIsbn10(code) {
    if (!/^\d{9}[\dX]$/.test(code)) return false;
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const v = code[i] === 'X' ? 10 : Number(code[i]);
      sum += v * (10 - i);
    }
    return sum % 11 === 0;
  }

  function isValidIsbn13(code) {
    if (!/^(?:978|979)\d{10}$/.test(code)) return false;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return check === Number(code[12]);
  }

  function isbn10To13(isbn10) {
    const clean = normalizeIsbn(isbn10);
    if (!isValidIsbn10(clean)) return '';
    const body = '978' + clean.slice(0, 9);
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const check = (10 - (sum % 10)) % 10;
    return body + String(check);
  }

  function isbn13To10(isbn13) {
    const clean = normalizeIsbn(isbn13);
    if (!isValidIsbn13(clean) || !clean.startsWith('978')) return '';
    const body = clean.slice(3, 12);
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += Number(body[i]) * (10 - i);
    }
    const rem = 11 - (sum % 11);
    const check = rem === 10 ? 'X' : rem === 11 ? '0' : String(rem);
    return body + check;
  }

  function toCanonicalIsbn(raw) {
    const clean = normalizeIsbn(raw);
    if (clean.length === 13 && isValidIsbn13(clean)) {
      return { isbn13: clean, isbn10: isbn13To10(clean) };
    }
    if (clean.length === 10 && isValidIsbn10(clean)) {
      return { isbn13: isbn10To13(clean), isbn10: clean };
    }
    return null;
  }

  function extractIsbnFromUrl(rawUrl) {
    const u = String(rawUrl || '');
    const amazonMatch = u.match(/\/(?:dp|gp\/product|ASIN)\/([0-9A-Za-z]{10})(?:[/?#]|$)/i);
    if (amazonMatch) {
      const parsed = toCanonicalIsbn(amazonMatch[1]);
      if (parsed) return parsed.isbn13;
    }
    const isbn13Match = u.match(/(?:978|979)[- ]?(?:\d[- ]?){10}/);
    if (isbn13Match) {
      const parsed = toCanonicalIsbn(isbn13Match[0]);
      if (parsed) return parsed.isbn13;
    }
    return '';
  }

  function cleanBookTitle(rawTitle) {
    return String(rawTitle || '')
      .replace(/^Amazon\.co\.jp\s*[:：\-]\s*/i, '')
      .replace(/\s*[:：]\s*本\s*$/i, '')
      .replace(/\s*[-|]\s*Amazon\.co\.jp\s*$/i, '')
      .replace(/[【\[][^】\]]*(?:Kindle版|単行本|文庫|新書)[^】\]]*[】\]]/g, '')
      .trim();
  }

  function isBookShareContext(url, title) {
    const mode = detectMode(url);
    if (mode === 'web') return true;
    if (!url && title) return true;
    return Boolean(extractIsbnFromUrl(url));
  }

  /* ------------------------------------------------------------------------ */
  /* Share Target Parsing & Source Detection                                  */
  /* ------------------------------------------------------------------------ */

  function extractUrlFromText(text) {
    const match = String(text || '').match(/https?:\/\/[^\s<>"{}|\\^`\[\]]+/i);
    if (!match) {
      return { url: '', remainingText: String(text || '').trim() };
    }
    const cleanUrl = match[0].replace(/[),.;!?]+$/, '');
    const remaining = String(text || '')
      .replace(match[0], ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { url: cleanUrl, remainingText: remaining };
  }

  function parseShareQueryParams() {
    const params = new URLSearchParams(window.location.search);
    let url = (params.get('url') || '').trim();
    let title = (params.get('title') || '').trim();
    let text = (params.get('text') || '').trim();

    if (!url && text) {
      const extracted = extractUrlFromText(text);
      if (extracted.url) {
        url = extracted.url;
        text = extracted.remainingText;
      }
    }

    if (title && text === title) {
      text = '';
    }

    state.sharedUrl = url;
    state.sharedTitle = title;

    if (url) {
      els.urlInput.value = url;
    }
    if (title) {
      els.titleInput.value = title;
    }
    if (text) {
      els.memoInput.value = text;
    }

    updatePreviewAndBadge();
  }

  function detectMode(url) {
    const u = String(url || '').trim();
    if (!u) return 'memo';
    if (/^https?:\/\/(?:beta\.)?music\.apple\.com\//i.test(u)) return 'music';
    if (/^https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)\//i.test(u)) return 'youtube';
    return 'web';
  }

  function modeLabel(mode) {
    switch (mode) {
      case 'music':
        return 'Apple Music';
      case 'youtube':
        return 'YouTube';
      case 'web':
        return 'Web';
      case 'library':
        return 'Library';
      default:
        return 'Memo';
    }
  }

  function updatePreviewAndBadge() {
    if (state.activeTab === 'library') {
      els.sourceBadge.dataset.mode = 'library';
      els.sourceBadge.textContent = modeLabel('library');
      return;
    }

    const activeUrl = els.urlInput.value.trim() || state.sharedUrl;
    const activeTitle = els.titleInput.value.trim() || state.sharedTitle;
    const mode = detectMode(activeUrl);

    els.sourceBadge.dataset.mode = mode;
    els.sourceBadge.textContent = modeLabel(mode);

    if (activeUrl || activeTitle) {
      els.sharePreview.classList.remove('hidden');
      els.previewTitle.textContent = activeTitle || '(タイトル未指定)';
      els.previewUrl.textContent = activeUrl || '';
      els.previewUrl.classList.toggle('hidden', !activeUrl);
      els.shareBookActions.classList.toggle('hidden', !isBookShareContext(activeUrl, activeTitle));
    } else {
      els.sharePreview.classList.add('hidden');
      els.shareBookActions.classList.add('hidden');
    }
  }

  function parseTimestampSec(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) return Number(s);
    const parts = s.split(':').map((p) => Number(p));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  /* ------------------------------------------------------------------------ */
  /* Tab Switching                                                            */
  /* ------------------------------------------------------------------------ */

  function switchTab(tabName) {
    state.activeTab = tabName === 'library' ? 'library' : 'capture';
    const isLibrary = state.activeTab === 'library';

    els.tabCapture.classList.toggle('active', !isLibrary);
    els.tabCapture.setAttribute('aria-selected', String(!isLibrary));
    els.tabLibrary.classList.toggle('active', isLibrary);
    els.tabLibrary.setAttribute('aria-selected', String(isLibrary));

    els.panelCapture.classList.toggle('hidden', isLibrary);
    els.panelLibrary.classList.toggle('hidden', !isLibrary);

    updatePreviewAndBadge();

    if (isLibrary) {
      refreshLibraryTargetsUI();
      renderRecentBooks();
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Network / GAS API                                                        */
  /* ------------------------------------------------------------------------ */

  async function postToGas(gasUrl, payload, signal) {
    // Use text/plain;charset=utf-8 to avoid browser CORS preflight (OPTIONS) rejected by GAS.
    const fetchOpts = {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
    };
    if (signal) {
      fetchOpts.signal = signal;
    }

    const res = await fetch(gasUrl, fetchOpts);

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch (_err) {
      throw new Error(`GAS応答の解析に失敗しました (HTTP ${res.status})`);
    }
    if (!res.ok || !data || data.ok === false) {
      throw new Error((data && data.error) || `HTTP ${res.status}`);
    }
    return data;
  }

  function sleepWithAbort(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const timer = setTimeout(() => {
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      };
      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }
    });
  }

  /* ------------------------------------------------------------------------ */
  /* UI State Helpers                                                         */
  /* ------------------------------------------------------------------------ */

  function setSubmitting(busy) {
    state.isSubmitting = busy;
    els.submitBtn.disabled = busy;
    els.submitSpinner.classList.toggle('hidden', !busy);
    els.submitBtnText.textContent = busy ? '記録中…' : 'Driveへ記録する';
  }

  function showStatus(kind, title, detail) {
    els.statusBanner.classList.remove('hidden', 'ok', 'error');
    els.statusBanner.classList.add(kind);
    els.statusTitle.textContent = title;
    els.statusDetail.textContent = detail || '';
  }

  function hideStatus() {
    els.statusBanner.classList.add('hidden');
  }

  function renderQueueBanner() {
    const queue = loadQueue();
    if (queue.length === 0) {
      els.queueBanner.classList.add('hidden');
      return;
    }
    els.queueBanner.classList.remove('hidden');
    els.queueCountText.textContent = `未送信の記録が ${queue.length} 件あります`;
  }

  function populatePrefSelect() {
    if (els.pwaPrefSelect.options.length > 0) return;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '都道府県を選択…';
    els.pwaPrefSelect.appendChild(placeholder);

    JAPAN_PREFECTURES.forEach((pref) => {
      const opt = document.createElement('option');
      opt.value = pref;
      opt.textContent = pref;
      els.pwaPrefSelect.appendChild(opt);
    });
  }

  function openSettingsModal(opts) {
    const options = opts || {};
    const current = loadSettings();
    els.gasUrlInput.value = current.gasUrl;
    els.tokenInput.value = current.token;
    els.settingsFeedback.classList.add('hidden');
    els.pwaLibListFeedback.classList.add('hidden');

    populatePrefSelect();
    renderSelectedLibsChips();

    const libSettings = loadLibrarySettings();
    if (!els.pwaPrefSelect.value && libSettings.selectedSystems.length > 0) {
      const firstPref = libSettings.selectedSystems[0].pref;
      if (firstPref && JAPAN_PREFECTURES.includes(firstPref)) {
        els.pwaPrefSelect.value = firstPref;
      }
    }
    renderPrefLibList();

    els.settingsModal.classList.remove('hidden');

    if (options.scrollToLibrary && els.settingsLibrarySection) {
      requestAnimationFrame(() => {
        els.settingsLibrarySection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (els.modalSheet) {
      els.modalSheet.scrollTop = 0;
    }
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  function showSettingsFeedback(kind, msg) {
    els.settingsFeedback.classList.remove('hidden', 'ok', 'error');
    els.settingsFeedback.classList.add(kind);
    els.settingsFeedback.textContent = msg;
  }

  function showPrefListFeedback(kind, msg) {
    els.pwaLibListFeedback.classList.remove('hidden', 'ok', 'error');
    els.pwaLibListFeedback.classList.add(kind);
    els.pwaLibListFeedback.textContent = msg;
  }

  /* ------------------------------------------------------------------------ */
  /* Library Target Settings Management                                       */
  /* ------------------------------------------------------------------------ */

  function refreshLibraryTargetsUI() {
    const libSettings = loadLibrarySettings();
    const list = libSettings.selectedSystems;

    if (list.length === 0) {
      els.libTargetsSummary.textContent = '未設定（設定から都道府県を選んで追加）';
      els.libSetupCallout.classList.remove('hidden');
    } else {
      els.libTargetsSummary.textContent = list
        .map((s) => s.shortName || s.systemname)
        .join('・');
      els.libSetupCallout.classList.add('hidden');
    }
  }

  function renderSelectedLibsChips() {
    const libSettings = loadLibrarySettings();
    const list = libSettings.selectedSystems;

    els.pwaSelectedCount.textContent = String(list.length);
    els.pwaClearLibsBtn.classList.toggle('hidden', list.length === 0);
    clearChildren(els.pwaSelectedLibs);

    if (list.length === 0) {
      els.pwaSelectedLibs.appendChild(
        el('span', 'pwa-lib-empty', 'まだ図書館が登録されていません。下の都道府県から読み込んでチェックを入れてください。')
      );
      return;
    }

    list.forEach((sys) => {
      const chip = el('span', 'lib-chip');
      const label = sys.pref
        ? `${sys.pref.replace(/[都府県]$/, '')} / ${sys.shortName || sys.systemname}`
        : sys.shortName || sys.systemname;
      chip.appendChild(el('span', '', label));

      const rmBtn = el('button', 'lib-chip-remove', '×');
      rmBtn.type = 'button';
      rmBtn.ariaLabel = `${label} を解除`;
      rmBtn.addEventListener('click', () => {
        removeSelectedSystem(sys.systemid);
      });
      chip.appendChild(rmBtn);
      els.pwaSelectedLibs.appendChild(chip);
    });
  }

  function toggleSelectedSystem(sysObj, checked) {
    const libSettings = loadLibrarySettings();
    let list = libSettings.selectedSystems.slice();
    if (checked) {
      if (!list.some((s) => s.systemid === sysObj.systemid)) {
        list.push({
          systemid: sysObj.systemid,
          systemname: sysObj.systemname,
          shortName: sysObj.shortName || sysObj.systemname,
          pref: sysObj.pref || els.pwaPrefSelect.value || '',
          city: sysObj.city || '',
        });
      }
    } else {
      list = list.filter((s) => s.systemid !== sysObj.systemid);
    }
    libSettings.selectedSystems = list;
    saveLibrarySettings(libSettings);
    renderSelectedLibsChips();
    refreshLibraryTargetsUI();
  }

  function removeSelectedSystem(systemid) {
    const libSettings = loadLibrarySettings();
    libSettings.selectedSystems = libSettings.selectedSystems.filter(
      (s) => s.systemid !== systemid
    );
    saveLibrarySettings(libSettings);
    renderSelectedLibsChips();
    renderPrefLibList();
    refreshLibraryTargetsUI();
  }

  function renderPrefLibList() {
    clearChildren(els.pwaLibList);
    const pref = els.pwaPrefSelect.value;
    if (!pref) {
      els.pwaLibList.appendChild(
        el('p', 'pwa-lib-empty', '都道府県を選択して「一覧を読み込む」を押してください。')
      );
      return;
    }

    const libSettings = loadLibrarySettings();
    const cached = libSettings.prefCache[pref];
    if (!cached || !Array.isArray(cached.systems)) {
      els.pwaLibList.appendChild(
        el('p', 'pwa-lib-empty', `「${pref}」の一覧はまだ読み込まれていません。「一覧を読み込む」を押してください。`)
      );
      return;
    }

    const includeSpecial = els.pwaIncludeSpecialCheckbox.checked;
    const filterText = els.pwaLibFilter.value.trim().toLowerCase();
    const selectedIds = new Set(libSettings.selectedSystems.map((s) => s.systemid));

    const filtered = cached.systems.filter((sys) => {
      if (!includeSpecial && !sys.isPublic) return false;
      if (!filterText) return true;
      const haystack = [
        sys.systemname,
        sys.shortName,
        sys.city,
        ...(Array.isArray(sys.branches) ? sys.branches.map((b) => b.formal || b.short) : []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(filterText);
    });

    if (filtered.length === 0) {
      const msg = includeSpecial
        ? '一致する図書館が見つかりません。'
        : '一致する公立図書館がありません（「大学・専門図書館も表示」も確認できます）。';
      els.pwaLibList.appendChild(el('p', 'pwa-lib-empty', msg));
      return;
    }

    filtered.forEach((sys) => {
      const row = document.createElement('label');
      row.className = 'pwa-lib-item';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedIds.has(sys.systemid);
      cb.addEventListener('change', () => {
        toggleSelectedSystem(sys, cb.checked);
      });

      const textWrap = el('div', 'pwa-lib-item-text');
      textWrap.appendChild(el('span', 'pwa-lib-item-name', sys.systemname));
      const branchCount = Array.isArray(sys.branches) ? sys.branches.length : 0;
      const kindTag = sys.isPublic ? '自治体' : '大学/専門';
      const subText = [sys.city || sys.pref, `${kindTag} · ${branchCount}館`]
        .filter(Boolean)
        .join(' / ');
      textWrap.appendChild(el('span', 'pwa-lib-item-sub', subText));

      row.appendChild(cb);
      row.appendChild(textWrap);
      els.pwaLibList.appendChild(row);
    });
  }

  async function handleLoadPrefLibraries() {
    const pref = els.pwaPrefSelect.value;
    if (!pref) {
      showPrefListFeedback('error', '先に都道府県を選択してください。');
      return;
    }

    const gasUrl = els.gasUrlInput.value.trim() || loadSettings().gasUrl;
    const token = els.tokenInput.value.trim() || loadSettings().token;
    if (!gasUrl || !token) {
      showPrefListFeedback('error', '先に上の GAS WebアプリURL と認証トークンを入力してください。');
      return;
    }

    els.pwaLoadPrefBtn.disabled = true;
    els.pwaLoadPrefBtn.textContent = '取得中…';
    els.pwaLibListFeedback.classList.add('hidden');

    try {
      const res = await postToGas(gasUrl, {
        token,
        mode: 'library_list',
        pref,
      });

      const libSettings = loadLibrarySettings();
      libSettings.prefCache[pref] = {
        updatedAt: Date.now(),
        systems: Array.isArray(res.systems) ? res.systems : [],
      };
      saveLibrarySettings(libSettings);

      showPrefListFeedback(
        'ok',
        `${pref}: ${res.systems.length} 機関（計 ${res.totalBranches || 0} 館）を取得しました。チェックして登録してください。`
      );
      renderPrefLibList();
    } catch (err) {
      showPrefListFeedback(
        'error',
        `取得失敗: ${err && err.message ? err.message : 'エラーが発生しました'}`
      );
    } finally {
      els.pwaLoadPrefBtn.disabled = false;
      els.pwaLoadPrefBtn.textContent = '一覧を読み込む';
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Library Search, Polling, Status Rendering & Book Save                    */
  /* ------------------------------------------------------------------------ */

  function buildBranchLookupMap(libSettings) {
    const map = {};
    const prefCache = libSettings.prefCache || {};
    Object.values(prefCache).forEach((entry) => {
      if (!entry || !Array.isArray(entry.systems)) return;
      entry.systems.forEach((sys) => {
        if (!sys || !sys.systemid) return;
        const inner = {};
        if (Array.isArray(sys.branches)) {
          sys.branches.forEach((b) => {
            if (b && b.libkey) {
              inner[b.libkey] = b;
            }
          });
        }
        map[sys.systemid] = inner;
      });
    });
    return map;
  }

  function classifyBranchStatus(rawStatus) {
    const s = String(rawStatus || '').trim();
    if (!s || s === '蔵書なし') return 'not_found';
    if (s === '貸出可') return 'available';
    if (s === '館内のみ' || s === '蔵書あり') return 'in_library';
    return 'loaned';
  }

  function buildBranchCalilUrl(systemid, libkey, meta) {
    if (meta && meta.libid && meta.formal) {
      return `https://calil.jp/library/${encodeURIComponent(meta.libid)}/${encodeURIComponent(meta.formal)}`;
    }
    return `https://calil.jp/library/search?s=${encodeURIComponent(systemid)}&k=${encodeURIComponent(libkey)}`;
  }

  function summarizeSystemAvailability(sysResult) {
    if (!sysResult) {
      return { kind: 'loading', label: '未取得', branches: [] };
    }
    if (sysResult.status === 'Running') {
      return { kind: 'loading', label: '検索中…', branches: [] };
    }
    if (sysResult.status === 'Timeout') {
      return { kind: 'timeout', label: 'タイムアウト', branches: [] };
    }
    if (sysResult.status === 'Error') {
      return { kind: 'error', label: '取得エラー', branches: [] };
    }

    const libkey = sysResult.libkey && typeof sysResult.libkey === 'object' ? sysResult.libkey : {};
    const entries = Object.entries(libkey).map(([name, raw]) => ({
      libkey: name,
      rawStatus: String(raw || '').trim() || '蔵書なし',
      kind: classifyBranchStatus(raw),
    }));

    const order = { available: 0, in_library: 1, loaned: 2, not_found: 3 };
    entries.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));

    const availCount = entries.filter((e) => e.kind === 'available').length;
    const inLibCount = entries.filter((e) => e.kind === 'in_library').length;
    const loanedCount = entries.filter((e) => e.kind === 'loaned').length;

    if (availCount > 0) {
      return { kind: 'available', label: `貸出可 (${availCount}館)`, branches: entries };
    }
    if (inLibCount > 0) {
      return { kind: 'in_library', label: `館内のみ (${inLibCount}館)`, branches: entries };
    }
    if (loanedCount > 0) {
      return { kind: 'loaned', label: '貸出中・予約中', branches: entries };
    }
    return { kind: 'not_found', label: '蔵書なし', branches: entries };
  }

  function renderRecentBooks() {
    const recents = loadRecentBooks();
    clearChildren(els.libRecentChips);
    if (recents.length === 0) {
      els.libRecentWrap.classList.add('hidden');
      return;
    }
    els.libRecentWrap.classList.remove('hidden');

    recents.forEach((item) => {
      const chip = el('button', 'recent-chip', item.title || item.isbn13);
      chip.type = 'button';
      chip.title = `${item.title} (${item.isbn13})`;
      chip.addEventListener('click', () => {
        els.libSearchInput.value = item.title || item.isbn13;
        state.librarySourceUrl = '';
        runAvailabilityCheckForBook(item);
      });
      els.libRecentChips.appendChild(chip);
    });
  }

  function setLibraryStatus(kind, message, actionBtn) {
    if (!message) {
      els.libStatus.classList.add('hidden');
      clearChildren(els.libStatus);
      return;
    }
    els.libStatus.className = 'lib-status ' + (kind || '');
    clearChildren(els.libStatus);
    els.libStatus.appendChild(el('span', '', message));
    if (actionBtn) {
      els.libStatus.appendChild(actionBtn);
    }
  }

  function renderCandidatesList(candidates) {
    clearChildren(els.libCandidates);
    if (!candidates || candidates.length === 0) {
      els.libCandidates.classList.add('hidden');
      return;
    }
    els.libCandidates.classList.remove('hidden');
    els.libCandidates.appendChild(
      el('p', 'lib-section-heading', `書籍候補 (${candidates.length}件) — 確認したい本を選択`)
    );

    candidates.forEach((book) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'candidate-card';
      card.appendChild(el('span', 'candidate-title', book.title || '(書名不明)'));

      const metaParts = [];
      if (Array.isArray(book.authors) && book.authors.length > 0) {
        metaParts.push(book.authors.join(', '));
      }
      if (book.publisher) metaParts.push(book.publisher);
      if (book.publishedDate) metaParts.push(book.publishedDate);
      if (metaParts.length > 0) {
        card.appendChild(el('span', 'candidate-meta', metaParts.join(' / ')));
      }
      card.appendChild(el('span', 'candidate-isbn', `ISBN: ${book.isbn13}`));

      card.addEventListener('click', () => {
        els.libCandidates.classList.add('hidden');
        runAvailabilityCheckForBook(book);
      });
      els.libCandidates.appendChild(card);
    });
  }

  function formatReadingMemoText(book, systemsResult, selectedSystems, branchMap, userMemo) {
    const lines = [];
    lines.push('## 蔵書状況');

    selectedSystems.forEach((sys) => {
      const res = systemsResult ? systemsResult[sys.systemid] : null;
      const summary = summarizeSystemAvailability(res);
      const name = sys.shortName || sys.systemname;

      if (summary.kind === 'available') {
        const availBranches = summary.branches
          .filter((b) => b.kind === 'available')
          .map((b) => {
            const meta = branchMap[sys.systemid] && branchMap[sys.systemid][b.libkey];
            return (meta && meta.formal) || b.libkey;
          });
        lines.push(`- ${name}: 貸出可（${availBranches.join('、')}）`);
      } else if (summary.kind === 'in_library') {
        lines.push(`- ${name}: ${summary.label}`);
      } else if (summary.kind === 'loaned') {
        lines.push(`- ${name}: 貸出中・予約中`);
      } else if (summary.kind === 'not_found') {
        lines.push(`- ${name}: 蔵書なし`);
      } else {
        lines.push(`- ${name}: ${summary.label}`);
      }

      if (res && res.reserveurl) {
        lines.push(`  - 予約/詳細: ${res.reserveurl}`);
      }
    });

    const calilUrl = `https://calil.jp/book/${book.isbn10 || book.isbn13}`;
    lines.push('', '## 参考リンク', `- カーリル: ${calilUrl}`);
    if (state.librarySourceUrl && state.librarySourceUrl !== calilUrl) {
      lines.push(`- 共有元URL: ${state.librarySourceUrl}`);
    }

    if (userMemo && userMemo.trim()) {
      lines.push('', '## メモ', ...userMemo.trim().split(/\r?\n/).map((l) => `- ${l.trim()}`).filter((l) => l !== '-'));
    }
    return lines.join('\n');
  }

  function renderLibraryResults(book, checkRes) {
    clearChildren(els.libResults);
    if (!book) return;

    const libSettings = loadLibrarySettings();
    const selectedSystems = libSettings.selectedSystems;
    const branchMap = buildBranchLookupMap(libSettings);

    // 1. Selected book summary card
    const summaryCard = el('div', 'book-summary-card');
    const summaryHead = el('div', 'book-summary-head');
    summaryHead.appendChild(el('h3', 'book-summary-title', book.title || book.isbn13));
    summaryCard.appendChild(summaryHead);

    const metaParts = [];
    if (Array.isArray(book.authors) && book.authors.length > 0) {
      metaParts.push(book.authors.join(', '));
    }
    if (book.publisher) metaParts.push(book.publisher);
    metaParts.push(`ISBN: ${book.isbn13}`);
    summaryCard.appendChild(el('p', 'book-summary-meta', metaParts.join(' / ')));

    const linksRow = el('div', 'book-summary-links');
    const calilUrl =
      (checkRes && checkRes.calilBookUrl) ||
      `https://calil.jp/book/${book.isbn10 || book.isbn13}`;
    const calilLink = el('a', 'ext-link', 'カーリルで見る →');
    calilLink.href = calilUrl;
    calilLink.target = '_blank';
    calilLink.rel = 'noopener noreferrer';
    linksRow.appendChild(calilLink);

    if (state.librarySourceUrl) {
      const srcLink = el('a', 'ext-link', '元の共有ページ →');
      srcLink.href = state.librarySourceUrl;
      srcLink.target = '_blank';
      srcLink.rel = 'noopener noreferrer';
      linksRow.appendChild(srcLink);
    }
    summaryCard.appendChild(linksRow);
    els.libResults.appendChild(summaryCard);

    // 2. Per-system library cards
    const systemsData = (checkRes && checkRes.systems) || {};
    selectedSystems.forEach((sys) => {
      const sysRes = systemsData[sys.systemid] || { status: 'Running' };
      const summary = summarizeSystemAvailability(sysRes);

      const card = el('div', 'lib-card');
      const head = el('div', 'lib-card-head');

      const nameWrap = el('div', 'lib-name-wrap');
      nameWrap.appendChild(el('span', 'lib-sys-name', sys.shortName || sys.systemname));
      if (sys.pref) {
        nameWrap.appendChild(el('span', 'lib-sys-sub', `${sys.pref} (${sys.systemname})`));
      }
      head.appendChild(nameWrap);
      head.appendChild(el('span', `lib-badge ${summary.kind}`, summary.label));
      card.appendChild(head);

      const hasBranches = summary.branches.length > 0;
      const hasReserve = Boolean(sysRes.reserveurl);

      if (hasBranches || hasReserve) {
        const actions = el('div', 'lib-card-actions');
        const defaultExpanded = summary.kind === 'available' || summary.branches.length <= 4;
        const isExpanded =
          sys.systemid in state.expandedSystems
            ? state.expandedSystems[sys.systemid]
            : defaultExpanded;

        let drawer = null;
        if (hasBranches) {
          const toggleBtn = el(
            'button',
            'branch-toggle-btn',
            isExpanded ? `館別の状況を閉じる (${summary.branches.length}館)` : `館別の状況を見る (${summary.branches.length}館)`
          );
          toggleBtn.type = 'button';

          drawer = el('div', isExpanded ? 'branch-drawer' : 'branch-drawer hidden');
          const sysBranchMeta = branchMap[sys.systemid] || {};
          summary.branches.forEach((b) => {
            const meta = sysBranchMeta[b.libkey];
            const bRow = el('div', 'branch-row');
            const displayBranchName = (meta && (meta.formal || meta.short)) || b.libkey;
            const bLink = el('a', 'branch-link', displayBranchName);
            bLink.href = buildBranchCalilUrl(sys.systemid, b.libkey, meta);
            bLink.target = '_blank';
            bLink.rel = 'noopener noreferrer';

            bRow.appendChild(bLink);
            bRow.appendChild(el('span', `branch-status ${b.kind}`, b.rawStatus));
            drawer.appendChild(bRow);
          });

          toggleBtn.addEventListener('click', () => {
            const nextExpanded = drawer.classList.toggle('hidden') === false;
            state.expandedSystems[sys.systemid] = nextExpanded;
            toggleBtn.textContent = nextExpanded
              ? `館別の状況を閉じる (${summary.branches.length}館)`
              : `館別の状況を見る (${summary.branches.length}館)`;
          });
          actions.appendChild(toggleBtn);
        } else {
          actions.appendChild(el('span'));
        }

        if (hasReserve) {
          const rLink = el('a', 'ext-link', '図書館ページ・予約 →');
          rLink.href = sysRes.reserveurl;
          rLink.target = '_blank';
          rLink.rel = 'noopener noreferrer';
          actions.appendChild(rLink);
        }

        card.appendChild(actions);
        if (drawer) {
          card.appendChild(drawer);
        }
      }

      els.libResults.appendChild(card);
    });

    // 3. Reading Memo Save Section
    const saveBox = el('div', 'book-save-box');
    saveBox.appendChild(el('label', 'field-label', '読書メモと一緒に Obsidian (Drive) に保存'));

    const memoArea = document.createElement('textarea');
    memoArea.id = 'book-save-memo';
    memoArea.className = 'memo-textarea memo-compact';
    memoArea.placeholder = '気になった理由、予約メモなど（任意）…';

    const saveBtn = el('button', 'primary-btn compact', 'この本を読書メモに保存 (Drive)');
    saveBtn.type = 'button';

    const saveFeedback = el('p', 'settings-feedback hidden');
    saveFeedback.setAttribute('role', 'status');

    saveBtn.addEventListener('click', async () => {
      const settings = loadSettings();
      if (!settings.gasUrl || !settings.token) {
        openSettingsModal();
        showSettingsFeedback('error', '先に GAS WebアプリURL と認証トークンを設定してください。');
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = '保存中…';
      saveFeedback.classList.add('hidden');

      const currentSysData =
        (state.lastCheckResponse && state.lastCheckResponse.systems) || systemsData;
      const bodyText = formatReadingMemoText(
        book,
        currentSysData,
        selectedSystems,
        branchMap,
        memoArea.value
      );

      const payload = {
        token: settings.token,
        mode: 'book',
        title: book.title || '',
        url: state.librarySourceUrl || calilUrl,
        authors: Array.isArray(book.authors) ? book.authors.join(', ') : '',
        publisher: book.publisher || '',
        text: bodyText,
      };

      try {
        const res = await postToGas(settings.gasUrl, payload);
        saveFeedback.className = 'settings-feedback ok';
        saveFeedback.textContent = res.fileName
          ? `保存しました: ${res.fileName}`
          : '読書メモに保存しました';
        memoArea.value = '';
      } catch (err) {
        const msg = err && err.message ? err.message : '送信エラー';
        const isAuthOrConfig = /Unauthorized|misconfigured|Bad Request/i.test(msg);
        if (!isAuthOrConfig) {
          const { token: _omit, ...safePayload } = payload;
          enqueuePayload(safePayload);
          saveFeedback.className = 'settings-feedback error';
          saveFeedback.textContent = `オフライン/通信エラーのため送信キューに保存しました（${msg}）`;
        } else {
          saveFeedback.className = 'settings-feedback error';
          saveFeedback.textContent = `保存失敗: ${msg}`;
        }
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'この本を読書メモに保存 (Drive)';
      }
    });

    saveBox.appendChild(memoArea);
    saveBox.appendChild(saveBtn);
    saveBox.appendChild(saveFeedback);
    els.libResults.appendChild(saveBox);
  }

  async function runAvailabilityCheckForBook(book) {
    const settings = loadSettings();
    const libSettings = loadLibrarySettings();

    if (!settings.gasUrl || !settings.token) {
      const btn = el('button', 'inline-ghost-btn compact-btn', '設定を開く');
      btn.type = 'button';
      btn.addEventListener('click', () => openSettingsModal());
      setLibraryStatus('error', 'GAS接続設定が未入力です。', btn);
      return;
    }

    if (libSettings.selectedSystems.length === 0) {
      const btn = el('button', 'inline-ghost-btn compact-btn', '自治体を追加');
      btn.type = 'button';
      btn.addEventListener('click', () => openSettingsModal({ scrollToLibrary: true }));
      setLibraryStatus('error', '検索対象の図書館がまだ登録されていません。', btn);
      return;
    }

    if (state.activeAbortController) {
      state.activeAbortController.abort();
    }
    const controller = new AbortController();
    state.activeAbortController = controller;
    const searchId = ++state.activeSearchId;

    state.currentBook = book;
    state.expandedSystems = {};
    saveRecentBook(book);

    const systemIds = libSettings.selectedSystems.map((s) => s.systemid);
    const cacheKey = `${book.isbn13}|${systemIds.slice().sort().join(',')}`;
    const cached = availabilityCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < AVAILABILITY_CACHE_TTL_MS) {
      state.lastCheckResponse = cached.data;
      setLibraryStatus('', '');
      renderLibraryResults(book, cached.data);
      return;
    }

    // Show immediate loading cards
    const loadingSystems = {};
    systemIds.forEach((id) => {
      loadingSystems[id] = { status: 'Running' };
    });
    const initialRenderData = {
      isbn13: book.isbn13,
      isbn10: book.isbn10 || '',
      calilBookUrl: `https://calil.jp/book/${book.isbn10 || book.isbn13}`,
      systems: loadingSystems,
    };
    state.lastCheckResponse = initialRenderData;
    renderLibraryResults(book, initialRenderData);
    setLibraryStatus('loading', `${systemIds.length}自治体の蔵書状況を確認中…`);

    const startedAt = Date.now();
    try {
      let res = await postToGas(
        settings.gasUrl,
        {
          token: settings.token,
          mode: 'library_check',
          isbn13: book.isbn13,
          systemIds,
        },
        controller.signal
      );

      if (searchId !== state.activeSearchId) return;

      const mergedSystems = { ...loadingSystems, ...(res.systems || {}) };
      res = { ...res, systems: mergedSystems };
      state.lastCheckResponse = res;
      renderLibraryResults(book, res);

      while (Number(res.continue) === 1 && res.session) {
        if (Date.now() - startedAt > CALIL_TIMEOUT_MS) {
          systemIds.forEach((id) => {
            if (!mergedSystems[id] || mergedSystems[id].status === 'Running') {
              mergedSystems[id] = { status: 'Timeout' };
            }
          });
          res = { ...res, systems: mergedSystems, continue: 0 };
          state.lastCheckResponse = res;
          renderLibraryResults(book, res);
          setLibraryStatus('error', '一部の図書館の応答がタイムアウトしました。取得済みのみ表示しています。');
          return;
        }

        await sleepWithAbort(CALIL_POLL_INTERVAL_MS, controller.signal);
        if (searchId !== state.activeSearchId) return;

        const pollRes = await postToGas(
          settings.gasUrl,
          {
            token: settings.token,
            mode: 'library_check',
            session: res.session,
            isbn13: book.isbn13,
          },
          controller.signal
        );
        if (searchId !== state.activeSearchId) return;

        if (pollRes.systems) {
          Object.entries(pollRes.systems).forEach(([id, val]) => {
            mergedSystems[id] = val;
          });
        }
        res = { ...pollRes, systems: mergedSystems };
        state.lastCheckResponse = res;
        renderLibraryResults(book, res);
      }

      availabilityCache.set(cacheKey, { timestamp: Date.now(), data: res });
      setLibraryStatus('', '');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (searchId !== state.activeSearchId) return;
      setLibraryStatus(
        'error',
        `蔵書確認に失敗しました: ${err && err.message ? err.message : '通信エラー'}`
      );
    }
  }

  async function handleLibrarySearchSubmit(event, opts) {
    if (event) event.preventDefault();
    const rawQuery = els.libSearchInput.value.trim();
    if (!rawQuery) {
      setLibraryStatus('error', '書名・著者名・ISBN・Amazon URL を入力してください。');
      els.libSearchInput.focus();
      return;
    }

    if (!(opts && opts.preserveSourceUrl)) {
      state.librarySourceUrl = /^https?:\/\//i.test(rawQuery) ? rawQuery : '';
    }

    const settings = loadSettings();
    if (!settings.gasUrl || !settings.token) {
      const btn = el('button', 'inline-ghost-btn compact-btn', '設定を開く');
      btn.type = 'button';
      btn.addEventListener('click', () => openSettingsModal({ scrollToLibrary: true }));
      setLibraryStatus(
        'error',
        '先に右上の歯車（設定）から GAS WebアプリURL と認証トークンを設定してください。',
        btn
      );
      return;
    }

    const libSettings = loadLibrarySettings();
    if (libSettings.selectedSystems.length === 0) {
      const btn = el('button', 'inline-ghost-btn compact-btn', '自治体を追加');
      btn.type = 'button';
      btn.addEventListener('click', () => openSettingsModal({ scrollToLibrary: true }));
      setLibraryStatus(
        'error',
        '検索対象の図書館が未設定です。設定から都道府県と自治体を登録してください。',
        btn
      );
      return;
    }

    if (state.activeAbortController) {
      state.activeAbortController.abort();
    }
    const controller = new AbortController();
    state.activeAbortController = controller;
    const searchId = ++state.activeSearchId;
    const bookSearchSeq = ++state.bookSearchId;

    els.libSearchBtn.disabled = true;
    els.libSearchBtn.textContent = '検索中';
    els.libCandidates.classList.add('hidden');
    clearChildren(els.libResults);
    setLibraryStatus('loading', '書籍を検索しています…');

    try {
      const res = await postToGas(
        settings.gasUrl,
        {
          token: settings.token,
          mode: 'book_search',
          query: rawQuery,
        },
        controller.signal
      );

      if (searchId !== state.activeSearchId) return;

      const candidates = Array.isArray(res.candidates) ? res.candidates : [];
      if (candidates.length === 0) {
        setLibraryStatus(
          'error',
          '該当する書籍（ISBN付き）が見つかりませんでした。書名やISBNを見直してみてください。'
        );
        return;
      }

      if (candidates.length === 1) {
        els.libCandidates.classList.add('hidden');
        els.libSearchBtn.disabled = false;
        els.libSearchBtn.textContent = '検索';
        await runAvailabilityCheckForBook(candidates[0]);
      } else {
        setLibraryStatus('', '');
        renderCandidatesList(candidates);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (searchId !== state.activeSearchId) return;
      setLibraryStatus(
        'error',
        `書籍検索に失敗しました: ${err && err.message ? err.message : '通信エラー'}`
      );
    } finally {
      if (bookSearchSeq === state.bookSearchId) {
        els.libSearchBtn.disabled = false;
        els.libSearchBtn.textContent = '検索';
      }
    }
  }

  function handleSearchSharedBook() {
    const activeUrl = els.urlInput.value.trim() || state.sharedUrl;
    const activeTitle = els.titleInput.value.trim() || state.sharedTitle;

    const urlIsbn = extractIsbnFromUrl(activeUrl);
    const cleanedTitle = cleanBookTitle(activeTitle);
    const searchQuery = urlIsbn || cleanedTitle || activeUrl;

    state.librarySourceUrl = activeUrl;
    switchTab('library');
    els.libSearchInput.value = searchQuery;

    if (searchQuery) {
      handleLibrarySearchSubmit(null, { preserveSourceUrl: true });
    } else {
      els.libSearchInput.focus();
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Submission & Queue Retry                                                 */
  /* ------------------------------------------------------------------------ */

  async function handleSubmit(event) {
    if (event) event.preventDefault();
    if (state.isSubmitting) return;

    const settings = loadSettings();
    if (!settings.gasUrl || !settings.token) {
      openSettingsModal();
      showSettingsFeedback('error', '先に GAS WebアプリURL と認証トークンを設定してください。');
      return;
    }

    const url = els.urlInput.value.trim() || state.sharedUrl;
    const title = els.titleInput.value.trim() || state.sharedTitle;
    const text = els.memoInput.value.trim();
    const timestampSec = parseTimestampSec(els.timestampInput.value);

    if (!url && !text && !title) {
      showStatus('error', '入力が空です', 'メモを入力するか、URLを指定してください。');
      els.memoInput.focus();
      return;
    }

    const payload = {
      token: settings.token,
      mode: detectMode(url),
      url,
      text,
      title,
      timestamp_sec: timestampSec,
      subtitle_snippet: '',
    };

    hideStatus();
    setSubmitting(true);

    try {
      const res = await postToGas(settings.gasUrl, payload);
      if (navigator.vibrate) {
        navigator.vibrate(20);
      }

      // Reset form & strip Share Target query params so reload won't re-populate
      state.sharedUrl = '';
      state.sharedTitle = '';
      els.urlInput.value = '';
      els.titleInput.value = '';
      els.timestampInput.value = '';
      els.memoInput.value = '';
      updatePreviewAndBadge();

      if (window.location.search) {
        window.history.replaceState(null, '', './index.html');
      }

      const categoryText = res.category ? `[${res.category}] ` : '';
      showStatus(
        'ok',
        `${categoryText}記録を保存しました`,
        res.fileName ? `保存先: ${res.fileName}` : res.summary || '完了'
      );
      els.memoInput.focus();
    } catch (err) {
      const message = err && err.message ? err.message : '送信に失敗しました';
      const isAuthOrConfigError = /Unauthorized|misconfigured|Bad Request/i.test(message);

      if (!isAuthOrConfigError) {
        const { token: _omit, ...safeQueuePayload } = payload;
        enqueuePayload(safeQueuePayload);
        showStatus(
          'error',
          'オフラインまたは通信エラーのためキューに保存しました',
          `${message}（あとで「再送信」から送れます）`
        );
      } else {
        showStatus('error', '送信が拒否されました', message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function retryQueuedItems() {
    const settings = loadSettings();
    if (!settings.gasUrl || !settings.token) {
      openSettingsModal();
      return;
    }

    const queue = loadQueue();
    if (queue.length === 0) return;

    els.retryQueueBtn.disabled = true;
    els.retryQueueBtn.textContent = '送信中…';

    const remaining = [];
    let successCount = 0;

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      try {
        await postToGas(settings.gasUrl, {
          ...item.payload,
          token: settings.token,
        });
        successCount++;
      } catch (_err) {
        remaining.push(item);
      }
    }

    saveQueue(remaining);
    els.retryQueueBtn.disabled = false;
    els.retryQueueBtn.textContent = '再送信';

    if (successCount > 0 && remaining.length === 0) {
      showStatus('ok', `未送信 ${successCount} 件を再送信しました`, '');
    } else if (remaining.length > 0) {
      showStatus(
        'error',
        `再送信: ${successCount} 件成功 / ${remaining.length} 件失敗`,
        '通信状況をご確認のうえ再度お試しください。'
      );
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Optional Browser Speech Recognition                                      */
  /* ------------------------------------------------------------------------ */

  function initVoiceButton() {
    const SpeechRec =
      window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (!SpeechRec) return;

    els.voiceBtn.classList.remove('hidden');

    els.voiceBtn.addEventListener('click', () => {
      if (state.isRecording && state.recognition) {
        state.recognition.stop();
        return;
      }

      const rec = new SpeechRec();
      rec.lang = 'ja-JP';
      rec.interimResults = false;
      rec.continuous = false;
      state.recognition = rec;
      state.isRecording = true;
      els.voiceBtn.classList.add('recording');
      els.voiceBtnLabel.textContent = '録音中…';

      rec.onresult = (event) => {
        const transcript = Array.from(event.results || [])
          .map((r) => (r[0] ? r[0].transcript : ''))
          .join(' ')
          .trim();
        if (transcript) {
          const existing = els.memoInput.value.trim();
          els.memoInput.value = existing ? `${existing}\n${transcript}` : transcript;
        }
      };

      rec.onerror = () => {
        state.isRecording = false;
        els.voiceBtn.classList.remove('recording');
        els.voiceBtnLabel.textContent = '音声入力';
      };

      rec.onend = () => {
        state.isRecording = false;
        els.voiceBtn.classList.remove('recording');
        els.voiceBtnLabel.textContent = '音声入力';
      };

      rec.start();
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Event Bindings & Boot                                                    */
  /* ------------------------------------------------------------------------ */

  function bindEvents() {
    els.tabCapture.addEventListener('click', () => switchTab('capture'));
    els.tabLibrary.addEventListener('click', () => switchTab('library'));

    els.openSettingsBtn.addEventListener('click', () => openSettingsModal());
    els.libOpenSettingsBtn.addEventListener('click', () =>
      openSettingsModal({ scrollToLibrary: true })
    );
    els.libGotoSettingsBtn.addEventListener('click', () =>
      openSettingsModal({ scrollToLibrary: true })
    );
    els.closeSettingsBtn.addEventListener('click', closeSettingsModal);
    els.settingsModal.addEventListener('click', (e) => {
      if (e.target === els.settingsModal) closeSettingsModal();
    });

    els.toggleTokenVisibilityBtn.addEventListener('click', () => {
      const isPassword = els.tokenInput.type === 'password';
      els.tokenInput.type = isPassword ? 'text' : 'password';
      els.toggleTokenVisibilityBtn.textContent = isPassword ? '隠す' : '表示';
    });

    els.testConnectionBtn.addEventListener('click', async () => {
      const gasUrl = els.gasUrlInput.value.trim();
      const token = els.tokenInput.value.trim();
      if (!gasUrl || !token) {
        showSettingsFeedback('error', 'URLとトークンの両方を入力してください。');
        return;
      }
      els.testConnectionBtn.disabled = true;
      els.testConnectionBtn.textContent = '確認中…';
      try {
        const res = await postToGas(gasUrl, { token, mode: 'ping' });
        const geminiNote = res.geminiConfigured ? 'Gemini有効' : 'Geminiキー未設定';
        const calilNote = res.calilConfigured ? 'カーリル有効' : 'カーリルキー未設定';
        showSettingsFeedback(
          'ok',
          `接続成功: フォルダ「${res.folderName || 'OK'}」（${geminiNote} / ${calilNote}）`
        );
      } catch (err) {
        showSettingsFeedback(
          'error',
          `接続失敗: ${err && err.message ? err.message : 'エラー'}`
        );
      } finally {
        els.testConnectionBtn.disabled = false;
        els.testConnectionBtn.textContent = '接続テスト';
      }
    });

    els.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const gasUrl = els.gasUrlInput.value.trim();
      const token = els.tokenInput.value.trim();
      if (!gasUrl || !token) {
        showSettingsFeedback('error', 'URLとトークンの両方を入力してください。');
        return;
      }
      saveSettings(gasUrl, token);
      closeSettingsModal();
      showStatus('ok', '設定を保存しました', '');
      if (state.activeTab === 'capture') {
        els.memoInput.focus();
      }
    });

    // Library Settings Modal listeners
    els.pwaLoadPrefBtn.addEventListener('click', handleLoadPrefLibraries);
    els.pwaPrefSelect.addEventListener('change', () => {
      els.pwaLibListFeedback.classList.add('hidden');
      renderPrefLibList();
    });
    els.pwaLibFilter.addEventListener('input', renderPrefLibList);
    els.pwaIncludeSpecialCheckbox.addEventListener('change', renderPrefLibList);
    els.pwaClearLibsBtn.addEventListener('click', () => {
      const libSettings = loadLibrarySettings();
      libSettings.selectedSystems = [];
      saveLibrarySettings(libSettings);
      renderSelectedLibsChips();
      renderPrefLibList();
      refreshLibraryTargetsUI();
    });

    els.clearShareBtn.addEventListener('click', () => {
      state.sharedUrl = '';
      state.sharedTitle = '';
      els.urlInput.value = '';
      els.titleInput.value = '';
      els.timestampInput.value = '';
      updatePreviewAndBadge();
    });

    els.searchSharedBookBtn.addEventListener('click', handleSearchSharedBook);

    els.toggleUrlEditorBtn.addEventListener('click', () => {
      const isHidden = els.urlEditorPanel.classList.toggle('hidden');
      els.toggleUrlEditorBtn.setAttribute('aria-expanded', String(!isHidden));
      if (!isHidden) {
        els.urlInput.focus();
      }
    });

    els.urlInput.addEventListener('input', updatePreviewAndBadge);
    els.titleInput.addEventListener('input', updatePreviewAndBadge);

    els.captureForm.addEventListener('submit', handleSubmit);
    els.memoInput.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    });

    els.libSearchForm.addEventListener('submit', handleLibrarySearchSubmit);

    els.retryQueueBtn.addEventListener('click', retryQueuedItems);
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  function init() {
    bindEvents();
    initVoiceButton();
    parseShareQueryParams();
    renderQueueBanner();
    refreshLibraryTargetsUI();
    renderRecentBooks();
    registerServiceWorker();

    const settings = loadSettings();
    const hasShareParams = Boolean(state.sharedUrl || state.sharedTitle || els.memoInput.value);
    if (!settings.gasUrl || !settings.token) {
      if (!hasShareParams) {
        openSettingsModal();
      }
    } else {
      els.memoInput.focus();
    }
  }

  init();
})();
