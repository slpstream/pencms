/**
 * MasterGrade ProGrade Theme JavaScript
 * Mobile navigation drawer and sturdy 200ms-grace dropdown menus
 * across primary and secondary navigation rails.
 */

document.addEventListener('DOMContentLoaded', () => {
  initMobileMenu();
  initDropdownMenus(document.getElementById('nav-menu'));
  initDropdownMenus(document.querySelector('.pg-secondary-rail'));
  initPostLightbox();
});

function initMobileMenu() {
  const menuToggle = document.getElementById('mobile-menu-toggle');
  const navMenu = document.getElementById('nav-menu');
  if (!menuToggle || !navMenu) return;

  const closeMenu = () => {
    navMenu.classList.remove('active');
    menuToggle.setAttribute('aria-expanded', 'false');
    navMenu.querySelectorAll('.has-children.open').forEach((item) => {
      item.classList.remove('open');
    });
  };

  menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = navMenu.classList.toggle('active');
    menuToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (navMenu.classList.contains('active') && !navMenu.contains(e.target) && !menuToggle.contains(e.target)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && navMenu.classList.contains('active')) {
      closeMenu();
      menuToggle.focus();
    }
  });
}

function initDropdownMenus(container) {
  if (!container) return;

  const items = container.querySelectorAll('.has-children');

  items.forEach((item) => {
    let mouseleaveTimer = null;

    item.addEventListener('mouseenter', () => {
      if (mouseleaveTimer) {
        clearTimeout(mouseleaveTimer);
        mouseleaveTimer = null;
      }
      item.classList.add('open');
    });

    item.addEventListener('mouseleave', () => {
      mouseleaveTimer = setTimeout(() => {
        item.classList.remove('open');
      }, 200);
    });

    const trigger = item.querySelector('.nav-trigger');
    if (trigger) {
      trigger.addEventListener('click', (e) => {
        if (window.matchMedia('(max-width: 768px)').matches || trigger.classList.contains('nav-label') || trigger.classList.contains('pg-secondary-label')) {
          e.preventDefault();
          e.stopPropagation();
          item.classList.toggle('open');
        }
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      items.forEach((item) => item.classList.remove('open'));
    }
  });
}

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}

async function closeTopLayer(dialog) {
  if (!dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  if (dialog.open) {
    dialog.close();
  }
}

function initPostLightbox() {
  const dialog = document.getElementById('pg-lightbox');
  const main = document.getElementById('main-content');
  if (!dialog || !main || typeof dialog.showModal !== 'function') return;

  const imgEl = dialog.querySelector('.pg-lightbox-img');
  const viewportEl = dialog.querySelector('.pg-lightbox-viewport');
  const captionEl = dialog.querySelector('.pg-lightbox-caption');
  const counterEl = dialog.querySelector('.pg-lightbox-counter');
  const dimsEl = dialog.querySelector('.pg-lightbox-dims');
  const zoomBtn = dialog.querySelector('.pg-lightbox-zoom');
  const closeBtn = dialog.querySelector('.pg-lightbox-close');
  const prevBtn = dialog.querySelector('.pg-lightbox-prev');
  const nextBtn = dialog.querySelector('.pg-lightbox-next');

  if (!imgEl || !viewportEl || !captionEl || !counterEl || !dimsEl || !zoomBtn || !closeBtn || !prevBtn || !nextBtn) {
    return;
  }

  const IMAGE_SELECTOR = 'main#main-content .pg-hero-stage > img, main#main-content .pg-fragment .article-content img';
  let images = [];
  let currentIndex = 0;
  let isZoomed = false;

  const isEligibleImage = (img) => {
    if (!(img instanceof HTMLImageElement)) return false;
    if (!img.matches(IMAGE_SELECTOR)) return false;
    const rawSrc = img.getAttribute('src');
    if ((!rawSrc || rawSrc.trim() === '') && !img.currentSrc) return false;
    if (img.closest('a[href]')) return false;
    if (img.getAttribute('aria-hidden') === 'true') return false;
    if (img.hasAttribute('data-no-lightbox')) return false;
    return true;
  };

  const getImageCaption = (img) => {
    const figure = img.closest('figure');
    if (figure) {
      const figcaption = figure.querySelector('figcaption');
      if (figcaption && figcaption.textContent.trim() !== '') {
        return figcaption.textContent.trim();
      }
    }
    const legacyWrapper = img.closest('.gallery-single, .figure-full');
    if (legacyWrapper) {
      const legacyCaption = legacyWrapper.querySelector('.caption');
      if (legacyCaption && legacyCaption.textContent.trim() !== '') {
        return legacyCaption.textContent.trim();
      }
    }
    const alt = (img.getAttribute('alt') || '').trim();
    if (alt !== '' && alt.toLowerCase() !== 'image') {
      return alt;
    }
    return '';
  };

  const getImageSource = (img) => img.getAttribute('data-full-src') || img.currentSrc || img.src;

  const enhanceImage = (img) => {
    if (img.dataset.pgLightboxBound === 'true') return;
    img.dataset.pgLightboxBound = 'true';
    img.classList.add('pg-zoomable');
    if (!img.hasAttribute('tabindex')) {
      img.tabIndex = 0;
    }
    if (!img.hasAttribute('role')) {
      img.setAttribute('role', 'button');
    }
    img.setAttribute('aria-haspopup', 'dialog');
    if (!img.hasAttribute('aria-label')) {
      const caption = getImageCaption(img);
      img.setAttribute('aria-label', caption ? `View full size: ${caption}` : 'View full-size image');
    }
  };

  const refreshImages = () => {
    images = Array.from(document.querySelectorAll(IMAGE_SELECTOR)).filter(isEligibleImage);
    images.forEach(enhanceImage);
    return images;
  };

  const setZoom = (zoomed) => {
    isZoomed = zoomed;
    dialog.classList.toggle('is-zoomed', zoomed);
    zoomBtn.setAttribute('aria-pressed', zoomed ? 'true' : 'false');
    if (zoomed) {
      viewportEl.scrollTop = 0;
      viewportEl.scrollLeft = 0;
    }
  };

  const updateZoomAvailability = () => {
    if (!dialog.open || !imgEl.naturalWidth || !imgEl.naturalHeight) {
      zoomBtn.hidden = true;
      imgEl.classList.remove('is-zoomable');
      return;
    }

    dimsEl.textContent = `${imgEl.naturalWidth} × ${imgEl.naturalHeight}`;
    dimsEl.hidden = false;

    const canZoom = isZoomed || imgEl.naturalWidth > imgEl.clientWidth + 4 || imgEl.naturalHeight > imgEl.clientHeight + 4;
    zoomBtn.hidden = !canZoom;
    imgEl.classList.toggle('is-zoomable', canZoom);
  };

  const renderSlide = (index) => {
    if (images.length === 0) return;
    currentIndex = ((index % images.length) + images.length) % images.length;
    const sourceImg = images[currentIndex];
    const src = getImageSource(sourceImg);
    const alt = sourceImg.getAttribute('alt') || '';
    const caption = getImageCaption(sourceImg);

    setZoom(false);
    dimsEl.hidden = true;
    dimsEl.textContent = '';
    zoomBtn.hidden = true;
    imgEl.classList.remove('is-zoomable');

    imgEl.src = src;
    imgEl.alt = alt;

    counterEl.textContent = images.length > 1 ? `${currentIndex + 1} / ${images.length}` : '1 / 1';
    prevBtn.hidden = images.length <= 1;
    nextBtn.hidden = images.length <= 1;

    if (caption) {
      captionEl.textContent = caption;
      captionEl.hidden = false;
    } else {
      captionEl.textContent = '';
      captionEl.hidden = true;
    }

    if (imgEl.complete && imgEl.naturalWidth > 0) {
      requestAnimationFrame(updateZoomAvailability);
    }
  };

  const openLightboxFor = (targetImg) => {
    refreshImages();
    const index = images.indexOf(targetImg);
    if (index === -1) return;

    targetImg.focus({ preventScroll: true });
    dialog.removeAttribute('data-closing');
    if (!dialog.open) {
      dialog.showModal();
    }
    renderSlide(index);
  };

  refreshImages();

  main.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLImageElement) || !isEligibleImage(target)) return;
    e.preventDefault();
    openLightboxFor(target);
  });

  main.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target;
    if (!(target instanceof HTMLImageElement) || !isEligibleImage(target)) return;
    e.preventDefault();
    openLightboxFor(target);
  });

  imgEl.addEventListener('load', () => {
    if (dialog.open) {
      updateZoomAvailability();
    }
  });

  window.addEventListener('resize', () => {
    if (dialog.open) {
      updateZoomAvailability();
    }
  });

  zoomBtn.addEventListener('click', () => {
    if (zoomBtn.hidden) return;
    setZoom(!isZoomed);
  });

  imgEl.addEventListener('click', () => {
    if (zoomBtn.hidden) return;
    setZoom(!isZoomed);
  });

  prevBtn.addEventListener('click', () => {
    if (images.length > 1) {
      renderSlide(currentIndex - 1);
    }
  });

  nextBtn.addEventListener('click', () => {
    if (images.length > 1) {
      renderSlide(currentIndex + 1);
    }
  });

  closeBtn.addEventListener('click', () => {
    closeTopLayer(dialog);
  });

  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeTopLayer(dialog);
  });

  dialog.addEventListener('keydown', (e) => {
    if (!dialog.open || images.length <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      renderSlide(currentIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      renderSlide(currentIndex + 1);
    }
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
    dialog.removeAttribute('data-closing');
    setZoom(false);
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, el) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, dialog)) {
        closeTopLayer(dialog);
      }
      pressedOutside = false;
    });
  }
}
