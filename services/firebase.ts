// File: src/services/firebase.ts
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// --- DÁN MÃ CONFIG CỦA BẠN VÀO ĐÂY ---
const firebaseConfig = {
  apiKey: "AIzaSyC0fh4AHHeU1jvauX8zHNVz5jxn7s6NJhM",
  authDomain: "quan-ly-kp24.firebaseapp.com",
  projectId: "quan-ly-kp24",
  storageBucket: "quan-ly-kp24.firebasestorage.app",
  messagingSenderId: "892651642089",
  appId: "1:892651642089:web:aa8803562bd70c47336478",
  measurementId: "G-JR9HYR4WYV"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);