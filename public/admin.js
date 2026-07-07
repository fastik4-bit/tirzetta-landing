'use strict';

let adminPassword = sessionStorage.getItem('tirzettaAdminPassword') || '';
const loginCard = document.querySelector('#login-card');
const adminPanel = document.querySelector('#admin-panel');
const loginForm = document.querySelector('#login-form');
const passwordInput = document.querySelector('#password');
const loginStatus = document.querySelector('#login-status');
const uploadForm = document.querySelector('#upload-form');
const photoInput = document.querySelector('#photo-input');
const dropzone = document.querySelector('#dropzone');
const selectionStatus = document.querySelector('#selection-status');
const uploadButton = document.querySelector('#upload-button');
const uploadStatus = document.querySelector('#upload-status');
const progressBar = document.querySelector('#progress-bar');
const adminGrid = document.querySelector('#admin-grid');
const libraryStatus = document.querySelector('#library-status');

function setStatus(element, message, type = '') {
  element.textContent = message;
  element.className = `status ${type}`.trim();
}

async function login(password) {
  const response = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  if (!response.ok) throw new Error((await response.json()).error || 'Не удалось войти');
  adminPassword = password;
  sessionStorage.setItem('tirzettaAdminPassword', password);
  loginCard.hidden = true;
  adminPanel.hidden = false;
  await loadLibrary();
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  setStatus(loginStatus, 'Проверяем пароль…');
  try { await login(passwordInput.value); setStatus(loginStatus, ''); }
  catch (error) { setStatus(loginStatus, error.message, 'error'); }
});

if (adminPassword) login(adminPassword).catch(() => sessionStorage.removeItem('tirzettaAdminPassword'));

function updateSelection(files) {
  selectionStatus.textContent = files.length
    ? `Выбрано файлов: ${files.length}`
    : 'Файлы не выбраны';
}
photoInput.addEventListener('change', () => updateSelection(photoInput.files));
for (const eventName of ['dragenter', 'dragover']) dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.add('dragging'); });
for (const eventName of ['dragleave', 'drop']) dropzone.addEventListener(eventName, (event) => { event.preventDefault(); dropzone.classList.remove('dragging'); });
dropzone.addEventListener('drop', (event) => {
  const transfer = new DataTransfer();
  [...event.dataTransfer.files].forEach((file) => transfer.items.add(file));
  photoInput.files = transfer.files;
  updateSelection(photoInput.files);
});

uploadForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const files = [...photoInput.files];
  if (!files.length) return setStatus(uploadStatus, 'Сначала выберите фотографии', 'error');
  const data = new FormData();
  files.forEach((file) => data.append('photos', file));
  data.append('password', adminPassword);

  uploadButton.disabled = true;
  setStatus(uploadStatus, 'Фотографии загружаются и обрабатываются…');
  const xhr = new XMLHttpRequest();
  xhr.open('POST', '/api/admin/photos');
  xhr.setRequestHeader('x-admin-password', adminPassword);
  xhr.upload.addEventListener('progress', (progress) => {
    if (progress.lengthComputable) progressBar.style.width = `${Math.round(progress.loaded / progress.total * 100)}%`;
  });
  xhr.addEventListener('load', async () => {
    uploadButton.disabled = false;
    progressBar.style.width = '0';
    let payload = {};
    try { payload = JSON.parse(xhr.responseText); } catch {}
    if (xhr.status >= 200 && xhr.status < 300) {
      setStatus(uploadStatus, `Загружено фотографий: ${payload.created?.length || files.length}`, 'success');
      photoInput.value = '';
      updateSelection([]);
      await loadLibrary();
    } else {
      setStatus(uploadStatus, payload.error || 'Не удалось загрузить фотографии', 'error');
    }
  });
  xhr.addEventListener('error', () => { uploadButton.disabled = false; setStatus(uploadStatus, 'Ошибка соединения', 'error'); });
  xhr.send(data);
});

async function loadLibrary() {
  setStatus(libraryStatus, 'Загрузка…');
  const response = await fetch('/api/photos', { cache: 'no-store' });
  const photos = await response.json();
  adminGrid.replaceChildren();
  photos.forEach((photo) => {
    const item = document.createElement('div');
    item.className = 'admin-item';
    const image = document.createElement('img');
    image.src = photo.thumbUrl;
    image.alt = photo.originalFilename || 'Фотография';
    image.loading = 'lazy';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = 'Удалить фотографию';
    remove.addEventListener('click', () => deletePhoto(photo));
    item.append(image, remove);
    adminGrid.append(item);
  });
  setStatus(libraryStatus, photos.length ? `Всего фотографий: ${photos.length}` : 'Фотографии пока не загружены');
}

async function deletePhoto(photo) {
  if (!confirm(`Удалить фотографию ${photo.originalFilename || ''}?`)) return;
  const response = await fetch(`/api/admin/photos/${encodeURIComponent(photo.id)}`, {
    method: 'DELETE', headers: { 'x-admin-password': adminPassword }
  });
  const payload = await response.json();
  if (!response.ok) return setStatus(libraryStatus, payload.error || 'Не удалось удалить фотографию', 'error');
  await loadLibrary();
}

document.querySelector('#reload-button').addEventListener('click', loadLibrary);
