# Talleres Autorizados — Seguros FEDPA

Localizador de talleres autorizados. Es un sitio estático: no tiene backend,
no usa base de datos y no incluye rastreo ni cookies. Basta con copiar los
archivos a cualquier servidor web.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | La página (encabezado, buscador, tarjetas, mapa, pie) |
| `css/styles.css` | Estilos |
| `js/app.js` | Lógica: búsqueda, filtros, ubicación y mapa |
| `data/talleres.json` | **El listado de talleres.** Es lo único que se edita para actualizar datos |
| `assets/logo-fedpa.webp` | Logo (sustituir por el archivo oficial si se desea) |

## Publicar

Copie la carpeta completa, tal cual, a la raíz o a una subcarpeta del
servidor web. No requiere compilación ni instalación.

El sitio debe abrirse por `http://` o `https://`. Si se abre `index.html`
con doble clic desde el disco, el navegador bloquea la lectura de
`talleres.json` y el listado no carga. Para probar en una computadora:

```
python -m http.server 8000
```

y abrir `http://localhost:8000`.

## Actualizar el listado

Edite `data/talleres.json`. Cada taller es un objeto:

```json
{
  "name": "Taller Ejemplo, S.A.",
  "province": "Panamá",
  "services": ["Chapistería", "Pintura"],
  "address": "Calle 1, Ciudad",
  "phones": ["222-0000", "6000-0000 (noche)"],
  "whatsapp": "6000-0000",
  "emails": ["contacto@ejemplo.com"],
  "lat": 9.0,
  "lng": -79.5
}
```

- `phones`: números locales, sin `+507`. El primero es el que marca el botón
  "Llamar"; todos se muestran en la tarjeta. Una nota entre paréntesis
  (por ejemplo `(noche)`) se muestra pero no se marca.
- `whatsapp`: `null` si no tiene. El botón solo aparece cuando hay un número.
- `emails`: lista; puede estar vacía (`[]`). El botón "Email" solo aparece
  cuando hay al menos uno.
- `lat` / `lng`: `null` si aún no se conocen. El taller aparece en el
  listado pero no en el mapa, y "Cómo llegar" busca por nombre y dirección.
- Los filtros de provincia y de servicio se generan solos a partir de los
  datos: una provincia nueva aparece en el menú sin tocar código.

## Incrustar en otra página

Si se prefiere insertar el localizador dentro de una página existente en
lugar de usar `index.html`:

1. Cargar `css/styles.css` y `js/app.js` en esa página.
2. Copiar el bloque `<main id="tf" …> … </main>` de `index.html`.
3. Ajustar el atributo `data-src` de ese bloque a la ruta de `talleres.json`.

Todos los estilos de la aplicación están limitados a `#tf`, por lo que no
afectan al resto de la página.

## Servicios externos

- Mapa: [Leaflet](https://leafletjs.com) 1.9.4 (desde unpkg, con verificación
  de integridad) y teselas de OpenStreetMap. Se cargan solo al abrir el mapa.
- "Cómo llegar" abre Google Maps en una pestaña nueva.
- La ubicación del usuario se solicita únicamente al pulsar
  "Usar mi ubicación" y no sale del navegador.

## Pendientes por confirmar con FEDPA

Los datos provienen del PDF "Listado de Talleres Autorizados" (2024).

1. **Taller Nocho**: no tiene teléfono ni correo en el PDF. Confirmar ambos
   y si la dirección es "San Vicente #1".
2. **Auto Partes y Carrocería**: el PDF solo dice "Vía Interamericana";
   falta la ciudad.
3. **Taller Pol** está en Changuinola (Bocas del Toro) pero el PDF lo
   lista en Chiriquí. Se dejó como en el PDF.
4. **WhatsApp** de Autocasti, Casticar y D'Molina: vienen del sitio
   anterior, no del PDF. Confirmar que siguen vigentes.
5. **"Quality Best Deasing"**: su correo dice "design". Confirmar el nombre.
6. **Taller K.P.**: confirmar el correo `tallerqps@yahoo.com`.
7. **Sin coordenadas** (no aparecen en el mapa): Taller Ducasa, Taller
   Guadalupe y Taller Nocho. Las demás coordenadas vienen del sitio
   anterior y conviene revisarlas.
8. Confirmar que el listado 2024 sigue siendo el vigente.
