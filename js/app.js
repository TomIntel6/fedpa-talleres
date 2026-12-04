/* =====================================================================
   Talleres Autorizados — Seguros FEDPA
   Sitio estático, sin backend y sin rastreo. Los datos viven en
   data/talleres.json; para actualizar el listado solo se edita ese archivo.
   ===================================================================== */
(function () {
  'use strict';

  var COUNTRY_CODE = '507';
  var HELP_TEL = '3405425';                 // Centro de Atención
  var HELP_LABEL = '(507) 340-5425';
  var HELP_HTML = '<span class="nw">' + HELP_LABEL + '</span>';   // no se parte en dos líneas
  var NO_PROVINCE = 'Sin provincia';
  var MAX_KM = 300;                         // más lejos que esto: fuera de Panamá
  var LOCATE_WATCHDOG_MS = 20000;           // si el navegador nunca responde a la ubicación
  // Coordenadas válidas: dentro de Panamá. Fuera de este recuadro se ignoran.
  var LAT_MIN = 7.0, LAT_MAX = 9.8, LNG_MIN = -83.2, LNG_MAX = -77.0;
  var EMAIL_RE = /^[^\s@?&,<>"']+@[^\s@?&,<>"']+\.[^\s@?&,<>"']+$/;
  var NEW_TAB = ' (abre en una pestaña nueva)';
  var LEAFLET_VERSION = '1.9.4';
  var LEAFLET_CSS_SRI = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
  var LEAFLET_JS_SRI = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';

  var root = document.getElementById('tf');
  if (!root) return;

  var el = {
    list: document.getElementById('tf-list'),
    results: document.getElementById('tf-results'),
    resHead: document.getElementById('tf-res'),
    count: document.getElementById('tf-count'),
    clear: document.getElementById('tf-clear'),
    unsort: document.getElementById('tf-unsort'),
    search: document.getElementById('tf-search'),
    searchClear: document.getElementById('tf-search-clear'),
    prov: document.getElementById('tf-prov'),
    serv: document.getElementById('tf-serv'),
    status: document.getElementById('tf-status'),
    locBtn: document.getElementById('tf-loc-btn'),
    locLabel: document.getElementById('tf-loc-label'),
    mapBtn: document.getElementById('tf-map-btn'),
    modal: document.getElementById('tf-map-modal'),
    mapClose: document.getElementById('tf-map-close'),
    mapCount: document.getElementById('tf-map-header-count'),
    mapNote: document.getElementById('tf-map-note'),
    mapMsg: document.getElementById('tf-map-msg'),
    mapLive: document.getElementById('tf-map-live'),
    mapEl: document.getElementById('tf-leaflet-map')
  };

  var talleres = [];      // todos los talleres
  var filtered = [];      // los que pasan los filtros actuales
  var provinces = [];     // provincias en el orden del archivo de datos
  var user = null;        // {lat, lng} mientras el listado está ordenado por cercanía
  var locating = false;   // hay una petición de ubicación en curso
  var locReq = 0;         // número de la petición vigente; las anteriores se descartan
  var locTimer = null;    // vigilante por si el navegador nunca responde
  var pendingPos = null;  // ubicación recibida antes de que cargaran los datos
  var pendingMap = false; // se pidió el mapa antes de que cargaran los datos
  var loaded = false;     // el listado ya cargó
  var failed = false;     // la carga del listado falló (se muestra "Reintentar")

  var map = null, workshopIcon = null, userIcon = null, userMarker = null;
  var markers = [];
  var popupOpen = false;
  var lastFocus = null;
  var backPending = false;   // se pidió history.back() al cerrar el mapa
  var backTimer = null;      // por si ese history.back() no produce popstate
  var openQueued = false;    // se pidió abrir el mapa mientras se cerraba el anterior
  var downOnBackdrop = false; // el clic empezó sobre el fondo del mapa
  var prevOverflow = '';     // overflow de <html> antes de abrir el mapa
  var startPending = false;  // ya se está esperando a Leaflet para pintar el mapa
  var inertOk = 'inert' in HTMLElement.prototype;
  var closedAt = 0;          // momento en que se cerró el mapa con un clic
  var inerted = [];
  var countTimer = null, countReady = false;

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- Iconos ---------- */
  var ICON = {
    pin: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>',
    phone: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>',
    mail: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>',
    wa: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.136.561 4.14 1.54 5.874L0 24l6.304-1.516A11.95 11.95 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.89 0-3.663-.5-5.197-1.375l-.37-.22-3.742.9.944-3.63-.242-.385A9.94 9.94 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/></svg>'
  };

  /* ---------- Utilidades ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Minúsculas y sin acentos: "Panamá" -> "panama"
  function norm(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // Para la URL: "Panamá Oeste" -> "panama-oeste"
  function slug(s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  // Texto limpio a partir de cualquier valor del archivo de datos
  function text(v) {
    return v == null ? '' : String(v).trim();
  }

  function safeEncode(v) {
    try { return encodeURIComponent(v); } catch (e) { return ''; }
  }

  // "6682-6101 (noche)" -> {digits:"66826101", number:"6682-6101", note:"noche"}
  // Si el número viene con el prefijo del país ("+507 6000-1234"), se quita.
  // Devuelve null si no quedan 7 u 8 dígitos: ese dato no se muestra.
  function parsePhone(p) {
    var str = text(p);
    var noteRe = /\(([^)]*[^\d\s)][^)]*)\)/;      // paréntesis con texto, no "(507)"
    var note = (str.match(noteRe) || [])[1] || '';
    var number = str.replace(noteRe, '').trim();
    var digits = number.replace(/\D/g, '');
    var rest = digits.slice(COUNTRY_CODE.length);
    if (digits.indexOf(COUNTRY_CODE) === 0 && (rest.length === 7 || rest.length === 8)) {
      digits = rest;
      number = number.replace(/^\(?\+?\s*507\)?[\s.\-]*/, '');
    }
    if (digits.length !== 7 && digits.length !== 8) return null;
    return { digits: digits, number: number, note: note.trim() };
  }

  // Coordenada como número dentro de [min, max]. Acepta 9.01, "9.01" y "9,01";
  // cualquier otra cosa es "sin coordenada".
  function coord(v, min, max) {
    if (typeof v === 'string') {
      var str = v.trim();
      if (!/^-?\d+([.,]\d+)?$/.test(str)) return null;
      v = parseFloat(str.replace(',', '.'));
    }
    return typeof v === 'number' && isFinite(v) && v >= min && v <= max ? v : null;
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

  // "A 350 m", "A 2.4 km", "A 35 km"
  function distLabel(km) {
    if (km < 1) {
      var m = Math.max(10, Math.round(km * 100) * 10);
      if (m < 1000) return 'A ' + m + ' m';
    }
    var tenth = Math.round(km * 10) / 10;       // primero se redondea, luego se elige el formato
    if (tenth < 10) return 'A ' + tenth.toFixed(1) + ' km';
    return 'A ' + Math.round(km) + ' km';
  }

  function plural(n) {
    return n + (n === 1 ? ' taller' : ' talleres');
  }

  function unique(list) {
    return list.filter(function (v, i) { return v && list.indexOf(v) === i; });
  }

  /* ---------- Preparación de datos ---------- */
  function prepareOne(r, i) {
    var lat = coord(r.lat, LAT_MIN, LAT_MAX), lng = coord(r.lng, LNG_MIN, LNG_MAX);
    var t = {
      id: 'tf-t' + i,
      name: text(r.name),
      province: text(r.province),
      services: toList(r.services).map(text).filter(Boolean),
      address: text(r.address),
      phones: toList(r.phones).map(parsePhone).filter(Boolean),
      whatsapp: r.whatsapp ? parsePhone(r.whatsapp) : null,
      emails: toList(r.emails != null ? r.emails : r.email).map(text)
        .filter(function (e) { return EMAIL_RE.test(e); }),
      lat: lat != null && lng != null ? lat : null,
      lng: lat != null && lng != null ? lng : null,
      d: null
    };
    t.search = norm([t.name, t.address, t.province, t.services.join(' '),
      t.phones.map(function (p) { return p.number + ' ' + p.digits; }).join(' ')].join(' '));
    t.phoneDigits = t.phones.map(function (p) { return p.digits; })
      .concat(t.whatsapp ? [t.whatsapp.digits] : []);
    return t;
  }

  // Un registro defectuoso se salta (con aviso en la consola); los demás se muestran.
  function prepare(raw) {
    var out = [];
    raw.forEach(function (r, i) {
      try {
        if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error('no es un objeto');
        out.push(prepareOne(r, i));
      } catch (e) {
        if (window.console && console.warn) console.warn('Talleres: se omitió el registro ' + i + ' de talleres.json', e);
      }
    });
    return out;
  }

  // Opciones con su cantidad: "Chiriquí (9)"
  function fillSelect(select, values, countOf) {
    while (select.options.length > 1) select.remove(1);
    values.slice().sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (v) {
      var o = document.createElement('option');
      o.value = v;
      o.textContent = v + ' (' + countOf(v) + ')';
      select.appendChild(o);
    });
  }

  /* ---------- Búsqueda ---------- */
  // Devuelve una función que dice si un taller coincide con el texto escrito.
  // Todas las palabras deben aparecer, en cualquier orden. Si el texto es solo
  // un número, también se compara con los teléfonos, con o sin el prefijo 507:
  // "507" solo coincide con todo taller que tenga teléfono, y "5072…" con los
  // números que empiezan por 2.
  function matcher(text) {
    var q = norm(String(text || '').trim());
    if (!q) return function () { return true; };
    var words = q.split(/\s+/);
    var num = q.replace(/[\s\-+()]/g, '');
    var isNum = /^\d+$/.test(num);

    return function (t) {
      if (isNum) {
        for (var k = 0; k < t.phoneDigits.length; k++) {
          if ((COUNTRY_CODE + t.phoneDigits[k]).indexOf(num) >= 0) return true;
        }
      }
      for (var i = 0; i < words.length; i++) {
        if (t.search.indexOf(words[i]) < 0) return false;
      }
      return true;
    };
  }

  /* ---------- Filtros en la URL (para compartir un enlace) ---------- */
  function readUrl() {
    var p;
    try { p = new URLSearchParams(window.location.search); } catch (e) { return; }
    var pv = slug(p.get('provincia') || '');
    var sv = slug(p.get('servicio') || '');
    var q = p.get('buscar');
    var i;
    if (pv) {
      for (i = 0; i < el.prov.options.length; i++) {
        if (el.prov.options[i].value && slug(el.prov.options[i].value) === pv) el.prov.selectedIndex = i;
      }
    }
    if (sv) {
      for (i = 0; i < el.serv.options.length; i++) {
        if (el.serv.options[i].value && slug(el.serv.options[i].value) === sv) el.serv.selectedIndex = i;
      }
    }
    if (q) el.search.value = q.slice(0, 80);
  }

  // Conserva los demás parámetros y el ancla de la página anfitriona, y solo
  // toca la dirección cuando cambió alguno de nuestros tres valores.
  // La ubicación del usuario nunca se escribe en la URL.
  function writeUrl() {
    try {
      var want = { provincia: slug(el.prov.value), servicio: slug(el.serv.value), buscar: el.search.value.trim() };
      var cur = new URLSearchParams(window.location.search);
      var keys = ['provincia', 'servicio', 'buscar'];
      var same = keys.every(function (k) { return (cur.get(k) || '') === want[k] && (cur.has(k) === !!want[k]); });
      if (same) return;
      var u = new URL(window.location.href);
      keys.forEach(function (k) {
        if (want[k]) u.searchParams.set(k, want[k]); else u.searchParams.delete(k);
      });
      window.history.replaceState(window.history.state, '', u.href);
    } catch (e) { /* p. ej. página abierta desde el disco */ }
  }

  /* ---------- Enlaces de acción ---------- */
  function directionsUrl(t) {
    if (hasCoords(t)) {
      return 'https://www.google.com/maps/dir/?api=1&destination=' + t.lat + ',' + t.lng;
    }
    return 'https://www.google.com/maps/search/?api=1&query=' +
      safeEncode([t.name, t.address, t.province, 'Panamá'].filter(Boolean).join(', '));
  }

  function callLink(t, cls) {
    return '<a class="act ' + cls + '" href="tel:+' + COUNTRY_CODE + t.phones[0].digits +
      '" aria-label="' + esc('Llamar a ' + t.name) + '">' + ICON.phone + ' Llamar</a>';
  }

  function dirLink(t, cls) {
    return '<a class="act ' + cls + '" href="' + esc(directionsUrl(t)) +
      '" target="_blank" rel="noopener" aria-label="' + esc('Cómo llegar a ' + t.name + NEW_TAB) + '">' +
      ICON.pin + ' Cómo llegar</a>';
  }

  // Fila principal: "Llamar" y "Cómo llegar". Sin teléfono, "Cómo llegar"
  // pasa a ser la acción principal y se ofrece el Centro de Atención.
  function mainActions(t) {
    if (t.phones.length) return callLink(t, 'a-solid') + dirLink(t, 'a-line');
    return dirLink(t, 'a-solid wide') +
      '<a class="act a-line wide" href="tel:+' + COUNTRY_CODE + HELP_TEL +
      '" aria-label="Centro de Atención, llamar al ' + HELP_LABEL + '">' + ICON.phone + ' Centro de Atención</a>';
  }

  function actionsHtml(t) {
    var hasWa = !!t.whatsapp;
    var hasMail = t.emails.length > 0;
    var wide = hasWa !== hasMail ? ' wide' : '';
    var h = '<div class="br">' + mainActions(t);
    if (hasWa) {
      h += '<a class="act a-quiet a-wa' + wide + '" href="https://wa.me/' + COUNTRY_CODE + t.whatsapp.digits +
        '" target="_blank" rel="noopener" aria-label="' + esc('WhatsApp de ' + t.name + NEW_TAB) + '">' +
        ICON.wa + ' WhatsApp</a>';
    }
    if (hasMail) {
      h += '<a class="act a-quiet' + wide + '" href="mailto:' + esc(t.emails.map(function (e) { return safeEncode(e).replace(/%40/g, '@'); }).join(',')) +
        '" aria-label="' + esc('Correo a ' + t.name) + '">' + ICON.mail + ' Correo</a>';
    }
    return h + '</div>';
  }

  /* ---------- Tarjetas ---------- */
  // tag: "h4" cuando las tarjetas van bajo un título de provincia; "h3" si no hay títulos
  function cardHtml(t, o) {
    var h = '<article class="card" aria-labelledby="' + t.id + '">';
    h += '<div class="ch"><' + o.tag + ' class="cn" id="' + t.id + '">' + esc(t.name) + '</' + o.tag + '>';
    var prov = o.showProv && t.province;
    if (prov || o.nearest) {
      h += '<div class="badges">';
      if (prov) h += '<span class="pr">' + esc(t.province) + '</span>';
      if (o.nearest) h += '<span class="mc">Más cercano</span>';
      h += '</div>';
    }
    h += '</div>';

    if (o.showDist) {
      h += t.d != null
        ? '<p class="dist" title="Distancia aproximada en línea recta">' + distLabel(t.d) + '</p>'
        : '<p class="dist na">Distancia no disponible</p>';
    }

    h += '<p class="addr">' + ICON.pin + '<span>' + esc(t.address) + '</span></p>';

    if (t.phones.length) {
      h += '<div class="tels">' + ICON.phone + '<ul role="list">';
      t.phones.forEach(function (p) {
        h += '<li><a href="tel:+' + COUNTRY_CODE + p.digits + '">' + esc(p.number) + '</a>' +
          (p.note ? ' <span class="note">(' + esc(p.note) + ')</span>' : '') + '</li>';
      });
      h += '</ul></div>';
    } else {
      h += '<p class="notel">Sin teléfono registrado</p>';
    }

    if (t.services.length) {
      h += '<ul class="chips" role="list" aria-label="Servicios">';
      t.services.forEach(function (s) { h += '<li>' + esc(s) + '</li>'; });
      h += '</ul>';
    }

    return h + actionsHtml(t) + '</article>';
  }

  function skeletonHtml() {
    var one = '<div class="card sk" aria-hidden="true"><span class="sk-b sk-t"></span><span class="sk-b"></span>' +
      '<span class="sk-b sk-s"></span><span class="sk-b sk-a"></span></div>';
    return '<p class="sr-only">Cargando talleres…</p>' + one + one + one;
  }

  function helpLink(text) {
    return '<a class="panel-link" href="tel:+' + COUNTRY_CODE + HELP_TEL + '">' + text + '</a>';
  }

  function emptyHtml(q) {
    var h = '<div class="panel"><h3>No encontramos talleres con esa búsqueda</h3>' +
      '<p>Revisa la ortografía, prueba con el nombre de la provincia o borra los filtros.</p>';
    // ¿Habría resultados con el mismo texto pero sin provincia ni servicio?
    if (q && (el.prov.value || el.serv.value)) {
      var n = talleres.filter(matcher(q)).length;
      if (n) {
        h += '<p class="panel-hint"><button type="button" class="txtbtn" data-tf="solo-texto">Hay ' +
          plural(n) + ' si quitas los filtros</button></p>';
      }
    }
    return h + '<div class="panel-acts"><button type="button" class="act a-solid" data-tf="borrar">Borrar filtros</button>' +
      helpLink('Llamar al Centro de Atención ' + HELP_HTML) + '</div></div>';
  }

  // badFormat: el archivo llegó pero no es un listado válido (no es cosa de la conexión)
  function errorHtml(badFormat) {
    return '<div class="panel" role="alert"><h3>No pudimos cargar el listado</h3>' +
      (badFormat
        ? '<p>El listado tiene un formato incorrecto.</p>'
        : '<p>Revisa tu conexión e inténtalo de nuevo. También puedes llamar al Centro de Atención.</p>') +
      '<div class="panel-acts"><button type="button" class="act a-solid" data-tf="reintentar">Reintentar</button>' +
      '<a class="act a-line" href="tel:+' + COUNTRY_CODE + HELP_TEL + '">Llamar al ' + HELP_HTML + '</a></div></div>';
  }

  /* ---------- Línea de resultados ---------- */
  function updateCount(n, pf, sf, sorted, anyFilter) {
    var extra = (pf ? ' en ' + pf : '') + (sf ? ' · ' + sf : '') + (sorted ? ' · ordenados por cercanía' : '');
    el.resHead.innerHTML = '<strong>' + plural(n) + '</strong>' + esc(extra);
    el.clear.hidden = !anyFilter;
    el.unsort.hidden = !sorted;

    // El aviso para lectores de pantalla va con retraso y solo si cambió,
    // para no interrumpir en cada tecla.
    var text = plural(n) + extra;
    if (!countReady) { countReady = true; return; }   // la primera carga no se anuncia
    clearTimeout(countTimer);
    countTimer = setTimeout(function () {
      if (el.count.textContent !== text) el.count.textContent = text;
    }, 400);
  }

  function render() {
    if (!loaded) return;     // sin datos no se toca el listado (esqueleto o error con "Reintentar")
    var text = el.search.value;
    var pf = el.prov.value;
    var sf = el.serv.value;
    var match = matcher(text);
    var sorted = !!user;
    // Títulos por provincia solo en la vista inicial: sin texto, sin filtros y sin orden
    var grouped = !pf && !sf && !text.trim() && !sorted;

    var arr = talleres.filter(function (t) {
      return match(t) && (!pf || t.province === pf) && (!sf || t.services.indexOf(sf) >= 0);
    });

    if (sorted) {
      arr.sort(function (a, b) {
        if (a.d == null && b.d == null) return 0;
        if (a.d == null) return 1;
        if (b.d == null) return -1;
        return a.d - b.d;
      });
    }

    filtered = arr;
    el.prov.classList.toggle('is-set', !!pf);
    el.serv.classList.toggle('is-set', !!sf);
    el.searchClear.hidden = !text;
    updateCount(arr.length, pf, sf, sorted, !!(text.trim() || pf || sf));
    writeUrl();

    var h = '';
    if (!arr.length) {
      h = emptyHtml(text.trim());
    } else if (grouped) {
      // Un título por provincia, en el orden del archivo de datos
      provinces.concat(['']).forEach(function (p) {
        var g = arr.filter(function (t) { return t.province === p; });
        if (!g.length) return;
        h += '<h3 class="grp">' + esc(p || NO_PROVINCE) + '<span> · ' + plural(g.length) + '</span></h3>';
        g.forEach(function (t) { h += cardHtml(t, { tag: 'h4', showProv: false }); });
      });
    } else {
      arr.forEach(function (t, i) {
        h += cardHtml(t, { tag: 'h3', showProv: !pf, showDist: sorted, nearest: sorted && i === 0 && t.d != null });
      });
    }
    el.list.innerHTML = h;

    if (map && el.modal.classList.contains('open')) updateMarkers(true);
  }

  function clearFilters(keepText) {
    if (!keepText) el.search.value = '';
    el.prov.value = '';
    el.serv.value = '';
    render();
    el.resHead.focus();   // el botón pulsado desaparece: el foco pasa al resumen
  }

  /* ---------- Geolocalización (solo al hacer clic) ---------- */
  function setStatus(msg) { el.status.textContent = msg; }

  function setLocBtn(label, busy) {
    el.locLabel.textContent = label;
    if (busy) el.locBtn.setAttribute('aria-disabled', 'true');
    else el.locBtn.removeAttribute('aria-disabled');
  }

  function forgetLocation() {
    user = null;
    talleres.forEach(function (t) { t.d = null; });
    if (map && userMarker) { map.removeLayer(userMarker); userMarker = null; }
  }

  function applyLocation(lat, lng) {
    var nearest = Infinity;
    talleres.forEach(function (t) {
      t.d = hasCoords(t) ? dist(lat, lng, t.lat, t.lng) : null;
      if (t.d != null && t.d < nearest) nearest = t.d;
    });

    if (nearest > MAX_KM) {
      forgetLocation();
      setLocBtn('Usar mi ubicación', false);
      setStatus(nearest === Infinity
        ? 'No hay talleres con ubicación para ordenar por cercanía.'
        : 'Parece que estás fuera de Panamá. Elige una provincia para ver los talleres.');
      render();
      return;
    }

    user = { lat: lat, lng: lng };
    setLocBtn('Actualizar mi ubicación', false);
    setStatus('Listo. Te mostramos primero los talleres más cercanos.');
    render();
    if (map) { placeUserMarker(); if (isMapOpen()) fitMap(); }
    el.resHead.parentNode.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function endLocating() {
    locating = false;
    clearTimeout(locTimer);
    locTimer = null;
  }

  // Con el listado sin cargar por un error, lo útil es "Reintentar"
  function focusRetry() {
    var b = el.list.querySelector('[data-tf="reintentar"]');
    if (b) b.focus();
  }

  function locate() {
    if (locating) return;
    if (failed) { focusRetry(); return; }
    if (!navigator.geolocation) {
      setStatus('Tu navegador no permite obtener la ubicación. Elige tu provincia abajo.');
      return;
    }
    // Cada petición lleva su número: si llega una respuesta de una petición
    // anterior (o anulada con "Quitar orden"), se descarta.
    var id = ++locReq;
    var giveUp = 'No logramos ubicarte. Inténtalo de nuevo o elige tu provincia abajo.';
    locating = true;
    setLocBtn('Buscando tu ubicación…', true);
    setStatus('');

    // Algunos navegadores incrustados nunca responden: no dejar el botón bloqueado
    clearTimeout(locTimer);
    locTimer = setTimeout(function () {
      if (id !== locReq) return;
      locReq++;
      endLocating();
      setLocBtn(user ? 'Actualizar mi ubicación' : 'Usar mi ubicación', false);
      setStatus(giveUp);
    }, LOCATE_WATCHDOG_MS);

    navigator.geolocation.getCurrentPosition(function (pos) {
      if (id !== locReq) return;
      endLocating();
      if (!loaded) {
        if (failed) {                   // la carga falló mientras se buscaba la ubicación
          setLocBtn('Usar mi ubicación', false);
        } else {                        // los datos aún no han cargado: se aplica al llegar
          pendingPos = pos.coords;
        }
        return;
      }
      applyLocation(pos.coords.latitude, pos.coords.longitude);
    }, function (err) {
      if (id !== locReq) return;
      endLocating();
      setLocBtn(user ? 'Actualizar mi ubicación' : 'Usar mi ubicación', false);
      if (err && err.code === 1) {
        setStatus('No pudimos acceder a tu ubicación. Activa el permiso de ubicación en tu navegador o elige tu provincia abajo.');
      } else {
        setStatus(giveUp);
      }
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 });
  }

  function unsort() {
    locReq++;               // una respuesta que llegue tarde ya no reordena nada
    endLocating();
    pendingPos = null;
    forgetLocation();
    setLocBtn('Usar mi ubicación', false);
    setStatus('');
    render();
    el.resHead.focus();
  }

  /* ---------- Mapa (Leaflet + OpenStreetMap, se carga al abrirlo) ---------- */
  // Al acercarse al botón del mapa se adelanta la conexión con los servidores.
  var preconnected = false;
  function preconnect() {
    if (preconnected) return;
    preconnected = true;
    [['https://unpkg.com', true], ['https://tile.openstreetmap.org', false]].forEach(function (o) {
      var l = document.createElement('link');
      l.rel = 'preconnect';
      l.href = o[0];
      if (o[1]) l.crossOrigin = '';
      document.head.appendChild(l);
    });
  }

  // Carga de Leaflet: una sola descarga a la vez y una cola de avisos. El script
  // y la hoja de estilos solo se vuelven a añadir después de un error.
  var lf = { loading: false, css: false, jsEl: null, queue: [] };

  function leafletReady() {
    return !!(window.L && window.L.version);
  }

  function leafletFlush(ok) {
    lf.loading = false;
    var q = lf.queue;
    lf.queue = [];
    q.forEach(function (o) { (ok ? o.done : o.fail)(); });
  }

  function leafletCheck() {
    if (lf.css && leafletReady()) leafletFlush(true);
  }

  function dropNode(n) {
    if (n && n.parentNode) n.parentNode.removeChild(n);
  }

  function loadLeaflet(done, fail) {
    if (lf.css && leafletReady()) { done(); return; }
    lf.queue.push({ done: done, fail: fail });
    if (lf.loading) return;
    lf.loading = true;
    var base = 'https://unpkg.com/leaflet@' + LEAFLET_VERSION + '/dist/';

    if (!lf.css && !document.getElementById('tf-leaflet-css')) {
      var css = document.createElement('link');
      css.id = 'tf-leaflet-css';
      css.rel = 'stylesheet';
      css.href = base + 'leaflet.css';
      css.integrity = LEAFLET_CSS_SRI;
      css.crossOrigin = '';
      css.onload = function () { lf.css = true; leafletCheck(); };
      css.onerror = function () { dropNode(css); leafletFlush(false); };
      document.head.appendChild(css);
    }

    if (!leafletReady() && !lf.jsEl) {
      var js = document.createElement('script');
      js.id = 'tf-leaflet-js';
      js.src = base + 'leaflet.js';
      js.integrity = LEAFLET_JS_SRI;
      js.crossOrigin = '';
      js.onload = function () {
        lf.jsEl = null;
        if (leafletReady()) { leafletCheck(); } else { dropNode(js); leafletFlush(false); }
      };
      js.onerror = function () { lf.jsEl = null; dropNode(js); leafletFlush(false); };
      lf.jsEl = js;
      document.head.appendChild(js);
    }

    leafletCheck();
  }

  function pinSvg(w, h, color) {
    return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 24 28" xmlns="http://www.w3.org/2000/svg"><path d="M12 0C7.58 0 4 3.58 4 8c0 6 8 16 8 16s8-10 8-16c0-4.42-3.58-8-8-8zm0 11c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z" fill="' + color + '" stroke="#fff" stroke-width="0.5"/></svg>';
  }

  // Mensaje sobre el mapa (cargando, error, sin pines); también se anuncia.
  function setMapMsg(text, retry) {
    if (!text) {
      el.mapMsg.hidden = true;
      el.mapMsg.innerHTML = '';
      el.mapLive.textContent = '';
      return;
    }
    el.mapMsg.innerHTML = '<span>' + esc(text) + '</span>' +
      (retry ? '<button type="button" class="act a-solid" data-tf="reintentar-mapa">Reintentar</button>' : '');
    el.mapMsg.hidden = false;
    el.mapLive.textContent = text;
  }

  function initMap() {
    if (map) return;
    var L = window.L;
    workshopIcon = L.divIcon({ className: '', html: pinSvg(30, 36, '#e53935'), iconSize: [30, 36], iconAnchor: [15, 36], popupAnchor: [0, -36] });
    userIcon = L.divIcon({ className: '', html: pinSvg(34, 42, '#1565C0'), iconSize: [34, 42], iconAnchor: [17, 42], popupAnchor: [0, -42] });

    map = L.map(el.mapEl, {
      zoomControl: false,
      attributionControl: true,
      zoomAnimation: !reduceMotion,
      fadeAnimation: !reduceMotion,
      markerZoomAnimation: !reduceMotion
    }).setView([8.6, -80.4], 7);
    // En teléfonos el zoom va abajo a la derecha, para no tapar la ventana de un pin
    var phone = !!(window.matchMedia && window.matchMedia('(max-width:599px)').matches);
    L.control.zoom({ position: phone ? 'bottomright' : 'topleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener" lang="en">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
    }).addTo(map);

    map.on('popupopen', function (e) {
      popupOpen = true;
      var box = e.popup.getElement();
      if (!box) return;
      var x = box.querySelector('.leaflet-popup-close-button');
      if (x) x.setAttribute('aria-label', 'Cerrar');
      var first = box.querySelector('.leaflet-popup-content a') || x;
      if (first) first.focus({ preventScroll: true });
    });
    map.on('popupclose', function () { popupOpen = false; });
  }

  function popupHtml(t) {
    return '<div class="pop">' +
      '<strong class="pop-n">' + esc(t.name) + '</strong>' +
      '<p class="pop-a">' + esc(t.address) + '</p>' +
      '<div class="br">' + mainActions(t) + '</div></div>';
  }

  // Al cerrar la ventana de un pin, el foco vuelve a ese pin
  function refocusOnClose(m) {
    m.on('popupclose', function () {
      var node = m.getElement();
      if (node && el.modal.classList.contains('open') && document.body.contains(node)) {
        node.focus({ preventScroll: true });
      }
    });
  }

  function updateMarkers(fit) {
    if (!map) return;
    var L = window.L;
    markers.forEach(function (m) { map.removeLayer(m); });
    markers = [];

    filtered.forEach(function (t) {
      if (!hasCoords(t)) return;   // sin coordenadas: aparece en la lista, no en el mapa
      var m = L.marker([t.lat, t.lng], { icon: workshopIcon, title: t.name, alt: t.name });
      m.bindPopup(popupHtml(t), { maxWidth: 270 });
      refocusOnClose(m);
      m.addTo(map);
      markers.push(m);
    });

    var total = filtered.length;
    var missing = total - markers.length;
    el.mapCount.textContent = missing ? markers.length + ' de ' + total + ' en el mapa' : plural(total);

    if (missing && markers.length) {
      el.mapNote.textContent = missing === 1
        ? '1 taller sin ubicación en el mapa. Búscalo en la lista.'
        : missing + ' talleres sin ubicación en el mapa. Búscalos en la lista.';
      el.mapNote.hidden = false;
    } else {
      el.mapNote.hidden = true;
    }
    setMapMsg(markers.length ? '' : 'Ningún taller de tu búsqueda tiene ubicación en el mapa.');

    map.invalidateSize({ animate: false });
    if (fit) fitMap();
  }

  // Encuadre: todos los pines filtrados y, si hay ubicación, también el usuario.
  // Solo se centra en el usuario cuando no hay ningún pin que mostrar.
  function fitMap() {
    if (!map) return;
    var L = window.L;
    var pts = markers.map(function (m) { return m.getLatLng(); });
    if (pts.length) {
      if (user) {
        // Con ubicación: encuadra al usuario y los 5 talleres más cercanos
        var here = L.latLng(user.lat, user.lng);
        pts.sort(function (a, b) { return here.distanceTo(a) - here.distanceTo(b); });
        pts = pts.slice(0, 5);
        pts.push(here);
      }
      map.fitBounds(L.latLngBounds(pts).pad(0.1), { maxZoom: 15, animate: false });
    } else if (user) {
      map.setView([user.lat, user.lng], 12, { animate: false });
    }
  }

  function placeUserMarker() {
    if (!map || !user) return;
    var L = window.L;
    if (userMarker) map.removeLayer(userMarker);
    userMarker = L.marker([user.lat, user.lng], { icon: userIcon, zIndexOffset: 1000, title: 'Tu ubicación', alt: 'Tu ubicación' });
    userMarker.bindPopup('<span class="pop-user">Tu ubicación</span>');
    refocusOnClose(userMarker);
    userMarker.addTo(map);
  }

  function startMap() {
    if (!map) setMapMsg('Cargando mapa…');
    if (startPending) return;            // ya hay un aviso en la cola de Leaflet
    startPending = true;
    loadLeaflet(function () {
      startPending = false;
      if (!isMapOpen()) return;
      initMap();
      map.invalidateSize({ animate: false });
      placeUserMarker();
      updateMarkers(true);
    }, function () {
      startPending = false;
      setMapMsg('No se pudo cargar el mapa. Revisa tu conexión e inténtalo de nuevo.', true);
    });
  }

  // Mientras el mapa está abierto, el resto de la página queda inactivo: los
  // hermanos del modal y los de cada uno de sus ancestros hasta <body> (así
  // funciona también incrustado en otra página). Solo se restauran los nodos
  // que cambiamos aquí. Sin soporte de "inert" se usa aria-hidden.
  function setInert(on) {
    if (!on) {
      inerted.forEach(function (o) {
        if (o.inert) o.node.removeAttribute('inert');
        else if (o.prev == null) o.node.removeAttribute('aria-hidden');
        else o.node.setAttribute('aria-hidden', o.prev);
      });
      inerted = [];
      return;
    }
    var node = el.modal;
    while (node && node !== document.body && node.parentNode && node.parentNode.children) {
      var parent = node.parentNode;
      for (var i = 0; i < parent.children.length; i++) {
        var sib = parent.children[i];
        if (sib === node || /^(SCRIPT|STYLE|LINK)$/.test(sib.tagName)) continue;
        if (inertOk) {
          if (sib.hasAttribute('inert')) continue;      // ya lo estaba: no es nuestro
          sib.setAttribute('inert', '');
          inerted.push({ node: sib, inert: true });
        } else {
          inerted.push({ node: sib, inert: false, prev: sib.getAttribute('aria-hidden') });
          sib.setAttribute('aria-hidden', 'true');
        }
      }
      node = parent;
    }
  }

  function isMapOpen() { return el.modal.classList.contains('open'); }

  // Estado del historial como objeto (el de la página anfitriona, si tiene)
  function stateCopy() {
    var out = {}, st = null, k;
    try { st = window.history.state; } catch (e) { /* sin historial */ }
    if (st && typeof st === 'object') {
      for (k in st) { if (Object.prototype.hasOwnProperty.call(st, k)) out[k] = st[k]; }
    }
    return out;
  }

  function hasMapState() {
    return !!stateCopy().tfMap;
  }

  // Quita solo nuestra marca de la entrada actual del historial; las demás
  // claves del estado y la URL quedan como estaban.
  function clearMapState() {
    var st = stateCopy(), k, any = false;
    delete st.tfMap;
    for (k in st) { any = true; }
    try { window.history.replaceState(any ? st : null, '', window.location.href); } catch (e) { /* sin historial */ }
  }

  function openMap() {
    if (isMapOpen()) return;
    if (backPending) { openQueued = true; return; }   // se abre en cuanto termine el cierre anterior
    if (!loaded) {                       // sin datos no hay nada que mostrar en el mapa
      if (failed) focusRetry(); else pendingMap = true;
      return;
    }
    lastFocus = document.activeElement;
    el.modal.classList.add('open');
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    setInert(true);
    el.mapClose.focus();

    // El botón "atrás" del teléfono cierra el mapa en lugar de salir de la página.
    // Siempre se crea una entrada nueva con la URL actual (filtros incluidos) y
    // se conserva el estado que ya tuviera la página.
    try {
      var st = stateCopy();
      st.tfMap = true;
      window.history.pushState(st, '', window.location.href);
    } catch (e) { /* sin historial */ }
    startMap();
  }

  function hideMap() {
    if (!isMapOpen()) return;
    if (map) map.closePopup();
    el.modal.classList.remove('open');
    document.documentElement.style.overflow = prevOverflow;
    setInert(false);                       // antes de devolver el foco
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  // Termina la espera de nuestro history.back() y atiende una apertura en cola
  function backDone() {
    clearTimeout(backTimer);
    backTimer = null;
    backPending = false;
    if (openQueued) { openQueued = false; openMap(); }
  }

  // Cierre desde el botón, Escape o el fondo. El mapa se oculta en el acto, de
  // modo que un doble clic o dos Escape seguidos no retroceden dos veces; después
  // se retira la entrada que se creó al abrirlo.
  function closeMap() {
    if (!isMapOpen()) return;
    hideMap();
    if (hasMapState()) {
      backPending = true;
      clearTimeout(backTimer);
      backTimer = setTimeout(backDone, 1000);   // por si no llega popstate
      window.history.back();
    }
  }

  function onPopState() {
    if (backPending) { backDone(); return; }            // es nuestro propio history.back()
    if (isMapOpen()) { hideMap(); return; }             // botón "atrás" con el mapa abierto
    if (hasMapState()) clearMapState();                 // "adelante" hacia el mapa: no se reabre
  }

  function trapTab(e) {
    var nodes = [].slice.call(el.modal.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])'))
      .filter(function (n) { return n.getClientRects().length > 0; });
    if (!nodes.length) { e.preventDefault(); return; }
    var first = nodes[0], last = nodes[nodes.length - 1], cur = document.activeElement;
    if (!el.modal.contains(cur)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  }

  /* ---------- Eventos ---------- */
  el.search.addEventListener('input', render);
  el.prov.addEventListener('change', render);
  el.serv.addEventListener('change', render);
  el.searchClear.addEventListener('click', function () {
    el.search.value = '';
    render();
    el.search.focus();
  });
  el.clear.addEventListener('click', function () { clearFilters(false); });
  el.unsort.addEventListener('click', unsort);
  el.locBtn.addEventListener('click', locate);
  el.mapBtn.addEventListener('click', openMap);
  ['pointerenter', 'touchstart', 'focus'].forEach(function (type) {
    el.mapBtn.addEventListener(type, preconnect, { passive: true });
  });
  el.mapClose.addEventListener('click', function (e) {
    if (e.detail >= 1) closedAt = Date.now();       // solo si fue con el ratón o el dedo
    closeMap();
  });
  // El fondo cierra el mapa solo si el clic empezó y terminó sobre el fondo
  el.modal.addEventListener('mousedown', function (e) { downOnBackdrop = e.target === el.modal; });
  el.modal.addEventListener('click', function (e) {
    var ok = e.target === el.modal && downOnBackdrop;
    downOnBackdrop = false;
    if (ok) { closedAt = Date.now(); closeMap(); }
  });
  // El segundo clic de un doble clic al cerrar no debe activar lo que quedó
  // debajo. Solo clics de ratón dentro de la aplicación; nunca el teclado ni
  // los controles de la página anfitriona.
  ['mousedown', 'click'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (closedAt && Date.now() - closedAt < 400 && !isMapOpen() &&
          e.detail >= 1 && e.target && e.target.nodeType === 1 && root.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  });
  window.addEventListener('popstate', onPopState);

  // Botones que se crean con el listado (sin resultados, error) y en el mapa
  root.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-tf]') : null;
    if (!b) return;
    var what = b.getAttribute('data-tf');
    if (what === 'borrar') clearFilters(false);
    else if (what === 'solo-texto') clearFilters(true);
    else if (what === 'reintentar') load();
    else if (what === 'reintentar-mapa') { startMap(); el.mapClose.focus(); }
  });

  // En fase de captura: Escape cierra primero la ventana del pin y después el mapa
  document.addEventListener('keydown', function (e) {
    if (!isMapOpen()) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      e.stopPropagation();
      if (map && popupOpen) map.closePopup();
      else closeMap();
    } else if (e.key === 'Tab') {
      trapTab(e);
    }
  }, true);

  /* ---------- Carga de datos ---------- */
  function countBy(fn) {
    return function (v) { return talleres.filter(function (t) { return fn(t, v); }).length; };
  }

  function load() {
    var src = root.getAttribute('data-src') || 'data/talleres.json';
    loaded = false;
    failed = false;
    el.list.innerHTML = skeletonHtml();
    fetch(src)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (raw) {
        var bad = new Error('formato');
        bad.tfFormat = true;
        if (!Array.isArray(raw)) throw bad;
        talleres = prepare(raw);
        if (!talleres.length) throw bad;       // ni un registro utilizable
        provinces = unique(talleres.map(function (t) { return t.province; }));
        fillSelect(el.prov, provinces, countBy(function (t, v) { return t.province === v; }));
        fillSelect(el.serv, unique([].concat.apply([], talleres.map(function (t) { return t.services; }))),
          countBy(function (t, v) { return t.services.indexOf(v) >= 0; }));
        readUrl();
        loaded = true;
        if (pendingPos) {
          var c = pendingPos;
          pendingPos = null;
          applyLocation(c.latitude, c.longitude);
        } else {
          render();
        }
        if (pendingMap) { pendingMap = false; openMap(); }
      })
      .catch(function (err) {
        loaded = false;
        failed = true;
        pendingMap = false;
        // Si se pidió la ubicación antes de tiempo, el botón vuelve a su estado normal
        if (pendingPos || !locating) setLocBtn('Usar mi ubicación', false);
        pendingPos = null;
        setStatus('');
        el.resHead.textContent = '';
        el.clear.hidden = true;
        el.unsort.hidden = true;
        el.list.innerHTML = errorHtml(!!(err && err.tfFormat));
      });
  }

  // Una marca del mapa que quedó de una visita anterior (recarga) no sirve
  if (hasMapState()) clearMapState();

  load();
})();
