'use strict';

const gallery = document.querySelector('#gallery-grid');
const emptyState = document.querySelector('#empty-state');
const count = document.querySelector('#gallery-count');
const refreshButton = document.querySelector('#refresh-button');
const lightbox = document.querySelector('#lightbox');
const lightboxImage = document.querySelector('#lightbox-image');
const lightboxCounter = document.querySelector('#lightbox-counter');
const downloadLink = document.querySelector('#download-link');
let photos = [];
let activeIndex = 0;
const openedAsFile = window.location.protocol === 'file:';

async function loadConfig() {
  if (openedAsFile) {
    for (const link of [document.querySelector('#official-link-top'), document.querySelector('#official-link-bottom')]) {
      link.href = '#';
      link.addEventListener('click', (event) => event.preventDefault());
    }
    return;
  }
  const response = await fetch('/api/config');
  if (!response.ok) return;
  const config = await response.json();
  document.querySelector('#event-date').textContent = config.eventDate;
  for (const link of [document.querySelector('#official-link-top'), document.querySelector('#official-link-bottom')]) {
    link.href = config.officialUrl || '#';
    if (!config.officialUrl || config.officialUrl === '#') link.addEventListener('click', (event) => event.preventDefault());
  }
}

function renderGallery() {
  gallery.replaceChildren();
  emptyState.hidden = photos.length > 0;
  gallery.hidden = photos.length === 0;
  count.textContent = photos.length
    ? `${photos.length} ${pluralize(photos.length, ['фотография', 'фотографии', 'фотографий'])}`
    : 'Фотографии пока не загружены';

  photos.forEach((photo, index) => {
    const button = document.createElement('button');
    button.className = 'gallery-item';
    button.type = 'button';
    button.setAttribute('aria-label', `Открыть фотографию ${index + 1}`);
    const image = document.createElement('img');
    image.src = photo.thumbUrl;
    image.alt = `Фотография с мероприятия, кадр ${index + 1}`;
    image.loading = 'lazy';
    image.decoding = 'async';
    if (photo.width && photo.height) {
      image.width = photo.width;
      image.height = photo.height;
    }
    button.append(image);
    button.addEventListener('click', () => openLightbox(index));
    gallery.append(button);
  });
}

function pluralize(number, forms) {
  const n = Math.abs(number) % 100;
  const n1 = n % 10;
  if (n > 10 && n < 20) return forms[2];
  if (n1 > 1 && n1 < 5) return forms[1];
  if (n1 === 1) return forms[0];
  return forms[2];
}

async function loadPhotos() {
  refreshButton.disabled = true;
  if (openedAsFile) {
    photos = [];
    renderGallery();
    count.textContent = 'Предпросмотр страницы. Для загрузки фотографий запустите сервер.';
    emptyState.hidden = false;
    emptyState.querySelector('h3').textContent = 'Дизайн загружен корректно';
    emptyState.querySelector('p').textContent = 'Чтобы фотографии добавлялись и были доступны всем гостям, запустите проект через файл «ЗАПУСК_WINDOWS.bat» или команду npm start.';
    refreshButton.disabled = false;
    return;
  }
  count.textContent = 'Загрузка фотографий…';
  try {
    const response = await fetch('/api/photos', { cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось загрузить фотографии');
    photos = await response.json();
    renderGallery();
  } catch (error) {
    count.textContent = error.message;
    emptyState.hidden = false;
  } finally {
    refreshButton.disabled = false;
  }
}

function openLightbox(index) {
  activeIndex = index;
  updateLightbox();
  lightbox.showModal();
  document.body.style.overflow = 'hidden';
}

function updateLightbox() {
  const photo = photos[activeIndex];
  if (!photo) return;
  lightboxImage.src = photo.originalUrl;
  lightboxCounter.textContent = `${activeIndex + 1} из ${photos.length}`;
  downloadLink.href = photo.originalUrl;
  downloadLink.download = `tirzetta-photo-${activeIndex + 1}.jpg`;
}

function moveLightbox(step) {
  if (!photos.length) return;
  activeIndex = (activeIndex + step + photos.length) % photos.length;
  updateLightbox();
}

lightbox.querySelector('.lightbox-close').addEventListener('click', () => lightbox.close());
lightbox.querySelector('.lightbox-prev').addEventListener('click', () => moveLightbox(-1));
lightbox.querySelector('.lightbox-next').addEventListener('click', () => moveLightbox(1));
lightbox.addEventListener('close', () => { document.body.style.overflow = ''; lightboxImage.src = ''; });
lightbox.addEventListener('click', (event) => { if (event.target === lightbox) lightbox.close(); });
document.addEventListener('keydown', (event) => {
  if (!lightbox.open) return;
  if (event.key === 'ArrowLeft') moveLightbox(-1);
  if (event.key === 'ArrowRight') moveLightbox(1);
});
refreshButton.addEventListener('click', loadPhotos);

loadConfig();
loadPhotos();
