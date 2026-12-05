/* Shared behaviour for the event pages: theme toggle, nav, mobile menu, fade-ins, sticky CTA.
   The per-page countdown stays inline in each page. */

// Theme toggle — syncs all .theme-toggle buttons (nav + mobile menu)
function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('ubc-theme', theme);
  const isDark = theme === 'dark';
  document.querySelectorAll('.theme-icon').forEach(el => {
    el.textContent = isDark ? '☀' : '🌙';
  });
  document.querySelectorAll('.theme-toggle').forEach(btn => {
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  });
}

setTheme(localStorage.getItem('ubc-theme') || 'light');

document.querySelectorAll('.theme-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    setTheme(current === 'dark' ? 'light' : 'dark');
  });
});

// Nav scroll
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 60);
}, { passive: true });

// Mobile menu
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobile-menu');

hamburger.addEventListener('click', () => {
  const isOpen = mobileMenu.classList.toggle('open');
  hamburger.classList.toggle('active', isOpen);
  hamburger.setAttribute('aria-expanded', isOpen);
  document.body.style.overflow = isOpen ? 'hidden' : '';
});

document.querySelectorAll('.mobile-link').forEach(link => {
  link.addEventListener('click', () => {
    mobileMenu.classList.remove('open');
    hamburger.classList.remove('active');
    hamburger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  });
});

// Fade in observer
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));

requestAnimationFrame(() => {
  document.querySelectorAll('.event-hero .fade-in').forEach(el => el.classList.add('visible'));
});

// Hide sticky CTA once ticket section is visible
const ticketSection = document.getElementById('tickets');
const stickyCTA     = document.getElementById('sticky-cta');

const ticketObserver = new IntersectionObserver((entries) => {
  stickyCTA.style.opacity = entries[0].isIntersecting ? '0' : '1';
  stickyCTA.style.pointerEvents = entries[0].isIntersecting ? 'none' : 'auto';
}, { threshold: 0.2 });

ticketObserver.observe(ticketSection);
stickyCTA.style.transition = 'opacity 0.3s';

// ---------------------------------------------------------------------------
// Google Event structured data (JSON-LD)
// Built automatically from what is already on the page (title, date, time,
// venue, tickets, guests), so new event pages get it with no extra work.
// Google reads it to show the event as a rich result in Search.
// ---------------------------------------------------------------------------
(function addEventStructuredData() {
  if (document.querySelector('script[type="application/ld+json"]')) return; // page has its own
  if (document.querySelector('meta[name="robots"][content*="noindex"]')) return; // templates

  const text = (sel, root = document) => {
    const el = root.querySelector(sel);
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  };
  const detail = (label) => {
    const item = [...document.querySelectorAll('.event-detail-item')]
      .find(el => text('.detail-label', el) === label);
    return item ? text('.detail-value', item) : '';
  };

  // Date: from the URL (/2026/11-29.html), else from the "Dátum" field
  let y, m, d;
  const fromPath = location.pathname.match(/\/(\d{4})\/(\d{2})-(\d{2})/);
  if (fromPath) {
    [y, m, d] = fromPath.slice(1).map(Number);
  } else {
    const months = ['január','február','március','április','május','június','július',
                    'augusztus','szeptember','október','november','december'];
    const dm = detail('Dátum').toLowerCase().match(/([a-záéíóöőúüű]+)\s+(\d{1,2}),?\s+(\d{4})/);
    if (!dm || months.indexOf(dm[1]) < 0) return;
    [y, m, d] = [Number(dm[3]), months.indexOf(dm[1]) + 1, Number(dm[2])];
  }

  // Budapest time zone: +02:00 from the last Sunday of March to the last Sunday of October
  const lastSunday = (month) => { const t = new Date(Date.UTC(y, month, 0)); return t.getUTCDate() - t.getUTCDay(); };
  const summer = (m > 3 && m < 10) || (m === 3 && d >= lastSunday(3)) || (m === 10 && d < lastSunday(10));
  const tz = summer ? '+02:00' : '+01:00';
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${y}-${pad(m)}-${pad(d)}`;
  const times = detail('Idő').match(/(\d{1,2}):(\d{2})/g) || [];
  const at = (t) => t ? `${day}T${t.padStart(5, '0')}:00${tz}` : day;

  const pageUrl = location.origin + location.pathname;
  const book = detail('A hónap könyve');
  const subtitle = text('.event-subtitle');
  const ogImage = document.querySelector('meta[property="og:image"]');
  const organizer = { '@type': 'Organization', name: 'Unicorn Book Club', url: 'https://unicornbookclub.hu/' };

  const offers = [...document.querySelectorAll('.event-ticket-card')].map(card => {
    const price = text('.ticket-price', card).replace(/[^\d]/g, '');
    if (!price) return null;
    const buy = [...card.querySelectorAll('a[href]')].find(a => /stripe\.com/.test(a.href));
    return {
      '@type': 'Offer',
      name: text('.ticket-name', card),
      price,
      priceCurrency: 'HUF',
      url: buy ? buy.href : pageUrl + '#tickets',
      availability: card.classList.contains('is-sold-out')
        ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock'
    };
  }).filter(Boolean);

  const performers = [...document.querySelectorAll('.host-card')]
    .filter(card => !/alapítója/i.test(text('.host-role', card)))
    .map(card => ({ '@type': 'Person', name: text('.host-name', card) }))
    .filter(p => p.name);

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: text('.event-main-title') || document.title,
    description: [subtitle, book && `A hónap könyve: ${book}`].filter(Boolean).join(' – ')
      || (document.querySelector('meta[name="description"]') || {}).content,
    startDate: at(times[0]),
    endDate: at(times[1] || times[0]),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: text('.venue-name') || detail('Helyszín'),
      address: {
        '@type': 'PostalAddress',
        streetAddress: text('.venue-address').replace(/^Budapest,\s*/, ''),
        addressLocality: 'Budapest',
        addressCountry: 'HU'
      }
    },
    image: ogImage ? [ogImage.content] : undefined,
    url: pageUrl,
    inLanguage: 'hu',
    organizer
  };
  if (offers.length) data.offers = offers;
  if (performers.length) data.performer = performers;

  const s = document.createElement('script');
  s.type = 'application/ld+json';
  s.textContent = JSON.stringify(data);
  document.head.appendChild(s);
})();
