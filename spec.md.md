# 📐 Technical Specification — Workout Tracker

> **Документ для AI-агента (Antigravity)**  
> Версия: 1.0 | Дата: 28 декабря 2026  
> На основе: PRD «Учёт тренировок»

---

## 1. Context & Goal

Создать **одностраничное веб-приложение** для ручного учёта силовых тренировок с разделением по группам мышц (сплит-система). Приложение должно состоять ровно из **трёх файлов**: `index.html`, `styles.css`, `app.js`. Данные хранятся в `localStorage`. Никаких внешних зависимостей, фреймворков, сборщиков и CDN — только чистый HTML/CSS/JS.

**Ключевой принцип:** код должен быть читаемым, модульным внутри `app.js`, без глобального мусора, с понятными именами функций.

---

## 2. Tech Stack

| Слой | Технология | Версия |
|------|-----------|--------|
| Разметка | HTML5 | семантическая |
| Стили | CSS3 | Custom Properties, Flexbox, Grid |
| Логика | JavaScript | ES6+ (без транспиляции) |
| Хранилище | `localStorage` | ключ `workout_tracker_data` |
| Зависимости | **отсутствуют** | — |

---

## 3. File Structure

```
workout-tracker/
├── index.html       # ~150 строк. Только разметка + подключение скрипта
├── styles.css       # ~400 строк. Дизайн-система + компоненты + адаптив
└── app.js           # ~500 строк. Вся логика, модульная структура
```

Все три файла должны лежать в корне одной папки. Относительный путь подключения: `<script src="app.js" defer></script>`.

---

## 4. Data Model

### 4.1. Схема тренировки

```typescript
interface Workout {
  id: string;                 // crypto.randomUUID()
  date: string;               // "YYYY-MM-DD" (ISO)
  type: WorkoutType;          // см. 4.2
  notes: string;              // опционально, до 500 символов
  exercises: Exercise[];
  createdAt: number;          // Date.now()
  updatedAt: number;
}

interface Exercise {
  id: string;                 // crypto.randomUUID()
  name: string;               // название упражнения
  sets: Set[];                // минимум 1 подход
}

interface Set {
  weight: number;             // кг, >= 0
  reps: number;               // повторения, целое, >= 1
}

type WorkoutType =
  | "legs"
  | "chest"
  | "back"
  | "arms"
  | "shoulders"
  | "abs"
  | "cardio"
  | "full";
```

### 4.2. Метаданные типов тренировок

```javascript
const WORKOUT_TYPES = {
  legs:      { label: "День ног",   emoji: "🦵", color: "#3b82f6" },
  chest:     { label: "День груди", emoji: "💪", color: "#ef4444" },
  back:      { label: "День спины", emoji: "🏋️", color: "#10b981" },
  arms:      { label: "День рук",   emoji: "🤸", color: "#f97316" },
  shoulders: { label: "День плеч",  emoji: "🏃", color: "#8b5cf6" },
  abs:       { label: "Пресс",      emoji: "🔥", color: "#eab308" },
  cardio:    { label: "Кардио",     emoji: "❤️", color: "#ec4899" },
  full:      { label: "Полная",     emoji: "⚡", color: "#6b7280" }
};
```

### 4.3. Хранилище

- **Ключ:** `workout_tracker_data`
- **Формат:** JSON-строка, массив объектов `Workout`
- **Пустое значение:** `"[]"` (не `null`, не `undefined`)
- **Версия схемы:** `workout_tracker_schema_v1` (для будущих миграций)

---

## 5. HTML Specification (`index.html`)

### 5.1. Обязательная структура

```html
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Учёт тренировок</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <header class="app-header">...</header>
  <main class="app-main">
    <section class="filters">...</section>
    <section class="workouts-list">...</section>
  </main>
  <div class="modal-backdrop" hidden>
    <dialog class="modal">...</dialog>
  </div>
  <button class="fab" aria-label="Добавить тренировку">+</button>
  <script src="app.js" defer></script>
</body>
</html>
```

### 5.2. Header

```html
<header class="app-header">
  <h1 class="app-title">🏋️ Учёт тренировок</h1>
  <div class="header-actions">
    <button id="btn-export" class="btn btn-ghost">Экспорт</button>
    <button id="btn-import" class="btn btn-ghost">Импорт</button>
    <input type="file" id="file-import" accept=".json" hidden>
  </div>
</header>
```

### 5.3. Фильтры

```html
<section class="filters">
  <div class="filter-chips" id="filter-chips">
    <button class="chip active" data-type="all">Все</button>
    <button class="chip" data-type="legs">🦵 Ноги</button>
    <button class="chip" data-type="chest">💪 Грудь</button>
    <button class="chip" data-type="back">🏋️ Спина</button>
    <button class="chip" data-type="arms">🤸 Руки</button>
    <button class="chip" data-type="shoulders">🏃 Плечи</button>
    <button class="chip" data-type="abs">🔥 Пресс</button>
    <button class="chip" data-type="cardio">❤️ Кардио</button>
    <button class="chip" data-type="full">⚡ Полная</button>
  </div>
</section>
```

### 5.4. Контейнер списка

```html
<section class="workouts-list" id="workouts-list">
  <!-- Карточки рендерятся динамически через JS -->
  <div class="empty-state" hidden>
    <p>Нет тренировок. Нажмите «+», чтобы добавить первую.</p>
  </div>
</section>
```

### 5.5. Модалка (использовать `<dialog>`)

```html
<div class="modal-backdrop" id="modal-backdrop" hidden>
  <dialog class="modal" id="workout-modal">
    <form id="workout-form">
      <header class="modal-header">
        <h2 id="modal-title">Новая тренировка</h2>
        <button type="button" class="btn-icon" data-close aria-label="Закрыть">×</button>
      </header>

      <div class="form-body">
        <label class="field">
          <span>Дата</span>
          <input type="date" id="f-date" required>
        </label>

        <label class="field">
          <span>Тип тренировки</span>
          <select id="f-type" required>
            <option value="">— выберите —</option>
            <!-- опции генерируются из WORKOUT_TYPES -->
          </select>
        </label>

        <label class="field">
          <span>Заметки (необязательно)</span>
          <textarea id="f-notes" rows="2" maxlength="500"></textarea>
        </label>

        <fieldset class="exercises-fieldset">
          <legend>Упражнения</legend>
          <div id="exercises-container"></div>
          <button type="button" id="btn-add-exercise" class="btn btn-outline">
            + Добавить упражнение
          </button>
        </fieldset>
      </div>

      <footer class="modal-footer">
        <button type="button" class="btn btn-ghost" data-close>Отмена</button>
        <button type="submit" class="btn btn-primary">Сохранить</button>
      </footer>
    </form>
  </dialog>
</div>
```

### 5.6. Шаблон упражнения (клонится JS-ом)

```html
<template id="tpl-exercise">
  <div class="exercise-card" data-exercise-id="">
    <header class="exercise-header">
      <input type="text" class="exercise-name" placeholder="Название упражнения" required>
      <button type="button" class="btn-icon btn-remove-exercise" aria-label="Удалить упражнение">×</button>
    </header>
    <table class="sets-table">
      <thead>
        <tr><th>Подход</th><th>Вес (кг)</th><th>Повторы</th><th></th></tr>
      </thead>
      <tbody class="sets-body"></tbody>
    </table>
    <button type="button" class="btn btn-text btn-add-set">+ подход</button>
  </div>
</template>
```

### 5.7. Шаблон подхода

```html
<template id="tpl-set">
  <tr class="set-row">
    <td class="set-number">1</td>
    <td><input type="number" class="set-weight" min="0" step="0.5" required></td>
    <td><input type="number" class="set-reps" min="1" step="1" required></td>
    <td><button type="button" class="btn-icon btn-remove-set" aria-label="Удалить подход">×</button></td>
  </tr>
</template>
```

### 5.8. FAB (floating action button)

```html
<button class="fab" id="fab-add" aria-label="Добавить тренировку">+</button>
```

---

## 6. CSS Specification (`styles.css`)

### 6.1. Дизайн-система (Custom Properties)

```css
:root {
  /* Цвета */
  --color-bg: #f5f6f8;
  --color-surface: #ffffff;
  --color-text: #1a1a1a;
  --color-text-muted: #6b7280;
  --color-border: #e5e7eb;
  --color-primary: #3b82f6;
  --color-primary-hover: #2563eb;
  --color-danger: #ef4444;
  --color-success: #10b981;

  /* Типографика */
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-mono: "SF Mono", Monaco, Consolas, monospace;
  --fs-xs: 0.75rem;
  --fs-sm: 0.875rem;
  --fs-base: 1rem;
  --fs-lg: 1.125rem;
  --fs-xl: 1.5rem;
  --fs-2xl: 2rem;

  /* Отступы */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;

  /* Радиусы */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 16px;
  --radius-full: 999px;

  /* Тени */
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 12px rgba(0,0,0,0.08);
  --shadow-lg: 0 10px 30px rgba(0,0,0,0.12);

  /* Transition */
  --transition: 150ms ease;
}
```

### 6.2. Базовые стили

```css
* { box-sizing: border-box; margin: 0; padding: 0; }
html { font-size: 16px; }
body {
  font-family: var(--font-sans);
  background: var(--color-bg);
  color: var(--color-text);
  line-height: 1.5;
  min-height: 100vh;
}
button { font: inherit; cursor: pointer; border: none; background: none; }
input, select, textarea { font: inherit; }
```

### 6.3. Компоненты

#### Header
- Высота: 64px
- Фон: `var(--color-surface)`
- Тень: `var(--shadow-sm)`
- Позиция: `sticky; top: 0; z-index: 10`
- Внутренние отступы: `0 var(--space-6)`
- Flex: `space-between`, `align-items: center`

#### Кнопки
- `.btn`: padding `0.5rem 1rem`, border-radius `var(--radius-md)`, transition `var(--transition)`
- `.btn-primary`: bg `var(--color-primary)`, color white, hover `var(--color-primary-hover)`
- `.btn-ghost`: bg transparent, color `var(--color-text)`, hover bg `var(--color-border)`
- `.btn-outline`: border `1px solid var(--color-border)`, hover bg `var(--color-bg)`
- `.btn-text`: color `var(--color-primary)`, padding `0.25rem 0`
- `.btn-icon`: размер 32×32px, border-radius `var(--radius-full)`, hover bg `var(--color-bg)`
- `.btn-danger`: цвет `var(--color-danger)`

#### Фильтры (chips)
- Контейнер: flex, gap `var(--space-2)`, wrap, padding `var(--space-4) var(--space-6)`
- `.chip`: padding `0.4rem 0.9rem`, border-radius `var(--radius-full)`, border `1px solid var(--color-border)`, bg `var(--color-surface)`, font-size `var(--fs-sm)`
- `.chip.active`: bg `var(--color-primary)`, color white, border-color `var(--color-primary)`

#### Карточка тренировки
- Фон: `var(--color-surface)`
- Border-radius: `var(--radius-lg)`
- Padding: `var(--space-4)`
- Тень: `var(--shadow-sm)`
- Hover: `var(--shadow-md)`, transition `var(--transition)`
- Левая граница 4px — цвет типа тренировки (из `WORKOUT_TYPES[type].color`)
- Шапка: flex `space-between`, дата крупно, тип — chip справа
- Тело: список упражнений, каждое — название + таблица подходов
- Футер: кнопки «Редактировать» и «Удалить»

#### Список тренировок
- CSS Grid: `grid-template-columns: repeat(auto-fill, minmax(340px, 1fr))`
- Gap: `var(--space-4)`
- Padding: `var(--space-4) var(--space-6)`

#### Модалка
- Backdrop: `position: fixed`, `inset: 0`, bg `rgba(0,0,0,0.5)`, backdrop-filter `blur(4px)`, z-index `100`
- `.modal`: max-width `640px`, width `90vw`, max-height `90vh`, overflow-y `auto`, bg `var(--color-surface)`, border-radius `var(--radius-lg)`, padding `var(--space-6)`
- Анимация появления: `@keyframes fadeIn` (opacity 0→1, scale 0.96→1)

#### Форма
- `.field`: display block, margin-bottom `var(--space-4)`
- `.field span`: display block, font-size `var(--fs-sm)`, color `var(--color-text-muted)`, margin-bottom `var(--space-1)`
- `input, select, textarea`: width 100%, padding `0.6rem 0.8rem`, border `1px solid var(--color-border)`, border-radius `var(--radius-md)`, focus border-color `var(--color-primary)`

#### Упражнение внутри формы
- `.exercise-card`: border `1px solid var(--color-border)`, border-radius `var(--radius-md)`, padding `var(--space-3)`, margin-bottom `var(--space-3)`
- Таблица подходов: width 100%, компактная, input внутри td
- Кнопка «+ подход»: мелкая, текстовая

#### FAB
- `position: fixed`, `bottom: 24px`, `right: 24px`
- Размер: 56×56px
- Border-radius: `var(--radius-full)`
- Bg: `var(--color-primary)`, color white, font-size 28px
- Тень: `var(--shadow-lg)`
- Hover: scale `1.05`, bg `var(--color-primary-hover)`
- Z-index: `20`

#### Empty state
- Центрирование по контейнеру
- Цвет текста: `var(--color-text-muted)`
- Padding: `var(--space-8)`

### 6.4. Адаптивность

```css
/* Mobile (< 768px) */
@media (max-width: 767px) {
  .app-header { flex-direction: column; height: auto; padding: var(--space-3); gap: var(--space-2); }
  .header-actions { width: 100%; justify-content: space-between; }
  .workouts-list { grid-template-columns: 1fr; padding: var(--space-3); }
  .filters { padding: var(--space-3); overflow-x: auto; }
  .filter-chips { flex-wrap: nowrap; }
  .modal { width: 95vw; padding: var(--space-4); }
}

/* Tablet (768–1024px) */
@media (min-width: 768px) and (max-width: 1024px) {
  .workouts-list { grid-template-columns: repeat(2, 1fr); }
}

/* Desktop (> 1024px) */
@media (min-width: 1025px) {
  .workouts-list { grid-template-columns: repeat(3, 1fr); max-width: 1400px; margin: 0 auto; }
}
```

### 6.5. Утилиты и анимации

```css
[hidden] { display: none !important; }

@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.96); }
  to   { opacity: 1; transform: scale(1); }
}
.modal[open] { animation: fadeIn 200ms ease-out; }

@keyframes slideUp {
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: translateY(0); }
}
.workout-card { animation: slideUp 200ms ease-out; }
```

---

## 7. JavaScript Specification (`app.js`)

### 7.1. Архитектура

Использовать **IIFE-модули** или простой объектный паттерн. Никаких глобальных переменных кроме точки входа.

```javascript
// app.js
(function() {
  'use strict';

  // === Константы ===
  const STORAGE_KEY = 'workout_tracker_data';
  const WORKOUT_TYPES = { /* см. раздел 4.2 */ };

  // === Состояние ===
  const state = {
    workouts: [],
    currentFilter: 'all',
    editingId: null
  };

  // === Модули ===
  const Storage = { /* ... */ };
  const UI = { /* ... */ };
  const Events = { /* ... */ };
  const Validator = { /* ... */ };

  // === Инициализация ===
  function init() {
    state.workouts = Storage.load();
    UI.renderTypesSelect();
    UI.renderFilters();
    UI.renderList();
    Events.bind();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
```

### 7.2. Модуль `Storage`

```javascript
const Storage = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('Storage load error:', e);
      return [];
    }
  },

  save(workouts) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workouts));
      return true;
    } catch (e) {
      console.error('Storage save error:', e);
      alert('Не удалось сохранить данные. Возможно, хранилище переполнено.');
      return false;
    }
  },

  exportJSON(workouts) {
    const blob = new Blob([JSON.stringify(workouts, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workouts-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  },

  importJSON(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          if (!Array.isArray(data)) throw new Error('Ожидается массив');
          const valid = data.every(w => w.id && w.date && w.type && Array.isArray(w.exercises));
          if (!valid) throw new Error('Некорректная структура');
          resolve(data);
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Ошибка чтения файла'));
      reader.readAsText(file);
    });
  }
};
```

### 7.3. Модуль `UI`

```javascript
const UI = {
  // Рендер списка тренировок с учётом фильтра
  renderList() {
    const container = document.getElementById('workouts-list');
    const emptyState = container.querySelector('.empty-state');

    container.querySelectorAll('.workout-card').forEach(el => el.remove());

    const filtered = state.currentFilter === 'all'
      ? state.workouts
      : state.workouts.filter(w => w.type === state.currentFilter);

    const sorted = [...filtered].sort((a, b) =>
      new Date(b.date) - new Date(a.date) || b.createdAt - a.createdAt
    );

    if (sorted.length === 0) {
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    sorted.forEach(w => {
      const card = this.createWorkoutCard(w);
      container.insertBefore(card, emptyState);
    });
  },

  // Создание карточки тренировки
  createWorkoutCard(workout) {
    const meta = WORKOUT_TYPES[workout.type];
    const card = document.createElement('article');
    card.className = 'workout-card';
    card.style.borderLeftColor = meta.color;
    card.dataset.id = workout.id;

    const dateFormatted = new Date(workout.date).toLocaleDateString('ru-RU', {
      day: 'numeric', month: 'long', year: 'numeric'
    });

    const exercisesHTML = workout.exercises.map(ex => `
      <div class="exercise-item">
        <strong>${this.escapeHtml(ex.name)}</strong>
        <div class="sets-summary">
          ${ex.sets.map(s => `${s.weight}кг×${s.reps}`).join(', ')}
        </div>
      </div>
    `).join('');

    card.innerHTML = `
      <header class="card-header">
        <div class="card-date">${dateFormatted}</div>
        <span class="chip chip-type" style="background:${meta.color};color:white">
          ${meta.emoji} ${meta.label}
        </span>
      </header>
      <div class="card-body">${exercisesHTML}</div>
      ${workout.notes ? `<div class="card-notes">${this.escapeHtml(workout.notes)}</div>` : ''}
      <footer class="card-footer">
        <button class="btn btn-text btn-edit" data-id="${workout.id}">✏️ Редактировать</button>
        <button class="btn btn-text btn-delete" data-id="${workout.id}" style="color:var(--color-danger)">🗑 Удалить</button>
      </footer>
    `;
    return card;
  },

  // Рендер опций в select типов
  renderTypesSelect() {
    const select = document.getElementById('f-type');
    Object.entries(WORKOUT_TYPES).forEach(([key, meta]) => {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${meta.emoji} ${meta.label}`;
      select.appendChild(opt);
    });
  },

  // Подсветка активного фильтра
  renderFilters() {
    document.querySelectorAll('#filter-chips .chip').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.type === state.currentFilter);
    });
  },

  // Открытие модалки
  openModal(workout = null) {
    const modal = document.getElementById('workout-modal');
    const backdrop = document.getElementById('modal-backdrop');
    const form = document.getElementById('workout-form');
    const title = document.getElementById('modal-title');

    form.reset();
    document.getElementById('exercises-container').innerHTML = '';

    if (workout) {
      state.editingId = workout.id;
      title.textContent = 'Редактирование тренировки';
      document.getElementById('f-date').value = workout.date;
      document.getElementById('f-type').value = workout.type;
      document.getElementById('f-notes').value = workout.notes || '';
      workout.exercises.forEach(ex => this.addExerciseToForm(ex));
    } else {
      state.editingId = null;
      title.textContent = 'Новая тренировка';
      document.getElementById('f-date').value = new Date().toISOString().slice(0, 10);
      this.addExerciseToForm();
    }

    backdrop.hidden = false;
    modal.showModal?.() || modal.setAttribute('open', '');
  },

  closeModal() {
    const modal = document.getElementById('workout-modal');
    const backdrop = document.getElementById('modal-backdrop');
    modal.close?.();
    backdrop.hidden = true;
    state.editingId = null;
  },

  // Добавление упражнения в форму (из шаблона или с данными)
  addExerciseToForm(exercise = null) {
    const tpl = document.getElementById('tpl-exercise');
    const clone = tpl.content.cloneNode(true);
    const card = clone.querySelector('.exercise-card');
    card.dataset.exerciseId = exercise?.id || crypto.randomUUID();

    if (exercise) {
      card.querySelector('.exercise-name').value = exercise.name;
      exercise.sets.forEach(s => this.addSetToExercise(card, s));
    } else {
      this.addSetToExercise(card);
    }

    document.getElementById('exercises-container').appendChild(clone);
  },

  addSetToExercise(exerciseCard, setData = null) {
    const tpl = document.getElementById('tpl-set');
    const clone = tpl.content.cloneNode(true);
    const row = clone.querySelector('.set-row');
    const tbody = exerciseCard.querySelector('.sets-body');
    const setNumber = tbody.children.length + 1;

    row.querySelector('.set-number').textContent = setNumber;
    if (setData) {
      row.querySelector('.set-weight').value = setData.weight;
      row.querySelector('.set-reps').value = setData.reps;
    }
    tbody.appendChild(clone);
  },

  // Сериализация формы в объект Workout
  serializeForm() {
    const date = document.getElementById('f-date').value;
    const type = document.getElementById('f-type').value;
    const notes = document.getElementById('f-notes').value.trim();

    const exercises = [];
    document.querySelectorAll('#exercises-container .exercise-card').forEach(card => {
      const name = card.querySelector('.exercise-name').value.trim();
      if (!name) return;

      const sets = [];
      card.querySelectorAll('.set-row').forEach(row => {
        const weight = parseFloat(row.querySelector('.set-weight').value);
        const reps = parseInt(row.querySelector('.set-reps').value, 10);
        if (!isNaN(weight) && !isNaN(reps) && reps > 0) {
          sets.push({ weight, reps });
        }
      });

      if (sets.length > 0) {
        exercises.push({
          id: card.dataset.exerciseId || crypto.randomUUID(),
          name,
          sets
        });
      }
    });

    return { date, type, notes, exercises };
  },

  // Утилита: экранирование HTML
  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  },

  // Уведомление (простое)
  notify(message, type = 'info') {
    alert(message);
  }
};
```

### 7.4. Модуль `Validator`

```javascript
const Validator = {
  validate(data) {
    const errors = [];
    if (!data.date) errors.push('Укажите дату');
    if (!data.type) errors.push('Выберите тип тренировки');
    if (data.exercises.length === 0) errors.push('Добавьте хотя бы одно упражнение');
    data.exercises.forEach((ex, i) => {
      if (!ex.name) errors.push(`Упражнение #${i+1}: укажите название`);
      if (ex.sets.length === 0) errors.push(`Упражнение "${ex.name}": добавьте хотя бы один подход`);
    });
    return errors;
  }
};
```

### 7.5. Модуль `Events`

```javascript
const Events = {
  bind() {
    // FAB
    document.getElementById('fab-add').addEventListener('click', () => UI.openModal());

    // Закрытие модалки
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => UI.closeModal());
    });

    // Клик по backdrop
    document.getElementById('modal-backdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modal-backdrop') UI.closeModal();
    });

    // Esc закрывает модалку
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') UI.closeModal();
    });

    // Добавление упражнения
    document.getElementById('btn-add-exercise').addEventListener('click', () => {
      UI.addExerciseToForm();
    });

    // Делегирование: удаление упражнения / добавление подхода / удаление подхода
    document.getElementById('exercises-container').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const card = btn.closest('.exercise-card');

      if (btn.classList.contains('btn-remove-exercise')) {
        card.remove();
      } else if (btn.classList.contains('btn-add-set')) {
        UI.addSetToExercise(card);
      } else if (btn.classList.contains('btn-remove-set')) {
        btn.closest('.set-row').remove();
        card.querySelectorAll('.set-row').forEach((row, i) => {
          row.querySelector('.set-number').textContent = i + 1;
        });
      }
    });

    // Сабмит формы
    document.getElementById('workout-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSave();
    });

    // Фильтры
    document.getElementById('filter-chips').addEventListener('click', (e) => {
      const chip = e.target.closest('.chip');
      if (!chip) return;
      state.currentFilter = chip.dataset.type;
      UI.renderFilters();
      UI.renderList();
    });

    // Делегирование: редактирование / удаление в списке
    document.getElementById('workouts-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;

      if (btn.classList.contains('btn-edit')) {
        const w = state.workouts.find(x => x.id === id);
        if (w) UI.openModal(w);
      } else if (btn.classList.contains('btn-delete')) {
        if (confirm('Удалить тренировку? Это действие нельзя отменить.')) {
          state.workouts = state.workouts.filter(x => x.id !== id);
          Storage.save(state.workouts);
          UI.renderList();
        }
      }
    });

    // Экспорт
    document.getElementById('btn-export').addEventListener('click', () => {
      if (state.workouts.length === 0) {
        UI.notify('Нет данных для экспорта');
        return;
      }
      Storage.exportJSON(state.workouts);
    });

    // Импорт
    document.getElementById('btn-import').addEventListener('click', () => {
      document.getElementById('file-import').click();
    });
    document.getElementById('file-import').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = await Storage.importJSON(file);
        if (!confirm(`Импортировать ${data.length} тренировок? Текущие данные будут заменены.`)) return;
        state.workouts = data;
        Storage.save(state.workouts);
        UI.renderList();
        UI.notify('Импорт выполнен успешно');
      } catch (err) {
        UI.notify('Ошибка импорта: ' + err.message);
      }
      e.target.value = '';
    });
  },

  handleSave() {
    const data = UI.serializeForm();
    const errors = Validator.validate(data);
    if (errors.length > 0) {
      UI.notify(errors.join('\n'));
      return;
    }

    const now = Date.now();

    if (state.editingId) {
      const idx = state.workouts.findIndex(w => w.id === state.editingId);
      if (idx !== -1) {
        state.workouts[idx] = {
          ...state.workouts[idx],
          ...data,
          updatedAt: now
        };
      }
    } else {
      const newWorkout = {
        id: crypto.randomUUID(),
        ...data,
        createdAt: now,
        updatedAt: now
      };
      state.workouts.push(newWorkout);
    }

    if (Storage.save(state.workouts)) {
      UI.closeModal();
      UI.renderList();
    }
  }
};
```

---

## 8. Edge Cases & Validation

| Ситуация | Обработка |
|----------|-----------|
| `localStorage` недоступен / переполнен | Показывать alert, не терять данные формы |
| Пустой `localStorage` | Инициализировать `[]`, показать empty state |
| Повреждённый JSON | Вернуть `[]`, залогировать ошибку |
| Невалидный JSON при импорте | Alert с описанием ошибки, данные не менять |
| Пустая форма | Валидация до сохранения, список ошибок |
| Упражнение без подходов | Не сериализовать его (пропускать) |
| Отрицательный вес / повторы | `min="0"` / `min="1"` на input + валидация в JS |
| Дата в будущем | Разрешено (планирование) |
| Удаление последнего упражнения в форме | Разрешить, но при сохранении — ошибка валидации |
| Клик вне модалки | Закрытие |
| Esc | Закрытие |
| Повторный выбор того же файла для импорта | Сброс `input.value` |

---

## 9. Acceptance Criteria (Definition of Done)

- [ ] Три файла в корне: `index.html`, `styles.css`, `app.js`
- [ ] Нет внешних зависимостей, CDN, фреймворков
- [ ] Приложение открывается в браузере двойным кликом на `index.html`
- [ ] Можно добавить тренировку: дата, тип, 1+ упражнений с 1+ подходами
- [ ] Дата по умолчанию — сегодня
- [ ] Список тренировок отображается карточками, отсортированными по дате (новые сверху)
- [ ] Цветная левая граница карточки соответствует типу тренировки
- [ ] Фильтры по типу работают, есть кнопка «Все»
- [ ] Редактирование тренировки открывает модалку с предзаполненными данными
- [ ] Удаление тренировки — с подтверждением через `confirm()`
- [ ] Данные сохраняются в `localStorage` и переживают перезагрузку
- [ ] Экспорт скачивает JSON-файл с датой в имени
- [ ] Импорт принимает JSON, заменяет данные с подтверждением
- [ ] Валидация не пропускает пустые обязательные поля
- [ ] Адаптив: 1 колонка на mobile, 2 на tablet, 3 на desktop
- [ ] FAB-кнопка видна и доступна на mobile
- [ ] Модалка закрывается по Esc, клику на backdrop, кнопке ×
- [ ] Нет ошибок в консоли при стандартных сценариях
- [ ] Семантическая разметка (`<header>`, `<main>`, `<article>`, `<dialog>`)
- [ ] ARIA-атрибуты на иконках-кнопках (`aria-label`)

---

## 10. Example Data (для тестирования)

```json
[
  {
    "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "date": "2026-12-27",
    "type": "legs",
    "notes": "Хорошее самочувствие, добавил вес",
    "exercises": [
      {
        "id": "ex-001",
        "name": "Приседания со штангой",
        "sets": [
          { "weight": 60, "reps": 12 },
          { "weight": 80, "reps": 10 },
          { "weight": 100, "reps": 6 }
        ]
      },
      {
        "id": "ex-002",
        "name": "Румынская тяга",
        "sets": [
          { "weight": 70, "reps": 10 },
          { "weight": 80, "reps": 8 }
        ]
      }
    ],
    "createdAt": 1735257600000,
    "updatedAt": 1735257600000
  },
  {
    "id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    "date": "2026-12-25",
    "type": "chest",
    "notes": "",
    "exercises": [
      {
        "id": "ex-003",
        "name": "Жим лёжа",
        "sets": [
          { "weight": 70, "reps": 10 },
          { "weight": 80, "reps": 8 },
          { "weight": 90, "reps": 5 }
        ]
      }
    ],
    "createdAt": 1735084800000,
    "updatedAt": 1735084800000
  }
]
```

---

## 11. Out of Scope (v1.0)

Следующее **НЕ** реализуется в этой версии:
- ❌ Тёмная тема (только светлая)
- ❌ Графики и статистика
- ❌ Шаблоны тренировок
- ❌ PWA / Service Worker
- ❌ Синхронизация между устройствами
- ❌ Бэкенд / база данных
- ❌ Авторизация пользователей
- ❌ Напоминания / push-уведомления
- ❌ Единицы измерения (только кг и повторы)

---

## 12. Definition of Ready (для AI-агента)

Перед началом генерации кода убедись, что:
1. Понятна структура данных (раздел 4)
2. Понятна архитектура JS-модулей (раздел 7.1)
3. Известны все CSS-переменные и компоненты (раздел 6)
4. Понятны все пользовательские сценарии (раздел 8)
5. Есть пример данных для smoke-теста (раздел 10)

---

**Конец спецификации.**  
После реализации — прогнать по чек-листу из раздела 9. Все пункты должны быть ✅.