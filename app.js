(function () {
  'use strict';

  var SERVICE_CATEGORIES = [
    'Plumbing Repair',
    'Electrician / Power',
    'Appliance Repair',
    'AC / Cooling',
    'Cleaning',
    'Carpentry & Furniture',
    'Pest Control',
    'Home Painting',
    'RO Water Purifier Service'
  ];

  var FALLBACK_BOOKING = {
    category: 'Plumbing Repair',
    proName: 'Rajesh K.',
    rating: 5
  };

  var DEFAULT_BOOKING = {
    category: '',
    proName: '',
    rating: null
  };

  var INITIAL_SAVED_LIST = [
    {
      id: 'saved-plumbing-rajesh',
      category: 'Plumbing Repair',
      proName: 'Rajesh K.',
      rating: 5,
      recency: '12 days ago',
      justAdded: false
    },
    {
      id: 'saved-electrician-suresh',
      category: 'Electrician / Power',
      proName: 'Suresh M.',
      rating: 4,
      recency: '28 days ago',
      justAdded: false
    },
    {
      id: 'saved-appliance-amit',
      category: 'Appliance Repair',
      proName: 'Amit V.',
      rating: 3,
      recency: '45 days ago',
      justAdded: false
    }
  ];

  var INITIAL_ADDRESSES = [
    {
      id: 'addr-home',
      label: 'Home',
      address: 'Flat 402, Greenview Residency, Indiranagar, Bengaluru',
      gateNote: 'Gate entry: Security approval on app',
      isDefault: true
    },
    {
      id: 'addr-parents',
      label: "Parents' Home",
      address: '#18, 2nd Cross, Koramangala 4th Block, Bengaluru',
      gateNote: '',
      isDefault: false
    }
  ];

  var HELP_SUBPAGES = ['orders', 'addresses', 'payments', 'faqs'];

  var state = {
    activeScreen: 'lock',
    activeHelpSubpage: null,
    lockNotifDismissed: false,
    booking: clone(DEFAULT_BOOKING),
    bookingSavedKey: null,
    savedList: clone(INITIAL_SAVED_LIST),
    lastDeletedItem: null,
    addresses: clone(INITIAL_ADDRESSES),
    chatHistories: {},
    activeChatItemId: null,
    selectedRebookSlot: 'Today, 5:00 PM',
    toastTimer: null,
    callTimer: null,
    lockDismissTimer: null
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getEffectiveBooking(booking) {
    return {
      category: (booking.category || '').trim() || FALLBACK_BOOKING.category,
      proName: (booking.proName || '').trim() || FALLBACK_BOOKING.proName,
      rating: booking.rating !== null && booking.rating !== undefined ? booking.rating : FALLBACK_BOOKING.rating
    };
  }

  function getBookingKey(booking) {
    var eff = getEffectiveBooking(booking);
    return (
      eff.category.toLowerCase() +
      '|' +
      eff.proName.toLowerCase() +
      '|' +
      eff.rating
    );
  }

  function getCategoryIcon(category) {
    var lower = (category || '').toLowerCase();
    if (lower.indexOf('plumb') !== -1 || lower.indexOf('leak') !== -1) return 'plumbing';
    if (lower.indexOf('electr') !== -1 || lower.indexOf('power') !== -1) return 'bolt';
    if (lower.indexOf('appliance') !== -1 || lower.indexOf('wash') !== -1) return 'local_laundry_service';
    if (lower.indexOf('ac') !== -1 || lower.indexOf('cool') !== -1) return 'ac_unit';
    if (lower.indexOf('clean') !== -1) return 'cleaning_services';
    if (lower.indexOf('carpent') !== -1 || lower.indexOf('furnit') !== -1) return 'carpenter';
    if (lower.indexOf('pest') !== -1) return 'pest_control';
    if (lower.indexOf('paint') !== -1) return 'format_paint';
    if (lower.indexOf('water') !== -1 || lower.indexOf('ro') !== -1) return 'water_drop';
    return 'home_repair_service';
  }

  function getInitials(name) {
    var parts = (name || 'UC').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* =========================================================
     NAVIGATION & SCREEN SWITCHING
     ========================================================= */

  function hideAllHelpSubpages() {
    state.activeHelpSubpage = null;
    HELP_SUBPAGES.forEach(function (sub) {
      var el = document.getElementById('screen-help-' + sub);
      if (el) el.classList.add('hidden');
    });
  }

  function updateStageHeader(labelText, isLockActive) {
    var stageLabel = document.getElementById('phone-stage-label');
    if (stageLabel) stageLabel.textContent = labelText;

    var lockBtn = document.getElementById('lock-screen-reset-btn');
    if (lockBtn) lockBtn.classList.toggle('is-lock-active', !!isLockActive);
  }

  function applyViewportTheme(mode) {
    var viewport = document.getElementById('phone-viewport');
    var statusBar = document.getElementById('phone-status-bar');
    var bottomNav = document.getElementById('phone-bottom-nav');
    var toast = document.getElementById('phone-toast');

    viewport.classList.remove('bg-[#0B0D14]', 'bg-dark-surface', 'bg-light-surface');
    statusBar.classList.remove('bg-[#0B0D14]', 'text-white', 'bg-dark-surface', 'text-dark-on-surface', 'bg-light-surface', 'text-light-on-surface');

    if (mode === 'lock') {
      viewport.classList.add('bg-[#0B0D14]');
      statusBar.classList.add('bg-[#0B0D14]', 'text-white');
      bottomNav.classList.add('hidden');
      toast.classList.add('bottom-6');
      toast.classList.remove('bottom-20');
    } else if (mode === 'dark') {
      viewport.classList.add('bg-dark-surface');
      statusBar.classList.add('bg-dark-surface', 'text-dark-on-surface');
      bottomNav.classList.add('hidden');
      toast.classList.add('bottom-6');
      toast.classList.remove('bottom-20');
    } else {
      viewport.classList.add('bg-light-surface');
      statusBar.classList.add('bg-light-surface', 'text-light-on-surface');
      bottomNav.classList.remove('hidden');
      toast.classList.remove('bottom-6');
      toast.classList.add('bottom-20');
    }
  }

  function switchScreen(screenId, withAppOpenAnim) {
    closeSheet();
    hideAllHelpSubpages();
    state.activeScreen = screenId;

    var screens = ['lock', 'optin', 'hub', 'help'];
    screens.forEach(function (id) {
      var el = document.getElementById('screen-' + id);
      if (el) {
        var isTarget = id === screenId;
        el.classList.toggle('hidden', !isTarget);
        el.classList.remove('app-open-anim');
        if (isTarget && withAppOpenAnim) {
          void el.offsetWidth;
          el.classList.add('app-open-anim');
        }
      }

      var card = document.getElementById('step-card-' + id);
      if (card) {
        var active = id === screenId;
        card.classList.toggle('is-active', active);
        card.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    });

    if (screenId === 'lock') {
      applyViewportTheme('lock');
      updateStageHeader('Screen 0 · iOS Lock Screen', true);
    } else if (screenId === 'optin') {
      applyViewportTheme('dark');
      updateStageHeader('Step 3 · Post-Rating Opt-In', false);
    } else if (screenId === 'hub') {
      applyViewportTheme('light');
      updateStageHeader('Step 2 · UC Home Help Hub', false);
    } else {
      applyViewportTheme('light');
      updateStageHeader('Step 1 · Help Tab', false);
    }
  }

  function openLockScreen() {
    restoreLockNotification(true);
    switchScreen('lock', false);
  }

  function openAppFromLock(targetScreen) {
    switchScreen(targetScreen || 'help', true);
  }

  function dismissLockNotification() {
    var card = document.getElementById('lock-notification-card');
    var replay = document.getElementById('lock-replay-wrap');
    if (!card || card.classList.contains('hidden')) return;

    if (state.lockDismissTimer) {
      clearTimeout(state.lockDismissTimer);
      state.lockDismissTimer = null;
    }

    card.classList.remove('lock-notif-enter');
    card.classList.add('is-dismissing');
    state.lockNotifDismissed = true;

    state.lockDismissTimer = setTimeout(function () {
      card.classList.add('hidden');
      card.classList.remove('is-dismissing');
      if (replay) {
        replay.classList.remove('hidden');
        replay.classList.add('lock-notif-enter');
      }
      state.lockDismissTimer = null;
    }, 240);
  }

  function restoreLockNotification(silent) {
    var card = document.getElementById('lock-notification-card');
    var replay = document.getElementById('lock-replay-wrap');
    if (state.lockDismissTimer) {
      clearTimeout(state.lockDismissTimer);
      state.lockDismissTimer = null;
    }

    state.lockNotifDismissed = false;
    if (replay) {
      replay.classList.add('hidden');
      replay.classList.remove('lock-notif-enter');
    }
    if (card) {
      card.classList.remove('hidden', 'is-dismissing', 'lock-notif-enter');
      if (!silent) {
        void card.offsetWidth;
        card.classList.add('lock-notif-enter');
      }
    }
  }

  function openHelpSubpage(subpageId) {
    if (HELP_SUBPAGES.indexOf(subpageId) === -1) return;
    closeSheet();
    state.activeScreen = 'help';
    state.activeHelpSubpage = subpageId;

    ['lock', 'optin', 'hub', 'help'].forEach(function (id) {
      var el = document.getElementById('screen-' + id);
      if (el) el.classList.add('hidden');

      var card = document.getElementById('step-card-' + id);
      if (card) {
        var active = id === 'help';
        card.classList.toggle('is-active', active);
        card.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    });

    HELP_SUBPAGES.forEach(function (sub) {
      var el = document.getElementById('screen-help-' + sub);
      if (el) {
        el.classList.toggle('hidden', sub !== subpageId);
        if (sub === subpageId) el.scrollTop = 0;
      }
    });

    applyViewportTheme('light');
    var titles = {
      orders: 'Help · Past Orders',
      addresses: 'Help · Saved Addresses',
      payments: 'Help · Payments & Refunds',
      faqs: 'Help · FAQs'
    };
    updateStageHeader(titles[subpageId] || 'Step 1 · Help Tab', false);
  }

  function ensureOptInScreen() {
    if (state.activeScreen !== 'optin' || state.activeHelpSubpage !== null) {
      switchScreen('optin');
    }
  }

  function toggleHubAndHelp() {
    if (state.activeScreen === 'help' && state.activeHelpSubpage !== null) {
      switchScreen('help');
    } else if (state.activeScreen === 'hub') {
      switchScreen('help');
    } else {
      switchScreen('hub');
    }
  }

  /* =========================================================
     RENDERING: SCREEN 1 (POST-RATING OPT-IN) & LEFT CONTROLS
     ========================================================= */

  function renderBookingAndOptIn() {
    var effective = getEffectiveBooking(state.booking);
    var category = effective.category;
    var proName = effective.proName;
    var stars = effective.rating;
    var selectedRating = state.booking.rating;
    var eligible = stars >= 3;

    // Screen 3 (Post-Rating Opt-In) completed job card
    document.getElementById('job-category-title').textContent = category;
    document.getElementById('job-pro-name').textContent = 'Your Pro: ' + proName;
    document.getElementById('job-rating-label').textContent = stars + (stars === 1 ? ' Star' : ' Stars');
    document.getElementById('job-rating-stars').setAttribute('aria-label', stars + ' out of 5 stars');
    document.getElementById('rating-status-text').textContent =
      stars + '/5 · ' + (eligible ? 'Incident-free' : 'Needs support');

    // Update fallback icon/initials
    document.getElementById('job-pro-fallback-icon').textContent = getCategoryIcon(category);
    document.getElementById('job-pro-initials').textContent = getInitials(proName);
    var photo = document.getElementById('job-pro-photo');
    if (photo) {
      photo.alt = proName + ', Urban Company ' + category.toLowerCase() + ' specialist';
    }

    // Update job card mini-stars and interactive rating strip stars
    var ratingButtons = document.querySelectorAll('#rating-buttons button');
    var jobStars = document.querySelectorAll('#job-rating-stars span');

    for (var i = 0; i < 5; i++) {
      var filled = i < stars;
      var btnIcon = ratingButtons[i].querySelector('span');
      btnIcon.style.fontVariationSettings = filled ? "'FILL' 1" : "'FILL' 0";
      ratingButtons[i].classList.toggle('text-rating-gold', filled);
      ratingButtons[i].classList.toggle('text-dark-on-surface-variant', !filled);

      jobStars[i].style.fontVariationSettings = filled ? "'FILL' 1" : "'FILL' 0";
      jobStars[i].classList.toggle('text-dark-on-surface-variant', !filled);
    }

    // Toggle 3-5★ Opt-In Sheet vs 1-2★ Low-Rating Support Sheet
    document.getElementById('optin-sheet').classList.toggle('hidden', !eligible);
    document.getElementById('low-rating-sheet').classList.toggle('hidden', eligible);

    // Update Add to My List button state
    var isCurrentSaved = state.bookingSavedKey === getBookingKey(state.booking);
    var addBtn = document.getElementById('add-to-list-btn');
    var addLabel = document.getElementById('add-btn-label');
    var addIcon = document.getElementById('add-btn-icon');
    var secondaryLabel = document.getElementById('optin-secondary-label');

    if (isCurrentSaved) {
      addLabel.textContent = 'Added to My List';
      addIcon.classList.remove('hidden');
      addBtn.classList.remove('bg-light-primary', 'hover:bg-light-primary-container');
      addBtn.classList.add('bg-success', 'hover:bg-success');
      secondaryLabel.textContent = 'Open UC Home Help Hub';
    } else {
      addLabel.textContent = 'Add to My List';
      addIcon.classList.add('hidden');
      addBtn.classList.add('bg-light-primary', 'hover:bg-light-primary-container');
      addBtn.classList.remove('bg-success', 'hover:bg-success');
      secondaryLabel.textContent = 'Skip';
    }

    // Sync Left Panel Star Controls & Gate Badge (neutral until user selects a star)
    var controlStars = document.querySelectorAll('#control-star-buttons .control-star-btn');
    for (var j = 0; j < controlStars.length; j++) {
      var val = j + 1;
      var isFilled = selectedRating !== null && val <= selectedRating;
      var isSelected = selectedRating !== null && val === selectedRating;
      controlStars[j].classList.toggle('is-filled', isFilled);
      controlStars[j].classList.toggle('is-selected', isSelected);
      controlStars[j].setAttribute('aria-checked', isSelected ? 'true' : 'false');
    }

    var gateBadge = document.getElementById('control-gate-badge');
    var gateAlert = document.getElementById('low-rating-gate-alert');
    var helpSaveBtn = document.getElementById('help-save-btn');
    var helpLowAlert = document.getElementById('help-low-rating-alert');
    var isLowRatingBlocked = selectedRating !== null && selectedRating < 3;

    if (selectedRating === null) {
      gateBadge.textContent = 'Select 1–5★ to preview gate';
      gateBadge.className =
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm tabular-nums';
    } else if (selectedRating >= 3) {
      gateBadge.textContent = selectedRating + '/5 · Eligible for My List';
      gateBadge.className =
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums';
    } else {
      gateBadge.textContent = selectedRating + '/5 · Cannot add to My List';
      gateBadge.className =
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF4ED] border border-[#E07A3F] text-[#D96B27] font-label text-label-sm tabular-nums';
    }

    if (gateAlert) {
      gateAlert.classList.toggle('hidden', !isLowRatingBlocked);
    }

    if (helpLowAlert) {
      helpLowAlert.classList.toggle('hidden', !isLowRatingBlocked);
    }

    if (helpSaveBtn) {
      if (isLowRatingBlocked) {
        helpSaveBtn.setAttribute('aria-disabled', 'true');
        helpSaveBtn.className =
          'px-gutter-md py-1.5 rounded-md bg-[#E5E7EB] border border-[#D1D5DB] text-[#6B7280] font-label text-label-md cursor-not-allowed shrink-0 transition-colors duration-state-change';
      } else {
        helpSaveBtn.removeAttribute('aria-disabled');
        helpSaveBtn.className =
          'px-gutter-md py-1.5 rounded-md bg-[#111827] text-white font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111827]';
      }
    }
  }

  /* =========================================================
     RENDERING: SCREEN 2 (HUB) & SCREEN 3 (HELP TAB) SAVED STATE
     ========================================================= */

  var DEFAULT_HELP_SAVE_NAME = 'Kitchen Plumbing · Rajesh K.';

  function getSavedItemTitle(item) {
    return item.savedName ? item.savedName : item.category + ' · ' + item.proName;
  }

  function getSavedItemShortLabel(item) {
    return item.savedName ? item.savedName : item.proName;
  }

  function renderSavedLists() {
    var hubContainer = document.getElementById('hub-saved-list');
    var helpCount = document.getElementById('help-saved-count');
    var helpPreview = document.getElementById('help-saved-preview');
    var leftCountText = document.getElementById('left-saved-count-text');

    var count = state.savedList.length;
    helpCount.textContent = count + ' Saved';
    leftCountText.textContent = count + ' saved in My List';

    // Help Tab preview string: "Rajesh K. (5.0★) · Suresh M. (4.0★) · Amit V. (3.0★)"
    helpPreview.textContent =
      count === 0
        ? 'No saved services yet'
        : state.savedList
            .map(function (item) {
              return getSavedItemShortLabel(item) + ' (' + Number(item.rating).toFixed(1) + '★)';
            })
            .join(' · ');

    // Empty state if all saved items are deleted
    if (count === 0) {
      hubContainer.innerHTML =
        '<div class="rounded-lg bg-[#F4F5F7] border border-light-outline-variant p-6 flex flex-col items-center text-center gap-3">' +
          '<div class="w-10 h-10 rounded-full bg-white border border-light-outline-variant flex items-center justify-center text-[#6B7280]">' +
            '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">bookmark_border</span>' +
          '</div>' +
          '<div class="flex flex-col gap-1">' +
            '<h3 class="font-title text-title-sm text-[#111827]">No saved services yet</h3>' +
            '<p class="font-body text-body-sm text-light-on-surface-variant">Save a completed 3–5★ service from Help or Post-Rating Opt-In to keep trusted pros handy.</p>' +
          '</div>' +
          '<button type="button" onclick="switchScreen(\'help\')" class="mt-1 px-4 py-2 rounded-md bg-[#111827] text-white font-label text-label-md hover:bg-[#27272A] transition-colors duration-state-change">Back to Help</button>' +
        '</div>';
      return;
    }

    // Hub stacked cards
    hubContainer.innerHTML = state.savedList
      .map(function (item) {
        var icon = getCategoryIcon(item.savedName || item.category);
        var ratingText = Number(item.rating).toFixed(1);
        var displayTitle = getSavedItemTitle(item);
        var badgeHtml =
          '<div class="flex items-center gap-1.5 shrink-0">' +
            '<span class="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">Saved</span>' +
            '<button type="button" onclick="deleteSavedItem(\'' + escapeHtml(item.id) + '\')" aria-label="Remove ' + escapeHtml(displayTitle) + ' from My List" title="Remove from My List" class="w-7 h-7 rounded-full flex items-center justify-center text-[#6B7280] hover:text-[#DC2626] hover:bg-red-50 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]">' +
              '<span class="material-symbols-outlined text-[17px]" aria-hidden="true">delete_outline</span>' +
            '</button>' +
          '</div>';

        return (
          '<article class="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-md">' +
            '<div class="flex items-start justify-between gap-gutter-sm">' +
              '<div class="flex items-center gap-gutter-md min-w-0">' +
                '<div class="w-10 h-10 rounded-full bg-light-surface-container-low flex items-center justify-center shrink-0">' +
                  '<span class="material-symbols-outlined text-[20px] text-light-on-surface" aria-hidden="true">' + escapeHtml(icon) + '</span>' +
                '</div>' +
                '<div class="flex flex-col min-w-0">' +
                  '<h3 class="font-title text-title-sm text-light-on-surface truncate" data-design-text-token="title-sm">' +
                    escapeHtml(displayTitle) +
                  '</h3>' +
                  '<p class="font-body text-body-sm text-light-on-surface-variant tabular-nums" data-design-text-token="body-sm">' +
                    ratingText + ' ★ incident-free · ' + escapeHtml(item.recency) +
                  '</p>' +
                '</div>' +
              '</div>' +
              badgeHtml +
            '</div>' +
            '<div class="flex items-center justify-end gap-gutter-sm">' +
              '<button type="button" onclick="openChatSheet(\'' + escapeHtml(item.id) + '\')" class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md hover:border-light-primary transition-colors duration-state-change ease-state-change">' +
                '<span class="material-symbols-outlined text-[15px]" aria-hidden="true">chat_bubble_outline</span>' +
                '<span data-design-text-token="label-md">Live Chat</span>' +
              '</button>' +
              '<button type="button" onclick="openRebookSheet(\'' + escapeHtml(item.id) + '\')" class="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container transition-colors duration-state-change ease-state-change">' +
                '<span data-design-text-token="label-md">Rebook</span>' +
              '</button>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function deleteSavedItem(itemId) {
    var idx = -1;
    for (var i = 0; i < state.savedList.length; i++) {
      if (state.savedList[i].id === itemId) {
        idx = i;
        break;
      }
    }
    if (idx === -1) return;

    var removed = state.savedList.splice(idx, 1)[0];
    state.lastDeletedItem = { item: removed, index: idx };
    state.bookingSavedKey = null;

    renderBookingAndOptIn();
    renderSavedLists();
    showPhoneToast('Removed from My List', { allowUndo: true });
  }

  function undoDeleteSavedItem() {
    if (!state.lastDeletedItem) return;

    var restored = state.lastDeletedItem.item;
    var insertAt = Math.min(state.lastDeletedItem.index, state.savedList.length);
    state.savedList.splice(insertAt, 0, restored);
    state.lastDeletedItem = null;

    renderSavedLists();
    showPhoneToast('Restored to My List');
  }

  function saveNameFromHelp(event) {
    if (event) event.preventDefault();
    if (state.booking.rating !== null && state.booking.rating < 3) {
      handleBlockedSaveAttempt();
      return;
    }

    var input = document.getElementById('help-save-name-input');
    if (!input) return;

    var enteredName = (input.value || '').trim();
    if (!enteredName) {
      input.focus();
      showPhoneToast('Enter a name to save to My List');
      return;
    }

    var effective = getEffectiveBooking(state.booking);
    var rating = effective.rating >= 3 ? effective.rating : 5;

    var existingIndex = -1;
    for (var i = 0; i < state.savedList.length; i++) {
      if (getSavedItemTitle(state.savedList[i]).toLowerCase() === enteredName.toLowerCase()) {
        existingIndex = i;
        break;
      }
    }

    if (existingIndex !== -1) {
      var existing = state.savedList.splice(existingIndex, 1)[0];
      existing.savedName = enteredName;
      existing.rating = rating;
      existing.recency = 'Just now';
      existing.justAdded = true;
      state.savedList.unshift(existing);
    } else {
      state.savedList.unshift({
        id: 'saved-' + Date.now(),
        savedName: enteredName,
        category: enteredName,
        proName: effective.proName,
        rating: rating,
        recency: 'Just now',
        justAdded: true
      });
    }

    input.value = '';
    renderSavedLists();
    switchScreen('hub', true);

    var savedHeading = document.getElementById('recent-saved-heading');
    if (savedHeading && typeof savedHeading.scrollIntoView === 'function') {
      setTimeout(function () {
        savedHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    showPhoneToast('Saved "' + enteredName + '" to My List');
  }

  /* =========================================================
     USER ACTIONS: BOOKING CONTROLS & OPT-IN
     ========================================================= */

  function handleBlockedSaveAttempt() {
    showPhoneToast('Cannot add to My List — 3–5★ ratings only', {
      variant: 'warning',
      duration: 3400
    });
  }

  function hidePhoneToast() {
    var toast = document.getElementById('phone-toast');
    if (toast) toast.classList.add('hidden');
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
      state.toastTimer = null;
    }
  }

  function updateBookingRating(stars) {
    state.booking.rating = stars;
    ensureOptInScreen();
    renderBookingAndOptIn();

    if (stars < 3) {
      handleBlockedSaveAttempt();
    } else {
      hidePhoneToast();
    }
  }

  function updateBookingCategory(value) {
    state.booking.category = value;
    ensureOptInScreen();
    renderBookingAndOptIn();
  }

  function updateBookingProName(value) {
    state.booking.proName = value;
    ensureOptInScreen();
    renderBookingAndOptIn();
  }

  function confirmAddBooking() {
    var effective = getEffectiveBooking(state.booking);
    if (effective.rating < 3) {
      handleBlockedSaveAttempt();
      return;
    }

    var customInput = document.getElementById('optin-custom-name-input');
    var customName = customInput ? (customInput.value || '').trim() : '';

    var category = effective.category;
    var proName = effective.proName;
    var rating = effective.rating;
    var targetTitle = customName || category + ' · ' + proName;

    var existingIndex = -1;
    for (var i = 0; i < state.savedList.length; i++) {
      if (getSavedItemTitle(state.savedList[i]).toLowerCase() === targetTitle.toLowerCase()) {
        existingIndex = i;
        break;
      }
    }

    if (existingIndex !== -1) {
      var existing = state.savedList.splice(existingIndex, 1)[0];
      if (customName) existing.savedName = customName;
      existing.category = category;
      existing.proName = proName;
      existing.rating = rating;
      existing.recency = 'Just now';
      existing.justAdded = true;
      state.savedList.unshift(existing);
    } else {
      var newItem = {
        id: 'saved-' + Date.now(),
        category: category,
        proName: proName,
        rating: rating,
        recency: 'Just now',
        justAdded: true
      };
      if (customName) newItem.savedName = customName;
      state.savedList.unshift(newItem);
    }

    if (customInput) customInput.value = '';
    state.lastDeletedItem = null;
    state.bookingSavedKey = null;
    renderBookingAndOptIn();
    renderSavedLists();

    // Navigate directly to the Saved List ("My List") page on UC Home Help Hub
    switchScreen('hub', true);
    var savedHeading = document.getElementById('recent-saved-heading');
    if (savedHeading && typeof savedHeading.scrollIntoView === 'function') {
      setTimeout(function () {
        savedHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
    showPhoneToast('Added to My List');
  }

  function handleOptInSecondary() {
    var isCurrentSaved = state.bookingSavedKey === getBookingKey(state.booking);
    if (isCurrentSaved) {
      switchScreen('hub');
    } else {
      showPhoneToast('Skipped for now');
    }
  }

  function restartDemo() {
    closeSheet();
    toggleCategoryDropdown(false);
    state.booking = clone(DEFAULT_BOOKING);
    state.bookingSavedKey = null;
    state.savedList = clone(INITIAL_SAVED_LIST);
    state.lastDeletedItem = null;
    state.addresses = clone(INITIAL_ADDRESSES);
    state.chatHistories = {};
    state.activeChatItemId = null;
    state.selectedRebookSlot = 'Today, 5:00 PM';

    document.getElementById('control-category-input').value = '';
    document.getElementById('control-pro-input').value = '';
    var optInCustomInput = document.getElementById('optin-custom-name-input');
    if (optInCustomInput) optInCustomInput.value = '';
    var helpSaveInput = document.getElementById('help-save-name-input');
    if (helpSaveInput) helpSaveInput.value = DEFAULT_HELP_SAVE_NAME;

    renderBookingAndOptIn();
    renderSavedLists();
    renderAddresses();
    resetFaqs();
    openLockScreen();
    showPhoneToast('Demo reset to Lock Screen');
  }

  /* =========================================================
     COMBOBOX: SERVICE CATEGORY DROPDOWN + INPUT
     ========================================================= */

  function renderCategoryDropdown(filterText) {
    var menu = document.getElementById('category-dropdown-menu');
    var query = (filterText || '').trim().toLowerCase();
    var matches = SERVICE_CATEGORIES.filter(function (cat) {
      return !query || cat.toLowerCase().indexOf(query) !== -1;
    });

    if (matches.length === 0) {
      menu.innerHTML =
        '<div class="px-3 py-2 font-body text-body-sm text-light-on-surface-variant">Using custom category: "' +
        escapeHtml(filterText) +
        '"</div>';
      return;
    }

    menu.innerHTML = matches
      .map(function (cat) {
        var active = cat.toLowerCase() === (state.booking.category || '').trim().toLowerCase();
        return (
          '<button type="button" role="option" aria-selected="' +
          (active ? 'true' : 'false') +
          '" data-cat="' +
          escapeHtml(cat) +
          '" onclick="selectCategoryOption(this.getAttribute(\'data-cat\'))" class="w-full text-left px-3 py-2 font-body text-body-md flex items-center justify-between hover:bg-light-surface-container-low transition-colors ' +
          (active ? 'bg-light-surface-container-low font-semibold text-light-primary' : 'text-light-on-surface') +
          '">' +
            '<span>' + escapeHtml(cat) + '</span>' +
            (active ? '<span class="material-symbols-outlined text-[16px] text-light-primary">check</span>' : '') +
          '</button>'
        );
      })
      .join('');
  }

  function toggleCategoryDropdown(forceOpen) {
    var menu = document.getElementById('category-dropdown-menu');
    var input = document.getElementById('control-category-input');
    var isHidden = menu.classList.contains('hidden');
    var open = typeof forceOpen === 'boolean' ? forceOpen : isHidden;

    if (open) {
      ensureOptInScreen();
      renderCategoryDropdown('');
      menu.classList.remove('hidden');
      input.setAttribute('aria-expanded', 'true');
    } else {
      menu.classList.add('hidden');
      input.setAttribute('aria-expanded', 'false');
    }
  }

  function selectCategoryOption(category) {
    var input = document.getElementById('control-category-input');
    input.value = category;
    updateBookingCategory(category);
    toggleCategoryDropdown(false);
  }

  /* =========================================================
     IN-PHONE INTERACTIVE SHEETS
     ========================================================= */

  function openSheet(titleText, descText, bodyHtml) {
    if (state.callTimer) {
      clearTimeout(state.callTimer);
      state.callTimer = null;
    }
    var backdrop = document.getElementById('action-sheet-backdrop');
    document.getElementById('sheet-title').textContent = titleText;
    document.getElementById('sheet-desc').textContent = descText;
    document.getElementById('sheet-body').innerHTML = bodyHtml;
    backdrop.classList.remove('hidden');
  }

  function closeSheet() {
    if (state.callTimer) {
      clearTimeout(state.callTimer);
      state.callTimer = null;
    }
    state.activeChatItemId = null;
    document.getElementById('action-sheet-backdrop').classList.add('hidden');
  }

  // 1. Per-Card Live Chat Sheet (with working input & simulated replies)
  function findSavedItem(itemId) {
    for (var i = 0; i < state.savedList.length; i++) {
      if (state.savedList[i].id === itemId) return state.savedList[i];
    }
    for (var j = 0; j < INITIAL_SAVED_LIST.length; j++) {
      if (INITIAL_SAVED_LIST[j].id === itemId) return INITIAL_SAVED_LIST[j];
    }
    return null;
  }

  function getOrCreateChatHistory(item) {
    if (!state.chatHistories[item.id]) {
      state.chatHistories[item.id] = [
        {
          sender: 'agent',
          text: 'Hi! How can we help with ' + getSavedItemTitle(item) + ' today?',
          time: 'Now'
        }
      ];
    }
    return state.chatHistories[item.id];
  }

  function openChatSheet(itemId) {
    var item = findSavedItem(itemId);
    if (!item) return;

    state.activeChatItemId = item.id;
    var contextLabel = getSavedItemTitle(item);
    var shortLabel = getSavedItemShortLabel(item);
    getOrCreateChatHistory(item);

    var html =
      '<div id="chat-messages-box" class="flex flex-col gap-2 max-h-[240px] overflow-y-auto pr-1 py-1"></div>' +
      '<div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">' +
        '<button type="button" data-quick-chat="' + escapeHtml('Is ' + shortLabel + ' available today?') + '" onclick="sendQuickChat(this.getAttribute(\'data-quick-chat\'))" class="shrink-0 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary transition-colors">Available today?</button>' +
        '<button type="button" data-quick-chat="' + escapeHtml('Quick follow-up on my recent ' + item.category.toLowerCase()) + '" onclick="sendQuickChat(this.getAttribute(\'data-quick-chat\'))" class="shrink-0 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary transition-colors">Follow-up question</button>' +
        '<button type="button" data-quick-chat="Can I get a quick estimate?" onclick="sendQuickChat(this.getAttribute(\'data-quick-chat\'))" class="shrink-0 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface hover:border-light-primary transition-colors">Quick estimate</button>' +
      '</div>' +
      '<form onsubmit="handleChatSubmit(event)" class="flex items-center gap-2 pt-1">' +
        '<input id="chat-message-input" type="text" placeholder="Type a message..." autocomplete="off" class="flex-1 rounded-full border border-light-outline-variant bg-light-surface-container-low px-3.5 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary">' +
        '<button type="submit" aria-label="Send message" class="w-9 h-9 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 hover:bg-light-primary-container transition-colors">' +
          '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>' +
        '</button>' +
      '</form>';

    openSheet(
      'In-App Live Chat — ' + shortLabel,
      'Connected to your saved ' + contextLabel + ' history. Specialist joins in under 1 minute.',
      html
    );

    renderChatMessages(item.id);
    var input = document.getElementById('chat-message-input');
    if (input) input.focus();
  }

  function renderChatMessages(itemId) {
    var box = document.getElementById('chat-messages-box');
    if (!box) return;

    var messages = state.chatHistories[itemId] || [];
    box.innerHTML = messages
      .map(function (msg) {
        if (msg.sender === 'user') {
          return (
            '<div class="flex flex-col items-end gap-0.5">' +
              '<div class="max-w-[85%] rounded-lg rounded-br-[4px] bg-light-primary text-light-on-primary px-3 py-2 font-body text-body-sm">' +
                escapeHtml(msg.text) +
              '</div>' +
              '<span class="font-body text-[10px] text-light-on-surface-variant px-1">' + escapeHtml(msg.time) + '</span>' +
            '</div>'
          );
        }
        return (
          '<div class="flex flex-col items-start gap-0.5">' +
            '<div class="max-w-[88%] rounded-lg rounded-bl-[4px] bg-light-surface-container-low border border-light-outline-variant/60 text-light-on-surface px-3 py-2 font-body text-body-sm">' +
              escapeHtml(msg.text) +
            '</div>' +
            '<span class="font-body text-[10px] text-light-on-surface-variant px-1">UC Home Help · ' + escapeHtml(msg.time) + '</span>' +
          '</div>'
        );
      })
      .join('');

    box.scrollTop = box.scrollHeight;
  }

  function buildSimulatedReply(item, userText) {
    var lower = userText.toLowerCase();
    var title = getSavedItemTitle(item);
    if (lower.indexOf('avail') !== -1 || lower.indexOf('today') !== -1 || lower.indexOf('slot') !== -1) {
      return item.proName + ' has an open slot today at 5:00 PM or tomorrow at 10:00 AM. Would you like me to hold one for ' + title + '?';
    }
    if (lower.indexOf('price') !== -1 || lower.indexOf('cost') !== -1 || lower.indexOf('estim') !== -1 || lower.indexOf('quote') !== -1) {
      return 'Standard UC rate-card pricing applies for ' + title + ' with no extra visit fee if you proceed. I can lock in your slot whenever you are ready.';
    }
    if (lower.indexOf('follow') !== -1 || lower.indexOf('leak') !== -1 || lower.indexOf('issue') !== -1) {
      return 'Got it — I have pulled up your saved ' + title + ' history. A Home Help specialist can arrange a quick check-in or rebook right away.';
    }
    return 'Thanks for reaching out! Your message is linked to ' + title + '. Tap Rebook anytime to schedule directly.';
  }

  function sendChatMessage(text) {
    var trimmed = (text || '').trim();
    if (!trimmed || !state.activeChatItemId) return;

    var itemId = state.activeChatItemId;
    var item = findSavedItem(itemId);
    if (!item) return;

    var history = getOrCreateChatHistory(item);
    history.push({ sender: 'user', text: trimmed, time: 'Just now' });
    renderChatMessages(itemId);

    setTimeout(function () {
      history.push({
        sender: 'agent',
        text: buildSimulatedReply(item, trimmed),
        time: 'Just now'
      });
      if (state.activeChatItemId === itemId) {
        renderChatMessages(itemId);
      }
    }, 450);
  }

  function handleChatSubmit(event) {
    event.preventDefault();
    var input = document.getElementById('chat-message-input');
    if (!input) return;
    var text = input.value;
    input.value = '';
    sendChatMessage(text);
  }

  function sendQuickChat(text) {
    sendChatMessage(text);
  }

  // 2. Per-Card Rebook Confirmation Sheet
  function openRebookSheet(itemId) {
    var item = findSavedItem(itemId);
    if (!item) return;

    var slots = ['Today, 2:00 PM', 'Today, 5:00 PM', 'Tomorrow, 10:00 AM'];
    if (slots.indexOf(state.selectedRebookSlot) === -1) {
      state.selectedRebookSlot = slots[1];
    }

    var slotButtons = slots
      .map(function (slot) {
        var active = slot === state.selectedRebookSlot;
        return (
          '<button type="button" data-rebook-slot="' + escapeHtml(slot) + '" onclick="selectRebookSlot(\'' + escapeHtml(slot) + '\')" class="rebook-slot-btn px-3 py-2 rounded-md border font-label text-label-sm transition-colors ' +
          (active
            ? 'bg-light-primary text-light-on-primary border-light-primary'
            : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary') +
          '">' +
            escapeHtml(slot) +
          '</button>'
        );
      })
      .join('');

    var html =
      '<div class="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3 flex items-center gap-3">' +
        '<div class="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center shrink-0">' +
          '<span class="material-symbols-outlined text-[20px] text-light-on-surface">' + escapeHtml(getCategoryIcon(item.savedName || item.category)) + '</span>' +
        '</div>' +
        '<div class="flex flex-col">' +
          '<span class="font-title text-title-sm text-light-on-surface">' + escapeHtml(getSavedItemTitle(item)) + '</span>' +
          '<span class="font-body text-body-sm text-light-on-surface-variant tabular-nums">Preferred Pro: ' + escapeHtml(item.proName) + ' · ' + Number(item.rating).toFixed(1) + '★</span>' +
        '</div>' +
      '</div>' +
      '<div class="flex flex-col gap-1.5">' +
        '<span class="font-label text-label-md text-light-on-surface">Choose preferred arrival slot</span>' +
        '<div class="grid grid-cols-3 gap-2">' + slotButtons + '</div>' +
      '</div>' +
      '<div class="flex items-center justify-between rounded-md bg-light-surface-container-low px-3 py-2 text-body-sm">' +
        '<span class="text-light-on-surface-variant">Saved address</span>' +
        '<span class="font-label text-label-md text-light-on-surface">Home · Saved primary</span>' +
      '</div>' +
      '<button type="button" onclick="confirmRebook(\'' + escapeHtml(item.id) + '\')" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">Confirm Rebooking</button>';

    openSheet(
      'Quick Rebook',
      'Standard Urban Company pricing with your previously rated pro requested.',
      html
    );
  }

  function selectRebookSlot(slot) {
    state.selectedRebookSlot = slot;
    var btns = document.querySelectorAll('.rebook-slot-btn');
    for (var i = 0; i < btns.length; i++) {
      var isMatch = btns[i].getAttribute('data-rebook-slot') === slot;
      btns[i].className =
        'rebook-slot-btn px-3 py-2 rounded-md border font-label text-label-sm transition-colors ' +
        (isMatch
          ? 'bg-light-primary text-light-on-primary border-light-primary'
          : 'bg-light-surface-container-low text-light-on-surface border-light-outline-variant hover:border-light-primary');
    }
  }

  function confirmRebook(itemId) {
    var item = findSavedItem(itemId);
    if (!item) return;

    var title = getSavedItemTitle(item);
    var bookingRef = '#UC-' + (4100 + Math.floor(Math.random() * 5000));
    var confirmedHtml =
      '<div class="rounded-lg bg-success-container text-on-success-container p-4 flex flex-col gap-2">' +
        '<div class="flex items-center gap-2">' +
          '<span class="material-symbols-outlined text-[22px] text-success" style="font-variation-settings: \'FILL\' 1;">check_circle</span>' +
          '<span class="font-title text-title-md">Rebooking Confirmed</span>' +
        '</div>' +
        '<p class="font-body text-body-sm">' +
          escapeHtml(title) + ' scheduled for <strong>' + escapeHtml(state.selectedRebookSlot) + '</strong>.' +
        '</p>' +
        '<span class="font-mono text-mono-sm opacity-80">Ref ' + bookingRef + ' · In-app tracking ready</span>' +
      '</div>' +
      '<button type="button" onclick="closeSheet()" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">Done</button>';

    openSheet('Booking Confirmed', 'Your request has been sent to Urban Company Home Help.', confirmedHtml);
    showPhoneToast('Rebooked ' + title);
  }

  // 3. View More Services Sheet (CUJ 3)
  function openMoreServicesSheet() {
    var categories = [
      { name: 'Carpentry & Furniture', icon: 'carpenter', note: 'Doors, hinges, locks & assembly' },
      { name: 'Pest Control', icon: 'pest_control', note: 'General & kitchen treatment' },
      { name: 'Home Painting', icon: 'format_paint', note: 'Touch-ups & waterproofing' },
      { name: 'RO Water Purifier Service', icon: 'water_drop', note: 'Filter change & TDS check' }
    ];

    var html = categories
      .map(function (c) {
        return (
          '<button type="button" data-name="' +
          escapeHtml(c.name) +
          '" data-note="' +
          escapeHtml(c.note) +
          '" onclick="openServiceTileSheet(this.getAttribute(\'data-name\'), this.getAttribute(\'data-note\'))" class="w-full text-left px-gutter-md py-gutter-md rounded-md bg-light-surface-container-low border border-transparent hover:border-light-primary flex items-center justify-between gap-3 transition-colors">' +
            '<div class="flex items-center gap-3">' +
              '<span class="material-symbols-outlined text-[20px] text-light-on-surface">' + escapeHtml(c.icon) + '</span>' +
              '<div class="flex flex-col">' +
                '<span class="font-title text-title-sm text-light-on-surface">' + escapeHtml(c.name) + '</span>' +
                '<span class="font-body text-body-sm text-light-on-surface-variant">' + escapeHtml(c.note) + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="material-symbols-outlined text-[18px] text-light-on-surface-variant">chevron_right</span>' +
          '</button>'
        );
      })
      .join('');

    openSheet(
      'More Home Services',
      'Additional verified Urban Company categories for your home.',
      html
    );
  }

  // 4. Urgent Electrician Sheet & Service Tile Quick-Book Sheet
  function openUrgentSheet() {
    var html =
      '<button type="button" onclick="closeSheet(); showPhoneToast(\'Priority request: Switch or socket sparking\')" class="w-full text-left px-gutter-md py-gutter-md rounded-md bg-light-surface-container-low border border-transparent hover:border-light-primary text-light-on-surface font-title text-title-sm flex items-center justify-between transition-colors">' +
        '<span>Switch or socket sparking</span>' +
        '<span class="material-symbols-outlined text-[18px] text-light-on-surface-variant">chevron_right</span>' +
      '</button>' +
      '<button type="button" onclick="closeSheet(); showPhoneToast(\'Priority request: MCB / fuse tripping\')" class="w-full text-left px-gutter-md py-gutter-md rounded-md bg-light-surface-container-low border border-transparent hover:border-light-primary text-light-on-surface font-title text-title-sm flex items-center justify-between transition-colors">' +
        '<span>MCB / fuse tripping</span>' +
        '<span class="material-symbols-outlined text-[18px] text-light-on-surface-variant">chevron_right</span>' +
      '</button>';

    openSheet(
      'Electrician / Power',
      'Select the issue for priority arrival.',
      html
    );
  }

  function openServiceTileSheet(serviceName, subtitle) {
    var html =
      '<div class="rounded-md bg-light-surface-container-low p-3 font-body text-body-sm text-light-on-surface-variant">' +
        escapeHtml(subtitle) +
      '</div>' +
      '<button type="button" data-service="' + escapeHtml(serviceName) + '" onclick="closeSheet(); showPhoneToast(\'Booked quick slot for \' + this.getAttribute(\'data-service\'))" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">' +
        'Book ' + escapeHtml(serviceName) +
      '</button>';

    openSheet(serviceName, 'Verified Urban Company pros available in your area.', html);
  }

  function openQuickFixFromHelp() {
    switchScreen('hub');
    openUrgentSheet();
    showPhoneToast('Opening Quick Fix urgent repairs');
  }

  // 5. Call Customer Support Sheet (Hub & Help screens)
  function openCallSupportSheet() {
    var html =
      '<div class="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex items-center gap-3">' +
        '<div class="w-10 h-10 rounded-full bg-light-surface-container-lowest border border-light-outline-variant flex items-center justify-center shrink-0">' +
          '<span class="material-symbols-outlined text-[20px] text-light-primary">support_agent</span>' +
        '</div>' +
        '<div class="flex flex-col">' +
          '<span class="font-title text-title-sm text-light-on-surface">Urban Company Home Help Desk</span>' +
          '<span class="font-body text-body-sm text-light-on-surface-variant">Average wait time: under 30 seconds</span>' +
        '</div>' +
      '</div>' +
      '<button type="button" onclick="startSimulatedCall()" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 hover:bg-light-primary-container transition-colors">' +
        '<span class="material-symbols-outlined text-[18px]">call</span>' +
        '<span>Call Home Help Desk</span>' +
      '</button>';

    openSheet(
      'Call Customer Support',
      'Free in-app voice call with the Urban Company Home Help desk.',
      html
    );
  }

  function startSimulatedCall() {
    var html =
      '<div class="rounded-lg bg-success-container text-on-success-container p-4 flex items-center justify-between gap-3">' +
        '<div class="flex items-center gap-3">' +
          '<span class="w-3 h-3 rounded-full bg-success animate-pulse"></span>' +
          '<div class="flex flex-col">' +
            '<span class="font-title text-title-sm">Connected · UC Home Help Desk</span>' +
            '<span id="call-status-sub" class="font-body text-body-sm opacity-90">In-app voice active · Order history attached</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<button type="button" onclick="closeSheet(); showPhoneToast(\'Call ended\')" class="w-full py-gutter-md rounded-md bg-light-error text-light-on-error font-label text-label-lg hover:opacity-90 transition-opacity">' +
        'End Call' +
      '</button>';

    openSheet('Call Customer Support', 'Speaking with Urban Company Home Help.', html);
    showPhoneToast('Connecting voice call...');
  }

  // 6. Low-Rating Resolution Sheet (1-2★ flow on Step 3)
  function openLowRatingResolutionSheet() {
    var effective = getEffectiveBooking(state.booking);
    var category = effective.category;
    var proName = effective.proName;
    var html =
      '<div class="rounded-md bg-urgent-surface text-on-urgent-surface p-3 font-body text-body-sm">' +
        'Priority issue resolution for <strong>' + escapeHtml(category) + ' · ' + escapeHtml(proName) + '</strong> (' + effective.rating + '★). Opt-in is bypassed.' +
      '</div>' +
      '<button type="button" onclick="startSimulatedCall()" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">Request Priority Callback</button>' +
      '<button type="button" onclick="closeSheet(); switchScreen(\'help\'); showPhoneToast(\'Opened Help Tab for support\')" class="w-full py-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:border-light-primary transition-colors">Go to Help Tab</button>';

    openSheet(
      'Customer Support Resolution',
      'We are sorry this job fell short. Choose how you would like us to help.',
      html
    );
  }

  /* =========================================================
     HELP SUB-PAGES: SAVED ADDRESSES & FAQs
     ========================================================= */

  function renderAddresses() {
    var list = document.getElementById('help-addresses-list');
    if (!list) return;

    list.innerHTML = state.addresses
      .map(function (addr) {
        var defaultBadge = addr.isDefault
          ? '<span class="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">Default</span>'
          : '<button type="button" onclick="setDefaultAddress(\'' + escapeHtml(addr.id) + '\')" class="px-2 py-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant hover:border-light-primary hover:text-light-on-surface transition-colors shrink-0">Set Default</button>';

        var gateHtml = addr.gateNote
          ? '<p class="font-body text-body-sm text-light-on-surface-variant pt-1 flex items-center gap-1.5">' +
              '<span class="material-symbols-outlined text-[15px] text-light-on-surface-variant shrink-0" aria-hidden="true">verified_user</span>' +
              '<span>' + escapeHtml(addr.gateNote) + '</span>' +
            '</p>'
          : '';

        return (
          '<article class="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">' +
            '<div class="flex items-center justify-between gap-gutter-sm">' +
              '<div class="flex items-center gap-2 min-w-0">' +
                '<span class="material-symbols-outlined text-[18px] text-light-primary shrink-0" aria-hidden="true">location_on</span>' +
                '<h2 class="font-title text-title-sm text-light-on-surface truncate">' + escapeHtml(addr.label) + '</h2>' +
              '</div>' +
              defaultBadge +
            '</div>' +
            '<p class="font-body text-body-sm text-light-on-surface leading-relaxed">' + escapeHtml(addr.address) + '</p>' +
            gateHtml +
          '</article>'
        );
      })
      .join('');
  }

  function setDefaultAddress(addrId) {
    state.addresses.forEach(function (addr) {
      addr.isDefault = addr.id === addrId;
    });
    renderAddresses();
    showPhoneToast('Updated default home address');
  }

  function openAddAddressSheet() {
    var html =
      '<form onsubmit="handleAddAddressSubmit(event)" class="flex flex-col gap-3">' +
        '<div class="flex flex-col gap-1">' +
          '<label for="new-addr-label" class="font-label text-label-sm text-light-on-surface">Address Label</label>' +
          '<input id="new-addr-label" type="text" required placeholder="e.g. Office, Studio" class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary">' +
        '</div>' +
        '<div class="flex flex-col gap-1">' +
          '<label for="new-addr-line" class="font-label text-label-sm text-light-on-surface">Full Address</label>' +
          '<input id="new-addr-line" type="text" required placeholder="Flat / House no., Area, City" class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary">' +
        '</div>' +
        '<div class="flex flex-col gap-1">' +
          '<label for="new-addr-gate" class="font-label text-label-sm text-light-on-surface">Entry / Gate Note (Optional)</label>' +
          '<input id="new-addr-gate" type="text" placeholder="e.g. Call at gate / Security approval" class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-low px-3 py-2 font-body text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary">' +
        '</div>' +
        '<button type="submit" class="w-full py-gutter-md rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container transition-colors">Save Address</button>' +
      '</form>';

    openSheet(
      'Add New Address',
      'Save a home location and entry instructions for faster bookings.',
      html
    );
    var labelInput = document.getElementById('new-addr-label');
    if (labelInput) labelInput.focus();
  }

  function handleAddAddressSubmit(event) {
    event.preventDefault();
    var label = (document.getElementById('new-addr-label').value || '').trim();
    var address = (document.getElementById('new-addr-line').value || '').trim();
    var gate = (document.getElementById('new-addr-gate').value || '').trim();
    if (!label || !address) return;

    state.addresses.push({
      id: 'addr-' + Date.now(),
      label: label,
      address: address,
      gateNote: gate ? 'Gate entry: ' + gate : '',
      isDefault: false
    });
    renderAddresses();
    closeSheet();
    showPhoneToast('Saved address: ' + label);
  }

  function toggleFaqItem(btn) {
    var article = btn.closest('.faq-item');
    if (!article) return;
    var answer = article.querySelector('.faq-answer');
    var willOpen = !article.classList.contains('is-open');

    article.classList.toggle('is-open', willOpen);
    btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (answer) answer.classList.toggle('hidden', !willOpen);
  }

  function resetFaqs() {
    var items = document.querySelectorAll('#help-faqs-list .faq-item');
    for (var i = 0; i < items.length; i++) {
      var open = i === 0;
      items[i].classList.toggle('is-open', open);
      var btn = items[i].querySelector('button');
      var ans = items[i].querySelector('.faq-answer');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (ans) ans.classList.toggle('hidden', !open);
    }
  }

  /* =========================================================
     IN-PHONE TOAST
     ========================================================= */

  function showPhoneToast(msg, options) {
    var toast = document.getElementById('phone-toast');
    var icon = document.getElementById('phone-toast-icon');
    var undoBtn = document.getElementById('phone-toast-undo');
    var allowUndo = options && options.allowUndo;
    var isWarning = options && options.variant === 'warning';
    var duration = (options && options.duration) || (allowUndo ? 4500 : 2400);

    document.getElementById('phone-toast-text').textContent = msg;

    toast.classList.remove(
      'bg-light-primary',
      'text-light-on-primary',
      'bg-[#FFF4ED]',
      'text-[#111827]',
      'border',
      'border-[#E07A3F]'
    );

    if (isWarning) {
      toast.classList.add('bg-[#FFF4ED]', 'text-[#111827]', 'border', 'border-[#E07A3F]');
    } else {
      toast.classList.add('bg-light-primary', 'text-light-on-primary');
    }

    if (icon) {
      icon.classList.toggle('hidden', !isWarning);
    }
    if (undoBtn) {
      undoBtn.classList.toggle('hidden', !allowUndo);
    }

    toast.classList.remove('hidden');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      toast.classList.add('hidden');
      if (icon) icon.classList.add('hidden');
      if (undoBtn) undoBtn.classList.add('hidden');
    }, duration);
  }

  /* =========================================================
     EVENT WIRING & INITIALIZATION
     ========================================================= */

  function init() {
    var catInput = document.getElementById('control-category-input');
    var proInput = document.getElementById('control-pro-input');

    catInput.value = DEFAULT_BOOKING.category;
    proInput.value = DEFAULT_BOOKING.proName;

    catInput.addEventListener('input', function (e) {
      updateBookingCategory(e.target.value);
      renderCategoryDropdown(e.target.value);
      document.getElementById('category-dropdown-menu').classList.remove('hidden');
      catInput.setAttribute('aria-expanded', 'true');
    });

    catInput.addEventListener('click', function () {
      ensureOptInScreen();
      renderCategoryDropdown('');
      document.getElementById('category-dropdown-menu').classList.remove('hidden');
      catInput.setAttribute('aria-expanded', 'true');
    });

    catInput.addEventListener('focus', function () {
      ensureOptInScreen();
      renderCategoryDropdown('');
      document.getElementById('category-dropdown-menu').classList.remove('hidden');
      catInput.setAttribute('aria-expanded', 'true');
    });

    proInput.addEventListener('input', function (e) {
      updateBookingProName(e.target.value);
    });

    // Close category dropdown when clicking outside
    document.addEventListener('click', function (e) {
      var menu = document.getElementById('category-dropdown-menu');
      var toggle = document.getElementById('category-dropdown-toggle');
      if (
        !menu.classList.contains('hidden') &&
        e.target !== catInput &&
        !menu.contains(e.target) &&
        !toggle.contains(e.target)
      ) {
        toggleCategoryDropdown(false);
      }
    });

    // Close active sheet on Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeSheet();
        toggleCategoryDropdown(false);
      }
    });

    renderBookingAndOptIn();
    renderSavedLists();
    renderAddresses();
    openLockScreen();
  }

  // Expose handlers for inline HTML event attributes
  window.switchScreen = switchScreen;
  window.openLockScreen = openLockScreen;
  window.openAppFromLock = openAppFromLock;
  window.dismissLockNotification = dismissLockNotification;
  window.restoreLockNotification = restoreLockNotification;
  window.openHelpSubpage = openHelpSubpage;
  window.toggleHubAndHelp = toggleHubAndHelp;
  window.setDefaultAddress = setDefaultAddress;
  window.openAddAddressSheet = openAddAddressSheet;
  window.handleAddAddressSubmit = handleAddAddressSubmit;
  window.toggleFaqItem = toggleFaqItem;
  window.updateBookingRating = updateBookingRating;
  window.confirmAddBooking = confirmAddBooking;
  window.handleBlockedSaveAttempt = handleBlockedSaveAttempt;
  window.saveNameFromHelp = saveNameFromHelp;
  window.deleteSavedItem = deleteSavedItem;
  window.undoDeleteSavedItem = undoDeleteSavedItem;
  window.handleOptInSecondary = handleOptInSecondary;
  window.restartDemo = restartDemo;
  window.toggleCategoryDropdown = toggleCategoryDropdown;
  window.selectCategoryOption = selectCategoryOption;
  window.openChatSheet = openChatSheet;
  window.handleChatSubmit = handleChatSubmit;
  window.sendQuickChat = sendQuickChat;
  window.openRebookSheet = openRebookSheet;
  window.selectRebookSlot = selectRebookSlot;
  window.confirmRebook = confirmRebook;
  window.openMoreServicesSheet = openMoreServicesSheet;
  window.openUrgentSheet = openUrgentSheet;
  window.openServiceTileSheet = openServiceTileSheet;
  window.openQuickFixFromHelp = openQuickFixFromHelp;
  window.openCallSupportSheet = openCallSupportSheet;
  window.startSimulatedCall = startSimulatedCall;
  window.openLowRatingResolutionSheet = openLowRatingResolutionSheet;
  window.closeSheet = closeSheet;
  window.showPhoneToast = showPhoneToast;

  document.addEventListener('DOMContentLoaded', init);
})();
