/**
 * MasterGrade ProGrade Theme JavaScript
 * Mobile navigation drawer and sturdy 200ms-grace dropdown menus
 * across primary and secondary navigation rails.
 */

document.addEventListener('DOMContentLoaded', () => {
  initMobileMenu();
  initDropdownMenus(document.getElementById('nav-menu'));
  initDropdownMenus(document.querySelector('.pg-secondary-rail'));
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
