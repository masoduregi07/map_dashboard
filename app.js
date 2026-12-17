    /* ===== 알림 · 확인 · 입력 창 (브라우저 기본 alert/confirm/prompt 대신) =====
       uiAlert(메시지, {title})                       → Promise<void>
       uiConfirm(메시지, {title, okLabel, tone})      → Promise<boolean>   tone: 'danger'이면 빨간 확인 단추
       uiDeleteCard(대상, 설명, {title, okLabel})     → Promise<boolean>   많이 지워지는 삭제용 중앙 카드 (하나씩 지우는 것은 inlineConfirm 말풍선)
       uiPrompt(메시지, 기본값, {title, okLabel, placeholder}) → Promise<string|null>
       Enter = 확인, Esc = 취소. 여러 개가 겹치면 차례대로 띄움. */
    const uiDialogQueue = [];
    let uiDialogOpen = false;
    function uiDialog(kind, message, opts = {}) {
      return new Promise(resolve => { uiDialogQueue.push({ kind, message, opts, resolve }); if (!uiDialogOpen) uiDialogNext(); });
    }
    function uiAlert(message, opts) { return uiDialog('alert', message, opts); }
    function uiConfirm(message, opts) { return uiDialog('confirm', message, opts); }
    function uiDeleteCard(target, message, opts) { return uiDialog('confirm', message, { okLabel: '삭제', tone: 'danger', ...opts, card: true, target }); }
    function uiPrompt(message, value = '', opts = {}) { return uiDialog('prompt', message, { ...opts, value }); }
    function uiDialogNext() {
      const job = uiDialogQueue.shift();
      if (!job) { uiDialogOpen = false; return; }
      uiDialogOpen = true;
      const { kind, message, opts, resolve } = job;
      const wrap = document.createElement('div');
      wrap.className = 'ui-dialog' + (opts.card ? ' is-card' : '');
      wrap.innerHTML = `<div class="ui-dialog-backdrop"></div>
        <div class="ui-dialog-panel" role="${kind === 'alert' ? 'alertdialog' : 'dialog'}" aria-modal="true">
          ${opts.card ? '<div class="ui-dialog-icon"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,48H180V36A28,28,0,0,0,152,8H104A28,28,0,0,0,76,36V48H40a12,12,0,0,0,0,24h4V208a20,20,0,0,0,20,20H192a20,20,0,0,0,20-20V72h4a12,12,0,0,0,0-24ZM100,36a4,4,0,0,1,4-4h48a4,4,0,0,1,4,4V48H100Zm88,168H68V72H188ZM116,104v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Zm48,0v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Z"/></svg></div>' : ''}
          ${opts.title ? '<h3 class="ui-dialog-title"></h3>' : ''}
          ${opts.target ? '<p class="ui-dialog-target"></p>' : ''}
          <p class="ui-dialog-msg"></p>
          ${kind === 'prompt' ? '<input type="text" class="ui-dialog-input" spellcheck="false">' : ''}
          <div class="ui-dialog-btns">
            ${kind === 'alert' ? '' : '<button type="button" data-v="n">' + (opts.cancelLabel || '취소') + '</button>'}
            <button type="button" data-v="y" class="is-primary${opts.tone === 'danger' ? ' is-danger' : ''}">${opts.okLabel || '확인'}</button>
          </div>
        </div>`;
      if (opts.title) wrap.querySelector('.ui-dialog-title').textContent = opts.title;
      if (opts.target) wrap.querySelector('.ui-dialog-target').textContent = opts.target;
      wrap.querySelector('.ui-dialog-msg').textContent = String(message ?? '');
      const input = wrap.querySelector('.ui-dialog-input');
      if (input) { input.value = opts.value ?? ''; if (opts.placeholder) input.placeholder = opts.placeholder; }
      document.body.appendChild(wrap);
      let prevFocus = document.activeElement;
      Promise.resolve().then(() => { prevFocus = document.activeElement !== document.body ? document.activeElement : prevFocus; (input || wrap.querySelector('[data-v="y"]')).focus(); if (input) input.select(); });
      const done = ok => {
        document.removeEventListener('keydown', onKey, true);
        wrap.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') { try { prevFocus.focus(); } catch (e) {} }
        resolve(kind === 'alert' ? undefined : kind === 'confirm' ? ok : (ok ? input.value : null));
        uiDialogNext();
      };
      const onKey = e => {
        if (e.isComposing) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(kind === 'alert'); }
        else if (e.key === 'Enter' && !(e.target && e.target.matches && e.target.matches('button[data-v="n"]'))) { e.preventDefault(); e.stopPropagation(); done(true); }
        else if (e.key === 'Tab') {   // 창 안에서만 이동
          const f = [...wrap.querySelectorAll('input,button')]; const i = f.indexOf(document.activeElement);
          e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
        }
      };
      document.addEventListener('keydown', onKey, true);
      wrap.addEventListener('mousedown', e => e.stopPropagation());
      wrap.addEventListener('click', e => {
        e.stopPropagation();
        const b = e.target.closest('button[data-v]');
        if (b) done(b.dataset.v === 'y');
        else if (e.target.classList.contains('ui-dialog-backdrop') && (kind === 'alert' || opts.card)) done(kind === 'alert');   // 카드: 바깥을 누르면 취소
      });
    }

    /* ===== 입력 필요 표시: 칸을 분홍색으로 + 칸 아래 미니 창 (값을 넣을 때까지 유지) =====
       fieldHint(입력칸, 메시지, 확인함수?)  확인함수가 true를 돌려줄 때 사라짐 (기본: 값이 비어 있지 않으면) */
    function fieldHint(el, msg, isOk) {
      if (!el) return;
      const ok = isOk || (v => String(v).trim() !== '');
      const host = el.closest('.em-field') || el.parentElement;
      fieldHintClear(el);
      el.classList.add('field-need');
      const tip = document.createElement('div');
      tip.className = 'field-hint';
      tip.setAttribute('role', 'alert');
      tip.textContent = msg;
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(tip);
      const r = el.getBoundingClientRect(), hr = host.getBoundingClientRect();
      tip.style.left = (r.left - hr.left) + 'px';
      tip.style.top = (r.bottom - hr.top + 6) + 'px';
      requestAnimationFrame(() => tip.classList.add('is-in'));
      const onInput = () => { if (ok(el.value)) fieldHintClear(el); };
      el._fieldHint = { tip, onInput };
      el.addEventListener('input', onInput);
    }
    function fieldHintClear(el) {
      const h = el && el._fieldHint; if (!h) return;
      el.removeEventListener('input', h.onInput);
      h.tip.remove();
      el.classList.remove('field-need');
      el._fieldHint = null;
    }
    function fieldHintClearAll(root) {
      (root || document).querySelectorAll('.field-need').forEach(fieldHintClear);
    }

    // 저장: 실패해도(저장 공간 부족 등) 멈추지 않고 화면에 알려줌
    let storeWarnAt = 0;
    function storeSet(key, value) {
      try { localStorage.setItem(key, value); return true; }
      catch (e) {
        const now = Date.now();
        if (now - storeWarnAt > 8000) {
          storeWarnAt = now;
          setTimeout(() => uiAlert('저장 실패 — 브라우저 저장 공간이 가득 찼을 수 있음.\n방금 바꾼 내용은 새로고침하면 사라짐.\n백업 파일을 받고, 쓰지 않는 캘린더 데이터를 지우기.', { title: '저장 안 됨', tone: 'danger' }), 0);
        }
        return false;
      }
    }
    const dayKeyMap = { 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri' };
    let currentSelectedDay = 'mon';
    let isMemoPinned = false;
    let isTargetDoneForAdd = false;
    
    const TABS_KEY = 'custom_dashboard_tabs_v3';
    const OLD_DB_KEY = 'custom_list_map_data';
    const KAKAO_API_KEY_STORAGE = 'kakao_rest_api_key_v1';

    // 탭 옆 숫자: 탭마다 진행 중(완료 안 된) 항목 수
    function updateTabCounts() {
      document.querySelectorAll('.tab-count[data-count-for]').forEach(el => {
        const tab = tabsData.find(t => t.id === el.dataset.countFor);
        el.textContent = tab ? (tab.tasks || []).filter(t => !t.isDone && !t.isWaiting).length : 0;   // 작업 대기는 빼고 셈 (왼쪽 목록 개수와 같게)
      });
    }

    // 탭 아이콘 (Phosphor Bold): 탭 이름 → 그림
    const TAB_ICON = {
      '아파트': '<path d="M240,204h-4V76a12,12,0,0,0-12-12H188V40a12,12,0,0,0-12-12H80A12,12,0,0,0,68,40v60H32a12,12,0,0,0-12,12v92H16a12,12,0,0,0,0,24H240a12,12,0,0,0,0-24ZM44,124H80a12,12,0,0,0,12-12V52h72V76a12,12,0,0,0,12,12h36V204H148V176a4,4,0,0,0-4-4H112a4,4,0,0,0-4,4v28H44Zm64-48a12,12,0,0,1,12-12h16a12,12,0,0,1,0,24H120A12,12,0,0,1,108,76Zm0,36a12,12,0,0,1,12-12h16a12,12,0,0,1,0,24H120A12,12,0,0,1,108,112Zm52,0a12,12,0,0,1,12-12h16a12,12,0,0,1,0,24H172A12,12,0,0,1,160,112ZM96,148a12,12,0,0,1-12,12H68a12,12,0,0,1,0-24H84A12,12,0,0,1,96,148Zm12,0a12,12,0,0,1,12-12h16a12,12,0,0,1,0,24H120A12,12,0,0,1,108,148Zm52,0a12,12,0,0,1,12-12h16a12,12,0,0,1,0,24H172A12,12,0,0,1,160,148Z"/>',
      '시설': '<path d="M236,96a12,12,0,0,0-.44-3.3L221.2,42.51A20.08,20.08,0,0,0,202,28H54A20.08,20.08,0,0,0,34.8,42.51L20.46,92.7A12,12,0,0,0,20,96h0v16a43.94,43.94,0,0,0,16,33.92V216a12,12,0,0,0,12,12H208a12,12,0,0,0,12-12V145.92A43.94,43.94,0,0,0,236,112V96ZM57.05,52H199l9.14,32H47.91Zm91,56v4a20,20,0,0,1-40,0v-4ZM53,128.71A20,20,0,0,1,44,112v-4H84v4a20,20,0,0,1-20,20,19.76,19.76,0,0,1-9.07-2.2A11.54,11.54,0,0,0,53,128.71ZM196,204H60V155.81c1.32.12,2.65.19,4,.19a43.86,43.86,0,0,0,32-13.85,43.89,43.89,0,0,0,64,0A43.86,43.86,0,0,0,192,156c1.35,0,2.68-.07,4-.19Zm16-92a20,20,0,0,1-9,16.71,11.66,11.66,0,0,0-1.88,1.09A20,20,0,0,1,172,112v-4h40Z"/>',
      '공원': '<path d="M201.17,59.62a80,80,0,0,0-146.34,0,76,76,0,0,0,61.17,139V232a12,12,0,0,0,24,0V198.64A76.26,76.26,0,0,0,168,204l1.92,0A76,76,0,0,0,201.17,59.62ZM169.35,180A52,52,0,0,1,140,171.79V135.42l41.37-20.69a12,12,0,1,0-10.74-21.46L140,108.58V88a12,12,0,0,0-24,0v44.58L85.37,117.27a12,12,0,0,0-10.74,21.46L116,159.42v12.37A52.24,52.24,0,0,1,86.65,180c-27.53-.69-50.72-24.56-50.65-52.13a51.81,51.81,0,0,1,32.61-48.1,12,12,0,0,0,6.78-7,56,56,0,0,1,105.22,0,12,12,0,0,0,6.78,7A51.81,51.81,0,0,1,220,127.85C220.08,155.41,196.88,179.29,169.35,180Z"/>'
    };
    let tabsData = [];
    let activeTabId = null;
    let draggedTabId = null;
    let facilityDateSortEnabled = false;

    function initTabs() {
      const savedTabs = localStorage.getItem(TABS_KEY);
      if (savedTabs) {
        try {
          const parsed = JSON.parse(savedTabs);
          tabsData = parsed.tabs || [];
          activeTabId = parsed.activeTabId || null;
        } catch(e) {
          tabsData = [];
        }
      }

      if (!tabsData || tabsData.length === 0) {
        const oldData = JSON.parse(localStorage.getItem(OLD_DB_KEY) || '[]');
        tabsData = [
          { id: 'tab_apt', title: '아파트', type: 'apartment', tasks: oldData },
          { id: 'tab_park', title: '공원', type: 'park', tasks: [] }
        ];
        activeTabId = 'tab_apt';
        saveTabs();
      }

      if (!activeTabId && tabsData.length > 0) {
        activeTabId = tabsData[0].id;
      }

      renderTabBar();
    }

    function saveTabs() {
      storeSet(TABS_KEY, JSON.stringify({
        activeTabId: activeTabId,
        tabs: tabsData
      }));
    }

    function getCurrentTab() {
      return tabsData.find(t => t.id === activeTabId) || tabsData[0];
    }

    function getTasks() {
      const currentTab = getCurrentTab();
      return currentTab ? (currentTab.tasks || []) : [];
    }

    function saveTasks(data) {
      const currentTab = getCurrentTab();
      if (currentTab) {
        currentTab.tasks = data;
        saveTabs();
      }
    }

    function renderTabBar() {
      const container = document.getElementById('dashboardTabBar');
      if (!container) return;

      const tabsHtml = tabsData.map((tab, idx) => {
        const isActive = tab.id === activeTabId;
        const isNextActive = tabsData[idx + 1] && tabsData[idx + 1].id === activeTabId;
        const tone = tab.title.includes('시설') ? 'fac' : tab.title.includes('공원') ? 'park' : 'apt';

        return `
          <div class="flex items-center" 
               draggable="true"
               data-tab-id="${tab.id}"
               ondragstart="handleTabDragStart(event, '${tab.id}')"
               ondragover="handleTabDragOver(event)"
               ondragleave="handleTabDragLeave(event)"
               ondrop="handleTabDrop(event, '${tab.id}')"
               ondragend="handleTabDragEnd(event)">
            <div onclick="switchTab('${tab.id}')" 
                 data-tone="${tone}"
                 class="dashboard-tab chrome-tab cursor-pointer select-none ${
                   isActive ? 'chrome-tab-active' : 'chrome-tab-inactive'
                 }">
              ${TAB_ICON[tab.title] ? `<svg class="tab-category-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${TAB_ICON[tab.title]}</svg>` : ''}
              <span class="truncate max-w-[110px]" ondblclick="event.stopPropagation(); renameTab('${tab.id}')" title="두 번 눌러 이름 변경 · 우클릭으로 메뉴">${tab.title}</span>
              <span class="tab-end">
                <span class="tab-count" data-count-for="${tab.id}" title="진행 중">${(tab.tasks || []).filter(t => !t.isDone && !t.isWaiting).length}</span>
              </span>
            </div>
            ${(!isActive && !isNextActive && idx < tabsData.length - 1) ? `
              <div class="dashboard-tab-divider shrink-0"></div>
            ` : ''}
          </div>
        `;
      }).join('');

      const addBtnHtml = `
        <div class="dashboard-tab-add-wrap">
          <div class="dashboard-tab-add-divider"></div>
          <button onclick="createNewTab()" class="dashboard-tab-add-button hover:bg-slate-300/60 text-slate-600 hover:text-slate-900 transition shrink-0" title="새 탭 추가">
            <svg class="w-3.5 h-3.5" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228,128a12,12,0,0,1-12,12H140v76a12,12,0,0,1-24,0V140H40a12,12,0,0,1,0-24h76V40a12,12,0,0,1,24,0v76h76A12,12,0,0,1,228,128Z"/></svg>
          </button>
        </div>
      `;

      container.innerHTML = tabsHtml + addBtnHtml;
    }

    function handleTabDragStart(e, tabId) {
      draggedTabId = tabId;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', tabId);
      e.currentTarget.classList.add('tab-dragging');
    }

    function handleTabDragOver(e) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      const targetWrapper = e.currentTarget;
      if (targetWrapper && targetWrapper.dataset.tabId !== draggedTabId) {
        targetWrapper.classList.add('tab-drag-over');
      }
    }

    function handleTabDragLeave(e) {
      e.stopPropagation();
      e.currentTarget.classList.remove('tab-drag-over');
    }

    function handleTabDrop(e, targetTabId) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.classList.remove('tab-drag-over');

      if (!draggedTabId || draggedTabId === targetTabId) return;

      const fromIndex = tabsData.findIndex(t => t.id === draggedTabId);
      const toIndex = tabsData.findIndex(t => t.id === targetTabId);

      if (fromIndex !== -1 && toIndex !== -1) {
        const [movedTab] = tabsData.splice(fromIndex, 1);
        tabsData.splice(toIndex, 0, movedTab);
        saveTabs();
        renderTabBar();
      }
    }

    function handleTabDragEnd(e) {
      document.querySelectorAll('.tab-dragging').forEach(el => el.classList.remove('tab-dragging'));
      document.querySelectorAll('.tab-drag-over').forEach(el => el.classList.remove('tab-drag-over'));
      draggedTabId = null;
    }

    function switchTab(tabId) {
      activeTabId = tabId;
      selectedItemIds.clear();
      saveTabs();
      renderTabBar();
      renderList();
    }

    async function createNewTab() {
      const title = await uiPrompt('새 탭 이름', `새 탭 ${tabsData.length + 1}`, { title: '탭 추가', okLabel: '추가' });
      if (!title || !title.trim()) return;

      const isPark = title.includes('공원');
      const newTabId = `tab_${Date.now()}`;
      
      tabsData.push({
        id: newTabId,
        title: title.trim(),
        type: isPark ? 'park' : 'apartment',
        tasks: []
      });

      activeTabId = newTabId;
      saveTabs();
      renderTabBar();
      renderList();
      showToast(`'${title}' 탭 추가.`);
    }

    async function renameTab(tabId) {
      const tab = tabsData.find(t => t.id === tabId);
      if (!tab) return;

      const newTitle = await uiPrompt('바꿀 탭 이름', tab.title, { title: '탭 이름 변경', okLabel: '변경' });
      if (newTitle && newTitle.trim()) {
        tab.title = newTitle.trim();
        tab.type = newTitle.includes('공원') ? 'park' : tab.type;
        saveTabs();
        renderTabBar();
        renderList();
      }
    }

    async function deleteTab(tabId) {
      if (tabsData.length <= 1) return;

      const tab = tabsData.find(t => t.id === tabId);
      if (await uiDeleteCard(tab.title, (tab.tasks || []).length ? `안의 항목 ${tab.tasks.length}개도 함께 삭제됨` : '안에 항목 없음', { title: '탭 삭제' })) {
        tabsData = tabsData.filter(t => t.id !== tabId);
        if (activeTabId === tabId) {
          activeTabId = tabsData[0].id;
        }
        saveTabs();
        renderTabBar();
        renderList();
        showToast('탭 삭제.');
      }
    }

    let draggedItemId = null;
    let selectedItemIds = new Set();   // 넣은 순서 = 클릭한 순서 (시트 복사 순서)
    let selAnchorId = null;
    // Shift+클릭 시 글자 드래그 선택 방지
    document.addEventListener('mousedown', e => { if (e.shiftKey && e.target.closest('[onclick^="handleCardClick"]') && !e.target.closest('input, textarea, [contenteditable="true"]')) e.preventDefault(); });

    document.addEventListener('DOMContentLoaded', () => { 
      initTabs();
      renderList(); 
      loadMemo();
      renderTodayRoutineSummary();
    });

    function handleBodyClick(e) {
      closeAllDropdowns();
      if (!e.target.closest('[data-id]') && !e.target.closest('button') && !e.target.closest('input') && !e.target.closest('.modal')) {
        if (selectedItemIds.size > 0) {
          selectedItemIds.clear();
          updateSelectionStyles();
        }
      }
    }

    function handleCardClick(e, id) {
      if (e.target.closest('button') || e.target.closest('a') || e.target.closest('.dropdown-container')) return;

      // Shift+클릭: 마지막으로 클릭한 항목부터 여기까지 범위 선택 (Ctrl+Shift는 기존 선택에 추가)
      if (e.shiftKey && selAnchorId && selAnchorId !== id) {
        const cards = [...document.querySelectorAll('[data-id][onclick^="handleCardClick"]')].filter(el => el.offsetParent);
        const ids = cards.map(el => el.dataset.id), a = ids.indexOf(selAnchorId), b = ids.indexOf(id);
        if (a >= 0 && b >= 0) {
          e.preventDefault();
          const range = a <= b ? ids.slice(a, b + 1) : ids.slice(b, a + 1).reverse();   // 기준 항목 → 클릭한 항목 순서
          if (!(e.ctrlKey || e.metaKey)) selectedItemIds.clear();
          range.forEach(x => { selectedItemIds.delete(x); selectedItemIds.add(x); });
          updateSelectionStyles(); return;
        }
      }
      selAnchorId = id;
      // Ctrl(또는 Mac의 Cmd)+클릭: 여러 항목 선택/해제 (선택한 순서 기억)
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (selectedItemIds.has(id)) {
          selectedItemIds.delete(id);
        } else {
          selectedItemIds.add(id);
        }
      } else {
        // 일반 클릭: 해당 항목 하나만 선택
        selectedItemIds.clear();
        selectedItemIds.add(id);
      }
      updateSelectionStyles();
    }

    function updateSelectionStyles() {
      document.querySelectorAll('[data-id]').forEach(el => {
        const id = el.dataset.id;
        if (selectedItemIds.has(id)) {
          el.classList.add('selected-card');
        } else {
          el.classList.remove('selected-card');
        }
      });

    }

    function handleDragStart(e, id) {
      draggedItemId = id;
      if (!selectedItemIds.has(id)) {
        selectedItemIds.clear();
        selectedItemIds.add(id);
        updateSelectionStyles();
      }
      e.dataTransfer.effectAllowed = 'move';
      selectedItemIds.forEach(selectedId => {
        const el = document.querySelector(`[data-id="${selectedId}"]`);
        if (el) el.classList.add('dragging');
      });
    }

    function handleDragEnd(e) {
      document.querySelectorAll('.dragging').forEach(el => el.classList.remove('dragging'));
      document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      document.querySelectorAll('.drop-zone-active').forEach(el => el.classList.remove('drop-zone-active'));
      draggedItemId = null;
    }

    function handleDragOver(e) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      const targetCard = e.currentTarget;
      if (targetCard && !selectedItemIds.has(targetCard.dataset.id)) {
        targetCard.classList.add('drag-over');
      }
    }

    function handleDragLeave(e) {
      e.stopPropagation();
      e.currentTarget.classList.remove('drag-over');
    }

    function handleDrop(e, targetId) {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.classList.remove('drag-over');
      
      if (!draggedItemId || selectedItemIds.has(targetId)) return;

      const data = getTasks();
      const movingItems = data.filter(item => selectedItemIds.has(item.id));
      if (movingItems.length === 0) return;

      const targetIndex = data.findIndex(item => item.id === targetId);
      if (targetIndex === -1) return;

      const targetIsDone = data[targetIndex].isDone;
      const targetItem = data[targetIndex];
      let catChanged = 0;
      movingItems.forEach(item => {
        item.isDone = targetIsDone;
        if (!targetIsDone) item.isWaiting = !!targetItem.isWaiting;   // 놓은 줄이 작업 대기면 작업 대기로, 작업 리스트면 해제
        if (item.category !== targetItem.category) { item.category = targetItem.category; item.group = ''; catChanged++; }   // 다른 출처에 놓으면 출처 자동 변경
        if (!targetIsDone) item.group = targetItem.group || '';   // 놓은 자리의 소그룹으로 (그룹 밖이면 빠짐)
      });

      const remainingData = data.filter(item => !selectedItemIds.has(item.id));
      const newTargetIndex = remainingData.findIndex(item => item.id === targetId);

      remainingData.splice(newTargetIndex, 0, ...movingItems);

      saveTasks(remainingData);
      renderList();
      showToast(catChanged ? `${movingItems.length}개 '${targetItem.category}'(으)로 이동.` : `${movingItems.length}개 항목 이동 완료`);
    }

    function handleColumnDragOver(e) {
      e.preventDefault();
      e.currentTarget.classList.add('drop-zone-active');
    }

    function handleColumnDragLeave(e) {
      e.currentTarget.classList.remove('drop-zone-active');
    }

    function handleColumnDrop(e, targetIsDone) {
      e.preventDefault();
      e.currentTarget.classList.remove('drop-zone-active');

      if (!draggedItemId || selectedItemIds.size === 0) return;

      const data = getTasks();
      let count = 0;

      data.forEach(item => {
        if (selectedItemIds.has(item.id)) {
          if (item.isDone !== targetIsDone || (!targetIsDone && item.isWaiting)) {
            item.isDone = targetIsDone;
            if (!targetIsDone) item.isWaiting = false;   // 진행 중 목록으로 끌어 오면 작업 대기 해제
            count++;
          }
        }
      });

      if (count > 0) {
        saveTasks(data);
        renderList();
        showToast(targetIsDone ? `${selectedItemIds.size}개 완료로 이동` : `${selectedItemIds.size}개 진행 중으로 이동`);
      }
    }

    // 작업 대기 영역: 끌어다 놓으면 작업 대기 (완료 항목도 진행 중 + 작업 대기로)
    function waitDragOver(e) { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('is-drop'); }
    function waitDragLeave(e) { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('is-drop'); }
    // 줄 · 머리 줄 위에 놓으면 이벤트가 여기까지 안 올라와 강조가 남으므로 놓는 순간 먼저 지움
    ['drop', 'dragend'].forEach(t => document.addEventListener(t, () => document.getElementById('waitSection')?.classList.remove('is-drop'), true));
    function waitDrop(e) {
      e.preventDefault(); e.stopPropagation();
      e.currentTarget.classList.remove('is-drop');
      if (!draggedItemId || selectedItemIds.size === 0) return;
      const data = getTasks(); let count = 0;
      data.forEach(item => { if (selectedItemIds.has(item.id) && (!item.isWaiting || item.isDone)) { item.isWaiting = true; item.isDone = false; count++; } });
      if (count) { saveTasks(data); renderList(); showToast(`${count}개 작업 대기로 이동`); }
    }

    function toggleMemoDrawer() {
      if (dockHas('memo')) { dockRemove('memo'); return; }   // 붙어 있을 때 ✕ = 떼어내기
      const drawer = document.getElementById('memoDrawer');
      const overlay = document.getElementById('memoDrawerOverlay');
      const floatBtn = document.getElementById('memoFloatingBtn');
      const isOpen = !drawer.classList.contains('translate-x-full');

      if (isOpen) {
        memoFinishAll();
        if (isMemoPinned) togglePinMemo(false);
        drawer.classList.add('translate-x-full');
        overlay.classList.add('hidden');
        floatBtn.classList.remove('opacity-0', 'pointer-events-none');
      } else {
        drawer.classList.remove('translate-x-full');
        if (!isMemoPinned) overlay.classList.remove('hidden');
        refreshMemoViews();
      }
    }

    function togglePinMemo(forceState) {
      isMemoPinned = (forceState !== undefined) ? forceState : !isMemoPinned;
      
      const drawer = document.getElementById('memoDrawer');
      const overlay = document.getElementById('memoDrawerOverlay');
      const pinBtn = document.getElementById('pinMemoBtn');
      const floatBtn = document.getElementById('memoFloatingBtn');
      const body = document.body;

      if (isMemoPinned) {
        body.classList.add('memo-pinned');
        memoTabsRender();
        overlay.classList.add('hidden');
        drawer.classList.remove('translate-x-full');
        pinBtn.classList.add('bg-indigo-50', 'text-indigo-600', 'border', 'border-indigo-100');
        pinBtn.classList.remove('text-slate-400');
        floatBtn.classList.add('opacity-0', 'pointer-events-none');
        showToast('메모장 고정.');
      } else {
        body.classList.remove('memo-pinned');
        pinBtn.classList.remove('bg-indigo-50', 'text-indigo-600', 'border', 'border-indigo-100');
        pinBtn.classList.add('text-slate-400');
        if (!drawer.classList.contains('translate-x-full')) {
          overlay.classList.remove('hidden');
        }
      }
    }

    function renderTodayRoutineSummary() {
      const dayNames = ['월', '화', '수', '목', '금'];
      const weekOrder = [1, 2, 3, 4, 5];
      const todayNum = new Date().getDay();
      const todayKey = dayKeyMap[todayNum] || 'mon';

      const routines = getRoutineData();
      const todayList = routines[todayKey] || [];

      const labelEl = document.getElementById('summaryTodayLabel');
      if (labelEl) {
        const trackerHtml = weekOrder.map(num => {
          const dName = dayNames[num - 1];
          if (num === todayNum) {
            return `<span class="text-[10px] bg-blue-500 text-white rounded-full px-1.5 py-0.2 font-bold shadow-sm">${dName}</span>`;
          }
          return `<span class="text-[10px] text-slate-400 font-medium px-0.5">${dName}</span>`;
        }).join('');
        
        labelEl.innerHTML = trackerHtml;
      }

      const chipsContainer = document.getElementById('todayRoutineListChips');
      if (chipsContainer) {
        if (todayList.length === 0) {
          chipsContainer.innerHTML = `<span class="text-[11px] text-slate-400 italic font-medium">등록된 루틴 항목 없음</span>`;
        } else {
          chipsContainer.innerHTML = todayList.map(item => `
            <span class="rt-chip rounded text-[11px] border shrink-0 whitespace-nowrap flex items-center gap-1.5 bg-slate-50 text-slate-700 border-slate-200 font-semibold shadow-2xs">
              <span class="rt-dot" aria-hidden="true"></span>
              <span>${typeof item === 'object' ? item.text : item}</span>
            </span>
          `).join('');
        }
      }
    }

    function openRoutineManageModal() {
      const todayNum = new Date().getDay();
      const todayKey = dayKeyMap[todayNum] || 'mon';
      selectModalDayRoutine(todayKey);
      document.getElementById('routineModal').classList.remove('hidden');
      setTimeout(() => { const inp = document.getElementById('routineInput'); if (inp) inp.focus(); }, 30);
    }

    function closeRoutineManageModal() {
      document.getElementById('routineModal').classList.add('hidden');
    }

    // 요일 버튼: 선택 상태 + 항목 수 + 오늘 표시
    function renderRoutineDayTabs() {
      const routines = getRoutineData();
      const todayKey = dayKeyMap[new Date().getDay()];
      const labels = { mon: '월', tue: '화', wed: '수', thu: '목', fri: '금' };
      ['mon', 'tue', 'wed', 'thu', 'fri'].forEach(d => {
        const btn = document.getElementById(`modalDayBtn-${d}`);
        if (!btn) return;
        const n = (routines[d] || []).length;
        btn.className = 'rt-day' + (d === currentSelectedDay ? ' active' : '') + (n ? '' : ' empty');
        btn.setAttribute('aria-selected', d === currentSelectedDay ? 'true' : 'false');
        btn.innerHTML = `<span>${labels[d]}</span><em>${n}</em>${d === todayKey ? '<i class="rt-today">오늘</i>' : ''}`;
      });
    }

    function selectModalDayRoutine(dayKey) {
      currentSelectedDay = dayKey;
      renderRoutineDayTabs();
      renderModalRoutineList();
    }

    function getRoutineData() {
      return JSON.parse(localStorage.getItem('custom_dashboard_routines') || '{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[]}');
    }

    function routineEsc(v) { return String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    function renderModalRoutineList() {
      const routines = getRoutineData();
      const list = routines[currentSelectedDay] || [];
      const container = document.getElementById('routineListContainer');

      if (list.length === 0) {
        container.innerHTML = `<div class="rt-empty">등록된 항목 없음.<br><span>위 입력칸에서 이 요일의 항목을 추가하기.</span></div>`;
        return;
      }

      container.innerHTML = list.map((item, idx) => {
        const itemText = typeof item === 'object' ? item.text : item;
        return `<div class="rt-row" data-idx="${idx}">
            <span class="rt-text" ondblclick="startRoutineEdit(${idx})" title="더블클릭하여 수정">${routineEsc(itemText)}</span>
            <button type="button" onclick="deleteRoutineItem(${idx})" class="rt-del" aria-label="삭제" title="삭제">
              <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z"/></svg>
            </button>
          </div>`;
      }).join('');
    }

    // 더블클릭으로 그 자리에서 수정 (Enter 저장 · Esc 취소 · 바깥 클릭 저장)
    function startRoutineEdit(idx) {
      const row = document.querySelector(`#routineListContainer .rt-row[data-idx="${idx}"]`);
      if (!row || row.classList.contains('editing')) return;
      const routines = getRoutineData();
      const item = (routines[currentSelectedDay] || [])[idx];
      if (item === undefined) return;
      const original = typeof item === 'object' ? item.text : item;
      row.classList.add('editing');
      const span = row.querySelector('.rt-text');
      const input = document.createElement('input');
      input.type = 'text'; input.className = 'rt-edit'; input.value = original;
      span.replaceWith(input);
      input.focus(); input.setSelectionRange(original.length, original.length);
      let done = false;
      const finish = save => {
        if (done) return; done = true;
        const v = input.value.trim();
        if (save && v && v !== original) {
          const r = getRoutineData();
          if (r[currentSelectedDay] && r[currentSelectedDay][idx] !== undefined) {
            const cur = r[currentSelectedDay][idx];
            r[currentSelectedDay][idx] = typeof cur === 'object' ? { ...cur, text: v } : { text: v };
            storeSet('custom_dashboard_routines', JSON.stringify(r));
            renderTodayRoutineSummary();
            showToast('항목 수정됨');
          }
        }
        renderModalRoutineList();
      };
      input.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
      });
      input.addEventListener('blur', () => finish(true));
    }

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.isComposing) return;
      const m = document.getElementById('routineModal');
      if (m && !m.classList.contains('hidden')) closeRoutineManageModal();
    });

    function addRoutineItem() {
      const input = document.getElementById('routineInput');
      const text = input.value.trim();
      if (!text) return;

      const routines = getRoutineData();
      if (!routines[currentSelectedDay]) routines[currentSelectedDay] = [];
      routines[currentSelectedDay].push({ text: text });

      storeSet('custom_dashboard_routines', JSON.stringify(routines));
      input.value = '';
      renderRoutineDayTabs();
      renderModalRoutineList();
      renderTodayRoutineSummary();
      showToast('항목 추가됨');
    }

    function deleteRoutineItem(index) {
      const routines = getRoutineData();
      if (routines[currentSelectedDay]) {
        routines[currentSelectedDay].splice(index, 1);
        storeSet('custom_dashboard_routines', JSON.stringify(routines));
        renderRoutineDayTabs();
        renderModalRoutineList();
        renderTodayRoutineSummary();
        showToast('항목 삭제됨');
      }
    }

    let memoTimer;

    

    

    

    /* ===== 메모: 형식이 항상 보이는 편집기 =====
       - 클릭하면 바로 편집, 형식(LCode 칩·제목·오늘 요일 강조)은 편집 중에도 유지
       - 줄 맨 앞 '# ' 입력 → 제목. 제목 맨 앞에서 Backspace → 제목 해제 (지우기 전까지 형식 고정) */
    const MEMO_BOXES = { memoInput: { key: 'custom_dashboard_memo', today: false, headings: true }, memoPinnedInput: { key: 'custom_dashboard_memo_pinned', today: true } };
    const MEMO_LCODE_RE = /(^|[^\d])(\d{3} \d{3} \d{4})(?!\d)/g;
    const MEMO_FOLD_KEY = 'custom_dashboard_memo_folds';
    let memoComposing = false;
    function memoEsc(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function memoFolds() { try { return new Set(JSON.parse(localStorage.getItem(MEMO_FOLD_KEY) || '[]')); } catch (e) { return new Set(); } }
    /* ===== 메모 이미지 =====
       - 메모 글에는 '![img:ID:가로x세로]' 한 줄만 저장, 그림 파일은 이 브라우저의 IndexedDB에 보관 (localStorage 용량을 쓰지 않음)
       - 구글 동기화 중이면 그림마다 드라이브 앱 전용 폴더에 파일 1개(memoimg-ID)로 올리고 받음
       - 긴 변 1600px로 줄여 저장 */
    const MEMO_IMG_RE = /^!\[img:([a-z0-9]{6,24}):(\d{1,5})x(\d{1,5})\]$/;
    const MEMO_IMG_MAX = 1600, MEMO_IMG_KEEP = 30 * 86400000;
    const memoImgUrls = new Map();   // ID → 화면용 주소 ('' = 이 기기에 없음)
    let memoImgRemote = null, memoImgSyncing = false;
    function memoImgOf(l) { return l && !l.head ? String(l.text).match(MEMO_IMG_RE) : null; }
    function memoImgIdb(mode, fn) {
      return new Promise((res, rej) => {
        const r = indexedDB.open('dashboard_memo_img', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('i', { keyPath: 'id' });
        r.onerror = () => rej(r.error);
        r.onsuccess = () => { const db = r.result, tx = db.transaction('i', mode), q = fn(tx.objectStore('i')); tx.oncomplete = () => { res(q && q.result); db.close(); }; tx.onerror = tx.onabort = () => { rej(tx.error); db.close(); }; };
      });
    }
    const memoImgGet = id => memoImgIdb('readonly', st => st.get(id));
    const memoImgPut = (id, blob) => memoImgIdb('readwrite', st => st.put({ id, blob, at: Date.now() }));
    function memoImgRefs() {   // 두 메모에서 쓰는 이미지 ID
      const ids = new Set();
      [...Object.values(MEMO_BOXES).map(b => localStorage.getItem(b.key)), ...memoTabs().map(t => t.text)].forEach(x => String(x || '').split('\n').forEach(t => { const m = t.match(MEMO_IMG_RE); if (m) ids.add(m[1]); }));
      return ids;
    }
    function memoImgFill(box) {
      const id = box.dataset.id, url = memoImgUrls.get(id);
      if (url) { const im = box.querySelector('img'); im.src = url; im.hidden = false; box.classList.remove('is-missing'); }
      else if (url === '') box.classList.add('is-missing');
    }
    function memoImgHtml(l, hidden) {
      const [, id, w, h] = memoImgOf(l), url = memoImgUrls.get(id);
      if (url === undefined) memoImgLoad(id);
      return `<div class="memo-line memo-img${hidden ? ' is-folded' : ''}" data-img="${l.text}" contenteditable="false"><span class="memo-img-box${url === '' ? ' is-missing' : ''}" data-id="${id}" style="width:${Math.max(24, Math.round(Math.min(w, 280 * w / h)))}px;aspect-ratio:${w}/${h}"><img alt="메모 이미지" decoding="sync" draggable="false"${url ? ` src="${url}"` : ' hidden'}><button type="button" class="memo-img-del" tabindex="-1" aria-label="이미지 삭제"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z"/></svg></button></span></div>`;
    }
    const memoImgLoading = new Set();
    async function memoImgLoad(id) {
      if (memoImgLoading.has(id)) return; memoImgLoading.add(id);
      let rec = null; try { rec = await memoImgGet(id); } catch (e) {}
      memoImgLoading.delete(id);
      memoImgShow(id, rec && rec.blob);
    }
    function memoImgShow(id, blob) {
      if (!memoImgUrls.get(id)) memoImgUrls.set(id, blob ? URL.createObjectURL(blob) : '');
      document.querySelectorAll(`.memo-img-box[data-id="${id}"]`).forEach(memoImgFill);
    }
    async function memoImgShrink(file) {
      const url = URL.createObjectURL(file);
      try {
        const im = new Image(); im.src = url; await im.decode();
        const nw = im.naturalWidth, nh = im.naturalHeight; if (!nw || !nh) throw new Error('size');
        const k = Math.min(1, MEMO_IMG_MAX / Math.max(nw, nh)), w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k));
        if (file.type === 'image/gif' && file.size < 3e6) return { blob: file, w: nw, h: nh };   // 움직이는 그림 유지
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(im, 0, 0, w, h);
        const out = await new Promise(res => cv.toBlob(res, 'image/webp', 0.88)); if (!out) throw new Error('encode');
        return k === 1 && file.size <= out.size && /^image\/(png|jpeg|webp)$/.test(file.type) ? { blob: file, w, h } : { blob: out, w, h };
      } finally { URL.revokeObjectURL(url); }
    }
    async function memoImgInsert(id, files, caret) {
      const imgs = files.filter(f => /^image\//.test(f.type)); if (!imgs.length) { showToast('이미지 파일만 넣을 수 있음.'); return; }
      const lines = [], page = memoPage; let bad = 0, full = false;
      for (const f of imgs) {
        let r; try { r = await memoImgShrink(f); } catch (e) { bad++; continue; }
        const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
        try { await memoImgPut(key, r.blob); } catch (e) { full = true; break; }
        memoImgUrls.set(key, URL.createObjectURL(r.blob));
        lines.push({ head: false, text: `![img:${key}:${r.w}x${r.h}]` });
      }
      if (lines.length) {
        if (id === 'memoInput' && page !== memoPage) memoTabSelect(page);   // 줄이는 사이 다른 북마크로 옮겼으면 원래 메모에 넣음
        const el = document.getElementById(id), editing = el.isContentEditable, model = editing ? memoSerialize(el) : memoLoadModel(id);
        const c = (editing && memoGetCaret(el)) || caret || { li: model.length - 1, k: 1e9 };
        const li = Math.max(0, Math.min(c.li, model.length - 1)), cur = model[li];
        let rows;
        if (memoImgOf(cur)) rows = [cur, ...lines];
        else {
          const before = { head: cur.head, text: cur.text.slice(0, c.k) }, after = cur.text.slice(c.k);
          rows = [...(before.text || before.head || li === 0 ? [before] : []), ...lines, ...(after || !model[li + 1] || memoImgOf(model[li + 1]) ? [{ head: false, text: after }] : [])];   // 맨 위에는 글 쓸 빈 줄을 남김
        }
        model.splice(li, 1, ...rows);
        memoSaveModel(id, model); memoRender(id, model);
        const last = li + rows.lastIndexOf(lines[lines.length - 1]);
        if (editing) memoSetCaret(el, last + 1, 0);
        const shown = el.querySelectorAll(':scope > .memo-line')[last]; if (shown) shown.scrollIntoView({ block: 'nearest' });
      }
      if (full) uiAlert('이미지 저장 실패 — 브라우저 저장 공간이 부족하거나 저장이 막혀 있음.', { title: '저장 안 됨', tone: 'danger' });
      else if (bad) showToast(`읽을 수 없는 이미지 ${bad}개는 넣지 못함.`);
      else showToast(lines.length > 1 ? `이미지 ${lines.length}개 넣음.` : '이미지 넣음.');
    }
    async function memoImgRemove(id, line) {
      const token = line.dataset.img;
      if (!await inlineAsk(line.querySelector('.memo-img-del'), '이 이미지를 삭제?', [line])) return;
      const el = document.getElementById(id), model = el.isContentEditable ? memoSerialize(el) : memoLoadModel(id);
      const i = model.findIndex(l => l.text === token); if (i < 0) return;
      model.splice(i, 1); if (!model.length) model.push({ head: false, text: '' });
      memoSaveModel(id, model); memoRender(id, model); showToast('이미지 삭제됨');
    }
    function memoImgView(line) {
      const box = line.querySelector('.memo-img-box'), url = memoImgUrls.get(box.dataset.id); if (!url) return;
      const v = document.createElement('div'); v.className = 'memo-img-view'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', '이미지 크게 보기');
      const im = document.createElement('img'); im.src = url; im.alt = '메모 이미지'; v.appendChild(im); document.body.appendChild(v);
      const close = () => { v.remove(); document.removeEventListener('keydown', key, true); };
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
      v.addEventListener('mousedown', e => e.preventDefault()); v.addEventListener('click', close); document.addEventListener('keydown', key, true);
    }
    // 이미지 옮기기: 그림이 마우스를 따라오고, 놓일 자리는 글줄 사이에 맞춰 파란 선으로 표시
    function memoImgDrag(id, line, e) {
      const el = document.getElementById(id), box = line.querySelector('.memo-img-box'), r0 = box.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY; let x = sx, y = sy, ghost = null, bar = null, to = -1, raf = 0;
      const lines = () => [...el.querySelectorAll(':scope > .memo-line')];
      const aim = () => {   // 마우스와 가장 가까운 줄 사이. to = 이 번호의 줄 앞에 넣음
        const all = lines(), er = el.getBoundingClientRect(), from = all.indexOf(line); let best = null, last = null;
        const cy = y - sy + r0.top + r0.height / 2, py = Math.abs(cy - y) < 40 ? cy : y;   // 작은 그림은 그림 중심, 큰 그림은 마우스 위치 기준
        all.forEach((d, i) => { const q = d.getBoundingClientRect(); if (!q.height) return; const g = Math.abs(q.top - py); if (!best || g < best.g) best = { g, i, at: q.top }; last = { i: all.length, at: q.bottom }; });
        if (last && Math.abs(last.at - py) < best.g) best = last;
        to = best.i;
        const inside = best.at >= er.top - 2 && best.at <= er.bottom + 2, same = to === from || to === from + 1;
        bar.hidden = !inside || same || x < er.left - 40 || x > er.right + 40;   // 선이 안 보이는 곳에 놓으면 제자리
        const cs = getComputedStyle(el);
        bar.style.left = er.left + parseFloat(cs.paddingLeft) + 'px'; bar.style.width = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 'px'; bar.style.top = best.at - 1 + 'px';
        ghost.style.transform = `translate(${x - sx}px, ${y - sy}px)`;
      };
      const tick = () => {   // 위 · 아래 끝에 가까우면 자동 스크롤
        const er = el.getBoundingClientRect(), v = y < er.top + 28 ? y - er.top - 28 : y > er.bottom - 28 ? y - er.bottom + 28 : 0;
        if (v) { const b = el.scrollTop; el.scrollTop += Math.max(-12, Math.min(12, v / 3)); if (el.scrollTop !== b) aim(); }
        raf = requestAnimationFrame(tick);
      };
      const move = ev => {
        x = ev.clientX; y = ev.clientY;
        if (!ghost) {
          if (Math.hypot(x - sx, y - sy) < 5) return;
          ghost = box.cloneNode(true); ghost.className = 'memo-img-ghost'; ghost.querySelector('button').remove();
          ghost.style.cssText = `left:${r0.left}px;top:${r0.top}px;width:${r0.width}px;height:${r0.height}px`;
          bar = document.createElement('div'); bar.className = 'memo-img-bar';
          document.body.append(ghost, bar); document.body.classList.add('memo-img-moving'); line.classList.add('is-moving'); raf = requestAnimationFrame(tick);
        }
        ev.preventDefault(); aim();
      };
      const end = drop => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.removeEventListener('keydown', key, true); window.removeEventListener('blur', cancel);
        if (!ghost) return;
        cancelAnimationFrame(raf); ghost.remove(); bar.remove(); document.body.classList.remove('memo-img-moving'); line.classList.remove('is-moving');
        if (drop && !bar.hidden) memoImgMove(id, lines().indexOf(line), to);
      };
      const up = () => { const moved = !!ghost; end(true); if (!moved) memoImgView(line); };
      const cancel = () => end(false);
      const key = ev => { if (ev.key === 'Escape' && ghost) { ev.preventDefault(); ev.stopPropagation(); cancel(); } };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up); document.addEventListener('keydown', key, true); window.addEventListener('blur', cancel);
    }
    function memoImgMove(id, from, to) {
      if (from < 0 || to < 0 || to === from || to === from + 1) return;
      const el = document.getElementById(id), c = el.isContentEditable ? memoGetCaret(el) : null, top = el.scrollTop, model = memoSerialize(el);
      const [img] = model.splice(from, 1), at = to > from ? to - 1 : to;
      model.splice(at, 0, img);
      if (memoImgOf(model[model.length - 1])) model.push({ head: false, text: '' });
      for (let i = at - 1; i >= 0 && MEMO_BOXES[id].headings; i--) if (model[i].head) {   // 접힌 제목 아래에 놓으면 펼쳐서 보여 줌
        const f = memoFolds(); if (f.delete(model[i].text.trim())) storeSet(MEMO_FOLD_KEY, JSON.stringify([...f])); break;
      }
      memoSaveModel(id, model); memoRender(id, model); el.scrollTop = top;
      if (c) { let li = c.li > from ? c.li - 1 : c.li; if (li >= at) li++; memoSetCaret(el, li, c.k); }
    }
    // 머리글의 이미지 단추: 편집 중이던 커서 자리, 아니면 작업 메모 맨 끝에 넣음
    function memoImgPick() {
      const id = Object.keys(MEMO_BOXES).find(k => document.getElementById(k).isContentEditable) || 'memoInput';
      const el = document.getElementById(id), caret = el.isContentEditable ? memoGetCaret(el) : null;
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
      inp.onchange = () => { if (inp.files.length) memoImgInsert(id, [...inp.files], caret); };
      inp.click();
    }
    // 백업 파일용: 쓰는 이미지만 data 주소로
    async function memoImgExport() {
      const out = {};
      for (const id of memoImgRefs()) {
        const rec = await memoImgGet(id); if (!rec) continue;
        out[id] = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(rec.blob); });
      }
      return out;
    }
    async function memoImgImport(images) {
      for (const [id, url] of Object.entries(images || {})) {
        if (!/^[a-z0-9]{6,24}$/.test(id) || !/^data:image\/(png|jpeg|webp|gif);base64,/.test(url)) continue;
        await memoImgPut(id, await (await fetch(url)).blob());
      }
    }
    // 드라이브와 맞추기: 메모 글이 맞춰진 직후 실행. 없는 것만 올리고 받음
    async function memoImgSync() {
      if (memoImgSyncing || !gsyncTokenOk()) return;
      memoImgSyncing = true;
      try {
        const refs = memoImgRefs(), have = new Set(await memoImgIdb('readonly', st => st.getAllKeys()));
        const list = async () => {
          memoImgRemote = new Map(); let page = '';
          do {
            const j = await gsyncApi(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${encodeURIComponent("name contains 'memoimg-' and trashed=false")}&fields=nextPageToken,files(id,name,createdTime)&pageSize=1000${page ? '&pageToken=' + encodeURIComponent(page) : ''}`);
            (j.files || []).forEach(f => memoImgRemote.set(f.name.replace('memoimg-', ''), f)); page = j.nextPageToken || '';
          } while (page);
        };
        const lacking = [...refs].some(id => !have.has(id));
        if (!memoImgRemote ? refs.size : lacking) await list();
        if (!memoImgRemote) return;
        for (const id of refs) {
          const f = memoImgRemote.get(id);
          if (have.has(id) && !f) {
            const rec = await memoImgGet(id), b = 'memoimg' + Math.random().toString(36).slice(2);
            const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: 'memoimg-' + id, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: ${rec.blob.type}\r\n\r\n`, rec.blob, `\r\n--${b}--`]);
            memoImgRemote.set(id, await gsyncApi('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body }));
          } else if (!have.has(id) && f) {
            const blob = await gsyncApi(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`, { blob: true });
            await memoImgPut(id, blob); memoImgShow(id, blob);
          }
        }
      } catch (e) { gsyncFail(e); }
      finally { memoImgSyncing = false; }
    }
    // 메모에서 빠진 지 오래된 그림 정리 (이 브라우저에서만, 넣은 지 30일 지난 것)
    async function memoImgClean() {
      try {
        const refs = memoImgRefs(), all = await memoImgIdb('readonly', st => st.getAll());
        const old = all.filter(r => !refs.has(r.id) && Date.now() - r.at > MEMO_IMG_KEEP);
        if (old.length) await memoImgIdb('readwrite', st => { old.forEach(r => st.delete(r.id)); });
      } catch (e) {}
    }
    setTimeout(memoImgClean, 8000);

    /* ===== 메모 북마크: 메모 여러 장 =====
       - 첫 메모(main)의 글은 예전 그대로 custom_dashboard_memo, 추가한 메모의 글 · 이름 · 순서 · 색은 MEMO_TABS_KEY에 저장
       - 지금 보고 있는 북마크(MEMO_PAGE_KEY)는 기기마다 따로 */
    const MEMO_TABS_KEY = 'custom_dashboard_memo_tabs_v1', MEMO_PAGE_KEY = 'dashboard_memo_page';
    const MEMO_TAB_COLORS = { indigo: '#6366f1', green: '#10b981', amber: '#f59e0b', red: '#ef4444', sky: '#0ea5e9' };
    let memoPage = localStorage.getItem(MEMO_PAGE_KEY) || 'main';
    function memoTabs() {
      let a = []; try { a = JSON.parse(localStorage.getItem(MEMO_TABS_KEY) || '[]'); } catch (e) {}
      a = (Array.isArray(a) ? a : []).filter(t => t && typeof t.id === 'string' && t.id);
      if (!a.some(t => t.id === 'main')) a.unshift({ id: 'main', name: '작업 메모' });
      return a;
    }
    function memoTabsSave(tabs) { return storeSet(MEMO_TABS_KEY, JSON.stringify(tabs)); }
    function memoTabCurrent() { const a = memoTabs(); return a.find(t => t.id === memoPage) || a.find(t => t.id === 'main'); }
    function memoReadText(id) {
      if (id !== 'memoInput' || memoPage === 'main') return localStorage.getItem(MEMO_BOXES[id].key) || '';
      return memoTabCurrent().text || '';
    }
    /* 되돌리기: 저장될 때마다 바로 전 글을 쌓아 둠 (메모마다 따로 100단계, 새로고침하면 비워짐). 이어서 친 글자는 한 단계로 묶음 */
    const memoHist = new Map(); let memoTyping = false, memoUndoing = false;
    function memoHistOf(id) { const k = id === 'memoInput' ? memoPage : '*pinned'; if (!memoHist.has(k)) memoHist.set(k, { undo: [], redo: [] }); return memoHist.get(k); }
    function memoRecord(id, text) {
      if (memoUndoing) return;
      const prev = memoReadText(id); if (prev === text) return;
      const h = memoHistOf(id), last = h.undo[h.undo.length - 1], now = Date.now();
      const joined = memoTyping && last && last.typing && !h.redo.length && now - last.t < 800 && prev.split('\n').length === text.split('\n').length;
      if (joined) last.t = now; else { h.undo.push({ text: prev, t: now, typing: memoTyping }); if (h.undo.length > 100) h.undo.shift(); }
      h.redo = [];
    }
    function memoUndo(id, redo) {
      const el = document.getElementById(id), h = memoHistOf(id), step = (redo ? h.redo : h.undo).pop(); if (!step) return;
      const now = memoReadText(id), to = step.text; (redo ? h.undo : h.redo).push({ text: now, t: 0 });
      memoUndoing = true; try { memoWriteText(id, to); } finally { memoUndoing = false; }
      const model = memoLoadModel(id); memoRender(id, model);
      // 바뀐 곳의 끝으로 커서를 옮김
      let p = 0; while (p < to.length && p < now.length && to[p] === now[p]) p++;
      let e = 0; while (e < to.length - p && e < now.length - p && to[to.length - 1 - e] === now[now.length - 1 - e]) e++;
      const before = to.slice(0, to.length - e).split('\n'); let li = before.length - 1, k = before[li].length;
      const raw = to.split('\n')[li] || ''; k = Math.max(0, k - (model[li].head ? raw.length - model[li].text.length : raw.startsWith('\\#') ? 1 : 0));
      if (el.isContentEditable) {
        if (!el.querySelector('.memo-line')) el.innerHTML = '<div class="memo-line"><br></div>';
        if (memoImgOf(model[li]) && li < model.length - 1) memoSetCaret(el, li + 1, 0); else memoSetCaret(el, li, k);
      }
      const line = el.querySelectorAll(':scope > .memo-line')[li]; if (line) line.scrollIntoView({ block: 'nearest' });
    }
    function memoUndoKey(e) {   // Ctrl+Z 되돌리기(-1) · Ctrl+Y / Ctrl+Shift+Z 다시 하기(1). 한글 입력 상태에서도 되게 자판 위치로 판단
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return 0;
      return e.code === 'KeyZ' ? (e.shiftKey ? 1 : -1) : e.code === 'KeyY' && !e.shiftKey ? 1 : 0;
    }
    // 커서가 없어도 메모를 쓰던 중이면(메모 창이 떠 있거나 마지막으로 메모를 눌렀으면) 붙여넣기 · 되돌리기를 메모로 보냄
    let memoLast = null;
    function memoTarget() {
      const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return null;
      if (document.querySelector('.ui-dialog, .inl-confirm, .memo-img-view')) return null;
      const dr = document.getElementById('memoDrawer'), docked = dr.classList.contains('is-docked');
      if (!docked && dr.classList.contains('translate-x-full')) return null;
      return memoLast || (!docked && !isMemoPinned ? 'memoInput' : null);
    }
    document.addEventListener('mousedown', e => {
      const t = e.target; if (!(t instanceof Element) || t.closest('.inl-confirm, .ui-dialog, .memo-img-view, #memoTabMenu')) return;
      const box = t.closest('#memoInput, #memoPinnedInput'); memoLast = box ? box.id : t.closest('#memoDrawer') ? 'memoInput' : null;
    }, true);
    document.addEventListener('paste', e => {
      const id = memoTarget(), cd = e.clipboardData; if (!id || !cd || (cd.getData('text/plain') || '').trim()) return;
      const files = memoPasteImages(cd); if (!files.length) return;
      e.preventDefault(); memoImgInsert(id, files, null);
    }, true);
    document.addEventListener('keydown', e => {
      const d = memoUndoKey(e), id = d && memoTarget(); if (!id) return;
      e.preventDefault(); memoUndo(id, d > 0);
    });
    function memoPasteImages(cd) { return [...cd.items].filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile()).filter(Boolean); }
    function memoWriteText(id, text) {
      memoRecord(id, text);
      if (id !== 'memoInput' || memoPage === 'main') return storeSet(MEMO_BOXES[id].key, text);
      const a = memoTabs(); let t = a.find(x => x.id === memoPage);
      if (!t) { if (!text) return true; t = { id: memoPage, name: '복구된 메모' }; a.push(t); }   // 다른 창에서 지운 메모를 여기서 쓰고 있었으면 되살림
      if ((t.text || '') === text) return true;
      t.text = text; return memoTabsSave(a);
    }
    function memoTabSelect(id) {
      if (id !== memoPage) {
        memoStopEdit('memoInput');   // 지금 메모를 먼저 저장
        memoPage = id; try { localStorage.setItem(MEMO_PAGE_KEY, id); } catch (e) {}
        memoRender('memoInput'); document.getElementById('memoInput').scrollTop = 0;
      }
      memoTabsMark();
    }
    function memoTabsMark() {
      document.querySelectorAll('#memoTabs .memo-tab').forEach(b => { const on = b.dataset.id === memoPage; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      const h = document.getElementById('memoTitle'); if (h) h.textContent = memoTabCurrent().name;
    }
    function memoTabsRender() {
      const box = document.getElementById('memoTabs'); if (!box) return;
      const a = memoTabs(); if (!a.some(t => t.id === memoPage)) { memoPage = 'main'; memoRender('memoInput'); }
      box.innerHTML = `<div class="memo-tabs-list" role="tablist" aria-label="메모 북마크">${a.map(t => `<button type="button" role="tab" class="memo-tab" data-id="${memoEsc(t.id)}"${MEMO_TAB_COLORS[t.color] ? ` style="--tab-color:${MEMO_TAB_COLORS[t.color]}"` : ''}><span>${memoEsc(t.name)}</span></button>`).join('')}</div>`
        + '<button type="button" class="memo-tab-add" aria-label="메모 북마크 추가"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228,128a12,12,0,0,1-12,12H140v76a12,12,0,0,1-24,0V140H40a12,12,0,0,1,0-24h76V40a12,12,0,0,1,24,0v76h76A12,12,0,0,1,228,128Z"/></svg></button>';
      memoTabsMark();
      const dr = document.getElementById('memoDrawer');
      if (!dr.classList.contains('is-docked')) document.body.style.setProperty('--memo-tabs-w', box.offsetWidth + 'px');   // 창을 고정하면 북마크 폭만큼 더 비켜 줌
    }
    function memoTabAdd() {
      const a = memoTabs(), names = new Set(a.map(t => t.name)); let n = 2; while (names.has('메모 ' + n)) n++;
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      a.push({ id, name: '메모 ' + n, text: '' }); if (!memoTabsSave(a)) return;
      memoTabsRender(); memoTabSelect(id); memoTabRename(id);
    }
    function memoTabRename(id) {
      const b = document.querySelector(`#memoTabs .memo-tab[data-id="${id}"]`), t = memoTabs().find(x => x.id === id); if (!b || !t) return;
      const inp = document.createElement('input'); inp.className = 'memo-tab-input'; inp.maxLength = 20; inp.value = t.name; inp.setAttribute('aria-label', '북마크 이름');
      const fit = () => { inp.style.width = '0px'; inp.style.width = Math.max(40, inp.scrollWidth + 2) + 'px'; };
      let done = false;
      const finish = save => {
        if (done) return; done = true;
        const name = inp.value.trim();
        if (save && name && name !== t.name) { const a = memoTabs(), x = a.find(y => y.id === id); if (x) { x.name = name; memoTabsSave(a); } }
        memoTabsRender();
      };
      inp.addEventListener('input', fit); inp.addEventListener('blur', () => finish(true));
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
      b.replaceWith(inp); fit(); inp.focus(); inp.select(); inp.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function memoTabEl(id) { return document.querySelector(`#memoTabs .memo-tab[data-id="${id}"]`); }
    async function memoTabDelete(id) {
      const a = memoTabs(), i = a.findIndex(t => t.id === id); if (i < 0 || id === 'main') return;
      const has = id === memoPage ? memoStringify(memoSerialize(document.getElementById('memoInput'))) : a[i].text;
      if (has && !await inlineAsk(memoTabEl(id), `'${a[i].name}' 메모를 삭제?\n글 · 이미지도 지워짐`, [memoTabEl(id)])) return;
      if (id === memoPage) memoTabSelect((a[i - 1] || a[i + 1]).id);
      memoTabsSave(memoTabs().filter(t => t.id !== id)); memoTabsRender(); showToast('메모 북마크 삭제됨');
    }
    function memoTabMenuClose() { const m = document.getElementById('memoTabMenu'); if (m) m.remove(); }
    function memoTabMenu(id, x, y) {
      memoTabMenuClose(); const t = memoTabs().find(k => k.id === id); if (!t) return;
      const m = document.createElement('div'); m.id = 'memoTabMenu'; m.setAttribute('role', 'menu');
      m.innerHTML = `<div class="memo-tab-colors">${['', ...Object.keys(MEMO_TAB_COLORS)].map(c => `<button type="button" data-color="${c}" class="${(t.color || '') === c ? 'is-on' : ''}" style="background:${MEMO_TAB_COLORS[c] || '#fff'}" aria-label="${{ '': '색 없음', indigo: '남색', green: '초록', amber: '주황', red: '빨강', sky: '하늘' }[c]}"></button>`).join('')}</div>`
        + '<button type="button" role="menuitem" data-act="rename">이름 변경</button>' + (id === 'main' ? '' : '<button type="button" role="menuitem" data-act="del" class="is-danger">삭제</button>');
      document.body.appendChild(m);
      m.style.left = Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
      m.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return; memoTabMenuClose();
        if (b.dataset.act === 'rename') memoTabRename(id);
        else if (b.dataset.act === 'del') memoTabDelete(id);
        else { const a = memoTabs(), k = a.find(z => z.id === id); if (k) { k.color = b.dataset.color; memoTabsSave(a); memoTabsRender(); } }
      });
    }
    function memoTabsSetup() {
      const box = document.getElementById('memoTabs'); if (!box) return;
      if (!box.dataset.ready) {
        box.dataset.ready = '1'; let dragged = false;
        box.addEventListener('click', e => {
          if (dragged) return;
          if (e.target.closest('.memo-tab-add')) { memoTabAdd(); return; }
          const b = e.target.closest('.memo-tab'); if (b) memoTabSelect(b.dataset.id);
        });
        box.addEventListener('dblclick', e => { const b = e.target.closest('.memo-tab'); if (b) memoTabRename(b.dataset.id); });
        box.addEventListener('contextmenu', e => { const b = e.target.closest('.memo-tab'); if (!b) return; e.preventDefault(); e.stopPropagation(); memoTabMenu(b.dataset.id, e.clientX, e.clientY); });
        // 끌어서 순서 변경
        box.addEventListener('mousedown', e => {
          dragged = false; const b = e.target.closest('.memo-tab'); if (!b || e.button !== 0) return;
          const sx = e.clientX, sy = e.clientY;
          const mv = ev => {
            if (!dragged) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; dragged = true; b.classList.add('is-drag'); }
            ev.preventDefault();
            const over = [...box.querySelectorAll('.memo-tab')].find(o => { const q = o.getBoundingClientRect(); return o !== b && (flat() ? ev.clientX >= q.left && ev.clientX <= q.right : ev.clientY >= q.top && ev.clientY <= q.bottom); });
            if (!over) return;
            const q = over.getBoundingClientRect(), after = flat() ? ev.clientX > q.left + q.width / 2 : ev.clientY > q.top + q.height / 2;
            over[after ? 'after' : 'before'](b);
          };
          const flat = () => getComputedStyle(box).flexDirection === 'row';
          const up = () => {
            document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
            if (!dragged) return; b.classList.remove('is-drag');
            const order = [...box.querySelectorAll('.memo-tab')].map(o => o.dataset.id), a = memoTabs();
            memoTabsSave(a.sort((p, q) => order.indexOf(p.id) - order.indexOf(q.id)));
          };
          document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
        });
        document.addEventListener('mousedown', e => { if (!e.target.closest('#memoTabMenu')) memoTabMenuClose(); }, true);
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('memoTabMenu')) { e.stopPropagation(); memoTabMenuClose(); } }, true);
        window.addEventListener('storage', e => { if (e.key === MEMO_TABS_KEY && !box.querySelector('.memo-tab-input')) { memoTabsRender(); refreshMemoViews(); } });
      }
      memoTabsRender();
    }

    function memoLCodeMap() {
      const map = new Map();
      (tabsData || []).forEach(t => (t.tasks || []).forEach(x => { const k = String(x.lCode || '').replace(/\D/g, ''); if (k.length >= 10 && !map.has(k)) map.set(k, x.houseNm); }));
      return map;
    }
    // 저장 형식: 제목 줄은 '# ', 글자 그대로 '#'로 시작하는 일반 줄은 '\#'
    function memoParse(text, headings) {
      const out = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(l => {
        if (headings && /^#\s?/.test(l)) return { head: true, text: l.replace(/^#\s?/, '') };
        return { head: false, text: l.startsWith('\\#') ? l.slice(1) : l };
      });
      if (memoImgOf(out[out.length - 1])) out.push({ head: false, text: '' });   // 이미지 아래에 글을 쓸 빈 줄
      return out;
    }
    function memoStringify(model) { return model.map(l => l.head ? '# ' + l.text : (l.text.startsWith('#') ? '\\' + l.text : l.text)).join('\n').replace(/\n+$/, ''); }
    function memoLoadModel(id) { return memoParse(memoReadText(id), !!MEMO_BOXES[id].headings); }
    function memoSaveModel(id, model) {
      try { memoWriteText(id, memoStringify(model)); } catch (e) {}
      const st = document.getElementById('memoSaveStatus');
      if (st) { st.classList.remove('opacity-0'); clearTimeout(memoTimer); memoTimer = setTimeout(() => st.classList.add('opacity-0'), 1500); }
    }
    // 화면 → 모델
    function memoLineText(div) {
      if (div.dataset && div.dataset.img) return div.dataset.img;
      let t = ''; const w = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
      let n; while ((n = w.nextNode())) { if (n.parentElement.closest('[data-label]')) continue; t += n.textContent; }
      return t.replace(/\u00a0/g, ' ').replace(/\n/g, '');
    }
    function memoSerialize(el) {
      const divs = [...el.children].filter(c => c.classList && c.classList.contains('memo-line'));
      if (!divs.length) return memoParse((el.innerText || '').replace(/\n+$/, ''), false);
      return divs.map(d => ({ head: d.dataset.head === '1', text: memoLineText(d) }));
    }
    // 커서 위치 (줄 번호, 줄 안 위치)
    function memoGetCaret(el) {
      const sel = window.getSelection(); if (!sel.rangeCount) return null;
      const node = sel.focusNode, off = sel.focusOffset; if (!el.contains(node)) return null;
      let line = node.nodeType === 1 ? node : node.parentElement; line = line.closest('.memo-line');
      const divs = [...el.querySelectorAll(':scope > .memo-line')];
      if (!line) return { li: Math.max(0, divs.length - 1), k: divs.length ? memoLineText(divs[divs.length - 1]).length : 0 };
      let k = 0; const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); let n;
      if (node.nodeType === 1 && node === line) { const kids = [...line.childNodes].slice(0, off); kids.forEach(c => { if (!(c.nodeType === 1 && c.closest && c.closest('[data-label]')) && !(c.dataset && c.dataset.label)) k += (c.textContent || '').length; }); }
      else { while ((n = w.nextNode())) { if (n.parentElement.closest('[data-label]')) continue; if (n === node) { k += off; break; } if (node.nodeType === 1 && node.contains(n)) { break; } k += n.textContent.length; } }
      return { li: divs.indexOf(line), k };
    }
    function memoSetCaret(el, li, k) {
      const divs = [...el.querySelectorAll(':scope > .memo-line')]; const line = divs[Math.max(0, Math.min(li, divs.length - 1))]; if (!line) return;
      let remain = k, target = null, pos = 0; const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { if (n.parentElement.closest('[data-label]')) continue; if (remain <= n.textContent.length) { target = n; pos = remain; break; } remain -= n.textContent.length; }
      const r = document.createRange();
      if (target) r.setStart(target, pos); else { const anchor = line.querySelector('.memo-text') || line; r.selectNodeContents(anchor); r.collapse(false); }
      r.collapse(true); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
    // 모델 → 화면
    function memoRender(id, model) {
      const el = document.getElementById(id); if (!el) return;
      const cfg = MEMO_BOXES[id]; model = model || memoLoadModel(id);
      if (model.length === 1 && !model[0].text && !model[0].head) { el.innerHTML = ''; return; }
      const map = memoLCodeMap(), folds = cfg.headings ? memoFolds() : new Set();
      const today = ['일', '월', '화', '수', '목', '금', '토'][new Date().getDay()] + '요일';
      const fmt = str => memoEsc(str).replace(MEMO_LCODE_RE, (m, pre, code) => {
        const nm = map.get(code.replace(/\D/g, ''));
        return `${pre}<span class="memo-lcode" data-code="${code}">${code}</span>${nm ? `<span class="memo-lcode-name" data-label="1" contenteditable="false">${memoEsc(nm)}</span>` : ''}`;
      });
      let hidden = false;
      el.innerHTML = model.map((l, i) => {
        if (l.head) {
          const closed = folds.has(l.text.trim());
          let n = 0; for (let k = i + 1; k < model.length && !model[k].head; k++) if (model[k].text.trim()) n++;
          hidden = closed;
          return `<div class="memo-line memo-head${closed ? ' is-closed' : ''}" data-head="1" data-title="${memoEsc(l.text.trim())}"><span class="memo-chev" data-label="1" contenteditable="false"></span><span class="memo-text">${l.text ? fmt(l.text) : '<br>'}</span>${closed && n ? `<span class="memo-fold-count" data-label="1" contenteditable="false">${n}줄</span>` : ''}</div>`;
        }
        if (memoImgOf(l)) return memoImgHtml(l, hidden);
        const hot = cfg.today && l.text.includes(today);
        return `<div class="memo-line${hot ? ' is-today' : ''}${hidden ? ' is-folded' : ''}">${l.text ? fmt(l.text) : '<br>'}</div>`;
      }).join('');
    }
    function memoRefresh(id, caret) {
      const el = document.getElementById(id); const model = memoSerialize(el);
      if (MEMO_BOXES[id].headings) model.forEach((l, i) => {
        const m = !l.head && l.text.match(/^#[ \u00a0]/);
        if (m) { l.head = true; l.text = l.text.slice(m[0].length); if (caret && caret.li === i) caret.k = Math.max(0, caret.k - m[0].length); }
      });
      memoTyping = true; try { memoSaveModel(id, model); } finally { memoTyping = false; }
      memoRender(id, model);
      if (caret && el.isContentEditable) memoSetCaret(el, caret.li, caret.k);
      memoSyncFormatBar();
    }
    function memoToggleFold(id, title) {
      const f = memoFolds(); f.has(title) ? f.delete(title) : f.add(title);
      try { storeSet(MEMO_FOLD_KEY, JSON.stringify([...f])); } catch (e) {}
      const el = document.getElementById(id); const caret = el.isContentEditable ? memoGetCaret(el) : null;
      memoRender(id, memoSerialize(el)); if (caret) memoSetCaret(el, caret.li, caret.k);
    }
    function memoStartEdit(id, atEnd) {
      const el = document.getElementById(id); if (!el) return;
      if (!el.querySelector('.memo-line')) { el.innerHTML = '<div class="memo-line"><br></div>'; }
      el.contentEditable = 'true'; el.classList.add('memo-editing'); el.focus();
      if (atEnd) { const divs = el.querySelectorAll(':scope > .memo-line'); memoSetCaret(el, divs.length - 1, 1e9); }
      memoSyncFormatBar();
    }
    function memoStopEdit(id) {
      const el = document.getElementById(id); if (!el || !el.isContentEditable) return;
      const model = memoSerialize(el); memoSaveModel(id, model);
      el.contentEditable = 'false'; el.classList.remove('memo-editing'); memoRender(id, model); memoSyncFormatBar();
    }
    function memoCopyLCode(span) {
      const code = span.dataset.code;
      const done = () => { span.classList.add('is-copied'); clearTimeout(span._t); span._t = setTimeout(() => span.classList.remove('is-copied'), 1000); showToast(`식별코드 [${code}] 복사됨`); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => { appCalFallbackCopy(code); done(); });
      else { appCalFallbackCopy(code); done(); }
    }
    function setupMemoBox(id) {
      const el = document.getElementById(id); if (!el || el.dataset.memoReady) return;
      el.dataset.memoReady = '1'; el.contentEditable = 'false';
      el.addEventListener('mousedown', e => {
        const chev = e.target.closest('.memo-chev, .memo-fold-count');
        if (chev) { e.preventDefault(); memoToggleFold(id, chev.closest('.memo-head').dataset.title); return; }
        const im = e.target.closest('.memo-img');
        if (im && e.target.closest('.memo-img-box')) {   // 이미지: 누르면 크게 보기 · 끌면 옮기기 · ✕는 삭제
          e.preventDefault(); if (e.button !== 0) return;
          if (e.target.closest('.memo-img-del')) memoImgRemove(id, im); else memoImgDrag(id, im, e);
          return;
        }
        if (el.isContentEditable) return;
        const lc = e.target.closest('.memo-lcode');
        if (lc) { e.preventDefault(); memoCopyLCode(lc); return; }
        el.contentEditable = 'true'; el.classList.add('memo-editing');   // 클릭 위치에 바로 커서
        if (!el.querySelector('.memo-line')) { e.preventDefault(); memoStartEdit(id); }
        setTimeout(memoSyncFormatBar, 0);
      });
      el.addEventListener('compositionstart', () => { memoComposing = true; });
      el.addEventListener('compositionend', () => { memoComposing = false; memoRefresh(id, memoGetCaret(el)); });
      el.addEventListener('input', () => { if (memoComposing) return; memoRefresh(id, memoGetCaret(el)); });
      el.addEventListener('blur', () => { setTimeout(() => { if (document.activeElement !== el) memoStopEdit(id); }, 0); });
      el.addEventListener('dragover', e => { if ([...(e.dataTransfer ? e.dataTransfer.types : [])].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
      el.addEventListener('drop', e => {
        if (!e.dataTransfer || !e.dataTransfer.files.length) return;
        e.preventDefault(); e.stopPropagation();
        const line = e.target.closest && e.target.closest('.memo-line'), li = line ? [...el.querySelectorAll(':scope > .memo-line')].indexOf(line) : -1;
        memoImgInsert(id, [...e.dataTransfer.files], li >= 0 ? { li, k: 1e9 } : null);
      });
      el.addEventListener('paste', e => {
        e.preventDefault();
        const cd = e.clipboardData;
        if (cd && !cd.getData('text/plain').trim()) {   // 글자가 없고 이미지만 있으면 이미지로 넣기 (시트 복사처럼 둘 다 있으면 글자)
          const files = memoPasteImages(cd);
          if (files.length) { memoImgInsert(id, files, memoGetCaret(el)); return; }
        }
        const txt = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r\n?/g, '\n');
        const c = memoGetCaret(el); const model = memoSerialize(el); if (!c) return;
        const sel = window.getSelection(); if (!sel.isCollapsed) { document.execCommand('delete'); return memoPasteAfterDelete(id, txt); }
        const cur = model[c.li] || { head: false, text: '' }, parts = txt.split('\n');
        const before = cur.text.slice(0, c.k), after = cur.text.slice(c.k);
        const rows = parts.map((p, i) => ({ head: i === 0 ? cur.head : false, text: p }));
        rows[0].text = before + rows[0].text; const last = rows[rows.length - 1]; const lastLen = last.text.length; last.text += after;
        model.splice(c.li, 1, ...rows); memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, c.li + rows.length - 1, lastLen);
      });
      el.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); memoUndo(id, e.inputType === 'historyRedo'); } });
      el.addEventListener('keydown', e => {
        if (memoComposing || e.isComposing) return;
        const hist = memoUndoKey(e); if (hist) { e.preventDefault(); e.stopPropagation(); memoUndo(id, hist > 0); return; }
        if (e.keyCode === 229) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); el.blur(); return; }
        const sel = window.getSelection(); if (!sel.isCollapsed) return;
        const c = memoGetCaret(el); if (!c) return;
        const model = memoSerialize(el); const cur = model[c.li]; if (!cur) return;
        if (e.key === 'Enter') {   // 새 줄은 항상 일반 줄
          e.preventDefault();
          model.splice(c.li, 1, { head: cur.head, text: cur.text.slice(0, c.k) }, { head: false, text: cur.text.slice(c.k) });
          memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, c.li + 1, 0); memoSyncFormatBar();
        } else if (e.key === 'Backspace' && c.k === 0 && cur.head && c.li === 0) {
          e.preventDefault(); cur.head = false; memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, 0, 0);
        } else if (e.key === 'Backspace' && c.k === 0 && c.li > 0) {   // 줄 합치기 (제목은 형식 보호)
          e.preventDefault();
          if (cur.head) { cur.head = false; memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, c.li, 0); return; }
          if (memoImgOf(model[c.li - 1])) { model.splice(c.li - 1, 1); memoSaveModel(id, model); memoRender(id, model); if (!el.firstChild) el.innerHTML = '<div class="memo-line"><br></div>'; memoSetCaret(el, c.li - 1, 0); return; }
          const prev = model[c.li - 1], pl = prev.text.length; prev.text += cur.text; model.splice(c.li, 1);
          memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, c.li - 1, pl); memoSyncFormatBar();
        } else if (e.key === 'Delete' && c.k === cur.text.length && c.li < model.length - 1) {
          e.preventDefault();
          const next = model[c.li + 1]; if (next.head && next.text) return;
          if (memoImgOf(next)) {   // 빈 줄이면 그 줄만, 글이 있으면 다음 이미지를 지움
            const blank = !cur.text; model.splice(blank ? c.li : c.li + 1, 1);
            memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, blank ? c.li + 1 : c.li, blank ? 0 : c.k); return;
          }
          cur.text += next.text; model.splice(c.li + 1, 1);
          memoSaveModel(id, model); memoRender(id, model); memoSetCaret(el, c.li, c.k);
        }
      });
    }
    function memoPasteAfterDelete(id, txt) { document.execCommand('insertText', false, txt.replace(/\n/g, ' ')); }
    function memoSyncFormatBar() {}
    // 이전 이름 호환
    function renderMemoView(id) { memoRender(id); }
    function refreshMemoViews() { Object.keys(MEMO_BOXES).forEach(id => { const el = document.getElementById(id); if (el && !el.isContentEditable) memoRender(id); }); }
    function memoFinishAll() { Object.keys(MEMO_BOXES).forEach(memoStopEdit); }

    function loadMemo() {
      memoTabsSetup();
      Object.keys(MEMO_BOXES).forEach(id => { setupMemoBox(id); memoRender(id); });
      memoSyncFormatBar();
    }

    async function clearMemo() {
      if (await uiDeleteCard(memoTabCurrent().name, '고정 메모와 다른 북마크는 남음', { title: '메모 내용 지우기' })) {
        const editor = document.getElementById('memoInput');
        if (editor) editor.innerHTML = '';
        memoWriteText('memoInput', '');
        const ed = document.getElementById('memoInput'); if (ed) { ed.contentEditable = 'false'; ed.classList.remove('memo-editing'); }
        renderMemoView('memoInput');
        showToast('메모 삭제됨');
      }
    }

    function openTextInputModal(isDoneTarget = false) {
      fieldHintClearAll(document.getElementById('textModal')); 
      isTargetDoneForAdd = isDoneTarget;
      
      const titleEl = document.getElementById('modalAddTitle');
      if (titleEl) {
        titleEl.innerHTML = isDoneTarget ? '리스트 추가 <span class="em-done-chip">완료</span>' : '리스트 추가';
      }

      document.getElementById('rawTextInput').value = '';
      document.getElementById('singleLCode').value = '';
      document.getElementById('singleHouseNm').value = '';
      document.getElementById('singleSchedule').value = '';
      document.getElementById('singleAddress').value = '';
      document.getElementById('singleCoordinate').value = '';
      document.getElementById('singleUrl').value = '';
      document.getElementById('singleNoMapCheck').checked = false;
      { const wc = document.getElementById('singleWaitCheck'); if (wc) wc.checked = false; }
      
      const currentTab = getCurrentTab();
      if (currentTab && (currentTab.type === 'park' || currentTab.title.includes('공원'))) {
        document.getElementById('singleCategory').value = '공원목록';
      } else if (currentTab && (currentTab.type === 'facility' || currentTab.title === '시설')) {
        document.getElementById('singleCategory').value = 'CMM';
      } else {
        document.getElementById('singleCategory').value = '청약홈';
      }

      const zoneCb = document.getElementById('singleZoneCheck'); if (zoneCb) zoneCb.checked = false;
      switchAddTab('single');
      updateSingleCatDot();
      document.getElementById('textModal').classList.remove('hidden');
      coordAutoFromClipboard({ onlyIfEmpty: true });   // 이미 복사해 둔 좌표가 있으면 바로 주소로
      setTimeout(() => { const lc = document.getElementById('singleLCode'); if (lc) lc.focus(); }, 30); 
    }
    
    function updateSingleCatDot() {
      const sel = document.getElementById('singleCategory'), dot = document.getElementById('singleCatDot');
      if (sel && dot) dot.style.background = (APP_SOURCES[sel.value] || APP_SOURCES['그 외']).color;
    }
    // 리스트 추가 창 키보드: 입력칸 Enter = 추가, Esc = 닫기 (한글 조합 중 제외)
    document.addEventListener('keydown', e => {
      const modal = document.getElementById('textModal');
      if (!modal || modal.classList.contains('hidden')) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); closeTextInputModal(); return; }
      const single = document.getElementById('addView-single');
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && e.target.type === 'text' && single && single.contains(e.target) && !single.classList.contains('hidden')) { e.preventDefault(); processSingleAdd(); }
    });

    function closeTextInputModal() {
      fieldHintClearAll(document.getElementById('textModal')); document.getElementById('textModal').classList.add('hidden'); }

    function switchAddTab(mode) {
      const batchView = document.getElementById('addView-batch');
      const singleView = document.getElementById('addView-single');
      const singleBtn = document.getElementById('tabBtn-single');
      const batchBtn = document.getElementById('tabBtn-batch');
      if (!batchView || !singleView || !singleBtn || !batchBtn) return;

      const singleActive = mode !== 'batch';
      const batchActive = !singleActive;

      singleView.classList.toggle('hidden', !singleActive);
      batchView.classList.toggle('hidden', !batchActive);

      singleBtn.classList.toggle('chrome-tab-active', singleActive);
      singleBtn.classList.toggle('chrome-tab-inactive', !singleActive);
      batchBtn.classList.toggle('chrome-tab-active', batchActive);
      batchBtn.classList.toggle('chrome-tab-inactive', !batchActive);

      singleBtn.setAttribute('aria-pressed', String(singleActive));
      batchBtn.setAttribute('aria-pressed', String(batchActive));
      singleBtn.title = singleActive ? '현재 리스트 추가' : '리스트 추가로 전환';
      batchBtn.title = batchActive ? '현재 텍스트 일괄 추가' : '텍스트 일괄 추가로 전환';
    }

    async function getKakaoRestApiKey() {
      let key = localStorage.getItem(KAKAO_API_KEY_STORAGE) || '';
      if (!key) {
        key = await uiPrompt('카카오 REST API 키 입력.\n키는 이 브라우저에만 저장되고, 다른 곳으로 보내지 않음.', '', { title: '카카오 API 키', okLabel: '저장', placeholder: 'REST API 키' });
        if (!key) return '';
        key = key.trim();
        if (key) storeSet(KAKAO_API_KEY_STORAGE, key);
      }
      return key;
    }

    function parseLatitudeLongitude(value) {
      const normalized = String(value || '').trim();
      if (!normalized) return null;

      // 쉼표/공백/탭/슬래시 등으로 구분된 두 개의 숫자를 허용
      const matches = normalized.match(/[-+]?\d+(?:\.\d+)?/g) || [];
      if (matches.length !== 2) return null;

      const lat = Number(matches[0]);
      const lng = Number(matches[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

      return { lat, lng };
    }

    /* ===== 좌표 자동 주소 변환 =====
       추가 창·정보 수정 창이 열려 있을 때, 클립보드에 좌표가 있거나 새로 복사하면
       좌표 칸을 채우고 바로 주소로 바꿈. 좌표 칸에 붙여넣어도 바로 변환.
       같은 클립보드 내용은 한 번만 씀 (다음 항목에 옛 좌표가 다시 들어가지 않게). */
    let coordAutoLastText = '';
    const COORD_AUTO_TARGETS = [
      { modal: 'textModal', coord: 'singleCoordinate', addr: 'singleAddress', convert: () => convertSingleCoordinateToAddress() },
      { modal: 'infoEditModal', coord: 'modalCoordinateInput', addr: 'modalAddressInput', convert: () => convertModalCoordinateToAddress() },
    ];
    function coordAutoTarget() {
      return COORD_AUTO_TARGETS.find(t => { const m = document.getElementById(t.modal); return m && !m.classList.contains('hidden'); }) || null;
    }
    function coordAutoFormat(c) { return `${c.lat}, ${c.lng}`; }
    async function coordAutoApply(text, { onlyIfEmpty = false } = {}) {
      const t = coordAutoTarget(); if (!t) return false;
      const v = String(text || '').trim();
      if (!v || v === coordAutoLastText) return false;
      const c = coordParse(v); if (!c) return false;
      const coordInput = document.getElementById(t.coord);
      if (!coordInput) return false;
      if (onlyIfEmpty && coordInput.value.trim()) return false;
      coordAutoLastText = v;
      const formatted = coordAutoFormat(c);
      if (coordInput.value.trim() === formatted && document.getElementById(t.addr)?.value.trim()) return false;
      coordInput.value = formatted;
      fieldHintClear(coordInput);
      await t.convert();
      return true;
    }
    async function coordAutoFromClipboard(opts) {
      if (!coordAutoTarget()) return;
      try {
        if (!document.hasFocus()) return;
        const perm = await clipReadPerm(window);
        if (perm === 'denied') return;
        const text = await navigator.clipboard.readText();
        await coordAutoApply(text, opts);
      } catch (e) {}
    }
    // 창을 다른 프로그램에서 복사하고 돌아왔을 때 · 이 페이지 안에서 복사했을 때
    window.addEventListener('focus', () => setTimeout(() => coordAutoFromClipboard(), 120));
    document.addEventListener('copy', () => {
      const sel = String(document.getSelection ? document.getSelection() : '').trim();
      setTimeout(() => { if (sel) coordAutoApply(sel); else coordAutoFromClipboard(); }, 30);
    });
    // 좌표 칸에 붙여넣기 · 직접 입력: 좌표 모양이 되면 바로 변환
    document.addEventListener('paste', e => {
      const t = COORD_AUTO_TARGETS.find(x => e.target && e.target.id === x.coord); if (!t) return;
      const text = (e.clipboardData && e.clipboardData.getData('text')) || '';
      const c = coordParse(text); if (!c) return;
      e.preventDefault();
      coordAutoLastText = text.trim();
      e.target.value = coordAutoFormat(c);
      fieldHintClear(e.target);
      t.convert();
    });

    // 좌표 → 주소 변환이 끝나면 주소를 클립보드에 바로 복사
    function copyConvertedAddress(addr) {
      const done = () => showToast('주소 변환 · 복사됨.');
      const fail = () => { try { appCalFallbackCopy(addr); done(); } catch (e) { showToast('주소 변환됨 (복사 실패).'); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(addr).then(done, fail);
      else fail();
    }

    async function convertSingleCoordinateToAddress() {
      const coordinateInput = document.getElementById('singleCoordinate');
      const addressInput = document.getElementById('singleAddress');
      const button = document.getElementById('singleCoordConvertBtn');
      if (!coordinateInput || !addressInput || !button) return;

      const coords = parseLatitudeLongitude(coordinateInput.value);
      if (!coords) {
        fieldHint(coordinateInput, '"위도, 경도" 순서로 입력 · 예: 37.4979, 127.0276', v => !!parseLatitudeLongitude(v));
        coordinateInput.focus();
        return;
      }

      const apiKey = await getKakaoRestApiKey();
      if (!apiKey) {
        showToast('카카오 REST API 키가 필요함.');
        return;
      }

      const originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `
        <svg class="w-4 h-4 animate-spin" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M236,128a108,108,0,0,1-216,0c0-42.52,24.73-81.34,63-98.9A12,12,0,1,1,93,50.91C63.24,64.57,44,94.83,44,128a84,84,0,0,0,168,0c0-33.17-19.24-63.43-49-77.09A12,12,0,1,1,173,29.1C211.27,46.66,236,85.48,236,128Z"/></svg>`;
      button.classList.add('opacity-60', 'cursor-wait');

      try {
        // Kakao API는 WGS84에서 x=경도, y=위도를 사용함.
        const params = new URLSearchParams({
          x: String(coords.lng),
          y: String(coords.lat),
          input_coord: 'WGS84'
        });

        const response = await fetch(`https://dapi.kakao.com/v2/local/geo/coord2address.json?${params.toString()}`, {
          method: 'GET',
          headers: {
            'Authorization': `KakaoAK ${apiKey}`
          }
        });

        if (!response.ok) {
          if (response.status === 401) {
            localStorage.removeItem(KAKAO_API_KEY_STORAGE);
            throw new Error('REST API 키가 올바르지 않거나 권한 없음.');
          }
          if (response.status === 429) {
            throw new Error('API 호출 한도 초과. 잠시 후 다시 시도하기.');
          }
          throw new Error(`주소 변환 요청 실패. (HTTP ${response.status})`);
        }

        const result = await response.json();
        const documentData = Array.isArray(result.documents) ? result.documents[0] : null;
        if (!documentData) {
          throw new Error('해당 좌표에서 주소를 못 찾음.');
        }

        // 도로명 주소 우선, 없으면 지번 주소를 사용함.
        const convertedAddress = documentData.road_address?.address_name || documentData.address?.address_name || '';
        if (!convertedAddress) {
          throw new Error('도로명·지번 주소 모두 못 찾음.');
        }

        addressInput.value = convertedAddress;
        addressInput.dispatchEvent(new Event('input', { bubbles: true }));
        copyConvertedAddress(convertedAddress);
      } catch (error) {
        console.error('Kakao coordinate-to-address error:', error);
        uiAlert(`주소 변환 실패.\n\n${error.message || '알 수 없는 오류.'}`);
      } finally {
        button.disabled = false;
        button.innerHTML = originalHtml;
        button.classList.remove('opacity-60', 'cursor-wait');
      }
    }

    // 이름 입력 시 날짜/일정 키워드를 즉시 분리하여 일정 칸으로 이동함.
    // 인식:
    // 1) 20xx년예정
    // 2) 20xx년xx월예정 (1자리 월도 2자리로 정규화)
    // 3) 예정
    // 괄호와 불필요한 공백은 자동으로 제거함.
    function handleSingleHouseNameInput(input, ev) {
      const scheduleInput = document.getElementById('singleSchedule');
      if (!scheduleInput || !input) return;
      if (ev && (ev.isComposing || ev.inputType === 'insertCompositionText')) return;   // 한글 조합 중에는 건드리지 않음 (조합이 끝나면 처리)

      let value = String(input.value || '');
      // '(구역)'을 타이핑하는 중이면 괄호를 지우지 않고 기다림
      const zoneTyping = value.match(/\(\s*(구역?)?\s*$/);
      const zoneTail = zoneTyping ? zoneTyping[0] : '';
      if (zoneTail) value = value.slice(0, value.length - zoneTail.length);
      if (/\(\s*구역\s*\)/.test(value)) {
        const zc = document.getElementById('singleZoneCheck'); if (zc) zc.checked = true;
        value = value.replace(/\s*\(\s*구역\s*\)\s*/g, ' ');
      }
      let matchedSchedule = '';

      // 더 구체적인 월 포함 패턴부터 검사함.
      const monthPattern = /(20\d{2})\s*년\s*(1[0-2]|0?[1-9])\s*월\s*예정/;
      const yearPattern = /(20\d{2})\s*년\s*예정/;
      const pendingPattern = /예정/;

      const monthMatch = value.match(monthPattern);
      if (monthMatch) {
        matchedSchedule = `${monthMatch[1]}년${monthMatch[2].padStart(2, '0')}월예정`;
        value = value.replace(monthMatch[0], '');
      } else {
        const yearMatch = value.match(yearPattern);
        if (yearMatch) {
          matchedSchedule = `${yearMatch[1]}년예정`;
          value = value.replace(yearMatch[0], '');
        } else {
          const pendingMatch = value.match(pendingPattern);
          if (pendingMatch) {
            matchedSchedule = '예정';
            value = value.replace(pendingMatch[0], '');
          }
        }
      }

      if (matchedSchedule) {
        // 새 키워드가 감지되면 기존 일정은 교체함.
        scheduleInput.value = matchedSchedule;
      }

      // 이름 칸에서는 괄호를 제거하고, 과도한 공백만 하나로 정리함.
      input.value = value.replace(/[()]/g, '').replace(/\s{2,}/g, ' ').trim();
      if (zoneTail) input.value = input.value + zoneTail;
    }

    function processSingleAdd() {
      handleSingleHouseNameInput(document.getElementById('singleHouseNm'));
      const category = document.getElementById('singleCategory').value;
      const lCodeRaw = document.getElementById('singleLCode').value.trim();
      const houseNmBase = document.getElementById('singleHouseNm').value.trim();
      const houseNm = houseNmBase && document.getElementById('singleZoneCheck')?.checked ? houseNmBase + '(구역)' : houseNmBase;
      const schedule = document.getElementById('singleSchedule').value.replace(/[()]/g, '').replace(/\s+/g, '');
      const address = document.getElementById('singleAddress').value.trim();
      let customUrl = document.getElementById('singleUrl').value.trim();
      const hasNoMap = document.getElementById('singleNoMapCheck').checked;
      const isWaiting = !!document.getElementById('singleWaitCheck')?.checked;

      const missing = [];
      if (!lCodeRaw) missing.push(['singleLCode', 'LCode 입력 필요']);
      if (!houseNm) missing.push(['singleHouseNm', '이름 입력 필요']);
      if (missing.length) {
        missing.forEach(([id, m]) => fieldHint(document.getElementById(id), m));
        document.getElementById(missing[0][0]).focus();
        return;
      }

      if (customUrl && !customUrl.startsWith('http://') && !customUrl.startsWith('https://')) {
        customUrl = 'https://' + customUrl;
      }

      const newItem = {
        id: `item_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
        category: category,
        lCode: lCodeRaw.replace(/\s+/g, ' '),
        houseNm: houseNm,
        schedule: schedule,
        address: address,
        coordinate: document.getElementById('singleCoordinate').value.trim(),
        hasNoMap: hasNoMap,
        isWaiting: isWaiting,
        customUrl: customUrl,
        isDone: isTargetDoneForAdd && !isWaiting
      };

      const existingData = getTasks();
      existingData.push(newItem);
      saveTasks(existingData);

      closeTextInputModal();
      renderList();
      showToast(isTargetDoneForAdd ? '작업 완료 리스트에 추가.' : '새 항목 추가.');
    }

    function openInfoEditModal(id, currentLCode, currentNm, currentSchedule, currentAddress, currentCoordinate, hasNoMap, currentUrl, currentCategory) {
      fieldHintClearAll(document.getElementById('infoEditModal'));
      document.getElementById('modalInfoItemId').value = id;
      document.getElementById('modalLCodeInput').value = currentLCode || '';
      document.getElementById('modalHouseNmInput').value = currentNm || '';
      document.getElementById('modalScheduleInput').value = currentSchedule || '';
      document.getElementById('modalAddressInput').value = currentAddress || '';
      document.getElementById('modalCoordinateInput').value = currentCoordinate || '';
      document.getElementById('modalUrlInput').value = currentUrl || '';
      document.getElementById('modalNoMapCheck').checked = (hasNoMap === 'true' || hasNoMap === true);
      { const wc = document.getElementById('modalWaitCheck'); if (wc) { const t = getTasks().find(t => t.id === id) || {}; wc.checked = !!t.isWaiting && !t.isDone; } }

      const catSelect = document.getElementById('modalCategorySelect');
      if (catSelect) {
        catSelect.value = currentCategory || '청약홈';
      }

      const tabSelect = document.getElementById('modalTabSelect');
      if (tabSelect) {
        tabSelect.innerHTML = tabsData.map(tab => 
          `<option value="${tab.id}" ${tab.id === activeTabId ? 'selected' : ''}>${tab.title}</option>`
        ).join('');
      }

      syncModalZoneCheck();
      updateModalCatDot();
      document.getElementById('infoEditModal').classList.remove('hidden');
      coordAutoFromClipboard({ onlyIfEmpty: true });
      setTimeout(() => { const nm = document.getElementById('modalHouseNmInput'); if (nm) { nm.focus(); const v = nm.value.length; nm.setSelectionRange(v, v); } }, 30);
    }

    // 구역: 이름 끝의 '(구역)'과 체크박스를 서로 맞춤
    const MODAL_ZONE_RE = /\s*\(\s*구역\s*\)\s*/g;
    function syncModalZoneCheck() {
      const nm = document.getElementById('modalHouseNmInput'), cb = document.getElementById('modalZoneCheck');
      if (nm && cb) cb.checked = /\(\s*구역\s*\)/.test(nm.value);
    }
    function toggleModalZone(on) {
      const nm = document.getElementById('modalHouseNmInput'); if (!nm) return;
      const base = nm.value.replace(MODAL_ZONE_RE, ' ').replace(/\s{2,}/g, ' ').trim();
      nm.value = on ? (base + '(구역)') : base;
    }
    // 카테고리 색 점 (목록 헤더·캘린더 태그와 같은 색)
    function updateModalCatDot() {
      const sel = document.getElementById('modalCategorySelect'), dot = document.getElementById('modalCatDot');
      if (!sel || !dot) return;
      const c = (APP_SOURCES[sel.value] || APP_SOURCES['그 외']).color;
      dot.style.background = c;
    }
    // 키보드: Enter 저장, Esc 닫기 (한글 입력 조합 중에는 무시)
    document.addEventListener('keydown', e => {
      const modal = document.getElementById('infoEditModal');
      if (!modal || modal.classList.contains('hidden')) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); closeInfoEditModal(); return; }
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT' && e.target.type === 'text' && modal.contains(e.target)) { e.preventDefault(); saveItemInfo(); }
    });
    
    function closeInfoEditModal() {
      fieldHintClearAll(document.getElementById('infoEditModal')); document.getElementById('infoEditModal').classList.add('hidden'); }

    async function convertModalCoordinateToAddress() {
      const coordinateInput = document.getElementById('modalCoordinateInput');
      const addressInput = document.getElementById('modalAddressInput');
      const button = document.getElementById('modalCoordConvertBtn');
      if (!coordinateInput || !addressInput || !button) return;

      const coords = parseLatitudeLongitude(coordinateInput.value);
      if (!coords) {
        fieldHint(coordinateInput, '"위도, 경도" 순서로 입력 · 예: 37.4979, 127.0276', v => !!parseLatitudeLongitude(v));
        coordinateInput.focus();
        return;
      }

      const apiKey = await getKakaoRestApiKey();
      if (!apiKey) {
        showToast('카카오 REST API 키가 필요함.');
        return;
      }

      const originalHtml = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<svg class="w-4 h-4 animate-spin" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M236,128a108,108,0,0,1-216,0c0-42.52,24.73-81.34,63-98.9A12,12,0,1,1,93,50.91C63.24,64.57,44,94.83,44,128a84,84,0,0,0,168,0c0-33.17-19.24-63.43-49-77.09A12,12,0,1,1,173,29.1C211.27,46.66,236,85.48,236,128Z"/></svg>`;
      button.classList.add('opacity-60', 'cursor-wait');

      try {
        const params = new URLSearchParams({ x: String(coords.lng), y: String(coords.lat), input_coord: 'WGS84' });
        const response = await fetch(`https://dapi.kakao.com/v2/local/geo/coord2address.json?${params.toString()}`, {
          method: 'GET', headers: { 'Authorization': `KakaoAK ${apiKey}` }
        });
        if (!response.ok) {
          if (response.status === 401) { localStorage.removeItem(KAKAO_API_KEY_STORAGE); throw new Error('REST API 키가 올바르지 않거나 권한 없음.'); }
          if (response.status === 429) throw new Error('API 호출 한도 초과. 잠시 후 다시 시도하기.');
          throw new Error(`주소 변환 요청 실패. (HTTP ${response.status})`);
        }
        const result = await response.json();
        const documentData = Array.isArray(result.documents) ? result.documents[0] : null;
        if (!documentData) throw new Error('해당 좌표에서 주소를 못 찾음.');
        const convertedAddress = documentData.road_address?.address_name || documentData.address?.address_name || '';
        if (!convertedAddress) throw new Error('도로명·지번 주소 모두 못 찾음.');
        addressInput.value = convertedAddress;
        addressInput.dispatchEvent(new Event('input', { bubbles: true }));
        copyConvertedAddress(convertedAddress);
      } catch (error) {
        console.error('Kakao coordinate-to-address error:', error);
        uiAlert(`주소 변환 실패.\n\n${error.message || '알 수 없는 오류.'}`);
      } finally {
        button.disabled = false; button.innerHTML = originalHtml; button.classList.remove('opacity-60', 'cursor-wait');
      }
    }

    function saveItemInfo() {
      const id = document.getElementById('modalInfoItemId').value;
      const newLCode = document.getElementById('modalLCodeInput').value.trim();
      const newNm = document.getElementById('modalHouseNmInput').value.trim();
      let newSchedule = document.getElementById('modalScheduleInput').value.trim();
      const newAddress = document.getElementById('modalAddressInput').value.trim();
      const newCoordinate = document.getElementById('modalCoordinateInput').value.trim();
      let newUrl = document.getElementById('modalUrlInput').value.trim();
      const newHasNoMap = document.getElementById('modalNoMapCheck').checked;
      const newIsWaiting = !!document.getElementById('modalWaitCheck')?.checked;
      const targetTabId = document.getElementById('modalTabSelect').value;
      const newCategory = document.getElementById('modalCategorySelect').value;

      const missing = [];
      if (!newLCode) missing.push(['modalLCodeInput', 'LCode 입력 필요']);
      if (!newNm) missing.push(['modalHouseNmInput', '이름 입력 필요']);
      if (missing.length) {
        missing.forEach(([id, m]) => fieldHint(document.getElementById(id), m));
        document.getElementById(missing[0][0])?.focus();
        return;
      }

      if (newSchedule === '정보없음' || newSchedule === '(정보없음)') {
        newSchedule = '';
      }

      if (newUrl && !newUrl.startsWith('http://') && !newUrl.startsWith('https://')) {
        newUrl = 'https://' + newUrl;
      }

      const currentTasks = getTasks();
      const itemIndex = currentTasks.findIndex(d => d.id === id);

      if (itemIndex !== -1) {
        const item = currentTasks[itemIndex];
        item.lCode = newLCode.replace(/\s+/g, ' ');
        item.houseNm = newNm;
        item.schedule = newSchedule;
        item.address = newAddress;
        item.coordinate = newCoordinate;
        item.customUrl = newUrl;
        item.hasNoMap = newHasNoMap;
        item.isWaiting = newIsWaiting; if (newIsWaiting) item.isDone = false;
        if (item.category !== newCategory || targetTabId !== activeTabId) item.group = '';   // 출처나 탭이 바뀌면 소그룹에서 빠짐
        item.category = newCategory;

        if (targetTabId !== activeTabId) {
          const targetTab = tabsData.find(t => t.id === targetTabId);
          if (targetTab) {
            currentTasks.splice(itemIndex, 1);
            saveTasks(currentTasks);

            if (!targetTab.tasks) targetTab.tasks = [];
            targetTab.tasks.push(item);
            saveTabs();

            showToast(`'${targetTab.title}' 탭으로 이동.`);
          }
        } else {
          saveTasks(currentTasks);
          showToast('정보 수정.');
        }

        renderList();
      }
      closeInfoEditModal();
    }

    function toggleDoneStatus(id) {
      const data = getTasks();
      const item = data.find(d => d.id === id);
      if (item) {
        item.isDone = !item.isDone;
        item.isWaiting = false;   // 완료했다가 되돌리면 작업 리스트로
        saveTasks(data);
        renderList();
        showToast(item.isDone ? '완료 목록으로 이동됨' : '진행 중 목록으로 복원됨');
      }
    }

    function processRawText() {
      const text = document.getElementById('rawTextInput').value;
      if (!text.trim()) return;

      const currentTab = getCurrentTab();
      const isParkTab = currentTab && (currentTab.type === 'park' || currentTab.title.includes('공원'));
      
      const lines = text.split('\n');
      let currentCategory = isParkTab ? '공원목록' : '청약홈';
      let isCompletedGroup = isTargetDoneForAdd;
      const parsedEvents = [];
      // 구글 시트에서 복사한 행: LCODE | 주소 | 아파트 명칭 | 준공 시한 | 비고(버림)
      // 같은 LCode가 이미 있으면 기존 항목을 덮어씀 (빈 칸은 기존 값 유지)
      const existingData = getTasks();
      const lcKey = v => String(v || '').replace(/\D/g, '');
      let overwritten = 0; const touched = new Set();
      const sheetSchedule = v => {
        v = String(v || '').trim(); if (!v) return '';
        let m = v.match(/^(20\d{2})\s*[-./]\s*(\d{1,2})$/); if (m) return `${m[1]}년${m[2].padStart(2, '0')}월예정`;
        m = v.match(/^(20\d{2})\s*[-./]?\s*(상반기|하반기)$/); if (m) return `${m[1]}년${m[2]}예정`;
        m = v.match(/^(20\d{2})$/); if (m) return `${m[1]}년예정`;
        return v;
      };

      const datePattern = /(\(?\d{4}년(?:\d{1,2}월|상반기|하반기)?[^\)]*예정\)?)/;
      const pendingPattern = /(\(?예정\)?)/;
      const noInfoPattern = /([\[\(]?\s*정보\s*없음\s*[\]\)]?)/;

      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return;

        if (line.includes('\t')) {
          const cells = line.replace(/\r$/, '').split('\t').map(c => c.trim());
          const key = lcKey(cells[0]);
          if (key.length !== 10) return;
          const lCodeFmt = `${key.slice(0, 3)} ${key.slice(3, 6)} ${key.slice(6)}`;
          const address = cells[1] || '', houseNm = cells[2] || '', schedule = sheetSchedule(cells[3]);
          const ex = existingData.find(t => lcKey(t.lCode) === key) || parsedEvents.find(t => lcKey(t.lCode) === key);
          if (ex) {
            if (houseNm) ex.houseNm = houseNm;
            if (address) ex.address = address;
            if (schedule) { ex.schedule = schedule; ex.hasNoMap = false; }
            if (existingData.includes(ex) && !touched.has(ex)) { touched.add(ex); overwritten++; }
            return;
          }
          parsedEvents.push({
            id: `item_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
            category: currentCategory, lCode: lCodeFmt, houseNm, address, schedule,
            hasNoMap: false, customUrl: '', isDone: isCompletedGroup
          });
          return;
        }

        if (trimmed.includes('--완료--')) {
          isCompletedGroup = true;
          return;
        }

        if (['청약홈', 'KB부동산', '부동산114', 'CMM', '공원목록', '그 외'].some(cat => trimmed.includes(cat))) {
          currentCategory = trimmed;
          return;
        }

        // 공원 탭의 텍스트 일괄 추가에서는
        // "LCode : 547 133 2130" 형식도 허용하고, 저장할 때 "LCode :" 접두어를 제거함.
        let lcodeMatch = trimmed.match(/^\d{3}\s*\d{3}\s*\d{4}/);
        let lCode = '';
        let rest = '';

        if (isParkTab) {
          const parkLcodeMatch = trimmed.match(/^LCode\s*:\s*(\d{3}\s*\d{3}\s*\d{4})(.*)$/i);
          if (parkLcodeMatch) {
            lCode = parkLcodeMatch[1];
            rest = parkLcodeMatch[2].trim();
          } else if (lcodeMatch) {
            lCode = lcodeMatch[0];
            rest = trimmed.replace(lCode, '').trim();
          }
        } else if (lcodeMatch) {
          lCode = lcodeMatch[0];
          rest = trimmed.replace(lCode, '').trim();
        }

        if (lCode) {
          const normalizedLCode = lCode.replace(/\s+/g, ' '); 

          let hasNoMap = false;
          if (noInfoPattern.test(rest)) {
            hasNoMap = true;
            rest = rest.replace(noInfoPattern, '').trim();
          }

          let scheduleText = '';
          let houseNm = rest;

          if (datePattern.test(rest)) {
            const match = rest.match(datePattern)[0];
            scheduleText = match.replace(/^[\(\[]|[\)\]]$/g, '').trim();
            houseNm = rest.replace(match, '').trim();
          } 
          else if (pendingPattern.test(rest)) {
            const match = rest.match(pendingPattern)[0];
            scheduleText = '예정';
            houseNm = rest.replace(match, '').trim();
          } 
          else {
            houseNm = rest.trim();
            scheduleText = ''; 
          }

          parsedEvents.push({
            id: `item_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 4)}`,
            category: currentCategory,
            lCode: normalizedLCode,
            houseNm: houseNm,
            schedule: scheduleText,
            hasNoMap: hasNoMap,
            customUrl: '',
            isDone: isCompletedGroup
          });
        }
      });

      if (parsedEvents.length > 0 || overwritten > 0) {
        const combinedData = [...existingData, ...parsedEvents];

        saveTasks(combinedData);
        closeTextInputModal();
        renderList();
        showToast([parsedEvents.length ? `${parsedEvents.length}개 추가` : '', overwritten ? `${overwritten}개 덮어씀` : ''].filter(Boolean).join(' · ') + '.');
      } else {
        fieldHint(document.getElementById('rawTextInput'), '식별코드(예: 523 353 2156)가 들어간 줄 필요', v => /\d{3}\s*\d{3}\s*\d{4}/.test(v));
      }
    }

    function getFacilityDateSortKey(schedule) {
      const value = String(schedule || '').replace(/[()\s]/g, '');
      if (!value || value === '예정' || value === '정보없음') return null;
      const yearMatch = value.match(/(20\d{2})년/);
      if (!yearMatch) return null;
      const year = Number(yearMatch[1]);
      const monthMatch = value.match(/년(1[0-2]|0?[1-9])월/);
      const month = monthMatch ? Number(monthMatch[1]) : 1;
      return year * 100 + month;
    }

    function sortFacilityItemsByDate(items) {
      return [...items].sort((a, b) => {
        const aKey = getFacilityDateSortKey(a.schedule);
        const bKey = getFacilityDateSortKey(b.schedule);
        if (aKey === null && bKey === null) return 0;
        if (aKey === null) return 1;
        if (bKey === null) return -1;
        return aKey - bKey;
      });
    }

    function isCurrentFacilityTab() {
      const currentTab = getCurrentTab();
      return !!(currentTab && (currentTab.type === 'facility' || currentTab.title === '시설'));
    }

    function updateFacilitySortControl() {
      const wrap = document.getElementById('facilitySortWrap');
      const button = document.getElementById('facilitySortBtn');
      if (!wrap) return;

      const isFacilityTab = isCurrentFacilityTab();
      wrap.classList.toggle('hidden', !isFacilityTab);
      wrap.classList.toggle('flex', isFacilityTab);

      if (button) {
        button.setAttribute('aria-pressed', String(isFacilityTab && facilityDateSortEnabled));
        button.classList.toggle('facility-sort-active', isFacilityTab && facilityDateSortEnabled);
        button.title = facilityDateSortEnabled ? '날짜순으로 정돈됨' : '날짜순으로 정돈';
        button.setAttribute('aria-label', button.title);
      }
    }

    function isFacilityDateSortEnabled() {
      return isCurrentFacilityTab() && facilityDateSortEnabled;
    }

    function sortFacilityByDate() {
      if (!isCurrentFacilityTab()) return;
      facilityDateSortEnabled = true;
      updateFacilitySortControl();
      renderList();
      showToast('시설 목록 날짜순 정돈.');
    }

    function toggleListSearch(forceState = null) {
      const wrap = document.getElementById('listSearchWrap');
      const input = document.getElementById('searchInput');
      const button = wrap ? wrap.querySelector('.list-search-toggle') : null;
      if (!wrap) return;

      const isOpen = wrap.dataset.open === 'true';
      const nextOpen = forceState === null ? !isOpen : !!forceState;
      wrap.dataset.open = nextOpen ? 'true' : 'false';
      if (button) button.setAttribute('aria-expanded', String(nextOpen));

      const popover = wrap.querySelector('.list-search-popover');
      if (popover) popover.setAttribute('aria-hidden', String(!nextOpen));

      if (nextOpen && input) {
        requestAnimationFrame(() => input.focus());
      } else if (!nextOpen && input) {
        // 닫으면 검색어와 표시를 지움
        input.value = '';
        input.blur();
        searchJump();
      }
    }

    // 검색창은 바깥을 눌러도 닫히지 않음. Esc는 검색창 안에서 누를 때만 닫음
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !e.target || e.target.id !== 'searchInput') return;
      toggleListSearch(false);
    });

    /* ===== 검색: 목록은 그대로 두고, 맞는 항목으로 바로 이동 ===== */
    let searchHitId = null;    // 지금 표시 중인 검색 결과 항목
    let searchHitIndex = 0;    // Enter로 다음 결과로 넘어갈 때의 순번
    function searchQuery() {
      const input = document.getElementById('searchInput');
      return input ? input.value.trim().toLowerCase() : '';
    }
    function searchMatches(q) {
      if (!q) return [];
      const hit = new Set(getTasks()
        .filter(i => String(i.houseNm || '').toLowerCase().includes(q) || String(i.lCode || '').toLowerCase().includes(q))
        .map(i => String(i.id)));
      // 화면에 보이는 순서(진행 중 → 완료, 위 → 아래)대로
      return [...document.querySelectorAll('#todoContainer .dash-row[data-id], #doneContainer .dash-row[data-id]')]
        .map(el => el.dataset.id).filter(id => hit.has(id));
    }
    function searchMarkHit() {
      document.querySelectorAll('.dash-row.is-search-hit').forEach(el => el.classList.remove('is-search-hit'));
      if (!searchHitId) return null;
      const row = document.querySelector(`#todoContainer .dash-row[data-id="${searchHitId}"], #doneContainer .dash-row[data-id="${searchHitId}"]`);
      if (row) row.classList.add('is-search-hit');
      return row;
    }
    // 입력할 때마다 첫 결과로, Enter는 다음 결과로 (step = 1)
    function searchJump(step = 0) {
      const q = searchQuery();
      const ids = searchMatches(q);
      if (!ids.length) { searchHitId = null; searchHitIndex = 0; searchMarkHit(); return; }   // 결과 없음: 목록 그대로
      searchHitIndex = step ? (searchHitIndex + step) % ids.length : 0;
      searchHitId = ids[searchHitIndex];
      let row = searchMarkHit();
      // 접힌 작은 그룹 안에 있으면 펼친 뒤 이동
      const sg = row && row.closest('.dash-sg.is-folded');
      if (sg) {
        const folds = sgFolds(), k = sgKey(sg.dataset.cat, sg.dataset.sg);
        folds.delete(k); sgSaveFolds(folds);
        renderList(); sgAnimateOpen(sg.dataset.cat, sg.dataset.sg);
        row = searchMarkHit();
      }
      if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    function searchKeydown(e) {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      searchJump(e.shiftKey ? searchMatches(searchQuery()).length - 1 : 1);
    }

    function renderList() {
      const data = getTasks();

      const todoContainer = document.getElementById('todoContainer');
      const doneContainer = document.getElementById('doneContainer');

      if (!todoContainer || !doneContainer) return;

      todoContainer.innerHTML = '';
      doneContainer.innerHTML = '';

      const todoItems = data.filter(i => !i.isDone && !i.isWaiting);   // 작업 대기는 작업 완료 아래 영역으로
      const doneItems = data.filter(i => i.isDone);
      const waitItems = data.filter(i => !i.isDone && i.isWaiting);

      updateFacilitySortControl();
      const facilityDateSortEnabled = isFacilityDateSortEnabled();
      const sortedTodoItems = facilityDateSortEnabled ? sortFacilityItemsByDate(todoItems) : todoItems;
      const sortedDoneItems = facilityDateSortEnabled ? sortFacilityItemsByDate(doneItems) : doneItems;

      updateTabCounts();
      document.getElementById('doneCount').innerText = doneItems.length;

      renderGroupedSection(sortedTodoItems, todoContainer, false);
      renderGroupedSection(sortedDoneItems, doneContainer, true);
      const waitContainer = document.getElementById('waitContainer');
      if (waitContainer) {
        document.getElementById('waitCount').innerText = waitItems.length;
        waitContainer.innerHTML = '';
        if (waitItems.length) renderGroupedSection(facilityDateSortEnabled ? sortFacilityItemsByDate(waitItems) : waitItems, waitContainer, false);
        else waitContainer.innerHTML = '<div class="wait-empty">항목을 여기로 끌어 놓으면 작업 대기</div>';
      }

      updateSelectionStyles();
      searchMarkHit();
    }

    /* ===== 소그룹: 출처별 묶음 안에서 직접 만드는 그룹 (진행 중 리스트만) ===== */
    const SG_FOLD_KEY = 'dashboard_group_folds_v1';
    const sgEsc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    function sgFolds() { try { return new Set(JSON.parse(localStorage.getItem(SG_FOLD_KEY) || '[]')); } catch (e) { return new Set(); } }
    function sgSaveFolds(set) { try { storeSet(SG_FOLD_KEY, JSON.stringify([...set])); } catch (e) {} }
    function sgKey(cat, g) { const t = getCurrentTab(); return (t && t.id || '') + '|' + cat + '|' + g; }
    function sgName(item) { return String(item && item.group || '').trim(); }
    function sgBuildHtml(items, rows, category) {
      const folds = sgFolds(), seen = new Set(); let html = '';
      // 그룹 없는 항목(새로 추가한 항목 포함)은 항상 소그룹보다 위에
      items.forEach((item, i) => { if (!sgName(item)) html += rows[i]; });
      items.forEach((item, i) => {
        const g = sgName(item);
        if (!g) return;
        if (seen.has(g)) return; seen.add(g);
        const idx = items.map((x, j) => sgName(x) === g ? j : -1).filter(j => j >= 0);
        const folded = folds.has(sgKey(category, g));
        html += `<div class="dash-sg${folded ? ' is-folded' : ''}" data-sg="${sgEsc(g)}" data-cat="${sgEsc(category)}">`
          + `<div class="dash-sg-head" role="button" aria-expanded="${!folded}" onclick="sgToggle(this)" ondragover="sgDragOver(event)" ondragleave="sgDragLeave(event)" ondrop="sgDrop(event, this)">`
          + `<svg class="dash-sg-chev" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z"/></svg>`
          + `<span class="dash-sg-name">${sgEsc(g)}</span><span class="dash-sg-n">${idx.length}</span></div>`
          + `<div class="dash-sg-body">${idx.map(j => rows[j]).join('')}</div></div>`;
      });
      return html;
    }
    function sgFromEl(el) { const w = el.closest('.dash-sg'); return w ? { cat: w.dataset.cat, g: w.dataset.sg } : null; }
    function sgMembers(cat, g) { return getTasks().filter(i => !i.isDone && i.category === cat && sgName(i) === g); }
    function sgToggle(head) {
      const c = sgFromEl(head); if (!c) return;
      const folds = sgFolds(), k = sgKey(c.cat, c.g);
      const opening = folds.has(k);
      if (opening) { folds.delete(k); sgSaveFolds(folds); renderList(); sgAnimateOpen(c.cat, c.g); return; }
      // 접을 때: 블라인드가 빠르게 말려 올라간 뒤 접힘
      const w = head.closest('.dash-sg'); if (w.dataset.closing) return; w.dataset.closing = '1';
      sgAnimateClose(w, () => { const f = sgFolds(); f.add(k); sgSaveFolds(f); renderList(); });
    }
    function sgAnimateClose(w, done) {
      const body = w.querySelector('.dash-sg-body'), chev = w.querySelector('.dash-sg-chev');
      const h = body ? body.scrollHeight : 0;
      if (!h || !w.animate) { done(); return; }
      const dur = Math.min(360, 200 + h * 0.4), ease = 'cubic-bezier(.22,1,.36,1)';
      body.style.overflow = 'hidden';
      const a = body.animate([{ height: h + 'px' }, { height: '0px' }], { duration: dur, easing: ease, fill: 'forwards' });
      [...body.children].forEach(r => r.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-h}px)` }], { duration: dur, easing: ease, fill: 'forwards' }));
      if (chev) chev.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(-90deg)' }], { duration: Math.min(220, dur), easing: ease, fill: 'forwards' });
      a.onfinish = done;
    }
    // 펼칠 때: 블라인드 커튼처럼 목록 한 장이 머리 줄 뒤에서 위→아래로 촤르륵 내려옴
    function sgAnimateOpen(cat, g) {
      const w = [...document.querySelectorAll('#todoContainer .dash-sg')].find(x => x.dataset.cat === cat && x.dataset.sg === g); if (!w || !w.animate) return;
      const body = w.querySelector('.dash-sg-body'), chev = w.querySelector('.dash-sg-chev');
      const h = body.scrollHeight; if (!h) return;
      const dur = Math.min(520, 300 + h * 0.6), ease = 'cubic-bezier(.22,1,.36,1)';
      body.style.overflow = 'hidden';
      // 틀은 0 → 원래 높이로 늘어나고, 안의 목록은 그만큼 위에서 내려와 아래 끝이 먼저 펼쳐지는 커튼 모양
      body.animate([{ height: '0px' }, { height: h + 'px' }], { duration: dur, easing: ease }).onfinish = () => { body.style.overflow = ''; };
      [...body.children].forEach(r => r.animate([{ transform: `translateY(${-h}px)` }, { transform: 'translateY(0)' }], { duration: dur, easing: ease }));
      if (chev) chev.animate([{ transform: 'rotate(-90deg)' }, { transform: 'rotate(0deg)' }], { duration: 220, easing: ease });
    }
    function sgAssign(name) {
      name = String(name || '').trim(); if (!name) return;
      const data = getTasks(); let n = 0;
      data.forEach(i => { if (selectedItemIds.has(String(i.id)) && !i.isDone) { i.group = name; n++; } });
      if (!n) { showToast('진행 중 항목만 묶을 수 있음.'); return; }
      saveTasks(data); renderList(); showToast(`${n}개 '${name}' 그룹으로 묶음.`);
    }
    function sgUngroupSelected() {
      const data = getTasks(); let n = 0;
      data.forEach(i => { if (selectedItemIds.has(String(i.id)) && sgName(i)) { i.group = ''; n++; } });
      if (n) { saveTasks(data); renderList(); showToast(`${n}개 그룹에서 뺌.`); }
    }
    function sgRename(cat, g, name) {
      name = String(name || '').trim(); if (!name || name === g) return;
      const data = getTasks(); data.forEach(i => { if (i.category === cat && sgName(i) === g) i.group = name; });
      const folds = sgFolds(); if (folds.delete(sgKey(cat, g))) { folds.add(sgKey(cat, name)); sgSaveFolds(folds); }
      saveTasks(data); renderList(); showToast(`그룹 이름 '${name}'(으)로 변경.`);
    }
    function sgUnwrap(cat, g) {
      const data = getTasks(); data.forEach(i => { if (i.category === cat && sgName(i) === g) i.group = ''; });
      const folds = sgFolds(); if (folds.delete(sgKey(cat, g))) sgSaveFolds(folds);
      saveTasks(data); renderList(); showToast(`'${g}' 그룹 풀림.`);
    }
    function sgSelectAll(cat, g) {
      selectedItemIds.clear(); sgMembers(cat, g).forEach(i => selectedItemIds.add(String(i.id)));
      const ids = [...selectedItemIds]; selAnchorId = ids[ids.length - 1] || null; updateSelectionStyles();
    }
    function sgNamesIn(cats) {
      const out = []; getTasks().forEach(i => { const g = sgName(i); if (g && !i.isDone && cats.includes(i.category) && !out.includes(g)) out.push(g); });
      return out;
    }
    // 그룹 머리 줄에 끌어다 놓기 = 그 그룹으로 넣기 (같은 출처 항목만)
    function sgDragOver(e) { if (!draggedItemId) return; e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('drag-over'); }
    function sgDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
    function sgDrop(e, head) {
      e.preventDefault(); e.stopPropagation(); head.classList.remove('drag-over');
      const c = sgFromEl(head); if (!c || !draggedItemId) return;
      const data = getTasks();
      const moving = data.filter(i => selectedItemIds.has(String(i.id)));
      if (!moving.length) return;
      const wait = !!head.closest('#waitSection');   // 작업 대기 영역의 머리 줄이면 작업 대기로
      moving.forEach(i => { i.category = c.cat; i.group = c.g; i.isDone = false; i.isWaiting = wait; });   // 다른 출처면 출처도 자동 변경
      const rest = data.filter(i => !moving.includes(i));
      let at = -1; rest.forEach((i, j) => { if (!i.isDone && !!i.isWaiting === wait && i.category === c.cat && sgName(i) === c.g) at = j; });
      rest.splice(at >= 0 ? at + 1 : rest.length, 0, ...moving);
      saveTasks(rest); renderList(); showToast(`${moving.length}개 '${c.g}' 그룹으로 이동.`);
    }
    // 출처 머리 줄(• 청약홈 등)에 끌어다 놓기 = 그 출처로 변경해서 맨 위에 넣기
    function catDragOver(e) { if (!draggedItemId) return; e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('drag-over'); }
    function catDragLeave(e) { e.currentTarget.classList.remove('drag-over'); }
    function catDrop(e, head) {
      e.preventDefault(); e.stopPropagation(); head.classList.remove('drag-over');
      if (!draggedItemId) return;
      const cat = head.dataset.cat, done = head.dataset.done === '1', wait = !!head.closest('#waitSection');
      const data = getTasks(), moving = data.filter(i => selectedItemIds.has(String(i.id)));
      if (!moving.length) return;
      const changed = moving.filter(i => i.category !== cat).length;
      moving.forEach(i => { i.category = cat; i.isDone = done; if (!done) i.isWaiting = wait; i.group = ''; });
      const rest = data.filter(i => !moving.includes(i));
      const at = rest.findIndex(i => i.category === cat && !!i.isDone === done && (done || !!i.isWaiting === wait));
      rest.splice(at >= 0 ? at : rest.length, 0, ...moving);
      saveTasks(rest); renderList();
      showToast(changed ? `${moving.length}개 '${cat}'(으)로 이동.` : `${moving.length}개 항목 이동 완료`);
    }
    // 출처 카테고리 표시 순서는 고정 (APP_SOURCES 순서). 목록에 없는 출처는 맨 뒤에 들어온 순서대로
    function catSortKeys(keys) {
      const order = Object.keys(APP_SOURCES);
      const rank = k => { const i = order.indexOf(k); return i < 0 ? order.length : i; };
      return keys.map((k, i) => [k, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
    }
    function renderGroupedSection(items, container, isDoneSection) {
      if (items.length === 0) {
        container.innerHTML = `
          <div class="text-center py-5 text-slate-400 text-xs bg-white rounded-lg border border-dashed border-slate-200">
            ${isDoneSection ? '완료된 작업 없음.' : '진행 중인 작업 없음.'}
          </div>
        `;
        return;
      }

      const currentTab = getCurrentTab();
      const isParkTab = currentTab && (currentTab.type === 'park' || currentTab.title.includes('공원'));

      const groups = {};
      items.forEach(item => {
        if (!groups[item.category]) groups[item.category] = [];
        groups[item.category].push(item);
      });

      for (const category of catSortKeys(Object.keys(groups))) {
        const groupItems = (isFacilityDateSortEnabled() ? sortFacilityItemsByDate(groups[category]) : groups[category]);
        const section = document.createElement('div');
        section.className = "space-y-1.5 pt-1 relative overflow-visible";

        let cardsHtml = groupItems.map(item => {
          const isNoMap = item.hasNoMap || item.schedule === '정보없음';
          const safeLCode = (item.lCode || '').replace(/'/g, "\\'");
          const safeHouseNm = item.houseNm.replace(/'/g, "\\'");
          const safeSchedule = (item.schedule === '정보없음' ? '' : item.schedule || '').replace(/'/g, "\\'");
          const escHtml = v => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          const safeAddress = escHtml(item.address);
          const safeAddressArg = String(item.address || '').replace(/'/g, "\\'");
          const safeUrl = (item.customUrl || '').replace(/'/g, "\\'");
          const safeCategory = (item.category || '청약홈').replace(/'/g, "\\'");
          const hasAddress = !!(item.address && item.address.trim());

          // ① LCode (가장 중요: 맨 왼쪽 고정 열)
          const lcodeHtml = `<button type="button" class="dash-lcode" onclick="event.stopPropagation(); dashCopyLCode(this, '${safeLCode}')">${escHtml(item.lCode)}</button>`;

          // ② 이름 (밑줄 없이, 링크 아이콘은 정보없음 칸 왼쪽)
          const hasUrl = !!(item.customUrl && item.customUrl.trim());
          // '(구역)'은 이름에서 떼어 태그로 표시 (저장된 이름은 그대로)
          const zoneRe = /\s*\(\s*구역\s*\)\s*/g;
          const isZone = zoneRe.test(item.houseNm);
          const displayNm = isZone ? item.houseNm.replace(zoneRe, ' ').replace(/\s{2,}/g, ' ').trim() : item.houseNm;
          const zoneTag = isZone ? '<span class="dash-tag-zone">구역</span>' : '';
          // 이름 클릭 = 이름 복사 (Ctrl+클릭은 다중 선택)
          const linkMark = hasUrl ? `<a class="dash-link-btn" href="${escHtml(item.customUrl)}" target="_blank" rel="noopener" draggable="false" onclick="event.stopPropagation()" aria-label="링크 열기"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M117.18,188.74a12,12,0,0,1,0,17l-5.12,5.12A58.26,58.26,0,0,1,70.6,228h0A58.62,58.62,0,0,1,29.14,127.92L63.89,93.17a58.64,58.64,0,0,1,98.56,28.11,12,12,0,1,1-23.37,5.44,34.65,34.65,0,0,0-58.22-16.58L46.11,144.89A34.62,34.62,0,0,0,70.57,204h0a34.41,34.41,0,0,0,24.49-10.14l5.11-5.12A12,12,0,0,1,117.18,188.74ZM226.83,45.17a58.65,58.65,0,0,0-82.93,0l-5.11,5.11a12,12,0,0,0,17,17l5.12-5.12a34.63,34.63,0,1,1,49,49L175.1,145.86A34.39,34.39,0,0,1,150.61,156h0a34.63,34.63,0,0,1-33.69-26.72,12,12,0,0,0-23.38,5.44A58.64,58.64,0,0,0,150.56,180h.05a58.28,58.28,0,0,0,41.47-17.17l34.75-34.75a58.62,58.62,0,0,0,0-82.91Z"/></svg></a>` : '';
          const nameHtml = `<span class="dash-name-text is-copy" onclick="dashCopyName(event, '${item.id}')">${escHtml(displayNm)}</span>${zoneTag}`;

          // ③ 일정 (입력된 형식 그대로)
          let schedHtml = '';
          if (item.schedule && item.schedule.trim() !== '' && item.schedule !== '정보없음') {
            const isDateSpecific = /\d{4}년|\d{1,2}월|\d{4}[.\-/]\d{1,2}/.test(item.schedule);
            schedHtml = isDateSpecific
              ? `<span class="dash-chip is-date"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,28H188V24a12,12,0,0,0-24,0v4H92V24a12,12,0,0,0-24,0v4H48A20,20,0,0,0,28,48V208a20,20,0,0,0,20,20H208a20,20,0,0,0,20-20V48A20,20,0,0,0,208,28ZM68,52a12,12,0,0,0,24,0h72a12,12,0,0,0,24,0h16V76H52V52ZM52,204V100H204V204Z"/></svg>${escHtml(item.schedule)}</span>`
              : `<span class="dash-chip is-pending"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm0,192a84,84,0,1,1,84-84A84.09,84.09,0,0,1,128,212Zm68-84a12,12,0,0,1-12,12H128a12,12,0,0,1-12-12V72a12,12,0,0,1,24,0v44h44A12,12,0,0,1,196,128Z"/></svg>${escHtml(item.schedule)}</span>`;
          }

          // ④ 정보없음
          const noInfoHtml = isNoMap ? `<span class="dash-noinfo" aria-label="정보없음"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,20A108,108,0,1,0,236,128,108.12,108.12,0,0,0,128,20Zm84,108a83.6,83.6,0,0,1-16.75,50.28L77.72,60.75A84,84,0,0,1,212,128ZM44,128A83.6,83.6,0,0,1,60.75,77.72L178.28,195.25A84,84,0,0,1,44,128Z"/></svg></span>` : '';

          // ⑤ 주소 (가장 조용하게: 핀 아이콘, 누르면 복사)
          const addrHtml = hasAddress ? `<button type="button" class="dash-addr" onclick="event.stopPropagation(); dashCopyAddress('${safeAddressArg}')" title="${safeAddress}" aria-label="주소 복사"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,60a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,60Zm0,64a20,20,0,1,1,20-20A20,20,0,0,1,128,124Zm0-112a92.1,92.1,0,0,0-92,92c0,77.36,81.64,135.4,85.12,137.83a12,12,0,0,0,13.76,0,259,259,0,0,0,42.18-39C205.15,170.57,220,136.37,220,104A92.1,92.1,0,0,0,128,12Zm31.3,174.71A249.35,249.35,0,0,1,128,216.89a249.35,249.35,0,0,1-31.3-30.18C80,167.37,60,137.31,60,104a68,68,0,0,1,136,0C196,137.31,176,167.37,159.3,186.71Z"/></svg></button>` : '';

          // ⑦ 호버 액션
          const actionsHtml = `<span class="dash-actions">${hasUrl ? `
              <a class="dash-act dash-act-link" href="${escHtml(item.customUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" aria-label="링크 열기"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228,104a12,12,0,0,1-24,0V69l-59.51,59.51a12,12,0,0,1-17-17L187,52H152a12,12,0,0,1,0-24h64a12,12,0,0,1,12,12Zm-44,24a12,12,0,0,0-12,12v64H52V84h64a12,12,0,0,0,0-24H48A20,20,0,0,0,28,80V208a20,20,0,0,0,20,20H176a20,20,0,0,0,20-20V140A12,12,0,0,0,184,128Z"/></svg></a>` : ''}
              <button type="button" class="dash-act" onclick="event.stopPropagation(); toggleDoneStatus('${item.id}')" aria-label="${isDoneSection ? '진행 복원' : '작업 완료'}">${isDoneSection
                ? '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M236,144a68.07,68.07,0,0,1-68,68H80a12,12,0,0,1,0-24h88a44,44,0,0,0,0-88H61l27.52,27.51a12,12,0,0,1-17,17l-48-48a12,12,0,0,1,0-17l48-48a12,12,0,1,1,17,17L61,76H168A68.08,68.08,0,0,1,236,144Z"/></svg>'
                : '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"/></svg>'}</button>
              <button type="button" class="dash-act" onclick="event.stopPropagation(); openInfoEditModal('${item.id}', '${safeLCode}', '${safeHouseNm}', '${safeSchedule}', '${safeAddressArg}', '${String(item.coordinate || '').replace(/'/g, "\\'")}', ${isNoMap}, '${safeUrl}', '${safeCategory}')" aria-label="정보 수정"><svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232.49,55.51l-32-32a12,12,0,0,0-17,0l-96,96A12,12,0,0,0,84,128v32a12,12,0,0,0,12,12h32a12,12,0,0,0,8.49-3.51l96-96A12,12,0,0,0,232.49,55.51ZM192,49l15,15L196,75,181,60Zm-69,99H108V133l56-56,15,15Zm105-7.43V208a20,20,0,0,1-20,20H48a20,20,0,0,1-20-20V48A20,20,0,0,1,48,28h67.43a12,12,0,0,1,0,24H52V204H204V140.57a12,12,0,0,1,24,0Z"/></svg></button>
            </span>`;

          

          return `
            <div draggable="true" 
                 data-id="${item.id}"
                 onclick="handleCardClick(event, '${item.id}')"
                 ondragstart="handleDragStart(event, '${item.id}')"
                 ondragend="handleDragEnd(event)"
                 ondragover="handleDragOver(event)"
                 ondragleave="handleDragLeave(event)"
                 ondrop="handleDrop(event, '${item.id}')"
                 class="dash-row${isDoneSection ? ' is-done' : ''}">
              ${lcodeHtml}
              <div class="dash-name">${nameHtml}${actionsHtml}</div>
              <div class="dash-sched">${schedHtml}</div>
              <div class="dash-slot">${linkMark}</div>
              <div class="dash-slot">${noInfoHtml}</div>
              <div class="dash-slot">${addrHtml}</div>
            </div>
          `;
        });
        cardsHtml = isDoneSection ? cardsHtml.join('') : sgBuildHtml(groupItems, cardsHtml, category);   // 진행 중만 소그룹으로 묶음

        section.innerHTML = `
          <h3 class="dash-cat-head text-xs font-bold text-slate-500 flex items-center gap-1.5 pt-0.5 pb-0.5" data-cat="${String(category).replace(/"/g, '&quot;')}" data-done="${isDoneSection ? 1 : 0}" ondragover="catDragOver(event)" ondragleave="catDragLeave(event)" ondrop="catDrop(event, this)">
            <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${(APP_SOURCES[category]||APP_SOURCES['그 외']).color}"></span>
            <span class="text-slate-600">${category}</span>
            <span class="font-normal text-slate-400">(${groupItems.length})</span>
          </h3>
          <div class="dash-list">
            ${cardsHtml}
          </div>
        `;

        container.appendChild(section);
      }
    }

    // LCode 복사: 칩 자체에 '복사됨' 표시
    function dashCopyLCode(btn, text) {
      const done = () => showToast(`식별코드 [${text}] 복사됨`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { appCalFallbackCopy(text); done(); });
      else { appCalFallbackCopy(text); done(); }
    }
    function dashCopyName(e, id) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;   // 다중 선택은 그대로
      const item = getTasks().find(t => t.id === id); if (!item) return;
      const name = String(item.houseNm || '').replace(/\(\s*구역\s*\)/g, '').replace(/\s+/g, '');   // '(구역)'은 빼고 복사
      const done = () => showToast(`이름 [${name}] 복사됨`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(name).then(done, () => { appCalFallbackCopy(name); done(); });
      else { appCalFallbackCopy(name); done(); }
    }
    function dashCopyAddress(addr) {
      const done = () => showToast('주소 복사.');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(addr).then(done, () => { appCalFallbackCopy(addr); done(); });
      else { appCalFallbackCopy(addr); done(); }
    }

    /* ===== 클립보드 수집함 (항상 위 미니 창) =====
       Ctrl+V로 모으고, 항목 클릭으로 다시 복사. 크롬·엣지는 '항상 위' 창, 그 외는 대시보드 안 미니 창 */
    // BEGIN SHEET PAIR
    let sheetPair = { code: '', address: '', road: '', jibun: '', busy: false, version: 0, message: '' };
    function pairCode(value) {
      const short = String(value || '').trim().match(/^(?:\[?LCode\s*[:：]\s*)?(\d{6})\]?$/i);
      if (short) return short[1];
      const m = String(value || '').trim().match(/^(?:\[?LCode\s*[:：]\s*)?(\d{3}\s*\d{3}\s*\d{4})\]?$/i);
      if (!m) return '';
      const n = m[1].replace(/\s/g, ''); return n.slice(0,3)+' '+n.slice(3,6)+' '+n.slice(6);
    }
    function pairTSV(code, address) {
      const c = pairCode(code), a = String(address || '').replace(/[\t\r\n]+/g, ' ').trim();
      return c && a && !/^[=+@-]/.test(a) ? c+'\t'+a : '';
    }
    function pairRender() {
      if (!clipHost) return;
      const p = clipHost.querySelector('.sheet-pair'); if (!p) return;
      for (const key of ['code','address']) { const el = p.querySelector('[data-pair='+key+']'); if (el.value !== sheetPair[key]) el.value = sheetPair[key]; }
      p.querySelector('[data-pair=message]').textContent = sheetPair.message || '';
      p.querySelector('[data-pair=copy]').disabled = sheetPair.busy || !pairTSV(sheetPair.code, sheetPair.address);
      p.querySelector('[data-pair=road]').disabled = !sheetPair.road || sheetPair.busy;
      p.querySelector('[data-pair=jibun]').disabled = !sheetPair.jibun || sheetPair.busy;
    }
    function pairReset() {
      sheetPair = {code:'',address:'',road:'',jibun:'',busy:false,version:sheetPair.version+1,message:''}; pairRender();
    }
    async function pairIngest(raw, explicit = false) {
      const text = String(raw || '').trim();
      const lines = text.split(/\r?\n/).filter(x=>x.trim());
      const cells = text.split('\t');
      const code = pairCode(text) || (lines.length===1 && cells.length>=2 ? pairCode(cells[0]) : '') || (lines.length<=3 ? lines.map(pairCode).find(Boolean) : '');
      if (code) sheetPair.code = code;
      const c = coordParse(text);
      if (lines.length===1 && cells.length>=2 && pairCode(cells[0]) && !c) {
        sheetPair.version++; sheetPair.busy=false; sheetPair.address=cells[1].trim(); sheetPair.road=''; sheetPair.jibun=''; sheetPair.message='LCode와 주소 입력됨'; pairRender(); return true;
      }
      if (!c) {
        if (!code && explicit && text && !/\n/.test(text) && /(시|도|군|구)\s/.test(text)) {
          sheetPair.version++; sheetPair.busy=false; sheetPair.address=text; sheetPair.road=''; sheetPair.jibun=''; sheetPair.message='주소 입력됨';
        } else if (code) sheetPair.message='LCode 입력됨 · 주소를 확인한 뒤 함께 복사';
        pairRender(); return !!code;
      }
      // 외부 기록에서 좌표를 읽었을 때는 API 키 입력창을 자동으로 띄우지 않음.
      if (!explicit && !localStorage.getItem(KAKAO_API_KEY_STORAGE)) { sheetPair.message='좌표를 위 입력칸에 붙여넣어 주소 변환'; pairRender(); return false; }
      const version=++sheetPair.version;
      sheetPair.busy=true; sheetPair.address=''; sheetPair.road=''; sheetPair.jibun=''; sheetPair.message='주소 변환 중…'; pairRender();
      try {
        const hit=coordHistLoad().find(h=>Math.abs(h.lat-c.lat)<1e-7 && Math.abs(h.lng-c.lng)<1e-7);
        const a=hit || await coordLookup(c.lat,c.lng);
        if (version!==sheetPair.version) return false;
        if (!a.road && !a.jibun) throw new Error('해당 좌표의 주소를 찾지 못했습니다.');
        sheetPair.road=a.road || ''; sheetPair.jibun=a.jibun || ''; sheetPair.address=sheetPair.road || sheetPair.jibun;
        sheetPair.message=sheetPair.road ? '도로명 주소 선택됨' : '도로명 없음 · 지번 주소 선택됨';
        if (!hit) coordHistSave([{id:'g'+Date.now().toString(36),lat:c.lat,lng:c.lng,road:sheetPair.road,jibun:sheetPair.jibun,at:Date.now()},...coordHistLoad()]);
        coordRender(true);
      } catch(e) { if(version===sheetPair.version)sheetPair.message=e.message || '주소 변환 실패'; }
      finally { if(version===sheetPair.version){sheetPair.busy=false;pairRender();} }
      return true;
    }
    async function pairCopy() {
      const text=pairTSV(sheetPair.code,sheetPair.address); if(!text || sheetPair.busy)return;
      const doc=clipHost.ownerDocument, nav=doc.defaultView.navigator;
      const fallback=()=>{const t=doc.createElement('textarea');t.value=text;t.style.position='fixed';doc.body.appendChild(t);t.select();let ok=false;try{ok=doc.execCommand('copy');}finally{t.remove();}if(!ok)throw new Error('복사 권한을 확인해 주세요.');};
      clipMuted=true;clipLastSeen=text;
      try {
        if(nav.clipboard && nav.clipboard.writeText){try{await nav.clipboard.writeText(text);}catch(e){fallback();}}else fallback();
        sheetPair.message='복사됨 · 시트 A열 셀에서 Ctrl+V';
      }catch(e){sheetPair.message='복사 실패 · '+e.message;}
      finally{clipMuted=false;pairRender();}
    }
    function pairBuild(host) {
      const p=host.querySelector('.sheet-pair');
      p.addEventListener('paste',e=>{
        e.stopPropagation();const key=e.target.dataset.pair;
        if(key==='address')return;
        e.preventDefault();pairIngest(e.clipboardData.getData('text/plain'),true);
      });
      p.addEventListener('input',e=>{
        const key=e.target.dataset.pair;
        if(key==='code'){sheetPair.code=e.target.value;sheetPair.message='';}
        if(key==='address'){sheetPair.version++;sheetPair.busy=false;sheetPair.address=e.target.value;sheetPair.road='';sheetPair.jibun='';sheetPair.message='직접 입력 주소';}
        pairRender();
      });
      p.addEventListener('keydown',e=>{if(e.key==='Enter' && !e.isComposing && e.target.dataset.pair==='input'){e.preventDefault();pairIngest(e.target.value,true);e.target.value='';}});
      p.addEventListener('click',e=>{
        const key=e.target.dataset.pair;
        if(key==='copy')pairCopy();
        if(key==='road'||key==='jibun'){sheetPair.address=sheetPair[key];sheetPair.message=key==='road'?'도로명 주소 선택됨':'지번 주소 선택됨';pairRender();}
      });
      pairRender();
    }
    // END SHEET PAIR

    const CLIP_KEY = 'dashboard_clipboard_v1', CLIP_MAX = 50;
    let clipWin = null, clipHost = null;
    function clipLoad() { try { const a = JSON.parse(localStorage.getItem(CLIP_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function clipSave(items) {
      const pinned = items.filter(x => x.pinned), rest = items.filter(x => !x.pinned).slice(0, Math.max(0, CLIP_MAX - pinned.length));
      try { storeSet(CLIP_KEY, JSON.stringify([...pinned, ...rest])); } catch (e) {}
    }
    function clipType(t) {
      const v = t.trim();
      if (/^\d{3} ?\d{3} ?\d{4}$/.test(v)) return ['lcode', 'LCode'];
      if (/^https?:\/\//i.test(v)) return ['url', '링크'];
      if (/^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+$/.test(v)) return ['coord', '좌표'];
      if (/^\d+$/.test(v)) return ['num', '숫자'];
      if (/(시|도|군|구)\s/.test(v) && /(동|읍|면|로|길|가)(\s|\d|$)/.test(v)) return ['addr', '주소'];
      return ['text', '글자'];
    }
    function clipAdd(raw, updatePair = true) {
      const text = String(raw || '').replace(/\r\n?/g, '\n').trim(); if (!text) return 0;
      if (!clipMuted && updatePair) pairIngest(text);
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const parts = lines.length > 1 && lines.length <= 30 ? lines : [text];
      let items = clipLoad();
      parts.slice().reverse().forEach(p => {
        const ex = items.find(x => x.text === p);
        items = items.filter(x => x.text !== p);
        items.unshift({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: p, pinned: !!(ex && ex.pinned), at: Date.now() });
      });
      items.sort((a, b) => (b.pinned - a.pinned));
      clipSave(items); clipRender(); return parts.length;
    }
    function clipCSS() { return `
      *{box-sizing:border-box}
      .sheet-pair{flex:0 0 auto;padding:12px;border-bottom:1px solid #c7d2fe;background:#eef2ff}
      .sheet-pair-grid{display:grid;grid-template-columns:104px minmax(0,1fr);gap:8px}
      .sheet-pair label{display:block;font-size:11px;font-weight:700;color:#475569}
      .sheet-pair input{display:block;box-sizing:border-box;width:100%;min-width:0;height:32px;border:1px solid var(--clip-box-border);border-radius:var(--clip-box-radius);padding:4px 8px;font:inherit;font-size:12.5px;background:var(--clip-box-bg);color:#1e293b;outline:none}
      .sheet-pair input:focus-visible{border-color:#a5b4fc;outline:2px solid #e0e7ff;outline-offset:1px}
      .sheet-pair input::placeholder{color:#c5cbd3;opacity:1;font-weight:400}
      .sheet-pair [data-pair=input]{margin-bottom:8px}
      .sheet-pair label input{margin-top:4px}
      .sheet-pair-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:8px}
      .sheet-pair-address-actions{display:flex;gap:8px;margin-left:auto}
      .sheet-pair-status:empty{display:none}
      .sheet-pair button{min-height:32px;display:inline-flex;align-items:center;justify-content:center;line-height:16px;border:1px solid var(--clip-box-border);background:var(--clip-box-bg);border-radius:var(--clip-box-radius);padding:6px 10px;font-size:12px;cursor:pointer}
      .sheet-pair button[data-pair=copy]{background:#4f46e5;color:white;font-weight:700}
      .sheet-pair button:disabled{opacity:.4;cursor:default}
      .sheet-pair-status{margin-top:6px;font-size:11px;color:#475569;line-height:1.4}
      .clip{--clip-box-border:#e2e8f0;--clip-box-radius:8px;--clip-box-bg:#fff;display:flex;flex-direction:column;height:100%;font-family:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif;color:#1e293b;background:#f8fafc}
      .clip-head{display:flex;align-items:center;gap:8px;height:44px;padding:0 8px 0 14px;border-bottom:1px solid #e2e8f0;background:#fff;flex:0 0 auto;-webkit-user-select:none;user-select:none}
      .clip-head h4{display:flex;align-items:center;gap:6px;margin:0;font-size:13px;font-weight:800;line-height:16px}
      .clip-head h4 svg{width:16px;height:16px;color:#4f46e5}
      .clip-count{height:18px;padding:0 6px;border-radius:9px;background:#eef2ff;color:#4f46e5;font-size:10.5px;font-weight:700;line-height:18px}
      .clip-sp{flex:1}
      .clip-ib{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:7px;background:transparent;color:#94a3b8;cursor:pointer}
      .clip-ib svg{width:14px;height:14px}
      .clip-ib:hover{background:#f1f5f9;color:#475569}
      .clip-ib.danger:hover{background:#fef2f2;color:#dc2626}
      .clip-sw{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 6px;border:0;border-radius:7px;background:transparent;color:#94a3b8;font:inherit;font-size:11px;font-weight:700;line-height:14px;cursor:pointer}
      .clip-sw:hover{background:#f1f5f9}
      .clip-sw-track{position:relative;width:28px;height:16px;border-radius:8px;background:#cbd5e1;transition:background-color .15s ease}
      .clip-sw-track i{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(15,23,42,.2);transition:transform .15s ease}
      .clip-sw.on{color:#4f46e5}
      .clip-sw.on .clip-sw-track{background:#4f46e5}
      .clip-sw.on .clip-sw-track i{transform:translateX(12px)}
      .clip-sw.need{color:#d97706}
      .clip-sw.need .clip-sw-track{background:#fbbf24}
      .mw-tabs{display:flex;align-items:center;gap:2px;min-width:0}
      .mw-tab{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;border:0;border-radius:7px;background:transparent;color:#94a3b8;font:inherit;font-size:12.5px;font-weight:800;line-height:16px;cursor:pointer}
      .mw-tab svg{width:14px;height:14px}
      .mw-tab:hover{color:#475569}
      .mw-tab.active{background:#eef2ff;color:#1e293b}
      .mw-tab.active svg{color:#4f46e5}
      /* 좁은 창: 줄바꿈 없이 → 글자 숨기고 아이콘만 */
      .clip{container-type:inline-size}
      .clip-head>*,.mw-tab,.clip-sw{flex-shrink:0;white-space:nowrap}
      .mw-tabs{flex-shrink:1;overflow:hidden}
      .mw-tab svg,.clip-ib svg{flex:0 0 auto}
      @container (max-width:330px){.clip-head{gap:4px;padding-left:8px}.mw-lb,.clip-sw-label{display:none}.mw-tab{padding:0 7px}.clip-sw{padding:0 4px}}
      @container (max-width:230px){.clip-head{gap:2px;padding:0 4px}.clip-count{padding:0 5px}.clip-ib{width:26px}}
      @container (max-width:200px){.mw-tab{padding:0 5px;gap:4px}.clip-ib{width:24px}}
      [data-mode=coord] .clip-sw,[data-mode=coord] [data-act=add],[data-mode=coord] .clip-drop,[data-mode=coord] .clip-list{display:none !important}
      .coord-panel{display:none;flex:1;min-height:0;flex-direction:column}
      [data-mode=coord] .coord-panel{display:flex}
      .coord-in{margin:10px 10px 0;flex:0 0 auto}
      .coord-in textarea{display:block;width:100%;height:40px;padding:11px 10px;border:1px dashed #c7d2fe;border-radius:8px;background:#fff;color:#1e293b;font:inherit;font-size:12px;line-height:16px;resize:none;outline:none;text-align:center;white-space:nowrap;overflow:hidden}
      .coord-in textarea::placeholder{color:#a5b4fc;font-weight:600}
      .coord-in textarea:focus{border-style:solid;border-color:#818cf8;box-shadow:0 0 0 3px rgba(99,102,241,.12)}
      .coord-msg{margin:6px 12px 0;font-size:11px;font-weight:600;line-height:14px;color:#64748b}
      .coord-msg:empty{display:none}
      .coord-msg.err{color:#dc2626}
      .coord-list{flex:1;overflow-y:auto;padding:8px 10px 10px}
      .coord-card{margin-bottom:6px;padding:6px 6px 8px 10px;border:1px solid #e2e8f0;border-radius:8px;background:#fff}
      .coord-card.new{border-color:#a5b4fc;box-shadow:0 0 0 3px rgba(99,102,241,.08)}
      .coord-top{display:flex;align-items:center;gap:6px;height:24px}
      .coord-xy{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;color:#0369a1;line-height:16px;cursor:copy}
      .coord-top .clip-ib{width:24px;height:24px;opacity:0}
      .coord-card:hover .coord-top .clip-ib{opacity:1}
      .coord-addr{display:flex;align-items:center;gap:8px;min-height:26px;margin:2px 0 0 -4px;padding:4px 6px;border-radius:6px;cursor:copy}
      .coord-addr:hover{background:#f5f7ff}
      .coord-lb{flex:0 0 auto;width:38px;height:18px;border-radius:4px;background:#ecfdf5;color:#047857;font-size:10px;font-weight:700;line-height:18px;text-align:center}
      .coord-addr + .coord-addr .coord-lb{background:#f1f5f9;color:#475569}
      .coord-v{flex:1;min-width:0;font-size:12px;font-weight:600;line-height:16px;color:#1e293b;word-break:keep-all}
      .coord-addr.copied,.coord-xy.copied{background:#f0fdf4}
      .coord-addr.copied .coord-v{color:#15803d}
      .coord-none{margin-top:4px;font-size:11px;color:#94a3b8}
      .clip-drop{margin:10px 10px 0;flex:0 0 auto}
      .clip-drop[hidden]{display:none}
      .clip-head .clip-ib.on{background:#eef2ff;color:#4f46e5}
      .clip-list{padding-top:10px !important}
      .clip-drop textarea{display:block;width:100%;height:40px;white-space:nowrap;overflow:hidden;padding:11px 10px;border:1px dashed #c7d2fe;border-radius:8px;background:#fff;color:#1e293b;font:inherit;font-size:12px;line-height:16px;resize:none;outline:none;text-align:center}
      .clip-drop textarea::placeholder{color:#a5b4fc;font-weight:600}
      .clip-drop textarea:focus{border-style:solid;border-color:#818cf8;box-shadow:0 0 0 3px rgba(99,102,241,.12)}
      .clip-list{flex:1;overflow-y:auto;padding:4px 10px 10px}
      .clip-empty{padding:28px 8px;color:#94a3b8;font-size:12px;line-height:18px;text-align:center}
      .clip-row{position:relative;display:flex;align-items:center;gap:8px;min-height:40px;margin-bottom:4px;padding:6px 6px 6px 8px;border:1px solid var(--clip-box-border);border-radius:var(--clip-box-radius);background:var(--clip-box-bg);cursor:copy;transition:border-color .12s ease,background-color .12s ease}
      .clip-row:hover{border-color:#c7d2fe;background:#fafaff}
      .clip-row.pinned{border-color:#c7d2fe}
      .clip-row.copied{border-color:#86efac;background:#f0fdf4}
      .clip-tag{flex:0 0 auto;width:38px;height:18px;border-radius:4px;font-size:10px;font-weight:700;line-height:18px;text-align:center}
      .clip-tag.lcode{background:#eef2ff;color:#4338ca}.clip-tag.num{background:#f1f5f9;color:#475569}.clip-tag.addr{background:#ecfdf5;color:#047857}
      .clip-tag.coord{background:#f0f9ff;color:#0369a1}.clip-tag.url{background:#fff7ed;color:#c2410c}.clip-tag.text{background:#f8fafc;color:#94a3b8}
      .clip-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
      .clip-text{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12.5px;font-weight:600;line-height:16px}
      .clip-row[data-type=lcode] .clip-text,.clip-row[data-type=num] .clip-text,.clip-row[data-type=coord] .clip-text{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:700}
      .clip-sub{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:10.5px;color:#94a3b8;line-height:14px}
      .clip-done{display:none;font-size:11px;font-weight:700;color:#15803d;line-height:16px}
      .clip-row.copied .clip-done{display:block}
      .clip-acts{display:flex;gap:2px;flex:0 0 auto}
      .clip-acts .clip-ib{width:24px;height:24px;opacity:0}
      .clip-row:hover .clip-acts .clip-ib,.clip-acts .clip-ib.on{opacity:1}
      .clip-acts .clip-ib.on{color:#4f46e5}
      .clip-foot{flex:0 0 auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:6px 14px 8px;border-top:1px solid #e2e8f0;background:#fff;color:#94a3b8;font-size:10.5px;line-height:14px}
    `; }
    const CLIP_ICON = {
      clip: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M200,28H165.47a51.88,51.88,0,0,0-74.94,0H56A20,20,0,0,0,36,48V216a20,20,0,0,0,20,20H200a20,20,0,0,0,20-20V48A20,20,0,0,0,200,28ZM155.71,60H100.29a28,28,0,0,1,55.42,0ZM196,212H60V52H77.41A52.13,52.13,0,0,0,76,64v8A12,12,0,0,0,88,84h80a12,12,0,0,0,12-12V64a52.13,52.13,0,0,0-1.41-12H196Z"/></svg>',
      pin: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M238.15,78.54,177.46,17.86a20,20,0,0,0-28.3,0L97.2,70c-12.43-3.33-36.68-5.72-61.74,14.5a20,20,0,0,0-1.6,29.73l45.46,45.47-39.8,39.8a12,12,0,0,0,17,17l39.8-39.81,45.47,45.46A20,20,0,0,0,155.91,228c.46,0,.93,0,1.4-.05A20,20,0,0,0,171.87,220c4.69-6.23,11-16.13,14.44-28s3.45-22.88.16-33.4l51.7-51.87A20,20,0,0,0,238.15,78.54Zm-74.26,68.79a12,12,0,0,0-2.23,13.84c3.43,6.86,6.9,21-6.28,40.65L54.08,100.53c21.09-14.59,39.53-6.64,41-6a11.67,11.67,0,0,0,13.81-2.29l54.43-54.61,55,55Z"/></svg>',
      x: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z"/></svg>',
      pinmap: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M128,60a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,60Zm0,64a20,20,0,1,1,20-20A20,20,0,0,1,128,124Zm0-112a92.1,92.1,0,0,0-92,92c0,77.36,81.64,135.4,85.12,137.83a12,12,0,0,0,13.76,0,259,259,0,0,0,42.18-39C205.15,170.57,220,136.37,220,104A92.1,92.1,0,0,0,128,12Zm31.3,174.71A249.35,249.35,0,0,1,128,216.89a249.35,249.35,0,0,1-31.3-30.18C80,167.37,60,137.31,60,104a68,68,0,0,1,136,0C196,137.31,176,167.37,159.3,186.71Z"/></svg>',
      plus: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228,128a12,12,0,0,1-12,12H140v76a12,12,0,0,1-24,0V140H40a12,12,0,0,1,0-24h76V40a12,12,0,0,1,24,0v76h76A12,12,0,0,1,228,128Z"/></svg>',
      trash: '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,48H180V36A28,28,0,0,0,152,8H104A28,28,0,0,0,76,36V48H40a12,12,0,0,0,0,24h4V208a20,20,0,0,0,20,20H192a20,20,0,0,0,20-20V72h4a12,12,0,0,0,0-24ZM100,36a4,4,0,0,1,4-4h48a4,4,0,0,1,4,4V48H100Zm88,168H68V72H188ZM116,104v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Zm48,0v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Z"/></svg>'
    };
    function clipRender() {
      if (!clipHost) return;
      const doc = clipHost.ownerDocument, items = clipLoad();
      const map = typeof memoLCodeMap === 'function' ? memoLCodeMap() : new Map();
      const cnt = clipHost.querySelector('.clip-count'); if (cnt) cnt.textContent = items.length;
      const list = clipHost.querySelector('.clip-list');
      if (!items.length) { list.innerHTML = '<div class="clip-empty">복사한 내용을 위 칸에 붙여넣기.<br>항목을 누르면 다시 복사됨.</div>'; return; }
      list.innerHTML = items.map(x => {
        const [ty, label] = clipType(x.text);
        const nm = ty === 'lcode' ? map.get(x.text.replace(/\D/g, '')) : '';
        const lines = x.text.split('\n').length;
        return `<div class="clip-row${x.pinned ? ' pinned' : ''}" data-id="${x.id}" data-type="${ty}" title="${memoEsc(x.text)}">
          <span class="clip-tag ${ty}">${label}</span>
          <span class="clip-body"><span class="clip-text">${memoEsc(x.text.split('\n')[0])}${lines > 1 ? ` <span class="clip-sub">외 ${lines - 1}줄</span>` : ''}</span>${nm ? `<span class="clip-sub">${memoEsc(nm)}</span>` : ''}<span class="clip-done">복사됨</span></span>
          <span class="clip-acts"><button type="button" class="clip-ib${x.pinned ? ' on' : ''}" data-act="pin" aria-label="고정">${CLIP_ICON.pin}</button><button type="button" class="clip-ib danger" data-act="del" aria-label="삭제">${CLIP_ICON.x}</button></span>
        </div>`;
      }).join('');
    }
    function clipBuild(host) {
      clipHost = host; const doc = host.ownerDocument;
      host.innerHTML = `<div class="clip">
        <div class="clip-head"><div class="mw-tabs"><button type="button" class="mw-tab active" data-tab="clip" title="클립보드">${CLIP_ICON.clip}<span class="mw-lb">클립보드</span><span class="clip-count">0</span></button><button type="button" class="mw-tab" data-tab="coord" title="좌표">${CLIP_ICON.pinmap}<span class="mw-lb">좌표</span></button></div><span class="clip-sp"></span>
          <button type="button" class="clip-sw" data-act="bridge" role="switch" aria-checked="false" title="외부 복사 자동 추가"><span class="clip-sw-label">외부</span><span class="clip-sw-track"><i></i></span></button>
          <button type="button" class="clip-ib" data-act="add" aria-label="직접 입력">${CLIP_ICON.plus}</button>
          <button type="button" class="clip-ib danger" data-act="clear" aria-label="고정 안 한 항목 모두 삭제">${CLIP_ICON.trash}</button>
          ${host.dataset.inline ? `<button type="button" class="clip-ib" data-act="close" aria-label="닫기">${CLIP_ICON.x}</button>` : ''}</div>
        <section class="sheet-pair" aria-label="LCode와 주소 함께 복사">
          <input data-pair="input" aria-label="좌표 또는 LCode 붙여넣기" placeholder="좌표 / LCode 붙여넣기 · 자동 인식" spellcheck="false">
          <div class="sheet-pair-grid"><label>LCode<input data-pair="code" placeholder="584 472 9261" spellcheck="false"></label><label>주소<input data-pair="address" placeholder="좌표를 붙여넣으면 자동 변환"></label></div>
          <div class="sheet-pair-actions"><button type="button" data-pair="copy">시트에 함께 복사</button><div class="sheet-pair-address-actions"><button type="button" data-pair="road">도로명</button><button type="button" data-pair="jibun">지번</button></div></div>
          <div class="sheet-pair-status" data-pair="message" role="status"></div>
        </section>
        <div class="clip-drop" hidden><textarea placeholder="입력 후 Enter · Esc로 닫기" spellcheck="false"></textarea></div>
        <div class="clip-list"></div>
        <div class="coord-panel"><div class="coord-in"><textarea placeholder="좌표 붙여넣기 · 입력 후 Enter" spellcheck="false"></textarea></div><div class="coord-msg"></div><div class="coord-list"></div></div></div>`;
      pairBuild(host);
      const cta = host.querySelector('.coord-in textarea');
      cta.addEventListener('keydown', e => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); const v = cta.value; cta.value = ''; coordConvert(v); } });
      cta.addEventListener('paste', e => { e.preventDefault(); e.stopPropagation(); cta.value = ''; coordConvert((e.clipboardData || doc.defaultView.clipboardData).getData('text/plain')); });
      const ta = host.querySelector('textarea');
      ta.addEventListener('paste', e => { e.preventDefault(); const t = (e.clipboardData || doc.defaultView.clipboardData).getData('text/plain'); pairIngest(t,true); const n = clipAdd(t,false); if (n) closeDrop(); });
      const drop = host.querySelector('.clip-drop');
      const closeDrop = () => { drop.hidden = true; ta.value = ''; host.querySelector('[data-act=add]').classList.remove('on'); };
      ta.addEventListener('keydown', e => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); const v = ta.value; clipAdd(v); closeDrop(); }
        else if (e.key === 'Escape') { e.preventDefault(); closeDrop(); }
      });
      ta.addEventListener('blur', () => { if (!ta.value.trim()) closeDrop(); });
      if (host.dataset.bound) { clipRender(); return; }
      host.dataset.bound = '1';
      // 미니 창 어디서든 Ctrl+V (대시보드 안 미니 창일 때는 창 안에서만)
      (host.dataset.inline ? host : doc).addEventListener('paste', e => { if (e.target.closest('.sheet-pair')) return; if (e.target === host.querySelector('.clip-drop textarea') || e.target === host.querySelector('.coord-in textarea')) return; e.preventDefault(); if (host.dataset.mode === 'coord') { coordConvert((e.clipboardData || doc.defaultView.clipboardData).getData('text/plain')); return; } const raw=(e.clipboardData || doc.defaultView.clipboardData).getData('text/plain'); pairIngest(raw,true); clipAdd(raw,false); });
      host.addEventListener('contextmenu', e => {
        if (!e.target.closest('.clip-sw')) return; e.preventDefault();
        clipBridgeStop(); clipBridgeSetState('off'); clipBridgeForget().then(() => clipBridgeToggle(doc.defaultView));
      });
      host.addEventListener('click', e => {
        const tab = e.target.closest('.mw-tab'); if (tab) { mwSetMode(tab.dataset.tab); return; }
        const cd = e.target.closest('[data-act=cdel]'); if (cd) { const id = cd.closest('.coord-card').dataset.id; coordHistSave(coordHistLoad().filter(h => h.id !== id)); coordRender(); return; }
        const cp = e.target.closest('[data-copy]'); if (cp) { coordCopy(cp, cp.dataset.copy); return; }
        const btn = e.target.closest('[data-act]'); const row = e.target.closest('.clip-row');
        if (btn) {
          const act = btn.dataset.act;
          if (act === 'clear') { pairReset(); if (clipHost.dataset.mode === 'coord') { coordHistSave([]); coordRender(); return; } clipSave(clipLoad().filter(x => x.pinned)); clipRender(); return; }
          if (act === 'close') { if (dockHas('clip')) dockRemove('clip'); else clipClose(); return; }
          if (act === 'bridge') { clipBridgeToggle(doc.defaultView); return; }
          if (act === 'add') { const d = host.querySelector('.clip-drop'), t = d.querySelector('textarea'); if (d.hidden) { d.hidden = false; btn.classList.add('on'); setTimeout(() => t.focus(), 0); } else { t.value = ''; d.hidden = true; btn.classList.remove('on'); } return; }
          if (!row) return; let items = clipLoad();
          if (act === 'del') items = items.filter(x => x.id !== row.dataset.id);
          if (act === 'pin') { const it = items.find(x => x.id === row.dataset.id); if (it) it.pinned = !it.pinned; items.sort((a, b) => b.pinned - a.pinned); }
          clipSave(items); clipRender(); return;
        }
        if (row) {
          const it = clipLoad().find(x => x.id === row.dataset.id); if (!it) return;
          const nav = doc.defaultView.navigator;
          const done = () => { row.classList.add('copied'); setTimeout(() => row.classList.remove('copied'), 900); };
          clipMuted = true; setTimeout(() => { clipMuted = false; }, 300); clipLastSeen = it.text;
          if (nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(it.text).then(done, () => { const t = doc.createElement('textarea'); t.value = it.text; doc.body.appendChild(t); t.select(); try { doc.execCommand('copy'); } catch (er) {} t.remove(); done(); });
        }
      });
      clipRender(); clipBridgeSetState(clipBridgeState); mwSetMode(host.dataset.mode || 'clip');
    }

    /* ===== 클립보드 자동 수집 =====
       - 대시보드에서 복사한 모든 것: 즉시 추가
       - 다른 프로그램에서 복사한 것: 대시보드나 미니 창으로 돌아오는 순간 읽어서 추가 (브라우저 권한 1회 허용) */
    let clipLastSeen = '', clipMuted = false;
    function clipCapture(t) {
      if (clipMuted) return; const v = String(t || '').trim();
      if (!v || v.length > 2000) return; clipLastSeen = v;
      const top = clipLoad()[0]; if (top && top.text === v) return;
      clipAdd(v);
    }
    (function hookClipboard() {
      const nav = navigator.clipboard;
      if (nav && nav.writeText && !nav.__clipHooked) {
        const orig = nav.writeText.bind(nav);
        nav.writeText = t => { clipCapture(t); return orig(t); };
        nav.__clipHooked = true; window.__clipOrigWrite = orig;
      }
      const origFallback = appCalFallbackCopy;
      appCalFallbackCopy = function (t) { clipCapture(t); return origFallback(t); };
      // 대시보드 화면에서 직접 선택해서 Ctrl+C
      document.addEventListener('copy', () => {
        const a = document.activeElement; let t = '';
        if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|search|url/.test(a.type))) && a.selectionEnd > a.selectionStart) t = a.value.slice(a.selectionStart, a.selectionEnd);
        else t = String(window.getSelection() || '');
        setTimeout(() => clipCapture(t), 0);
      }, true);
    })();
    // 권한이 '허용'일 때만 자동으로 읽음 → 권한 팝업이 저절로 뜨지 않게
    async function clipReadPerm(win) {
      try { const r = await (win || window).navigator.permissions.query({ name: 'clipboard-read' }); return r.state; } catch (e) { return 'unknown'; }
    }
    async function clipReadExternal(win, force) {
      win = win || window;
      try {
        if (!win.document.hasFocus()) return;
        if (!force && (await clipReadPerm(win)) !== 'granted') { clipSyncPermBar(); return; }
        const t = await win.navigator.clipboard.readText();
        const v = String(t || '').trim();
        if (v && v !== clipLastSeen) clipCapture(v);
      } catch (e) {}
      clipSyncPermBar();
    }
    function clipSyncPermBar() {}
    window.addEventListener('focus', () => setTimeout(() => clipReadExternal(window), 60));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => clipReadExternal(window), 60); });
    /* ===== 외부 복사 자동 추가 (AutoHotkey 기록 파일 연동) =====
       LCode_복사.ahk가 어디서든 복사할 때마다 바탕화면 '클립보드_기록.txt'에 적고,
       미니 창의 [외부] 스위치가 켜져 있으면 1초마다 그 파일을 확인해 새 항목을 추가 */
    const CLIPB_DB = 'dashboard_clip_bridge', CLIPB_ON_KEY = 'dashboard_clip_bridge_on', CLIPB_LAST_KEY = 'dashboard_clip_bridge_last';
    let clipBridgeHandle = null, clipBridgeTimer = null, clipBridgeTimerWin = null, clipBridgeMod = 0, clipBridgeState = 'off';
    function clipIdb(mode, fn) {
      return new Promise((res, rej) => {
        const r = indexedDB.open(CLIPB_DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('h');
        r.onerror = () => rej(r.error);
        r.onsuccess = () => { const db = r.result, tx = db.transaction('h', mode), q = fn(tx.objectStore('h')); tx.oncomplete = () => { res(q && q.result); db.close(); }; tx.onerror = () => rej(tx.error); };
      });
    }
    const CLIPB_FILE = '클립보드_기록.txt';
    async function clipBridgeForget() { clipBridgeHandle = null; try { await clipIdb('readwrite', st => st.delete('file')); } catch (e) {} localStorage.removeItem(CLIPB_LAST_KEY); }
    async function clipBridgeGetHandle() { if (clipBridgeHandle) return clipBridgeHandle; try { clipBridgeHandle = await clipIdb('readonly', st => st.get('file')) || null; } catch (e) {} return clipBridgeHandle; }
    function clipParseLog(txt) {
      const out = [], re = /<<<CLIP ([^>\n]+)>>>\n([\s\S]*?)(?=\n<<<CLIP |$)/g;
      txt = String(txt || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); let m;
      while ((m = re.exec(txt))) out.push({ id: m[1], text: m[2] });
      return out;
    }
    async function clipBridgePoll() {
      const h = clipBridgeHandle; if (!h) return;
      try {
        const f = await h.getFile(); if (f.lastModified === clipBridgeMod) return; clipBridgeMod = f.lastModified;
        const entries = clipParseLog(await f.text()); if (!entries.length) return;
        const last = localStorage.getItem(CLIPB_LAST_KEY), idx = last ? entries.findIndex(e => e.id === last) : entries.length - 1;
        const fresh = !last ? [] : (idx >= 0 ? entries.slice(idx + 1) : entries);
        storeSet(CLIPB_LAST_KEY, entries[entries.length - 1].id);
        fresh.forEach(e => clipCapture(e.text));
      } catch (e) { clipBridgeStop(); clipBridgeSetState('need'); }
    }
    function clipBridgeStop() { if (clipBridgeTimer && clipBridgeTimerWin) { try { clipBridgeTimerWin.clearInterval(clipBridgeTimer); } catch (e) {} } clipBridgeTimer = null; clipBridgeTimerWin = null; }
    function clipBridgeStart() {
      clipBridgeStop(); if (clipBridgeState !== 'on') return;
      const w = (clipWin && !clipWin.closed) ? clipWin : window;   // 미니 창이 열려 있으면 미니 창 타이머 사용 (백그라운드 지연 방지)
      clipBridgeTimerWin = w; clipBridgeTimer = w.setInterval(clipBridgePoll, 1000); clipBridgePoll();
    }
    function clipBridgeSetState(st) {
      clipBridgeState = st;
      if (!clipHost) return; const sw = clipHost.querySelector('.clip-sw'); if (!sw) return;
      sw.classList.toggle('on', st === 'on'); sw.classList.toggle('need', st === 'need');
      sw.setAttribute('aria-checked', st === 'on' ? 'true' : 'false');
    }
    async function clipBridgeToggle(win) {
      win = win || window;
      if (clipBridgeState === 'on') { storeSet(CLIPB_ON_KEY, '0'); clipBridgeStop(); clipBridgeSetState('off'); return; }
      try {
        let h = await clipBridgeGetHandle();
        if (h && h.name !== CLIPB_FILE) { await clipBridgeForget(); h = null; }
        if (h) { try { await h.getFile(); } catch (e) { if (e && e.name === 'NotFoundError') { await clipBridgeForget(); h = null; } } }
        if (!h) {
          if (!win.showOpenFilePicker) { showToast('이 브라우저는 외부 복사 연동을 지원하지 않음.'); return; }
          showToast('바탕화면의 "클립보드_기록.txt"를 선택하기.');
          const [fh] = await win.showOpenFilePicker({ startIn: 'desktop', multiple: false, types: [{ description: '클립보드 기록', accept: { 'text/plain': ['.txt'] } }] });
          if (fh.name !== CLIPB_FILE) { showToast(`"${CLIPB_FILE}" 파일을 선택하기. (선택한 파일: ${fh.name})`); clipBridgeSetState('off'); return; }
          h = fh; clipBridgeHandle = h; await clipIdb('readwrite', st => st.put(h, 'file')); localStorage.removeItem(CLIPB_LAST_KEY);
        }
        let p = await h.queryPermission({ mode: 'read' }); if (p !== 'granted') p = await h.requestPermission({ mode: 'read' });
        if (p !== 'granted') { clipBridgeSetState('need'); return; }
        storeSet(CLIPB_ON_KEY, '1'); clipBridgeMod = 0; clipBridgeSetState('on'); clipBridgeStart();
      } catch (e) { clipBridgeSetState(localStorage.getItem(CLIPB_ON_KEY) === '1' ? 'need' : 'off'); }
    }
    (async function clipBridgeInit() {
      if (localStorage.getItem(CLIPB_ON_KEY) !== '1') return;
      const h = await clipBridgeGetHandle(); if (!h) return;
      if (h.name !== CLIPB_FILE) { await clipBridgeForget(); storeSet(CLIPB_ON_KEY, '0'); return; }
      try { const p = await h.queryPermission({ mode: 'read' }); if (p === 'granted') { clipBridgeSetState('on'); clipBridgeStart(); } else clipBridgeSetState('need'); }
      catch (e) { clipBridgeSetState('need'); }
    })();
    // 상단 [클립보드] 버튼을 누를 때: 외부 연동이 켜져 있는데 권한이 풀렸으면 함께 다시 허용 요청
    async function clipBridgeRegrant() {
      if (localStorage.getItem(CLIPB_ON_KEY) !== '1' || clipBridgeState === 'on') return;
      const h = await clipBridgeGetHandle(); if (!h || h.name !== CLIPB_FILE) return;
      try {
        let p = await h.queryPermission({ mode: 'read' });
        if (p !== 'granted') p = await h.requestPermission({ mode: 'read' });
        if (p === 'granted') { clipBridgeMod = 0; clipBridgeSetState('on'); clipBridgeStart(); } else clipBridgeSetState('need');
      } catch (e) {}
    }
    /* ===== 좌표 → 주소 변환 (클립보드 미니 창의 '좌표' 탭) ===== */
    const COORD_HIST_KEY = 'dashboard_coord_hist', COORD_HIST_MAX = 20;
    function coordHistLoad() { try { const a = JSON.parse(localStorage.getItem(COORD_HIST_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
    function coordHistSave(a) { try { storeSet(COORD_HIST_KEY, JSON.stringify(a.slice(0, COORD_HIST_MAX))); } catch (e) {} }
    // 인식: '37.59, 126.67' · '126.67 37.59' · '[경도 : 126.67 위도 : 37.59]' 등
    function coordParse(text) {
      const t = String(text || '');
      const la = t.match(/위도\s*[:：=]?\s*(-?\d{1,3}\.\d+)/), lo = t.match(/경도\s*[:：=]?\s*(-?\d{1,3}\.\d+)/);
      if (la && lo) return { lat: +la[1], lng: +lo[1] };
      const nums = (t.match(/-?\d{1,3}\.\d{3,}/g) || []).map(Number);
      const lat = nums.find(n => n >= 32 && n <= 39.9), lng = nums.find(n => n >= 123 && n <= 132.9);
      if (lat != null && lng != null) return { lat, lng };
      return null;
    }
    async function coordLookup(lat, lng) {
      const key = await getKakaoRestApiKey(); if (!key) throw new Error('카카오 REST API 키 필요');
      const params = new URLSearchParams({ x: String(lng), y: String(lat), input_coord: 'WGS84' });
      const r = await fetch(`https://dapi.kakao.com/v2/local/geo/coord2address.json?${params}`, { headers: { Authorization: `KakaoAK ${key}` } });
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'API 키 오류' : r.status === 429 ? '호출 한도 초과' : `변환 실패 (HTTP ${r.status})`);
      const d = await r.json(); const doc = (d.documents || [])[0];
      if (!doc) throw new Error('주소 없음');
      return { road: doc.road_address ? doc.road_address.address_name : '', jibun: doc.address ? doc.address.address_name : '' };
    }
    async function coordConvert(text) {
      if (!clipHost) return;
      await pairIngest(text, true);
      const msg=clipHost.querySelector('.coord-msg');
      if(msg)msg.textContent=sheetPair.message;
    }
    function coordRender(fresh) {
      if (!clipHost) return; const list = clipHost.querySelector('.coord-list'); if (!list) return;
      const hist = coordHistLoad();
      if (!hist.length) { list.innerHTML = '<div class="clip-empty">좌표 붙여넣기 (Ctrl+V)</div>'; return; }
      const row = (label, v) => v ? `<div class="coord-addr" data-copy="${memoEsc(v)}"><span class="coord-lb">${label}</span><span class="coord-v">${memoEsc(v)}</span></div>` : '';
      list.innerHTML = hist.map((h, i) => `<div class="coord-card${i === 0 && fresh ? ' new' : ''}" data-id="${h.id}">
          <div class="coord-top"><span class="coord-xy" data-copy="${h.lat},${h.lng}">${h.lat}, ${h.lng}</span><button type="button" class="clip-ib danger" data-act="cdel" aria-label="삭제">${CLIP_ICON.x}</button></div>
          ${row('도로명', h.road)}${row('지번', h.jibun)}${!h.road && !h.jibun ? '<div class="coord-none">주소 없음</div>' : ''}
        </div>`).join('');
    }
    function coordCopy(el, text) {
      const doc = el.ownerDocument, nav = doc.defaultView.navigator;
      clipCapture(text); clipMuted = true; setTimeout(() => { clipMuted = false; }, 300); clipLastSeen = text;
      const done = () => { el.classList.add('copied'); setTimeout(() => el.classList.remove('copied'), 900); };
      if (nav.clipboard && nav.clipboard.writeText) nav.clipboard.writeText(text).then(done, done); else done();
    }
    function mwSetMode(mode) {
      if (!clipHost) return; mode = mode === 'coord' ? 'coord' : 'clip';
      clipHost.dataset.mode = mode;
      if (clipHost.classList && clipHost.classList.contains('is-docked')) { dockState.clipMode = mode; dockSave(); }
      const clr = clipHost.querySelector('[data-act=clear]'); if (clr) clr.setAttribute('aria-label', mode === 'coord' ? '좌표 기록 모두 삭제' : '고정 안 한 항목 모두 삭제');
      clipHost.querySelectorAll('.mw-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === mode));
      if (clipHost.ownerDocument !== document) clipHost.ownerDocument.title = mode === 'coord' ? '좌표 변환' : '클립보드';
      if (mode === 'coord') { coordRender(); setTimeout(() => { const t = clipHost && clipHost.querySelector('.coord-in textarea'); if (t) t.focus(); }, 30); }
    }
    async function clipOpen(mode) {
      mode = mode === 'coord' ? 'coord' : 'clip';
      if (mode === 'clip') await clipBridgeRegrant();
      if (dockHas('clip')) { mwSetMode(mode); dockFlash('clip'); return; }   // 작업 완료 영역에 붙어 있으면 거기서 전환
      if (clipWin && !clipWin.closed) { mwSetMode(mode); clipWin.focus(); return; }
      const inline = document.getElementById('clipInline'); if (inline && !inline.hidden) { if (clipHost && clipHost.dataset.mode !== mode) { mwSetMode(mode); return; } clipClose(); return; }
      if (window.documentPictureInPicture && documentPictureInPicture.requestWindow) {
        try {
          clipWin = await documentPictureInPicture.requestWindow({ width: 420, height: 560 });
          const st = clipWin.document.createElement('style'); st.textContent = 'html,body{margin:0;height:100%}' + clipCSS(); clipWin.document.head.appendChild(st);
          clipWin.document.title = '클립보드';
          const host = clipWin.document.createElement('div'); host.style.height = '100%'; host.dataset.mode = mode; clipWin.document.body.appendChild(host);
          clipBuild(host);
          { const pw = clipWin; pw.addEventListener('pagehide', () => { if (clipWin === pw) clipWin = null; if (clipHost && clipHost.ownerDocument === pw.document) clipHost = null; setTimeout(clipBridgeStart, 0); }); }
          const w = clipWin; w.addEventListener('focus', () => setTimeout(() => clipReadExternal(w), 60));
          setTimeout(() => clipReadExternal(w), 120);
          clipBridgeStart();
          return;
        } catch (e) {
          clipWin = null;
          if (e && e.name === 'NotAllowedError') { showToast('클립보드 버튼을 한 번 더 누르면 미니 창이 열림.'); return; }
        }
      }
      // 대체: 대시보드 안 미니 창
      const box = clipInlineNew(mode);
      box.hidden = false;
    }
    // 대시보드 안 미니 창: 매번 새 요소로 만들어 이벤트 중복 방지
    function clipInlineNew(mode) {
      if (!document.getElementById('clipInlineStyle')) {
        const sh = document.createElement('style'); sh.id = 'clipInlineStyle'; sh.textContent = '#clipInline{position:fixed;right:24px;bottom:84px;z-index:9000;width:300px;height:440px;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 18px 40px -12px rgba(15,23,42,.3)}#clipInline[hidden]{display:none}' + clipCSS().replace(/(^|\})\s*([^{}@]+)\{/g, (m, b, sel) => b + sel.split(',').map(x => '#clipInline ' + x.trim()).join(',') + '{');
        document.head.appendChild(sh);
      }
      const old = document.getElementById('clipInline');
      const box = document.createElement('div'); box.id = 'clipInline'; box.dataset.inline = '1'; box.hidden = true; box.dataset.mode = mode === 'coord' ? 'coord' : 'clip';
      if (old) old.replaceWith(box); else document.body.appendChild(box);
      clipBuild(box); clipInlineBind(box);
      return box;
    }
    // 머리줄 끌기: 떠 있을 때는 이동 (+ 작업 완료 영역에 놓으면 붙음), 붙어 있을 때는 떼어내기·순서 바꾸기
    function clipInlineBind(box) {
      const head = box.querySelector('.clip-head'); if (!head) return;
      head.onmousedown = e => {
        if (e.button !== 0 || e.target.closest('button, textarea, input')) return;
        e.preventDefault();
        if (box.classList.contains('is-docked')) {
          dockPointerDrag(e, 'clip', { label: box.dataset.mode === 'coord' ? '좌표 변환' : '클립보드', onOutside: ev => dockRemove('clip', { floatAt: { x: ev.clientX, y: ev.clientY } }) });
          return;
        }
        const r = box.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, ox = r.left, oy = r.top;
        dockPointerDrag(e, 'clip', { chip: false, threshold: 0, onMove: ev => { box.style.left = Math.max(0, ox + ev.clientX - sx) + 'px'; box.style.top = Math.max(0, oy + ev.clientY - sy) + 'px'; box.style.right = 'auto'; box.style.bottom = 'auto'; } });
      };
    }
    function clipClose() {
      /* 미니 창 닫기 */
      if (clipWin && !clipWin.closed) clipWin.close();
      const box = document.getElementById('clipInline'); if (box) { box.hidden = true; }
      clipWin = null; clipHost = null;
    }

    /* ===== 작업 완료 영역에 패널 붙이기 (작업 메모 · 클립보드/좌표) ===== */
    const DOCK_KEY = 'dashboard_dock_v1';
    let dockState = { panes: [], ratio: 0.5, clipMode: 'clip' };
    function dockLoad() {
      try {
        const d = JSON.parse(localStorage.getItem(DOCK_KEY) || '{}');
        const panes = (Array.isArray(d.panes) ? d.panes : []).filter((k, i, a) => (k === 'memo' || k === 'clip') && a.indexOf(k) === i);
        dockState = { panes, ratio: typeof d.ratio === 'number' ? Math.min(0.85, Math.max(0.15, d.ratio)) : 0.5, clipMode: d.clipMode === 'coord' ? 'coord' : 'clip' };
      } catch (e) {}
    }
    function dockSave() { try { storeSet(DOCK_KEY, JSON.stringify(dockState)); } catch (e) {} }
    function dockHas(k) { return dockState.panes.includes(k); }
    const DOCK_LABEL = { memo: '작업 메모', clip: '클립보드' };

    function dockApplyMemo(on, opts) {
      const drawer = document.getElementById('memoDrawer'); if (!drawer) return;
      const overlay = document.getElementById('memoDrawerOverlay'), floatBtn = document.getElementById('memoFloatingBtn');
      if (on) {
        if (typeof isMemoPinned !== 'undefined' && isMemoPinned) togglePinMemo(false);
        drawer.classList.add('translate-x-full', 'is-docked'); overlay.classList.add('hidden');
        document.body.classList.add('memo-docked');
        refreshMemoViews();
      } else if (drawer.classList.contains('is-docked')) {
        memoFinishAll();
        drawer.classList.remove('is-docked'); drawer.classList.add('translate-x-full');
        document.body.appendChild(drawer);
        document.body.classList.remove('memo-docked');
        floatBtn.classList.remove('opacity-0', 'pointer-events-none');
        if (opts && opts.open) requestAnimationFrame(() => requestAnimationFrame(toggleMemoDrawer));
      }
    }
    function dockApplyClip(on, opts) {
      let box = document.getElementById('clipInline');
      if (on) {
        if (box && box.classList.contains('is-docked') && clipHost === box) return box;
        if (clipWin && !clipWin.closed) { try { clipWin.close(); } catch (e) {} clipWin = null; }
        box = clipInlineNew(dockState.clipMode);
        box.classList.add('is-docked'); box.style.left = box.style.top = box.style.right = box.style.bottom = '';
        box.hidden = false; mwSetMode(dockState.clipMode);
        if (typeof clipBridgeStart === 'function') clipBridgeStart();
        return box;
      }
      if (box && box.classList.contains('is-docked')) {
        box.classList.remove('is-docked'); document.body.appendChild(box);
        const f = opts && opts.floatAt;
        if (f) {
          box.hidden = false;
          box.style.left = Math.max(0, Math.min(window.innerWidth - 310, f.x - 150)) + 'px';
          box.style.top = Math.max(0, Math.min(window.innerHeight - 450, f.y - 20)) + 'px';
          box.style.right = 'auto'; box.style.bottom = 'auto';
        } else { clipClose(); }
      }
      return null;
    }
    function dockRender(opts) {
      const area = document.getElementById('dockArea'), card = document.getElementById('doneCard'); if (!area || !card) return;
      const panes = dockState.panes;
      if (!panes.includes('memo')) dockApplyMemo(false, opts && opts.kind === 'memo' ? opts : null);
      if (!panes.includes('clip')) dockApplyClip(false, opts && opts.kind === 'clip' ? opts : null);
      const oldWraps = [...area.children];
      panes.forEach((k, i) => {
        if (i > 0) { const sp = document.createElement('div'); sp.className = 'dock-split'; sp.title = '끌어서 크기 조절'; sp.onmousedown = dockSplitDrag; area.appendChild(sp); }
        const w = document.createElement('div'); w.className = 'dock-pane'; w.dataset.pane = k;
        w.style.flex = panes.length > 1 ? `${i === 0 ? dockState.ratio : 1 - dockState.ratio} 1 0` : '1 1 0';
        area.appendChild(w);
        if (k === 'memo') { dockApplyMemo(true); w.appendChild(document.getElementById('memoDrawer')); }
        else { const box = dockApplyClip(true) || document.getElementById('clipInline'); w.appendChild(box); }
      });
      oldWraps.forEach(el => el.remove());
      area.hidden = !panes.length; card.classList.toggle('has-dock', !!panes.length);
    }
    function dockInsert(kind, index, mode) {
      const panes = dockState.panes.filter(k => k !== kind); panes.splice(Math.max(0, Math.min(index, panes.length)), 0, kind);
      dockState.panes = panes; if (kind === 'clip' && mode) dockState.clipMode = mode === 'coord' ? 'coord' : 'clip';
      dockSave(); dockRender(); dockFlash(kind);
    }
    function dockRemove(kind, opts) {
      if (!dockHas(kind)) return;
      dockState.panes = dockState.panes.filter(k => k !== kind); dockSave();
      dockRender(Object.assign({ kind }, opts || {}));
    }
    function dockFlash(kind) {
      const w = document.querySelector(`.dock-pane[data-pane="${kind}"]`); if (!w) return;
      w.classList.remove('is-flash'); void w.offsetWidth; w.classList.add('is-flash');
      w.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    // 크기 조절
    function dockSplitDrag(e) {
      if (e.button !== 0) return; e.preventDefault();
      const area = document.getElementById('dockArea'), sp = e.currentTarget; sp.classList.add('is-active'); document.body.classList.add('dock-resizing');
      const panes = area.querySelectorAll('.dock-pane');
      const mv = ev => {
        const r = area.getBoundingClientRect();
        dockState.ratio = Math.min(0.85, Math.max(0.15, (ev.clientY - r.top) / r.height));
        panes[0].style.flex = `${dockState.ratio} 1 0`; panes[1].style.flex = `${1 - dockState.ratio} 1 0`;
      };
      const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); sp.classList.remove('is-active'); document.body.classList.remove('dock-resizing'); dockSave(); };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    }
    // 놓을 위치 계산: 비어 있으면 전체, 다른 패널이 있으면 위/아래 절반
    function dockHit(x, y, kind) {
      const card = document.getElementById('doneCard'); if (!card) return null;
      const r = card.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
      const others = dockState.panes.filter(k => k !== kind);
      if (!others.length) {
        const area = document.getElementById('dockArea');
        let top = area && !area.hidden ? area.getBoundingClientRect().top : document.getElementById('doneContainer').getBoundingClientRect().bottom + 8;
        const bottom = r.bottom - 10;
        if (bottom - top < 180) top = Math.max(r.top + 50, bottom - 220);
        return { index: 0, rect: { left: r.left + 10, top, width: r.width - 20, height: bottom - top } };
      }
      const ow = document.querySelector(`.dock-pane[data-pane="${others[0]}"]`); if (!ow) return null;
      const o = ow.getBoundingClientRect(), before = y < o.top + o.height / 2;
      return { index: before ? 0 : 1, rect: { left: o.left, top: before ? o.top : o.top + o.height / 2, width: o.width, height: o.height / 2 } };
    }
    let dockSuppressClick = 0;
    window.addEventListener('click', e => { if (dockSuppressClick) { e.stopPropagation(); e.preventDefault(); dockSuppressClick = 0; } }, true);
    function dockPointerDrag(e, kind, opts) {
      if (e.button !== 0) return; opts = opts || {};
      const sx = e.clientX, sy = e.clientY, th = opts.threshold == null ? 6 : opts.threshold;
      let started = false, chip = null, drop = null;
      const begin = () => {
        started = true; document.body.classList.add('dock-dragging');
        if (opts.chip !== false) { chip = document.createElement('div'); chip.className = 'dock-chip'; chip.textContent = opts.label || DOCK_LABEL[kind]; document.body.appendChild(chip); }
        drop = document.createElement('div'); drop.className = 'dock-drop'; drop.innerHTML = '<span>여기에 붙이기</span>'; drop.hidden = true; document.body.appendChild(drop);
        if (opts.onStart) opts.onStart();
      };
      const mv = ev => {
        if (!started) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < th) return; begin(); }
        ev.preventDefault();
        if (opts.onMove) opts.onMove(ev);
        if (chip) { chip.style.left = ev.clientX + 'px'; chip.style.top = ev.clientY + 'px'; }
        const hit = dockHit(ev.clientX, ev.clientY, kind);
        drop.hidden = !hit;
        if (hit) Object.assign(drop.style, { left: hit.rect.left + 'px', top: hit.rect.top + 'px', width: hit.rect.width + 'px', height: hit.rect.height + 'px' });
      };
      const up = ev => {
        document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
        if (!started) return;
        dockSuppressClick = 1; setTimeout(() => { dockSuppressClick = 0; }, 0);
        document.body.classList.remove('dock-dragging'); if (chip) chip.remove(); if (drop) drop.remove();
        const hit = dockHit(ev.clientX, ev.clientY, kind);
        if (hit) dockInsert(kind, hit.index, opts.mode); else if (opts.onOutside) opts.onOutside(ev);
      };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    }
    // 끌기 시작점 연결
    function dockBindSources() {
      const fb = document.getElementById('memoFloatingBtn');
      if (fb) fb.addEventListener('mousedown', e => dockPointerDrag(e, 'memo'));
      const drawer = document.getElementById('memoDrawer'), head = drawer && drawer.firstElementChild;
      if (head) head.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('button')) return; e.preventDefault();
        if (dockHas('memo')) { dockPointerDrag(e, 'memo', { onOutside: () => dockRemove('memo', { open: true }) }); return; }
        let wasOpen = false;
        dockPointerDrag(e, 'memo', {
          onStart: () => { wasOpen = !drawer.classList.contains('translate-x-full'); if (wasOpen) toggleMemoDrawer(); },
          onOutside: () => { if (wasOpen && drawer.classList.contains('translate-x-full')) toggleMemoDrawer(); }
        });
      });
      [['clipOpenBtn', 'clip', '클립보드'], ['coordOpenBtn', 'coord', '좌표 변환']].forEach(([id, mode, label]) => {
        const b = document.getElementById(id); if (b) b.addEventListener('mousedown', e => dockPointerDrag(e, 'clip', { mode, label }));
      });
    }
    document.addEventListener('DOMContentLoaded', () => { dockBindSources(); dockLoad(); if (dockState.panes.length) dockRender(); });

    // 상단 바 더보기 메뉴
    function tbCloseMore() { const m = document.getElementById('tbMoreMenu'); if (m) m.hidden = true; const b = document.getElementById('tbMoreBtn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.classList.remove('is-open'); } }
    function tbToggleMore(e) { e.stopPropagation(); const m = document.getElementById('tbMoreMenu'); if (!m) return; const open = m.hidden; tbCloseMore(); if (open) { m.hidden = false; const b = document.getElementById('tbMoreBtn'); b.setAttribute('aria-expanded', 'true'); b.classList.add('is-open'); } }
    document.addEventListener('click', e => { if (!e.target.closest('.tb-more')) tbCloseMore(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') tbCloseMore(); });

    // LCode 복사 단축키(AutoHotkey) 실행: 윈도우에 등록한 ahk-lcode:// 주소 호출
    function launchAhkLCode() {
      window.location.href = 'ahk-lcode://run';
      showToast('LCode 단축키 실행 요청 · 실행 후 Alt+Q로 복사');
    }

    /* ===== 데이터 백업 · 복원 ===== */
    const BACKUP_APP_ID = 'custom_dashboard_cheongyak';
    const BACKUP_LAST_KEY = 'dashboard_last_backup_at';
    const BACKUP_KEYS = ['cheongyak_calendar_deleted_v1','dashboard_group_folds_v1','dashboard_dock_v1','custom_dashboard_tabs_v3','custom_dashboard_routines','custom_dashboard_memo','custom_dashboard_memo_pinned','custom_dashboard_memo_tabs_v1','custom_dashboard_memo_folds','dashboard_clipboard_v1','dashboard_clip_bridge_on','dashboard_coord_hist','cheongyak_checked_2026_09_v5_global','cheongyak_moved_2026_09_v1','applicationCalendarExpandedDays','cheongyak_calendar_months_v1','cheongyak_calendar_kb_v1','cheongyak_calendar_r114_v1','cheongyak_calendar_src_filter','cheongyak_calendar_last_import_src'];
    function backupParse(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
    function backupSummaryData(){
      const tabsRaw=backupParse('custom_dashboard_tabs_v3');const tabs=Array.isArray(tabsRaw)?tabsRaw:((tabsRaw&&tabsRaw.tabs)||[]);
      const taskN=Array.isArray(tabs)?tabs.reduce((a,t)=>a+((t&&t.tasks)||[]).length,0):0;
      const checked=(backupParse('cheongyak_checked_2026_09_v5_global')||[]).length;
      const months=Object.keys(backupParse('cheongyak_calendar_months_v1')||{}).length;
      const kb=((backupParse('cheongyak_calendar_kb_v1')||{}).items||[]).length;
      const r114=((backupParse('cheongyak_calendar_r114_v1')||{}).items||[]).length;
      const memo=memoTabs().length>1||(localStorage.getItem('custom_dashboard_memo')||'').length;
      return [['대시보드 작업',`${Array.isArray(tabs)?tabs.length:0}개 탭 · ${taskN}건`],['캘린더 확인 체크',`${checked}건`],['가져온 청약홈 데이터',`${months}개월`],['KB부동산 · 부동산114 데이터',`${kb}건 · ${r114}건`],['루틴 · 메모',memo?`메모 ${memoTabs().length}장`:'메모 없음']];
    }
    function backupAgoText(iso){if(!iso)return '백업 기록 없음.';const d=Math.floor((Date.now()-new Date(iso).getTime())/86400000);const t=new Date(iso);const ds=`${t.getFullYear()}.${String(t.getMonth()+1).padStart(2,'0')}.${String(t.getDate()).padStart(2,'0')} ${String(t.getHours()).padStart(2,'0')}:${String(t.getMinutes()).padStart(2,'0')}`;return `마지막 백업: ${ds} (${d<=0?'오늘':d+'일 전'})`}
    function openBackupModal(){const ul=document.getElementById('backupSummary');ul.innerHTML=backupSummaryData().map(([k,v])=>`<li><span>${k}</span><b>${v}</b></li>`).join('');document.getElementById('backupLast').textContent=backupAgoText(localStorage.getItem(BACKUP_LAST_KEY));document.getElementById('backupModal').classList.remove('hidden')}
    function closeBackupModal(){document.getElementById('backupModal').classList.add('hidden')}
    async function downloadBackup(snapshot){
      const fromSnapshot=snapshot&&typeof snapshot==='object'&&!(snapshot instanceof Event);
      const data={};BACKUP_KEYS.forEach(k=>{const v=fromSnapshot?snapshot[k]:localStorage.getItem(k);if(v!==null&&v!==undefined)data[k]=v});
      const now=new Date();const payload={app:BACKUP_APP_ID,version:1,createdAt:now.toISOString(),data};
      let imgFail=false;try{const images=await memoImgExport();if(Object.keys(images).length)payload.images=images}catch(e){imgFail=true}
      const stamp=`${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}`;
      const blob=new Blob([JSON.stringify(payload,null,1)],{type:'application/json'});const url=URL.createObjectURL(blob);
      const a=document.createElement('a');a.href=url;a.download=`대시보드_백업_${stamp}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
      try{storeSet(BACKUP_LAST_KEY,now.toISOString())}catch(e){}
      document.getElementById('backupLast').textContent=backupAgoText(now.toISOString());showToast(imgFail?'백업 파일 저장. 메모 이미지는 넣지 못함.':'백업 파일 저장.');
    }
    function restoreBackupFile(input){
      const file=input.files&&input.files[0];input.value='';if(!file)return;
      const reader=new FileReader();
      reader.onload=async()=>{
        let payload;try{payload=JSON.parse(reader.result)}catch(e){uiAlert('백업 파일을 읽을 수 없음. 이 대시보드에서 받은 백업 파일인지 확인하기.');return}
        if(!payload||payload.app!==BACKUP_APP_ID||!payload.data||typeof payload.data!=='object'){uiAlert('이 대시보드의 백업 파일이 아님.');return}
        const when=payload.createdAt?new Date(payload.createdAt).toLocaleString('ko-KR'):'알 수 없음';
        if(!await uiConfirm(`${when}에 만든 백업으로 복원?\n지금 데이터는 백업 내용으로 바뀌고, 페이지가 새로고침됨.`,{title:'백업 복원',okLabel:'복원'}))return;
        try{await memoImgImport(payload.images)}catch(e){uiAlert('메모 이미지를 저장할 공간이 부족해 복원하지 않음.\n데이터는 그대로임.',{title:'복원 실패',tone:'danger'});return}
        // 복원 전 현재 데이터를 메모리에 잡아 두고, 중간에 실패하면 전부 되돌림 (반쯤 섞인 상태 방지)
        const snapshot={};BACKUP_KEYS.forEach(k=>{snapshot[k]=localStorage.getItem(k)});
        try{
          BACKUP_KEYS.forEach(k=>localStorage.removeItem(k));   // 먼저 비워 공간 확보
          BACKUP_KEYS.forEach(k=>{if(Object.prototype.hasOwnProperty.call(payload.data,k))localStorage.setItem(k,String(payload.data[k]))});
        }catch(e){
          let rolledBack=true;
          BACKUP_KEYS.forEach(k=>localStorage.removeItem(k));
          BACKUP_KEYS.forEach(k=>{if(snapshot[k]!==null){try{localStorage.setItem(k,snapshot[k])}catch(e2){rolledBack=false}}});
          if(!rolledBack)downloadBackup(snapshot);   // 되돌리기도 실패하면 복원 전 데이터를 파일로 바로 받아 둠
          uiAlert(rolledBack?'저장 공간 부족으로 복원 실패.\n데이터는 복원 전 상태 그대로 둠.':'저장 공간 부족으로 복원 실패.\n되돌리는 중에도 일부가 저장되지 않아, 복원 전 데이터를 백업 파일로 내려받음.',{title:'복원 실패',tone:'danger'});
          return;
        }
        location.reload();
      };
      reader.readAsText(file,'utf-8');
    }
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){const m=document.getElementById('backupModal');if(m&&!m.classList.contains('hidden'))closeBackupModal()}});

    

    function closeAllDropdowns() {
      document.querySelectorAll('[id^="dropdown-"]').forEach(el => {
        el.classList.add('hidden');
        const cardContainer = el.closest('[data-id]');
        if (cardContainer) {
          cardContainer.style.zIndex = '';
        }
      });
    }

    

    // Google Sheets용 선택 데이터 복사
    // 열 순서: LCODE | 주소 | 아파트 명칭 | 준공 시한 | 비고
    // 주소(B열)는 입력된 주소를 복사하고, 비고(E열)는 항상 공백으로 복사함.
    // Google Sheets 복사용 준공 시한 변환
    // 예: 2027년07월 / 2027년 07월 / 2027년7월 / 2027년07월예정 -> 2027-07
    function convertScheduleForSheet(schedule) {
      if (!schedule) return '';

      const value = String(schedule)
        .replace(/[\t\r\n]/g, ' ')
        .trim();

      if (!value || /정보없음/.test(value)) return '';

      const monthMatch = value.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
      if (monthMatch) {
        return `${monthMatch[1]}-${monthMatch[2].padStart(2, '0')}`;
      }

      const firstHalfMatch = value.match(/(\d{4})\s*년\s*상반기/);
      if (firstHalfMatch) return `${firstHalfMatch[1]}-상반기`;

      const secondHalfMatch = value.match(/(\d{4})\s*년\s*하반기/);
      if (secondHalfMatch) return `${secondHalfMatch[1]}-하반기`;

      return value;
    }

    function copySelectedSheetData() {
      const allData = getTasks();

      if (!Array.isArray(allData) || allData.length === 0) {
        showToast('복사할 데이터 없음.');
        return;
      }

      if (selectedItemIds.size === 0) {
        showToast('복사할 데이터를 먼저 선택하기. (Ctrl·Shift+클릭으로 여러 개 선택)');
        return;
      }

      // 클릭한 순서대로 추출
      const byId = new Map(allData.map(item => [String(item.id), item]));
      const data = [...selectedItemIds].map(id => byId.get(String(id))).filter(Boolean);
      if (data.length === 0) {
        showToast('선택한 데이터를 찾을 수 없음.');
        return;
      }

      const rows = [];
      // 헤더는 넣지 않음. Google Sheets에서 선택한 위치부터 바로 데이터가 들어감.
      data.forEach(item => {
        const lCode = String(item.lCode || '').replace(/[\t\r\n]/g, ' ').trim();
        const address = String(item.address || '').replace(/[\t\r\n]/g, ' ').trim();
        const houseNm = String(item.houseNm || '').replace(/[\t\r\n]/g, ' ').trim();
        const schedule = convertScheduleForSheet(item.schedule);
        const memo = '';
        rows.push([lCode, address, houseNm, schedule, memo].join('\t'));
      });

      const text = rows.join('\r\n');

      const finishCopy = () => {
        showToast(`선택한 데이터 ${data.length}건 시트용으로 복사.`);
      };

      const fallbackCopy = () => {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        textarea.style.top = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        let copied = false;
        try { copied = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(textarea);
        if (copied) {
          finishCopy();
        } else {
          showToast('복사 실패. 다시 시도하기.');
        }
      };

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(finishCopy).catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    }

    /* ===== 리스트 우클릭 메뉴: 시트 복사 · 이름 복사 · 소그룹 ===== */
    (function rowContextMenu() {
      const sv = d => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">${d}</svg>`;   // Phosphor Bold
      const IC = {
        wait: sv('<path d="M200,75.64V40a20,20,0,0,0-20-20H76A20,20,0,0,0,56,40V76a20.1,20.1,0,0,0,8,16l49.33,37L64,166a20.1,20.1,0,0,0-8,16v34a20,20,0,0,0,20,20H180a20,20,0,0,0,20-20V180.36a20.08,20.08,0,0,0-7.93-16L142.81,128l49.26-36.4A20.08,20.08,0,0,0,200,75.64ZM176,212H80V184l48-36,48,35.47Zm0-138.38-48,35.47L80,73V44h96Z"/>'),
        sheet: sv('<path d="M224,44H32A12,12,0,0,0,20,56V192a20,20,0,0,0,20,20H216a20,20,0,0,0,20-20V56A12,12,0,0,0,224,44ZM44,116H76v24H44Zm56,0H212v24H100ZM212,68V92H44V68ZM44,164H76v24H44Zm56,24V164H212v24Z"/>'),
        names: sv('<path d="M212,56V88a12,12,0,0,1-24,0V68H140V188h20a12,12,0,0,1,0,24H96a12,12,0,0,1,0-24h20V68H68V88a12,12,0,0,1-24,0V56A12,12,0,0,1,56,44H200A12,12,0,0,1,212,56Z"/>'),
        group: sv('<path d="M216,68H133.39l-26-29.29a20,20,0,0,0-15-6.71H40A20,20,0,0,0,20,52V200.62A19.41,19.41,0,0,0,39.38,220H216.89A19.13,19.13,0,0,0,236,200.89V88A20,20,0,0,0,216,68ZM90.61,56l10.67,12H44V56ZM212,196H44V92H212Zm-72-76v12h12a12,12,0,0,1,0,24H140v12a12,12,0,0,1-24,0V156H104a12,12,0,0,1,0-24h12V120a12,12,0,0,1,24,0Z"/>'),
        ungroup: sv('<path d="M92,144a12,12,0,0,1,12-12h48a12,12,0,0,1,0,24H104A12,12,0,0,1,92,144ZM236,88V200.89A19.13,19.13,0,0,1,216.89,220H39.38A19.41,19.41,0,0,1,20,200.62V52A20,20,0,0,1,40,32H92.41a20,20,0,0,1,15,6.71l26,29.29H216A20,20,0,0,1,236,88ZM44,68h57.28L90.61,56H44ZM212,92H44V196H212Z"/>'),
        folder: sv('<path d="M216,68H133.39l-26-29.29a20,20,0,0,0-15-6.71H40A20,20,0,0,0,20,52V200.62A19.41,19.41,0,0,0,39.38,220H216.89A19.13,19.13,0,0,0,236,200.89V88A20,20,0,0,0,216,68ZM44,56H90.61l10.67,12H44ZM212,196H44V92H212Z"/>'),
        select: sv('<path d="M79.51,144.49a12,12,0,1,1,17-17L112,143l47.51-47.52a12,12,0,0,1,17,17l-56,56a12,12,0,0,1-17,0ZM228,48V208a20,20,0,0,1-20,20H48a20,20,0,0,1-20-20V48A20,20,0,0,1,48,28H208A20,20,0,0,1,228,48Zm-24,4H52V204H204Z"/>'),
        rename: sv('<path d="M230.14,70.54,185.46,25.85a20,20,0,0,0-28.29,0L33.86,149.17A19.85,19.85,0,0,0,28,163.31V208a20,20,0,0,0,20,20H92.69a19.86,19.86,0,0,0,14.14-5.86L230.14,98.82a20,20,0,0,0,0-28.28ZM91,204H52V165l84-84,39,39ZM192,103,153,64l18.34-18.34,39,39Z"/>'),
        trash: sv('<path d="M216,48H180V36A28,28,0,0,0,152,8H104A28,28,0,0,0,76,36V48H40a12,12,0,0,0,0,24h4V208a20,20,0,0,0,20,20H192a20,20,0,0,0,20-20V72h4a12,12,0,0,0,0-24ZM100,36a4,4,0,0,1,4-4h48a4,4,0,0,1,4,4V48H100Zm88,168H68V72H188ZM116,104v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Zm48,0v64a12,12,0,0,1-24,0V104a12,12,0,0,1,24,0Z"/>')
      };
      let menu = null, ctx = null, pos = { x: 0, y: 0 };
      const close = () => { if (menu) { menu.hidden = true; menu.innerHTML = ''; } ctx = null; };
      const btn = (act, icon, label, n, extra) => `<button type="button" role="menuitem" data-act="${act}"${extra || ''}>${icon}<span>${label}</span>${n ? `<span class="row-ctx-n">${n}</span>` : ''}</button>`;
      const SEP = '<div class="row-ctx-sep"></div>';
      const place = () => {
        menu.hidden = false;
        const r = menu.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
        menu.style.left = Math.max(8, Math.min(pos.x, vw - r.width - 8)) + 'px';
        menu.style.top = Math.max(8, pos.y + r.height + 8 > vh ? pos.y - r.height : pos.y) + 'px';
      };
      const selItems = () => { const byId = new Map(getTasks().map(i => [String(i.id), i])); return [...selectedItemIds].map(id => byId.get(String(id))).filter(Boolean); };
      const showRows = () => {
        const n = selectedItemIds.size, cnt = n > 1 ? `${n}개` : '', sel = selItems();
        const canGroup = sel.some(i => !i.isDone), hasG = sel.some(i => !i.isDone && sgName(i));
        const allWait = sel.length > 0 && sel.every(i => i.isWaiting && !i.isDone);
        menu.innerHTML = btn('sheet', IC.sheet, '시트 복사', cnt) + btn('names', IC.names, '이름 복사', cnt)
          + SEP + btn('wait', IC.wait, allWait ? '작업 대기 해제' : '작업 대기 표시', cnt)
          + (canGroup ? SEP + btn('group', IC.group, '그룹으로 묶기') + (hasG ? btn('ungroup', IC.ungroup, '그룹에서 빼기') : '') : '')
          + SEP + btn('delete', IC.trash, '삭제', cnt, ' class="is-danger"');
        place();
      };
      const showGroup = () => {
        const n = sgMembers(ctx.cat, ctx.g).length;
        menu.innerHTML = btn('sgsel', IC.select, '그룹 전체 선택', `${n}개`) + btn('sheet', IC.sheet, '시트 복사') + btn('names', IC.names, '이름 복사')
          + SEP + btn('rename', IC.rename, '이름 바꾸기') + btn('unwrap', IC.ungroup, '그룹 풀기');
        place();
      };
      // 탭 메뉴: 이름 바꾸기 · 삭제 (탭이 2개 이하면 삭제 없음)
      const showTab = () => {
        menu.innerHTML = btn('tabrename', IC.rename, '이름 바꾸기')
          + (tabsData.length > 2 ? SEP + btn('tabdel', IC.trash, '삭제', '', ' class="is-danger"') : '');
        place();
      };
      const openTab = (el, x, y) => { ensure(); ctx = { type: 'tab', id: el.dataset.tabId }; pos = { x, y }; showTab(); };
      const showInput = mode => {
        const cats = mode === 'rename' ? [ctx.cat] : [...new Set(selItems().filter(i => !i.isDone).map(i => i.category))];
        const existing = mode === 'rename' ? [] : sgNamesIn(cats);
        menu.innerHTML = `<div class="row-ctx-input"><input type="text" maxlength="30" spellcheck="false" placeholder="${mode === 'rename' ? '새 이름 입력 후 Enter' : '그룹 이름 입력 후 Enter'}" value="${mode === 'rename' ? sgEsc(ctx.g) : ''}"></div>`
          + (existing.length ? SEP + '<div class="row-ctx-label">기존 그룹에 넣기</div>' + existing.map(g => btn('pick', IC.folder, sgEsc(g), '', ` data-g="${sgEsc(g)}"`)).join('') : '');
        ctx = Object.assign({}, ctx, { mode });
        place();
        const inp = menu.querySelector('input'); inp.focus(); inp.select();
      };
      const ensure = () => {
        if (menu) return;
        menu = document.createElement('div'); menu.className = 'row-ctx'; menu.setAttribute('role', 'menu'); menu.hidden = true;
        menu.addEventListener('click', e => {
          const b = e.target.closest('[data-act]'); if (!b) return;
          const act = b.dataset.act, c = ctx;
          if (act === 'group') { showInput('new'); return; }
          if (act === 'rename') { showInput('rename'); return; }
          close();
          if (c && c.type === 'sg' && (act === 'sheet' || act === 'names')) sgSelectAll(c.cat, c.g);
          if (act === 'sheet') copySelectedSheetData();
          else if (act === 'names') copySelectedNames();
          else if (act === 'tabrename' && c) renameTab(c.id);
          else if (act === 'tabdel' && c) deleteTab(c.id);
          else if (act === 'ungroup') sgUngroupSelected();
          else if (act === 'wait') toggleWaitingSelected();
          else if (act === 'delete') deleteSelectedItems({ x: pos.x, y: pos.y });
          else if (act === 'pick') sgAssign(b.dataset.g);
          else if (act === 'sgsel' && c) sgSelectAll(c.cat, c.g);
          else if (act === 'unwrap' && c) sgUnwrap(c.cat, c.g);
        });
        menu.addEventListener('keydown', e => {
          if (e.target.tagName !== 'INPUT') return;
          if (e.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter') {
            e.preventDefault(); const v = e.target.value.trim(), c = ctx; if (!v) return;
            close();
            if (c && c.mode === 'rename') sgRename(c.cat, c.g, v); else sgAssign(v);
          }
        });
        document.body.appendChild(menu);
      };
      document.addEventListener('contextmenu', e => {
        if (e.target.closest('input, textarea, [contenteditable="true"]')) { if (!(menu && menu.contains(e.target))) close(); return; }
        const tabEl = e.target.closest('#dashboardTabBar [data-tab-id]');
        if (tabEl) { e.preventDefault(); openTab(tabEl, e.clientX, e.clientY); return; }
        const head = e.target.closest('.dash-sg-head');
        if (head) {
          e.preventDefault(); ensure();
          const c = sgFromEl(head); ctx = { type: 'sg', cat: c.cat, g: c.g }; pos = { x: e.clientX, y: e.clientY }; showGroup(); return;
        }
        const row = e.target.closest('[data-id][onclick^="handleCardClick"]');
        if (!row) { close(); return; }
        e.preventDefault(); ensure();
        const id = row.dataset.id;
        if (!selectedItemIds.has(id)) { selectedItemIds.clear(); selectedItemIds.add(id); selAnchorId = id; updateSelectionStyles(); }
        ctx = { type: 'rows' }; pos = { x: e.clientX, y: e.clientY }; showRows();
      });
      document.addEventListener('mousedown', e => { if (menu && !menu.hidden && !menu.contains(e.target)) close(); }, true);
      // 터치: 탭을 길게 누르면 같은 메뉴 (손을 뗄 때 탭 전환·끌기가 같이 일어나지 않게 막음)
      const tabBar = document.getElementById('dashboardTabBar');
      let lpTimer = null, lpFired = false, lpX = 0, lpY = 0;
      const lpStop = () => { clearTimeout(lpTimer); lpTimer = null; };
      tabBar.addEventListener('touchstart', e => {
        lpStop(); lpFired = false;
        const el = e.target.closest('[data-tab-id]');
        if (!el || e.touches.length !== 1) return;
        lpX = e.touches[0].clientX; lpY = e.touches[0].clientY;
        lpTimer = setTimeout(() => { lpTimer = null; lpFired = true; openTab(el, lpX, lpY); }, 450);
      }, { passive: true });
      tabBar.addEventListener('touchmove', e => { const t = e.touches[0]; if (Math.hypot(t.clientX - lpX, t.clientY - lpY) > 8) lpStop(); }, { passive: true });
      tabBar.addEventListener('touchend', e => { lpStop(); if (lpFired) { e.preventDefault(); lpFired = false; } });
      tabBar.addEventListener('touchcancel', () => { lpStop(); lpFired = false; });
      tabBar.addEventListener('dragstart', e => { lpStop(); if (lpFired) { e.preventDefault(); e.stopPropagation(); } }, true);
      document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      window.addEventListener('scroll', e => { if (menu && !menu.hidden && !menu.contains(e.target)) close(); }, true);
      window.addEventListener('resize', close); window.addEventListener('blur', () => { if (!(menu && menu.contains(document.activeElement))) close(); });
    })();

    /* ===== 우클릭 메뉴 → 선택한 항목 작업 대기 표시 / 해제 (모두 대기면 해제, 아니면 모두 표시) ===== */
    function toggleWaitingSelected() {
      const data = getTasks(), sel = data.filter(i => selectedItemIds.has(i.id));
      if (!sel.length) return;
      const on = !sel.every(i => i.isWaiting && !i.isDone);
      sel.forEach(i => { i.isWaiting = on; if (on) i.isDone = false; });   // 완료 항목도 작업 대기 영역으로 옮김
      saveTasks(data); renderList();
      showToast(`${sel.length > 1 ? sel.length + '개 ' : ''}작업 대기 ${on ? '표시' : '해제'}.`);
    }

    /* ===== 우클릭 메뉴 → 선택한 항목 삭제 (1개면 이름, 여러 개면 개수로 확인) ===== */
    async function deleteSelectedItems(at) {
      const ids = new Set([...selectedItemIds].map(String));
      const items = getTasks().filter(i => ids.has(String(i.id)));
      if (!items.length) return;
      const msg = items.length === 1 ? `'${items[0].houseNm || items[0].lCode || '항목'}' 삭제?` : `선택한 항목 ${items.length}개 삭제?`;
      const rows = [...document.querySelectorAll('[data-id]')].filter(el => ids.has(el.dataset.id));
      if (!await inlineAsk(at || rows[0], msg, rows)) return;
      saveTasks(getTasks().filter(i => !ids.has(String(i.id))));
      selectedItemIds.clear();
      renderList();
      showToast(items.length === 1 ? '항목 삭제됨' : `${items.length}개 삭제됨`);
    }

    /* ===== 선택한 항목의 아파트 이름만 복사 (선택 순서, 한 줄에 하나) ===== */
    function copySelectedNames() {
      const byId = new Map(getTasks().map(item => [String(item.id), item]));
      const names = [...selectedItemIds].map(id => byId.get(String(id))).filter(Boolean)
        .map(item => String(item.houseNm || '').replace(/\(\s*구역\s*\)/g, '').replace(/\s+/g, ''))
        .filter(Boolean);
      if (!names.length) { showToast('복사할 이름 없음.'); return; }
      const text = names.join('\r\n');
      const done = () => showToast(`이름 ${names.length}개 복사.`);
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => { appCalFallbackCopy(text); done(); });
      else { appCalFallbackCopy(text); done(); }
    }

    /* ===== 러버밴드 선택: 리스트 옆 빈 공간에서 끌면 상자 안의 항목 선택 (Ctrl/Shift = 기존 선택에 추가) ===== */
    (function rubberBand() {
      const ROW = '[data-id][onclick^="handleCardClick"]';
      let suppress = false;
      window.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); suppress = false; } }, true);
      document.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        const body = e.target.closest('.dashboard-list-body'); if (!body) return;
        if (e.target.closest(ROW + ', button, a, input, textarea, select, [contenteditable="true"], .dashboard-section-header, .dock-area, .list-search-wrap, .dropdown-container, .dash-sg-head')) return;
        e.preventDefault();
        const scope = body;   // 시작한 리스트(진행 중/완료) 안에서만 선택
        const add = e.ctrlKey || e.metaKey || e.shiftKey;
        const base = add ? [...selectedItemIds] : [];
        const sx = e.clientX + window.scrollX, sy = e.clientY + window.scrollY;
        let box = null, lastY = e.clientY, lastX = e.clientX, timer = null;
        const update = () => {
          const cx = lastX + window.scrollX, cy = lastY + window.scrollY;
          const l = Math.min(sx, cx), t = Math.min(sy, cy), r = Math.max(sx, cx), b = Math.max(sy, cy);
          Object.assign(box.style, { left: (l - window.scrollX) + 'px', top: (t - window.scrollY) + 'px', width: (r - l) + 'px', height: (b - t) + 'px' });
          const hit = [...scope.querySelectorAll(ROW)].filter(el => {
            if (!el.offsetParent) return false;
            const q = el.getBoundingClientRect(), ql = q.left + window.scrollX, qt = q.top + window.scrollY;
            return ql < r && ql + q.width > l && qt < b && qt + q.height > t;
          }).map(el => el.dataset.id);
          selectedItemIds.clear();
          base.forEach(id => selectedItemIds.add(id));
          hit.forEach(id => { if (!selectedItemIds.has(id)) selectedItemIds.add(id); });
          updateSelectionStyles();
        };
        const mv = ev => {
          lastX = ev.clientX; lastY = ev.clientY;
          if (!box) {
            if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return;
            box = document.createElement('div'); box.className = 'rb-box'; document.body.appendChild(box);
            document.body.classList.add('rb-active');
            // 화면 위/아래 끝에서는 자동 스크롤
            timer = setInterval(() => {
              const edge = 36, dy = lastY < edge ? -14 : lastY > window.innerHeight - edge ? 14 : 0;
              if (dy) { window.scrollBy(0, dy); update(); }
            }, 30);
          }
          update();
        };
        const up = () => {
          document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
          if (!box) return;
          clearInterval(timer); box.remove(); document.body.classList.remove('rb-active');
          const ids = [...selectedItemIds]; if (ids.length) selAnchorId = ids[ids.length - 1];
          suppress = true; setTimeout(() => { suppress = false; }, 0);   // 끝난 뒤 빈 곳 클릭으로 선택이 풀리지 않게
        };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      });
    })();

    // 단축키: Ctrl+Alt+C (Mac: Cmd+Option+C)
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'c') {
        if (e.target.matches('input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        copySelectedSheetData();
      }
    });

    function copyDoneList() {
      const data = getTasks();
      const doneItems = data.filter(item => item.isDone);

      if (doneItems.length === 0) {
        showToast('완료 목록에 복사할 데이터 없음.');
        return;
      }

      const groups = {};
      doneItems.forEach(item => {
        if (!groups[item.category]) groups[item.category] = [];
        groups[item.category].push(item);
      });

      let copyLines = [];
      for (const category of catSortKeys(Object.keys(groups))) {
        copyLines.push(`${category}`);
        groups[category].forEach(item => {
          let scheduleText = '';
          if (item.schedule && item.schedule.trim() !== '' && item.schedule !== '정보없음') {
            scheduleText = ` (${item.schedule})`;
          }
          let mapText = (item.hasNoMap || item.schedule === '정보없음') ? '(정보없음)' : '';
          copyLines.push(`${item.lCode} ${item.houseNm}${scheduleText}${mapText}`);
        });
        copyLines.push('');
      }

      navigator.clipboard.writeText(copyLines.join('\n').trim()).then(() => {
        showToast(`완료 목록 (${doneItems.length}건) 복사 완료`);
      });
    }
    
    async function clearDoneList() {
      const data = getTasks();
      const doneItems = data.filter(item => item.isDone);
      
      if (doneItems.length === 0) {
        showToast('삭제할 완료 항목 없음.');
        return;
      }

      if (!await uiDeleteCard(`완료 항목 ${doneItems.length}개`, '작업 리스트와 작업 대기는 남음', { title: '완료 목록 전체 삭제' })) return;
      const fresh = getTasks();
      const removed = fresh.filter(item => item.isDone);
      saveTasks(fresh.filter(item => !item.isDone));
      removed.forEach(item => selectedItemIds.delete(item.id));
      renderList();
      showToast('완료 목록 전체 삭제.');
    }

    /* ===== 누른 자리 옆에 뜨는 확인 말풍선 (Enter · Y = 확인, Esc · N · 바깥 클릭 = 취소) =====
       anchor: 단추 요소 또는 화면 위치 {x, y}.  marks: 지워질 대상 요소들 (떠 있는 동안 분홍 표시)
       inlineAsk는 같은 창을 Promise<boolean>으로 */
    function inlineAsk(anchor, message, marks) { return new Promise(res => inlineConfirm(anchor, message, () => res(true), '삭제', { marks, onNo: () => res(false) })); }
    function inlineConfirm(anchor, message, onYes, yesLabel, opts = {}) {
      const { marks = [], onNo } = opts, isEl = anchor instanceof Element;
      document.querySelectorAll('.inl-confirm').forEach(el => el._close && el._close());
      if (!anchor || (isEl && !anchor.isConnected)) { uiConfirm(message, { okLabel: yesLabel || '삭제', tone: 'danger' }).then(ok => { if (ok) onYes(); else if (onNo) onNo(); }); return; }
      const box = document.createElement('div');
      box.className = 'inl-confirm'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-label', message);
      box.innerHTML = `<p></p><div class="inl-confirm-btns"><button type="button" data-v="n">취소</button><button type="button" data-v="y" class="is-danger">${yesLabel || '삭제'}</button></div>`;
      box.querySelector('p').textContent = message;
      document.body.appendChild(box);
      const r = isEl ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0 }, w = box.offsetWidth, h = box.offsetHeight;
      const cx = r.left + r.width / 2, left = Math.max(8, Math.min(cx - w + 22, window.innerWidth - w - 8));
      const up = r.bottom + 8 + h > window.innerHeight - 8 && r.top - 8 - h >= 8;   // 아래 자리가 없으면 위로
      box.classList.toggle('is-up', up);
      box.style.left = left + 'px'; box.style.top = (up ? r.top - 8 - h : r.bottom + 8) + 'px';
      box.style.setProperty('--caret', Math.max(12, Math.min(w - 12, cx - left)) + 'px');
      if (isEl) anchor.classList.add('is-open');
      marks.forEach(el => el.classList.add('is-deleting'));
      let closed = false;
      const finish = ok => {
        if (closed) return; closed = true; if (isEl) anchor.classList.remove('is-open');
        marks.forEach(el => el.classList.remove('is-deleting'));
        document.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onDown, true);
        window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close);
        box.remove();
        if (ok) onYes(); else if (onNo) onNo();
      };
      const close = () => finish(false);
      const onKey = e => {
        if (e.isComposing) return;
        const k = e.key.toLowerCase(), onCancel = document.activeElement === box.querySelector('[data-v="n"]');
        if (k === 'y' || k === 'ㅛ' || (k === 'enter' && !onCancel)) { e.preventDefault(); e.stopPropagation(); finish(true); }
        else if (k === 'n' || k === 'ㅜ' || k === 'escape' || k === 'enter') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (k === 'tab') { e.preventDefault(); box.querySelector(onCancel ? '[data-v="y"]' : '[data-v="n"]').focus(); }
      };
      const onDown = e => { if (!box.contains(e.target)) close(); };
      box._close = close;
      box.addEventListener('mousedown', e => e.preventDefault());   // 편집 중인 메모의 커서 유지
      box.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-v]'); if (b) finish(b.dataset.v === 'y'); });
      document.addEventListener('keydown', onKey, true); document.addEventListener('mousedown', onDown, true);
      window.addEventListener('scroll', close, true); window.addEventListener('resize', close);
    }

    let toastTimeout;
    let toastHideTimeout;
    function showToast(msg) {
      const toast = document.getElementById('toast');
      const toastMessage = document.getElementById('toastMessage');
      if (!toast || !toastMessage) return;

      toastMessage.innerText = msg;
      clearTimeout(toastTimeout);
      clearTimeout(toastHideTimeout);

      // 재호출 시 기존 숨김 애니메이션을 끊고 자연스럽게 다시 보여줌.
      toast.classList.remove('toast-hiding');
      toast.classList.add('toast-visible');
      toast.classList.remove('pointer-events-none');

      toastTimeout = setTimeout(() => {
        toast.classList.remove('toast-visible');
        toast.classList.add('toast-hiding');

        toastHideTimeout = setTimeout(() => {
          toast.classList.remove('toast-hiding');
          toast.classList.add('pointer-events-none');
        }, 190);
      }, 1800);
    }

    async function clearData() {
      const currentTab = getCurrentTab();
      if (await uiDeleteCard(currentTab.title, `탭 안의 항목 ${getTasks().length}개가 모두 삭제됨`, { title: '탭 비우기' })) {
        saveTasks([]);
        selectedItemIds.clear();
        renderList();
        showToast('현재 탭 데이터 초기화.');
      }
    }
  
    /* ===== 통합 청약 체크 캘린더 ===== */
    const APPLICATION_CALENDAR_DATA = [{"day": 1,"name": "검암역 푸르지오 프라베뉴 (B-1BL) 공공분양주택","class": "cal_lb text_cut lb_one ji_inc"},{"day": 1,"name": "시티오씨엘 9단지 오션파크뷰","class": "cal_lb text_cut lb_one ji_inc"},{"day": 1,"name": "동탄2신도시 동탄역 디에트르 퍼스티지","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 1,"name": "왕십리역 어반홈스 B동","class": "cal_lb text_cut lb_office ji_se"},{"day": 1,"name": "대방역 여의도 더로드캐슬(5차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 1,"name": "장위 푸르지오 마크원(2차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 1,"name": "창원 한신더휴 메가센텀","class": "cal_lb text_cut lb_resid ji_kyengn"},{"day": 1,"name": "해링턴플레이스 노원 센트럴(2차)","class": "cal_lb text_cut lb_apo ji_se"},{"day": 2,"name": "검암역 푸르지오 프라베뉴 (B-1BL) 공공분양주택","class": "cal_lb text_cut lb_two ji_inc"},{"day": 2,"name": "시티오씨엘 9단지 오션파크뷰","class": "cal_lb text_cut lb_two ji_inc"},{"day": 2,"name": "동탄2신도시 동탄역 디에트르 퍼스티지","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 2,"name": "대방역 여의도 더로드캐슬(5차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 2,"name": "의왕역 SK VIEW","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 2,"name": "더샵 분당센트로(5차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 3,"name": "대방역 여의도 더로드캐슬(5차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 3,"name": "에스아이팰리스 강동 센텀Ⅱ(4차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 3,"name": "더샵 분당센트로(5차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 3,"name": "브라운스톤 목동","class": "cal_lb text_cut lb_apo ji_se"},{"day": 3,"name": "서수원 에피트 센트럴마크(M1BL)(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 4,"name": "대방역 여의도 더로드캐슬(5차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 4,"name": "에스아이팰리스 강동 센텀Ⅱ(4차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 4,"name": "더샵 분당센트로(5차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 4,"name": "서수원 에피트 센트럴마크(M1BL)(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 7,"name": "브라운스톤 월곡 센트럴","class": "cal_lb text_cut lb_special ji_se"},{"day": 7,"name": "문수데시앙2단지 공가세대 일반공급","class": "cal_lb text_cut lb_one ji_wol"},{"day": 7,"name": "부경경마공원역 대방 디에트르 더리버(AP1BL)","class": "cal_lb text_cut lb_simin ji_bus"},{"day": 7,"name": "대방역 여의도 더로드캐슬(5차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 7,"name": "포레나더샵 인천시청역(3차)","class": "cal_lb text_cut lb_resid ji_inc"},{"day": 7,"name": "고촌센트럴자이(13차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 7,"name": "더샵 분당센트로(5차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 7,"name": "엘리프 한신더휴 수원 D3블록 (2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 8,"name": "대전 경남아너스빌 센텀스카이","class": "cal_lb text_cut lb_special ji_daej"},{"day": 8,"name": "브라운스톤 월곡 센트럴","class": "cal_lb text_cut lb_one ji_se"},{"day": 8,"name": "문수데시앙2단지 공가세대 일반공급","class": "cal_lb text_cut lb_two ji_wol"},{"day": 8,"name": "부경경마공원역 대방 디에트르 더리버(AP1BL)","class": "cal_lb text_cut lb_simin ji_bus"},{"day": 8,"name": "목동윤슬자이","class": "cal_lb text_cut lb_office ji_se"},{"day": 8,"name": "해링턴 스퀘어 과천","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 8,"name": "남양주 진접 서한이다음(S1BL)","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 8,"name": "고촌센트럴자이(13차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 8,"name": "더샵 분당센트로(5차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 8,"name": "엘리프 한신더휴 수원 D3블록 (2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 8,"name": "인천영종국제도시 디에트르 라 메르Ⅰ(RC4-1,2BL)(7차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 9,"name": "대전 경남아너스빌 센텀스카이","class": "cal_lb text_cut lb_one ji_daej"},{"day": 9,"name": "브라운스톤 월곡 센트럴","class": "cal_lb text_cut lb_one ji_se"},{"day": 9,"name": "동대구역 더샵 센터시티(2차)","class": "cal_lb text_cut lb_resid ji_daeg"},{"day": 9,"name": "고덕신도시 아테라 A-63블록 공공분양주택","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 9,"name": "인천영종국제도시 디에트르 라 메르Ⅰ(RC4-1,2BL)(7차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 9,"name": "풍무역세권 수자인 그라센트 2차(3차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 10,"name": "대전 경남아너스빌 센텀스카이","class": "cal_lb text_cut lb_two ji_daej"},{"day": 10,"name": "브라운스톤 월곡 센트럴","class": "cal_lb text_cut lb_two ji_se"},{"day": 10,"name": "고덕신도시 아테라 A-63블록 공공분양주택","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 10,"name": "수원역 아너스빌 타임원","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 10,"name": "풍무역세권 수자인 그라센트 2차(3차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 11,"name": "고덕신도시 아테라 A-63블록 공공분양주택","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 11,"name": "더 리치먼드 미아","class": "cal_lb text_cut lb_apo ji_se"},{"day": 11,"name": "수원역 아너스빌 타임원","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 11,"name": "신월동 한양립스(2차)","class": "cal_lb text_cut lb_apo ji_se"},{"day": 11,"name": "양산자이 파크팰리체","class": "cal_lb text_cut lb_apo ji_kyengn"},{"day": 11,"name": "의정부역 센트럴 아이파크 (4차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 14,"name": "그랑라크 에일린의 뜰","class": "cal_lb text_cut lb_special ji_wol"},{"day": 14,"name": "더샵 여주역더퍼스트","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 14,"name": "두정역 푸르지오 그랑피크","class": "cal_lb text_cut lb_special ji_chungn"},{"day": 14,"name": "올 뉴 챔피언스시티 1차","class": "cal_lb text_cut lb_special ji_gwa"},{"day": 14,"name": "천안 아이파크 시티 3단지","class": "cal_lb text_cut lb_special ji_chungn"},{"day": 14,"name": "천안 아이파크 시티 4단지","class": "cal_lb text_cut lb_special ji_chungn"},{"day": 14,"name": "오산세교2지구 A5BL 우미 린 포레아시티","class": "cal_lb text_cut lb_simin ji_kyengk"},{"day": 14,"name": "테라스99 동탄","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 14,"name": "힐스테이트 송파더그리드","class": "cal_lb text_cut lb_office ji_se"},{"day": 14,"name": "두산위브더제니스 대연","class": "cal_lb text_cut lb_resid ji_bus"},{"day": 14,"name": "드파인 아르티아(2차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 14,"name": "제일풍경채 검단Ⅳ","class": "cal_lb text_cut lb_resid ji_inc"},{"day": 14,"name": "청계 노르웨이숲(12차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 14,"name": "한강 푸르지오 리버프론트","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 14,"name": "고덕신도시 아테라 A-63블록 공공분양주택","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 14,"name": "아산자이 그랜드파크 2단지(2차)","class": "cal_lb text_cut lb_apo ji_chungn"},{"day": 15,"name": "그랑라크 에일린의 뜰","class": "cal_lb text_cut lb_one ji_wol"},{"day": 15,"name": "더샵 여주역더퍼스트","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 15,"name": "두정역 푸르지오 그랑피크","class": "cal_lb text_cut lb_one ji_chungn"},{"day": 15,"name": "올 뉴 챔피언스시티 1차","class": "cal_lb text_cut lb_one ji_gwa"},{"day": 15,"name": "천안 아이파크 시티 3단지","class": "cal_lb text_cut lb_one ji_chungn"},{"day": 15,"name": "천안 아이파크 시티 4단지","class": "cal_lb text_cut lb_one ji_chungn"},{"day": 15,"name": "오산세교2지구 A5BL 우미 린 포레아시티","class": "cal_lb text_cut lb_simin ji_kyengk"},{"day": 15,"name": "테라스99 동탄","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 15,"name": "더샵 송도마리나베이(조합원 자격상실세대 3회차)","class": "cal_lb text_cut lb_resid ji_inc"},{"day": 15,"name": "더샵 트리센트","class": "cal_lb text_cut lb_resid ji_bus"},{"day": 15,"name": "북오산자이 드포레","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 15,"name": "아산자이 그랜드파크 2단지(2차)","class": "cal_lb text_cut lb_apo ji_chungn"},{"day": 15,"name": "이천 휴먼빌 클래스원","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 15,"name": "인하대역 수자인 로이센트(4차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 16,"name": "그랑라크 에일린의 뜰","class": "cal_lb text_cut lb_two ji_wol"},{"day": 16,"name": "더샵 여주역더퍼스트","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 16,"name": "두정역 푸르지오 그랑피크","class": "cal_lb text_cut lb_two ji_chungn"},{"day": 16,"name": "올 뉴 챔피언스시티 1차","class": "cal_lb text_cut lb_two ji_gwa"},{"day": 16,"name": "천안 아이파크 시티 3단지","class": "cal_lb text_cut lb_two ji_chungn"},{"day": 16,"name": "천안 아이파크 시티 4단지","class": "cal_lb text_cut lb_two ji_chungn"},{"day": 16,"name": "이천자이 더 레브(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 17,"name": "밀양 수자인 더퍼스트 2단지 공공분양주택","class": "cal_lb text_cut lb_apo ji_kyengn"},{"day": 17,"name": "이천 중리지구 B3블록 금성백조 예미지","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 17,"name": "청계백상앨리츠(3차)","class": "cal_lb text_cut lb_apo ji_se"},{"day": 18,"name": "수지자이 에디시온","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 18,"name": "월드메르디앙 역곡","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 18,"name": "청계백상앨리츠(3차)","class": "cal_lb text_cut lb_apo ji_se"},{"day": 21,"name": "더샵 분당하이스트","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 21,"name": "문수로 비스타 더파크","class": "cal_lb text_cut lb_special ji_wol"},{"day": 21,"name": "중동역 다채로움 더원","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 21,"name": "화서역 호수공원 아너스빌","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 21,"name": "힐스테이트 고덕엘리스트 A12BL 공공분양주택","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 21,"name": "힐스테이트 고덕엘리스트 A65BL 공공분양주택","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 21,"name": "의왕청계역 시티프라디움 디하모니","class": "cal_lb text_cut lb_simin ji_kyengk"},{"day": 21,"name": "신대방역 더하이브퍼스트","class": "cal_lb text_cut lb_office ji_se"},{"day": 21,"name": "두산위브더제니스 부천","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 21,"name": "아야진 라메르 데시앙","class": "cal_lb text_cut lb_resid ji_kang"},{"day": 21,"name": "용인반도체클러스터 동일하이빌 파크밸리(D1-1블록)","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 22,"name": "더샵 분당하이스트","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 22,"name": "문수로 비스타 더파크","class": "cal_lb text_cut lb_one ji_wol"},{"day": 22,"name": "중동역 다채로움 더원","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 22,"name": "화서역 호수공원 아너스빌","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 22,"name": "힐스테이트 고덕엘리스트 A12BL 공공분양주택","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 22,"name": "힐스테이트 고덕엘리스트 A65BL 공공분양주택","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 22,"name": "신대방역 더하이브퍼스트","class": "cal_lb text_cut lb_office ji_se"},{"day": 22,"name": "호반써밋 풍무Ⅱ","class": "cal_lb text_cut lb_office ji_kyengk"},{"day": 22,"name": "더 리치먼드 미아(3차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 22,"name": "철산자이 더 헤리티지","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 22,"name": "서수원 에피트 센트럴마크(M2BL)(3차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 22,"name": "인천영종국제도시 디에트르 라 메르Ⅰ(RC4-1,2BL)(8차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 22,"name": "중앙하이츠 원종역(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 23,"name": "더샵 분당하이스트","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 23,"name": "문수로 비스타 더파크","class": "cal_lb text_cut lb_two ji_wol"},{"day": 23,"name": "중동역 다채로움 더원","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 23,"name": "화서역 호수공원 아너스빌","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 23,"name": "힐스테이트 고덕엘리스트 A12BL 공공분양주택","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 23,"name": "힐스테이트 고덕엘리스트 A65BL 공공분양주택","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 23,"name": "신대방역 더하이브퍼스트","class": "cal_lb text_cut lb_office ji_se"},{"day": 23,"name": "신천역 에피트(2차)","class": "cal_lb text_cut lb_resid ji_kyengk"},{"day": 23,"name": "리아츠 더 인천(23차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 23,"name": "부천역 에피트 어바닉(4차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 23,"name": "서수원 에피트 센트럴마크(M2BL)(3차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 23,"name": "인천영종국제도시 디에트르 라 메르Ⅰ(RC4-1,2BL)(8차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 23,"name": "중앙하이츠 갈산역 센트럴","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 23,"name": "중앙하이츠 원종역(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 28,"name": "더샵 시에르네(조합원취소분)(2회차)","class": "cal_lb text_cut lb_special ji_wol"},{"day": 28,"name": "삼천 하늘채 라비엘","class": "cal_lb text_cut lb_special ji_jeonb"},{"day": 28,"name": "숭의역 노르웨이숲 더 스카이","class": "cal_lb text_cut lb_special ji_inc"},{"day": 28,"name": "쌍용 더 플래티넘 센텀","class": "cal_lb text_cut lb_special ji_bus"},{"day": 28,"name": "에코델타시티 금강펜테리움 에코리버","class": "cal_lb text_cut lb_special ji_bus"},{"day": 28,"name": "진주 판문지구 레이크써밋 웰가","class": "cal_lb text_cut lb_special ji_kyengn"},{"day": 28,"name": "더샵 분당하이스트","class": "cal_lb text_cut lb_two ji_kyengk"},{"day": 28,"name": "부경경마공원역 대방 디에트르 더리버(AP1BL)","class": "cal_lb text_cut lb_simin ji_bus"},{"day": 28,"name": "숭의역 노르웨이숲 더 스카이","class": "cal_lb text_cut lb_office ji_inc"},{"day": 28,"name": "더샵 청주그리니티","class": "cal_lb text_cut lb_resid ji_chungb"},{"day": 28,"name": "아크로 리버스카이(2차)","class": "cal_lb text_cut lb_resid ji_se"},{"day": 28,"name": "제일풍경채 첨단3지구(A6BL)","class": "cal_lb text_cut lb_resid ji_gwa"},{"day": 28,"name": "리아츠 더 인천(23차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 28,"name": "중앙하이츠 갈산역 센트럴","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 28,"name": "중앙하이츠 원종역(2차)","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 29,"name": "광명 시티프라디움 에듀하임","class": "cal_lb text_cut lb_special ji_kyengk"},{"day": 29,"name": "더샵 시에르네(조합원취소분)(2회차)","class": "cal_lb text_cut lb_one ji_wol"},{"day": 29,"name": "삼천 하늘채 라비엘","class": "cal_lb text_cut lb_one ji_jeonb"},{"day": 29,"name": "숭의역 노르웨이숲 더 스카이","class": "cal_lb text_cut lb_one ji_inc"},{"day": 29,"name": "쌍용 더 플래티넘 센텀","class": "cal_lb text_cut lb_one ji_bus"},{"day": 29,"name": "에코델타시티 금강펜테리움 에코리버","class": "cal_lb text_cut lb_one ji_bus"},{"day": 29,"name": "진주 판문지구 레이크써밋 웰가","class": "cal_lb text_cut lb_one ji_kyengn"},{"day": 29,"name": "부경경마공원역 대방 디에트르 더리버(AP1BL)","class": "cal_lb text_cut lb_simin ji_bus"},{"day": 29,"name": "리아츠 더 인천(23차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 29,"name": "회천중앙역 파라곤","class": "cal_lb text_cut lb_apo ji_kyengk"},{"day": 30,"name": "광명 시티프라디움 에듀하임","class": "cal_lb text_cut lb_one ji_kyengk"},{"day": 30,"name": "더샵 시에르네(조합원취소분)(2회차)","class": "cal_lb text_cut lb_two ji_wol"},{"day": 30,"name": "삼천 하늘채 라비엘","class": "cal_lb text_cut lb_two ji_jeonb"},{"day": 30,"name": "숭의역 노르웨이숲 더 스카이","class": "cal_lb text_cut lb_two ji_inc"},{"day": 30,"name": "쌍용 더 플래티넘 센텀","class": "cal_lb text_cut lb_two ji_bus"},{"day": 30,"name": "에코델타시티 금강펜테리움 에코리버","class": "cal_lb text_cut lb_two ji_bus"},{"day": 30,"name": "진주 판문지구 레이크써밋 웰가","class": "cal_lb text_cut lb_two ji_kyengn"},{"day": 30,"name": "리아츠 더 인천(23차)","class": "cal_lb text_cut lb_apo ji_inc"},{"day": 30,"name": "회천중앙역 파라곤","class": "cal_lb text_cut lb_apo ji_kyengk"}];
    const APPLICATION_CALENDAR_KEY = 'cheongyak_checked_2026_09_v5_global';
    const APPLICATION_CALENDAR_MOVED_KEY = 'cheongyak_moved_2026_09_v1';
    let applicationCalendarChecked = new Set(JSON.parse(localStorage.getItem(APPLICATION_CALENDAR_KEY) || '[]').map(v=>String(v||'').replace(/\s+/g,'').toLowerCase()));
    let applicationCalendarMoved = new Set(JSON.parse(localStorage.getItem(APPLICATION_CALENDAR_MOVED_KEY) || '[]').map(v=>String(v||'').replace(/\s+/g,'').toLowerCase()));
    let applicationCalendarContextItem = null;
    let applicationCalendarHideChecked = false;
    let applicationCalendarVisible = false;
    // 잔여세대 재모집 회차 '(5차)' 등은 같은 단지로 보고 표시·복사·비교에서 뺌
    const APP_CAL_ROUND_RE=/\s*\(\s*\d+\s*차\s*\)/g;
    function appCalStripRound(name){return String(name||'').replace(APP_CAL_ROUND_RE,'').replace(/\s{2,}/g,' ').trim()}
    function appCalNormalizeName(name){return appCalStripRound(name).replace(/\s+/g,'').toLowerCase()}
    function appCalKey(x){return appCalNormalizeName(x.name)}
    function appCalEscape(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]))}
    function appCalSave(){storeSet(APPLICATION_CALENDAR_KEY,JSON.stringify([...applicationCalendarChecked]));storeSet(APPLICATION_CALENDAR_MOVED_KEY,JSON.stringify([...applicationCalendarMoved]))}
    function appCalBadge(cls){const s=String(cls||'');if(s.includes('lb_special'))return['special','특공'];if(s.includes('lb_one'))return['first','1순위'];if(s.includes('lb_two'))return['second','2순위'];if(s.includes('lb_simin'))return['etc','임대'];if(s.includes('lb_office'))return['etc','오피'];if(s.includes('lb_resid'))return['etc','무순'];if(s.includes('lb_apo'))return['etc','임의'];return['etc','기타']}
    const APP_CAL_EXPANDED_KEY='applicationCalendarExpandedDays';
    let applicationCalendarExpandedDays=new Set(JSON.parse(localStorage.getItem(APP_CAL_EXPANDED_KEY)||'[]').map(v=>typeof v==='number'?`2026-09-${v}`:String(v)));
    function appCalSaveExpanded(){storeSet(APP_CAL_EXPANDED_KEY,JSON.stringify([...applicationCalendarExpandedDays]));}
    /* ===== 월별 데이터 관리 (내장 9월 + 가져온 달) ===== */
    const APP_CAL_MONTHS_KEY='cheongyak_calendar_months_v1';
    const APP_CAL_BUILTIN_MONTHS={'2026-09':APPLICATION_CALENDAR_DATA};
    function appCalLoadImported(){try{const o=JSON.parse(localStorage.getItem(APP_CAL_MONTHS_KEY)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return{}}}
    let appCalImportedMonths=appCalLoadImported();
    function appCalSaveImported(){appCalInvalidate();try{localStorage.setItem(APP_CAL_MONTHS_KEY,JSON.stringify(appCalImportedMonths));return true}catch(e){showToast('저장 공간 부족 · 저장 실패.');return false}}
    /* 출처 = 대시보드 카테고리 (이름·색을 한 곳에서 관리) */
    const APP_SOURCES={'청약홈':{id:'applyhome',short:'청약홈',color:'#2563eb',bg:'#eff6ff',border:'#bfdbfe'},'KB부동산':{id:'kb',short:'KB',color:'#b45309',bg:'#fffbeb',border:'#fcd34d'},'부동산114':{id:'r114',short:'114',color:'#15803d',bg:'#f0fdf4',border:'#bbf7d0'},'CMM':{id:'cmm',short:'CMM',color:'#0e7490',bg:'#ecfeff',border:'#a5f3fc'},'공원목록':{id:'park',short:'공원',color:'#4d7c0f',bg:'#f7fee7',border:'#d9f99d'},'그 외':{id:'etc',short:'기타',color:'#64748b',bg:'#f8fafc',border:'#e2e8f0'}};
    function appCalSrcRank(x){return !x.src?0:x.src==='kb'?1:2}
    function appCalSourceCat(x){return (x&&APP_CAL_EXT[x.src])||'청약홈'}
    function appCalSourceTag(cat,full){const c=APP_SOURCES[cat]||APP_SOURCES['그 외'];return `<span class="src-tag" style="--src-c:${c.color};--src-bg:${c.bg};--src-b:${c.border}" title="${cat}">${full?cat:c.short}</span>`}
    const APP_CAL_SRC_FILTER_KEY='cheongyak_calendar_src_filter';
    let appCalSrcFilter=localStorage.getItem(APP_CAL_SRC_FILTER_KEY)||'all';
    function appCalSrcPass(x){return appCalSrcFilter==='all'||(appCalSrcFilter==='applyhome'?!x.src:x.src===appCalSrcFilter)}
    function appCalSetSrcFilter(v){appCalSrcFilter=v;storeSet(APP_CAL_SRC_FILTER_KEY,v);appCalRender()}
    function appCalRenderSrcFilter(){const wrap=document.getElementById('appCalSrcFilter');if(!wrap)return;const items=appCalMonthItems(appCalCurrentYM);const nAh=items.filter(x=>!x.src).length,nKb=items.filter(x=>x.src==='kb').length,nR=items.filter(x=>x.src==='r114').length;const opts=[['all','전체',items.length,null],['applyhome','청약홈',nAh,'청약홈'],['kb','KB부동산',nKb,'KB부동산'],['r114','부동산114',nR,'부동산114']];wrap.innerHTML=opts.map(([v,l,n,cat])=>{const c=cat?APP_SOURCES[cat]:null;return `<button type="button" class="${appCalSrcFilter===v?'active':''}" onclick="appCalSetSrcFilter('${v}')">${c?`<i style="background:${c.color}"></i>`:''}${l}<em>${n}</em></button>`}).join('')}
    function appCalFindDashboardTask(name,addr){const aptTab=tabsData.find(t=>t.id==='tab_apt')||tabsData.find(t=>t.type==='apartment');if(!aptTab)return null;const tasks=aptTab.tasks||[];const k=appCalNormalizeName(name);const exact=tasks.find(t=>appCalNormalizeName(t.houseNm)===k);if(exact)return exact;const c=appCalMakeEntry(name,addr);return tasks.find(t=>appCalSameComplex(appCalMakeEntry(t.houseNm,t.address),c))||null}
    function appCalApplyhomeMonths(){const raw={...APP_CAL_BUILTIN_MONTHS,...appCalImportedMonths},out={};Object.keys(raw).forEach(k=>{out[k]=(raw[k]||[]).map(appCalCleanItem)});return out}
    /* ----- KB부동산 데이터 ----- */
    const APP_CAL_KB_KEY='cheongyak_calendar_kb_v1',APP_CAL_KB_ALL_KEY='cheongyak_calendar_kb_all_stages';
    function appCalKBSlim(items){return (items||[]).filter(x=>x&&x.name&&(x.start||/^\d{4}-\d{2}$/.test(x.month||''))).map(x=>x.start?{name:String(x.name).replace(/\s+/g,' ').trim(),stage:x.stage||'',start:x.start,end:x.end||''}:{name:String(x.name).replace(/\s+/g,' ').trim(),stage:x.stage||'',start:'',end:'',month:x.month,dateText:x.dateText||''})}
    function appCalLoadKB(){try{const o=JSON.parse(localStorage.getItem(APP_CAL_KB_KEY)||'null');return o&&Array.isArray(o.items)?{...o,items:appCalKBSlim(o.items)}:{items:[]}}catch(e){return{items:[]}}}
    let appCalKB=appCalLoadKB();
    const appCalKBAllStages=true; /* 단계(청약·당첨자발표·계약·분양중)와 관계없이 단지는 모두 표시 */try{localStorage.removeItem(APP_CAL_KB_ALL_KEY)}catch(e){}
    function appCalSaveKB(){appCalInvalidate();try{localStorage.setItem(APP_CAL_KB_KEY,JSON.stringify(appCalKB));return true}catch(e){showToast('저장 공간 부족 · KB 데이터 저장 실패.');return false}}
    function appCalLooseKey(name){return String(name||'').toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g,'').replace(/[^0-9a-z가-힣]/g,'')}
    function appCalKBIsApply(stage){return /특별공급|특공|순위|무순위|임의|청약/.test(stage||'')&&!/당첨|계약|발표/.test(stage||'')}
    function appCalKBClass(stage){const t=String(stage||'');if(/특별|특공/.test(t))return 'lb_special';if(/무순위/.test(t))return 'lb_resid';if(/1순위/.test(t))return 'lb_one';if(/2순위/.test(t))return 'lb_two';if(/임의/.test(t))return 'lb_apo';return 'lb_kbetc'}
    function appCalFirstWeekday(start,end){const d=new Date(start+'T00:00:00');if(isNaN(d))return null;const last=end?new Date(end+'T00:00:00'):d;while([0,6].includes(d.getDay())){d.setDate(d.getDate()+1);if(d>last)return null}return d}
    
    const APP_CAL_EXT={kb:'KB부동산',r114:'부동산114'};
    const APP_CAL_R114_KEY='cheongyak_calendar_r114_v1';
    function appCalLoadR114(){try{const o=JSON.parse(localStorage.getItem(APP_CAL_R114_KEY)||'null');return o&&Array.isArray(o.items)?o:{items:[]}}catch(e){return{items:[]}}}
    let appCalR114=appCalLoadR114();
    function appCalSaveR114(){appCalInvalidate();try{localStorage.setItem(APP_CAL_R114_KEY,JSON.stringify(appCalR114));return true}catch(e){showToast('저장 공간 부족 · 부동산114 데이터 저장 실패.');return false}}
    
    /* ===== 같은 단지 판별: 이름(표기 정리) + 주소(시·도/시·군·구/동) ===== */
    function appCalCoreKey(name){return appCalStripRound(name).toLowerCase().replace(/\s+/g,'').replace(/[()\[\]]/g,' ').replace(/블록/g,'bl').replace(/\d+회차|(추가)?입주자모집(공고)?|잔여세대|공가세대|일반공급|조합원취소분|재공급|본청약|공공분양주택|공공분양|민간분양|아파트$|지구/g,'').replace(/[^0-9a-z가-힣]/g,'')}
    const APP_CAL_SIDO=[['서울','서울'],['부산','부산'],['대구','대구'],['인천','인천'],['광주','광주'],['대전','대전'],['울산','울산'],['세종','세종'],['경기','경기'],['강원','강원'],['충청북','충북'],['충북','충북'],['충청남','충남'],['충남','충남'],['전라북','전북'],['전북','전북'],['전라남','전남'],['전남','전남'],['경상북','경북'],['경북','경북'],['경상남','경남'],['경남','경남'],['제주','제주']];
    function appCalRegion(addr){const t=String(addr||'').replace(/[(),]/g,' ').split(/\s+/).filter(Boolean);if(!t.length)return null;const f=t[0];const hit=APP_CAL_SIDO.find(([k])=>f.startsWith(k));const sido=hit?hit[1]:f.slice(0,2);let i=1,sgg='',dong='';for(;i<t.length;i++){if(/(시|군|구)$/.test(t[i])){sgg=t[i];i++;break}}if(!sgg&&/(시|군)$/.test(f)&&!hit){sgg=f}for(;i<t.length;i++){if(/(구)$/.test(t[i])&&!dong)continue;if(/(동|읍|면|리|가)$/.test(t[i])){dong=t[i].replace(/\d+가$/,'');break}}return {sido,sgg,dong}}
    function appCalBigrams(s){const b=new Set();for(let i=0;i<s.length-1;i++)b.add(s.slice(i,i+2));return b}
    function appCalDice(a,b){if(!a.size||!b.size)return 0;let n=0;a.forEach(x=>{if(b.has(x))n++});return 2*n/(a.size+b.size)}
        function appCalMakeEntry(name,addr){const core=appCalCoreKey(name);return {name,lk:appCalLooseKey(name),core,bg:appCalBigrams(core),dg:(core.match(/\d+/g)||[]).join(','),region:appCalRegion(addr),addr:addr||'',addrSrc:''}}
    function appCalSameComplex(a,b){const ra=a.region,rb=b.region;if(ra&&rb){if(ra.sido&&rb.sido&&ra.sido!==rb.sido)return false;if(ra.sgg&&rb.sgg&&ra.sgg!==rb.sgg)return false}if(a.lk&&a.lk===b.lk)return true;if(a.core&&a.core===b.core)return true;if(a.dg&&b.dg&&a.dg!==b.dg)return false;const sameArea=!!(ra&&rb&&ra.sgg&&ra.sgg===rb.sgg&&(!ra.dong||!rb.dong||ra.dong===rb.dong));if(a.dg!==b.dg&&!sameArea)return false;const [s,l]=a.core.length<=b.core.length?[a.core,b.core]:[b.core,a.core];if(s.length>=5&&l.includes(s)&&(sameArea||s.length/l.length>=0.6))return true;const d=appCalDice(a.bg,b.bg);return sameArea?d>=0.5:d>=0.8}
    function appCalFindMatch(list,c){for(const e of list){if(appCalSameComplex(e,c))return e}return null}

    let appCalMonthsCache=null;
    function appCalInvalidate(){appCalMonthsCache=null}
    function appCalRegistryFromApplyhome(a){const reg={list:[],byLk:new Map()};Object.keys(a).forEach(ym=>(a[ym]||[]).forEach(x=>{const lk=appCalLooseKey(x.name);if(reg.byLk.has(lk))return;const e=appCalMakeEntry(x.name,'');e.src='';reg.list.push(e);reg.byLk.set(lk,e)}));return reg}
    /* 부동산114 추출 규칙
       1) 이름에 '(조합원 취소분)'이 있으면 제외
       2) 이름의 ( ) 부분은 지우고 사용
       3) 정리한 이름으로 청약홈·KB와 중복 비교 (appCalExtMonthsReg에서 처리) */
    const APP_CAL_UNITS_RE=/\s*(?:(?:서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)\s*)?[·•ㆍ]\s*[\d,]+\s*세대/g;
    function appCalStripUnits(name){return String(name||'').replace(APP_CAL_UNITS_RE,' ').replace(/\s{2,}/g,' ').trim()}
    function appCalCleanItem(x){if(!x||!x.name)return x;const n=appCalStripUnits(x.name);return n===x.name?x:{...x,name:n,origName:x.origName||x.name}}
    const APP_CAL_R114_CANCEL_RE=/[(（]\s*조합원\s*취소\s*분\s*[)）]/;
    function appCalR114CleanName(name){let t=appCalStripUnits(name);let prev;do{prev=t;t=t.replace(/[(（][^()（）]*[)）]/g,' ').replace(/[\[［【][^\[\]［］【】]*[\]］】]/g,' ')}while(t!==prev);return t.replace(/[()（）\[\]［］【】]/g,' ').replace(/\s{2,}/g,' ').trim()}
    function appCalR114Clean(items){const out=[];let cancelled=0;(items||[]).forEach(x=>{if(!x||!x.name)return;if(APP_CAL_R114_CANCEL_RE.test(x.name)){cancelled++;return}const name=appCalR114CleanName(x.name);if(!name)return;out.push(name===x.name?x:{...x,name,origName:x.origName||x.name})});out.cancelled=cancelled;return out}
    function appCalExtMonthsReg(src,items,reg){items=(items||[]).map(appCalCleanItem);const out={},seen=new Set(),cat=APP_CAL_EXT[src],decided=new Map(),fresh=[];(items||[]).forEach(it=>{if(!it||!it.name||!(it.start||it.month))return;const lk=appCalLooseKey(it.name);if(!lk)return;const show=appCalKBAllStages||appCalKBIsApply(it.stage);let dec=decided.get(lk);if(!dec){const c=appCalMakeEntry(it.name,it.addr);const m=appCalFindMatch(reg.list,c);if(m){if(!m.addr&&it.addr){m.addr=it.addr;m.region=c.region;m.addrSrc=cat}dec={skip:true,entry:m}}else if(show){c.src=src;dec={skip:false,entry:c};fresh.push(c)}else{dec={skip:true,entry:null}}decided.set(lk,dec)}else if(dec.entry&&!dec.entry.addr&&it.addr){dec.entry.addr=it.addr;dec.entry.region=appCalRegion(it.addr)}if(dec.skip||!show)return;if(!it.start){const ym=it.month;const sk=ym+'|undated|'+lk;if(seen.has(sk))return;seen.add(sk);const meta=[it.name,[it.stage,it.dateText?it.dateText+' 예정':Number(ym.slice(5))+'월 중 예정'].filter(Boolean).join(' · '),'출처: '+cat].filter(Boolean).join('\n');(out[ym]??=[]).push({day:0,undated:true,name:it.name,class:'cal_lb ext '+appCalKBClass(it.stage),src,addr:it.addr||'',url:it.url||'',meta});return}const d=appCalFirstWeekday(it.start,it.end);if(!d)return;const ym=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`,day=d.getDate();const sk=ym+'|'+day+'|'+lk;if(seen.has(sk))return;seen.add(sk);const period=it.end&&it.end!==it.start?`${it.start.slice(5).replace('-','/')} ~ ${it.end.slice(5).replace('-','/')}`:it.start.slice(5).replace('-','/');const meta=[it.name,[it.stage,period].filter(Boolean).join(' · '),[it.type,it.units].filter(Boolean).join(' · '),it.price,it.addr,'출처: '+cat].filter(Boolean).join('\n');(out[ym]??=[]).push({day,name:it.name,class:'cal_lb ext '+appCalKBClass(it.stage),src,addr:it.addr||'',url:it.url||'',meta})});fresh.forEach(e=>{if(!reg.byLk.has(e.lk)){reg.list.push(e);reg.byLk.set(e.lk,e)}});return out}
    function appCalBuildAll(){const a=appCalApplyhomeMonths(),reg=appCalRegistryFromApplyhome(a);const kb=appCalExtMonthsReg('kb',appCalKBSlim(appCalKB.items),reg);const r=appCalExtMonthsReg('r114',appCalR114Clean(appCalR114.items),reg);const out={};new Set([...Object.keys(a),...Object.keys(kb),...Object.keys(r)]).forEach(ym=>{out[ym]=[...(a[ym]||[]).map(x=>{const e=reg.byLk.get(appCalLooseKey(x.name));return e&&e.addr?{...x,addr:e.addr,meta:`${x.name}\n${e.addr}\n주소 출처: ${e.addrSrc||'외부 데이터'}`}:x}),...(kb[ym]||[]),...(r[ym]||[])].map(x=>{if(!x||!x.name)return x;const n=appCalStripRound(x.name);return n===x.name?x:{...x,name:n,origName:x.origName||x.name}})});return {out,reg}}
    
    function appCalAllMonths(){if(!appCalMonthsCache){const all=appCalBuildAll().out,del=appCalDeletedSet();if(del.size)Object.keys(all).forEach(ym=>{all[ym]=all[ym].filter(x=>!del.has(appCalKey(x)))});appCalMonthsCache=all}return appCalMonthsCache}
    // 캘린더에서 지운 단지 (이름 기준, 다시 불러와도 계속 숨김)
    const APP_CAL_DELETED_KEY='cheongyak_calendar_deleted_v1';
    function appCalDeletedSet(){try{return new Set(JSON.parse(localStorage.getItem(APP_CAL_DELETED_KEY)||'[]'))}catch(e){return new Set()}}
    function appCalDeleteItem(x){if(!x)return;const del=appCalDeletedSet();del.add(appCalKey(x));try{storeSet(APP_CAL_DELETED_KEY,JSON.stringify([...del]))}catch(e){}appCalMonthsCache=null;appCalCloseContextMenu();appCalRender();showToast(`'${x.name}' 캘린더에서 삭제.`)}
    function appCalMonthKeys(){return Object.keys(appCalAllMonths()).filter(k=>/^\d{4}-\d{2}$/.test(k)).sort()}
    function appCalMonthItems(ym){return appCalAllMonths()[ym]||[]}
    function appCalAllItems(){const all=appCalAllMonths();return Object.keys(all).flatMap(k=>all[k]||[])}
    function appCalTodayYM(){const t=new Date();return `${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`}
    function appCalDefaultYM(){const keys=appCalMonthKeys(),t=appCalTodayYM();if(keys.includes(t))return t;return keys[keys.length-1]||t}
    let appCalCurrentYM=appCalDefaultYM();
    function appCalYM(){const [y,m]=appCalCurrentYM.split('-').map(Number);return {y,m:m-1}}
    function appCalIsToday(d){const t=new Date(),{y,m}=appCalYM();return t.getFullYear()===y&&t.getMonth()===m&&t.getDate()===d}
    function appCalRenderUndated(){const view=document.getElementById('applicationCalendarView');const bar=view&&view.querySelector('.appcal-monthbar');if(!bar)return;let box=document.getElementById('appCalUndated');if(!box){box=document.createElement('div');box.id='appCalUndated';box.className='appcal-undated';bar.insertAdjacentElement('afterend',box)}const all=appCalMonthItems(appCalCurrentYM).filter(x=>x.undated&&appCalSrcPass(x));const items=all.filter(x=>!(applicationCalendarHideChecked&&applicationCalendarChecked.has(appCalKey(x)))).sort((a,b)=>(applicationCalendarChecked.has(appCalKey(a))-applicationCalendarChecked.has(appCalKey(b)))||a.name.localeCompare(b.name,'ko'));if(!all.length){box.hidden=true;box.innerHTML='';return}box.hidden=false;const m=Number(appCalCurrentYM.slice(5));box.innerHTML=`<div class="appcal-ud-label">날짜 미정<span>${m}월 예정 · ${all.length}</span></div><div class="appcal-ud-list"></div>`;const list=box.querySelector('.appcal-ud-list');items.forEach(x=>{const k=appCalKey(x),[bc,bt]=appCalBadge(x.class);const el=document.createElement('div');el.className='appcal-ud-item'+(applicationCalendarChecked.has(k)?' checked':'')+(applicationCalendarMoved.has(k)?' moved':'');el.title=x.meta||x.name;el.innerHTML=`<span class="appcal-ud-badge ${bc}">${bc==='etc'?'':bt}</span><span class="appcal-ud-name">${appCalEscape(x.name)}</span>${x.src?appCalSourceTag(appCalSourceCat(x)):''}<button type="button" class="appcal-ud-check" aria-label="${applicationCalendarChecked.has(k)?'확인 해제':'확인'}"><svg class="ph-ico ph-check" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"/></svg></button>`;el.addEventListener('click',()=>appCalCopyName(x));el.addEventListener('contextmenu',e=>{e.preventDefault();appCalOpenContextMenu(x,e.clientX,e.clientY)});el.querySelector('.appcal-ud-check').addEventListener('click',e=>{e.stopPropagation();appCalToggle(x)});list.appendChild(el)});if(!items.length)list.innerHTML='<span class="appcal-ud-empty">모두 확인 완료</span>'}
    function appCalUpdateNav(){appCalRenderSrcFilter();appCalRenderUndated();const {y,m}=appCalYM();const label=document.querySelector('#applicationCalendarView .appcal-month');if(label)label.textContent=`${y}년 ${String(m+1).padStart(2,'0')}월`;}
    function appCalGoMonth(step){const {y,m}=appCalYM(),t=new Date(y,m+step,1);   // 데이터가 없는 달도 한 달씩 넘김
      // 월 전환: 페이지를 넘기듯 새 달력이 옆에서 미끄러져 덮음 (투명도 변화 없음 = 잔상 없음)
      const grid=document.getElementById('appCalGrid');let pager=grid&&grid.parentElement;
      if(grid&&!grid.parentElement.classList.contains('appcal-pager')){pager=document.createElement('div');pager.className='appcal-pager';grid.replaceWith(pager);pager.appendChild(grid);}
      if(pager&&pager._finish)pager._finish();
      const canAnim=grid&&grid.animate&&grid.offsetParent;
      const oldH=canAnim?grid.offsetHeight:0,snap=canAnim?grid.cloneNode(true):null;
      appCalCurrentYM=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`;appCalRender();
      if(!canAnim)return;
      snap.removeAttribute('id');snap.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));snap.classList.add('appcal-snap');pager.insertBefore(snap,grid);
      const d=step>0?1:-1,newH=grid.offsetHeight,dur=340,ease='cubic-bezier(.32,.72,0,1)';
      const anims=[
        grid.animate([{transform:`translateX(${d*100}%)`,boxShadow:`${-d*14}px 0 28px -10px rgba(15,23,42,.28)`},{transform:'translateX(0)',boxShadow:`${-d*14}px 0 28px -10px rgba(15,23,42,0)`}],{duration:dur,easing:ease}),
        snap.animate([{transform:'translateX(0)',filter:'brightness(1)'},{transform:`translateX(${-d*28}%)`,filter:'brightness(.94)'}],{duration:dur,easing:ease,fill:'forwards'})];
      if(oldH!==newH)anims.push(pager.animate([{height:oldH+'px'},{height:newH+'px'}],{duration:dur,easing:ease}));
      let done=false;pager._finish=()=>{if(done)return;done=true;anims.forEach(a=>{try{a.cancel()}catch(e){}});snap.remove();pager._finish=null};
      anims[0].onfinish=pager._finish;
    }

    /* ----- 붙여넣기 파서: JSON / 청약홈 HTML / 텍스트 ----- */
    const APP_CAL_LABELS=[['불법행위재공급','lb_etc'],['특별공급','lb_special'],['특공','lb_special'],['1순위','lb_one'],['2순위','lb_two'],['무순위','lb_resid'],['무순','lb_resid'],['임의공급','lb_apo'],['임의','lb_apo'],['오피스텔','lb_office'],['오피','lb_office'],['도시형','lb_office'],['생활숙박','lb_office'],['공공지원민간임대','lb_simin'],['민간임대','lb_simin'],['임대','lb_simin']];
    function appCalSplitLabel(text){let t=String(text||'').replace(/\s+/g,' ').trim();let cls='';for(const [w,c] of APP_CAL_LABELS){const re=new RegExp('^[\\[\\(]?'+w+'[\\]\\)]?(\\s|$|[:·\\-])');if(re.test(t)){cls=c;t=t.replace(re,'').replace(/^[\s:·\-]+/,'').trim();break}}return {cls,name:t}}
    function appCalDayFromText(t){t=String(t||'').trim();let m=t.match(/^(\d{4})[-.\/]\s*(\d{1,2})[-.\/]\s*(\d{1,2})\.?\s*(.*)$/);if(m)return {day:+m[3],rest:m[4]};m=t.match(/^(\d{1,2})\s*[\/.]\s*(\d{1,2})\s*(?:\([월화수목금토일]\))?\s+(.*)$/);if(m)return {day:+m[2],rest:m[3]};m=t.match(/^(\d{1,2})\s*일?\s*(?:\([월화수목금토일]\))?$/);if(m)return {day:+m[1],rest:''};m=t.match(/^(\d{1,2})\s*일?[\t ]+(.+)$/);if(m)return {day:+m[1],rest:m[2]};return null}
    function appCalParseJSON(raw){let v;try{v=JSON.parse(raw)}catch(e){return null}if(!Array.isArray(v))v=v&&Array.isArray(v.items)?v.items:null;if(!v)return null;return v.map(x=>{let day=Number(x.day);if(!day&&x.date){const m=String(x.date).match(/(\d{1,2})\D*$/);day=m?+m[1]:0}return {day,name:String(x.name||x.houseNm||'').trim(),class:String(x.class||x.cls||'')}})}
    function appCalParseHTML(raw){if(!/<[a-z][\s\S]*>/i.test(raw))return null;const doc=new DOMParser().parseFromString(raw,'text/html');let els=[...doc.querySelectorAll('[class*="cal_lb"]')];if(!els.length)els=[...doc.querySelectorAll('[class*="lb_"]')];if(!els.length)return null;const out=[];els.forEach(el=>{if(/display:\s*none/i.test(el.getAttribute('style')||''))return;let day=0;for(const a of ['data-day','data-date','data-dt']){const v=el.getAttribute(a)||el.closest('['+a+']')?.getAttribute(a);if(v){const m=String(v).match(/(\d{1,2})\D*$/);if(m){day=+m[1];break}}}if(!day){const cell=el.closest('td,li,[class*="day"],[class*="date"]');if(cell){const w=doc.createTreeWalker(cell,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())){if(el.contains(n))continue;const m=n.textContent.trim().match(/^(\d{1,2})$/);if(m){day=+m[1];break}}}}const title=(el.getAttribute('title')||'').trim(),txt=el.textContent.replace(/\s+/g,' ').trim();const sp=appCalSplitLabel(title.length>txt.length?title:txt);const cls=String(el.className||'');out.push({day,name:sp.name,class:/lb_/.test(cls)?cls:(sp.cls?'cal_lb '+sp.cls:cls)})});return out}
    function appCalParseText(raw){const out=[];let day=0,pending='';raw.split(/\r?\n/).forEach(line=>{let t=line.replace(/\u00a0/g,' ').trim();if(!t)return;if(/^([월화수목금토일]\s*){2,}$/.test(t)||/^(오늘|이전|다음|처리중)/.test(t))return;const dd=appCalDayFromText(t);if(dd){day=dd.day;t=dd.rest.trim();if(!t)return}const sp=appCalSplitLabel(t);if(sp.cls&&!sp.name){pending=sp.cls;return}if(!sp.name||!day)return;const cls=sp.cls||pending;pending='';out.push({day,name:sp.name,class:cls?'cal_lb '+cls:''})});return out}
    function appCalParseKB(raw){const t=String(raw||'').trim();if(!t.startsWith('{'))return null;try{const o=JSON.parse(t);return o&&APP_CAL_EXT[o.source]&&Array.isArray(o.items)?o:null}catch(e){return null}}
    function appCalParseInput(raw,ym){raw=String(raw||'').trim();if(!raw)return {items:[],skipped:0,weekend:0,fmt:''};let fmt='JSON',items=appCalParseJSON(raw);if(!items){fmt='HTML';items=appCalParseHTML(raw)}if(!items){fmt='텍스트';items=appCalParseText(raw)}const [y,m]=ym.split('-').map(Number),dim=new Date(y,m,0).getDate();const seen=new Set(),ok=[];let skipped=0,weekend=0;items.forEach(x=>{const name=String(x.name||'').replace(/\s+/g,' ').trim();if(!name||!(x.day>=1&&x.day<=dim)){skipped++;return}const dow=new Date(y,m-1,x.day).getDay();if(dow===0||dow===6){weekend++;return}const k=x.day+'|'+appCalNormalizeName(name);if(seen.has(k))return;seen.add(k);ok.push({day:x.day,name,class:x.class||''})});ok.sort((a,b)=>a.day-b.day);return {items:ok,skipped,weekend,fmt}}

    /* ----- 가져오기 모달 ----- */
    let appCalImportParsed=null;
    const APP_CAL_KB_EXTRACTOR="(async function(){\nvar T=function(e){return e?(e.textContent||'').replace(/\\s+/g,' ').trim():''};\nvar SEL='.housinglistarea .toprow';\nvar rows=function(){return [].slice.call(document.querySelectorAll(SEL)).filter(function(r){return r.querySelector('.name')})};\nif(!rows().length){alert('KB 분양 목록을 못 찾음. 주택공급 페이지에서 [분양] 탭 목록이 보이는 상태로 다시 실행하기.');return}\nvar tEl=document.querySelector('.listboxLine .text em'),total=tEl?parseInt(T(tEl).replace(/\\D/g,''),10)||0:0;\nvar box=document.querySelector('.supplyScr .scroll-content')||document.querySelector('.scroll-content');\nvar last=-1,same=0;\nfor(var i=0;i<80;i++){\n  var c=rows().length;if(total&&c>=total)break;\n  if(c===last){if(++same>=5)break}else{same=0;last=c}\n  if(box){box.scrollTop=box.scrollHeight;box.dispatchEvent(new Event('scroll'))}\n  var rs=rows();if(rs.length)rs[rs.length-1].scrollIntoView({block:'end'});\n  await new Promise(function(r){setTimeout(r,450)});\n}\nvar iso=function(y,m,d){return y+'-'+m+'-'+d};\nvar items=[],monthOnly=0;\nrows().forEach(function(r){\n  var name=T(r.querySelector('.name'));if(!name)return;\n  var stage=T(r.querySelector('.badgetxt')).replace(/\\s*(Today|D-?\\s*\\d+|D-DAY)\\s*$/i,'').trim();\n  var dt=T(r.querySelector('.date')),m=dt.match(/(\\d{4})\\.(\\d{1,2})\\.(\\d{1,2})(?:\\s*~\\s*(\\d{4})\\.(\\d{1,2})\\.(\\d{1,2}))?/);\n  var p=function(v){return ('0'+v).slice(-2)};\n  if(!m){var mo=dt.match(/(\\d{4})\\.(\\d{1,2})/)||dt.match(/(?:^|\\D)(\\d{2})\\.(\\d{1,2})(?:\\D|$)/);var now=new Date(),ym=mo?((mo[1].length===2?'20'+mo[1]:mo[1])+'-'+p(mo[2])):(now.getFullYear()+'-'+p(now.getMonth()+1));monthOnly++;items.push({name:name,stage:stage,start:'',end:'',month:ym,dateText:dt});return}\n  items.push({name:name,stage:stage,start:iso(m[1],p(m[2]),p(m[3])),end:m[4]?iso(m[4],p(m[5]),p(m[6])):''});\n});\nvar sw=document.getElementById('switchType3');\nvar out={source:'kb',extractedAt:new Date().toISOString(),total:total,loaded:rows().length,rentIncluded:sw?!!sw.checked:null,items:items};\nvar json=JSON.stringify(out);\nvar loaded=rows().length;var msg=items.length+'건 복사'+(total&&loaded<total?' (전체 '+total+'건 중 일부만 불러옴. 다시 실행해 보기)':'')+(monthOnly?' (날짜 미정 '+monthOnly+'건 포함)':'')+'. 대시보드의 [데이터 가져오기]에 붙여넣기.';\nvar fb=function(){var ta=document.createElement('textarea');ta.value=json;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}ta.remove();if(ok)alert(msg);else prompt('자동 복사 실패. 아래 내용을 전체 복사(Ctrl+A, Ctrl+C)하기.',json)};\nif(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).then(function(){alert(msg)},fb)}else fb();\n})();";
    const APP_CAL_R114_EXTRACTOR="(async function(){\nvar T=function(e){return e?(e.textContent||'').replace(/\\s+/g,' ').trim():''};\nvar P=function(n){return ('0'+n).slice(-2)};\nvar sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};\nvar LK=function(s){return String(s||'').toLowerCase().replace(/\\([^)]*\\)|\\[[^\\]]*\\]/g,'').replace(/[^0-9a-z가-힣]/g,'')};\nvar all=function(root,sel){return [].slice.call(root.querySelectorAll(sel))};\nvar DAY=/(\\d{1,2})월\\s*(\\d{1,2})일(?:\\D*일정\\s*(\\d+)건)?/;\nvar ymOf=function(root){return all(root,'h1,h2,h3,span,p,div').find(function(e){return e.children.length===0&&/^\\d{4}년\\s*\\d{1,2}월$/.test(T(e))})};\nvar find=function(){var s=document.querySelector('section[aria-label=\"분양 캘린더\"]');if(s&&ymOf(s))return s;var y=ymOf(document);return y?y.closest('section'):null};\n/* 1) 지도 화면이면 달력 열기 */\nvar cal=find();\nif(!cal){var go=all(document,'button').find(function(b){return /분양달력/.test((b.getAttribute('aria-label')||'')+T(b))});if(go){go.click();for(var w=0;w<40&&!(cal=find());w++)await sleep(150);if(cal)await sleep(800)}}\nif(!cal){alert('부동산114 분양달력을 못 찾음. r114.com 첫 화면에서 [분양달력]을 연 뒤 다시 실행하기.');return}\nvar mm=T(ymOf(cal)).match(/(\\d{4})년\\s*(\\d{1,2})월/),Y=+mm[1],M=+mm[2],YM=Y+'-'+P(M);\nvar items=[],seen={},total=0,loaded=0,short=[];\nvar read=function(root){var out=[];all(root,'[title^=\"[\"],[aria-label^=\"[\"]').forEach(function(e){var m=String(e.getAttribute('title')||e.getAttribute('aria-label')||'').replace(/\\s+/g,' ').trim().match(/^\\[([^\\]]+)\\]\\s*(.+)$/);if(m)out.push({stage:m[1].trim(),name:m[2].trim()})});return out};\n/* 2) 날짜 칸마다 읽고, '+N건'으로 접힌 일정은 열어서 읽기 */\nvar days=all(cal,'button[aria-label]').map(function(b){var m=b.getAttribute('aria-label').match(DAY);return m&&+m[1]===M?{d:+m[2],n:+(m[3]||0),cell:b.parentElement}:null}).filter(Boolean);\nfor(var i=0;i<days.length;i++){\n  var D=days[i],got=read(D.cell);\n  var more=all(D.cell,'button').find(function(b){return /^\\+\\d+건(\\s*더보기)?$/.test(T(b))});\n  if(more){\n    more.click();\n    for(var t=0;t<25;t++){await sleep(100);var pop=document.getElementById(more.getAttribute('aria-controls')||'');if(pop){var g=read(pop);if(g.length>got.length)got=g;if(got.length>=D.n)break}}\n    if(more.getAttribute('aria-expanded')==='true')more.click();\n    await sleep(120);\n  }\n  total+=Math.max(D.n,got.length);loaded+=got.length;if(got.length<D.n)short.push(D.d+'일 '+got.length+'/'+D.n);\n  got.forEach(function(x){var s=YM+'-'+P(D.d),k=s+'|'+x.stage+'|'+x.name;if(seen[k])return;seen[k]=1;items.push({name:x.name,stage:x.stage,start:s,end:'',from:'calendar'})});\n}\nif(!items.length){alert('분양달력에서 일정을 못 읽음. 일정 단계(모집공고 · 청약접수 등)가 켜져 있는지 확인하기. 계속되면 사이트 구조가 다시 바뀐 것.');return}\nvar off=all(cal,'button[aria-pressed=\"false\"]').map(function(b){return (b.getAttribute('aria-label')||T(b)).match(/^(모집공고|청약접수|당첨발표|계약)/)}).filter(Boolean).map(function(m){return m[1]});\n/* 3) 단지 목록에 보이는 주소와 링크로 보완 */\nvar addrs={},urls={};\nall(document,'script[type=\"application/ld+json\"]').forEach(function(s){try{var o=JSON.parse(s.textContent);[].concat(o['@graph']||o).forEach(function(ev){if(ev&&ev['@type']==='Event'&&/\\/prop\\//.test(ev.url||''))urls[LK(String(ev.name||'').replace(/\\s*청약$/,''))]=ev.url})}catch(e){}});\nall(document,'li').forEach(function(c){var ls=all(c,'*').filter(function(e){return e.children.length===0&&T(e)}).map(T);var i=ls.findIndex(function(t){return t.length<40&&/^(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|전남광주|경북|경남|제주)\\S*\\s+\\S+(시|군|구|동|읍|면|리)(\\s|$)/.test(t)});if(i>0)addrs[LK(ls[i-1])]=ls[i]});\nitems.forEach(function(x){var k=LK(x.name);if(addrs[k])x.addr=addrs[k];if(urls[k])x.url=urls[k]});\nvar out={source:'r114',extractedAt:new Date().toISOString(),ym:YM,total:total,loaded:loaded,items:items};\nvar json=JSON.stringify(out),msg=Y+'년 '+M+'월 일정 '+items.length+'건 복사'+(short.length?' · 달력 '+total+'건 중 '+(total-loaded)+'건을 못 읽음 ('+short.join(', ')+')':' · 달력 건수와 일치')+(off.length?' · 꺼진 단계 제외: '+off.join(', '):'')+'. 대시보드의 [데이터 가져오기]에 붙여넣기.';\nvar fb=function(){var ta=document.createElement('textarea');ta.value=json;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}ta.remove();if(ok)alert(msg);else prompt('자동 복사 실패. 아래 내용을 전체 복사(Ctrl+A, Ctrl+C)하기.',json)};\nif(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).then(function(){alert(msg)},fb)}else fb();\n})();";
    function appCalCopyR114Extractor(){const done=()=>showToast('부동산114 추출 코드 복사. 부동산114 분양 화면에서 F12 → Console에 붙여넣고 Enter를 누르기.');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(APP_CAL_R114_EXTRACTOR).then(done,()=>{appCalFallbackCopy(APP_CAL_R114_EXTRACTOR);done()})}else{appCalFallbackCopy(APP_CAL_R114_EXTRACTOR);done()}}
    async function appCalDeleteR114(){if(!(appCalR114.items||[]).length)return;if(!await uiDeleteCard(`부동산114 일정 ${appCalR114.items.length}건`,'확인 체크 기록은 유지됨',{title:'가져온 데이터 삭제'}))return;appCalR114={items:[]};appCalSaveR114();if(!appCalMonthKeys().includes(appCalCurrentYM))appCalCurrentYM=appCalDefaultYM();appCalRender();appCalUpdateKBStatus();showToast('부동산114 데이터 삭제.')}
    
    async function appCalDeleteKB(){if(!(appCalKB.items||[]).length)return;if(!await uiDeleteCard(`KB부동산 일정 ${appCalKB.items.length}건`,'확인 체크 기록은 유지됨',{title:'가져온 데이터 삭제'}))return;appCalKB={items:[]};appCalSaveKB();if(!appCalMonthKeys().includes(appCalCurrentYM))appCalCurrentYM=appCalDefaultYM();appCalRender();appCalUpdateKBStatus();showToast('KB부동산 데이터 삭제.')}
    function appCalUpdateKBStatus(){const el=document.getElementById('appCalKBStatus'),del=document.getElementById('appCalKBDelete');const n=(appCalKB.items||[]).length;if(el)el.textContent=n?`저장된 KB 일정 ${n}건`+(appCalKB.savedAt?` · ${appCalKB.savedAt.slice(0,10).replace(/-/g,'.')} 가져옴`:''):'아직 가져온 KB 데이터 없음.';if(del)del.classList.toggle('hidden',!n);const rs=document.getElementById('appCalR114Status'),rd=document.getElementById('appCalR114Delete');const rn=(appCalR114.items||[]).length;if(rs){const ms=[...new Set((appCalR114.items||[]).map(x=>String(x.start).slice(0,7)))].sort().map(v=>Number(v.slice(5))+'월');rs.textContent=rn?`저장된 부동산114 일정 ${rn}건`+(ms.length?` (${ms.join('·')})`:''):'아직 가져온 부동산114 데이터 없음.'}if(rd)rd.classList.toggle('hidden',!rn)}
    function appCalCopyKBExtractor(){const done=()=>showToast('KB 추출 코드 복사. KB 주택공급 화면에서 F12 → Console에 붙여넣고 Enter를 누르기.');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(APP_CAL_KB_EXTRACTOR).then(done,()=>{appCalFallbackCopy(APP_CAL_KB_EXTRACTOR);done()})}else{appCalFallbackCopy(APP_CAL_KB_EXTRACTOR);done()}}
    const APP_CAL_LAST_IMPORT_KEY='cheongyak_calendar_last_import_src';
    function appCalAfterImport(src){try{storeSet(APP_CAL_LAST_IMPORT_KEY,src)}catch(e){}appCalSrcFilter=src;try{storeSet(APP_CAL_SRC_FILTER_KEY,src)}catch(e){}}
    function appCalImportTab(t){if(!['applyhome','kb','r114'].includes(t))t='applyhome';const md=document.getElementById('appCalImportModal');md.dataset.src=t;md.querySelectorAll('.appcal-src-tab').forEach(b=>b.classList.toggle('active',b.dataset.src===t));appCalImportSync()}
    // '가져올 월' · 교체 안내 · '이 달 데이터 삭제'는 청약홈 데이터에만 해당 → KB · 114 탭에서는 숨김 (청약홈 데이터를 붙여넣은 상태면 월과 안내는 표시)
    function appCalImportSync(){const md=document.getElementById('appCalImportModal'),ext=md.dataset.src!=='applyhome',p=appCalImportParsed;md.classList.toggle('is-ext',ext);md.classList.toggle('is-month-off',ext&&!(p&&p.items&&p.items.length))}
    const APP_CAL_EXTRACTOR="(function(){\nvar T=function(e){return (e.textContent||'').replace(/\\s+/g,' ').trim()};\nvar els=[].slice.call(document.querySelectorAll('[class*=\"cal_lb\"]'));\nif(!els.length){alert('일정을 못 찾음. 청약캘린더가 화면에 표시된 상태에서 다시 실행하기.');return}\nvar all=els.length;els=els.filter(function(e){return e.getClientRects().length>0});var off=all-els.length;\nif(!els.length){alert('화면에 보이는 일정 없음. 청약홈에서 공급유형 · 지역 필터를 켠 뒤 다시 실행하기.');return}\nvar items=[],seen={};\nels.forEach(function(el){\n  var cell=el.closest('td')||el.parentElement;if(!cell)return;\n  var day=0,w=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT),n;\n  while((n=w.nextNode())){if(n.parentElement&&n.parentElement.closest('[class*=\"cal_lb\"]'))continue;var m=n.textContent.trim().match(/^(\\d{1,2})$/);if(m){day=+m[1];break}}\n  var t=(el.getAttribute('title')||'').replace(/\\s+/g,' ').trim(),x=T(el),name=t.length>x.length?t:x;\n  if(!day||!name)return;var k=day+'|'+name;if(seen[k])return;seen[k]=1;\n  items.push({day:day,name:name,class:String(el.className||'')});\n});\nvar y='',mo='';\n[].slice.call(document.querySelectorAll('select')).some(function(s){if(/^20\\d\\d$/.test(s.value)){y=s.value;return true}});\n[].slice.call(document.querySelectorAll('li,a,button')).some(function(e){var tx=T(e).replace(/\\s/g,'');if(!/^(1[0-2]|[1-9])월$/.test(tx))return false;var c=(e.className||'')+' '+((e.parentElement&&e.parentElement.className)||'');if(/(^|\\s|_|-)(on|active|selected|select|current|cur)(\\s|$|_|-)/i.test(c)||e.getAttribute('aria-selected')==='true'||e.getAttribute('aria-current')||/선택/.test(e.getAttribute('title')||'')){mo=tx.replace('월','');return true}return false});\nvar out={source:'applyhome',ym:(y&&mo)?(y+'-'+('0'+mo).slice(-2)):'',filtered:off,items:items};\nvar json=JSON.stringify(out),msg=items.length+'건 복사'+(out.ym?' ('+out.ym+')':'')+(off?' · 필터로 숨긴 '+off+'건 제외':'')+'. 대시보드의 [데이터 가져오기]에 붙여넣기.';\nvar fallback=function(){var ta=document.createElement('textarea');ta.value=json;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}ta.remove();if(ok)alert(msg);else prompt('자동 복사 실패. 아래 내용을 전체 복사(Ctrl+A, Ctrl+C)하기.',json)};\nif(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(json).then(function(){alert(msg)},fallback)}else fallback();\n})();";
    function appCalDetectYM(raw){const t=String(raw||'').trim();if(!t.startsWith('{'))return '';try{const o=JSON.parse(t);return o&&/^\d{4}-\d{2}$/.test(o.ym||'')?o.ym:''}catch(e){return ''}}
    function appCalCopyExtractor(){const done=()=>showToast('추출 코드 복사. 청약홈 화면에서 F12 → Console에 붙여넣고 Enter를 누르기.');if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(APP_CAL_EXTRACTOR).then(done,()=>{appCalFallbackCopy(APP_CAL_EXTRACTOR);done()})}else{appCalFallbackCopy(APP_CAL_EXTRACTOR);done()}}
    function appCalFallbackCopy(t){const ta=document.createElement('textarea');ta.value=t;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(e){}ta.remove()}
    function appCalInitBookmarklet(){const a=document.getElementById('appCalBookmarklet');if(a)a.setAttribute('href','javascript:'+encodeURIComponent(APP_CAL_EXTRACTOR));const k=document.getElementById('appCalKBBookmarklet');if(k)k.setAttribute('href','javascript:'+encodeURIComponent(APP_CAL_KB_EXTRACTOR));const r1=document.getElementById('appCalR114Bookmarklet');if(r1)r1.setAttribute('href','javascript:'+encodeURIComponent(APP_CAL_R114_EXTRACTOR));appCalUpdateKBStatus()}
    
    function appCalNextYM(){const keys=Object.keys(appCalApplyhomeMonths()).sort();const last=keys[keys.length-1]||appCalTodayYM();let [y,m]=last.split('-').map(Number);m++;if(m>12){m=1;y++}return `${y}-${String(m).padStart(2,'0')}`}
    function appCalOpenImport(){const md=document.getElementById('appCalImportModal');if(!md)return;appCalInitBookmarklet();appCalImportTab(appCalSrcFilter!=='all'?appCalSrcFilter:(localStorage.getItem(APP_CAL_LAST_IMPORT_KEY)||'applyhome'));document.getElementById('appCalImportModal').classList.remove('is-kb');document.getElementById('appCalImportMonth').dataset.autoFrom='';document.getElementById('appCalImportMonth').value=appCalNextYM();document.getElementById('appCalImportInput').value='';appCalImportPreview();md.classList.remove('hidden');md.setAttribute('aria-hidden','false');setTimeout(()=>document.getElementById('appCalImportInput').focus(),30)}
    function appCalCloseImport(){const md=document.getElementById('appCalImportModal');if(!md)return;md.classList.add('hidden');md.setAttribute('aria-hidden','true')}
    function appCalImportPreview(){appCalImportPreviewRun();appCalImportSync()}
    function appCalImportPreviewRun(){const monthEl=document.getElementById('appCalImportMonth'),raw=document.getElementById('appCalImportInput').value;const kb=appCalParseKB(raw);const panel=document.getElementById('appCalImportModal');panel.classList.toggle('is-kb',!!kb);if(kb&&panel.dataset.src!==kb.source)appCalImportTab(kb.source);if(kb){appCalImportParsed={kb};const info=document.getElementById('appCalImportInfo'),btn=document.getElementById('appCalImportSave');document.getElementById('appCalImportNote').classList.add('hidden');document.getElementById('appCalImportAuto').classList.add('hidden');document.getElementById('appCalImportDelete').classList.add('hidden');const src=kb.source,cat=APP_CAL_EXT[src];const reg=appCalRegistryFromApplyhome(appCalApplyhomeMonths());let exLabel='청약홈에';if(src==='r114'){appCalExtMonthsReg('kb',appCalKBSlim(appCalKB.items),reg);exLabel='청약홈·KB에'}const rawList=src==='kb'?appCalKBSlim(kb.items):kb.items.filter(x=>x&&x.name&&x.start);const undatedN=rawList.filter(x=>!x.start).length;const list=src==='r114'?appCalR114Clean(rawList):rawList;const cancelN=src==='r114'?(list.cancelled||0):0;const dupLk=new Set(),newLk=new Set(),byAddr=new Set();list.forEach(x=>{const lk=appCalLooseKey(x.name);if(dupLk.has(lk)||newLk.has(lk))return;const c=appCalMakeEntry(x.name,x.addr);const m=appCalFindMatch(reg.list,c);if(m){dupLk.add(lk);if(m.lk!==c.lk)byAddr.add(lk)}else newLk.add(lk)});const dupN=dupLk.size,restN=newLk.size;const rest=list.filter(x=>newLk.has(appCalLooseKey(x.name)));const apply=rest.filter(x=>appCalKBIsApply(x.stage));const other=rest.length-apply.length;const shown=appCalKBAllStages?rest.length:apply.length;let msg=`${cat}${kb.ym?' '+kb.ym.replace('-','.'):''} · 일정 ${list.length}건 · ${exLabel} 이미 있는 단지 ${dupN}곳 제외`+(byAddr.size?`(이름이 달라도 같은 단지로 묶은 ${byAddr.size}곳 포함)`:'')+` → 새 단지 ${restN}곳, 캘린더에 ${shown}건 추가`;if(cancelN)msg+=` · 조합원 취소분 ${cancelN}건 제외`;if(undatedN)msg+=` · 날짜 미정 ${undatedN}건은 해당 월 '날짜 미정' 줄에 표시`;if(kb.total&&(kb.loaded||list.length)<kb.total)msg+=` · 전체 ${kb.total}건 중 일부만 추출됨`;if(src==='r114'&&!kb.total)msg+=' · 예전 추출 단추라 일정 대부분이 빠짐. 저장하지 말고 114 일정 추출을 즐겨찾기 막대에 다시 끌어다 놓기';if(kb.rentIncluded===false)msg+=' · 임대 포함이 꺼진 상태로 추출됨';info.className='appcal-import-info '+(list.length?'is-ok':'is-error');info.textContent=list.length?msg:`${cat} 데이터에 일정 없음.`;btn.disabled=!list.length;return}const detected=appCalDetectYM(raw);const autoNote=document.getElementById('appCalImportAuto');if(detected&&monthEl.value!==detected&&monthEl.dataset.autoFrom!==raw.length+':'+detected){monthEl.value=detected;monthEl.dataset.autoFrom=raw.length+':'+detected}if(autoNote){autoNote.textContent=detected?'붙여넣은 데이터에서 월 자동 인식.':'';autoNote.classList.toggle('hidden',!detected)}const ym=monthEl.value;const info=document.getElementById('appCalImportInfo'),btn=document.getElementById('appCalImportSave'),del=document.getElementById('appCalImportDelete'),note=document.getElementById('appCalImportNote');const valid=/^\d{4}-\d{2}$/.test(ym);del.classList.toggle('hidden',!(valid&&appCalImportedMonths[ym]));const exists=valid&&appCalMonthKeys().includes(ym);note.textContent=exists?(appCalImportedMonths[ym]?'이 달에는 가져온 데이터가 있음. 저장하면 새 데이터로 교체됨.':'이 달에는 기본 데이터가 있음. 저장하면 새 데이터로 교체됨.'):'';note.classList.toggle('hidden',!exists);if(!valid||!raw.trim()){appCalImportParsed=null;info.className='appcal-import-info';info.textContent=valid?'붙여넣으면 인식 결과가 여기에 표시됨.':'가져올 월을 선택하기.';btn.disabled=true;return}const r=appCalParseInput(raw,ym);appCalImportParsed={ym,...r};if(!r.items.length){info.className='appcal-import-info is-error';info.textContent='인식된 일정 없음. 날짜와 단지명이 함께 들어 있는지 확인하기.';btn.disabled=true;return}const names=new Set(r.items.map(x=>appCalNormalizeName(x.name))).size,days=new Set(r.items.map(x=>x.day)).size;const checked=[...new Set(r.items.map(x=>appCalNormalizeName(x.name)))].filter(k=>applicationCalendarChecked.has(k)).length;let msg=`${r.fmt} 형식 · ${r.items.length}건 · 단지 ${names}곳 · ${days}일`;const off=raw.match(/"filtered":(\d+)/);if(off&&+off[1])msg+=` · 청약홈 필터로 숨긴 ${off[1]}건 제외`;if(!off&&/^\{"source":"applyhome"/.test(raw.trim()))msg+=' · 예전 추출 단추라 필터가 반영되지 않음. 청약일정 추출을 즐겨찾기 막대에 다시 끌어다 놓기';if(checked)msg+=` · 이미 확인한 단지 ${checked}곳`;if(r.weekend)msg+=` · 주말 ${r.weekend}건 제외`;if(r.skipped)msg+=` · 날짜를 알 수 없는 ${r.skipped}건 제외`;info.className='appcal-import-info is-ok';info.textContent=msg;btn.disabled=false}
    function appCalImportSave(){const r=appCalImportParsed;if(r&&r.kb){const src=r.kb.source,rawItems=src==='kb'?appCalKBSlim(r.kb.items):r.kb.items.filter(x=>x&&x.name&&x.start),items=src==='r114'?appCalR114Clean(rawItems):rawItems;if(src==='r114'){const ym=r.kb.ym||'';const keep=(appCalR114.items||[]).filter(x=>ym?!(String(x.start).slice(0,7)===ym):false);appCalR114={savedAt:new Date().toISOString(),items:[...keep,...items]};if(!appCalSaveR114())return;if(ym&&appCalMonthKeys().includes(ym))appCalCurrentYM=ym}else{const min=items.filter(x=>x.start).reduce((a,x)=>a&&a<x.start?a:x.start,'')||'9999';const keep=(appCalKB.items||[]).filter(x=>x.start&&x.start<min);appCalKB={savedAt:new Date().toISOString(),items:appCalKBSlim([...keep,...items])};if(!appCalSaveKB())return}appCalAfterImport(src);appCalCloseImport();appCalRender();showToast(`${APP_CAL_EXT[src]} 일정 ${items.length}건 가져옴.`);return}if(!r||!r.items.length)return;appCalImportedMonths[r.ym]=r.items;if(!appCalSaveImported())return;appCalCurrentYM=r.ym;appCalAfterImport('applyhome');appCalCloseImport();appCalRender();const [y,m]=r.ym.split('-');showToast(`${y}년 ${Number(m)}월 일정 ${r.items.length}건 가져옴.`)}
    async function appCalImportDelete(){const ym=document.getElementById('appCalImportMonth').value;if(!appCalImportedMonths[ym])return;const [y,m]=ym.split('-');if(!await uiDeleteCard(`${y}년 ${Number(m)}월 데이터`,'확인 체크 기록은 유지됨',{title:'이 달 데이터 삭제'}))return;delete appCalImportedMonths[ym];appCalSaveImported();if(!appCalMonthKeys().includes(appCalCurrentYM))appCalCurrentYM=appCalDefaultYM();appCalCloseImport();appCalRender();showToast(`${y}년 ${Number(m)}월 데이터 삭제.`)}
    function appCalRender(){const grid=document.getElementById('appCalGrid');if(!grid)return;grid.innerHTML='';const byDay={};appCalMonthItems(appCalCurrentYM).forEach(x=>(byDay[x.day]??=[]).push(x));const {y:calY,m:calM}=appCalYM();const calDim=new Date(calY,calM+1,0).getDate();let calFirst=1;while([0,6].includes(new Date(calY,calM,calFirst).getDay()))calFirst++;const calBlanks=new Date(calY,calM,calFirst).getDay()-1;appCalUpdateNav();for(let bi=0;bi<calBlanks;bi++){const empty=document.createElement('div');empty.className='appcal-cell';empty.style.background='#f8fafc';grid.appendChild(empty)}for(let d=1;d<=calDim;d++){const dt=new Date(calY,calM,d),dow=dt.getDay();if(dow===0||dow===6)continue;const cell=document.createElement('div');cell.className='appcal-cell'+(appCalIsToday(d)?' today':'');const day=document.createElement('div');day.className='appcal-day';day.textContent=d;cell.appendChild(day);const arr=byDay[d]||[];const visible=arr.filter(x=>(!(applicationCalendarHideChecked&&applicationCalendarChecked.has(appCalKey(x))))).filter(appCalSrcPass).sort((a,b)=>(appCalSrcRank(a)-appCalSrcRank(b))||(applicationCalendarChecked.has(appCalKey(a))-applicationCalendarChecked.has(appCalKey(b))));const ahCount=visible.filter(v=>!v.src).length;if(visible.length){const box=document.createElement('div');box.className='appcal-item-container';const max=7,over=ahCount>max,isExpanded=applicationCalendarExpandedDays.has(`${appCalCurrentYM}-${d}`);visible.forEach((x,i)=>{const b=document.createElement('button');b.type='button';const k=appCalKey(x);const isMoved=applicationCalendarMoved.has(k);b.className='appcal-item'+(applicationCalendarChecked.has(k)?' checked':'')+(isMoved?' moved':'');b.dataset.key=k;if(over&&i>=max&&!x.src&&!isExpanded)b.style.display='none';if(i>0&&(visible[i-1].src||'')!==(x.src||''))b.classList.add('src-first');const [bc,bt]=appCalBadge(x.class);b.innerHTML=`<span class="appcal-copy-zone" role="button" tabindex="0"><span class="appcal-badge ${bc}" title="${bt}" aria-label="${bt}">${bt}</span><span class="appcal-item-name">${appCalEscape(x.name)}</span>${x.src?appCalSourceTag(appCalSourceCat(x)):''}</span><span class="appcal-check-btn" role="button" tabindex="0" aria-label="체크" aria-pressed="${applicationCalendarChecked.has(k)}">${applicationCalendarChecked.has(k)?'<svg class="ph-ico ph-check" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z"/></svg>':''}</span>`;const nameEl=b.querySelector('.appcal-item-name');const setOverflowTitle=()=>{if(x.meta)b.title=x.meta;else if(nameEl&&nameEl.scrollWidth>nameEl.clientWidth)b.title=x.name;else b.removeAttribute('title')};b.addEventListener('mouseenter',setOverflowTitle);b.addEventListener('mouseleave',()=>b.removeAttribute('title'));b.onclick=e=>{e.stopPropagation();appCalCopyName(x)};b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();appCalCopyName(x)}};const checkBtn=b.querySelector('.appcal-check-btn');checkBtn.onclick=e=>{e.stopPropagation();appCalToggle(x)};checkBtn.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();appCalToggle(x)}};b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();appCalOpenContextMenu(x,e.clientX,e.clientY)};box.appendChild(b)});cell.appendChild(box);if(over&&!isExpanded){const kbFirst=box.querySelector('.src-first');const more=document.createElement('button');more.type='button';more.className='appcal-more';more.textContent=`+${ahCount-max}개 더보기`;more.onclick=e=>{e.stopPropagation();applicationCalendarExpandedDays.add(`${appCalCurrentYM}-${d}`);appCalSaveExpanded();box.querySelectorAll('.appcal-item').forEach((el,i)=>{if(i>=max)el.style.display='flex'});more.remove()};if(kbFirst)box.insertBefore(more,kbFirst);else cell.appendChild(more)}}grid.appendChild(cell)}appCalRenderChecked()}
    function appCalSetSameHighlight(k){document.querySelectorAll('#appCalGrid .appcal-item.same-hl').forEach(el=>el.classList.remove('same-hl'));if(!k)return;document.querySelectorAll('#appCalGrid .appcal-item').forEach(el=>{if(el.dataset.key===k)el.classList.add('same-hl')})}
    let appCalHoverKey=null;document.addEventListener('mouseover',e=>{const it=e.target instanceof Element?e.target.closest('#appCalGrid .appcal-item'):null;const k=it?it.dataset.key:null;if(k===appCalHoverKey&&(!k||document.querySelector('#appCalGrid .appcal-item.same-hl')))return;appCalHoverKey=k;appCalSetSameHighlight(k)});
    function appCalListSame(a,b){if(a.core&&a.core===b.core)return true;return !!(a.lk&&a.lk===b.lk&&a.dg===b.dg)}
    function appCalRenderChecked(){const list=document.getElementById('appCalCheckedList'),count=document.getElementById('appCalCheckedCount');if(!list||!count)return;const groups=new Map();appCalAllItems().forEach(x=>{const k=appCalKey(x);if(!applicationCalendarChecked.has(k))return;const g=groups.get(k);if(!g||x.day>=g.day)groups.set(k,{name:x.name,cls:x.class,day:x.day,src:x.src,addr:x.addr||'',keys:[k]})});const merged=[];[...groups.values()].sort((a,b)=>(!a.src?0:1)-(!b.src?0:1)).forEach(g=>{const e=appCalMakeEntry(g.name,g.addr);const m=merged.find(o=>appCalListSame(o.e,e));if(m){m.item.keys.push(...g.keys);return}merged.push({e,item:g})});const items=merged.map(o=>o.item).sort((a,b)=>a.name.localeCompare(b.name,'ko'));count.innerHTML=`<strong>${items.length}</strong>`;if(!items.length){list.innerHTML='<div class="appcal-empty">확인 완료된 항목 없음.</div>';return}list.innerHTML='';items.forEach(item=>{const [bc,bt]=appCalBadge(item.cls);const row=document.createElement('div');row.className='appcal-checked-row';row.innerHTML=`<span class="appcal-dot ${bc}" aria-label="${bt}"></span><span class="appcal-name">${appCalEscape(item.name)}</span>${item.src?appCalSourceTag(APP_CAL_EXT[item.src]):''}<button type="button" class="appcal-uncheck-btn" aria-label="확인 해제"><svg class="ph-ico ph-x ph-sm" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z"/></svg></button>`;const nameEl=row.querySelector('.appcal-name');row.addEventListener('mouseenter',()=>{if(nameEl.scrollWidth>nameEl.clientWidth)row.title=item.name;else row.removeAttribute('title')});row.querySelector('.appcal-uncheck-btn').onclick=e=>{e.stopPropagation();item.keys.forEach(k=>{applicationCalendarChecked.delete(k)});appCalSave();appCalRender()};list.appendChild(row)})}
    function appCalOpenContextMenu(x,clientX,clientY){const menu=document.getElementById('appCalContextMenu');if(!menu)return;applicationCalendarContextItem=x;const [bc,bt]=appCalBadge(x.class);const badge=document.getElementById('appCalCtxBadge');if(badge){badge.className='appcal-ctx-badge '+bc;badge.textContent=bt;badge.title=bt}const nm=document.getElementById('appCalCtxName');if(nm){nm.textContent=x.name;nm.title=x.name}const cat=appCalSourceCat(x);const src=document.getElementById('appCalCtxSrc');if(src)src.innerHTML=appCalSourceTag(cat,true);const lb=menu.querySelector('.appcal-ctx-label');const ex=appCalFindDashboardTask(x.name,x.addr);if(lb)lb.textContent=ex?`${ex.category||'청약홈'} 목록에서 보기`:`${cat} 목록에 추가`;const st=document.getElementById('appCalCtxState');if(st)st.textContent=ex?'추가됨':'';menu.classList.remove('hidden','is-open');menu.style.left='0px';menu.style.top='0px';const w=menu.offsetWidth,h=menu.offsetHeight,m=8;menu.style.left=Math.max(m,Math.min(clientX,window.innerWidth-w-m))+'px';menu.style.top=Math.max(m,Math.min(clientY,window.innerHeight-h-m))+'px';void menu.offsetWidth;menu.classList.add('is-open');menu.setAttribute('aria-hidden','false');document.getElementById('appCalMoveDashboardBtn')?.focus({preventScroll:true});}
    function appCalCloseContextMenu(){const menu=document.getElementById('appCalContextMenu');if(!menu)return;menu.classList.add('hidden');menu.classList.remove('is-open');menu.setAttribute('aria-hidden','true');applicationCalendarContextItem=null;}
    function appCalMoveToDashboard(){const x=applicationCalendarContextItem;if(!x){appCalCloseContextMenu();return;}const name=String(x.name||'').replace(/\s+/g,'');if(!name){appCalCloseContextMenu();return;}const aptTab=tabsData.find(t=>t.id==='tab_apt')||tabsData.find(t=>t.type==='apartment');if(!aptTab){showToast('아파트 대시보드 탭을 찾을 수 없음.');appCalCloseContextMenu();return;}const k=appCalNormalizeName(name);const exT=appCalFindDashboardTask(name,x.addr);const exists=!!exT;if(!exists){aptTab.tasks=aptTab.tasks||[];aptTab.tasks.push({id:`item_${Date.now()}_${Math.random().toString(36).substr(2,4)}`,category:appCalSourceCat(x),lCode:'',houseNm:name,schedule:'',address:x.addr||'',coordinate:'',hasNoMap:false,customUrl:x.url||'',isDone:false});saveTabs();}/* 새로 추가할 때는 캘린더에 그대로 두고 알림만, 이미 있는 단지의 '목록에서 보기'만 대시보드로 이동 */if(exists)activeTabId=aptTab.id;applicationCalendarChecked.add(k);applicationCalendarMoved.add(k);appCalSave();renderTabBar();renderList();if(exists&&applicationCalendarVisible)toggleApplicationCalendar();else appCalRender();{const cat=appCalSourceCat(x),ex=exT;showToast(exists?(appCalNormalizeName(ex.houseNm)===k?`'${name}'은 이미 ${ex.category||cat} 카테고리에 있음.`:`같은 단지가 '${ex.houseNm}'(으)로 이미 ${ex.category||cat} 카테고리에 있음.`):`'${name}'을 ${cat} 카테고리에 추가.`)}appCalCloseContextMenu();}
    async function appCalCopyName(x){const name=String(x?.name||'').replace(/\s+/g,'');if(!name)return;try{await navigator.clipboard.writeText(name);showToast(`'${name}' 복사됨`)}catch(e){const ta=document.createElement('textarea');ta.value=name;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();try{document.execCommand('copy');showToast(`'${name}' 복사됨`)}finally{ta.remove()}}}
    function appCalToggle(x){const k=appCalKey(x);if(applicationCalendarChecked.has(k))applicationCalendarChecked.delete(k);else applicationCalendarChecked.add(k);appCalSave();appCalRender()}
    function toggleApplicationCalendar(){applicationCalendarVisible=!applicationCalendarVisible;const view=document.getElementById('applicationCalendarView'),dash=document.querySelector('#mainDashboardContainer > .grid'),btn=document.getElementById('calendarViewToggle');if(view)view.classList.toggle('hidden',!applicationCalendarVisible);if(dash)dash.classList.toggle('hidden',applicationCalendarVisible);if(btn){btn.querySelector('span').textContent=applicationCalendarVisible?'대시보드':'청약 캘린더';btn.classList.toggle('text-blue-600',applicationCalendarVisible)}if(applicationCalendarVisible)appCalRender()}
    // 화면 전환 애니메이션: 나가는 화면은 옆으로 밀려 사라지고, 들어오는 화면은 반대편에서 미끄러져 들어옴
    // dir: 1 = 오른쪽에서 들어옴(→), -1 = 왼쪽에서 들어옴(←). 생략하면 캘린더는 오른쪽, 대시보드는 왼쪽에서
    let appViewAnimating = false, appViewPending = null;
    function switchAppView(dir) {
      if (appViewAnimating) { appViewPending = dir || 0; return; }   // 전환 중 다시 누르면 끝난 뒤 이어서 전환
      const view = document.getElementById('applicationCalendarView'), dash = document.querySelector('#mainDashboardContainer > .grid');
      const out = applicationCalendarVisible ? view : dash;
      if (!out || !out.animate) { toggleApplicationCalendar(); return; }
      const d = dir || (applicationCalendarVisible ? -1 : 1), dist = 56, root = document.documentElement, ox = root.style.overflowX;
      appViewAnimating = true; root.style.overflowX = 'hidden';
      const a = out.animate([{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${-d * dist}px)` }], { duration: 140, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      a.onfinish = () => {
        toggleApplicationCalendar(); a.cancel();
        const inn = applicationCalendarVisible ? view : dash;
        const b = inn.animate([{ opacity: 0, transform: `translateX(${d * dist}px)` }, { opacity: 1, transform: 'translateX(0)' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
        b.onfinish = b.oncancel = () => { appViewAnimating = false; root.style.overflowX = ox; if (appViewPending !== null) { const pd = appViewPending; appViewPending = null; switchAppView(pd); } };
      };
    }
    // 키보드 ← / → 로 청약 캘린더와 대시보드 화면 전환
    document.addEventListener('keydown',function(event){
      if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
      if(event.ctrlKey||event.altKey||event.shiftKey||event.metaKey)return;
      const target=event.target;
      if(target && (target.tagName==='INPUT'||target.tagName==='TEXTAREA'||target.tagName==='SELECT'||target.isContentEditable))return;
      // 실제 모달 오버레이가 열려 있을 때만 단축키를 잠시 막음.
      // 하단의 고정 버튼(.fixed)이나 토스트까지 모달로 판단하지 않도록 함.
      const openModal=[...document.querySelectorAll('.fixed.inset-0')].some(el=>!el.classList.contains('hidden'));
      if(openModal)return;
      // 우클릭 메뉴·확인 창·더보기 메뉴가 떠 있으면 화면 전환하지 않음
      if(document.querySelector('.inl-confirm')||document.querySelector('.row-ctx:not([hidden])')||(document.getElementById('appCalContextMenu')&&!document.getElementById('appCalContextMenu').classList.contains('hidden'))||(document.getElementById('tbMoreMenu')&&!document.getElementById('tbMoreMenu').hidden)||(document.getElementById('appCalMoreMenu')&&!document.getElementById('appCalMoreMenu').hidden))return;
      event.preventDefault();
      switchAppView(event.key === 'ArrowRight' ? 1 : -1);
    });
    document.getElementById('appCalHideBtn')?.addEventListener('click',()=>{applicationCalendarHideChecked=!applicationCalendarHideChecked;const b=document.getElementById('appCalHideBtn'),lb=applicationCalendarHideChecked?'완료 보이기':'완료 숨기기';b.classList.toggle('is-on',applicationCalendarHideChecked);b.setAttribute('aria-pressed',applicationCalendarHideChecked?'true':'false');b.setAttribute('aria-label',lb);b.querySelector('.appcal-tip').textContent=lb;appCalRender()});
    // 캘린더 ⋯ 메뉴
    function appCalCloseMore(){const m=document.getElementById('appCalMoreMenu');if(m)m.hidden=true;const b=document.getElementById('appCalMoreBtn');if(b){b.setAttribute('aria-expanded','false');b.classList.remove('is-open')}}
    function appCalToggleMore(e){e.stopPropagation();const m=document.getElementById('appCalMoreMenu');if(!m)return;const open=m.hidden;appCalCloseMore();if(open){m.hidden=false;const b=document.getElementById('appCalMoreBtn');b.setAttribute('aria-expanded','true');b.classList.add('is-open')}}
    document.addEventListener('click',e=>{if(!e.target.closest('#appCalMoreMenu')&&!e.target.closest('#appCalMoreBtn'))appCalCloseMore()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')appCalCloseMore()});
    document.getElementById('appCalClearBtn')?.addEventListener('click',()=>{appCalCloseMore();inlineConfirm(document.getElementById('appCalMoreBtn'),'청약 캘린더의 체크 초기화?',()=>{applicationCalendarChecked.clear();applicationCalendarMoved.clear();appCalSave();appCalRender();showToast('체크 초기화.')},'초기화')});
    document.getElementById('appCalMoveDashboardBtn')?.addEventListener('click',appCalMoveToDashboard);
    // 캘린더 우클릭 → 작업 대기에 추가: 아파트 탭에 없으면 만들고, 있으면 작업 대기로 옮김 (완료 항목도 진행 중 + 대기)
    function appCalMoveToWait(){
      const x=applicationCalendarContextItem;if(!x){appCalCloseContextMenu();return;}
      const name=String(x.name||'').replace(/\s+/g,'');if(!name){appCalCloseContextMenu();return;}
      const aptTab=tabsData.find(t=>t.id==='tab_apt')||tabsData.find(t=>t.type==='apartment');
      if(!aptTab){showToast('아파트 대시보드 탭을 찾을 수 없음.');appCalCloseContextMenu();return;}
      const k=appCalNormalizeName(name),ex=appCalFindDashboardTask(name,x.addr),cat=appCalSourceCat(x);
      let msg;
      if(ex){ if(ex.isWaiting&&!ex.isDone)msg=`'${ex.houseNm}'은 이미 작업 대기에 있음.`; else { ex.isWaiting=true; ex.isDone=false; msg=`'${ex.houseNm}'을 작업 대기로 옮김.`; } }
      else { aptTab.tasks=aptTab.tasks||[]; aptTab.tasks.push({id:`item_${Date.now()}_${Math.random().toString(36).substr(2,4)}`,category:cat,lCode:'',houseNm:name,schedule:'',address:x.addr||'',coordinate:'',hasNoMap:false,customUrl:x.url||'',isWaiting:true,isDone:false}); msg=`'${name}'을 작업 대기에 추가.`; }
      saveTabs();applicationCalendarChecked.add(k);applicationCalendarMoved.add(k);appCalSave();renderTabBar();renderList();
      appCalRender();   // 화면은 캘린더에 그대로 두고 알림만 표시
      showToast(msg);appCalCloseContextMenu();
    }
    document.getElementById('appCalWaitBtn')?.addEventListener('click',appCalMoveToWait);
    { const orig=appCalOpenContextMenu; appCalOpenContextMenu=function(x,cx,cy){ orig(x,cx,cy); const ex=appCalFindDashboardTask(x.name,x.addr),st=document.getElementById('appCalWaitState'); if(st)st.textContent=ex&&ex.isWaiting&&!ex.isDone?'대기 중':''; }; }
    document.getElementById('appCalDeleteBtn')?.addEventListener('click',e=>{e.stopPropagation();const x=applicationCalendarContextItem;if(!x)return;inlineConfirm(e.currentTarget,`'${x.name}' 캘린더에서 삭제?`,()=>appCalDeleteItem(x))});
    document.addEventListener('click',e=>{const menu=document.getElementById('appCalContextMenu');if(menu&&!menu.contains(e.target))appCalCloseContextMenu()});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const im=document.getElementById('appCalImportModal');if(im&&!im.classList.contains('hidden'))appCalCloseImport()}});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const menu=document.getElementById('appCalContextMenu');if(menu&&!menu.classList.contains('hidden'))appCalCloseContextMenu()}});window.addEventListener('scroll',()=>{const menu=document.getElementById('appCalContextMenu');if(menu&&!menu.classList.contains('hidden'))appCalCloseContextMenu()},true);window.addEventListener('resize',()=>appCalCloseContextMenu());
    window.addEventListener('resize',appCalCloseContextMenu);
    document.getElementById('appCalPrev')?.addEventListener('click',()=>appCalGoMonth(-1));
    document.getElementById('appCalNext')?.addEventListener('click',()=>appCalGoMonth(1));


    /* ===== 시트 창: 구글 스프레드시트를 대시보드 위에 떠 있는 창으로 ===== */
    const SHEET_KEY = 'dashboard_sheet_overlay_v1';
    function sheetState() { try { return JSON.parse(localStorage.getItem(SHEET_KEY) || '{}'); } catch (e) { return {}; } }
    function sheetSave(patch) { const s = Object.assign(sheetState(), patch); storeSet(SHEET_KEY, JSON.stringify(s)); return s; }
    // 공유 주소 → 창 안에 넣을 주소 (메뉴·툴바가 있는 전체 편집 화면, 탭(gid) 유지. rm=minimal 을 붙이면 툴바가 사라짐)
    function sheetEmbedUrl(url) {
      const m = String(url || '').match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
      if (!m) return null;
      const gid = (String(url).match(/[#&?]gid=(\d+)/) || [])[1];
      return `https://docs.google.com/spreadsheets/d/${m[1]}/edit${gid ? '?gid=' + gid + '#gid=' + gid : ''}`;
    }
    function sheetToggle() {
      const el = document.getElementById('sheetWin');
      if (el) { sheetClose(); return; }
      sheetBuild();
    }
    function sheetClose() {
      const el = document.getElementById('sheetWin'); if (!el) return;
      const r = el.getBoundingClientRect();
      sheetSave({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: el.classList.contains('is-min') ? (sheetState().h || 520) : Math.round(r.height), open: false });
      el.remove();
      document.getElementById('sheetOpenBtn')?.classList.remove('is-on');
    }
    function sheetBuild() {
      const s = sheetState();
      const w = Math.min(s.w || 760, innerWidth - 32), h = Math.min(s.h || 520, innerHeight - 32);
      const x = Math.min(Math.max(0, s.x != null ? s.x : innerWidth - w - 24), innerWidth - 120);
      const y = Math.min(Math.max(0, s.y != null ? s.y : 72), innerHeight - 48);
      const win = document.createElement('div');
      win.id = 'sheetWin'; win.className = 'sheet-win';
      win.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
      win.style.setProperty('--sheet-alpha', s.alpha != null ? s.alpha : 1);
      const ico = p => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${p}"/></svg>`;
      win.innerHTML = `
        <div class="sheet-head">
          <span class="sheet-title">${ico('M224,44H32A12,12,0,0,0,20,56V192a20,20,0,0,0,20,20H216a20,20,0,0,0,20-20V56A12,12,0,0,0,224,44ZM44,116H76v24H44Zm56,0H212v24H100ZM212,68V92H44V68ZM44,164H76v24H44Zm56,24V164H212v24Z')}<span class="sheet-name">${sgEsc(s.name || '스프레드시트')}</span></span>
          <label class="sheet-alpha" title="투명도"><input type="range" min="0.35" max="1" step="0.05" value="${s.alpha != null ? s.alpha : 1}" aria-label="투명도"></label>
          <button type="button" class="sheet-btn" data-act="url" title="시트 주소 바꾸기" aria-label="시트 주소 바꾸기">${ico('M232.49,55.51l-32-32a12,12,0,0,0-17,0l-96,96A12,12,0,0,0,84,128v32a12,12,0,0,0,12,12h32a12,12,0,0,0,8.49-3.51l96-96A12,12,0,0,0,232.49,55.51ZM192,49l15,15L196,75,181,60Zm-69,99H108V133l56-56,15,15Z')}</button>
          <button type="button" class="sheet-btn" data-act="tab" title="새 탭에서 열기" aria-label="새 탭에서 열기">${ico('M228,104a12,12,0,0,1-24,0V69l-59.51,59.51a12,12,0,0,1-17-17L187,52H152a12,12,0,0,1,0-24h64a12,12,0,0,1,12,12Zm-44,24a12,12,0,0,0-12,12v64H52V84h64a12,12,0,0,0,0-24H48A20,20,0,0,0,28,80V208a20,20,0,0,0,20,20H176a20,20,0,0,0,20-20V140A12,12,0,0,0,184,128Z')}</button>
          <button type="button" class="sheet-btn" data-act="min" title="접기" aria-label="접기">${ico('M228,128a12,12,0,0,1-12,12H40a12,12,0,0,1,0-24H216A12,12,0,0,1,228,128Z')}</button>
          <button type="button" class="sheet-btn" data-act="close" title="닫기" aria-label="닫기">${ico('M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z')}</button>
        </div>
        <div class="sheet-body"></div>
        <div class="sheet-rz" data-dir="w"></div><div class="sheet-rz" data-dir="e"></div><div class="sheet-rz" data-dir="s"></div><div class="sheet-rz" data-dir="sw"></div><div class="sheet-rz" data-dir="se"></div>`;
      document.body.appendChild(win);
      document.getElementById('sheetOpenBtn')?.classList.add('is-on');
      if (s.min) win.classList.add('is-min');
      sheetSave({ open: true });   // 열린 상태는 새로고침해도 그대로
      sheetRenderBody(win, !s.url);
      win.querySelector('.sheet-alpha input').oninput = e => { win.style.setProperty('--sheet-alpha', e.target.value); sheetSave({ alpha: +e.target.value }); };
      win.querySelector('.sheet-head').addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act, st = sheetState();
        if (act === 'close') sheetClose();
        else if (act === 'min') sheetSave({ min: win.classList.toggle('is-min') });
        else if (act === 'url') sheetRenderBody(win, true);
        else if (act === 'tab') { if (st.url) window.open(st.url, '_blank', 'noopener'); else showToast('연결된 시트 없음.'); }
      });
      sheetBindDrag(win);
      sheetBindResize(win);
      // 머리줄·주소 입력 화면 위에서 굴려도 뒤 대시보드가 스크롤되지 않게 (시트 안쪽은 CSS가 막음)
      win.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    }
    // 본문: 주소 입력 화면 또는 시트
    function sheetRenderBody(win, asking) {
      const body = win.querySelector('.sheet-body'), s = sheetState();
      if (!asking && s.url) {
        body.innerHTML = `<iframe class="sheet-frame" src="${sgEsc(sheetEmbedUrl(s.url))}" title="스프레드시트" allow="clipboard-read; clipboard-write"></iframe>`;
        return;
      }
      body.innerHTML = `
        <form class="sheet-ask">
          <div class="sheet-ask-title">스프레드시트 연결</div>
          <p class="sheet-ask-desc">구글 시트 주소를 붙여넣기. 이 브라우저에서 구글에 로그인되어 있으면 창 안에서 바로 편집 가능.</p>
          <input class="sheet-ask-url" type="url" placeholder="https://docs.google.com/spreadsheets/d/…" value="${sgEsc(s.url || '')}" required>
          <input class="sheet-ask-name" type="text" placeholder="창 이름 (선택)" value="${sgEsc(s.name || '')}">
          <div class="sheet-ask-actions">
            ${s.url ? '<button type="button" class="sheet-ask-cancel">취소</button>' : ''}
            <button type="submit" class="sheet-ask-ok">연결</button>
          </div>
        </form>`;
      const form = body.querySelector('form');
      form.onsubmit = e => {
        e.preventDefault();
        const url = form.querySelector('.sheet-ask-url').value.trim();
        if (!sheetEmbedUrl(url)) { showToast('구글 시트 주소가 아님.'); return; }
        const name = form.querySelector('.sheet-ask-name').value.trim();
        sheetSave({ url, name });
        win.querySelector('.sheet-name').textContent = name || '스프레드시트';
        sheetRenderBody(win, false);
      };
      const cancel = body.querySelector('.sheet-ask-cancel'); if (cancel) cancel.onclick = () => sheetRenderBody(win, false);
      requestAnimationFrame(() => form.querySelector('.sheet-ask-url').focus());
    }
    // 머리줄 끌어 이동 (끄는 동안 시트가 마우스를 먹지 않게 막음)
    // 창 끝(왼쪽·오른쪽·아래·아래 모서리)을 끌어 크기 조절. 위쪽은 제목 줄이라 이동만
    function sheetBindResize(win, save = sheetSave) {
      const MINW = 320, MINH = 200;
      win.querySelectorAll('.sheet-rz').forEach(h => h.addEventListener('mousedown', e => {
        if (e.button !== 0 || win.classList.contains('is-min')) return;
        e.preventDefault(); e.stopPropagation();
        const d = h.dataset.dir, r = win.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        win.classList.add('is-dragging');
        document.documentElement.dataset.sheetResize = d;
        const mv = ev => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (d.includes('e')) win.style.width = Math.max(MINW, Math.min(r.width + dx, innerWidth - r.left)) + 'px';
          if (d.includes('w')) {
            const w = Math.max(MINW, Math.min(r.width - dx, r.right));
            win.style.width = w + 'px'; win.style.left = (r.right - w) + 'px';
          }
          if (d.includes('s')) win.style.height = Math.max(MINH, Math.min(r.height + dy, innerHeight - r.top)) + 'px';
        };
        const up = () => {
          win.classList.remove('is-dragging'); delete document.documentElement.dataset.sheetResize;
          removeEventListener('mousemove', mv); removeEventListener('mouseup', up);
          const q = win.getBoundingClientRect();
          save({ x: Math.round(q.left), y: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height) });
        };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      }));
    }
    function sheetBindDrag(win, save = sheetSave) {
      const head = win.querySelector('.sheet-head');
      head.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('button, input, label')) return;
        e.preventDefault();
        const r = win.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        win.classList.add('is-dragging');
        const mv = ev => {
          win.style.left = Math.min(Math.max(0, r.left + ev.clientX - sx), innerWidth - 120) + 'px';
          win.style.top = Math.min(Math.max(0, r.top + ev.clientY - sy), innerHeight - 40) + 'px';
        };
        const up = () => { win.classList.remove('is-dragging'); removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const q = win.getBoundingClientRect(); save({ x: Math.round(q.left), y: Math.round(q.top) }); };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      });
      // 크기 바꾸면 기억
      if (window.ResizeObserver) new ResizeObserver(() => {
        if (win.classList.contains('is-min') || !win.isConnected) return;
        save({ w: Math.round(win.offsetWidth), h: Math.round(win.offsetHeight) });
      }).observe(win);
    }

    // 새로고침 전에 시트 창이 열려 있었으면 같은 자리·크기·접힘 상태로 다시 엶
    if (sheetState().open) sheetBuild();
    // 새로고침·닫기 직전에 지금 자리·크기를 한 번 더 저장
    addEventListener('pagehide', () => {
      const el = document.getElementById('sheetWin'); if (!el) return;
      const r = el.getBoundingClientRect(), patch = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) };
      if (!el.classList.contains('is-min')) patch.h = Math.round(r.height);
      sheetSave(patch);
    });

    // ===== 화면 폭 맞춤: 대시보드(루틴 바 + 보드) 전체를 브라우저 폭에 비례해 키우고 줄임 =====
    // 기준 설계 폭 1280px. 화면이 그보다 좁으면(1024px 이상) 화면 폭에 딱 맞게 0.8배까지 줄임.
    // 1328px(1280 + 좌우 여백) 이상의 넓은 화면에서는 더 커지지 않고 설계 크기 그대로 가운데에 둠.
    // 1024px 미만(태블릿·모바일)은 원래 크기로 두고 기존 반응형 배치를 따름.
    // 시트 창·메모장처럼 화면 위에 뜨는 창은 크기를 바꾸지 않음.
    const UI_BASE_W = 1280, UI_MIN = 0.8, UI_MAX = 1;
    const UI_SB_W = (() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;top:-999px;width:100px;height:100px;overflow:scroll'; document.body.appendChild(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; })();   // 이 브라우저의 세로 스크롤바 폭
    function fitUiScale() {
      const box = document.getElementById('mainDashboardContainer'); if (!box) return;
      // 기준 폭은 창 폭(innerWidth, 스크롤바 포함)으로 고정.
      // body 폭을 쓰면: 목록 길이 변화 → 세로 스크롤바 생김/사라짐 → 폭 변화 → 배율 변화 → 높이 변화 → 다시 스크롤바… 무한 반복(화면이 커졌다 작아졌다)
      // 스크롤바 폭은 있든 없든 항상 뺌 → 스크롤바가 생겨도 가로로 넘치지 않음
      const cs = getComputedStyle(document.body);
      const avail = innerWidth - UI_SB_W - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const z = innerWidth < 1024 ? 1 : Math.min(UI_MAX, Math.max(UI_MIN, avail / UI_BASE_W));
      const next = Math.abs(z - 1) < 0.005 ? '' : z.toFixed(3);
      if (box.style.zoom !== next) box.style.zoom = next;
    }
    fitUiScale();
    addEventListener('resize', fitUiScale);

    // ===== 구글 계정 동기화: 데이터를 내 구글 드라이브의 앱 전용 숨김 폴더(appDataFolder)에 저장 =====
    // - 서버 없이 브라우저에서 바로 구글 로그인(Google Identity Services) → 드라이브 API 호출
    // - 저장 대상은 백업 · 복원과 같은 항목(BACKUP_KEYS). 파일 1개(dashboard-sync.json)
    // - 바뀐 것을 판단하는 기준: 내용 해시. 마지막으로 맞춘 해시(lastHash)와 비교해
    //     이 기기만 바뀜 → 올림 · 드라이브만 바뀜 → 받아서 새로고침 · 둘 다 바뀜 → 어느 쪽을 쓸지 물음
    // - 로그인 토큰은 1시간짜리. 만료되면 자동 팝업 없이 단추에 '다시 연결' 표시
    const GSYNC_CLIENT_ID = '737432106953-s758e8s26uloi0qv1397glee9i2hgptk.apps.googleusercontent.com';   // 구글 클라우드 콘솔에서 만든 OAuth 클라이언트 ID (…apps.googleusercontent.com)
    const GSYNC_KEY = 'dashboard_gsync_v1';
    const GSYNC_FILE = 'dashboard-sync.json';
    const GSYNC_SCOPE = 'https://www.googleapis.com/auth/drive.appdata openid email profile';
    let gsyncTokenClient = null, gsyncBusy = false, gsyncPushTimer = null, gsyncStatus = 'off', gsyncErr = '';

    function gsyncState() { try { return JSON.parse(localStorage.getItem(GSYNC_KEY) || '{}'); } catch (e) { return {}; } }
    function gsyncSave(patch) { const s = Object.assign(gsyncState(), patch); try { localStorage.setItem(GSYNC_KEY, JSON.stringify(s)); } catch (e) {} return s; }
    function gsyncTokenOk() { const s = gsyncState(); return !!(s.token && s.exp && Date.now() < s.exp - 60000); }
    function gsyncLinked() { return !!gsyncState().email; }

    // 보낼 내용: 항목 순서를 고정해 같은 데이터면 항상 같은 글자열 → 같은 해시
    function gsyncPayload() {
      const data = {}; BACKUP_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v !== null) data[k] = v; });
      return JSON.stringify({ app: BACKUP_APP_ID, version: 1, data });
    }
    function gsyncHash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0') + '-' + str.length; }

    // ---- 구글 로그인 ----
    function gsyncLoadGis() {
      if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
      return new Promise((res, rej) => {
        const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
        s.onload = () => res(); s.onerror = () => rej(new Error('구글 로그인 스크립트를 불러오지 못함'));
        document.head.appendChild(s);
      });
    }
    async function gsyncRequestToken(prompt) {
      await gsyncLoadGis();
      return new Promise((res, rej) => {
        const st = gsyncState();
        gsyncTokenClient = google.accounts.oauth2.initTokenClient({
          client_id: GSYNC_CLIENT_ID, scope: GSYNC_SCOPE, hint: st.email || undefined,
          callback: r => { if (r && r.access_token) { gsyncSave({ token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 }); res(); } else rej(new Error((r && r.error) || '로그인 취소')); },
          error_callback: e => rej(new Error((e && (e.message || e.type)) || '로그인 창이 닫힘')),
        });
        gsyncTokenClient.requestAccessToken({ prompt });
      });
    }
    async function gsyncSignIn() {
      if (!GSYNC_CLIENT_ID) { uiAlert('구글 동기화를 쓰려면 먼저 구글 클라우드에서 OAuth 클라이언트 ID를 만들어 코드에 넣어야 함.', { title: '설정 필요' }); return; }
      try {
        gsyncSetStatus('syncing');
        await gsyncRequestToken(gsyncLinked() ? '' : 'consent');
        if (!gsyncLinked()) {
          const u = await gsyncApi('https://www.googleapis.com/oauth2/v3/userinfo');
          gsyncSave({ email: u.email || '', name: u.name || '', lastHash: '' });
        }
        await gsyncReconcile(true);
      } catch (e) { gsyncFail(e); }
    }
    async function gsyncSignOut() {
      if (!await uiConfirm('구글 동기화 연결을 끊을까?\n이 기기의 데이터는 그대로 남고, 드라이브의 데이터도 지워지지 않음.', { title: '동기화 해제', okLabel: '연결 끊기' })) return;
      const t = gsyncState().token;
      try { if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, () => {}); } catch (e) {}
      try { localStorage.removeItem(GSYNC_KEY); } catch (e) {}
      memoImgRemote = null; gsyncSetStatus('off'); showToast('구글 동기화 연결 해제.');
    }

    // ---- 드라이브 API ----
    async function gsyncApi(url, opts = {}) {
      const r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + gsyncState().token }, opts.headers || {}) }));
      if (r.status === 401) { gsyncSave({ token: '', exp: 0 }); throw Object.assign(new Error('로그인 만료'), { expired: true }); }
      if (!r.ok) throw new Error('드라이브 오류 ' + r.status);
      return opts.blob ? r.blob() : opts.raw ? r.text() : r.json();
    }
    async function gsyncFindFile() {
      const q = encodeURIComponent(`name='${GSYNC_FILE}' and trashed=false`);
      const j = await gsyncApi(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime,appProperties)&orderBy=modifiedTime desc`);
      return (j.files || [])[0] || null;
    }
    async function gsyncUpload(fileId, body, hash) {
      const meta = fileId ? { appProperties: { h: hash } } : { name: GSYNC_FILE, parents: ['appDataFolder'], appProperties: { h: hash } };
      const b = 'gsync' + Math.random().toString(36).slice(2);
      const multipart = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${b}--`;
      const url = fileId
        ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart&fields=id`
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
      return gsyncApi(url, { method: fileId ? 'PATCH' : 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multipart });
    }

    // ---- 맞추기: 이 기기 ↔ 드라이브 ----
    async function gsyncReconcile(interactive) {
      if (gsyncBusy || !gsyncLinked()) return;
      if (!gsyncTokenOk()) { gsyncSetStatus('paused'); return; }
      gsyncBusy = true; gsyncSetStatus('syncing');
      try {
        const st = gsyncState();
        const local = gsyncPayload(), localHash = gsyncHash(local);
        const file = await gsyncFindFile();
        const remoteHash = file && file.appProperties ? file.appProperties.h : '';
        if (!file) { await gsyncUpload(null, local, localHash); gsyncDone(localHash); return; }
        if (remoteHash === localHash) { gsyncDone(localHash); return; }
        const localChanged = localHash !== st.lastHash, remoteChanged = remoteHash !== st.lastHash;
        if (localChanged && !remoteChanged) { await gsyncUpload(file.id, local, localHash); gsyncDone(localHash); return; }
        if (remoteChanged && !localChanged) { await gsyncApplyRemote(file, remoteHash); return; }
        // 둘 다 바뀜 (또는 이 기기를 처음 연결): 사용자가 고름. 자동 동기화 중이면 멈추고 표시만
        if (!interactive) { gsyncSetStatus('conflict'); return; }
        gsyncBusy = false;
        const when = new Date(file.modifiedTime).toLocaleString('ko-KR');
        if (await uiConfirm(`드라이브에 이 기기와 다른 데이터가 있음 (드라이브 저장: ${when}).\n드라이브 데이터를 이 기기로 가져올까?\n이 기기의 지금 데이터는 드라이브 내용으로 바뀌고 새로고침됨.`, { title: '동기화 — 어느 데이터를 쓸까', okLabel: '드라이브 데이터 가져오기', cancelLabel: '다른 선택' })) {
          gsyncBusy = true; await gsyncApplyRemote(file, remoteHash); return;
        }
        if (await uiConfirm('이 기기 데이터로 드라이브를 덮어쓸까?\n다른 기기에서 저장한 드라이브 데이터는 이 기기 내용으로 바뀜.', { title: '동기화 — 이 기기 데이터로', okLabel: '이 기기 데이터 올리기', tone: 'danger' })) {
          gsyncBusy = true; await gsyncUpload(file.id, local, localHash); gsyncDone(localHash); return;
        }
        gsyncSetStatus('conflict');
      } catch (e) { gsyncFail(e); }
      finally { gsyncBusy = false; }
    }
    async function gsyncApplyRemote(file, remoteHash) {
      const text = await gsyncApi(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, { raw: true });
      let payload; try { payload = JSON.parse(text); } catch (e) { throw new Error('드라이브 데이터를 읽을 수 없음'); }
      if (!payload || payload.app !== BACKUP_APP_ID || !payload.data) throw new Error('이 대시보드의 데이터가 아님');
      // 백업 복원과 같은 방식: 실패하면 원래대로 되돌림
      const snapshot = {}; BACKUP_KEYS.forEach(k => { snapshot[k] = localStorage.getItem(k); });
      // 새로고침 안 한 다른 기기(메모 북마크가 없던 버전)가 올린 데이터면 이 기기의 북마크를 지키고, 다음 동기화 때 다시 올림
      const keepTabs = snapshot[MEMO_TABS_KEY] !== null && !Object.prototype.hasOwnProperty.call(payload.data, MEMO_TABS_KEY);
      try {
        BACKUP_KEYS.forEach(k => localStorage.removeItem(k));
        BACKUP_KEYS.forEach(k => { if (Object.prototype.hasOwnProperty.call(payload.data, k)) localStorage.setItem(k, String(payload.data[k])); });
        if (keepTabs) localStorage.setItem(MEMO_TABS_KEY, snapshot[MEMO_TABS_KEY]);
      } catch (e) {
        BACKUP_KEYS.forEach(k => localStorage.removeItem(k));
        BACKUP_KEYS.forEach(k => { if (snapshot[k] !== null) { try { localStorage.setItem(k, snapshot[k]); } catch (e2) {} } });
        throw new Error('저장 공간 부족으로 드라이브 데이터를 넣지 못함');
      }
      gsyncSave({ lastHash: keepTabs ? remoteHash : gsyncHash(gsyncPayload()), lastSyncAt: new Date().toISOString() });
      try { sessionStorage.setItem('gsync_pulled', '1'); } catch (e) {}
      location.reload();
    }
    function gsyncDone(hash) { gsyncSave({ lastHash: hash, lastSyncAt: new Date().toISOString() }); gsyncErr = ''; gsyncSetStatus('ok'); memoImgSync(); }
    function gsyncFail(e) {
      if (e && e.expired) { gsyncSetStatus('paused'); return; }
      gsyncErr = (e && e.message) || '알 수 없는 오류'; gsyncSetStatus('error');
    }

    // 바뀐 내용은 3초 모아서 올림 (저장할 때마다 바로 보내지 않음)
    function gsyncSchedulePush() {
      if (!gsyncLinked()) return;
      clearTimeout(gsyncPushTimer);
      gsyncPushTimer = setTimeout(() => gsyncReconcile(false), 3000);
    }
    const gsyncStoreSetOrig = storeSet;
    storeSet = function (key, value) { const ok = gsyncStoreSetOrig(key, value); if (ok && BACKUP_KEYS.includes(key)) gsyncSchedulePush(); return ok; };

    // ---- 단추 · 메뉴 ----
    const GSYNC_LABEL = { off: '구글 동기화', ok: '동기화됨', syncing: '동기화 중…', paused: '다시 연결 필요', error: '동기화 오류', conflict: '데이터 선택 필요' };
    function gsyncSetStatus(s) {
      gsyncStatus = s;
      const b = document.getElementById('gsyncBtn'); if (!b) return;
      b.dataset.state = s;
      const sp = b.querySelector('span'); if (sp) sp.textContent = GSYNC_LABEL[s] || GSYNC_LABEL.off;
      const m = document.getElementById('gsyncMenu'); if (m && !m.hidden) gsyncRenderMenu();
    }
    function gsyncAgo(iso) {
      if (!iso) return '아직 없음';
      const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
      if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전';
      return new Date(iso).toLocaleString('ko-KR');
    }
    function gsyncRenderMenu() {
      const m = document.getElementById('gsyncMenu'); if (!m) return;
      const st = gsyncState();
      const IC_IN = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M144.49,136.49l-40,40a12,12,0,0,1-17-17L107,140H24a12,12,0,0,1,0-24h83L87.51,96.49a12,12,0,0,1,17-17l40,40A12,12,0,0,1,144.49,136.49ZM200,28H136a12,12,0,0,0,0,24h52V204H136a12,12,0,0,0,0,24h64a12,12,0,0,0,12-12V40A12,12,0,0,0,200,28Z"/></svg>';
      const IC_SYNC = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M228,48V96a12,12,0,0,1-12,12H168a12,12,0,0,1,0-24h19l-7.8-7.8a75.55,75.55,0,0,0-53.32-22.26h-.43A75.49,75.49,0,0,0,72.39,75.57,12,12,0,1,1,55.61,58.41a99.38,99.38,0,0,1,69.87-28.47H126A99.42,99.42,0,0,1,196.2,59.23L204,67V48a12,12,0,0,1,24,0ZM183.61,180.43a75.49,75.49,0,0,1-53.09,21.63h-.43A75.55,75.55,0,0,1,76.77,179.8L69,172H88a12,12,0,0,0,0-24H40a12,12,0,0,0-12,12v48a12,12,0,0,0,24,0V189l7.8,7.8A99.42,99.42,0,0,0,130,226.06h.56a99.38,99.38,0,0,0,69.87-28.47,12,12,0,0,0-16.78-17.16Z"/></svg>';
      const IC_OUT = '<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M116,216a12,12,0,0,1-12,12H48a20,20,0,0,1-20-20V48A20,20,0,0,1,48,28h56a12,12,0,0,1,0,24H52V204h52A12,12,0,0,1,116,216Zm108.49-96.49-40-40a12,12,0,0,0-17,17L187,116H104a12,12,0,0,0,0,24h83l-19.52,19.51a12,12,0,0,0,17,17l40-40A12,12,0,0,0,224.49,119.51Z"/></svg>';
      if (!gsyncLinked()) {
        m.innerHTML = `<div class="gsync-info">PC · 모바일 어디서든 같은 데이터를 쓰도록<br>내 구글 드라이브(앱 전용 숨김 폴더)에 저장</div>`
          + `<button type="button" role="menuitem" data-act="in">${IC_IN}<span>구글 계정으로 연결</span></button>`;
      } else {
        const note = gsyncStatus === 'error' ? `오류: ${sgEsc(gsyncErr)}` : gsyncStatus === 'paused' ? '로그인이 만료됨 · 다시 연결 필요' : gsyncStatus === 'conflict' ? '이 기기와 드라이브 데이터가 다름 · 지금 동기화를 눌러 선택' : `마지막 동기화: ${gsyncAgo(st.lastSyncAt)}`;
        m.innerHTML = `<div class="gsync-info"><b>${sgEsc(st.email || '')}</b><br>${note}</div>`
          + `<button type="button" role="menuitem" data-act="${gsyncTokenOk() ? 'now' : 'in'}">${gsyncTokenOk() ? IC_SYNC + '<span>지금 동기화</span>' : IC_IN + '<span>다시 연결</span>'}</button>`
          + `<button type="button" role="menuitem" data-act="out">${IC_OUT}<span>연결 끊기</span></button>`;
      }
    }
    function gsyncCloseMenu() { const m = document.getElementById('gsyncMenu'); if (m) m.hidden = true; const b = document.getElementById('gsyncBtn'); if (b) { b.classList.remove('is-open'); b.setAttribute('aria-expanded', 'false'); } }
    function gsyncToggleMenu(e) {
      e.stopPropagation(); tbCloseMore();
      const m = document.getElementById('gsyncMenu'); if (!m) return;
      if (!m.hidden) { gsyncCloseMenu(); return; }
      gsyncRenderMenu(); m.hidden = false;
      const b = document.getElementById('gsyncBtn'); b.classList.add('is-open'); b.setAttribute('aria-expanded', 'true');
    }
    document.addEventListener('click', e => {
      const it = e.target.closest('#gsyncMenu button[data-act]');
      if (it) { const a = it.dataset.act; gsyncCloseMenu(); if (a === 'in') gsyncSignIn(); else if (a === 'now') gsyncReconcile(true); else if (a === 'out') gsyncSignOut(); return; }
      if (!e.target.closest('.gsync-wrap')) gsyncCloseMenu();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') gsyncCloseMenu(); });

    // 시작 · 다시 볼 때 · 1분마다 드라이브와 맞춤 (다른 기기에서 바꾼 내용 받기)
    (function gsyncBoot() {
      if (!gsyncLinked()) { gsyncSetStatus('off'); return; }
      let pulled = false; try { pulled = sessionStorage.getItem('gsync_pulled') === '1'; sessionStorage.removeItem('gsync_pulled'); } catch (e) {}
      if (pulled) { gsyncSetStatus('ok'); showToast('드라이브의 최신 데이터로 맞춤.'); memoImgSync(); }
      else gsyncReconcile(false);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') gsyncReconcile(false); });
      setInterval(() => { if (document.visibilityState === 'visible') gsyncReconcile(false); }, 60000);
    })();

    // 자동 재연결: 로그인(1시간)이 5분 안에 끝나거나 이미 끝났으면, 대시보드를 클릭하는 순간 조용히 다시 받음
    // (브라우저는 클릭 없이 연 로그인 팝업을 막으므로 클릭 때 실행 · 구글에 로그인돼 있으면 팝업이 바로 닫힘)
    let gsyncRenewing = false, gsyncRenewAt = 0;
    function gsyncNeedsRenew() { const s = gsyncState(); return !!(s.email && (!s.token || !s.exp || Date.now() > s.exp - 5 * 60000)); }
    document.addEventListener('click', e => {
      if (gsyncRenewing || !gsyncNeedsRenew() || e.target.closest('.gsync-wrap')) return;
      if (!(window.google && google.accounts && google.accounts.oauth2)) { gsyncLoadGis().catch(() => {}); return; }   // 스크립트가 아직 없으면 이번 클릭에는 불러오기만
      if (Date.now() - gsyncRenewAt < 2 * 60000) return;   // 실패했거나 막 시도했으면 2분 쉼
      gsyncRenewing = true; gsyncRenewAt = Date.now();
      gsyncRequestToken('none')
        .then(() => { gsyncErr = ''; return gsyncReconcile(false); })
        .catch(() => { if (!gsyncTokenOk()) gsyncSetStatus('paused'); })   // 구글 로그아웃 등 → '다시 연결' 단추로
        .finally(() => { gsyncRenewing = false; });
    }, true);
    if (gsyncLinked()) gsyncLoadGis().catch(() => {});   // 클릭 순간 바로 팝업을 열 수 있게 미리 불러옴

    // ===== 청약 캘린더 미니창: 시트 창처럼 대시보드 위에 띄우는 작은 창 =====
    // - 루틴 바 캘린더 단추: 미니창 열기/닫기 (전체 화면 캘린더일 때는 대시보드로 돌아감)
    // - 창 머리줄: 끌어 이동 · 가장자리 끌어 크기 조절 · 투명도 · 전체 화면 · 접기 · 닫기
    // - 캘린더 화면(#applicationCalendarView)을 창 안으로 옮겨 씀 (복사 아님 → 기능 그대로)
    const CALWIN_KEY = 'dashboard_calwin_v1';
    function calWinState() { try { return JSON.parse(localStorage.getItem(CALWIN_KEY) || '{}'); } catch (e) { return {}; } }
    function calWinSave(patch) { const s = Object.assign(calWinState(), patch); storeSet(CALWIN_KEY, JSON.stringify(s)); return s; }
    const calHome = document.createComment('appcal-home');
    (function () { const v = document.getElementById('applicationCalendarView'); if (v) v.parentNode.insertBefore(calHome, v); })();
    function calWinToggle() {
      if (applicationCalendarVisible) { switchAppView(); return; }
      if (document.getElementById('calWin')) calWinClose();
      else if (document.getElementById('calDock')) calDockClose();
      else if (calWinState().docked) calDockBuild(); else calWinBuild();
    }
    function calWinReturnView() {
      const v = document.getElementById('applicationCalendarView'); if (!v) return;
      v.classList.remove('in-win'); calHome.parentNode.insertBefore(v, calHome.nextSibling); v.classList.toggle('hidden', !applicationCalendarVisible);
    }
    function calWinClose(keepOpenFlag) {
      const el = document.getElementById('calWin'); if (!el) return;
      const r = el.getBoundingClientRect();
      calWinSave({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: el.classList.contains('is-min') ? (calWinState().h || 560) : Math.round(r.height), open: !!keepOpenFlag });
      calWinReturnView(); el.remove();
      document.getElementById('calendarViewToggle')?.classList.remove('is-on');
    }
    function calWinBuild(dragEv) {
      const view = document.getElementById('applicationCalendarView'); if (!view) return;
      const s = calWinState();
      const w = Math.min(s.w || 720, innerWidth - 32), h = Math.min(s.h || 560, innerHeight - 32);
      const x = Math.min(Math.max(0, s.x != null ? s.x : innerWidth - w - 24), innerWidth - 120);
      const y = Math.min(Math.max(0, s.y != null ? s.y : 72), innerHeight - 48);
      const win = document.createElement('div');
      win.id = 'calWin'; win.className = 'sheet-win cal-win';
      win.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;`;
      win.style.setProperty('--sheet-alpha', s.alpha != null ? s.alpha : 1);
      const ico = p => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${p}"/></svg>`;
      win.innerHTML = `
        <div class="sheet-head">
          <span class="sheet-title">${ico('M208,28H188V24a12,12,0,0,0-24,0v4H92V24a12,12,0,0,0-24,0v4H48A20,20,0,0,0,28,48V208a20,20,0,0,0,20,20H208a20,20,0,0,0,20-20V48A20,20,0,0,0,208,28ZM68,52a12,12,0,0,0,24,0h72a12,12,0,0,0,24,0h16V76H52V52ZM52,204V100H204V204Z')}<span class="sheet-name">청약 체크 캘린더</span></span>
          <label class="sheet-alpha" title="투명도"><input type="range" min="0.35" max="1" step="0.05" value="${s.alpha != null ? s.alpha : 1}" aria-label="투명도"></label>
          <button type="button" class="sheet-btn" data-act="full" title="전체 화면" aria-label="전체 화면">${ico('M220,48V88a12,12,0,0,1-24,0V60H168a12,12,0,0,1,0-24h40A12,12,0,0,1,220,48ZM88,196H60V168a12,12,0,0,0-24,0v40a12,12,0,0,0,12,12H88a12,12,0,0,0,0-24Zm120-40a12,12,0,0,0-12,12v28H168a12,12,0,0,0,0,24h40a12,12,0,0,0,12-12V168A12,12,0,0,0,208,156ZM88,36H48A12,12,0,0,0,36,48V88a12,12,0,0,0,24,0V60H88a12,12,0,0,0,0-24Z')}</button>
          <button type="button" class="sheet-btn" data-act="min" title="접기" aria-label="접기">${ico('M228,128a12,12,0,0,1-12,12H40a12,12,0,0,1,0-24H216A12,12,0,0,1,228,128Z')}</button>
          <button type="button" class="sheet-btn" data-act="close" title="닫기" aria-label="닫기">${ico('M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z')}</button>
        </div>
        <div class="sheet-body"></div>
        <div class="sheet-rz" data-dir="w"></div><div class="sheet-rz" data-dir="e"></div><div class="sheet-rz" data-dir="s"></div><div class="sheet-rz" data-dir="sw"></div><div class="sheet-rz" data-dir="se"></div>`;
      document.body.appendChild(win);
      view.classList.add('in-win'); view.classList.remove('hidden');
      win.querySelector('.sheet-body').appendChild(view);
      appCalRender();
      document.getElementById('calendarViewToggle')?.classList.add('is-on');
      if (s.min) win.classList.add('is-min');
      calWinSave({ open: true });
      win.querySelector('.sheet-alpha input').oninput = e => { win.style.setProperty('--sheet-alpha', e.target.value); calWinSave({ alpha: +e.target.value }); };
      win.querySelector('.sheet-head').addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (act === 'close') calWinClose();
        else if (act === 'min') calWinSave({ min: win.classList.toggle('is-min') });
        else if (act === 'full') { calWinClose(); switchAppView(1); }
      });
      calWinBindDrag(win, dragEv);
      sheetBindResize(win, calWinSave);
    }
    // ←/→ 키 등으로 전체 화면 캘린더로 갈 때는 미니창을 먼저 닫음 (캘린더 화면은 하나뿐이라)
    { const orig = toggleApplicationCalendar;
      toggleApplicationCalendar = function () { if (!applicationCalendarVisible) { if (document.getElementById('calWin')) calWinClose(); if (document.getElementById('calDock')) calDockClose(); } orig(); };
    }
    addEventListener('pagehide', () => {
      const el = document.getElementById('calWin'); if (!el) return;
      const r = el.getBoundingClientRect(), patch = { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) };
      if (!el.classList.contains('is-min')) patch.h = Math.round(r.height);
      calWinSave(patch);
    });

    // ===== 미니창 ↔ 대시보드 아래 붙이기 =====
    // - 미니창 머리줄을 끄는 동안 대시보드 아래 빈 곳에 '여기에 놓기' 자리 표시 → 놓으면 아래에 붙음
    // - 붙은 캘린더의 머리줄을 위로/밖으로 끌면 다시 미니창으로 떨어짐 · 아래 손잡이로 높이 조절
    const CALDOCK_MIN = 280, CALDOCK_DEF = 560;
    const calIco = p => `<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${p}"/></svg>`;
    const CAL_ICO_CAL = 'M208,28H188V24a12,12,0,0,0-24,0v4H92V24a12,12,0,0,0-24,0v4H48A20,20,0,0,0,28,48V208a20,20,0,0,0,20,20H208a20,20,0,0,0,20-20V48A20,20,0,0,0,208,28ZM68,52a12,12,0,0,0,24,0h72a12,12,0,0,0,24,0h16V76H52V52ZM52,204V100H204V204Z';
    const CAL_ICO_FULL = 'M220,48V88a12,12,0,0,1-24,0V60H168a12,12,0,0,1,0-24h40A12,12,0,0,1,220,48ZM88,196H60V168a12,12,0,0,0-24,0v40a12,12,0,0,0,12,12H88a12,12,0,0,0,0-24Zm120-40a12,12,0,0,0-12,12v28H168a12,12,0,0,0,0,24h40a12,12,0,0,0,12-12V168A12,12,0,0,0,208,156ZM88,36H48A12,12,0,0,0,36,48V88a12,12,0,0,0,24,0V60H88a12,12,0,0,0,0-24Z';
    const CAL_ICO_POP = 'M228,104a12,12,0,0,1-24,0V69l-59.51,59.51a12,12,0,0,1-17-17L187,52H152a12,12,0,0,1,0-24h64a12,12,0,0,1,12,12Zm-44,24a12,12,0,0,0-12,12v64H52V84h64a12,12,0,0,0,0-24H48A20,20,0,0,0,28,80V208a20,20,0,0,0,20,20H176a20,20,0,0,0,20-20V140A12,12,0,0,0,184,128Z';
    const CAL_ICO_X = 'M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z';
    function calUiZoom() { return parseFloat(document.getElementById('mainDashboardContainer')?.style.zoom) || 1; }
    function calDockAnchor() { return document.querySelector('#mainDashboardContainer > .grid'); }

    // 미니창 끌기: 시트 창과 같고, 끄는 동안 붙일 자리를 보여 줌
    function calWinBindDrag(win, startEv) {
      const head = win.querySelector('.sheet-head');
      const begin = (e, ox, oy) => {
        const r = win.getBoundingClientRect(), sx = e.clientX, sy = e.clientY;
        const offX = ox != null ? ox : sx - r.left, offY = oy != null ? oy : sy - r.top;
        win.classList.add('is-dragging');
        const zone = calDockZoneShow();
        let over = false;
        const mv = ev => {
          win.style.left = Math.min(Math.max(0, ev.clientX - offX), innerWidth - 120) + 'px';
          win.style.top = Math.min(Math.max(0, ev.clientY - offY), innerHeight - 40) + 'px';
          const z = zone && zone.getBoundingClientRect();
          over = !!z && ev.clientX >= z.left && ev.clientX <= z.right && ev.clientY >= z.top && ev.clientY <= z.bottom;
          if (zone) zone.classList.toggle('is-over', over);
          win.classList.toggle('is-docking', over);
        };
        const up = () => {
          win.classList.remove('is-dragging', 'is-docking'); removeEventListener('mousemove', mv); removeEventListener('mouseup', up);
          calDockZoneHide();
          if (over) { calWinClose(true); calWinSave({ docked: true, open: true }); calDockBuild(true); return; }
          const q = win.getBoundingClientRect(); calWinSave({ x: Math.round(q.left), y: Math.round(q.top) });
        };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      };
      head.addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('button, input, label')) return;
        e.preventDefault(); begin(e);
      });
      if (window.ResizeObserver) new ResizeObserver(() => {
        if (win.classList.contains('is-min') || !win.isConnected) return;
        calWinSave({ w: Math.round(win.offsetWidth), h: Math.round(win.offsetHeight) });
      }).observe(win);
      if (startEv) begin(startEv, 120, 18);   // 붙은 캘린더에서 끌어낸 경우: 이어서 끌기
    }
    function calDockZoneShow() {
      const a = calDockAnchor(); if (!a || applicationCalendarVisible) return null;
      let z = document.getElementById('calDockZone');
      if (!z) { z = document.createElement('div'); z.id = 'calDockZone'; z.innerHTML = '<span>여기에 놓으면 대시보드 아래에 붙음</span>'; a.after(z); }
      return z;
    }
    function calDockZoneHide() { document.getElementById('calDockZone')?.remove(); }

    // 대시보드 아래에 붙은 캘린더
    function calDockBuild(scrollInto) {
      const view = document.getElementById('applicationCalendarView'), a = calDockAnchor(); if (!view || !a) return;
      const s = calWinState();
      const dock = document.createElement('section');
      dock.id = 'calDock';
      dock.style.height = Math.max(CALDOCK_MIN, s.dockH || CALDOCK_DEF) + 'px';
      dock.innerHTML = `
        <div class="cal-dock-head" title="위로 끌어내면 미니창으로">
          <span class="sheet-title">${calIco(CAL_ICO_CAL)}<span class="sheet-name">청약 체크 캘린더</span></span>
          <button type="button" class="sheet-btn" data-act="pop" title="미니창으로 띄우기" aria-label="미니창으로 띄우기">${calIco(CAL_ICO_POP)}</button>
          <button type="button" class="sheet-btn" data-act="full" title="전체 화면" aria-label="전체 화면">${calIco(CAL_ICO_FULL)}</button>
          <button type="button" class="sheet-btn" data-act="close" title="닫기" aria-label="닫기">${calIco(CAL_ICO_X)}</button>
        </div>
        <div class="cal-dock-body"></div>
        <div class="cal-dock-grip" role="separator" aria-label="높이 조절"><i></i></div>`;
      a.after(dock);
      view.classList.add('in-win'); view.classList.remove('hidden');
      dock.querySelector('.cal-dock-body').appendChild(view);
      appCalRender();
      document.getElementById('calendarViewToggle')?.classList.add('is-on');
      calWinSave({ open: true, docked: true });
      dock.querySelector('.cal-dock-head').addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'close') calDockClose();
        else if (b.dataset.act === 'pop') { calDockClose(true); calWinSave({ docked: false, open: true }); calWinBuild(); }
        else if (b.dataset.act === 'full') { calDockClose(); switchAppView(1); }
      });
      // 머리줄을 끌어 12px 넘게 움직이면 미니창으로 떨어져 나와 그대로 따라옴
      dock.querySelector('.cal-dock-head').addEventListener('mousedown', e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        e.preventDefault();
        const sx = e.clientX, sy = e.clientY;
        const mv = ev => {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 12) return;
          removeEventListener('mousemove', mv); removeEventListener('mouseup', up);
          const w = calWinState().w || 720;
          calDockClose(true);
          calWinSave({ docked: false, open: true, x: Math.round(ev.clientX - 120), y: Math.round(ev.clientY - 18), w });
          calWinBuild(ev);
        };
        const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      });
      // 아래 손잡이로 높이 조절
      dock.querySelector('.cal-dock-grip').addEventListener('mousedown', e => {
        if (e.button !== 0) return; e.preventDefault();
        const z = calUiZoom(), sy = e.clientY, h0 = dock.getBoundingClientRect().height / z;
        document.documentElement.dataset.sheetResize = 's';
        const mv = ev => { dock.style.height = Math.round(Math.min(1600, Math.max(CALDOCK_MIN, h0 + (ev.clientY - sy) / z))) + 'px'; };
        const up = () => { delete document.documentElement.dataset.sheetResize; removeEventListener('mousemove', mv); removeEventListener('mouseup', up); calWinSave({ dockH: parseInt(dock.style.height) }); };
        addEventListener('mousemove', mv); addEventListener('mouseup', up);
      });
      if (scrollInto) dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    function calDockClose(keepOpen) {
      const dock = document.getElementById('calDock'); if (!dock) return;
      calWinReturnView(); dock.remove();
      if (!keepOpen) calWinSave({ open: false });
      document.getElementById('calendarViewToggle')?.classList.remove('is-on');
    }
    // 새로고침 전 상태 그대로: 붙어 있었으면 아래에, 미니창이었으면 같은 자리에
    if (calWinState().open) { if (calWinState().docked) calDockBuild(); else calWinBuild(); }

    /* ---------- 캡처 붙여넣기 → 글자 인식: MDDS 상태 표시줄에서 LCode · 위도 · 경도 추출 ----------
       Win+Shift+S로 상태 표시줄(또는 화면 전체)을 캡처 → 대시보드에서 Ctrl+V
       리스트 추가 / 정보 수정 창이 열려 있으면 그 창에, 아니면 리스트 추가 창을 열어 채움 → 좌표로 주소 자동 변환 */
    const OCR_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    let ocrWorkerP = null;
    function ocrLoadScript() {
      if (window.Tesseract) return Promise.resolve();
      return new Promise((ok, no) => { const s = document.createElement('script'); s.src = OCR_SRC; s.onload = ok; s.onerror = () => no(new Error('글자 인식 모듈을 불러오지 못함.')); document.head.appendChild(s); });
    }
    function ocrWorker() {
      if (!ocrWorkerP) ocrWorkerP = ocrLoadScript().then(() => Tesseract.createWorker('eng')).catch(e => { ocrWorkerP = null; throw e; });
      return ocrWorkerP;
    }
    // 글자가 작으므로 확대 + 흑백 대비 강화. crop: 아래쪽 띠만 잘라 읽음 (화면 전체 캡처 대비) · th: 흑백 기준 (null이면 회색조 유지)
    function ocrPrepare(img, crop, th = 150, k = 3) {
      const sh = crop ? Math.min(img.height, crop) : img.height, sy = img.height - sh;
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = sh * k;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, sy, img.width, sh, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const y = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114, v = th == null ? y : (y < th ? 0 : 255); p[i] = p[i + 1] = p[i + 2] = v; }
      g.putImageData(d, 0, 0); return c;
    }
    function ocrParse(text) {
      // 숫자 사이의 잘못 읽은 구두점(35,.31 · 126 .93)을 마침표 하나로
      const t = String(text || '').replace(/[，､]/g, ',').replace(/(\d)\s*[.,·]+\s*(?=\d)/g, '$1.');
      const out = {};
      const fix = (m, n) => m.includes('.') ? m : m.slice(0, n) + '.' + m.slice(n);   // 마침표가 빠진 경우 (1290254148 → 129.0254148)
      const lng = t.match(/(?<![\d.])(12[4-9]|13[0-2])\.\d{4,}/) || t.match(/(?<![\d.])(12[4-9]|13[0-2])\d{6,8}(?![\d.])/); if (lng) out.lng = fix(lng[0], 3);
      const lat = t.match(/(?<![\d.])3[3-9]\.\d{4,}/) || t.match(/(?<![\d.])3[3-9]\d{6,8}(?![\d.])/); if (lat) out.lat = fix(lat[0], 2);
      const lc = t.match(/L\s*C\s*[o0O]\s*d\s*e\s*[:;.]?\s*([\d][\d ]{7,14}\d)/i);
      let digits = lc ? lc[1].replace(/\D/g, '') : '';
      if (!/^\d{9,10}$/.test(digits)) { const m = t.match(/(?<![\d.])\d{3} \d{3} \d{3,4}(?![\d.])/); digits = m ? m[0].replace(/\D/g, '') : ''; }
      if (/^\d{9,10}$/.test(digits)) out.lCode = `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
      return out;
    }
    // 여러 방식(자르기 · 흑백 기준 · 배율)으로 차례로 읽어 셋 다 찾으면 멈춤. 먼저 찾은 값 우선
    const OCR_PASSES = [[60, 150, 3], [0, 150, 3], [60, null, 3], [0, 110, 4], [0, 190, 2], [0, null, 2]];
    async function ocrReadImage(blob) {
      const img = await createImageBitmap(blob);
      const w = await ocrWorker();
      let r = {}; const texts = [];
      for (const [crop, th, k] of OCR_PASSES) {
        if (crop && img.height <= 120) continue;
        const text = (await w.recognize(ocrPrepare(img, crop, th, k))).data.text; texts.push(text);
        r = { ...ocrParse(text), ...r };
        if (r.lat && r.lng && r.lCode) break;
      }
      window.__ocrLast = { size: `${img.width}x${img.height}`, texts, result: r };
      if (!(r.lat && r.lng && r.lCode)) console.warn('OCR 일부 실패', window.__ocrLast);
      return r;
    }
    const OCR_TARGETS = { textModal: { lc: 'singleLCode', coord: 'singleCoordinate', addr: 'singleAddress' }, infoEditModal: { lc: 'modalLCodeInput', coord: 'modalCoordinateInput', addr: 'modalAddressInput' } };
    let ocrBusy = false;
    document.addEventListener('paste', async e => {
      if (e.defaultPrevented || ocrBusy) return;
      const cd = e.clipboardData; if (!cd || (cd.getData('text/plain') || '').trim()) return;
      const item = [...cd.items].find(i => i.kind === 'file' && /^image\//.test(i.type)); if (!item) return;
      const blob = item.getAsFile(); if (!blob) return;
      e.preventDefault();
      ocrBusy = true;
      showToast(window.Tesseract ? '캡처 글자 인식 중…' : '글자 인식 모듈 불러오는 중… (처음 1회)');
      try {
        const r = await ocrReadImage(blob);
        if (!r.lCode && !(r.lat && r.lng)) { showToast('LCode · 위도 · 경도를 못 찾음. 상태 표시줄이 보이게 캡처하기.'); return; }
        let key = Object.keys(OCR_TARGETS).find(k => { const m = document.getElementById(k); return m && !m.classList.contains('hidden'); });
        if (!key) { openTextInputModal(false); key = 'textModal'; }
        const f = OCR_TARGETS[key];
        const lcEl = document.getElementById(f.lc);
        if (r.lCode && lcEl) { lcEl.value = r.lCode; fieldHintClear(lcEl); lcEl.dispatchEvent(new Event('input', { bubbles: true })); }
        const miss = [!r.lCode && 'LCode', !(r.lat && r.lng) && '좌표'].filter(Boolean);
        if (r.lat && r.lng) {
          const v = `${r.lat}, ${r.lng}`; coordAutoLastText = v;
          const cEl = document.getElementById(f.coord); if (cEl) { cEl.value = v; fieldHintClear(cEl); }
          const t = COORD_AUTO_TARGETS.find(x => x.modal === key); if (t) await t.convert();
        }
        // 시트용 한 줄 복사: 기존 '시트용 복사'와 같은 열 (LCode ⇥ 주소 ⇥ 이름 ⇥ 일정 ⇥ 메모)
        const addr = (document.getElementById(f.addr)?.value || '').replace(/[\t\r\n]/g, ' ').trim();
        const row = [r.lCode || '', addr].join('\t');   // 이름 · 일정 · 메모 칸은 빈칸으로 덮어쓰지 않게 뒤쪽 빈 열은 넣지 않음
        let copied = false;
        try { await navigator.clipboard.writeText(row); copied = true; } catch (e2) { try { appCalFallbackCopy(row); copied = true; } catch (e3) {} }
        if (!miss.length) { showToast(`인식 완료 · 시트용 한 줄 ${copied ? '복사됨' : '복사 실패'} · ${r.lCode}${addr ? ' · ' + addr : ''}`); return; }
        showToast(miss.length ? `${miss.join(' · ')} 인식 실패 · 나머지만 채움. (캡처 ${window.__ocrLast?.size || ''})` : `인식 완료 · ${r.lCode} · ${r.lat}, ${r.lng}`);
      } catch (err) {
        console.error('OCR error:', err); showToast(err.message || '글자 인식 실패.');
      } finally { ocrBusy = false; }
    });

    /* ---------- 작업 대기 높이 조절: 판의 위 · 아래 모서리를 창처럼 끌기 · 모서리를 두 번 누르면 원래대로 ----------
       위 모서리: 작업 완료와의 경계 이동 (보드 전체 높이는 그대로) · 아래 모서리: 보드를 아래로 늘이고 줄임
       h: 작업 대기 높이 · done: 작업 완료 판을 내용보다 작게 줄였을 때만 그 높이 (그 안에서 스크롤) · board: 보드 최소 높이 */
    const WAITSIZE_KEY = 'dashboard_waitsize_v1', WAIT_MIN = 90;
    function waitSizeLoad() { try { return JSON.parse(localStorage.getItem(WAITSIZE_KEY)) || {}; } catch (e) { return {}; } }
    function waitSizeApply(s) {
      const sec = document.getElementById('waitSection'), done = document.getElementById('doneContainer'), card = document.getElementById('doneCard'); if (!sec || !done || !card) return;
      sec.style.cssText = s.h ? `flex:0 0 ${s.h}px;min-height:0;max-height:none` : '';
      done.style.cssText = s.h && s.done ? `flex:1 1 ${s.done}px;min-height:0;max-height:none;overflow-y:auto` : '';
      card.style.minHeight = s.h && s.board ? s.board + 'px' : '';
    }
    (function waitSizeInit() {
      const sec = document.getElementById('waitSection'), done = document.getElementById('doneContainer'), card = document.getElementById('doneCard'); if (!sec || !done || !card) return;
      const hOf = el => el.getBoundingClientRect().height / calUiZoom();
      const start = (e, grip, bottom) => {
        if (e.button !== 0) return; e.preventDefault();
        const z = calUiZoom(), sy = e.clientY, saved = waitSizeLoad(), h0 = hOf(sec), d0 = hOf(done), card0 = hOf(card), top0 = done.scrollTop;
        // 완료 목록이 다 보이는 데 필요한 높이 · 왼쪽 작업 리스트가 차지하는 높이(보드는 이보다 작아질 수 없음)를 잠깐 재고 되돌림
        const left = card.previousElementSibling, as = left ? left.style.alignSelf : '';
        done.style.cssText = 'flex:0 0 auto;max-height:none'; const need = hOf(done);
        let floor = 0; if (left && left.getBoundingClientRect().right <= card.getBoundingClientRect().left + 2) { left.style.alignSelf = 'start'; floor = hOf(left); left.style.alignSelf = as; }
        waitSizeApply(saved); done.scrollTop = top0;
        let cur = null;
        try { grip.setPointerCapture(e.pointerId); } catch (err) {}
        const mv = ev => {
          const dy = (ev.clientY - sy) / z; if (cur === null && Math.abs(dy) < 3) return;
          const grow = bottom ? Math.max(dy, WAIT_MIN - h0, Math.min(0, floor - card0)) : Math.max(WAIT_MIN - h0, Math.min(d0 - WAIT_MIN, -dy));
          const d = bottom ? d0 : d0 - grow, b = bottom ? card0 + grow : card0;
          cur = { h: Math.round(h0 + grow) };
          if (d < need - 1) cur.done = Math.round(d);
          if (b > floor + 1) cur.board = Math.round(b);
          waitSizeApply(cur);
        };
        const up = () => { ['pointermove', 'pointerup', 'pointercancel'].forEach((t, i) => grip.removeEventListener(t, i ? up : mv)); if (cur) { try { localStorage.setItem(WAITSIZE_KEY, JSON.stringify(cur)); } catch (err) {} } };
        grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
      };
      // 위 경계(완료 판 아래 ~ 탭 윗선) · 대기 판 윗선 · 대기 판 아랫선
      ['is-gap', 'is-top', 'is-bottom'].forEach(k => {
        const grip = document.createElement('div'); grip.className = 'wait-edge ' + k; sec.append(grip);
        grip.addEventListener('pointerdown', e => start(e, grip, k === 'is-bottom'));
        grip.addEventListener('dblclick', () => { try { localStorage.removeItem(WAITSIZE_KEY); } catch (e) {} waitSizeApply({}); });
      });
      waitSizeApply(waitSizeLoad());
    })();
