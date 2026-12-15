# Vistas: alzado, planta y perfil

Herramienta web para practicar las vistas diédricas en el **sistema europeo** (3.º de ESO, Tecnología y Digitalización), con **corrección automática**.

- **De 3D a vistas:** el alumnado ve una pieza en 3D, la gira y dibuja el alzado, la planta y el perfil (izquierdo o derecho, según el ejercicio) en una hoja con rejilla.
- **De vistas a 3D:** el alumnado ve las tres vistas y construye una pieza que las tenga, o bien, en niveles superiores, **dibuja su perspectiva isométrica** en una hoja de puntos isométrica.
- **Práctica libre:** se construye una pieza y se ven sus vistas al momento, sin corrección.

Es un único archivo, `index.html`. Funciona sin conexión, sin servidor, sin cuentas y sin cookies. **Ningún dato sale del navegador.** El nombre del alumno o alumna solo se escribe en el PDF que se descarga.

Está en **12 idiomas**: español, catalán, euskera, gallego, inglés, francés, alemán, portugués, italiano, árabe, ruso y chino (ver el apartado 8).

Está pensada para portátiles con Chrome y ratón o touchpad, y también se puede usar en **móviles y tabletas** con el dedo (ver el apartado 9).

---

## 1. Cómo abrir la herramienta

- **En tu ordenador:** haz doble clic en `index.html`. Se abre en el navegador y funciona sin internet.
- **En internet:** publica `index.html` en GitHub Pages (ver el apartado 7) y comparte su dirección. Así funcionan también los enlaces a los ejercicios.

## 2. Crear un ejercicio

1. En la pantalla de inicio, pulsa **«Crear ejercicio»**.
2. Escribe el **título** y elige el **tipo** («De 3D a vistas» o «De vistas a 3D»). En «De 3D a vistas» puedes marcar **«Corregir también las aristas ocultas»**: el alumnado tendrá que dibujarlas con línea discontinua, y la vista previa las muestra.
   En «De 3D a vistas» eliges también el **giro de la pieza**:
   - **Limitado** (recomendado, opción por defecto): el alumnado puede dar la vuelta a la pieza, pero nunca verla justo de frente, de lado ni desde arriba (siempre ve tres caras a la vez). Así no puede copiar las vistas de la pantalla. Si arrastra hacia una de esas posiciones, la pieza se detiene en el límite y, si sigue arrastrando, salta al otro lado; la primera vez aparece un aviso que lo explica.
   - **Sin giro:** solo se ve la vista inicial (por ejemplo, para un examen).
   - **Libre:** se puede girar en cualquier dirección, incluso hasta ver las vistas directamente (útil los primeros días).

   Los enlaces creados antes de existir esta opción se abren con giro limitado.
   En «De vistas a 3D» puedes marcar **«Mostrar las aristas ocultas en las vistas»**: las vistas que ve el alumnado incluyen las aristas ocultas en discontinua, lo que da más información sobre la pieza (adecuado para niveles superiores). Si el alumnado construye la pieza, su pieza tiene que coincidir también en las aristas ocultas. Los enlaces creados antes de existir esta opción se abren sin aristas ocultas en las vistas.

   En «De vistas a 3D» eliges también **cómo responde el alumnado**:
   - **Construyendo la pieza** (opción por defecto) con cubos y cuñas en el editor 3D.
   - **Dibujando la perspectiva isométrica** en una hoja de puntos isométrica. En este caso puedes marcar también «Corregir también las aristas ocultas» y eliges el **punto de vista de la perspectiva**: **desde delante y la izquierda** o **desde delante y la derecha**, con independencia del perfil que se pide. Si desde ese punto de vista alguna rampa se ve **de canto** (como una línea), aparece un aviso que recomienda el otro lado. La vista previa muestra la perspectiva que se espera.

   Como la perspectiva se corrige con **tu** pieza, la herramienta avisa si las vistas también corresponden a **otra pieza con una perspectiva distinta**, y dibuja las dos perspectivas una al lado de la otra, con sus aristas ocultas y, en naranja, las aristas que tiene una pieza y la otra no; una frase dice qué cambia (un bloque más, uno menos o uno de otra forma): quien dibuje esa otra pieza tendría la respuesta por errónea sin haberse equivocado. Mostrar las aristas ocultas en las vistas evita muchos de estos casos. Pasa sobre todo cuando la perspectiva muestra una cara que ninguna vista enseña (por ejemplo, perspectiva desde la derecha con el perfil izquierdo); si desde el otro punto de vista no ocurre, el aviso lo dice. No se proponen piezas en las que un bloque se convierte en una rampa vista de canto, porque en las vistas sería un cuadrado normal y nadie la imaginaría. La comprobación busca piezas que se diferencian de la tuya en un solo bloque, así que la ausencia de aviso no garantiza que no haya otras.

   Los enlaces creados antes de existir esta opción se abren como «Construyendo la pieza».
   Elige también el **perfil que se pide**: el **izquierdo** (opción por defecto, se coloca a la derecha del alzado) o el **derecho** (se coloca a la izquierda del alzado). Vale para los dos tipos de ejercicio. La vista 3D inicial mira la pieza desde delante y desde el lado del perfil elegido, y en «De 3D a vistas» el alumnado ve una etiqueta con el perfil que tiene que dibujar. Los enlaces y archivos creados antes de existir esta opción se abren con el perfil izquierdo.
3. Ajusta el **tamaño de la rejilla** (de 1 a 6 en anchura, profundidad y altura).
4. Construye la pieza en el editor 3D:
   - **Clic izquierdo:** añade un cubo o una cuña junto a la cara señalada (o sobre el suelo). Una vista previa translúcida muestra dónde irá: en azul si se puede colocar, en rojo si no. Para poner una pieza en el aire (por ejemplo, el dintel de un arco), hay que señalar la cara de la pieza de al lado; si se pulsa en el vacío, un aviso lo recuerda.
   - **Clic derecho** sobre una pieza: la borra. También se puede activar el botón **«Borrar»** y hacer clic (o tocar) en la pieza; al elegir «Cubo» o «Cuña» se vuelve a añadir.
   - **Arrastrar:** girar la vista. **Rueda:** zoom. **Arrastrar con el botón derecho:** desplazar.
   - **Cuña:** elige hacia dónde sube la rampa con las flechas, o pulsa **R** para girarla.
   - **Ctrl+Z / Ctrl+Y:** deshacer y rehacer. **«Vaciar»:** empezar de nuevo.
   - No hay botones de vista de frente, arriba o izquierda: en «De 3D a vistas» darían la solución. Tras girar la vista, **«Vista inicial»** la devuelve a la posición de partida.
   - La flecha **«ALZADO»** del suelo indica desde dónde se mira el alzado. Va pegada a la pieza, así que siempre señala el alzado verdadero. Cuando la vista se aleja de la posición inicial, la flecha se pone **gris**; al pasar el ratón se vuelve azul y, al pulsarla, la pieza vuelve a la vista inicial, igual que con el botón.
5. A la derecha verás la **vista previa de las vistas** calculadas. En los ejercicios de perspectiva isométrica hay dos pestañas, **«Vistas»** y **«Perspectiva»**; esta última lleva ⚠ si hay algún aviso.
6. Antes de publicar, la herramienta comprueba que hay título y que la pieza es de una sola parte (todas sus piezas se tocan por una cara).
7. Los avisos y los botones **«Probar como alumno»**, **«Descargar ejercicio»** y **«Copiar enlace»** están en una barra fija al pie de la columna derecha, siempre a la vista. Pulsa **«Probar como alumno»** para hacer el ejercicio tú mismo. Con «Volver al editor» regresas sin perder nada.

Reglas del editor: no se puede poner nada encima de una cuña, ni una cuña debajo de otra pieza, y solo se coloca junto a caras cuadradas completas (no junto a triángulos ni rampas).

## 3. Compartir un ejercicio

- **«Copiar enlace»:** el ejercicio entero va dentro del enlace, después de `#e=`. No se guarda en ningún servidor. Pega el enlace en el aula virtual o envíalo a tu alumnado.
- **«Descargar ejercicio»:** guarda un archivo `.json`. Se abre con **«Abrir ejercicio» → «Desde un archivo»**.
- **«Abrir ejercicio»:** también admite pegar un enlace.

Importante:

- Si abriste la herramienta con doble clic (desde un archivo), el enlace apunta a tu disco y **solo funciona en tu ordenador**. Para compartir enlaces, publica la herramienta en internet (apartado 7) y crea los ejercicios desde allí, o comparte el archivo `.json`.
- En los ejercicios **de vistas a 3D**, la pieza va **disimulada** en el enlace para que no se lea a simple vista. **No es una protección real:** alguien con conocimientos podría descifrarla.
- Si un enlace o un archivo está incompleto o dañado, la herramienta lo detecta y muestra un aviso en lugar de abrirlo.

## 4. Cómo se corrige

El alumnado puede pulsar **«Corregir»** tantas veces como quiera. La herramienta cuenta las correcciones y las anota en el PDF.

### De 3D a vistas

Lo que ve el alumnado:

- La pieza en 3D, dentro de una **caja gris claro** de su mismo tamaño, con la cuadrícula en el suelo y en las paredes del fondo. Sirve para contar cuántos cuadros mide en cada dirección. Al abrir el ejercicio, la pieza **gira un poco sola** y un aviso indica que se puede arrastrar para girarla (salvo en los ejercicios «sin giro»). Con el giro limitado, no se puede ver la pieza justo de frente, de lado ni desde arriba. En cuanto se gira o se acerca, la flecha «ALZADO» se pone gris y aparece el botón **«Vista inicial»**. Pulsando el botón o la propia flecha, la pieza vuelve girando a la posición de partida, con la flecha «ALZADO» delante y otra vez en naranja. Las vistas que se piden son siempre las de esa posición, aunque el alumno gire la pieza.
- Una hoja de puntos con dos tipos de línea: **continua** y **discontinua**. Se cambia con los botones o con la tecla **D**. Trazar encima de una línea con el otro tipo la cambia. Una línea se borra con **clic derecho** sobre ella, o activando el botón **«Borrar»** y haciendo clic (o tocando) en ella.
- **Líneas de referencia** (se pueden quitar): cada grupo de líneas dibujado prolonga sus bordes por toda la hoja y sombrea un cuadro de margen alrededor. Así se ve cómo deben alinearse las vistas y cuánto deben separarse, sin decir cuál va en cada sitio.

Cómo se corrige:

1. La herramienta separa el dibujo en **bloques** (grupos de líneas que se tocan) y averigua cuál es el alzado, cuál la planta y cuál el perfil, comparando cada bloque con las vistas correctas. Da igual dónde esté dibujada cada vista en la hoja.
2. En cada vista marca:
   - las líneas que **sobran**, en **rojo, más gruesas y con una ✕**. Se marcan siempre al corregir.
   - las líneas con el **tipo equivocado** (continua donde va discontinua, o al revés), en **rojo y con un ○**.
   - las líneas que **faltan**, con una **franja naranja** y el tipo de línea que falta (continua o discontinua) en el centro. Solo se ven al activar **«Mostrar lo que falta»**.
3. Comprueba la **colocación** del sistema europeo:
   - la **planta, debajo del alzado** y alineada con él (mismos bordes izquierdo y derecho);
   - el **perfil izquierdo, a la derecha del alzado**, o el **perfil derecho, a su izquierda**, y a su misma altura;
   - al menos **un cuadro de separación** entre vistas (la distancia exacta es libre).
4. Da mensajes concretos para los errores típicos:
   - vistas puestas **en fila** («La planta va debajo del alzado, no a su derecha»);
   - el **otro perfil** dibujado en lugar del que se pide (el derecho en vez del izquierdo, o al revés);
   - **planta girada o volteada**;
   - vistas desalineadas, encima, a la izquierda o pegadas.
5. Arriba aparece un resumen: **Alzado, Planta, Perfil (izquierdo o derecho) y Colocación**, cada uno con ✔ (verde) o ✘ (rojo, con borde discontinuo). Las marcas nunca dependen solo del color.

**Aristas ocultas:** depende de la opción elegida al crear el ejercicio.

- **Sin marcar** (por defecto): no se exigen. Una línea sobre una arista oculta, sea continua o discontinua, no cuenta como error (y se le indica al alumno).
- **Marcada:** se exigen, en línea discontinua. Si faltan, o se dibujan con línea continua, es un error.

En los dos casos, las aristas visibles deben ir en línea continua, y una línea discontinua donde no hay ninguna arista cuenta como línea que sobra.

En la **práctica libre**, «Dibujar sus vistas» corrige las aristas ocultas si está activado «Mostrar aristas ocultas».

### De vistas a 3D

Al pulsar «Corregir» se calculan las vistas de la pieza que ha construido el alumno y se comparan con las pedidas (también las aristas ocultas, si el ejercicio las muestra en las vistas). **No se compara con la pieza del profesor:** unas mismas vistas pueden corresponder a piezas distintas, y cualquier pieza con esas vistas es correcta. La pieza puede estar en cualquier lugar de la rejilla.

Para cada vista se muestra la vista pedida y, al lado, la vista de la pieza del alumno superpuesta, con lo que sobra y lo que falta marcado igual que en el otro ejercicio.

### De vistas a 3D dibujando la perspectiva isométrica

El alumnado dibuja en una hoja de puntos isométrica. Las líneas de la rejilla siguen las tres direcciones del papel, y una leyenda («Direcciones») indica cuál es cada una. La línea que se está trazando toma el color de su dirección: **roja** en anchura, **verde** en profundidad, **azul** en altura y **morada** si es inclinada (las aristas de las rampas). No se pueden trazar líneas horizontales ni direcciones que no correspondan a ninguna arista posible; si se intenta, la línea sale gris y un aviso lo explica. Las líneas terminan en un punto de la rejilla o donde se cruzan con otra ya dibujada (puntos huecos).

Al pulsar «Corregir» el dibujo se compara con la perspectiva de **la pieza del profesor** vista desde el punto de vista elegido (aquí no vale cualquier pieza con esas vistas, porque la perspectiva es de una pieza concreta). El dibujo puede estar en cualquier lugar de la hoja. Se marca lo que sobra y lo que falta, y las líneas con el tipo equivocado (continua o discontinua), igual que en «De 3D a vistas». Las aristas ocultas solo cuentan si el profesor lo ha marcado; si no, son opcionales. Además:

- si el dibujo es correcto **visto desde el otro lado**, se avisa de que el punto de vista pedido es el otro;
- si el alumno dibuja las **uniones entre bloques** (líneas que no son aristas de la pieza, porque las caras son planas y continuas), se le explica que sobran.

En «Práctica libre», el botón **«Dibujar su perspectiva»** convierte la pieza construida en un ejercicio de este tipo, con el perfil del selector y la perspectiva desde ese mismo lado.

## 5. Entregar el trabajo en PDF

Después de corregir, el botón **«Descargar PDF»** crea un PDF A4 en el propio navegador. Antes pide el **nombre y el grupo**, que solo se escriben en el PDF y no se guardan en ningún sitio. El PDF incluye:

- el título del ejercicio, la fecha y la hora;
- una imagen de la pieza en 3D (en el ejercicio de perspectiva isométrica, en su lugar, las vistas pedidas);
- el dibujo del alumno con las marcas de corrección (o, en el ejercicio de vistas a 3D, las vistas de su pieza comparadas con las pedidas, o su perspectiva isométrica corregida);
- el resumen del resultado y el número de correcciones.

El archivo se llama `vistas_<titulo>_<nombre>.pdf`, sin espacios ni signos, y se puede subir al aula virtual. El prefijo va en el idioma de la interfaz (`views_…` en inglés, `виды_…` en ruso). En el alfabeto latino se quitan las tildes (`lucia_nunez`); los demás alfabetos se conservan (`виды_ступенька_иван_петров.pdf`, `三视图_台阶_李明.pdf`), porque Windows, macOS, Linux, ChromeOS, los móviles y las aulas virtuales habituales admiten esos nombres. Si falta el título o el nombre, se usa la palabra «ejercicio» o «alumno» en el idioma activo.

Si el alumno cambia el dibujo o la pieza después de corregir, tiene que volver a corregir antes de descargar el PDF.

## 6. Ejercicios de ejemplo

En la pantalla de inicio (y en «Abrir ejercicio») hay siete ejercicios de dificultad creciente; los dos últimos se responden dibujando la perspectiva isométrica:

| Nivel | Ejercicio | Tipo | Cuñas |
|---|---|---|---|
| 1 | Escalón | De 3D a vistas | No |
| 2 | Pieza en L con columna | De vistas a 3D | No |
| 3 | Rampa | De 3D a vistas | Sí |
| 4 | Caseta con tejado | De vistas a 3D | Sí |
| 5 | Soporte con hueco y rampas | De 3D a vistas | Sí |
| 6 | Escalera en esquina | De vistas a 3D, perspectiva isométrica desde la izquierda | No |
| 7 | Bloque con rampas | De vistas a 3D, perspectiva isométrica desde la derecha (perfil derecho, vistas con aristas ocultas) | Sí |

En **«Práctica libre»**, los botones «Dibujar sus vistas» y «Reconstruir desde sus vistas» convierten la pieza construida en un ejercicio al momento, con el perfil elegido en el selector **«Perfil»** (izquierdo o derecho). Sirve para practicar o para preparar ejemplos en clase. Si está activado «Mostrar aristas ocultas», los ejercicios que se crean así también las usan: se corrigen al dibujar y aparecen en las vistas al reconstruir.

## 7. Publicar en GitHub Pages

1. Crea una cuenta en [github.com](https://github.com) (si no la tienes) y un repositorio nuevo **público**, por ejemplo `vistas`.
2. En el repositorio, pulsa **«Add file» → «Upload files»** y sube el archivo `index.html`. Pulsa **«Commit changes»**.
3. Ve a **Settings → Pages**. En **«Build and deployment»**, elige **«Deploy from a branch»**, la rama **`main`** y la carpeta **`/ (root)`**. Pulsa **Save**.
4. Tras uno o dos minutos, la herramienta estará en `https://<tu-usuario>.github.io/vistas/`.
5. Abre esa dirección, crea los ejercicios desde allí y comparte los enlaces.

Para actualizar la herramienta, sube de nuevo `index.html`. Los enlaces a ejercicios ya creados siguen funcionando.

## 8. Idiomas

Arriba a la derecha (en la portada) o al final de la barra superior (en las demás pantallas) hay un **selector de idioma** con el nombre de cada idioma en su propia lengua y su bandera.

- **Idioma inicial:** el último elegido en ese navegador; si no se ha elegido ninguno, el del navegador si está entre los disponibles; si no, español.
- **Se recuerda** en el propio navegador (`localStorage`). Es solo el código del idioma, no sale del navegador y no es una cookie.
- **Al cambiar de idioma** la pantalla se vuelve a mostrar en el nuevo idioma. En «Crear ejercicio» y en «Práctica libre» no se pierde nada. Dentro de un ejercicio empezado, la herramienta avisa antes, porque el dibujo o la pieza se pierden.
- **Banderas:** son una ayuda visual; el nombre del idioma siempre va al lado. Se han elegido Reino Unido para el inglés, Portugal para el portugués, Marruecos para el árabe (la comunidad arabófona más numerosa en los centros españoles) y China para el chino (simplificado).
- **Árabe:** la interfaz se muestra de derecha a izquierda. La hoja de dibujo y las vistas no cambian: el sistema europeo es el mismo.
- **PDF:** en ruso, árabe y chino (y con nombres en otros alfabetos), los textos del PDF se dibujan como imagen con las fuentes del sistema, porque las fuentes básicas del PDF solo tienen el alfabeto latino. Se leen bien, pero no se pueden seleccionar ni copiar.
- **Terminología:** cada idioma usa los nombres habituales de las vistas en su sistema educativo (por ejemplo, *front view / top view / left side view*, *Vorderansicht / Draufsicht / Seitenansicht von links*, 主视图 / 俯视图 / 左视图). Conviene que un docente nativo revise las traducciones antes de usarlas en clase.
- Los títulos de los ejemplos se traducen. El título que escribe el profesor en un ejercicio no se traduce.

## 9. Uso en el móvil y en pantallas táctiles

La herramienta funciona en móviles y tabletas (con el navegador del sistema: Chrome, Safari…), tanto para el alumnado como para crear ejercicios.

**Cómo se ve:** en pantallas estrechas (menos de 900 px, como un móvil en vertical) los paneles se colocan uno debajo de otro y la página se desplaza hacia abajo. En los ejercicios de dibujar, arriba aparece la pieza en 3D (o las vistas pedidas) y debajo la hoja de dibujo, que ocupa todo el ancho. En pantallas muy estrechas, el selector de idioma muestra solo la bandera. Con el dedo, los botones son más grandes y los textos de ayuda cambian a las instrucciones táctiles.

**Editor 3D:**

- **Tocar:** añade un cubo o una cuña, como el clic izquierdo. Para poner una pieza en el aire, toca la cara de la pieza de al lado.
- **Botón «Borrar»:** con él activado, tocar una pieza la quita (en el móvil no hay clic derecho). Al elegir «Cubo» o «Cuña», o una dirección de la rampa, se vuelve a añadir.
- **Un dedo:** girar la vista. **Dos dedos:** pellizcar para acercar o alejar, y arrastrar para desplazar. Un gesto con dos dedos nunca añade ni borra piezas.
- La cuña se gira con los botones de flecha (no hace falta la tecla R). **Deshacer** y **rehacer** tienen sus botones.

**Hoja de dibujo:**

- **Tocar un punto:** empieza la línea; **tocar otro:** la termina y empieza la siguiente desde ahí. **Tocar otra vez el mismo punto** termina la cadena (en lugar de Esc o clic derecho).
- **Botón «Borrar»:** con él activado, tocar una línea la borra. No hace falta acertar justo encima: basta con tocar cerca. Al elegir «Continua» o «Discontinua» se vuelve a dibujar.
- Mientras se dibuja con el dedo sobre la hoja o se gira la pieza, la página no se desplaza: para moverla, arrastra fuera de la hoja o del 3D (por la barra de herramientas o los márgenes).

**Consejos:**

- En un móvil, el ejercicio se hace más cómodo **en horizontal** o en una **tableta**; en vertical, la hoja es pequeña y conviene acercar la vista.
- El PDF se descarga en el propio móvil (en la carpeta de descargas o en «Archivos») y se puede subir desde ahí al aula virtual.
- Para crear ejercicios es más cómodo un ordenador, aunque en el móvil se puede.

## 10. Limitaciones

- La disimulación de la pieza en los enlaces de «vistas a 3D» **no es una protección real**.
- En los ejercicios **de vistas a 3D**, las vistas pedidas muestran solo las aristas visibles, salvo que se marque «Mostrar las aristas ocultas en las vistas».
- En la perspectiva isométrica, unas mismas vistas pueden corresponder a varias piezas, pero se corrige con la pieza del profesor. El aviso de «Crear ejercicio» solo detecta las piezas que se diferencian en un bloque.
- Solo hay **cubos y cuñas a 45°** (cuatro orientaciones). La rejilla es como máximo de 6 × 6 × 6.
- En pantallas táctiles no hay atajos de teclado ni vista previa al pasar el ratón: la pieza o la línea aparece al tocar. En un móvil en vertical la hoja de dibujo es pequeña (ver el apartado 9).
- Probada en **Chrome**. Debería funcionar en otros navegadores actuales (Edge, Firefox, Safari).
- Los enlaces creados con la herramienta abierta **desde un archivo** solo funcionan en ese ordenador (ver el apartado 3).
- No se guarda nada entre sesiones (salvo el idioma elegido): si se recarga la página, se pierde el trabajo en curso (la herramienta avisa antes de salir de un ejercicio empezado).

---

## Para quien mantenga el código

Requisitos: Node.js 20 o posterior.

```bash
npm install      # instalar dependencias
npm run dev      # servidor de desarrollo con recarga automática
npm test         # pruebas (Vitest)
npm run test:e2e # pruebas en el navegador (Playwright; la primera vez: npx playwright install chromium)
npm run test:e2e:dist # los flujos completos (enlaces, archivos, PDF) sobre la versión compilada
npm run build    # comprobación de tipos y compilación a dist/index.html (un único archivo)
```

Estructura:

- `src/core/`: lógica pura sin DOM ni Three.js, con pruebas en `tests/`.
  - `shapes.ts`: catálogo de formas (sólidos convexos definidos por semiespacios). Para añadir una forma nueva basta con sus planos.
  - `piece.ts`: modelo de la pieza.
  - `views.ts`: cálculo de las vistas (aristas visibles por rayos y ocultas por proyección de las aristas 3D).
  - `segments.ts`: segmentos unitarios en la rejilla 2D.
  - `drawing.ts`: modelo de la hoja de dibujo (cuadrada o isométrica).
  - `lattice.ts`: las dos rejillas de la hoja (cuadrada e isométrica): puntos, direcciones válidas y cruces.
  - `iso/`: rejilla isométrica (`isoLattice.ts`) cálculo de la perspectiva con aristas visibles y ocultas (`isoView.ts`) y búsqueda de piezas con las mismas vistas y otra perspectiva (`ambiguity.ts`).
  - `editRules.ts`: reglas de colocación del editor.
  - `grading/`: corrección de los dos tipos de ejercicio y de la colocación.
  - `share/`: codificación de ejercicios para el enlace y el archivo.
  - `samples.ts`: ejercicios de ejemplo.
- `src/ui/`: interfaz.
  - `editor3d/`: editor 3D con Three.js.
  - `sheet2d/`: hoja de dibujo en SVG.
  - `screens/`: pantallas.
  - `pdf.ts`: informe con jsPDF.
- `src/i18n/`: textos de la interfaz. `es.ts` es la referencia y define el tipo `Messages`; cada idioma (`ca.ts`, `en.ts`…) tiene que tener exactamente las mismas claves, y TypeScript lo comprueba al compilar. `index.ts` guarda el idioma activo (`t`) y lo cambia (`setLanguage`). Para añadir un idioma: crear su archivo, añadirlo a `LANGS` y `DICTS` en `index.ts`, y su bandera en `src/ui/flags.ts`.

Los textos se leen siempre a través de `t` en el momento de construir la pantalla, nunca guardados al cargar un módulo, para que sigan el idioma activo.

Uso táctil: los textos de ayuda tienen dos versiones (`help` y `helpTouch`, `orbitHint` y `orbitHintTouch`…) en elementos `.help-mouse` y `.help-touch`, y la CSS muestra una u otra con `@media (pointer: coarse)`. El diseño para pantallas estrechas está en el bloque `@media (max-width: 900px)` al final de `src/styles.css`. Como en el táctil no hay clic derecho, el editor 3D y la hoja tienen la herramienta «Borrar» (`erasing`); un toque admite más movimiento del dedo que un clic, y en la hoja el alcance para borrar una línea se calcula en píxeles de pantalla.

El código, los comentarios y los mensajes de commit están en inglés.

Las aristas ocultas se calculan en `computeView` (`hidden`). Se corrigen con la opción `gradeHidden` del ejercicio, que en el enlace es el campo opcional `h`: los enlaces antiguos siguen siendo válidos.

La respuesta con perspectiva isométrica va en el enlace con los campos opcionales `a: 'i'` (tipo de respuesta) y `w: 1` (perspectiva desde la derecha). En «De vistas a 3D», `o: 1` indica que las vistas muestran las aristas ocultas. Sin ellos, el ejercicio se responde construyendo la pieza, como antes. La corrección está en `grading/gradeIso.ts`. En `dev/iso-sheet.html` hay una página de pruebas de la hoja isométrica, solo para el servidor de desarrollo, que no entra en la compilación.
