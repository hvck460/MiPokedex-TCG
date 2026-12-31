# Cambios

## 2.11
- Checklist: filtro Todos / Sin tick / Con tick (combinable con el resto de filtros), también en binders.
- Vista normal: ☑ azul en las casillas con tick que aún no tienes.
- Móvil: se puede ver la última hoja (el botón siguiente contaba de 2 en 2 también en móvil).
- Buscar: precio más barato bajo cada carta en vez de la expansión.

## 2.10.5
- Alola, Galar y Hisui vuelven al orden de su Pokédex regional (como en 2.10.3). Solo Paldea va por número nacional, con sus formas ancladas según la Pokédex de Paldea.

## 2.10.4
- Bloques regionales: Pokémon nuevos por número nacional (sin saltos) y formas regionales insertadas según su posición en la Pokédex regional.

## 2.10.3
- Pokédex en orden de binder: gens 1-6 y después bloques Alola / Galar / Hisui / Paldea con los Pokémon nuevos de la región y sus formas regionales mezclados en el orden de la Pokédex regional.

## 2.10.2
- Pokédex como binder real: «Todo» = nacional (formas originales) + bloques Alola, Galar, Hisui y Paldea con las formas regionales en el orden de su Pokédex regional. Pestañas Nacional / Alola / Galar / Hisui / Paldea para ver un solo bloque.

## 2.10.1
- Las secciones Alola / Galar / Hisui / Paldea llevan la Pokédex regional completa (con las formas regionales en su sitio), no solo las formas.

## 2.10
- Pokédex por secciones: Nacional (sin formas regionales) y Alola / Galar / Hisui / Paldea con el orden de su Pokédex regional. Se quita el filtro «Todas las formas».

## 2.9
- La checklist ☑ muestra el sprite del Pokémon (PokeAPI) además del número y el nombre.

## 2.8
- La checklist (☑) es una lista aparte: tocar una casilla solo la marca con ✓, sin tocar las cartas que tienes ni abrir el detalle. El contador de arriba cuenta las marcadas.

## 2.7
- Botón ☑ que cambia las cartas por una checklist (número y nombre, ✓ verde si lo tienes) con las mismas hojas; sustituye a la vista «Checklist» de la 2.6.
- En el móvil la barra de búsqueda ocupa su propia fila.

## 2.6
- Vista «Checklist» en Pokédex y Megas (compacta, verde = la tienes, filtros Todos / Me faltan / Los tengo).
- PC: la hoja 1 va sola y después de dos en dos.

## 2.5.1
- El botón «Actualizar» ya no se queda parado cuando hay imágenes cargando (se paran y, si hace falta, se reinstala la app).

## 2.5
- PC (≥ 900 px): dos hojas a la vez en la Pokédex y los binders, con el mismo tamaño de carta; flechas del teclado para pasar de hoja.
- Arreglo: el sw.js de 2.4.1 estaba vacío y por eso no se podía actualizar.

## 2.4.1
- Catálogo: las cartas de especie Delta (Rayquaza, etc.) venían con el número 384.1 y creaban una casilla duplicada. Corregido.

## 2.4
- Hoja de 20 (5×4) en binders y listas, también en «compartir como imagen».
- La pestaña Buscar usa los filtros completos (rareza, ilustrador, Pokémon, expansión…).
- Selector con buscador para Pokémon, ilustrador y valor del binder al crearlo.

## 2.3
- Worker 2.3: el índice de precios ya no se guarda en KV (lo guarda la app en el móvil) y /diag no escribe. Solo escribe la lista de grupos si cambia y la sincronización.
- La app detecta un Worker antiguo y no le pide índices ni grupos (los antiguos escribían cientos de claves en KV).

## 2.2.2
- El filtro «Solo full art» aparece entre los filtros activos de binders y listas, con ✕ para quitarlo (antes se quedaba activo sin avisar).

## 2.2.1
- Las subsecciones de una expansión (Galerías, Shiny Vault, Classic Collection, Unown Collection) se unen a su expansión en binders, filtros y estadísticas.

## 2.2
- Catálogo: formas regionales inválidas corregidas (Alolan Ninetales/Dugtrio, Rowlet & Alolan Exeggutor) y lista de formas regionales válidas en el script. Stamps y Shiny normales ya no son full art.
- Generación: las formas regionales cuentan en la suya (Alola 7, Galar/Hisui 8, Paldea 9); las Megas en la 6 (las de Leyendas Z-A, en la 9).
- Binders y Pokédex a color por defecto (ajuste para gris). Carta mostrada mientras no la tienes: SIR > IR = CHR = promo full art > UR > SR > EX/V full art. Misma regla en la previsualización de binders.
- «Esto está mal» en cada carta, Salud del catálogo, estado de conexiones, vistas guardadas, «Ir a…», recordar hoja, modo rápido, imágenes sin conexión, hoja como imagen, elegidas más baratas.
- Sincronización: se sube como mucho cada 90 s (menos escrituras en KV).

## 2.1 (ajuste)
- Worker: muchas menos escrituras a KV (los precios ya no se guardan en KV y el índice no se reconstruye solo más de una vez cada 20 h).

## 2.1
- Mismo arte en varios idiomas = una sola carta (grupos.js): internacional, japonés y chino salen una vez en listas, búsqueda y binders; en el detalle eliges el idioma (cada versión conserva su id, tus marcas no cambian). Insignia INT · JP · TW · CN.
- Filtros rehechos: idioma, colección, marcas, versión, tipo y precio con chips; filtros activos visibles con ✕.
- Binders por Pokémon, tipo o ilustrador con idioma opcional («cualquier idioma» agrupa por arte).
- Lista de binders nueva: previsualización de cartas, etiquetas y progreso.
- Catálogo: duplicados fusionados (Arceus AR1–AR9), 3 Pokédex erróneos corregidos, ~150 cartas más con su número (nombres chinos con dueño o forma, sets tailandeses e indonesios).
- tools/build-catalog.mjs incorpora esas correcciones.

## 2.0.1
- Imágenes de sets asiáticos: primero la de TCGplayer (por id de producto) y luego las de TCGdex, que a veces mostraban otra carta.

## 2.0
- Worker propio (`tools/worker.js`, Cloudflare): precios de TCGplayer vía tcgcsv.com (incluye «Pokémon Japan»), cambio USD→EUR, imágenes de reserva y diagnóstico. Necesita un espacio KV enlazado con el nombre `KV`.
- Nuevo `api.js` y sección «Worker» en Ajustes: guardar y probar (diagnóstico por fuente) y preparar precios.
- Precio más barato entre Cardmarket, TCGplayer y CardTrader en listas, ordenación, filtro de precio, totales, wishlist, estadísticas y CSV; el detalle indica la tienda.
- Si una imagen no carga, se prueba por el Worker.
- Sincronización entre dispositivos con un código secreto (como BacklogMGR), a través del Worker: se sube sola unos segundos después de cada cambio y se baja al abrir la app. Copia anterior recuperable.
- Sin Worker configurado, la app funciona como antes.

## 1.8
- Diseño renovado: cabecera compacta con progreso, menú inferior con iconos, tarjetas y botones nuevos, tema claro/oscuro más cuidado.
- Filtros en un panel a pantalla completa (con «Quitar filtros» y «Ver resultados»); rarezas y expansiones como etiquetas; se conserva el scroll al marcar.
- Binders: ‹ nombre, vista, Filtros y ⋯ en una sola línea; las herramientas (ordenar, añadir hoja, borrar…) van en un menú; la hoja de 9 o 12 ocupa toda la altura libre.
- Una sola carta elegida por hueco: antes había una aparte para el modo full art; ya se unifican (las existentes se migran).
## 1.7.3
- Buscar expansiones japonesas y chinas por su nombre en otros idiomas (inglés, indonesio…): «terastal», «scarlet», «dark order»…
- tools/set-aliases.json: nombres en inglés de expansiones japonesas añadidos a mano (se pueden ampliar).

## 1.7.2
- Cada hueco: carta elegida (si cumple los filtros) → la más rara que tengas → una sugerida. Con el filtro de full art ya no se ven apagadas.
- Mantener pulsado marca/desmarca como obtenida (con «Deshacer»).
- Idioma japonés/chino: el hueco enseña la versión en ese idioma cuando existe.
- Orden por defecto de más rara a más común. Hojas de 9/12 ajustadas a la altura de la pantalla; imágenes con reintento.

## 1.7.1
- Buscador de texto al elegir carta y en los binders; nuevos filtros (tipo, año, mis marcas) y más ordenaciones.
- Expansiones por región (internacional, japonés, chino) y selección múltiple con OR, también en la Pokédex.
- Binders en móvil: cabecera compacta (buscar/filtrar plegado), paginador fijo abajo, swipe solo horizontal claro y desactivado al reordenar.

## 1.7
- Hojas de 9 o 12 huecos en Pokédex, Megas y binders; reordenar y añadir hojas en los binders a mano.
- Cantidad, estado, idioma, notas, favoritas, wishlist con aviso y lista para cambios.
- Pestañas Buscar y Stats; temas y color; CSV, alta por código y copias internas.

## 1.6
- Precios de CardTrader (con token propio) y Worker opcional en tools/cardtrader-worker.js.

## 1.5
- Catálogo en chino tradicional y simplificado; filtro por expansión en Pokédex y Megas; idioma en los binders por expansión.

## 1.4
- Cartas sin número de Pokédex identificadas por nombre; rarezas con selección múltiple; asignadas en color y ✓ en las que tienes; precio bajo cada tienda.

## 1.3
- Ficha en cuadrícula de 3 con precio y detalle al tocar.
- Más filtros en la ficha y en la Pokédex.
- Full art: V/VMAX/GX japonesas, promos de ETB y First Partner, y ajuste para las «ex».
- Cardmarket abre la búsqueda en lugar del enlace directo.

## 1.2
- Móvil: cartas más grandes, ficha a pantalla completa, filtros plegables y cabecera que se esconde al deslizar.

## 1.1
- Filtro Full art (con corrección manual), filtros por rareza, época, estado e idioma.
- Segunda fuente de imágenes y opción de ocultar cartas sin imagen.

## 1.0
- Primera versión: Pokédex con formas regionales, binder de megas, binders propios, precios, filtro de idioma y copias.
