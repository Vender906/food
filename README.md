# Кухонна книга

Застосунок для вибору страв: понад 600 рецептів з фото, фільтри за продуктами, калоріями, кухнями й складністю,
меню на тиждень з підрахунком калорій і БЖВ, список покупок, режим готування з таймерами, імпорт рецептів за посиланням.

Працює повністю в браузері, встановлюється на телефон як застосунок і відкривається без інтернету.

## Запуск локально

```bash
npm install
npm run dev      # розробка: http://localhost:5173
npm start        # зібрана версія (як на сайті)
```

## Публікація

Кожен push у гілку `main` автоматично збирає сайт і публікує його на GitHub Pages
(`.github/workflows/deploy.yml`). Один раз потрібно ввімкнути: **Settings → Pages → Source: GitHub Actions**.

## Акаунти й синхронізація (Firebase)

Кожна людина входить через Google або пошту й пароль — книга, меню, дегустації, фото й профіль синхронізуються
між її пристроями. Поки `src/firebase-config.ts` порожній, сайт працює без входу (дані лише в браузері).

Налаштування (один раз, безкоштовний план Spark):

1. [console.firebase.google.com](https://console.firebase.google.com) → **Create a project** (Google Analytics можна вимкнути).
2. **Build → Authentication → Get started → Sign-in method**: увімкнути **Google** і **Email/Password**.
3. **Authentication → Settings → Authorized domains → Add domain**: `vender906.github.io`.
4. **Build → Firestore Database → Create database** (локація `eur3`, режим *production*) → вкладка **Rules** →
   вставити вміст [`firestore.rules`](firestore.rules) → **Publish**.
5. **⚙ Project settings → General → Your apps → Web (`</>`)** → зареєструвати застосунок (без Hosting) →
   скопіювати значення `firebaseConfig` у `src/firebase-config.ts`.

Дані в Firestore: `users/{uid}` — профіль (ім'я, аватар); `users/{uid}/sync/{book,plan,tastings}` — лише відмінності
від вбудованих рецептів; `users/{uid}/photos/{id}` — стиснуті фото.

Без Firebase лишається стара синхронізація через приватний Gist (меню «⋯» → «Синхронізація», токен GitHub з правом **gist**).
