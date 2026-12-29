import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initInteractions(ui) {
  const header = document.getElementById('site-header');
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');

  // Sticky header border & translucent elevation on scroll
  const syncHeader = () => {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  syncHeader();
  window.addEventListener('scroll', syncHeader, { passive: true });

  // Mobile drawer toggle
  const setDrawerOpen = (open) => {
    if (!mobileDrawer || !mobileToggle) return;
    mobileDrawer.hidden = !open;
    mobileToggle.setAttribute('aria-expanded', String(open));
  };

  mobileToggle?.addEventListener('click', () => {
    const isOpen = mobileToggle.getAttribute('aria-expanded') === 'true';
    setDrawerOpen(!isOpen);
  });

  mobileDrawer?.querySelectorAll('a, button').forEach((el) => {
    el.addEventListener('click', () => setDrawerOpen(false));
  });

  // Global keyboard shortcuts: '/', Ctrl+K / Meta+K, and Escape
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const cmdk = document.getElementById('cmdk-modal');
      if (cmdk && !cmdk.hidden) {
        ui.closeCmdk();
      } else {
        setDrawerOpen(false);
        ui.openCmdk();
      }
      return;
    }

    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const target = document.activeElement;
      const tag = target?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);
      const cmdk = document.getElementById('cmdk-modal');
      const demo = document.getElementById('demo-modal');
      if (!isEditable && (!cmdk || cmdk.hidden) && (!demo || demo.hidden)) {
        e.preventDefault();
        setDrawerOpen(false);
        ui.openCmdk();
      }
      return;
    }

    if (e.key === 'Escape') {
      ui.closeCmdk();
      ui.closeDemoModal();
      setDrawerOpen(false);
    }
  });

  // Restrained GSAP entrance reveals respecting prefers-reduced-motion
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  const reveals = gsap.utils.toArray('.reveal');
  reveals.forEach((el, index) => {
    const isAboveFold = el.closest('.hero-section') !== null;
    if (isAboveFold) {
      gsap.fromTo(
        el,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.48,
          delay: index * 0.08,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    } else {
      gsap.fromTo(
        el,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
        }
      );
    }
  });
}
