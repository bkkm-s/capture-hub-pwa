(() => {
  'use strict';

  const SETTINGS_KEY = 'hub_settings_v1';
  const QUEUE_KEY = 'hub_offline_queue_v1';

  const els = {
    sourceBadge: document.getElementById('source-badge'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    queueBanner: document.getElementById('queue-banner'),
    queueCountText: document.getElementById('queue-count-text'),
    retryQueueBtn: document.getElementById('retry-queue-btn'),
    sharePreview: document.getElementById('share-preview'),
    clearShareBtn: document.getElementById('clear-share-btn'),
    previewTitle: document.getElementById('preview-title'),
    previewUrl: document.getElementById('preview-url'),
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
    settingsModal: document.getElementById('settings-modal'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    settingsForm: document.getElementById('settings-form'),
    gasUrlInput: document.getElementById('gas-url-input'),
    tokenInput: document.getElementById('token-input'),
    toggleTokenVisibilityBtn: document.getElementById('toggle-token-visibility-btn'),
    testConnectionBtn: document.getElementById('test-connection-btn'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    settingsFeedback: document.getElementById('settings-feedback'),
  };

  let state = {
    sharedUrl: '',
    sharedTitle: '',
    isSubmitting: false,
    recognition: null,
    isRecording: false,
  };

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

    // Some Android apps repeat the page/video title inside both `title` and `text`.
    if (title && text === title) {
      text = '';
    }

    // If only `text` had a title-like label alongside URL and `title` was blank, keep `text` in memo
    // or promote cleanly if URL is present.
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
      default:
        return 'Memo';
    }
  }

  function updatePreviewAndBadge() {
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
    } else {
      els.sharePreview.classList.add('hidden');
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
  /* Network / GAS API                                                        */
  /* ------------------------------------------------------------------------ */

  async function postToGas(gasUrl, payload) {
    // Use text/plain;charset=utf-8 to avoid browser CORS preflight (OPTIONS) rejected by GAS.
    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });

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

  function openSettingsModal() {
    const current = loadSettings();
    els.gasUrlInput.value = current.gasUrl;
    els.tokenInput.value = current.token;
    els.settingsFeedback.classList.add('hidden');
    els.settingsModal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add('hidden');
  }

  function showSettingsFeedback(kind, msg) {
    els.settingsFeedback.classList.remove('hidden', 'ok', 'error');
    els.settingsFeedback.classList.add(kind);
    els.settingsFeedback.textContent = msg;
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
    els.openSettingsBtn.addEventListener('click', openSettingsModal);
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
        showSettingsFeedback(
          'ok',
          `接続成功: フォルダ「${res.folderName || 'OK'}」（${geminiNote}）`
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
      showStatus('ok', '接続設定を保存しました', '');
      els.memoInput.focus();
    });

    els.clearShareBtn.addEventListener('click', () => {
      state.sharedUrl = '';
      state.sharedTitle = '';
      els.urlInput.value = '';
      els.titleInput.value = '';
      els.timestampInput.value = '';
      updatePreviewAndBadge();
    });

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
    registerServiceWorker();

    const settings = loadSettings();
    if (!settings.gasUrl || !settings.token) {
      openSettingsModal();
    } else {
      els.memoInput.focus();
    }
  }

  init();
})();
