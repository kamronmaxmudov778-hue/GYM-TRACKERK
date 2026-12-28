(function () {
  'use strict';

  // === Константы ===
  const STORAGE_KEY = 'workout_tracker_data';
  const SCHEMA_KEY = 'workout_tracker_schema_v1';

  const WORKOUT_TYPES = {
    legs:      { label: 'День ног',   emoji: '🦵', color: '#3b82f6' },
    chest:     { label: 'День груди', emoji: '💪', color: '#ef4444' },
    back:      { label: 'День спины', emoji: '🏋️', color: '#10b981' },
    arms:      { label: 'День рук',   emoji: '🤸', color: '#f97316' },
    shoulders: { label: 'День плеч',  emoji: '🏃', color: '#8b5cf6' },
    abs:       { label: 'Пресс',      emoji: '🔥', color: '#eab308' },
    cardio:    { label: 'Кардио',     emoji: '❤️', color: '#ec4899' },
    full:      { label: 'Полная',     emoji: '⚡', color: '#6b7280' }
  };

  // Реалистичные демонстрационные данные для первого запуска
  const MOCK_WORKOUTS = [
    {
      id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      date: '2026-12-27',
      type: 'legs',
      notes: 'Хорошее самочувствие, добавил вес',
      exercises: [
        {
          id: 'ex-001',
          name: 'Приседания со штангой',
          sets: [
            { weight: 60, reps: 12 },
            { weight: 80, reps: 10 },
            { weight: 100, reps: 6 }
          ]
        },
        {
          id: 'ex-002',
          name: 'Румынская тяга',
          sets: [
            { weight: 70, reps: 10 },
            { weight: 80, reps: 8 }
          ]
        }
      ],
      createdAt: 1735257600000,
      updatedAt: 1735257600000
    },
    {
      id: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
      date: '2026-12-25',
      type: 'chest',
      notes: '',
      exercises: [
        {
          id: 'ex-003',
          name: 'Жим лёжа',
          sets: [
            { weight: 70, reps: 10 },
            { weight: 80, reps: 8 },
            { weight: 90, reps: 5 }
          ]
        },
        {
          id: 'ex-004',
          name: 'Разводка гантелей на наклонной скамье',
          sets: [
            { weight: 16, reps: 12 },
            { weight: 16, reps: 12 }
          ]
        }
      ],
      createdAt: 1735084800000,
      updatedAt: 1735084800000
    },
    {
      id: 'c3d4e5f6-a7b8-9012-cdef-123456789012',
      date: '2026-12-23',
      type: 'back',
      notes: 'Акцент на широчайшие, контролируемый негатив',
      exercises: [
        {
          id: 'ex-005',
          name: 'Подтягивания широким хватом',
          sets: [
            { weight: 0, reps: 12 },
            { weight: 10, reps: 8 },
            { weight: 10, reps: 8 }
          ]
        },
        {
          id: 'ex-006',
          name: 'Тяга штанги в наклоне',
          sets: [
            { weight: 60, reps: 10 },
            { weight: 70, reps: 8 },
            { weight: 70, reps: 8 }
          ]
        }
      ],
      createdAt: 1734912000000,
      updatedAt: 1734912000000
    }
  ];

  // === Утилиты ===
  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function formatDateRu(isoDate) {
    const parts = String(isoDate).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return isoDate;
    const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    return dateObj.toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  // === Состояние ===
  const state = {
    workouts: [],
    currentFilter: 'all',
    editingId: null
  };

  // === Модуль Storage ===
  const Storage = {
    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw === null) {
          this.save(MOCK_WORKOUTS);
          localStorage.setItem(SCHEMA_KEY, '1');
          return structuredClone ? structuredClone(MOCK_WORKOUTS) : JSON.parse(JSON.stringify(MOCK_WORKOUTS));
        }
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
      a.download = `workouts-${new Date().toISOString().slice(0, 10)}.json`;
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
            const valid = data.every(
              (w) =>
                w &&
                typeof w.id === 'string' &&
                typeof w.date === 'string' &&
                WORKOUT_TYPES[w.type] &&
                Array.isArray(w.exercises)
            );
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

  // === Модуль Validator ===
  const Validator = {
    validate(data) {
      const errors = [];
      if (!data.date) errors.push('Укажите дату');
      if (!data.type || !WORKOUT_TYPES[data.type]) errors.push('Выберите тип тренировки');
      if (data.notes && data.notes.length > 500) errors.push('Заметки не должны превышать 500 символов');
      if (data.exercises.length === 0) errors.push('Добавьте хотя бы одно упражнение с подходами');
      data.exercises.forEach((ex, i) => {
        if (!ex.name) errors.push(`Упражнение #${i + 1}: укажите название`);
        if (ex.sets.length === 0) errors.push(`Упражнение "${ex.name || '#' + (i + 1)}": добавьте хотя бы один подход`);
        ex.sets.forEach((s, j) => {
          if (isNaN(s.weight) || s.weight < 0) {
            errors.push(`Упражнение "${ex.name}", подход #${j + 1}: вес не может быть отрицательным`);
          }
          if (!Number.isInteger(s.reps) || s.reps < 1) {
            errors.push(`Упражнение "${ex.name}", подход #${j + 1}: повторения должны быть целым числом >= 1`);
          }
        });
      });
      return errors;
    }
  };

  // === Модуль UI ===
  const UI = {
    renderList() {
      const container = document.getElementById('workouts-list');
      const emptyState = container.querySelector('.empty-state');

      container.querySelectorAll('.workout-card').forEach((el) => el.remove());

      const filtered =
        state.currentFilter === 'all'
          ? state.workouts
          : state.workouts.filter((w) => w.type === state.currentFilter);

      const sorted = [...filtered].sort(
        (a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0)
      );

      if (sorted.length === 0) {
        emptyState.hidden = false;
        return;
      }
      emptyState.hidden = true;

      sorted.forEach((w) => {
        const card = this.createWorkoutCard(w);
        container.insertBefore(card, emptyState);
      });
    },

    createWorkoutCard(workout) {
      const meta = WORKOUT_TYPES[workout.type] || WORKOUT_TYPES.full;
      const card = document.createElement('article');
      card.className = 'workout-card';
      card.style.borderLeftColor = meta.color;
      card.dataset.id = workout.id;

      const dateFormatted = formatDateRu(workout.date);

      const exercisesHTML = workout.exercises
        .map(
          (ex) => `
        <div class="exercise-item">
          <strong>${this.escapeHtml(ex.name)}</strong>
          <div class="sets-summary">
            ${ex.sets.map((s) => `${s.weight}кг×${s.reps}`).join(', ')}
          </div>
        </div>
      `
        )
        .join('');

      card.innerHTML = `
        <header class="card-header">
          <div class="card-date">${this.escapeHtml(dateFormatted)}</div>
          <span class="chip chip-type" style="background:${meta.color};color:#ffffff">
            ${meta.emoji} ${this.escapeHtml(meta.label)}
          </span>
        </header>
        <div class="card-body">${exercisesHTML}</div>
        ${workout.notes ? `<div class="card-notes">${this.escapeHtml(workout.notes)}</div>` : ''}
        <footer class="card-footer">
          <button type="button" class="btn btn-text btn-edit" data-id="${this.escapeHtml(workout.id)}">✏️ Редактировать</button>
          <button type="button" class="btn btn-text btn-delete btn-danger" data-id="${this.escapeHtml(workout.id)}">🗑 Удалить</button>
        </footer>
      `;
      return card;
    },

    renderTypesSelect() {
      const select = document.getElementById('f-type');
      Object.entries(WORKOUT_TYPES).forEach(([key, meta]) => {
        const opt = document.createElement('option');
        opt.value = key;
        opt.textContent = `${meta.emoji} ${meta.label}`;
        select.appendChild(opt);
      });
    },

    renderFilters() {
      document.querySelectorAll('#filter-chips .chip').forEach((chip) => {
        chip.classList.toggle('active', chip.dataset.type === state.currentFilter);
      });
    },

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
        workout.exercises.forEach((ex) => this.addExerciseToForm(ex));
      } else {
        state.editingId = null;
        title.textContent = 'Новая тренировка';
        document.getElementById('f-date').value = new Date().toISOString().slice(0, 10);
        this.addExerciseToForm();
      }

      backdrop.hidden = false;
      if (typeof modal.showModal === 'function') {
        if (!modal.open) modal.showModal();
      } else {
        modal.setAttribute('open', '');
      }
    },

    closeModal() {
      const modal = document.getElementById('workout-modal');
      const backdrop = document.getElementById('modal-backdrop');
      if (typeof modal.close === 'function') {
        if (modal.open) modal.close();
      } else {
        modal.removeAttribute('open');
      }
      backdrop.hidden = true;
      state.editingId = null;
    },

    addExerciseToForm(exercise = null) {
      const tpl = document.getElementById('tpl-exercise');
      const clone = tpl.content.cloneNode(true);
      const card = clone.querySelector('.exercise-card');
      card.dataset.exerciseId = exercise?.id || generateId();

      if (exercise) {
        card.querySelector('.exercise-name').value = exercise.name;
        exercise.sets.forEach((s) => this.addSetToExercise(card, s));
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

    serializeForm() {
      const date = document.getElementById('f-date').value;
      const type = document.getElementById('f-type').value;
      const notes = document.getElementById('f-notes').value.trim();

      const exercises = [];
      document.querySelectorAll('#exercises-container .exercise-card').forEach((card) => {
        const name = card.querySelector('.exercise-name').value.trim();
        if (!name) return;

        const sets = [];
        card.querySelectorAll('.set-row').forEach((row) => {
          const weight = parseFloat(row.querySelector('.set-weight').value);
          const reps = parseInt(row.querySelector('.set-reps').value, 10);
          if (!isNaN(weight) && weight >= 0 && !isNaN(reps) && reps >= 1) {
            sets.push({ weight, reps });
          }
        });

        if (sets.length > 0) {
          exercises.push({
            id: card.dataset.exerciseId || generateId(),
            name,
            sets
          });
        }
      });

      return { date, type, notes, exercises };
    },

    escapeHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    },

    notify(message) {
      alert(message);
    }
  };

  // === Модуль Events ===
  const Events = {
    bind() {
      // FAB
      document.getElementById('fab-add').addEventListener('click', () => UI.openModal());

      // Закрытие модалки
      document.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => UI.closeModal());
      });

      // Клик по backdrop
      document.getElementById('modal-backdrop').addEventListener('click', (e) => {
        if (e.target.id === 'modal-backdrop') UI.closeModal();
      });

      // Клик по самому <dialog> вне его содержимого (когда открыт через showModal)
      const modal = document.getElementById('workout-modal');
      modal.addEventListener('click', (e) => {
        if (e.target === modal) UI.closeModal();
      });

      // Нативное событие cancel (Esc в <dialog>)
      modal.addEventListener('cancel', (e) => {
        e.preventDefault();
        UI.closeModal();
      });

      // Esc закрывает модалку (fallback)
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !document.getElementById('modal-backdrop').hidden) {
          UI.closeModal();
        }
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
        if (!card) return;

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
          const w = state.workouts.find((x) => x.id === id);
          if (w) UI.openModal(w);
        } else if (btn.classList.contains('btn-delete')) {
          if (confirm('Удалить тренировку? Это действие нельзя отменить.')) {
            state.workouts = state.workouts.filter((x) => x.id !== id);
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
          if (confirm(`Импортировать ${data.length} тренировок? Текущие данные будут заменены.`)) {
            state.workouts = data;
            Storage.save(state.workouts);
            UI.renderList();
            UI.notify('Импорт выполнен успешно');
          }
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
        const idx = state.workouts.findIndex((w) => w.id === state.editingId);
        if (idx !== -1) {
          state.workouts[idx] = {
            ...state.workouts[idx],
            ...data,
            updatedAt: now
          };
        }
      } else {
        const newWorkout = {
          id: generateId(),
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
