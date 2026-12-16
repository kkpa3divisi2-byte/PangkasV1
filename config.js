/**
 * Konfigurasi Frontend BarberFlow
 * - GAS_API_URL: URL Web App Google Apps Script penghubung (api-gas)
 * - SUPABASE: Disiapkan untuk tahap integrasi Login with Google berikutnya
 */
window.APP_CONFIG = {
  // Ganti dengan URL Web App hasil deploy dari folder api-gas/, atau atur langsung lewat menu Profil -> Koneksi Google Apps Script
  DEFAULT_GAS_API_URL: 'https://script.google.com/macros/s/AKfycbyb96ls0iV029vwQGRJgbTi9dYUz9qIrON3st00EWq3Sqc7gngKkq5JZL01qo5jb5lf/exec',
  STORAGE_KEY_GAS_URL: 'barberflow_gas_api_url',
  STORAGE_KEY_AUTH: 'barberflow_logged_in',

  // Placeholder untuk integrasi Supabase Google OAuth tahap berikutnya
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: ''
};
