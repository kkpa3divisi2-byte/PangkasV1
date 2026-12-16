/**
 * BarberFlow — Aplikasi Monitoring Barbershop (4 Menu: Home, Analitik, Profit, Profil)
 * 100% Read-Only terhadap Google Spreadsheet melalui Google Apps Script Bridge.
 */
(function () {
  var state = {
    isDemo: true,
    hideBalance: false,
    currentNav: 'home',
    analyticPeriod: 'month', // 'week' | 'month' | 'year'
    profitPeriod: 'month',   // 'today' | 'month' | 'year'
    data: window.MOCK_DASHBOARD_DATA,
    charts: {
      analitik: null,
      profitExpense: null
    }
  };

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

  // ---------- Navigation & Auth ----------
  function enterApp() {
    localStorage.setItem(window.APP_CONFIG.STORAGE_KEY_AUTH, '1');
    document.getElementById('screen-login').classList.add('hidden');
    document.getElementById('screen-main').classList.remove('hidden');
    switchNav(state.currentNav);
    loadDashboardData();
  }

  function logoutApp() {
    localStorage.removeItem(window.APP_CONFIG.STORAGE_KEY_AUTH);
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

    document.querySelectorAll('.nav-btn').forEach(function (btn) {
      var isTarget = btn.getAttribute('data-nav') === navName;
      btn.classList.toggle('text-emerald-700', isTarget);
      btn.classList.toggle('font-bold', isTarget);
      btn.classList.toggle('text-slate-400', !isTarget);
      btn.classList.toggle('font-medium', !isTarget);
    });

    renderCurrentView();
  }

  // ---------- Data Fetching ----------
  async function loadDashboardData() {
    var gasUrl = getGasUrl();
    if (!gasUrl) {
      state.isDemo = true;
      state.data = window.MOCK_DASHBOARD_DATA;
      updateSourceBadge();
      renderCurrentView();
      return;
    }

    try {
      showToast('Menyinkronkan data dari Spreadsheet...');
      var sep = gasUrl.indexOf('?') === -1 ? '?' : '&';
      var res = await fetch(gasUrl + sep + 'action=dashboard');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var json = await res.json();
      if (json.status !== 'ok' || !json.data) {
        throw new Error(json.message || 'Respon API tidak valid');
      }
      state.isDemo = false;
      state.data = json.data;
      updateSourceBadge();
      renderCurrentView();
      showToast('Data berhasil disinkronkan!');
    } catch (err) {
      state.isDemo = true;
      state.data = window.MOCK_DASHBOARD_DATA;
      updateSourceBadge();
      renderCurrentView();
      showToast('Gagal terhubung ke GAS (' + err.message + '). Menampilkan Mode Demo.');
    }
  }

  function updateSourceBadge() {
    var badge = document.getElementById('data-source-badge');
    var apiStatus = document.getElementById('profil-api-status');
    if (state.isDemo) {
      badge.textContent = 'Demo';
      badge.className = 'text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800';
      if (apiStatus) apiStatus.textContent = 'Belum dihubungkan (Mode Demo)';
    } else {
      badge.textContent = 'Live';
      badge.className = 'text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800';
      if (apiStatus) apiStatus.textContent = 'Terhubung ke Spreadsheet (Read-Only)';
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
    var shopName = (state.data.profile && state.data.profile.namaBarbershop) || 'Barbershop Owner';
    document.getElementById('home-barber-name').textContent = shopName;

    var hour = new Date().getHours();
    var greet = hour < 11 ? 'Selamat Pagi,' : hour < 15 ? 'Selamat Siang,' : hour < 18 ? 'Selamat Sore,' : 'Selamat Malam,';
    document.getElementById('home-greeting').textContent = greet;

    var monthIncomes = filterByPeriod(state.data.pendapatan || [], 'month');
    var todayIncomes = filterByPeriod(state.data.pendapatan || [], 'today');
    var monthExpenses = filterByPeriod(state.data.beban || [], 'month');

    var totalMonthIncome = sumAmount(monthIncomes);
    var totalTodayIncome = sumAmount(todayIncomes);
    var totalMonthExpense = sumAmount(monthExpenses);
    var deficit = Number(state.data.overCarryDeficit) || 0;
    var investorCount = (state.data.investors || []).length;
    var netMonth = totalMonthIncome - totalMonthExpense - deficit;
    var perInvestor = investorCount > 0 ? netMonth / investorCount : 0;

    document.getElementById('home-total-income').textContent = state.hideBalance ? 'Rp ••••••••' : formatRp(totalMonthIncome);
    document.getElementById('home-today-income').textContent = state.hideBalance ? '••••••' : formatRp(totalTodayIncome);
    document.getElementById('home-month-expense').textContent = state.hideBalance ? '••••••' : formatRp(totalMonthExpense);
    document.getElementById('home-per-investor').textContent = state.hideBalance ? '••••••' : formatRp(perInvestor);

    document.getElementById('home-period-label').textContent = state.data.monthPrefix || 'Bulan Ini';
    var badgeEl = document.getElementById('home-growth-badge');
    badgeEl.innerHTML = '<i data-lucide="receipt" class="w-3.5 h-3.5"></i><span>' + monthIncomes.length + ' transaksi bulan ini</span>';

    // Maksimal 10 transaksi terbaru
    var recent = (state.data.recentTransactions || []).slice(0, 10);
    var listEl = document.getElementById('home-recent-list');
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

  // ---------- MENU 2: ANALITIK ----------
  function renderAnalitik() {
    var period = state.analyticPeriod;
    document.querySelectorAll('.analytic-tab').forEach(function (btn) {
      var active = btn.getAttribute('data-analytic-period') === period;
      btn.className = active
        ? 'analytic-tab py-2 rounded-full text-xs font-semibold transition bg-[#066A4B] text-white shadow-sm'
        : 'analytic-tab py-2 rounded-full text-xs font-semibold transition text-slate-600';
    });

    var incomes = filterByPeriod(state.data.pendapatan || [], period);
    var expenses = filterByPeriod(state.data.beban || [], period);
    var totalIn = sumAmount(incomes);
    var totalEx = sumAmount(expenses);

    document.getElementById('analytic-total-income').textContent = formatRp(totalIn);
    document.getElementById('analytic-total-expense').textContent = formatRp(totalEx);
    document.getElementById('analytic-income-sub').innerHTML =
      '<i data-lucide="activity" class="w-3.5 h-3.5"></i><span>' + incomes.length + ' pemasukan • ' + expenses.length + ' pengeluaran</span>';

    // Build chart buckets
    var buckets = {};
    incomes.forEach(function (item) {
      var key = period === 'year' ? String(item.date).slice(0, 7) : String(item.date).slice(5, 10);
      if (!buckets[key]) buckets[key] = { inc: 0, exp: 0 };
      buckets[key].inc += Number(item.amount) || 0;
    });
    expenses.forEach(function (item) {
      var key = period === 'year' ? String(item.date).slice(0, 7) : String(item.date).slice(5, 10);
      if (!buckets[key]) buckets[key] = { inc: 0, exp: 0 };
      buckets[key].exp += Number(item.amount) || 0;
    });

    var labels = Object.keys(buckets).sort().slice(-7);
    var incSeries = labels.map(function (k) { return buckets[k].inc; });
    var expSeries = labels.map(function (k) { return buckets[k].exp; });

    var ctx = document.getElementById('chart-analitik').getContext('2d');
    if (state.charts.analitik) state.charts.analitik.destroy();
    state.charts.analitik = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['-'],
        datasets: [
          {
            label: 'Pendapatan',
            data: incSeries.length ? incSeries : [0],
            backgroundColor: '#059669',
            borderRadius: 8,
            barPercentage: 0.6
          },
          {
            label: 'Pengeluaran',
            data: expSeries.length ? expSeries : [0],
            backgroundColor: '#FDA4AF',
            borderRadius: 8,
            barPercentage: 0.6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11, family: 'Plus Jakarta Sans' } } }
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

    // Top Services
    var serviceMap = {};
    incomes.forEach(function (item) {
      var name = item.service || 'Lainnya';
      serviceMap[name] = (serviceMap[name] || 0) + (Number(item.amount) || 0);
    });
    var sortedServices = Object.keys(serviceMap).map(function (k) {
      return { name: k, total: serviceMap[k] };
    }).sort(function (a, b) { return b.total - a.total; }).slice(0, 5);

    var topEl = document.getElementById('analytic-top-services');
    if (sortedServices.length === 0) {
      topEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-3">Belum ada data layanan pada periode ini.</p>';
      return;
    }

    topEl.innerHTML = sortedServices.map(function (svc) {
      var pct = totalIn > 0 ? Math.round((svc.total / totalIn) * 100) : 0;
      return (
        '<div>' +
          '<div class="flex items-center justify-between text-xs mb-1">' +
            '<span class="font-bold text-slate-800 truncate pr-2">' + escapeHtml(svc.name) + '</span>' +
            '<span class="font-bold text-slate-900 shrink-0">' + formatRp(svc.total) + ' <span class="text-[10px] text-slate-400 font-medium">(' + pct + '%)</span></span>' +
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
    // Over-carry defisit bulan lalu diterapkan pada perhitungan Bulan Ini (sesuai rumus user)
    var overCarry = period === 'month' ? (Number(state.data.overCarryDeficit) || 0) : 0;
    var netDistributable = grossIncome - totalExpense - overCarry;
    var investors = state.data.investors || [];
    var investorCount = investors.length;
    var perInvestor = investorCount > 0 ? netDistributable / investorCount : 0;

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
      perInvestor: perInvestor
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

    // Investor list
    var invEl = document.getElementById('profit-investor-list');
    if (p.investors.length === 0) {
      invEl.innerHTML = '<p class="text-xs text-slate-400 text-center py-2">Belum ada investor terdaftar di Data_Investor.</p>';
    } else {
      invEl.innerHTML = p.investors.map(function (inv, idx) {
        return (
          '<div class="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">' +
            '<div class="flex items-center gap-3 min-w-0">' +
              '<div class="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center shrink-0">' + (idx + 1) + '</div>' +
              '<div class="min-w-0">' +
                '<p class="text-xs font-bold text-slate-900 truncate">' + escapeHtml(inv.nama) + '</p>' +
                '<p class="text-[10px] text-slate-400 truncate">Rek: ' + escapeHtml(inv.rekening || '-') + '</p>' +
              '</div>' +
            '</div>' +
            '<span class="text-xs font-extrabold ' + (p.perInvestor >= 0 ? 'text-emerald-700' : 'text-rose-600') + ' shrink-0">' + formatRp(p.perInvestor) + '</span>' +
          '</div>'
        );
      }).join('');
    }

    // Expense Doughnut Chart
    var expGroup = {};
    p.expenses.forEach(function (ex) {
      var label = ex.itemName || ex.vendor || 'Operasional';
      expGroup[label] = (expGroup[label] || 0) + (Number(ex.amount) || 0);
    });
    var expLabels = Object.keys(expGroup);
    var expValues = expLabels.map(function (k) { return expGroup[k]; });

    var ctx = document.getElementById('chart-profit-expense').getContext('2d');
    if (state.charts.profitExpense) state.charts.profitExpense.destroy();
    state.charts.profitExpense = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: expLabels.length ? expLabels : ['Tidak ada pengeluaran'],
        datasets: [{
          data: expValues.length ? expValues : [1],
          backgroundColor: expValues.length
            ? ['#065F46', '#10B981', '#34D399', '#F59E0B', '#FB7185', '#6366F1']
            : ['#E2E8F0'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 10, font: { size: 10, family: 'Plus Jakarta Sans' } } }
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
    var shopName = (state.data.profile && state.data.profile.namaBarbershop) || 'Barbershop';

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
        ['Total Pendapatan (Data_Pendapatan Kol. G)', formatRp(p.grossIncome)],
        ['Total Pengeluaran (Data_Beban Kol. F)', '- ' + formatRp(p.totalExpense)],
        ['Over-Carry Defisit Bulan Lalu', '- ' + formatRp(p.overCarry)],
        ['Sisa Profit Bersih Dibagikan', formatRp(p.netDistributable)],
        ['Jumlah Investor (Data_Investor Kol. B)', p.investorCount + ' Orang'],
        ['Bagian per Investor', formatRp(p.perInvestor)]
      ],
      headStyles: { fillColor: [6, 95, 70] }
    });

    if (p.investors.length > 0) {
      doc.autoTable({
        startY: doc.lastAutoTable.finalY + 10,
        head: [['No', 'Nama Investor', 'Rekening', 'Bagian Profit']],
        body: p.investors.map(function (inv, i) {
          return [i + 1, inv.nama, inv.rekening || '-', formatRp(p.perInvestor)];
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
    document.getElementById('profil-shop-name').textContent = prof.namaBarbershop || 'Barbershop Anda';
    document.getElementById('profil-shop-address').textContent = prof.alamat || 'Alamat belum diatur di Data_Profil';
    var jam = (prof.jamBuka && prof.jamTutup) ? (prof.jamBuka + ' - ' + prof.jamTutup) : '-';
    document.getElementById('profil-shop-hours').textContent = 'Jam Operasional: ' + jam;

    document.getElementById('profil-investor-count').textContent = (state.data.investors || []).length + ' Orang';
    var activeCapsters = (state.data.capsters || []).filter(function (c) {
      return String(c.status || 'Aktif').toLowerCase() === 'aktif';
    }).length;
    document.getElementById('profil-capster-count').textContent = activeCapsters + ' Aktif';

    // Financial Health calculation (month margin)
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
    document.getElementById('btn-login-google').addEventListener('click', enterApp);
    document.getElementById('btn-logout').addEventListener('click', logoutApp);
    document.getElementById('btn-refresh-data').addEventListener('click', loadDashboardData);

    document.getElementById('btn-toggle-balance').addEventListener('click', function () {
      state.hideBalance = !state.hideBalance;
      var icon = document.getElementById('icon-eye');
      icon.setAttribute('data-lucide', state.hideBalance ? 'eye-off' : 'eye');
      renderHome();
      if (window.lucide) window.lucide.createIcons();
    });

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

    // API Settings Modal
    var modal = document.getElementById('modal-api');
    var openModal = function () {
      document.getElementById('input-gas-url').value = getGasUrl();
      modal.classList.remove('hidden');
    };
    var closeModal = function () { modal.classList.add('hidden'); };

    document.getElementById('btn-open-api-modal').addEventListener('click', openModal);
    document.getElementById('btn-profil-api-row').addEventListener('click', openModal);
    document.getElementById('btn-close-api-modal').addEventListener('click', closeModal);

    document.getElementById('btn-save-api-url').addEventListener('click', function () {
      var val = document.getElementById('input-gas-url').value.trim();
      localStorage.setItem(window.APP_CONFIG.STORAGE_KEY_GAS_URL, val);
      closeModal();
      loadDashboardData();
    });

    document.getElementById('btn-clear-api-url').addEventListener('click', function () {
      localStorage.removeItem(window.APP_CONFIG.STORAGE_KEY_GAS_URL);
      document.getElementById('input-gas-url').value = '';
      closeModal();
      loadDashboardData();
    });
  }

  // ---------- Bootstrap ----------
  document.addEventListener('DOMContentLoaded', function () {
    initEvents();
    if (window.lucide) window.lucide.createIcons();

    // Update login preview amount from mock data
    var previewAmt = sumAmount(filterByPeriod(window.MOCK_DASHBOARD_DATA.pendapatan, 'month'));
    var previewEl = document.getElementById('login-preview-amount');
    if (previewEl) previewEl.textContent = formatRp(previewAmt);

    if (localStorage.getItem(window.APP_CONFIG.STORAGE_KEY_AUTH) === '1') {
      enterApp();
    }
  });
})();
