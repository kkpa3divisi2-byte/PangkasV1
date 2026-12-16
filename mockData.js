/**
 * Data Contoh (Mode Demo) — struktur identik dengan output JSON dari api-gas/Code.js
 * Digunakan otomatis saat Web App URL GAS belum diisi.
 */
(function () {
  var now = new Date();
  var yyyy = now.getFullYear();
  var mm = String(now.getMonth() + 1).padStart(2, '0');
  var dd = String(now.getDate()).padStart(2, '0');
  var todayStr = yyyy + '-' + mm + '-' + dd;
  var monthPrefix = yyyy + '-' + mm;
  var yearPrefix = String(yyyy);

  function d(dayOffset) {
    var dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }

  var samplePendapatan = [
    { type: 'income', date: d(0), time: '14:20', customer: 'Rizky Pratama', category: 'Dewasa', service: 'Gentleman Cut + Wash', barber: 'Andi', amount: 65000, method: 'QRIS' },
    { type: 'income', date: d(0), time: '13:05', customer: 'Budi Santoso', category: 'Dewasa', service: 'Haircut + Beard Trim', barber: 'Fajar', amount: 75000, method: 'Tunai' },
    { type: 'income', date: d(0), time: '11:40', customer: 'Daffa', category: 'Anak-anak', service: 'Kids Haircut', barber: 'Andi', amount: 45000, method: 'QRIS' },
    { type: 'income', date: d(1), time: '19:15', customer: 'Hendra Wijaya', category: 'Dewasa', service: 'Hair Coloring', barber: 'Rama', amount: 180000, method: 'Transfer' },
    { type: 'income', date: d(1), time: '16:30', customer: 'Arif Rahman', category: 'Dewasa', service: 'Gentleman Cut + Wash', barber: 'Fajar', amount: 65000, method: 'QRIS' },
    { type: 'income', date: d(2), time: '15:10', customer: 'Kevin', category: 'Dewasa', service: 'Perming / Styling', barber: 'Rama', amount: 220000, method: 'QRIS' },
    { type: 'income', date: d(3), time: '18:00', customer: 'Dimas', category: 'Dewasa', service: 'Gentleman Cut + Wash', barber: 'Andi', amount: 65000, method: 'Tunai' },
    { type: 'income', date: d(4), time: '12:45', customer: 'Faisal', category: 'Dewasa', service: 'Haircut + Tonic', barber: 'Fajar', amount: 70000, method: 'QRIS' },
    { type: 'income', date: d(5), time: '17:20', customer: 'Yoga', category: 'Dewasa', service: 'Gentleman Cut + Wash', barber: 'Andi', amount: 65000, method: 'Tunai' },
    { type: 'income', date: d(6), time: '14:00', customer: 'Reza', category: 'Dewasa', service: 'Haircut + Beard Trim', barber: 'Rama', amount: 75000, method: 'QRIS' }
  ];

  var sampleBeban = [
    { type: 'expense', date: d(0), time: '10:15', itemName: 'Pomade & Hair Tonic Stok', qty: '6 pcs', vendor: 'Supplier Barber', amount: 240000, method: 'Transfer' },
    { type: 'expense', date: d(1), time: '09:30', itemName: 'Token Listrik & Air', qty: '1 bln', vendor: 'PLN / PDAM', amount: 350000, method: 'QRIS' },
    { type: 'expense', date: d(3), time: '11:00', itemName: 'Silet & Handuk Disposable', qty: '2 box', vendor: 'Toko Alat Cukur', amount: 125000, method: 'Tunai' },
    { type: 'expense', date: d(5), time: '13:45', itemName: 'Kopi & Minuman Tamu', qty: '1 paket', vendor: 'Minimarket', amount: 85000, method: 'Tunai' }
  ];

  var combined = samplePendapatan.map(function (p) {
    return { type: 'income', title: p.service + ' - ' + p.customer, subtitle: 'Capster: ' + p.barber, date: p.date, time: p.time, amount: p.amount };
  }).concat(sampleBeban.map(function (b) {
    return { type: 'expense', title: b.itemName, subtitle: b.vendor, date: b.date, time: b.time, amount: b.amount };
  }));

  combined.sort(function (a, b) {
    return ((b.date + ' ' + b.time) > (a.date + ' ' + a.time)) ? 1 : -1;
  });

  window.MOCK_DASHBOARD_DATA = {
    today: todayStr,
    monthPrefix: monthPrefix,
    yearPrefix: yearPrefix,
    profile: {
      namaBarbershop: 'BarberFlow Studio (Demo)',
      alamat: 'Jl. Merdeka No. 12, Makassar',
      jamBuka: '10:00',
      jamTutup: '22:00'
    },
    investors: [
      { nama: 'Investor A (Owner)', kontak: '0812xxxx', bagiHasilPct: 50, modal: 25000000, rekening: 'BCA' },
      { nama: 'Investor B (Partner)', kontak: '0813xxxx', bagiHasilPct: 50, modal: 25000000, rekening: 'Mandiri' }
    ],
    capsters: [
      { nama: 'Andi', alias: 'Andi', komisi: 40, status: 'Aktif' },
      { nama: 'Fajar', alias: 'Fajar', komisi: 40, status: 'Aktif' },
      { nama: 'Rama', alias: 'Rama', komisi: 45, status: 'Aktif' }
    ],
    overCarryDeficit: 0,
    recentTransactions: combined.slice(0, 10),
    pendapatan: samplePendapatan,
    beban: sampleBeban,
    closing: []
  };
})();
