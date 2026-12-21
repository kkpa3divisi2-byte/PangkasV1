/**
 * BarberFlow — Aplikasi Monitoring Barbershop (4 Menu: Home, Analitik, Profit, Profil)
 * 100% Read-Only terhadap Google Spreadsheet melalui Google Apps Script Bridge.
 */
(function () {
  var AVATAR_STORAGE_KEY = 'barberflow_avatar_id';

  function makeSvgAvatar(bg, hair, shirt, label) {
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">' +
        '<rect width="80" height="80" fill="' + bg + '"/>' +
        '<circle cx="40" cy="31" r="14" fill="#FDE6D8"/>' +
        '<path d="M26 28c0-10 6-16 14-16s14 6 14 16c-3-4-8-6-14-6s-11 2-14 6z" fill="' + hair + '"/>' +
        '<path d="M16 78c2-15 11-22 24-22s22 7 24 22z" fill="' + shirt + '"/>' +
        '<circle cx="35" cy="32" r="1.8" fill="#1E293B"/>' +
        '<circle cx="45" cy="32" r="1.8" fill="#1E293B"/>' +
        '<path d="M36 38c2.5 2 5.5 2 8 0" stroke="#9A3412" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '</svg>';
    return {
      id: label,
      src: 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
    };
  }

  var AVATARS = [
    makeSvgAvatar('#D1FAE5', '#1E293B', '#047857', 'av1'),
    makeSvgAvatar('#DBEAFE', '#0F172A', '#1D4ED8', 'av2'),
    makeSvgAvatar('#FEF3C7', '#451A03', '#D97706', 'av3'),
    makeSvgAvatar('#FCE7F3', '#3B0764', '#BE185D', 'av4'),
    makeSvgAvatar('#E0E7FF', '#312E81', '#4338CA', 'av5'),
    makeSvgAvatar('#CCFBF1', '#134E4A', '#0F766E', 'av6'),
    makeSvgAvatar('#FEE2E2', '#7F1D1D', '#B91C1C', 'av7'),
    makeSvgAvatar('#F3F4F6', '#374151', '#111827', 'av8')
  ];

  function createEmptyData() {
    var now = new Date();
    var yyyy = now.getFullYear();
    var mm = String(now.getMonth() + 1).padStart(2, '0');
    var dd = String(now.getDate()).padStart(2, '0');
    return {
      today: yyyy + '-' + mm + '-' + dd,
      monthPrefix: yyyy + '-' + mm,
      yearPrefix: String(yyyy),
      profile: {},
      investors: [],
      capsters: [],
      overCarryDeficit: 0,
      recentTransactions: [],
      pendapatan: [],
      beban: [],
      closing: []
    };
  }

  var state = {
    isDemo: false,
    isLoading: true,
    authUser: null,
    hideBalance: false,
    selectedMonthIdx: new Date().getMonth(), // 0 = Jan .. 11 = Des
    currentNav: 'home',
    analyticPeriod: 'month', // 'week' | 'month' | 'year'
    profitPeriod: 'month',   // 'today' | 'month' | 'year'
    data: createEmptyData(),
    charts: {
      analitik: null,
      profitExpense: null
    }
  };

  var MONTH_CARD_GRADIENTS = [
    'linear-gradient(135deg, #065F46 0%, #059669 55%, #34D399 100%)', // Jan - Emerald
    'linear-gradient(135deg, #115E59 0%, #0D9488 55%, #2DD4BF 100%)', // Feb - Teal
    'linear-gradient(135deg, #155E75 0%, #0891B2 55%, #22D3EE 100%)', // Mar - Cyan
    'linear-gradient(135deg, #1E3A8A 0%, #2563EB 55%, #60A5FA 100%)', // Apr - Royal Blue
    'linear-gradient(135deg, #3730A3 0%, #4F46E5 55%, #818CF8 100%)', // Mei - Indigo
    'linear-gradient(135deg, #5B21B6 0%, #7C3AED 55%, #A78BFA 100%)', // Jun - Violet
    'linear-gradient(135deg, #86198F 0%, #C026D3 55%, #E879F9 100%)', // Jul - Magenta
    'linear-gradient(135deg, #9F1239 0%, #E11D48 55%, #FB7185 100%)', // Agu - Rose
    'linear-gradient(135deg, #9A3412 0%, #EA580C 55%, #FB923C 100%)', // Sep - Sunset Orange
    'linear-gradient(135deg, #92400E 0%, #D97706 55%, #FBBF24 100%)', // Okt - Amber Gold
    'linear-gradient(135deg, #3F6212 0%, #65A30D 55%, #A3E635 100%)', // Nov - Forest Lime
    'linear-gradient(135deg, #064E3B 0%, #047857 55%, #10B981 100%)'  // Des - Deep Emerald
  ];

  // ---------- Helpers ----------
  function formatRp(num) {
    var n = Math.round(Number(num) || 0);
    var prefix = n < 0 ? '-Rp ' : 'Rp ';
    return prefix + Math.abs(n).toLocaleString('id-ID');
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    var txt = document.getElementById('toast-msg');
    if (!el || !txt) return;
    txt.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(function () {
      el.classList.add('hidden');
    }, 3200);
  }

  function getGasUrl() {
    var saved = localStorage.getItem(window.APP_CONFIG.STORAGE_KEY_GAS_URL);
    return (saved && saved.trim()) ? saved.trim() : window.APP_CONFIG.DEFAULT_GAS_API_URL;
  }

  function getShopName() {
    var prof = state.data.profile || {};
    return prof.namaUsaha || prof.namaBarbershop || '';
  }

  function getActiveInvestor() {
    var investors = state.data.investors || [];
    if (!investors.length) return null;
    if (state.authUser && state.authUser.email) {
      var authEmail = state.authUser.email.toLowerCase().trim();
      for (var i = 0; i < investors.length; i++) {
        if (investors[i].email && investors[i].email === authEmail) {
          return investors[i];
        }
      }
    }
    return investors[0];
  }

  function getUserDisplayName() {
    var inv = getActiveInvestor();
    if (inv && inv.nama) return inv.nama;
    return getShopName();
  }

  var BARBER_QUOTES = [
    'Setiap potongan rapi adalah awal dari kepercayaan pelanggan dan pertumbuhan barbershop.',
    'Konsistensi pelayanan hari ini adalah profit dan pelanggan setia di masa depan.',
    'Barbershop hebat dibangun dari detail kecil, senyum hangat, dan hasil cukur terbaik.',
    'Jaga kualitas setiap guntingan, karena reputasi adalah investasi paling berharga.',
    'Hari baru, semangat baru—jadikan setiap kursi barbershop penuh kepuasan pelanggan.',
    'Pelayanan tulus membuat pelanggan datang kembali, manajemen rapi membuat usaha bertumbuh.',
    'Kreativitas di tangan capster, ketelitian di catatan keuangan—kombinasi barbershop sukses.'
  ];

  function getDailyQuote() {
    var now = new Date();
    var start = new Date(now.getFullYear(), 0, 0);
    var dayOfYear = Math.floor((now - start) / 86400000);
    return BARBER_QUOTES[dayOfYear % BARBER_QUOTES.length];
  }

  function normalizePct(rawPct) {
    var n = Number(rawPct) || 0;
    return (n > 0 && n <= 1) ? (n * 100) : n;
  }

  function findClosingForMonth(yearNum, monthIdxZeroBased) {
    var INDO_MONTHS_LC = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
    var mName = INDO_MONTHS_LC[monthIdxZeroBased] || '';
    var yStr = String(yearNum);
    var ymPrefix = yStr + '-' + String(monthIdxZeroBased + 1).padStart(2, '0');
    var closingList = state.data.closing || [];
    for (var i = 0; i < closingList.length; i++) {
      var p = String(closingList[i].periode || '').toLowerCase().trim();
      if (!p) continue;
      if (p.indexOf(ymPrefix) !== -1 || (mName && p.indexOf(mName) !== -1 && p.indexOf(yStr) !== -1)) {
        return closingList[i];
      }
    }
    return null;
  }

  function parseClosingYearMonth(periodeStr) {
    var INDO_MONTHS_LC = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
    var p = String(periodeStr || '').toLowerCase().trim();
    var ymMatch = p.match(/^(\d{4})-(\d{2})/);
    if (ymMatch) {
      return { year: parseInt(ymMatch[1], 10), monthIdx: parseInt(ymMatch[2], 10) - 1 };
    }
    var yMatch = p.match(/(\d{4})/);
    var year = yMatch ? parseInt(yMatch[1], 10) : null;
    var monthIdx = -1;
    for (var i = 0; i < INDO_MONTHS_LC.length; i++) {
      if (p.indexOf(INDO_MONTHS_LC[i]) !== -1) {
        monthIdx = i;
        break;
      }
    }
    if (year !== null && monthIdx >= 0) {
      return { year: year, monthIdx: monthIdx };
    }
    return null;
  }

  function filterByPeriod(items, period) {
    var today = state.data.today;
    var monthPrefix = state.data.monthPrefix;
    var yearPrefix = state.data.yearPrefix;

    if (period === 'today') {
      return items.filter(function (x) { return x.date === today; });
    }
    if (period === 'month') {
      return items.filter(function (x) { return String(x.date || '').indexOf(monthPrefix) === 0; });
    }
    if (period === 'year') {
      return items.filter(function (x) { return String(x.date || '').indexOf(yearPrefix) === 0; });
    }
    if (period === 'week') {
      var now = new Date(today + 'T00:00:00');
      var weekAgo = new Date(now.getTime() - 6 * 86400000);
      var minDate = weekAgo.toISOString().slice(0, 10);
      return items.filter(function (x) { return x.date >= minDate && x.date <= today; });
    }
    return items;
  }

  function sumAmount(items) {
    return items.reduce(function (acc, item) { return acc + (Number(item.amount) || 0); }, 0);
  }

  // ---------- Avatar Management ----------
  function getSelectedAvatar() {
    var savedId = localStorage.getItem(AVATAR_STORAGE_KEY) || 'av1';
    for (var i = 0; i < AVATARS.length; i++) {
      if (AVATARS[i].id === savedId) return AVATARS[i];
    }
    return AVATARS[0];
  }

  function applyAvatarImages() {
    var av = getSelectedAvatar();
    var homeImg = document.getElementById('home-avatar-img');
    var profImg = document.getElementById('profil-avatar-img');
    if (homeImg) homeImg.src = av.src;
    if (profImg) profImg.src = av.src;
  }

  function openAvatarModal() {
    var current = getSelectedAvatar().id;
    var grid = document.getElementById('avatar-grid');
    grid.innerHTML = AVATARS.map(function (av) {
      var ring = av.id === current ? 'ring-3 ring-emerald-600 scale-105' : 'border border-slate-200 hover:border-emerald-400';
      return (
        '<button type="button" data-avatar-id="' + av.id + '" class="avatar-choice rounded-2xl overflow-hidden aspect-square p-1 bg-slate-50 transition ' + ring + '">' +
          '<img src="' + av.src + '" alt="' + av.id + '" class="w-full h-full rounded-xl object-cover" />' +
        '</button>'
      );
    }).join('');

    grid.querySelectorAll('.avatar-choice').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-avatar-id');
        localStorage.setItem(AVATAR_STORAGE_KEY, id);
        applyAvatarImages();
        document.getElementById('modal-avatar').classList.add('hidden');
        showToast('Profil sudah diperbarui');
      });
    });

    document.getElementById('modal-avatar').classList.remove('hidden');
  }

  // ---------- Navigation & Firebase Google Auth ----------
  var firebaseAuth = null;

  function showLoginError(msg) {
    var box = document.getElementById('login-error-box');
    if (box) {
      if (msg) {
        box.textContent = msg;
        box.classList.remove('hidden');
      } else {
        box.classList.add('hidden');
      }
    }
    var modal = document.getElementById('modal-access-denied');
    var modalMsg = document.getElementById('access-denied-msg');
    if (modal && modalMsg && msg) {
      modalMsg.textContent = msg;
      modal.classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons();
    }
  }

  function isEmailAllowedInSheet(email) {
    if (!email) return false;
    var cleanEmail = email.toLowerCase().trim();
    var investors = state.data.investors || [];
    for (var i = 0; i < investors.length; i++) {
      if (investors[i].email && investors[i].email.toLowerCase().trim() === cleanEmail) {
        return true;
      }
    }
    return false;
  }

  function initFirebaseAuth() {
    if (window.firebase && window.APP_CONFIG && window.APP_CONFIG.FIREBASE_CONFIG) {
      if (!firebase.apps.length) {
        firebase.initializeApp(window.APP_CONFIG.FIREBASE_CONFIG);
      }
      firebaseAuth = firebase.auth();
      firebaseAuth.onAuthStateChanged(async function (user) {
        if (user) {
          showLoginError('');
          // Pastikan data investor dari Spreadsheet sudah dimuat sebelum cek whitelist email Kolom H
          if (state.isLoading || !state.data || !(state.data.investors && state.data.investors.length)) {
            await loadDashboardData();
          }
          if (isEmailAllowedInSheet(user.email)) {
            state.authUser = user;
            enterApp();
          } else {
            state.authUser = null;
            try { await firebaseAuth.signOut(); } catch (e) {}
            document.getElementById('screen-main').classList.add('hidden');
            document.getElementById('screen-login').classList.remove('hidden');
            showLoginError('Akses ditolak: Email ' + (user.email || '') + ' tidak terdaftar di sistem. Silakan hubungi Administrator.');
          }
        } else {
          state.authUser = null;
          document.getElementById('screen-main').classList.add('hidden');
          document.getElementById('screen-login').classList.remove('hidden');
          loadDashboardData();
        }
      });
    }
  }

  async function loginWithGoogle() {
    if (!firebaseAuth) {
      enterApp();
      return;
    }
    var btn = document.getElementById('btn-login-google');
    var originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span>Menghubungkan ke Google...</span>';

    try {
      var provider = new firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await firebaseAuth.signInWithPopup(provider);
    } catch (err) {
      if (err && err.code === 'auth/popup-blocked') {
        var providerRedir = new firebase.auth.GoogleAuthProvider();
        await firebaseAuth.signInWithRedirect(providerRedir);
        return;
      }
      showToast('Login Google gagal: ' + (err.message || err.code || 'Periksa Authorized Domains di Firebase'));
    } finally {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }

  function enterApp() {
    document.getElementById('screen-login').classList.add('hidden');
    document.getElementById('screen-main').classList.remove('hidden');
    applyAvatarImages();
    switchNav(state.currentNav);
    loadDashboardData();
  }

  async function logoutApp() {
    if (firebaseAuth) {
      try {
        await firebaseAuth.signOut();
      } catch (e) {}
    }
    state.authUser = null;
    document.getElementById('screen-main').classList.add('hidden');
    document.getElementById('screen-login').classList.remove('hidden');
  }

  function switchNav(navName) {
    state.currentNav = navName;
    var views = ['home', 'analitik', 'profit', 'profil'];
    views.forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (!el) return;
      if (v === navName) {
        el.classList.remove('hidden');
        el.classList.add('view-animate');
      } else {
        el.classList.add('hidden');
        el.classList.remove('view-animate');
      }
    });

    var navOrder = { home: 0, analitik: 1, profit: 2, profil: 3 };
    var activeIdx = navOrder[navName] !== undefined ? navOrder[navName] : 0;
    var bubble = document.getElementById('nav-bubble');
    if (bubble) {
      bubble.style.transform = 'translateX(' + (activeIdx * 100) + '%)';
    }

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      var isTarget = btn.getAttribute('data-nav') === navName;
      btn.classList.toggle('is-active', isTarget);
      btn.classList.toggle('text-emerald-700', isTarget);
      btn.classList.toggle('font-bold', isTarget);
      btn.classList.toggle('text-slate-400', !isTarget);
      btn.classList.toggle('font-medium', !isTarget);
    });

    renderCurrentView();
    window.scrollTo(0, 0);
    if (window.__applyScrollEffects) window.__applyScrollEffects();
  }

  // ---------- Data Fetching ----------
  async function loadDashboardData() {
    var gasUrl = getGasUrl();
    if (!gasUrl) {
      state.isDemo = true;
      state.isLoading = false;
      state.data = window.MOCK_DASHBOARD_DATA;
      updateWelcomeBrand();
      updateSourceBadge();
      renderCurrentView();
      return;
    }

    state.isLoading = true;
    renderCurrentView();

    try {
      var sep = gasUrl.indexOf('?') === -1 ? '?' : '&';
      var res = await fetch(gasUrl + sep + 'action=dashboard');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var json = await res.json();
      if (json.status !== 'ok' || !json.data) {
        throw new Error(json.message || 'Respon API tidak valid');
      }
      state.isDemo = false;
      state.isLoading = false;
      state.data = json.data;
      updateWelcomeBrand();
      updateSourceBadge();
      renderCurrentView();
    } catch (err) {
      state.isLoading = false;
      renderCurrentView();
      showToast('Gagal memuat data Spreadsheet: ' + err.message);
    }
  }

  function updateWelcomeBrand() {
    var el = document.getElementById('welcome-brand-name');
    if (!el) return;
    var name = getShopName();
    if (name) {
      el.textContent = name;
    }
  }

  function updateSourceBadge() {
    var apiStatus = document.getElementById('profil-api-status');
    if (apiStatus) {
      apiStatus.textContent = state.isDemo
        ? 'Belum dihubungkan (Mode Demo)'
        : 'Terhubung ke Spreadsheet (Read-Only)';
    }
  }

  function renderCurrentView() {
    if (state.currentNav === 'home') renderHome();
    if (state.currentNav === 'analitik') renderAnalitik();
    if (state.currentNav === 'profit') renderProfit();
    if (state.currentNav === 'profil') renderProfil();
    if (window.lucide) window.lucide.createIcons();
  }

  // ---------- MENU 1: HOME ----------
  function renderHome() {
    var hour = new Date().getHours();
    var greet = hour < 11 ? 'Selamat Pagi,' : hour < 15 ? 'Selamat Siang,' : hour < 18 ? 'Selamat Sore,' : 'Selamat Malam,';
    document.getElementById('home-greeting').textContent = greet;

    var nameEl = document.getElementById('home-barber-name');
    var amountEl = document.getElementById('home-total-income');
    var listEl = document.getElementById('home-recent-list');

    if (state.isLoading) {
      nameEl.innerHTML = '<span class="inline-block w-32 h-5 rounded-full bg-slate-200/80 animate-pulse align-middle"></span>';
      amountEl.innerHTML = '<span class="inline-block w-40 h-9 rounded-2xl bg-white/25 animate-pulse align-middle"></span>';
      listEl.innerHTML = [1, 2, 3, 4].map(function () {
        return (
          '<div class="bg-white rounded-2xl p-3.5 border border-slate-100 flex items-center justify-between gap-3 animate-pulse">' +
            '<div class="flex items-center gap-3">' +
              '<div class="w-10 h-10 rounded-2xl bg-slate-200/80"></div>' +
              '<div class="space-y-2">' +
                '<div class="w-32 h-3 rounded-full bg-slate-200/80"></div>' +
                '<div class="w-20 h-2.5 rounded-full bg-slate-100"></div>' +
              '</div>' +
            '</div>' +
            '<div class="w-16 h-3.5 rounded-full bg-slate-200/80"></div>' +
          '</div>'
        );
      }).join('');
      return;
    }

    nameEl.textContent = getUserDisplayName() || 'Owner';

    var INDO_MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var activeYear = state.data.yearPrefix ? parseInt(state.data.yearPrefix, 10) : new Date().getFullYear();
    var mIdx = state.selectedMonthIdx;
    var targetPrefix = activeYear + '-' + String(mIdx + 1).padStart(2, '0');

    // Terapkan warna gradasi berbeda untuk setiap bulan (Januari - Desember) + warna kartu tumpukan di belakang
    var heroCard = document.getElementById('home-hero-card');
    var stack1 = document.getElementById('home-card-stack-1');
    var stack2 = document.getElementById('home-card-stack-2');
    if (heroCard) {
      heroCard.style.background = MONTH_CARD_GRADIENTS[mIdx] || MONTH_CARD_GRADIENTS[11];
    }
    if (stack1) {
      stack1.style.background = MONTH_CARD_GRADIENTS[(mIdx + 1) % 12];
    }
    if (stack2) {
      stack2.style.background = MONTH_CARD_GRADIENTS[(mIdx + 2) % 12];
    }

    // Ambil Pendapatan Bersih dari Sheet Closing (Kolom K) berdasarkan bulan di Kolom B
    var closingRow = findClosingForMonth(activeYear, mIdx);
    var monthIncomes = (state.data.pendapatan || []).filter(function (x) {
      return String(x.date || '').indexOf(targetPrefix) === 0;
    });
    var monthExpenses = (state.data.beban || []).filter(function (x) {
      return String(x.date || '').indexOf(targetPrefix) === 0;
    });
    var totalMonthIncome = sumAmount(monthIncomes);
    var totalMonthExpense = sumAmount(monthExpenses);

    // Hitung bulan sebelumnya untuk perbandingan % & fallback over-carry
    var prevDate = new Date(activeYear, mIdx - 1, 1);
    var prevYear = prevDate.getFullYear();
    var prevMIdx = prevDate.getMonth();
    var prevPrefix = prevYear + '-' + String(prevMIdx + 1).padStart(2, '0');
    var prevClosingRow = findClosingForMonth(prevYear, prevMIdx);
    var prevMonthIncomes = (state.data.pendapatan || []).filter(function (x) {
      return String(x.date || '').indexOf(prevPrefix) === 0;
    });
    var totalPrevIncome = prevClosingRow
      ? (Number(prevClosingRow.pendapatanBersih) || 0)
      : sumAmount(prevMonthIncomes);

    var netMonthProfit = 0;
    if (closingRow) {
      netMonthProfit = Math.max(0, Number(closingRow.pendapatanBersih) || 0);
    } else if (targetPrefix === state.data.monthPrefix) {
      var deficit = Number(state.data.overCarryDeficit) || 0;
      netMonthProfit = Math.max(0, totalMonthIncome - deficit - totalMonthExpense);
    } else {
      netMonthProfit = Math.max(0, totalMonthIncome - totalMonthExpense);
    }

    // Distribusikan berdasarkan % investor di Data_Investor Kolom D
    var activeInv = getActiveInvestor();
    var invPct = activeInv ? normalizePct(activeInv.bagiHasilPct) : 100;
    var invShare = Math.max(0, netMonthProfit * (invPct / 100));

    document.getElementById('home-total-income').textContent = state.hideBalance ? 'Rp ••••••••' : formatRp(invShare);
    document.getElementById('home-period-label').textContent = INDO_MONTHS[mIdx] || 'Bulan Ini';

    var badgeEl = document.getElementById('home-growth-badge');
    if (totalPrevIncome > 0) {
      var diffPct = ((netMonthProfit - totalPrevIncome) / totalPrevIncome) * 100;
      var sign = diffPct >= 0 ? '+' : '';
      var iconTrend = diffPct >= 0 ? 'trending-up' : 'trending-down';
      badgeEl.innerHTML = '<i data-lucide="' + iconTrend + '" class="w-3.5 h-3.5"></i><span>' + sign + diffPct.toFixed(1) + '% vs bln lalu</span>';
    } else if (activeInv) {
      badgeEl.innerHTML = '<i data-lucide="pie-chart" class="w-3.5 h-3.5"></i><span>' + escapeHtml(activeInv.nama) + ' (' + invPct + '%)</span>';
    } else {
      badgeEl.innerHTML = '<i data-lucide="calendar" class="w-3.5 h-3.5"></i><span>' + monthIncomes.length + ' transaksi</span>';
    }

    // Maksimal 10 transaksi terbaru
    var recent = (state.data.recentTransactions || []).slice(0, 10);
    if (recent.length === 0) {
      listEl.innerHTML = '<div class="bg-white rounded-2xl p-6 text-center text-xs text-slate-400">Belum ada transaksi tercatat.</div>';
      return;
    }

    listEl.innerHTML = recent.map(function (tx) {
      var isIncome = tx.type === 'income';
      var iconBg = isIncome ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600';
      var iconName = isIncome ? 'scissors' : 'shopping-bag';
      var amountClass = isIncome ? 'text-emerald-600' : 'text-slate-800';
      var amountSign = isIncome ? '+ ' : '- ';

      return (
        '<div class="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-100 flex items-center justify-between gap-3">' +
          '<div class="flex items-center gap-3 min-w-0">' +
            '<div class="w-10 h-10 rounded-2xl ' + iconBg + ' flex items-center justify-center shrink-0">' +
              '<i data-lucide="' + iconName + '" class="w-4 h-4"></i>' +
            '</div>' +
            '<div class="min-w-0">' +
              '<p class="text-xs font-bold text-slate-900 truncate">' + escapeHtml(tx.title) + '</p>' +
              '<p class="text-[11px] text-slate-400 truncate">' + escapeHtml(tx.date) + ' • ' + escapeHtml(tx.time || '00:00') + '</p>' +
            '</div>' +
          '</div>' +
          '<span class="text-xs font-extrabold ' + amountClass + ' shrink-0">' +
            (state.hideBalance ? '••••' : amountSign + formatRp(tx.amount)) +
          '</span>' +
        '</div>'
      );
    }).join('');
  }

  function polarToCartesian(cx, cy, r, angleDeg) {
    var rad = (angleDeg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy - r * Math.sin(rad)
    };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    var start = polarToCartesian(cx, cy, r, startAngle);
    var end = polarToCartesian(cx, cy, r, endAngle);
    var largeArcFlag = Math.abs(startAngle - endAngle) > 180 ? 1 : 0;
    return ['M', start.x.toFixed(2), start.y.toFixed(2), 'A', r, r, 0, largeArcFlag, 1, end.x.toFixed(2), end.y.toFixed(2)].join(' ');
  }

  function renderAgeSpeedometer(filteredIncomes) {
    var container = document.getElementById('analytic-age-gauge');
    var badge = document.getElementById('analytic-age-dominant-badge');
    if (!container) return;

    var total = filteredIncomes.length;
    if (total === 0) {
      if (badge) badge.textContent = 'Belum ada data';
      container.innerHTML = '<p class="text-xs text-slate-400 text-center py-6">Belum ada data kategori usia pada periode ini.</p>';
      return;
    }

    var counts = {};
    filteredIncomes.forEach(function (item) {
      var cat = (item.category && item.category !== '-') ? String(item.category).trim() : 'Dewasa';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    // Pastikan urutan konsisten: non-Dewasa (mis. Anak-anak) di kiri, Dewasa di kanan
    var keys = Object.keys(counts).sort(function (a, b) {
      if (a.toLowerCase() === 'dewasa') return 1;
      if (b.toLowerCase() === 'dewasa') return -1;
      return a.localeCompare(b);
    });

    var dominantKey = keys.reduce(function (best, k) {
      return counts[k] > counts[best] ? k : best;
    }, keys[0]);
    var dominantPct = Math.round((counts[dominantKey] / total) * 100);
    if (badge) badge.textContent = dominantPct + '% ' + dominantKey;

    var palette = ['#F59E0B', '#0EA5E9', '#8B5CF6', '#059669'];
    var cx = 140;
    var cy = 128;
    var r = 92;
    var currentAngle = 180; // Kiri (180°) ke kanan (0°)
    var arcsSvg = '';
    var arcLabelsSvg = '';
    var legendItems = '';

    keys.forEach(function (k, idx) {
      var qty = counts[k];
      var pct = (qty / total) * 100;
      var sweep = (qty / total) * 180;
      var nextAngle = Math.max(0, currentAngle - sweep);
      var midAngle = currentAngle - (sweep / 2);
      var color = k.toLowerCase() === 'dewasa' ? '#059669' : palette[idx % palette.length];

      if (sweep > 0.5) {
        arcsSvg +=
          '<path d="' + describeArc(cx, cy, r, currentAngle, nextAngle) + '" ' +
            'fill="none" stroke="' + color + '" stroke-width="30" stroke-linecap="butt" />';

        // Taruh angka Qty tepat di dalam warna busur speedometer
        var labelPos = polarToCartesian(cx, cy, r, midAngle);
        arcLabelsSvg +=
          '<text x="' + labelPos.x.toFixed(1) + '" y="' + (labelPos.y + 4).toFixed(1) + '" ' +
            'text-anchor="middle" font-size="11" font-weight="800" fill="#FFFFFF">' + qty + '</text>';
      }
      currentAngle = nextAngle;

      legendItems +=
        '<div class="flex items-center gap-1.5">' +
          '<span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + color + '"></span>' +
          '<span class="text-xs font-bold text-slate-800">' + escapeHtml(k) + ':</span>' +
          '<span class="text-xs font-semibold text-emerald-700">' + qty + ' Orang</span>' +
          '<span class="text-[11px] text-slate-400">(' + Math.round(pct) + '%)</span>' +
        '</div>';
    });

    // Hitung sudut jarum: -90° (paling kiri) s/d +90° (paling kanan)
    var rightKey = keys[keys.length - 1];
    var rightPct = (counts[rightKey] / total) * 100;
    var needleDeg = keys.length === 1 ? 0 : (-90 + (rightPct / 100) * 180);

    container.innerHTML =
      '<div class="flex flex-col items-center">' +
        '<svg viewBox="0 0 280 158" class="w-full max-w-[280px] overflow-visible">' +
          '<path d="' + describeArc(cx, cy, r, 180, 0) + '" fill="none" stroke="#F1F5F9" stroke-width="30" />' +
          arcsSvg +
          arcLabelsSvg +
          '<!-- Needle -->' +
          '<g style="transform: rotate(' + needleDeg.toFixed(1) + 'deg); transform-origin: ' + cx + 'px ' + cy + 'px; transition: transform 0.8s cubic-bezier(0.22, 1, 0.36, 1);">' +
            '<polygon points="' + (cx - 3.5) + ',' + cy + ' ' + cx + ',' + (cy - 70) + ' ' + (cx + 3.5) + ',' + cy + '" fill="#0F172A" />' +
            '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#0F172A" />' +
            '<circle cx="' + cx + '" cy="' + cy + '" r="3" fill="#FFFFFF" />' +
          '</g>' +
        '</svg>' +
        '<div class="text-center -mt-2">' +
          '<p class="text-base font-extrabold text-slate-900">' + dominantPct + '% ' + escapeHtml(dominantKey) + '</p>' +
        '</div>' +
        '<div class="mt-3 w-full flex flex-wrap items-center justify-around gap-2 pt-3 border-t border-slate-100">' +
          legendItems +
        '</div>' +
      '</div>';
  }

  // ---------- MENU 2: ANALITIK ----------
  function renderAnalitik() {
    var period = state.analyticPeriod;
    document.querySelectorAll('.analytic-tab').forEach(function (btn) {
      var active = btn.getAttribute('data-analytic-period') === period;
      btn.className = active
        ? 'analytic-tab py-2 rounded-full text-xs font-semibold transition bg-[#066A4B] text-white shadow-sm'
        : 'analytic-tab py-2 rounded-full text-xs font-semibold transition text-slate-600';
    });

    var allIncomes = state.data.pendapatan || [];
    var allClosing = state.data.closing || [];
    var todayStr = state.data.today || new Date().toISOString().slice(0, 10);
    var todayDate = new Date(todayStr + 'T00:00:00');
    var labels = [];
    var incSeries = [];
    var filteredIncomes = [];
    var totalIn = 0;
    var subText = '';

    if (period === 'week') {
      // Mingguan: ambil dari Data_Pendapatan minggu ini (Senin s/d Minggu)
      var dayOfWeek = todayDate.getDay();
      var diffToMon = dayOfWeek === 0 ? -6 : (1 - dayOfWeek);
      var monday = new Date(todayDate.getTime() + diffToMon * 86400000);
      var sunday = new Date(monday.getTime() + 6 * 86400000);
      var minStr = monday.getFullYear() + '-' + String(monday.getMonth() + 1).padStart(2, '0') + '-' + String(monday.getDate()).padStart(2, '0');
      var maxStr = sunday.getFullYear() + '-' + String(sunday.getMonth() + 1).padStart(2, '0') + '-' + String(sunday.getDate()).padStart(2, '0');

      filteredIncomes = allIncomes.filter(function (x) { return x.date >= minStr && x.date <= maxStr; });
      totalIn = sumAmount(filteredIncomes);
      subText = filteredIncomes.length + ' transaksi minggu ini';

      for (var d = 0; d < 7; d++) {
        var cur = new Date(monday.getTime() + d * 86400000);
        var curStr = cur.getFullYear() + '-' + String(cur.getMonth() + 1).padStart(2, '0') + '-' + String(cur.getDate()).padStart(2, '0');
        labels.push(String(cur.getDate()));
        incSeries.push(sumAmount(filteredIncomes.filter(function (x) { return x.date === curStr; })));
      }
    } else if (period === 'month') {
      // Bulanan: nominal & grafik dari Sheet Closing Kolom K (Januari s/d bulan berjalan)
      var SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      var curYear = todayDate.getFullYear();
      var curMonthIdx = todayDate.getMonth();
      var yearPrefix = String(curYear);
      filteredIncomes = allIncomes.filter(function (x) { return String(x.date || '').indexOf(yearPrefix) === 0; });

      for (var m = 0; m <= curMonthIdx; m++) {
        labels.push(SHORT_MONTHS[m]);
        var cRow = findClosingForMonth(curYear, m);
        var val = cRow ? (Number(cRow.pendapatanBersih) || 0) : 0;
        incSeries.push(val);
        totalIn += val;
      }
      subText = '';
    } else {
      // Tahunan: tampilkan 5 tahun ke belakang hingga tahun berjalan (misal 2022..2026) dari Sheet Closing Kolom K
      filteredIncomes = allIncomes.slice();
      var closingYearMap = {};
      allClosing.forEach(function (c) {
        var parsed = parseClosingYearMonth(c.periode);
        if (parsed && parsed.year) {
          var yStr = String(parsed.year);
          closingYearMap[yStr] = (closingYearMap[yStr] || 0) + (Number(c.pendapatanBersih) || 0);
        }
      });
      var endYear = todayDate.getFullYear();
      var startYear = endYear - 4;
      for (var yr = startYear; yr <= endYear; yr++) {
        var yrStr = String(yr);
        var yrVal = closingYearMap[yrStr] || 0;
        labels.push(yrStr);
        incSeries.push(yrVal);
        totalIn += yrVal;
      }
      subText = '';
    }

    document.getElementById('analytic-total-income').textContent = formatRp(totalIn);
    var subEl = document.getElementById('analytic-income-sub');
    if (subEl) {
      if (subText) {
        subEl.innerHTML = '<i data-lucide="activity" class="w-3.5 h-3.5"></i><span>' + subText + '</span>';
        subEl.classList.remove('hidden');
      } else {
        subEl.innerHTML = '';
        subEl.classList.add('hidden');
      }
    }

    var ctx = document.getElementById('chart-analitik').getContext('2d');
    if (state.charts.analitik) state.charts.analitik.destroy();
    state.charts.analitik = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Pendapatan',
            data: incSeries,
            backgroundColor: '#059669',
            borderRadius: 8,
            maxBarThickness: 36
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          y: {
            border: { display: false },
            grid: { color: '#F1F5F9' },
            ticks: {
              font: { size: 10 },
              callback: function (val) { return val >= 1000 ? (val / 1000) + 'k' : val; }
            }
          }
        }
      }
    });

    // 1. Kategori Usia Speedometer Gauge (Kolom D - proporsional berdasarkan jumlah)
    renderAgeSpeedometer(filteredIncomes);

    // Top Layanan berdasarkan Qty / jumlah orang (tanpa nominal uang)
    var serviceQtyMap = {};
    var totalQty = filteredIncomes.length;
    filteredIncomes.forEach(function (item) {
      var name = item.service || 'Lainnya';
      serviceQtyMap[name] = (serviceQtyMap[name] || 0) + 1;
    });
    var sortedServices = Object.keys(serviceQtyMap).map(function (k) {
      return { name: k, qty: serviceQtyMap[k] };
    }).sort(function (a, b) { return b.qty - a.qty; }).slice(0, 5);

    var topEl = document.getElementById('analytic-top-services');
    if (sortedServices.length === 0) {
      topEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">Belum ada data layanan pada periode ini.</p>';
      return;
    }

    topEl.innerHTML = sortedServices.map(function (svc) {
      var pct = totalQty > 0 ? Math.round((svc.qty / totalQty) * 100) : 0;
      return (
        '<div>' +
          '<div class="flex items-center justify-between text-xs mb-1">' +
            '<span class="font-bold text-slate-800 truncate pr-2">' + escapeHtml(svc.name) + '</span>' +
            '<span class="font-bold text-slate-900 shrink-0">' + svc.qty + ' Orang <span class="text-[10px] text-slate-400 font-medium">(' + pct + '%)</span></span>' +
          '</div>' +
          '<div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">' +
            '<div class="h-full rounded-full bg-emerald-600" style="width:' + pct + '%"></div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  // ---------- MENU 3: PROFIT ----------
  function computeProfitSummary(period) {
    var incomes = filterByPeriod(state.data.pendapatan || [], period);
    var expenses = filterByPeriod(state.data.beban || [], period);
    var grossIncome = sumAmount(incomes);
    var totalExpense = sumAmount(expenses);
    var overCarry = Number(state.data.overCarryDeficit) || 0;
    var netDistributable = Math.max(0, grossIncome - overCarry - totalExpense);

    // Untuk filter "Tahun Ini", gunakan data resmi dari Sheet Closing agar sinkron dengan Home & Analitik
    if (period === 'year') {
      var yearPrefix = String(state.data.yearPrefix || new Date().getFullYear());
      var yearClosings = (state.data.closing || []).filter(function (c) {
        var parsed = parseClosingYearMonth(c.periode);
        return parsed && String(parsed.year) === yearPrefix;
      });
      if (yearClosings.length > 0) {
        grossIncome = yearClosings.reduce(function (acc, c) { return acc + (Number(c.totalPendapatan) || 0); }, 0);
        totalExpense = yearClosings.reduce(function (acc, c) { return acc + (Number(c.bebanOperasional) || 0); }, 0);
        overCarry = 0; // Over-carry antar bulan sudah diperhitungkan di dalam masing-masing Closing
        netDistributable = Math.max(0, yearClosings.reduce(function (acc, c) { return acc + (Number(c.pendapatanBersih) || 0); }, 0));
      }
    }

    var investors = state.data.investors || [];
    var investorCount = investors.length;

    var activeInv = getActiveInvestor();
    var activePct = activeInv ? normalizePct(activeInv.bagiHasilPct) : 0;
    var perInvestor = activeInv
      ? Math.max(0, netDistributable * (activePct / 100))
      : (investorCount > 0 ? Math.max(0, netDistributable / investorCount) : 0);

    return {
      period: period,
      incomes: incomes,
      expenses: expenses,
      grossIncome: grossIncome,
      totalExpense: totalExpense,
      overCarry: overCarry,
      netDistributable: netDistributable,
      investors: investors,
      investorCount: investorCount,
      perInvestor: perInvestor,
      activeInvestor: activeInv,
      activePct: activePct
    };
  }

  function renderProfit() {
    var period = state.profitPeriod;
    document.querySelectorAll('.profit-tab').forEach(function (btn) {
      var active = btn.getAttribute('data-profit-period') === period;
      btn.className = active
        ? 'profit-tab py-2 rounded-full text-xs font-semibold transition bg-[#066A4B] text-white shadow-sm'
        : 'profit-tab py-2 rounded-full text-xs font-semibold transition text-slate-600';
    });

    var p = computeProfitSummary(period);

    document.getElementById('profit-investor-count-badge').textContent = p.investorCount + ' Investor';
    document.getElementById('profit-per-investor').textContent = formatRp(p.perInvestor);
    document.getElementById('profit-gross-income').textContent = formatRp(p.grossIncome);
    document.getElementById('profit-total-expense').textContent = '- ' + formatRp(p.totalExpense);
    document.getElementById('profit-over-carry').textContent = '- ' + formatRp(p.overCarry);
    document.getElementById('profit-net-distributable').textContent = formatRp(p.netDistributable);
    document.getElementById('profit-expense-chart-total').textContent = formatRp(p.totalExpense);

    // Jika filter "Hari Ini" dan tidak ada beban operasional hari ini, sembunyikan baris Beban Operasional
    var expenseRowEl = document.getElementById('profit-expense-row');
    if (expenseRowEl) {
      if (period === 'today' && p.totalExpense === 0) {
        expenseRowEl.classList.add('hidden');
      } else {
        expenseRowEl.classList.remove('hidden');
      }
    }

    var invEl = document.getElementById('profit-investor-list');
    if (p.investors.length === 0) {
      invEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-2">Belum ada investor terdaftar di Data_Investor.</p>';
    } else {
      invEl.innerHTML = p.investors.map(function (inv, idx) {
        var pct = normalizePct(inv.bagiHasilPct);
        var shareAmt = Math.max(0, p.netDistributable * (pct / 100));
        return (
          '<div class="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">' +
            '<div class="flex items-center gap-3 min-w-0">' +
              '<div class="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">' + (idx + 1) + '</div>' +
              '<div class="min-w-0">' +
                '<p class="text-xs font-bold text-slate-900 truncate">' + escapeHtml(inv.nama) + ' <span class="text-emerald-700 font-semibold">(' + pct + '%)</span></p>' +
                '<p class="text-[10px] text-slate-400 truncate">Rek: ' + escapeHtml(inv.rekening || '-') + '</p>' +
              '</div>' +
            '</div>' +
            '<span class="text-xs font-extrabold ' + (shareAmt > 0 ? 'text-emerald-700' : 'text-slate-600') + ' shrink-0">' + formatRp(shareAmt) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    var expLabels = [];
    var expValues = [];

    if (period === 'year') {
      var SHORT_MONTHS_EXP = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      var todayParts = String(state.data.today || new Date().toISOString().slice(0, 10)).split('-');
      var curY = todayParts[0];
      var curMIdx = Math.max(0, (parseInt(todayParts[1], 10) || 1) - 1);
      for (var em = 0; em <= curMIdx; em++) {
        var mPref = curY + '-' + String(em + 1).padStart(2, '0');
        expLabels.push(SHORT_MONTHS_EXP[em]);
        expValues.push(sumAmount(p.expenses.filter(function (ex) { return String(ex.date || '').indexOf(mPref) === 0; })));
      }
    } else if (period === 'month') {
      // Tampilkan semua tanggal di bulan berjalan (1 s/d akhir bulan, misal 1..31 untuk Desember)
      var todayStrM = String(state.data.today || new Date().toISOString().slice(0, 10));
      var mPartsExp = todayStrM.split('-');
      var yNum = parseInt(mPartsExp[0], 10) || new Date().getFullYear();
      var mNum = parseInt(mPartsExp[1], 10) || (new Date().getMonth() + 1);
      var daysInMonth = new Date(yNum, mNum, 0).getDate();
      var ymPref = yNum + '-' + String(mNum).padStart(2, '0');

      var dateMap = {};
      p.expenses.forEach(function (ex) {
        var dKey = ex.date || '';
        dateMap[dKey] = (dateMap[dKey] || 0) + (Number(ex.amount) || 0);
      });

      for (var day = 1; day <= daysInMonth; day++) {
        var fullDateKey = ymPref + '-' + String(day).padStart(2, '0');
        expLabels.push(String(day));
        expValues.push(dateMap[fullDateKey] || 0);
      }
    } else {
      var timeMap = {};
      p.expenses.forEach(function (ex) {
        var tKey = ex.time || 'Hari Ini';
        timeMap[tKey] = (timeMap[tKey] || 0) + (Number(ex.amount) || 0);
      });
      var sortedTimes = Object.keys(timeMap).sort();
      expLabels = sortedTimes;
      expValues = sortedTimes.map(function (t) { return timeMap[t]; });
    }

    var ctx = document.getElementById('chart-profit-expense').getContext('2d');
    if (state.charts.profitExpense) state.charts.profitExpense.destroy();
    state.charts.profitExpense = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: expLabels.length ? expLabels : ['Belum ada beban'],
        datasets: [
          {
            type: 'bar',
            label: 'Pengeluaran',
            data: expValues.length ? expValues : [0],
            backgroundColor: 'rgba(244, 63, 94, 0.82)',
            borderRadius: 8,
            maxBarThickness: 34,
            order: 2
          },
          {
            type: 'line',
            label: 'Tren',
            data: expValues.length ? expValues : [0],
            borderColor: '#9F1239',
            backgroundColor: '#9F1239',
            borderWidth: 2,
            tension: 0.38,
            pointRadius: 4,
            pointBackgroundColor: '#FFFFFF',
            pointBorderColor: '#9F1239',
            pointBorderWidth: 2,
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10, family: 'Plus Jakarta Sans' } }
          },
          y: {
            border: { display: false },
            grid: { color: '#F1F5F9' },
            ticks: {
              font: { size: 10 },
              callback: function (val) { return val >= 1000 ? (val / 1000) + 'k' : val; }
            }
          }
        }
      }
    });
  }

  function exportProfitPdf() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast('Library PDF belum termuat.');
      return;
    }
    var p = computeProfitSummary(state.profitPeriod);
    var periodLabel = state.profitPeriod === 'today' ? 'Hari Ini' : state.profitPeriod === 'month' ? 'Bulan Ini' : 'Tahun Ini';
    var shopName = getShopName();

    var doc = new window.jspdf.jsPDF();
    doc.setFontSize(16);
    doc.text('Laporan Profit & Bagi Hasil Investor', 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(shopName + ' | Periode: ' + periodLabel + ' (' + state.data.today + ')', 14, 25);

    doc.autoTable({
      startY: 32,
      head: [['Keterangan', 'Nominal']],
      body: [
        ['Total Pendapatan', formatRp(p.grossIncome)],
        ['Over-Carry Defisit Bulan Lalu', '- ' + formatRp(p.overCarry)],
        ['Beban Operasional', '- ' + formatRp(p.totalExpense)],
        ['Sisa Profit Bersih Dibagikan', formatRp(p.netDistributable)],
        ['Jumlah Investor', p.investorCount + ' Orang'],
        ['Bagian per Investor', formatRp(p.perInvestor)]
      ],
      headStyles: { fillColor: [6, 95, 70] }
    });

    if (p.investors.length > 0) {
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 10,
        head: [['No', 'Nama Investor', 'Porsi (%)', 'Rekening', 'Bagian Profit']],
        body: p.investors.map(function (inv, i) {
          var pct = normalizePct(inv.bagiHasilPct);
          var shareAmt = Math.max(0, p.netDistributable * (pct / 100));
          return [i + 1, inv.nama, pct + '%', inv.rekening || '-', formatRp(shareAmt)];
        }),
        headStyles: { fillColor: [4, 120, 87] }
      });
    }

    if (p.expenses.length > 0) {
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 10,
        head: [['Tanggal', 'Item Pengeluaran', 'Vendor', 'Harga']],
        body: p.expenses.map(function (ex) {
          return [ex.date, ex.itemName, ex.vendor || '-', formatRp(ex.amount)];
        }),
        headStyles: { fillColor: [190, 18, 60] }
      });
    }

    doc.save('Laporan-Profit-' + periodLabel.replace(/\s+/g, '-') + '.pdf');
    showToast('Laporan PDF berhasil diunduh!');
  }

  // ---------- MENU 4: PROFIL ----------
  function renderProfil() {
    var prof = state.data.profile || {};
    document.getElementById('profil-shop-name').textContent = getShopName();
    document.getElementById('profil-shop-address').textContent = prof.alamat || 'Alamat belum diatur di Data_Profil';

    document.getElementById('profil-investor-count').textContent = (state.data.investors || []).length + ' Orang';
    var activeCapsters = (state.data.capsters || []).filter(function (c) {
      return String(c.status || 'Aktif').toLowerCase() === 'aktif';
    }).length;
    document.getElementById('profil-capster-count').textContent = activeCapsters + ' Aktif';

    var p = computeProfitSummary('month');
    var marginPct = p.grossIncome > 0 ? Math.max(0, Math.min(100, Math.round((p.netDistributable / p.grossIncome) * 100))) : 0;
    document.getElementById('profil-health-pct').textContent = marginPct + '%';
    document.getElementById('profil-health-ring').setAttribute('stroke-dasharray', marginPct + ', 100');
    document.getElementById('profil-health-label').textContent =
      marginPct >= 50 ? 'Sangat Sehat' : marginPct >= 25 ? 'Cukup Sehat' : 'Perlu Evaluasi';
    document.getElementById('profil-health-desc').textContent =
      'Margin bersih bulan ini ' + marginPct + '% dari total pendapatan.';

    updateSourceBadge();
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Event Listeners ----------
  function initEvents() {
    document.getElementById('btn-login-google').addEventListener('click', loginWithGoogle);
    document.getElementById('btn-logout').addEventListener('click', logoutApp);

    document.getElementById('btn-home-avatar').addEventListener('click', openAvatarModal);
    document.getElementById('btn-profil-avatar').addEventListener('click', openAvatarModal);
    document.getElementById('btn-change-avatar-text').addEventListener('click', openAvatarModal);
    document.getElementById('btn-close-avatar-modal').addEventListener('click', function () {
      document.getElementById('modal-avatar').classList.add('hidden');
    });
    document.getElementById('btn-close-access-denied').addEventListener('click', function () {
      document.getElementById('modal-access-denied').classList.add('hidden');
    });

    document.getElementById('btn-toggle-balance').addEventListener('click', function (e) {
      e.stopPropagation();
      state.hideBalance = !state.hideBalance;
      var icon = document.getElementById('icon-eye');
      icon.setAttribute('data-lucide', state.hideBalance ? 'eye-off' : 'eye');
      renderHome();
      if (window.lucide) window.lucide.createIcons();
    });

    // 3D Stacked Card Deck Flip saat digeser jari (Januari - Desember)
    var heroCardEl = document.getElementById('home-hero-card');
    var dragStartX = 0;
    var dragDx = 0;
    var isDraggingCard = false;

    function deckFlipHomeMonth(delta) {
      if (!heroCardEl) return;
      var outRot = delta > 0 ? -18 : 18;
      var outX = delta > 0 ? -120 : 120;
      heroCardEl.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease';
      heroCardEl.style.transform = 'translateX(' + outX + 'px) rotateY(' + outRot + 'deg) scale(0.92)';
      heroCardEl.style.opacity = '0';

      setTimeout(function () {
        state.selectedMonthIdx = (state.selectedMonthIdx + delta + 12) % 12;
        heroCardEl.style.transition = 'none';
        heroCardEl.style.transform = 'translateY(10px) scale(0.94)';
        renderHome();
        if (window.lucide) window.lucide.createIcons();

        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            heroCardEl.style.transition = 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.3s ease';
            heroCardEl.style.transform = 'translateX(0) translateY(0) rotateY(0deg) scale(1)';
            heroCardEl.style.opacity = '1';
          });
        });
      }, 210);
    }

    if (heroCardEl) {
      heroCardEl.addEventListener('touchstart', function (e) {
        if (!e.touches || !e.touches.length) return;
        isDraggingCard = true;
        dragStartX = e.touches[0].clientX;
        dragDx = 0;
        heroCardEl.style.transition = 'none';
      }, { passive: true });

      heroCardEl.addEventListener('touchmove', function (e) {
        if (!isDraggingCard || !e.touches || !e.touches.length) return;
        dragDx = e.touches[0].clientX - dragStartX;
        var rotY = Math.max(-18, Math.min(18, dragDx * 0.12));
        var rotZ = Math.max(-4, Math.min(4, dragDx * 0.025));
        heroCardEl.style.transform = 'translateX(' + (dragDx * 0.5).toFixed(1) + 'px) rotateY(' + rotY.toFixed(1) + 'deg) rotate(' + rotZ.toFixed(1) + 'deg)';
        heroCardEl.style.opacity = String(Math.max(0.55, 1 - Math.abs(dragDx) / 340));
      }, { passive: true });

      heroCardEl.addEventListener('touchend', function () {
        if (!isDraggingCard) return;
        isDraggingCard = false;
        if (Math.abs(dragDx) > 42) {
          deckFlipHomeMonth(dragDx < 0 ? 1 : -1);
        } else {
          heroCardEl.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease';
          heroCardEl.style.transform = 'translateX(0) rotateY(0deg) rotate(0deg)';
          heroCardEl.style.opacity = '1';
        }
      }, { passive: true });
    }

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchNav(btn.getAttribute('data-nav'));
      });
    });

    document.querySelectorAll('.analytic-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.analyticPeriod = btn.getAttribute('data-analytic-period');
        renderAnalitik();
        if (window.lucide) window.lucide.createIcons();
      });
    });

    document.querySelectorAll('.profit-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.profitPeriod = btn.getAttribute('data-profit-period');
        renderProfit();
      });
    });

    document.getElementById('btn-export-pdf').addEventListener('click', exportProfitPdf);

    // Continuous 60fps Scroll-Linked Header (Home, Analitik, Profit)
    var homeHeader = document.getElementById('home-sticky-header');
    var homeGreeting = document.getElementById('home-greeting-wrap');
    var homeAvatar = document.getElementById('btn-home-avatar');
    var homeCard = document.getElementById('home-hero-card');
    var homeTop = document.getElementById('home-hero-top');
    var homeBottom = document.getElementById('home-hero-bottom');
    var homeAmountWrap = document.getElementById('home-hero-amount-wrap');
    var homeAmount = document.getElementById('home-total-income');
    var homeEyeBtn = document.getElementById('btn-toggle-balance');

    var analitikHeader = document.getElementById('analitik-sticky-header');
    var analitikTitle = document.getElementById('analitik-title-wrap');
    var profitStickyHeader = document.getElementById('profit-sticky-header');

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    function applyScrollEffects() {
      var y = window.scrollY || window.pageYOffset || 0;

      if (state.currentNav === 'home' && homeHeader) {
        var t = Math.min(1, Math.max(0, y / 165));
        var fadeT = Math.min(1, t * 1.45);

        homeHeader.style.backgroundColor = 'rgba(244, 247, 245, ' + (t * 0.82).toFixed(3) + ')';
        homeHeader.style.backdropFilter = t > 0.05 ? 'blur(' + (t * 14).toFixed(1) + 'px)' : 'none';
        homeHeader.style.webkitBackdropFilter = homeHeader.style.backdropFilter;
        homeHeader.style.borderBottomColor = 'rgba(226, 232, 240, ' + (t * 0.75).toFixed(3) + ')';
        homeHeader.style.paddingTop = lerp(20, 12, t).toFixed(1) + 'px';
        homeHeader.style.paddingBottom = lerp(12, 12, t).toFixed(1) + 'px';

        if (homeGreeting) {
          homeGreeting.style.maxHeight = lerp(60, 0, t).toFixed(1) + 'px';
          homeGreeting.style.marginBottom = lerp(16, 0, t).toFixed(1) + 'px';
          homeGreeting.style.opacity = Math.max(0, 1 - fadeT).toFixed(3);
          homeGreeting.style.transform = 'translateY(' + lerp(0, -8, t).toFixed(1) + 'px)';
        }

        if (homeCard) {
          homeCard.style.marginRight = lerp(0, 52, t).toFixed(1) + 'px';
          homeCard.style.paddingTop = lerp(28, 11, t).toFixed(1) + 'px';
          homeCard.style.paddingBottom = lerp(28, 11, t).toFixed(1) + 'px';
          homeCard.style.paddingLeft = lerp(24, 18, t).toFixed(1) + 'px';
          homeCard.style.paddingRight = lerp(24, 18, t).toFixed(1) + 'px';
          homeCard.style.borderRadius = lerp(24, 18, t).toFixed(1) + 'px';
        }
        var s1 = document.getElementById('home-card-stack-1');
        var s2 = document.getElementById('home-card-stack-2');
        if (s1) s1.style.opacity = String(Math.max(0, (1 - fadeT) * 0.6).toFixed(3));
        if (s2) s2.style.opacity = String(Math.max(0, (1 - fadeT) * 0.35).toFixed(3));

        if (homeTop) {
          homeTop.style.maxHeight = lerp(40, 0, t).toFixed(1) + 'px';
          homeTop.style.opacity = Math.max(0, 1 - fadeT).toFixed(3);
        }

        if (homeBottom) {
          homeBottom.style.maxHeight = lerp(48, 0, t).toFixed(1) + 'px';
          homeBottom.style.marginTop = lerp(20, 0, t).toFixed(1) + 'px';
          homeBottom.style.paddingTop = lerp(14, 0, t).toFixed(1) + 'px';
          homeBottom.style.opacity = Math.max(0, 1 - fadeT).toFixed(3);
          homeBottom.style.borderTopWidth = t > 0.7 ? '0px' : '1px';
        }

        if (homeAmountWrap) {
          homeAmountWrap.style.marginTop = lerp(12, 0, t).toFixed(1) + 'px';
        }

        if (homeAmount) {
          homeAmount.style.fontSize = lerp(36, 18, t).toFixed(1) + 'px';
          homeAmount.style.lineHeight = lerp(1.0, 1.35, t).toFixed(2);
        }

        if (homeEyeBtn) {
          homeEyeBtn.style.top = lerp(20, 7, t).toFixed(1) + 'px';
          homeEyeBtn.style.right = lerp(16, 12, t).toFixed(1) + 'px';
        }

        if (homeAvatar) {
          var avSize = lerp(44, 40, t);
          homeAvatar.style.width = avSize.toFixed(1) + 'px';
          homeAvatar.style.height = avSize.toFixed(1) + 'px';
          homeAvatar.style.top = lerp(0, 4, t).toFixed(1) + 'px';
        }
      } else if (state.currentNav === 'analitik' && analitikHeader) {
        var ta = Math.min(1, Math.max(0, y / 44));
        analitikHeader.style.backgroundColor = 'rgba(244, 247, 245, ' + (ta * 0.82).toFixed(3) + ')';
        analitikHeader.style.backdropFilter = ta > 0.05 ? 'blur(' + (ta * 14).toFixed(1) + 'px)' : 'none';
        analitikHeader.style.webkitBackdropFilter = analitikHeader.style.backdropFilter;
        analitikHeader.style.borderBottomColor = 'rgba(226, 232, 240, ' + (ta * 0.75).toFixed(3) + ')';
        analitikHeader.style.paddingTop = lerp(20, 12, ta).toFixed(1) + 'px';
        if (analitikTitle) {
          analitikTitle.style.maxHeight = lerp(32, 0, ta).toFixed(1) + 'px';
          analitikTitle.style.marginBottom = lerp(16, 0, ta).toFixed(1) + 'px';
          analitikTitle.style.opacity = Math.max(0, 1 - ta * 1.4).toFixed(3);
        }
      } else if (state.currentNav === 'profit' && profitStickyHeader) {
        if (y > 40) {
          profitStickyHeader.classList.add('is-scrolled');
        } else {
          profitStickyHeader.classList.remove('is-scrolled');
        }
      }
    }

    var scrollTicking = false;
    window.addEventListener('scroll', function () {
      if (!scrollTicking) {
        window.requestAnimationFrame(function () {
          applyScrollEffects();
          scrollTicking = false;
        });
        scrollTicking = true;
      }
    }, { passive: true });
    window.__applyScrollEffects = applyScrollEffects;
  }

  // ---------- Bootstrap ----------
  document.addEventListener('DOMContentLoaded', function () {
    initEvents();
    applyAvatarImages();
    if (window.lucide) window.lucide.createIcons();

    var quoteEl = document.getElementById('welcome-quote');
    if (quoteEl) {
      quoteEl.textContent = getDailyQuote();
    }

    // Global Material Ripple Effect Listener for .btn-tactile
    document.addEventListener('pointerdown', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.btn-tactile') : null;
      if (!btn || btn.disabled) return;

      var rect = btn.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height);
      var x = e.clientX - rect.left - size / 2;
      var y = e.clientY - rect.top - size / 2;

      var wave = document.createElement('span');
      wave.className = 'ripple-wave';
      wave.style.width = size + 'px';
      wave.style.height = size + 'px';
      wave.style.left = x + 'px';
      wave.style.top = y + 'px';

      btn.appendChild(wave);
      var cleanup = function () {
        if (wave.parentNode) wave.parentNode.removeChild(wave);
      };
      wave.addEventListener('animationend', cleanup, { once: true });
      setTimeout(cleanup, 650);
    }, { passive: true });

    initFirebaseAuth();
  });
})();
