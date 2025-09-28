// LearnRural PWA core
// - Multilingual lessons
// - Quiz with instant feedback
// - Offline-first with IndexedDB + Service Worker
// - Audio TTS for low literacy

const state = {
  lang: localStorage.getItem('lr.lang') || 'en',
  lessons: [],
  quizzes: [],
  deferredPrompt: null,
};

// Simple IndexedDB wrapper
const idb = (() => {
  const DB = 'learnrural';
  const VERSION = 1;
  let dbp;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
        if (!db.objectStoreNames.contains('quizAttempts')) db.createObjectStore('quizAttempts', { keyPath: 'id', autoIncrement: true });
        if (!db.objectStoreNames.contains('schedule')) db.createObjectStore('schedule', { keyPath: 'key' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  async function tx(name, mode = 'readonly') {
    const db = await open();
    return db.transaction(name, mode).objectStore(name);
  }
  return {
    async add(store, value) {
      return new Promise(async (res, rej) => {
        const r = (await tx(store, 'readwrite')).add(value);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    async getAll(store) {
      return new Promise(async (res, rej) => {
        const r = (await tx(store)).getAll();
        r.onsuccess = () => res(r.result || []);
        r.onerror = () => rej(r.error);
      });
    },
    async put(store, value) {
      return new Promise(async (res, rej) => {
        const r = (await tx(store, 'readwrite')).put(value);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    },
    async delete(store, key) {
      return new Promise(async (res, rej) => {
        const r = (await tx(store, 'readwrite')).delete(key);
        r.onsuccess = () => res();
        r.onerror = () => rej(r.error);
      });
    },
  };
})();

// Register Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js');
  });
}

// Install prompt
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.deferredPrompt = e;
  document.getElementById('btn-install').hidden = false;
});

document.getElementById('btn-install').addEventListener('click', async () => {
  if (!state.deferredPrompt) return;
  state.deferredPrompt.prompt();
  await state.deferredPrompt.userChoice;
  state.deferredPrompt = null;
  document.getElementById('btn-install').hidden = true;
});

// Navigation (minimal landing)
const views = ['home','lessons','quiz','mentor','schedule'];
function showView(v){
  document.querySelectorAll('.view').forEach(el=>el.classList.remove('active'));
  document.getElementById(`view-${v}`).classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Hook CTA buttons on Home
const byId = (id) => document.getElementById(id);
byId('cta-lessons')?.addEventListener('click', ()=>showView('lessons'));
byId('cta-quiz')?.addEventListener('click', ()=>showView('quiz'));
byId('cta-mentor')?.addEventListener('click', ()=>showView('mentor'));
byId('cta-live')?.addEventListener('click', ()=>showView('schedule'));

// Hook back-to-home buttons
document.querySelectorAll('.back-home').forEach(btn=>btn.addEventListener('click', ()=>showView('home')));

// Language switcher
const langSelect = document.getElementById('lang-select');
langSelect.value = state.lang;
langSelect.addEventListener('change', () => {
  state.lang = langSelect.value;
  localStorage.setItem('lr.lang', state.lang);
  renderLessons();
  renderQuiz();
});

// Fetch content (pre-cached by SW)
async function loadContent(){
  try {
    const [lessons, quizzes] = await Promise.all([
      fetch('./content/lessons.json').then(r=>r.json()),
      fetch('./content/quizzes.json').then(r=>r.json()),
    ]);
    state.lessons = lessons;
    state.quizzes = quizzes;
    renderLessons();
    renderQuiz();
  } catch (e) {
    console.error('Content load failed', e);
  }
}

// Audio helper using speechSynthesis
function speak(text, lang){
  if (!('speechSynthesis' in window)) return alert('Text-to-speech not supported');
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang === 'hi' ? 'hi-IN' : lang === 'te' ? 'te-IN' : 'en-US';
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

// Lessons rendering
function renderLessons(){
  const list = document.getElementById('lessons-list');
  list.innerHTML = '';
  const lang = state.lang;
  state.lessons.forEach(lsn => {
    const card = document.createElement('article');
    card.className = 'card';
    card.setAttribute('role','listitem');
    const title = lsn.title[lang] || lsn.title.en;
    const body = lsn.body[lang] || lsn.body.en;
    card.innerHTML = `
      <h3>${title}</h3>
      <p>${body}</p>
      <div class="audio-controls">
        <button aria-label="Play audio">🔊 Play</button>
      </div>`;
    card.querySelector('button').addEventListener('click', ()=>speak(`${title}. ${body}`, lang));
    list.appendChild(card);
  });
}

// Quiz engine
let quizIndex = 0;
function renderQuiz(){
  const container = document.getElementById('quiz-container');
  const lang = state.lang;
  const q = state.quizzes[quizIndex] || state.quizzes[0];
  if (!q){ container.innerHTML = '<p>Loading…</p>'; return; }
  const question = q.q[lang] || q.q.en;
  const options = q.o.map(o=>o[lang] || o.en);
  container.innerHTML = `
    <h3>${question}</h3>
    <div>
      ${options.map((opt,i)=>`<button class="quiz-option" data-i="${i}">${opt}</button>`).join('')}
    </div>
    <div class="audio-controls"><button id="q-tts">🔊 Listen</button></div>
    <div style="margin-top:.5rem;display:flex;gap:.5rem;">
      <button id="prev-q">Prev</button>
      <button id="next-q">Next</button>
    </div>
  `;
  container.querySelector('#q-tts').addEventListener('click', ()=>speak(question, lang));
  container.querySelectorAll('.quiz-option').forEach(b=>{
    b.addEventListener('click', async ()=>{
      const chosen = Number(b.dataset.i);
      const correct = chosen === q.a;
      b.classList.add(correct? 'correct':'incorrect');
      await idb.add('quizAttempts', { ts: Date.now(), qid: q.id, chosen, correct });
      if (!navigator.onLine) {
        // store to outbox for sync summary (example)
        await idb.add('outbox', { type:'quizAttempt', ts: Date.now(), payload:{ qid: q.id, chosen, correct }});
      }
    });
  });
  container.querySelector('#prev-q').onclick = ()=>{ quizIndex = Math.max(0, quizIndex-1); renderQuiz(); };
  container.querySelector('#next-q').onclick = ()=>{ quizIndex = Math.min(state.quizzes.length-1, quizIndex+1); renderQuiz(); };
}

// Mentorship form (offline-first)
const mentorForm = document.getElementById('mentor-form');
mentorForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const msg = {
    type:'mentorship',
    ts: Date.now(),
    name: document.getElementById('m-name').value,
    region: document.getElementById('m-region').value,
    question: document.getElementById('m-question').value,
  };
  await idb.add('outbox', msg);
  mentorForm.reset();
  renderOutbox();
  if (navigator.onLine) attemptSync();
});

async function renderOutbox(){
  const list = document.getElementById('mentor-outbox');
  const items = await idb.getAll('outbox');
  list.innerHTML = items.filter(i=>i.type==='mentorship').map(i=>`<li class="card"><strong>${i.name||'Anonymous'}</strong><br/>${new Date(i.ts).toLocaleString()}<br/>${i.question}</li>`).join('');
}

// Simulated sync: POST to a placeholder endpoint if online; else keep queued
async function attemptSync(){
  const items = await idb.getAll('outbox');
  if (!items.length) return;
  if (!navigator.onLine) return;
  // Send to Netlify Functions backend
  for (const item of items){
    try {
      let endpoint = '';
      if (item.type === 'mentorship') endpoint = '/.netlify/functions/mentorship';
      else if (item.type === 'quizAttempt' || item.type === 'attempt') endpoint = '/.netlify/functions/attempts';
      else endpoint = '/.netlify/functions/mentorship';

      const payload = item.payload ? item.payload : item;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!resp.ok) throw new Error('sync http ' + resp.status);
      await idb.delete('outbox', item.id);
    } catch (e) {
      console.warn('Sync failed for item', item.id, e.message);
      // stop on first failure; will retry later
      break;
    }
  }
  renderOutbox();
}

document.getElementById('btn-sync').addEventListener('click', attemptSync);
window.addEventListener('online', attemptSync);

// Live schedule with Notification API
async function saveSchedule(){
  const date = document.getElementById('live-date').value;
  const time = document.getElementById('live-time').value;
  const link = document.getElementById('live-link').value;
  const key = 'next';
  await idb.put('schedule', { key, date, time, link });
  renderSchedule();
  if ('Notification' in window) {
    if (Notification.permission === 'default') await Notification.requestPermission();
  }
}

document.getElementById('save-live').addEventListener('click', saveSchedule);

async function renderSchedule(){
  const s = (await idb.getAll('schedule')).find(x=>x.key==='next');
  const el = document.getElementById('live-summary');
  if (!s){ el.innerHTML = '<p>No session set.</p>'; return; }
  el.innerHTML = `<p><strong>Next session:</strong> ${s.date || ''} ${s.time || ''}<br/><a href="${s.link||'#'}">Join link</a></p>`;
}

// Basic daily check to notify on the session day
setInterval(async ()=>{
  const s = (await idb.getAll('schedule')).find(x=>x.key==='next');
  if (!s || !('Notification' in window) || Notification.permission !== 'granted') return;
  const today = new Date();
  const ds = new Date(`${s.date}T${s.time||'09:00'}:00`);
  if (today.toDateString() === ds.toDateString()) {
    new Notification('Live class today', { body: `Starts at ${s.time}. Tap to open link.` });
  }
}, 60*1000);

// Init
loadContent();
renderOutbox();
renderSchedule();
