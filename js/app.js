/* =====================================================================
   Talleres Autorizados — Seguros FEDPA
   Sitio estático, sin backend y sin rastreo. Los datos viven en
   data/talleres.json; para actualizar el listado solo se edita ese archivo.
   ===================================================================== */
(function () {
  'use strict';

  var COUNTRY_CODE = '507';
  var LEAFLET_VERSION = '1.9.4';
  var LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  var LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

  var root = document.getElementById('tf');
  if (!root) return;

  var el = {
    list: document.getElementById('tf-list'),
    count: document.getElementById('tf-count'),
    search: document.getElementById('tf-search'),
    prov: document.getElementById('tf-prov'),
    serv: document.getElementById('tf-serv'),
    status: document.getElementById('tf-status'),
    locBtn: document.getElementById('tf-loc-btn'),
    mapBtn: document.getElementById('tf-map-btn'),
    modal: document.getElementById('tf-map-modal'),
    mapClose: document.getElementById('tf-map-close'),
    mapCount: document.getElementById('tf-map-header-count'),
    mapEl: document.getElementById('tf-leaflet-map')
  };

  var talleres = [];      // todos los talleres
  var filtered = [];      // los que pasan los filtros actuales
  var user = null;        // {lat, lng} cuando el usuario comparte su ubicación

  var map = null, workshopIcon = null, userIcon = null, userMarker = null;
  var markers = [];
  var lastFocus = null;

  /* ---------- Iconos ---------- */
  var ICON = {
    pin: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>',
    phone: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>',
    mail: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>',
    wa: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.136.561 4.14 1.54 5.874L0 24l6.304-1.516A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.89 0-3.663-.5-5.197-1.375l-.37-.22-3.742.9.944-3.63-.242-.385A9.94 9.94 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>'
  };

  /* ---------- Utilidades ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Minúsculas y sin acentos: "Panamá" -> "panama"
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  // "6682-6101 (noche)" -> {digits:"66826101", number:"6682-6101", note:"noche"}
  function parsePhone(p) {
    var str = String(p == null ? '' : p);
    var note = (str.match(/\(([^)]*)\)/) || [])[1] || '';
    var number = str.replace(/\([^)]*\)/g, '').trim();
    return { digits: number.replace(/\D/g, ''), number: number, note: note };
  }

  function toList(v) {
    if (v == null || v === '') return [];
    return Array.isArray(v) ? v : [v];
  }

  function hasCoords(t) {
    return typeof t.lat === 'number' && typeof t.lng === 'number' && isFinite(t.lat) && isFinite(t.lng);
  }

  // Distancia en km (fórmula de Haversine)
  function dist(la1, lo1, la2, lo2) {
    var R = 6371, rad = Math.PI / 180;
    var dLa = (la2 - la1) * rad, dLo = (lo2 - lo1) * rad;
    var a = Math.sin(dLa / 2) * Math.sin(dLa / 2) +
      Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function plural(n) {
    return n + (n === 1 ? ' taller' : ' talleres');
  }

  /* ---------- Preparación de datos ---------- */
  function prepare(raw) {
    return raw.map(function (r) {
      var t = {
        name: r.name || '',
        province: r.province || '',
        services: toList(r.services),
        address: r.address || '',
        phones: toList(r.phones).map(parsePhone).filter(function (p) { return p.digits; }),
        whatsapp: r.whatsapp ? parsePhone(r.whatsapp) : null,
        emails: toList(r.emails != null ? r.emails : r.email),
        lat: r.lat, lng: r.lng,
        d: null
      };
      t.search = norm([t.name, t.address, t.province, t.services.join(' '),
        t.phones.map(function (p) { return p.number + ' ' + p.digits; }).join(' ')].join(' '));
      return t;
    });
  }

  function fillSelect(select, values) {
    values.sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      select.appendChild(o);
    });
  }

  function unique(list) {
    return list.filter(function (v, i) { return v && list.indexOf(v) === i; });
  }

  /* ---------- Enlaces de acción ---------- */
  function directionsUrl(t) {
    if (hasCoords(t)) {
      return 'https://www.google.com/maps/dir/?api=1&destination=' + t.lat + ',' + t.lng;
    }
    return 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent([t.name, t.address, t.province, 'Panamá'].join(', '));
  }

  function actionsHtml(t) {
    var h = '<div class="br">';
    h += '<a class="ir" href="' + esc(directionsUrl(t)) + '" target="_blank" rel="noopener">' + ICON.pin + ' Cómo llegar</a>';
    if (t.phones.length) {
      h += '<a class="ph" href="tel:+' + COUNTRY_CODE + t.phones[0].digits + '">' + ICON.phone + ' Llamar</a>';
    }
    if (t.whatsapp && t.whatsapp.digits) {
      h += '<a class="wa" href="https://wa.me/' + COUNTRY_CODE + t.whatsapp.digits + '" target="_blank" rel="noopener">' + ICON.wa + ' WhatsApp</a>';
    }
    if (t.emails.length) {
      h += '<a class="em" href="mailto:' + esc(t.emails.join(',')) + '">' + ICON.mail + ' Email</a>';
    }
    return h + '</div>';
  }

  /* ---------- Tarjetas ---------- */
  function cardHtml(t, isNearest) {
    var h = '<article class="card">';
    h += '<div class="ch"><h3 class="cn">' + esc(t.name) + '</h3><div class="badges">';
    h += '<span class="pr">' + esc(t.province) + '</span>';
    if (isNearest) h += '<span class="mc">Más cercano</span>';
    h += '</div></div>';

    if (t.services.length) {
      h += '<ul class="chips" aria-label="Servicios">';
      t.services.forEach(function (s) { h += '<li>' + esc(s) + '</li>'; });
      h += '</ul>';
    }

    h += '<div class="addr">' + ICON.pin + '<span>' + esc(t.address) + '</span></div>';

    if (t.phones.length) {
      h += '<div class="tels">' + ICON.phone + '<span>';
      h += t.phones.map(function (p) {
        return '<a href="tel:+' + COUNTRY_CODE + p.digits + '">' + esc(p.number) + '</a>' +
          (p.note ? ' <span class="note">(' + esc(p.note) + ')</span>' : '');
      }).join(' · ');
      h += '</span></div>';
    }

    if (t.d != null) {
      h += '<div class="dist">A ' + t.d.toFixed(1) + ' km de ti</div>';
    }

    return h + actionsHtml(t) + '</article>';
  }

  function render() {
    var q = norm(el.search.value.trim());
    var pf = el.prov.value;
    var sf = el.serv.value;

    var arr = talleres.filter(function (t) {
      return (!q || t.search.indexOf(q) >= 0) &&
        (!pf || t.province === pf) &&
        (!sf || t.services.indexOf(sf) >= 0);
    });

    if (user) {
      arr.sort(function (a, b) {
        if (a.d == null && b.d == null) return 0;
        if (a.d == null) return 1;
        if (b.d == null) return -1;
        return a.d - b.d;
      });
    }

    filtered = arr;
    el.count.textContent = plural(arr.length) + (arr.length === 1 ? ' encontrado' : ' encontrados');

    if (!arr.length) {
      el.list.innerHTML = '<p class="empty">No se encontraron talleres.</p>';
    } else {
      el.list.innerHTML = arr.map(function (t, i) {
        return cardHtml(t, user && i === 0 && t.d != null);
      }).join('');
    }

    if (map && el.modal.classList.contains('open')) updateMarkers(true);
  }

  /* ---------- Geolocalización (solo al hacer clic) ---------- */
  function setStatus(msg) { el.status.textContent = msg; }

  function locate() {
    if (!navigator.geolocation) {
      setStatus('Tu navegador no permite obtener la ubicación.');
      return;
    }
    el.locBtn.disabled = true;
    setStatus('Obteniendo tu ubicación…');

    navigator.geolocation.getCurrentPosition(function (pos) {
      el.locBtn.disabled = false;
      user = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      talleres.forEach(function (t) {
        t.d = hasCoords(t) ? dist(user.lat, user.lng, t.lat, t.lng) : null;
      });
      setStatus('Ubicación obtenida. Talleres ordenados del más cercano al más lejano.');
      render();
      if (map) placeUserMarker(true);
    }, function (err) {
      el.locBtn.disabled = false;
      if (err && err.code === 1) {
        setStatus('No tenemos permiso para usar tu ubicación. Actívalo en tu navegador o busca por nombre o provincia.');
      } else {
        setStatus('No se pudo obtener tu ubicación. Inténtalo de nuevo o busca por nombre o provincia.');
      }
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  }

  /* ---------- Mapa (Leaflet + OpenStreetMap, se carga al abrirlo) ---------- */
  function loadLeaflet(done, fail) {
    if (window.L) { done(); return; }
    var base = 'https://unpkg.com/leaflet@' + LEAFLET_VERSION + '/dist/';

    if (!document.getElementById('tf-leaflet-css')) {
      var css = document.createElement('link');
      css.id = 'tf-leaflet-css';
      css.rel = 'stylesheet';
      css.href = base + 'leaflet.css';
      css.integrity = LEAFLET_CSS_SRI;
      css.crossOrigin = '';
      document.head.appendChild(css);
    }

    var old = document.getElementById('tf-leaflet-js');
    if (old) old.parentNode.removeChild(old);
    var js = document.createElement('script');
    js.id = 'tf-leaflet-js';
    js.src = base + 'leaflet.js';
    js.integrity = LEAFLET_JS_SRI;
    js.crossOrigin = '';
    js.onload = done;
    js.onerror = fail;
    document.head.appendChild(js);
  }

  function pinSvg(w, h, color) {
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 24 28" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C7.58 0 4 3.58 4 8c0 6 8 16 8 16s8-10 8-16c0-4.42-3.58-8-8-8zm0 11c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z" fill="' + color + '" stroke="#fff" stroke-width="0.5"/></svg>';
  }

  function initMap() {
    if (map) return;
    var L = window.L;
    el.mapEl.innerHTML = '';
    workshopIcon = L.divIcon({ className: '', html: pinSvg(30, 36, '#e53935'), iconSize: [30, 36], iconAnchor: [15, 36], popupAnchor: [0, -36] });
    userIcon = L.divIcon({ className: '', html: pinSvg(34, 42, '#1565C0'), iconSize: [34, 42], iconAnchor: [17, 42], popupAnchor: [0, -42] });

    map = L.map(el.mapEl, { zoomControl: true, attributionControl: true }).setView([8.6, -80.4], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
  }

  function popupHtml(t) {
    return '<div class="pop">' +
      '<span class="pop-n">' + esc(t.name) + '</span>' +
      '<span class="pop-s">' + esc(t.services.join(' · ')) + '</span>' +
      '<p class="pop-a">' + esc(t.address) + '</p>' +
      actionsHtml(t) + '</div>';
  }

  function updateMarkers(fit) {
    if (!map) return;
    var L = window.L;
    markers.forEach(function (m) { map.removeLayer(m); });
    markers = [];

    filtered.forEach(function (t) {
      if (!hasCoords(t)) return;   // sin coordenadas: aparece en la lista, no en el mapa
      var m = L.marker([t.lat, t.lng], { icon: workshopIcon, title: t.name });
      m.bindPopup(popupHtml(t));
      m.addTo(map);
      markers.push(m);
    });

    el.mapCount.textContent = plural(markers.length);

    if (fit && markers.length) {
      map.fitBounds(L.featureGroup(markers).getBounds().pad(0.1), { maxZoom: 15 });
    }
  }

  function placeUserMarker(center) {
    if (!map || !user) return;
    var L = window.L;
    if (userMarker) map.removeLayer(userMarker);
    userMarker = L.marker([user.lat, user.lng], { icon: userIcon, zIndexOffset: 1000, title: 'Tu ubicación' });
    userMarker.bindPopup('<span class="pop-user">Tu ubicación</span>');
    userMarker.addTo(map);
    if (center) map.setView([user.lat, user.lng], 12);
  }

  function openMap() {
    lastFocus = document.activeElement;
    el.modal.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
    el.mapClose.focus();

    if (!map) el.mapEl.innerHTML = '<div class="map-msg">Cargando mapa…</div>';

    loadLeaflet(function () {
      initMap();
      map.invalidateSize();
      updateMarkers(!user);
      placeUserMarker(true);
    }, function () {
      el.mapEl.innerHTML = '<div class="map-msg">No se pudo cargar el mapa. Revisa tu conexión e inténtalo de nuevo.</div>';
    });
  }

  function closeMap() {
    el.modal.classList.remove('open');
    document.documentElement.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- Eventos ---------- */
  el.search.addEventListener('input', render);
  el.prov.addEventListener('change', render);
  el.serv.addEventListener('change', render);
  el.locBtn.addEventListener('click', locate);
  el.mapBtn.addEventListener('click', openMap);
  el.mapClose.addEventListener('click', closeMap);
  el.modal.addEventListener('click', function (e) { if (e.target === el.modal) closeMap(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el.modal.classList.contains('open')) closeMap();
  });

  /* ---------- Carga de datos ---------- */
  var src = root.getAttribute('data-src') || 'data/talleres.json';
  fetch(src)
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (raw) {
      talleres = prepare(raw);
      fillSelect(el.prov, unique(talleres.map(function (t) { return t.province; })));
      fillSelect(el.serv, unique([].concat.apply([], talleres.map(function (t) { return t.services; }))));
      render();
    })
    .catch(function () {
      el.count.textContent = '';
      el.list.innerHTML = '<p class="empty">No se pudo cargar el listado de talleres. ' +
        'Llama al Centro de Atención: <a href="tel:+5073405425">(507) 340-5425</a>.</p>';
    });
})();
