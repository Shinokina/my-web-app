(() => {
  "use strict";

  const STORAGE_KEY = "local_password_memo_vault_v1";
  const VAULT_VERSION = 1;
  const PBKDF2_ITERATIONS = 250000;
  const SALT_BYTES = 16;
  const IV_BYTES = 12;
  const MASKED_PASSWORD = "••••••••";

  const CHARSETS = {
    lower: "abcdefghijklmnopqrstuvwxyz",
    upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    digits: "0123456789",
    symbols: "!@#$%^&*()-_=+[]{};:,.?"
  };

  // 固定アイコンSVG（ユーザー入力は一切埋め込まない）
  const ICONS = {
    eye: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
    eyeOff: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`,
    copy: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
    edit: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`,
    chevronDown: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>`
  };

  // アプリ状態（復号済みデータはロック解除中のみメモリに保持）
  const state = {
    mode: "setup", // "setup" | "unlock"
    vaultKey: null,
    vaultSalt: null,
    vaultIterations: PBKDF2_ITERATIONS,
    entries: [],
    expandedIds: new Set(),
    revealedIds: new Set(),
    searchQuery: "",
    pendingConfirm: null,
    pendingBackup: null,
    toastTimer: null
  };

  // DOM要素参照
  const dom = {
    backupFileInput: document.getElementById("backup-file-input"),

    lockScreen: document.getElementById("lock-screen"),
    lockSubtitle: document.getElementById("lock-subtitle"),
    cryptoWarning: document.getElementById("crypto-warning"),
    lockForm: document.getElementById("lock-form"),
    masterPassword: document.getElementById("master-password"),
    masterPasswordConfirm: document.getElementById("master-password-confirm"),
    confirmPasswordGroup: document.getElementById("confirm-password-group"),
    setupHint: document.getElementById("setup-hint"),
    lockError: document.getElementById("lock-error"),
    lockSubmitBtn: document.getElementById("lock-submit-btn"),
    lockImportBackupBtn: document.getElementById("lock-import-backup-btn"),
    resetVaultArea: document.getElementById("reset-vault-area"),
    resetVaultBtn: document.getElementById("reset-vault-btn"),

    vaultScreen: document.getElementById("vault-screen"),
    addEntryBtn: document.getElementById("add-entry-btn"),
    lockBtn: document.getElementById("lock-btn"),
    searchInput: document.getElementById("search-input"),
    clearSearchBtn: document.getElementById("clear-search-btn"),
    entryCount: document.getElementById("entry-count"),
    exportBackupBtn: document.getElementById("export-backup-btn"),
    importBackupBtn: document.getElementById("import-backup-btn"),
    entriesList: document.getElementById("entries-list"),
    emptyState: document.getElementById("empty-state"),
    emptyStateTitle: document.getElementById("empty-state-title"),
    emptyStateDesc: document.getElementById("empty-state-desc"),
    emptyAddBtn: document.getElementById("empty-add-btn"),

    entryModal: document.getElementById("entry-modal"),
    entryModalTitle: document.getElementById("entry-modal-title"),
    closeEntryModalBtn: document.getElementById("close-entry-modal-btn"),
    cancelEntryBtn: document.getElementById("cancel-entry-btn"),
    entryForm: document.getElementById("entry-form"),
    entryId: document.getElementById("entry-id"),
    entryService: document.getElementById("entry-service"),
    entryUsername: document.getElementById("entry-username"),
    entryPassword: document.getElementById("entry-password"),
    entryMemo: document.getElementById("entry-memo"),
    entryFormError: document.getElementById("entry-form-error"),
    saveEntryBtn: document.getElementById("save-entry-btn"),

    genLength: document.getElementById("gen-length"),
    genLengthValue: document.getElementById("gen-length-value"),
    genSymbols: document.getElementById("gen-symbols"),
    generatePasswordBtn: document.getElementById("generate-password-btn"),

    restoreModal: document.getElementById("restore-modal"),
    closeRestoreModalBtn: document.getElementById("close-restore-modal-btn"),
    restoreFileInfo: document.getElementById("restore-file-info"),
    restoreOverwriteWarning: document.getElementById("restore-overwrite-warning"),
    restoreForm: document.getElementById("restore-form"),
    restorePassword: document.getElementById("restore-password"),
    restoreError: document.getElementById("restore-error"),
    restoreCancelBtn: document.getElementById("restore-cancel-btn"),
    restoreSubmitBtn: document.getElementById("restore-submit-btn"),

    confirmModal: document.getElementById("confirm-modal"),
    confirmModalTitle: document.getElementById("confirm-modal-title"),
    confirmModalMessage: document.getElementById("confirm-modal-message"),
    closeConfirmModalBtn: document.getElementById("close-confirm-modal-btn"),
    confirmCancelBtn: document.getElementById("confirm-cancel-btn"),
    confirmOkBtn: document.getElementById("confirm-ok-btn"),

    toast: document.getElementById("toast"),
    toastMessage: document.getElementById("toast-message")
  };

  /* ========================
     暗号化・復号ヘルパー
     ======================== */
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder();

  function isCryptoSupported() {
    return Boolean(window.crypto && window.crypto.subtle && window.crypto.getRandomValues);
  }

  function bytesToBase64(bytes) {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, chunk);
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function deriveAesKey(password, salt, iterations) {
    const baseKey = await window.crypto.subtle.importKey(
      "raw",
      textEncoder.encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );

    return window.crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt,
        iterations,
        hash: "SHA-256"
      },
      baseKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function createEncryptedRecord(entries, key, salt, iterations) {
    const iv = window.crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const plaintext = textEncoder.encode(
      JSON.stringify({
        version: VAULT_VERSION,
        entries
      })
    );

    const encryptedBuffer = await window.crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      plaintext
    );

    return {
      version: VAULT_VERSION,
      kdf: "PBKDF2",
      hash: "SHA-256",
      iterations,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer))
    };
  }

  function validateEncryptedRecord(obj) {
    if (!obj || typeof obj !== "object") {
      throw new Error("Invalid format");
    }
    if (
      typeof obj.salt !== "string" ||
      typeof obj.iv !== "string" ||
      typeof obj.ciphertext !== "string" ||
      typeof obj.iterations !== "number" ||
      !Number.isFinite(obj.iterations) ||
      obj.iterations < 1000
    ) {
      throw new Error("Missing required fields");
    }

    const salt = base64ToBytes(obj.salt);
    const iv = base64ToBytes(obj.iv);
    const ciphertext = base64ToBytes(obj.ciphertext);

    if (salt.length < 8 || iv.length < 8 || ciphertext.length < 16) {
      throw new Error("Invalid byte length");
    }

    return {
      record: {
        version: typeof obj.version === "number" ? obj.version : VAULT_VERSION,
        kdf: "PBKDF2",
        hash: "SHA-256",
        iterations: Math.floor(obj.iterations),
        salt: obj.salt,
        iv: obj.iv,
        ciphertext: obj.ciphertext
      },
      salt,
      iv,
      ciphertext
    };
  }

  async function decryptVaultPayload(rawString, password) {
    const parsedJson = JSON.parse(rawString);
    const { record, salt, iv, ciphertext } = validateEncryptedRecord(parsedJson);
    const key = await deriveAesKey(password, salt, record.iterations);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );

    const parsed = JSON.parse(textDecoder.decode(decryptedBuffer));
    if (!parsed || !Array.isArray(parsed.entries)) {
      throw new Error("Invalid vault payload");
    }

    return {
      key,
      salt,
      iterations: record.iterations,
      entries: parsed.entries
    };
  }

  function hasStoredVault() {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return false;
    }
  }

  async function persistVault() {
    if (!state.vaultKey || !state.vaultSalt) {
      throw new Error("Vault is locked");
    }
    const record = await createEncryptedRecord(
      state.entries,
      state.vaultKey,
      state.vaultSalt,
      state.vaultIterations
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    return record;
  }

  function generateEntryId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    const bytes = window.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* ========================
     パスワード自動生成
     ======================== */
  function secureRandomInt(max) {
    const maxUint32 = 0x100000000;
    const limit = maxUint32 - (maxUint32 % max);
    const buf = new Uint32Array(1);
    let value;
    do {
      window.crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % max;
  }

  function generateRandomPassword(length, includeSymbols) {
    const pools = [CHARSETS.lower, CHARSETS.upper, CHARSETS.digits];
    if (includeSymbols) {
      pools.push(CHARSETS.symbols);
    }

    const combined = pools.join("");
    const chars = [];

    for (const pool of pools) {
      chars.push(pool[secureRandomInt(pool.length)]);
    }

    while (chars.length < length) {
      chars.push(combined[secureRandomInt(combined.length)]);
    }

    for (let i = chars.length - 1; i > 0; i--) {
      const j = secureRandomInt(i + 1);
      const tmp = chars[i];
      chars[i] = chars[j];
      chars[j] = tmp;
    }

    return chars.join("");
  }

  /* ========================
     画面表示ヘルパー
     ======================== */
  function showAlert(el, message) {
    el.textContent = message;
    el.classList.remove("hidden");
  }

  function hideAlert(el) {
    el.textContent = "";
    el.classList.add("hidden");
  }

  function showToast(message) {
    dom.toastMessage.textContent = message;
    dom.toast.classList.add("show");
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    state.toastTimer = setTimeout(() => {
      dom.toast.classList.remove("show");
      state.toastTimer = null;
    }, 2200);
  }

  async function copyToClipboard(text, label) {
    if (!text) return;

    let copied = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      }
      document.body.removeChild(textarea);
    }

    if (copied) {
      showToast(label ? `${label}をコピーしました` : "コピーしました");
    } else {
      showToast("コピーに失敗しました");
    }
  }

  function setPasswordInputVisibility(inputEl, buttonEl, visible) {
    inputEl.type = visible ? "text" : "password";
    const eyeIcon = buttonEl.querySelector(".icon-eye");
    const eyeOffIcon = buttonEl.querySelector(".icon-eye-off");
    if (eyeIcon && eyeOffIcon) {
      eyeIcon.classList.toggle("hidden", visible);
      eyeOffIcon.classList.toggle("hidden", !visible);
    }
    buttonEl.setAttribute("aria-label", visible ? "パスワードを非表示" : "パスワードを表示");
  }

  function resetAllInputVisibilities(rootEl) {
    const buttons = rootEl.querySelectorAll(".toggle-visibility-btn");
    buttons.forEach((btn) => {
      const targetId = btn.getAttribute("data-target");
      const input = targetId ? document.getElementById(targetId) : null;
      if (input) {
        setPasswordInputVisibility(input, btn, false);
      }
    });
  }

  function readFileAsText(file) {
    if (typeof file.text === "function") {
      return file.text();
    }
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Read failed"));
      reader.readAsText(file);
    });
  }

  function formatBackupTimestamp(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return (
      `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
      `${pad(date.getHours())}${pad(date.getMinutes())}`
    );
  }

  /* ========================
     ロック・ロック解除
     ======================== */
  function configureLockScreen() {
    const exists = hasStoredVault();
    state.mode = exists ? "unlock" : "setup";

    dom.lockForm.reset();
    resetAllInputVisibilities(dom.lockScreen);
    hideAlert(dom.lockError);

    if (state.mode === "setup") {
      dom.lockSubtitle.textContent = "初回起動です。データを暗号化するためのマスターパスワードを設定してください。";
      dom.confirmPasswordGroup.classList.remove("hidden");
      dom.setupHint.classList.remove("hidden");
      dom.resetVaultArea.classList.add("hidden");
      dom.masterPassword.setAttribute("autocomplete", "new-password");
      dom.masterPassword.placeholder = "新しいマスターパスワード";
      dom.lockSubmitBtn.textContent = "マスターパスワードを設定して開始";
    } else {
      dom.lockSubtitle.textContent = "マスターパスワードを入力してロックを解除してください。";
      dom.confirmPasswordGroup.classList.add("hidden");
      dom.setupHint.classList.add("hidden");
      dom.resetVaultArea.classList.remove("hidden");
      dom.masterPassword.setAttribute("autocomplete", "current-password");
      dom.masterPassword.placeholder = "マスターパスワードを入力";
      dom.lockSubmitBtn.textContent = "ロック解除";
    }

    dom.vaultScreen.classList.add("hidden");
    dom.lockScreen.classList.remove("hidden");

    const supported = isCryptoSupported();
    dom.cryptoWarning.classList.toggle("hidden", supported);
    dom.lockSubmitBtn.disabled = !supported;
    dom.lockImportBackupBtn.disabled = !supported;

    if (supported) {
      setTimeout(() => dom.masterPassword.focus(), 30);
    }
  }

  function openVaultScreen() {
    dom.lockForm.reset();
    resetAllInputVisibilities(dom.lockScreen);
    hideAlert(dom.lockError);

    dom.lockScreen.classList.add("hidden");
    dom.vaultScreen.classList.remove("hidden");

    dom.searchInput.value = state.searchQuery;
    updateClearSearchButton();
    renderEntries();
  }

  function lockVault() {
    closeEntryModal();
    closeRestoreModal();
    closeConfirmModal();

    // メモリと画面上の復号データを破棄
    state.vaultKey = null;
    state.vaultSalt = null;
    state.entries = [];
    state.expandedIds.clear();
    state.revealedIds.clear();
    state.searchQuery = "";

    dom.entriesList.replaceChildren();
    dom.searchInput.value = "";
    dom.entryForm.reset();

    configureLockScreen();
  }

  async function handleLockSubmit(event) {
    event.preventDefault();
    if (!isCryptoSupported()) return;

    hideAlert(dom.lockError);
    const password = dom.masterPassword.value;

    if (!password) {
      showAlert(dom.lockError, "マスターパスワードを入力してください。");
      dom.masterPassword.focus();
      return;
    }

    if (state.mode === "setup") {
      if (password.length < 4) {
        showAlert(dom.lockError, "マスターパスワードは4文字以上で設定してください。");
        dom.masterPassword.focus();
        return;
      }
      const confirmPassword = dom.masterPasswordConfirm.value;
      if (password !== confirmPassword) {
        showAlert(dom.lockError, "確認用パスワードが一致しません。");
        dom.masterPasswordConfirm.focus();
        return;
      }

      dom.lockSubmitBtn.disabled = true;
      dom.lockSubmitBtn.textContent = "暗号化キーを生成中...";

      try {
        const salt = window.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
        const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);

        state.vaultKey = key;
        state.vaultSalt = salt;
        state.vaultIterations = PBKDF2_ITERATIONS;
        state.entries = [];
        state.expandedIds.clear();
        state.revealedIds.clear();

        await persistVault();
        openVaultScreen();
      } catch {
        state.vaultKey = null;
        state.vaultSalt = null;
        showAlert(dom.lockError, "保存の初期化に失敗しました。ブラウザの保存設定をご確認ください。");
        dom.lockSubmitBtn.disabled = false;
        dom.lockSubmitBtn.textContent = "マスターパスワードを設定して開始";
      }
      return;
    }

    // ロック解除モード
    dom.lockSubmitBtn.disabled = true;
    dom.lockSubmitBtn.textContent = "復号中...";

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        configureLockScreen();
        return;
      }

      const decrypted = await decryptVaultPayload(raw, password);
      state.vaultKey = decrypted.key;
      state.vaultSalt = decrypted.salt;
      state.vaultIterations = decrypted.iterations;
      state.entries = decrypted.entries;
      state.expandedIds.clear();
      state.revealedIds.clear();

      openVaultScreen();
    } catch {
      showAlert(dom.lockError, "パスワードが違います");
      dom.lockSubmitBtn.disabled = false;
      dom.lockSubmitBtn.textContent = "ロック解除";
      dom.masterPassword.select();
      dom.masterPassword.focus();
    }
  }

  /* ========================
     バックアップ書き出し・読み込み
     ======================== */
  async function handleExportBackup() {
    if (!state.vaultKey || !state.vaultSalt) return;

    dom.exportBackupBtn.disabled = true;
    try {
      // 最新のデータを暗号化したままJSONファイルとして書き出す
      const encryptedRecord = await createEncryptedRecord(
        state.entries,
        state.vaultKey,
        state.vaultSalt,
        state.vaultIterations
      );
      const backupPayload = {
        app: "password-memo-backup",
        exportedAt: new Date().toISOString(),
        ...encryptedRecord
      };

      const jsonText = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonText], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `password-backup-${formatBackupTimestamp(new Date())}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("暗号化バックアップを書き出しました");
    } catch {
      showToast("バックアップの書き出しに失敗しました");
    } finally {
      dom.exportBackupBtn.disabled = false;
    }
  }

  function triggerBackupFilePicker() {
    if (!isCryptoSupported()) return;
    dom.backupFileInput.value = "";
    dom.backupFileInput.click();
  }

  async function handleBackupFileSelected(event) {
    const file = event.target.files && event.target.files[0];
    dom.backupFileInput.value = "";
    if (!file) return;

    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text);
      const { record } = validateEncryptedRecord(parsed);

      state.pendingBackup = {
        fileName: file.name,
        normalizedJson: JSON.stringify(record)
      };

      openRestoreModal();
    } catch {
      showToast("バックアップファイルの形式が正しくありません");
    }
  }

  function openRestoreModal() {
    if (!state.pendingBackup) return;

    hideAlert(dom.restoreError);
    dom.restoreForm.reset();
    resetAllInputVisibilities(dom.restoreModal);

    dom.restoreFileInfo.textContent = `選択したファイル：${state.pendingBackup.fileName}（暗号化データ）`;
    dom.restoreOverwriteWarning.classList.toggle("hidden", !hasStoredVault());
    dom.restoreSubmitBtn.disabled = false;
    dom.restoreSubmitBtn.textContent = "復元する";

    dom.restoreModal.classList.remove("hidden");
    setTimeout(() => dom.restorePassword.focus(), 30);
  }

  function closeRestoreModal() {
    dom.restoreModal.classList.add("hidden");
    dom.restoreForm.reset();
    resetAllInputVisibilities(dom.restoreModal);
    hideAlert(dom.restoreError);
    state.pendingBackup = null;
  }

  async function handleRestoreSubmit(event) {
    event.preventDefault();
    if (!state.pendingBackup) return;

    hideAlert(dom.restoreError);
    const password = dom.restorePassword.value;

    if (!password) {
      showAlert(dom.restoreError, "マスターパスワードを入力してください。");
      dom.restorePassword.focus();
      return;
    }

    dom.restoreSubmitBtn.disabled = true;
    dom.restoreSubmitBtn.textContent = "復号して復元中...";

    try {
      const decrypted = await decryptVaultPayload(
        state.pendingBackup.normalizedJson,
        password
      );

      // 復号に成功した場合のみ保存データを置き換える
      localStorage.setItem(STORAGE_KEY, state.pendingBackup.normalizedJson);

      state.vaultKey = decrypted.key;
      state.vaultSalt = decrypted.salt;
      state.vaultIterations = decrypted.iterations;
      state.entries = decrypted.entries;
      state.expandedIds.clear();
      state.revealedIds.clear();
      state.searchQuery = "";

      closeRestoreModal();
      openVaultScreen();
      showToast("バックアップから復元しました");
    } catch {
      showAlert(dom.restoreError, "パスワードが違います");
      dom.restoreSubmitBtn.disabled = false;
      dom.restoreSubmitBtn.textContent = "復元する";
      dom.restorePassword.select();
      dom.restorePassword.focus();
    }
  }

  /* ========================
     一覧の描画
     ======================== */
  function getFilteredEntries() {
    const query = state.searchQuery.trim().toLowerCase();
    const sorted = [...state.entries].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!query) return sorted;
    return sorted.filter((entry) => entry.service.toLowerCase().includes(query));
  }

  function updateClearSearchButton() {
    dom.clearSearchBtn.classList.toggle("hidden", dom.searchInput.value.length === 0);
  }

  function createChipButton({ iconHtml, text, ariaLabel, extraClass = "", onClick }) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip-btn ${extraClass}`.trim();
    btn.setAttribute("aria-label", ariaLabel || text);
    btn.title = ariaLabel || text;

    const iconWrap = document.createElement("span");
    iconWrap.innerHTML = iconHtml;
    iconWrap.style.display = "inline-flex";

    const labelSpan = document.createElement("span");
    labelSpan.textContent = text;

    btn.append(iconWrap, labelSpan);
    btn.addEventListener("click", onClick);
    return btn;
  }

  function buildEntryCard(entry) {
    const isExpanded = state.expandedIds.has(entry.id);
    const detailsId = `entry-details-${entry.id}`;

    const card = document.createElement("article");
    card.className = "entry-card";
    if (isExpanded) {
      card.classList.add("is-expanded");
    }
    card.dataset.entryId = entry.id;

    // アコーディオン開閉ヘッダー（初期状態はサービス名と開閉アイコンのみ表示）
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "entry-accordion-trigger";
    trigger.setAttribute("aria-expanded", String(isExpanded));
    trigger.setAttribute("aria-controls", detailsId);

    const serviceWrap = document.createElement("span");
    serviceWrap.className = "entry-service-wrap";

    const avatar = document.createElement("span");
    avatar.className = "entry-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = (entry.service.trim().charAt(0) || "？").toUpperCase();

    const title = document.createElement("span");
    title.className = "entry-service";
    title.textContent = entry.service;

    serviceWrap.append(avatar, title);

    const chevron = document.createElement("span");
    chevron.className = "entry-chevron";
    chevron.setAttribute("aria-hidden", "true");
    chevron.innerHTML = ICONS.chevronDown;

    trigger.append(serviceWrap, chevron);
    card.appendChild(trigger);

    // 詳細エリア（クリックで展開）
    const details = document.createElement("div");
    details.id = detailsId;
    details.className = "entry-details";
    if (!isExpanded) {
      details.classList.add("hidden");
    }

    // 項目グリッド（ユーザー名・パスワード）
    const fields = document.createElement("div");
    fields.className = "entry-fields";

    // ユーザー名欄
    const userField = document.createElement("div");
    userField.className = "entry-field";

    const userLabel = document.createElement("span");
    userLabel.className = "entry-field-label";
    userLabel.textContent = "ユーザー名 / メールアドレス";

    const userRow = document.createElement("div");
    userRow.className = "entry-field-row";

    const userValue = document.createElement("span");
    userValue.className = "entry-field-value";
    if (entry.username) {
      userValue.textContent = entry.username;
      userValue.title = entry.username;
    } else {
      userValue.textContent = "未設定";
      userValue.classList.add("is-empty");
    }

    const userActions = document.createElement("div");
    userActions.className = "entry-field-actions";
    if (entry.username) {
      userActions.appendChild(
        createChipButton({
          iconHtml: ICONS.copy,
          text: "コピー",
          ariaLabel: "ユーザー名をコピー",
          onClick: () => copyToClipboard(entry.username, "ユーザー名")
        })
      );
    }

    userRow.append(userValue, userActions);
    userField.append(userLabel, userRow);

    // パスワード欄
    const passField = document.createElement("div");
    passField.className = "entry-field";

    const passLabel = document.createElement("span");
    passLabel.className = "entry-field-label";
    passLabel.textContent = "パスワード";

    const passRow = document.createElement("div");
    passRow.className = "entry-field-row";

    const isRevealed = state.revealedIds.has(entry.id);
    const passValue = document.createElement("span");
    passValue.className = "entry-field-value is-password";
    if (isRevealed) {
      passValue.textContent = entry.password;
      passValue.classList.add("is-revealed");
    } else {
      passValue.textContent = MASKED_PASSWORD;
    }

    const passActions = document.createElement("div");
    passActions.className = "entry-field-actions";

    function setPasswordRevealed(revealed) {
      const iconWrap = toggleBtn.firstElementChild;
      const labelSpan = toggleBtn.lastElementChild;
      if (revealed) {
        state.revealedIds.add(entry.id);
        passValue.textContent = entry.password;
        passValue.classList.add("is-revealed");
        if (iconWrap) iconWrap.innerHTML = ICONS.eyeOff;
        if (labelSpan) labelSpan.textContent = "隠す";
        toggleBtn.setAttribute("aria-label", "パスワードを非表示");
        toggleBtn.title = "パスワードを非表示";
      } else {
        state.revealedIds.delete(entry.id);
        passValue.textContent = MASKED_PASSWORD;
        passValue.classList.remove("is-revealed");
        if (iconWrap) iconWrap.innerHTML = ICONS.eye;
        if (labelSpan) labelSpan.textContent = "表示";
        toggleBtn.setAttribute("aria-label", "パスワードを表示");
        toggleBtn.title = "パスワードを表示";
      }
    }

    const toggleBtn = createChipButton({
      iconHtml: isRevealed ? ICONS.eyeOff : ICONS.eye,
      text: isRevealed ? "隠す" : "表示",
      ariaLabel: isRevealed ? "パスワードを非表示" : "パスワードを表示",
      onClick: () => setPasswordRevealed(!state.revealedIds.has(entry.id))
    });

    const copyPassBtn = createChipButton({
      iconHtml: ICONS.copy,
      text: "コピー",
      ariaLabel: "パスワードをコピー",
      onClick: () => copyToClipboard(entry.password, "パスワード")
    });

    passActions.append(toggleBtn, copyPassBtn);
    passRow.append(passValue, passActions);
    passField.append(passLabel, passRow);

    fields.append(userField, passField);
    details.appendChild(fields);

    // メモ欄（任意）
    if (entry.memo && entry.memo.trim().length > 0) {
      const memoBox = document.createElement("div");
      memoBox.className = "entry-memo";

      const memoLabel = document.createElement("span");
      memoLabel.className = "entry-field-label";
      memoLabel.textContent = "メモ";

      const memoText = document.createElement("p");
      memoText.className = "entry-memo-text";
      memoText.textContent = entry.memo;

      memoBox.append(memoLabel, memoText);
      details.appendChild(memoBox);
    }

    // 編集・削除ボタン（詳細パネル内に配置）
    const cardActions = document.createElement("div");
    cardActions.className = "entry-card-actions";
    cardActions.append(
      createChipButton({
        iconHtml: ICONS.edit,
        text: "編集",
        ariaLabel: `${entry.service}を編集`,
        onClick: () => openEntryModal(entry)
      }),
      createChipButton({
        iconHtml: ICONS.trash,
        text: "削除",
        ariaLabel: `${entry.service}を削除`,
        extraClass: "chip-btn-danger",
        onClick: () => promptDeleteEntry(entry)
      })
    );
    details.appendChild(cardActions);

    card.appendChild(details);

    // サービス名クリックで詳細を開閉
    trigger.addEventListener("click", () => {
      const nowExpanded = !state.expandedIds.has(entry.id);
      if (nowExpanded) {
        state.expandedIds.add(entry.id);
      } else {
        state.expandedIds.delete(entry.id);
        // 閉じたらパスワード表示も安全のため伏せ字に戻す
        setPasswordRevealed(false);
      }
      card.classList.toggle("is-expanded", nowExpanded);
      trigger.setAttribute("aria-expanded", String(nowExpanded));
      details.classList.toggle("hidden", !nowExpanded);
    });

    return card;
  }

  function renderEntries() {
    const total = state.entries.length;
    const filtered = getFilteredEntries();
    const hasQuery = state.searchQuery.trim().length > 0;

    dom.entryCount.textContent = hasQuery ? `${filtered.length} / ${total}件` : `${total}件`;
    dom.entriesList.replaceChildren();

    if (filtered.length === 0) {
      dom.emptyState.classList.remove("hidden");
      if (total === 0) {
        dom.emptyStateTitle.textContent = "まだ登録がありません";
        dom.emptyStateDesc.textContent = "「新規追加」ボタンから最初のアカウント情報を登録してください。";
        dom.emptyAddBtn.classList.remove("hidden");
      } else {
        dom.emptyStateTitle.textContent = "該当するサービスが見つかりません";
        dom.emptyStateDesc.textContent = `「${state.searchQuery.trim()}」に一致する項目はありません。`;
        dom.emptyAddBtn.classList.add("hidden");
      }
      return;
    }

    dom.emptyState.classList.add("hidden");
    const fragment = document.createDocumentFragment();
    for (const entry of filtered) {
      fragment.appendChild(buildEntryCard(entry));
    }
    dom.entriesList.appendChild(fragment);
  }

  /* ========================
     追加・編集モーダル
     ======================== */
  function openEntryModal(entry = null) {
    hideAlert(dom.entryFormError);
    dom.entryForm.reset();
    resetAllInputVisibilities(dom.entryModal);

    dom.genLength.value = "16";
    dom.genLengthValue.textContent = "16";
    dom.genSymbols.checked = true;

    if (entry) {
      dom.entryModalTitle.textContent = "項目を編集";
      dom.saveEntryBtn.textContent = "更新する";
      dom.entryId.value = entry.id;
      dom.entryService.value = entry.service;
      dom.entryUsername.value = entry.username || "";
      dom.entryPassword.value = entry.password;
      dom.entryMemo.value = entry.memo || "";
    } else {
      dom.entryModalTitle.textContent = "新規追加";
      dom.saveEntryBtn.textContent = "保存する";
      dom.entryId.value = "";
    }

    dom.entryModal.classList.remove("hidden");
    setTimeout(() => dom.entryService.focus(), 30);
  }

  function closeEntryModal() {
    dom.entryModal.classList.add("hidden");
    dom.entryForm.reset();
    resetAllInputVisibilities(dom.entryModal);
    hideAlert(dom.entryFormError);
  }

  async function handleEntryFormSubmit(event) {
    event.preventDefault();
    hideAlert(dom.entryFormError);

    const id = dom.entryId.value.trim();
    const service = dom.entryService.value.trim();
    const username = dom.entryUsername.value.trim();
    const password = dom.entryPassword.value;
    const memo = dom.entryMemo.value.trim();

    if (!service) {
      showAlert(dom.entryFormError, "サービス名を入力してください。");
      dom.entryService.focus();
      return;
    }

    if (!password) {
      showAlert(dom.entryFormError, "パスワードを入力してください。");
      dom.entryPassword.focus();
      return;
    }

    const previousEntries = [...state.entries];
    const now = Date.now();

    if (id) {
      state.entries = state.entries.map((item) =>
        item.id === id
          ? { ...item, service, username, password, memo, updatedAt: now }
          : item
      );
    } else {
      state.entries = [
        {
          id: generateEntryId(),
          service,
          username,
          password,
          memo,
          updatedAt: now
        },
        ...state.entries
      ];
    }

    dom.saveEntryBtn.disabled = true;
    try {
      await persistVault();
      closeEntryModal();
      renderEntries();
      showToast(id ? "項目を更新しました" : "項目を追加しました");
    } catch {
      state.entries = previousEntries;
      showAlert(dom.entryFormError, "データの暗号化保存に失敗しました。保存領域の空き容量をご確認ください。");
    } finally {
      dom.saveEntryBtn.disabled = false;
    }
  }

  /* ========================
     確認モーダル
     ======================== */
  function openConfirmModal({ title, message, okLabel, onConfirm }) {
    dom.confirmModalTitle.textContent = title;
    dom.confirmModalMessage.textContent = message;
    dom.confirmOkBtn.textContent = okLabel;
    state.pendingConfirm = onConfirm;
    dom.confirmModal.classList.remove("hidden");
    setTimeout(() => dom.confirmCancelBtn.focus(), 30);
  }

  function closeConfirmModal() {
    dom.confirmModal.classList.add("hidden");
    state.pendingConfirm = null;
  }

  function promptDeleteEntry(entry) {
    openConfirmModal({
      title: "項目を削除",
      message: `「${entry.service}」を削除しますか？この操作は取り消せません。`,
      okLabel: "削除する",
      onConfirm: async () => {
        const previousEntries = [...state.entries];
        state.entries = state.entries.filter((item) => item.id !== entry.id);
        state.expandedIds.delete(entry.id);
        state.revealedIds.delete(entry.id);
        try {
          await persistVault();
          closeConfirmModal();
          renderEntries();
          showToast("項目を削除しました");
        } catch {
          state.entries = previousEntries;
          closeConfirmModal();
          showToast("削除の保存に失敗しました");
        }
      }
    });
  }

  function promptResetVault() {
    openConfirmModal({
      title: "データを初期化",
      message: "ブラウザに保存されているすべての暗号化データを削除し、マスターパスワードを最初から設定し直します。よろしいですか？",
      okLabel: "初期化する",
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEY);
        closeConfirmModal();
        configureLockScreen();
        showToast("データを初期化しました");
      }
    });
  }

  /* ========================
     PWA（オフライン対応）登録
     ======================== */
  function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const isSecureOrigin =
      window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!isSecureOrigin) return;

    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch(() => {
        // ローカルファイル直接起動時などは無視
      });
    });
  }

  /* ========================
     イベント設定・初期化
     ======================== */
  function bindEvents() {
    // ロック画面
    dom.lockForm.addEventListener("submit", handleLockSubmit);
    dom.lockImportBackupBtn.addEventListener("click", triggerBackupFilePicker);
    dom.resetVaultBtn.addEventListener("click", promptResetVault);

    // ヘッダー・バックアップ操作
    dom.addEntryBtn.addEventListener("click", () => openEntryModal());
    dom.emptyAddBtn.addEventListener("click", () => openEntryModal());
    dom.lockBtn.addEventListener("click", lockVault);
    dom.exportBackupBtn.addEventListener("click", handleExportBackup);
    dom.importBackupBtn.addEventListener("click", triggerBackupFilePicker);
    dom.backupFileInput.addEventListener("change", handleBackupFileSelected);

    // 検索
    dom.searchInput.addEventListener("input", () => {
      state.searchQuery = dom.searchInput.value;
      updateClearSearchButton();
      renderEntries();
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      dom.searchInput.value = "";
      state.searchQuery = "";
      updateClearSearchButton();
      renderEntries();
      dom.searchInput.focus();
    });

    // 追加・編集モーダル
    dom.entryForm.addEventListener("submit", handleEntryFormSubmit);
    dom.closeEntryModalBtn.addEventListener("click", closeEntryModal);
    dom.cancelEntryBtn.addEventListener("click", closeEntryModal);
    dom.entryModal.addEventListener("click", (e) => {
      if (e.target === dom.entryModal) closeEntryModal();
    });

    // パスワード自動生成
    dom.genLength.addEventListener("input", () => {
      dom.genLengthValue.textContent = dom.genLength.value;
    });

    dom.generatePasswordBtn.addEventListener("click", () => {
      const length = parseInt(dom.genLength.value, 10) || 16;
      const includeSymbols = dom.genSymbols.checked;
      dom.entryPassword.value = generateRandomPassword(length, includeSymbols);

      const toggleBtn = dom.entryModal.querySelector('.toggle-visibility-btn[data-target="entry-password"]');
      if (toggleBtn) {
        setPasswordInputVisibility(dom.entryPassword, toggleBtn, true);
      }
      showToast("パスワードを自動生成しました");
    });

    // バックアップ復元モーダル
    dom.restoreForm.addEventListener("submit", handleRestoreSubmit);
    dom.closeRestoreModalBtn.addEventListener("click", closeRestoreModal);
    dom.restoreCancelBtn.addEventListener("click", closeRestoreModal);
    dom.restoreModal.addEventListener("click", (e) => {
      if (e.target === dom.restoreModal) closeRestoreModal();
    });

    // 確認モーダル
    dom.closeConfirmModalBtn.addEventListener("click", closeConfirmModal);
    dom.confirmCancelBtn.addEventListener("click", closeConfirmModal);
    dom.confirmOkBtn.addEventListener("click", () => {
      if (typeof state.pendingConfirm === "function") {
        state.pendingConfirm();
      }
    });
    dom.confirmModal.addEventListener("click", (e) => {
      if (e.target === dom.confirmModal) closeConfirmModal();
    });

    // パスワード入力欄の表示切替
    document.querySelectorAll(".toggle-visibility-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.getAttribute("data-target");
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) return;
        const willShow = input.type === "password";
        setPasswordInputVisibility(input, btn, willShow);
      });
    });

    // Escキーで開いているモーダルを閉じる
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!dom.confirmModal.classList.contains("hidden")) {
        closeConfirmModal();
      } else if (!dom.restoreModal.classList.contains("hidden")) {
        closeRestoreModal();
      } else if (!dom.entryModal.classList.contains("hidden")) {
        closeEntryModal();
      }
    });
  }

  function init() {
    bindEvents();
    configureLockScreen();
    registerServiceWorker();
  }

  init();
})();
