---
title: Ejecutando y entrenando modelos de IA con los efectos de audio en Ableton
summary: Usando solo los efectos de audio que trae Ableton, construí algunas de las primitivas del machine learning, suficientes para entrenar y ejecutar distintos modelos de IA
---

Hace un tiempo alguien metió [un modelo de lenguaje dentro de una fuente](https://fuglede.github.io/llama.ttf/). Recuerdo que me impresionó mucho, y cuando vi [este post](https://x.com/divagr1925/status/2137576973618872464) de uno corriendo dentro de un mp4, me puse inmediatamente a buscar el sitio más raro en el que se puede ejecutar un LM.

Resulta que la gente ha ejecutado modelos de lenguaje en [CSS](https://github.com/Metrix187/qwennie), [redstone de Minecraft](https://github.com/sammyuri/craftgpt), [filtros de FFmpeg](https://www.rajapatnaik.com/blog/2026/11/23/ffmpeg-language-model), [una hoja de cálculo](https://spreadsheets-are-all-you-need.ai/), [SQL](https://explainextended.com/2023/12/31/happy-new-year-15/), [un PDF](https://github.com/EvanZhouDev/llm.pdf), [una Game Boy Color](https://github.com/maddiedreese/gbc-transformer) e incluso [dentro de otro modelo de lenguaje](https://github.com/divagr18/QwenPU).

En algún momento de mi vida pensé que iba a ser productor musical, y eché una cantidad indecente de horas en [Ableton](https://www.ableton.com/en/). Trabajando en esto se me ocurrió que los efectos de audio pueden servir más o menos como primitivas de ML. Al final las dos cosas son solo matemáticas, solo hay que encontrar la forma de encajarlas, ¡y funcionó mucho mejor de lo que esperaba!

<video controls preload="none" playsinline poster="/data/ableton/follow-one-token.webp" src="/data/ableton/follow-one-token.mp4" style="width:100%"></video>

Una red neuronal es sobre todo listas de números que se multiplican y se suman. El audio también es una lista de números (48.000 por segundo en este caso), y los efectos de audio son operaciones matemáticas. En este post voy a repasar algunos de los trucos, la mayoría descubiertos por Claude, que hacen esto posible.

## Inferencia

Los pesos se guardan como archivos de audio, y los tokens de entrada también se codifican en audio. El archivo que sale al exportar se puede decodificar para obtener el resultado. Todo lo que pasa en medio se hace con efectos de serie de Ableton (sin plugins, sin M4L[^1]). Cada token ocupa 3,44 segundos de audio (esto se puede optimizar seguro, ahora mismo es un [one hot encoding](https://en.wikipedia.org/wiki/One-hot) de lo más básico).

![Parte del arreglo. Las pistas azules son reverbs, las rojas saturadores y las grises suman señales. Los clips verdes son el audio exportado de la pista que tienen encima](/data/ableton/live-tracks.webp "wide")

Tiene 713 pistas, con 313 [Hybrid Reverbs](https://www.ableton.com/en/live-manual/11/live-audio-effect-reference/#hybrid-reverb), 339 [Saturators](https://www.ableton.com/en/live-manual/11/live-audio-effect-reference/#saturator) y unos mil Utilities.

Puedes [descargar el set](https://files.m19182.dev/ableton-story.zip) (15 MB, necesitas Live 11 Suite) y explorarlo. Recomiendo mucho bajar el volumen, no está hecho para oídos humanos.

## Reverb

Una reverb de [convolución](https://www.3blue1brown.com/lessons/convolutions) funciona cogiendo una grabación de un espacio (la [respuesta al impulso](http://legacy.spa.aalto.fi/projects/poririrs/) (IR)) y reproduciendo una copia de ella por cada sample de tu sonido, escalada según lo fuerte que sea ese sample. Todas esas copias se solapan y se suman, y el audio suena como si estuviera en el sitio donde se grabó la IR.

¿Sabes qué más es básicamente escalar y sumar? ¡Las matmuls! Así que en lugar de la IR de una sala, cargas ahí los pesos del modelo. La matriz se escribe como un WAV y se mete en Hybrid Reverb como IR.

![Entra una palabra, se convoluciona con la matriz y los resultados aparecen cada 64 samples](/data/ableton/matrix-reverb-light.svg "wide")

Uno de cada 64 samples es un número útil, el resto son filas a medio solapar con la siguiente que se silencian después.

![Lo mismo en Live. La forma de onda naranja es una matriz de la primera capa del modelo](/data/ableton/live-matrix.webp "wide")

El modelo entero es una carpeta de respuestas al impulso (13 minutos en total, contando delays y otras cosas).

<details markdown="1">
<summary>Algo más de detalle sobre cómo funciona</summary>

La convolución es $y[n] = \sum_i x[i]\,h[n-i]$. Si $h$ contiene cada fila de $W$ invertida, una detrás de otra, entonces en $n = 64k + 63$ la suma es la fila $k$ por $x$, que es exactamente $(Wx)_k$.

Hay una pega: los números entran todos juntos, pero los resultados salen separados, uno cada 64 samples. Así que no puedes conectar la salida directamente a otra reverb como esta. Pero si guardas la matriz por columnas en vez de por filas pasa lo contrario: entran números separados y salen juntos. Los transformers usan casi siempre las matrices por parejas, así que la primera va por filas, la segunda por columnas, y todo acaba junto otra vez :)

Aun así, Hybrid Reverb no es un convolucionador perfecto. Multiplica la respuesta al impulso por un fade lento ($e^{-t/3.927}$, con $t$ en segundos), normaliza su volumen y sale 2 samples tarde. Costó un rato hacerle ingeniería inversa, pero es fácil de deshacer, así que los archivos se guardan con el fade contrario.

</details>

## Distorsión

Cualquier red neuronal que se precie necesita alguna no linealidad, y la distorsión puede encargarse de eso.

El Saturator de Ableton tiene un modo llamado Digital Clip que, con algunos ajustes, sirve para construir una [ReLU](https://en.wikipedia.org/wiki/Rectified_linear_unit), una puerta (para quitar la basura que deja la reverb) y un comparador (restas dos señales, subes el resultado a un volumen absurdo y lo recortas, así que te queda +1 o -1 según cuál fuera mayor).

La reverb no se adapta bien a la [atención](https://bbycroft.net/llm), porque ahí hay que multiplicar dos cosas que cambian con cada palabra, a diferencia de los pesos, que son fijos[^2].

Hay un truco antiguo: si puedes elevar al cuadrado, [puedes multiplicar](https://en.wikipedia.org/wiki/Multiplication_algorithm#Quarter_square_multiplication) (lo usaban los [babilonios](https://mathshistory.st-andrews.ac.uk/HistTopics/Babylonian_mathematics/), y también esta curiosa [caja de los 60](https://bitsavers.org/pdf/eai/tr-48/modules/Quarter-Square_Multiplier_Model_7.096_Mar63.pdf)). Y una curva de distorsión suave tiene algo de cuadrado dentro. Pasas la suma y la diferencia de las dos señales por la misma curva, restas los resultados y te queda el producto. Hacen falta cuatro Saturators y la precisión no es perfecta, pero es suficiente.

![Uno de los cuatro Saturators de un multiplicador. La curvatura es la que hace la multiplicación](/data/ableton/live-multiply.webp "wide")

<details markdown="1">
<summary>Los cuatro saturadores</summary>

Con $u = a + b$ y $v = a - b$, te queda $u^2 - v^2 = 4ab$. Para sacar los cuadrados de una curva $f$, colócate en un punto $c$ y muévete un poco hacia cada lado:

$$f(c+\varepsilon u) + f(c-\varepsilon u) - f(c+\varepsilon v) - f(c-\varepsilon v) \approx \varepsilon^2 f''(c)\,(u^2 - v^2)$$

Los términos impares se cancelan, y si $f$ es cúbica alrededor de $c$ esto es exacto, no quedan términos de orden superior. Resulta que Medium Curve es cúbica alrededor de 0,5. El primer intento fue con Analog Clip, que es una línea recta hasta 0,72.

</details>

## KV cache

Para escribir la siguiente palabra el modelo tiene que mirar las anteriores. Normalmente se guardan en memoria (lo que se conoce como [KV cache](https://huggingface.co/blog/not-lain/kv-caching)), pero Ableton no tiene una memoria en la que puedas escribir fácilmente.

Lo que sí tiene son pistas de retorno, que se pueden enviar a sí mismas para crear un bucle de feedback. El bucle dura una palabra y un sample, así que cuando una palabra vuelve no se solapa con las demás. El contexto es de 64 tokens, y una puerta silencia los que se salen.

Es parecido a los [tubos de mercurio](https://en.wikipedia.org/wiki/Delay-line_memory) que usaba en 1949 [EDSAC](https://www.computerhistory.org/storageengine/edsac-computer-employs-delay-line-storage/), uno de los primeros ordenadores digitales.

![Cada palabra empuja a las anteriores un hueco a la derecha](/data/ableton/kv-loop-light.svg "wide")

El delay del bucle también es una reverb. Su respuesta al impulso son 3,43 segundos de silencio y luego un único clic, así que lo que entra sale una sola vez, 3,43 segundos después:

![El bucle de memoria de una capa. Esa respuesta al impulso es silencio y un único clic al final: un delay de 3,43 segundos](/data/ableton/live-loop.webp "wide")

## Argmax

Al final el modelo le da una puntuación a cada uno de los 512 tokens de su vocabulario, y se elige el que tenga la más alta (argmax). Para encontrarlo, un comparador mira cuál de dos números es mayor y un multiplicador se queda con el correcto. Esto se repite por parejas hasta que queda uno solo.

$$\max(a, b) = a + (b - a) \cdot \begin{cases} 1 & \text{si } b > a \\ 0 & \text{si no} \end{cases}$$

![La última ronda del árbol, subiendo hasta el máximo en cada palabra](/data/ableton/live-argmax.webp "wide")

Esto es una palabra de principio a fin:

![Una palabra de principio a fin, todo exportado de Live. Las capas van una detrás de otra, solo se muestra la primera](/data/ableton/one-token-light.svg "wide")

Así suena:

<audio controls preload="none" src="/data/ableton/three-tokens.webm"></audio>

Y esto es una historia completa, cada punto es un clic y su altura es el número del token (el prompt está en gris):

![Los 60 tokens, con el prompt en gris. La altura es el número del token, que también es lo tarde que suena el clic dentro de su palabra](/data/ableton/story-roll-light.svg "wide")

Que dice:

> Once upon a time, there was a little girl named Lily. She loved to play outside in the sun. One day, she saw a big, red ball. She wanted to see what was inside.

Todavía no he descubierto cómo hacer en Ableton todas las operaciones que me habría gustado. Softmax necesita exponenciales y una división, y la normalización necesita una raíz cuadrada. El modelo que usé está entrenado desde cero con [TinyStories](https://arxiv.org/abs/2305.07759) usando solo operaciones que sabía que podía hacer. Eso lo hace un poco peor que la referencia, el [stories260K de Karpathy](https://huggingface.co/karpathy/tinyllamas).

Hicieron falta muchas iteraciones para que funcionara, y hubo algunos problemas molestos, como bucles de feedback y colas de reverb que seguían sonando al empezar una segunda exportación, lo que daba resultados muy confusos hasta que empecé a recargar el set cada vez. Además los errores pequeños se acumulan, y tener un solo volumen desviado un 0,016% bastaba para joderlo todo.

## Entrenamiento

Si la inferencia funciona, ¡entrenar también debería funcionar aquí! Elegí [MNIST](https://en.wikipedia.org/wiki/MNIST_database) (reconocer dígitos escritos a mano) porque es un clásico, con una red pequeña (196 entradas, 32 neuronas, 10 salidas).

En este caso los pesos son un clip de audio que da vueltas en un bucle de feedback, y cada vez que pasan se corrigen un poco. El dataset también es un archivo WAV, y el learning rate es una línea de automatización que va bajando. Como el error también es una pista, puedes oír cómo se va callando a medida que aprende. Así suena el error en los primeros 6 segundos, y luego 6 segundos después de casi 20.000 dígitos:

<audio controls preload="none" src="/data/ableton/mnist-error.webm"></audio>

Este set está [aquí](https://files.m19182.dev/ableton-mnist.zip) si quieres probarlo (6 MB con los 22.000 dígitos dentro).

<details markdown="1">
<summary>Backprop con un multiplicador y una reverb</summary>

Entrenar necesita tres productos: los pesos por la entrada (hacia delante, con una reverb cuya respuesta al impulso es una caja plana), los pesos transpuestos por el error (hacia atrás, con una reverb que es un peine de clics) y el error por la entrada (la actualización, multiplicando el error mantenido por la entrada repetida).

Ableton intenta ayudar: cuando una pista está en silencio duerme sus efectos para ahorrar CPU, y se despiertan un sample tarde, lo que hacía que los pesos se fueran descolocando poco a poco. Se arregla con una constante muy bajita que los mantiene a todos despiertos.

</details>

Aprendió de 20.000 dígitos, y sacó un 90,65% en el conjunto de test.

![Precisión mientras aprende. Live y numpy son casi la misma línea](/data/ableton/mnist-live-light.svg "wide")

Y como los pesos son sonido, también se pueden grabar y ver cómo aprenden. Cada cuadrado es lo que busca una de las 32 neuronas: empiezan siendo ruido y acaban buscando trozos de trazos y curvas (aunque algunas nunca aprenden gran cosa).

![Los pesos de las 32 neuronas mientras aprenden, del ruido a trazos y curvas, grabados del bucle de feedback en Live](/data/ableton/mnist-filters.webp "wide")

Ableton tardó unas 2 horas en exportar esto. ¡Es extremadamente ineficiente! Nunca se diseñó para algo así. Hice todos estos experimentos en un servidor Linux con [Wine](https://www.winehq.org/), y el agente escribe los archivos del proyecto directamente (un `.als` no es más que XML comprimido) y habla con Live mediante un pequeño script que se coloca donde iría un controlador MIDI. Para las pocas cosas que no se pueden hacer así, mira una pantalla virtual y hace clic en los menús.

## Ecos

El transformer funciona, pero es un poco forzado. Probé a ir en la otra dirección, usando un modelo que se parezca más al audio.

Hay una familia de modelos ([S4](https://arxiv.org/abs/2111.00396), [Hyena](https://arxiv.org/abs/2302.10866)) que sustituye la atención por filtros. En este caso, hice que cada capa recordara las palabras anteriores con dos delays.

Cada uno es una pista de retorno que se alimenta a sí misma, pero un poco más bajo cada vez, así que las palabras viejas se van apagando. El modelo aprende cuánto dura cada eco, y todas las capas acabaron con uno corto (hasta 3 palabras) y uno largo (de 14 a 26 palabras). Ableton tiene un máximo de 12 pistas de retorno, lo que limitó la cantidad de ecos que podía usar. Seguro que se podría haber hecho algo con racks de efectos.

Lo entrené desde cero, le di "Tom and Sue" y Ableton escribió:

> Tom and Sue were playing in the park. They saw a big tree with a big smile. They were very happy.

| | Atención | Ecos |
|---|---|---|
| Pistas | 713 | 615 |
| Audio por token | 3,44 s | 2,94 s |
| Parámetros | 230k | 311k |
| Loss (menos es mejor) | 1,44 | 1,47 |

Así que es más barato de ejecutar, pero no más listo: es un poco peor incluso con más parámetros.

## Siguiente

Queda mucho por optimizar. El one hot encoding desperdicia mucho audio, y hay muchos otros caminos por explorar, como codificar los números como frecuencias y usar resonadores... Si tienes ideas para esto, o quieres hacer algo con ello, ¡hablemos!

[^1]: Max for Live te deja escribir tus propios dispositivos, así que habría sido hacer trampa. Con él puedes ejecutar código sin más.

[^2]: Hay efectos que multiplican por un oscilador (modulación en anillo), o que siguen el volumen de otra pista, pero que yo sepa ninguno que coja dos señales y te dé el producto exacto.
