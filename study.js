'use strict';

const storageKey = 'mysite.study.v1';
const goalForm = document.querySelector('#goal-form');
const recordForm = document.querySelector('#record-form');
const goalFields = goalForm.elements;
const recordFields = recordForm.elements;
const cancelEdit = document.querySelector('#cancel-edit');
const reviewList = document.querySelector('#review-list');
const recordList = document.querySelector('#record-list');
const message = document.querySelector('#message');
const error = document.querySelector('#error');

let state = { start: '', records: [] };
let editing = null;

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) state = JSON.parse(saved);
} catch {
  error.textContent = '저장된 학습 정보를 불러오지 못했습니다.';
}

function dateKey(date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function goalEnd(start) {
  const end = new Date(`${start}T12:00:00`);
  end.setDate(end.getDate() + 27);
  return dateKey(end);
}

function save(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    error.textContent = '브라우저에 저장할 수 없습니다. 저장 공간을 확인해 주세요.';
    return false;
  }

  state = next;
  error.textContent = '';
  render();
  return true;
}

function addRow(list, description, action, run) {
  const row = document.createElement('li');
  const text = document.createElement('span');
  const button = document.createElement('button');
  text.textContent = description;
  button.textContent = action;
  button.setAttribute('aria-label', `${description} ${action}`);
  button.className = 'secondary';
  button.addEventListener('click', run);
  row.append(text, button);
  list.append(row);
}

function render() {
  const today = dateKey(new Date());
  const end = state.start ? goalEnd(state.start) : '';
  const completed = state.records.filter(record =>
    record.date <= today && (!state.start || (record.date >= state.start && record.date <= end))
  ).length;

  document.querySelector('#progress-heading').textContent = state.start
    ? '목표 기간 내 완료한 기출 회차'
    : '완료한 기출 회차';
  document.querySelector('#progress').textContent = `${completed} / 3회`;
  document.querySelector('#goal-period').textContent = state.start
    ? `${state.start} ~ ${end}`
    : '시작일을 등록해 주세요.';

  reviewList.replaceChildren();
  recordList.replaceChildren();

  state.records.forEach((record, index) => {
    const numbers = record.problems.map(problem => problem.number).join(', ');
    const details = numbers
      ? `오답 ${numbers}번 · 복습 예정일 ${record.reviewDate}`
      : '오답 없음';

    addRow(recordList, `${record.round} · ${record.date} · ${details}`, '수정', () => {
      editRecord(index);
    });

    record.problems
      .filter(problem => !problem.done && record.reviewDate <= today)
      .forEach(problem => {
        addRow(reviewList, `${record.round} · ${problem.number}번 · ${record.reviewDate}`, '복습 완료', () => {
          completeReview(index, problem.number);
        });
      });
  });

  document.querySelector('#reviews-empty').hidden = reviewList.childElementCount > 0;
  document.querySelector('#records-empty').hidden = recordList.childElementCount > 0;
}

function completeReview(index, number) {
  const records = state.records.map((record, recordIndex) => {
    if (recordIndex !== index) return record;

    const problems = record.problems.map(problem =>
      problem.number === number ? { ...problem, done: true } : problem
    );
    return { ...record, problems };
  });

  if (save({ ...state, records })) {
    message.textContent = `${state.records[index].round} ${number}번 복습을 완료했습니다.`;
    const nextButton = reviewList.querySelector('button');
    if (nextButton) nextButton.focus();
  }
}

function editRecord(index) {
  const record = state.records[index];
  editing = index;
  recordFields.date.value = record.date;
  recordFields.round.value = record.round;
  recordFields.problems.value = record.problems.map(problem => problem.number).join(', ');
  recordFields.reviewDate.value = record.reviewDate;
  document.querySelector('#record-heading').textContent = '학습 기록 수정';
  cancelEdit.hidden = false;
  recordFields.date.focus();
}

function resetRecordForm() {
  editing = null;
  recordForm.reset();
  recordFields.date.value = dateKey(new Date());
  document.querySelector('#record-heading').textContent = '학습 기록 등록';
  cancelEdit.hidden = true;
}

goalForm.addEventListener('submit', event => {
  event.preventDefault();

  if (save({ ...state, start: goalFields.start.value })) {
    message.textContent = '학습 목표를 저장했습니다.';
  }
});

recordForm.addEventListener('submit', event => {
  event.preventDefault();
  const date = recordFields.date.value;
  const round = recordFields.round.value.trim().replace(/\s+/g, ' ');
  const reviewDate = recordFields.reviewDate.value;
  const rawNumbers = recordFields.problems.value.trim();
  const tokens = rawNumbers ? rawNumbers.split(/[\s,]+/u) : [];
  const numbers = tokens.map(Number);

  if (!round) {
    error.textContent = '기출 회차를 입력해 주세요.';
    recordFields.round.focus();
    return;
  }

  if (state.records.some((record, index) => index !== editing && record.round === round)) {
    error.textContent = '이미 등록한 회차입니다. 학습 기록에서 해당 회차를 수정해 주세요.';
    recordFields.round.focus();
    return;
  }

  if (tokens.some((token, index) => !/^\d+$/.test(token) || !Number.isSafeInteger(numbers[index]) || numbers[index] < 1)) {
    error.textContent = '틀린 문제 번호는 양의 정수를 쉼표나 공백으로 구분해 입력해 주세요.';
    recordFields.problems.focus();
    return;
  }

  if (numbers.length && (!reviewDate || reviewDate < date)) {
    error.textContent = '오답이 있으면 학습 날짜와 같거나 이후인 복습 예정일을 입력해 주세요.';
    recordFields.reviewDate.focus();
    return;
  }

  const previous = editing === null ? null : state.records[editing];
  const completedNumbers = new Set(previous?.problems.filter(problem => problem.done).map(problem => problem.number));
  const problems = [...new Set(numbers)].map(number => ({
    number,
    done: completedNumbers.has(number)
  }));
  const record = { date, round, problems, reviewDate: problems.length ? reviewDate : '' };
  const records = [...state.records];

  if (editing === null) records.push(record);
  else records[editing] = record;

  if (save({ ...state, records })) {
    message.textContent = '학습 기록을 저장했습니다.';
    resetRecordForm();
  }
});

cancelEdit.addEventListener('click', resetRecordForm);
window.addEventListener('focus', render);
goalFields.start.value = state.start;
resetRecordForm();
render();
