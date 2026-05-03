import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));

// Hapus tag <React.StrictMode> agar render tidak dilakukan dua kali di awal.
// Ini membantu menstabilkan koneksi sinkronisasi Firebase pada aplikasi Anda.
root.render(
    <App />
);

// Jika ingin mulai mengukur performa, biarkan baris di bawah ini
reportWebVitals();