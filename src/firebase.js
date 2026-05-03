import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyD_8NI-hCG5OqpSIafMdGhgLoXNlxi6ziE",
  authDomain: "catatuang-ai-19a56.firebaseapp.com",
  projectId: "catatuang-ai-19a56",
  storageBucket: "catatuang-ai-19a56.firebasestorage.app",
  messagingSenderId: "526072673901",
  appId: "1:526072673901:web:ce913ba00fc61482af7164"
};

// 1. Inisialisasi Firebase
const app = initializeApp(firebaseConfig);

// 2. Export variabel agar bisa di-import di App.js
// Bagian ini yang membuat error kamu hilang:
export const auth = getAuth(app);
export const db = getFirestore(app);