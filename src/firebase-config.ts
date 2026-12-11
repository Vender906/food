/**
 * Налаштування проєкту Firebase: Консоль Firebase → ⚙ Project settings → Your apps → Web app → SDK setup → Config.
 * Це не секрет: значення однакові для всіх відвідувачів сайту, а чужі дані захищають правила Firestore.
 * Якщо поля порожні — сайт працює без входу (усе зберігається лише в браузері).
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyASOwl6odd-jeK16fXbUPFsT7rqfV2mQ1U',
  authDomain: 'kitchen-book-d8d7c.firebaseapp.com',
  projectId: 'kitchen-book-d8d7c',
  storageBucket: 'kitchen-book-d8d7c.firebasestorage.app',
  messagingSenderId: '466703226345',
  appId: '1:466703226345:web:3c7f7cc545d3547f86a778',
};
