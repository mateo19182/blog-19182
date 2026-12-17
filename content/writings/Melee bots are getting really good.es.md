---
title: Los bots de Melee se están poniendo muy buenos
summary: "Diez años de bots de Super Smash Bros. Melee, y unos cuantos LLM, en una sola escala Elo, más un bot propio y una búsqueda por fuerza bruta de lo que harían dos Fox perfectos."
---
Super Smash Bros Melee salió en 2001 para la [GameCube](https://en.wikipedia.org/wiki/GameCube), y es uno de los videojuegos con el techo (y el suelo) de habilidad más alto que conozco; prueba de ello es que hay muchísima gente que lo sigue jugando de forma profesional. No soy nada bueno, SSB4 fue el único en el que eché horas, pero sé lo suficiente para entender su complejidad, y es impresionante. [^1]

Su dificultad se puede dividir en 2 niveles. A bajo nivel, el juego va a 60 fps y muchas técnicas tienen solo una ventana de 1-2 fotogramas para hacerlas bien (¡sin buffer de entradas!). Los jugadores competitivos de Melee hacen de media 6 acciones por segundo, y tienen que dominar técnicas como el wavedash, el L-cancel o el dash dance. Algunas de estas técnicas no las previeron los desarrolladores, lo que para mí lo hace aún más interesante.

En el nivel alto es más un juego mental. Los humanos reaccionan en unos 12 fotogramas y muchos ataques son más rápidos que eso, así que casi siempre estás prediciendo al rival, no reaccionando. Los buenos jugadores se pasan partidas enteras condicionando al otro para que espere algo. Disfruto viéndolo mucho más que cualquier otro juego de lucha porque no depende tanto de los combos y es mucho más "libre".

![Fox haciendo wavedash, L-cancel y dash dance en Final Destination, con el stick y los botones pulsados en cada fotograma](/data/melee/tech.webp)

Había visto algo de movimiento en twitter sobre avances recientes de bots de IA enfrentándose a algunos jugadores top, cosa que me pareció increíble, y decidí explorarlo durante [1hack](https://1hack.eu/), un evento donde nos juntamos 24 horas para construir lo que se nos ocurra, ¡y acabé dando una [pequeña charla](/data/melee/talk-1hack.webp) al final!

Empecé con una idea vaga de poner a LLM a jugar directamente. Algunas de las mejores formas de medir el rendimiento de los últimos modelos se basan en ponerlos a jugar a [juegos fuera de su distribución de entrenamiento](https://arcprize.org/arc-agi). La mayoría de benchmarks de juegos son por turnos ([ajedrez](https://maxim-saplin.github.io/llm_chess/#leaderboard), [Pokémon](https://dl.acm.org/doi/10.1145/3771095), [Slay the Spire](https://arxiv.org/abs/2610.12596)... están saliendo un montón últimamente). Esto no funcionó como esperaba, pero me enganchó al tema; mi objetivo con este post es escribir lo que me habría gustado leer cuando empecé a aprender.

Creo que es un momento muy emocionante para meterse en esto, ¡con mucho trabajo por hacer y cosas fáciles por las que empezar!


## Un poco de historia

Melee en sí se hizo en unos 13 meses (rapidíiisimo) y fue el juego más vendido de la GameCube. El juego venía con CPU incorporadas, de nivel 1 a 9. No son gran cosa y cualquier jugador con experiencia les gana fácilmente, sobre todo porque repiten movimientos y estrategias constantemente. No fue hasta 2015 cuando Dan "altf4" Petro presentó [SmashBot](https://www.youtube.com/watch?v=_0Z_oN_CZyA) (¡gran charla de DEFCON!), un bot de Fox que escribió a mano usando [GOFAI](https://en.wikipedia.org/wiki/Symbolic_artificial_intelligence). Su principal ventaja era que actuaba perfecto al fotograma y con tiempo de reacción cero, pero los jugadores entendieron rápido sus tácticas y las explotaron hasta que se parchearon a mano. Aun así, el trabajo duro de hacer ingeniería inversa del juego acabó convirtiéndose en [libmelee](https://github.com/vladfi1/libmelee), sobre la que se construyen casi todos los bots desde entonces.

### La partida de Melee óptima

Un breve intermedio para hablar de un experimento mental que Dan [comparte al final de su charla](https://youtu.be/_0Z_oN_CZyA?t=2207): ¿qué jugarían dos bots perfectos entre sí? Me metí hasta el fondo de la madriguera con este.

<details markdown="1">
<summary>El punto muerto por fuerza bruta</summary>

Parafraseando, su respuesta fue:

> Cualquier proyectil se puede reflejar en una ventana de dos fotogramas, así que lanzarlos no sirve de nada.
>
> El movimiento más rápido del juego es el shine de Fox, que golpea en su primerísimo fotograma. Así que dos Fox perfectos caminan el uno hacia el otro hasta estar justo a distancia y hacen shine en el mismo fotograma. Los shines se anulan[^2], y a partir de ahí es un punto muerto.
>
> Lo mejor para los dos es saltar y hacer multishine, perfecto al fotograma, hasta que se acabe el tiempo. Entonces la partida va a Muerte Súbita, donde caen bob-ombs del cielo, aparentemente al azar.
>
> Pero no son aleatorias, el RNG de Melee es predecible[^3]. La verdadera estrategia óptima es entonces llevar la partida para que, cuando el punto muerto acabe ocho minutos después, el generador esté en un estado que suelte las bombas donde tu rival tenga que elegir entre meterse en tu shine o en una bomba.

Como soy fan de este tipo de experimentos mentales, le busqué algunos agujeros, y como ahora tenemos el código fuente descompilado acabé intentando sacar la respuesta por fuerza bruta. Eso se convirtió en [melee-brute](https://github.com/mateo19182/melee-brute), un fork que hice de [melee-sim-light](https://github.com/kyhavlov/melee-sim-light) que puede explorar el espacio de búsqueda mucho más rápido que cualquier emulador tradicional. Sinceramente, es solo un montón de trucos ingeniosos de Fable optimizando para este caso de uso, ¡pero creo que puede ser bastante útil para otras cosas!

El punto muerto que menciona Dan sí parece real, pero no por ese motivo. Acercarse y hacer shine no es en realidad lo mejor. Como el ataque solo llega a unas 10 unidades, cualquier otro ataque, como el jab de Fox, que golpea desde 21, puede frenar al agresor mientras se acerca.

Luego pensé que a lo mejor algún otro personaje puede golpear a Fox de una forma a la que no pueda reaccionar (es un Fox perfecto, es como si pudiera leer la memoria del juego, así que ve cada movimiento en el fotograma en que empieza). Así que probé los movimientos de todos los personajes contra un Fox que responde al fotograma siguiente, desde una distancia de 12 a 40[^4] unidades, y no pasó nada. El defensor puede castigar o bloquear cualquiera de los acercamientos.

El shine, que sale en el fotograma 1 mientras Fox es intangible, es lo que más bloquea. También es el único movimiento del juego que golpea antes de que cualquier rival perfecto teórico pueda reaccionar, así que nadie puede quedarse en ese pequeño círculo alrededor de Fox. Falco tiene el mismo shine, pero llega a 8 en vez de a 10.

![Dos Fox a 7 unidades hacen shine en el mismo fotograma: las hitboxes chocan, los dos se congelan 4 fotogramas y nadie recibe daño](/data/melee/fox-clank.webp "wide")

Así que sabemos que la partida óptima tiene que ser un ditto de Fox, lo que en cierto modo deja todo el experimento sin sentido, porque cualquier plan que tenga un Fox, el otro puede jugarlo reflejado, y ninguno de los dos puede ir por delante desde el principio. [^5] O los dos pueden quedarse ahí quietos y seguros para siempre (el punto muerto original), o los dos se ven obligados a adivinar de formas que, hasta donde he probado, siempre se equilibran al 50/50.

Por ejemplo, un Fox ataca y se acerca, para a 13,2 unidades de distancia y echa el stick hacia atrás de golpe. Ahora azul tiene que elegir entre hacer shine, apartarse o esperar, un piedra-papel-tijera sin una respuesta mejor ni peor.

![El Fox atacante (rojo) camina durante 182 fotogramas y echa el stick hacia atrás justo fuera del alcance del shine. Se muestra dos veces con la misma entrada de rojo: azul se gira para irse y recibe el golpe, azul se queda quieto y no](/data/melee/fox-flick.webp "wide")

Si el defensor nunca quiere adivinar, puede retroceder, lo que siempre es seguro aunque el atacante lo vea venir. El atacante podría intentar seguir acercándose hasta que no quede escenario. Una vez los dos están a distancia de shine sigue siendo un juego de adivinar, pero ya no está igualado. Jugado 100 veces, mirando 8 fotogramas por delante (unos 16 millones de estados de juego), el atacante conecta el primer golpe o el defensor se cae del escenario ≈ 34 veces, el defensor lo conecta ≈ 8, y ≈ 58 veces nadie recibe golpe.

![Azul, de espaldas al borde, hace shine al escudo de rojo. El retroceso saca a azul del escenario mientras todavía mantiene el shine](/data/melee/fox-ledge.webp "wide")

Este acorralamiento solo funcionaría contra un Fox que se niega a adivinar nunca, y uno perfecto no tiene por qué. En medio del escenario, la adivinanza que ofrece el atacante vale lo mismo para los dos, así que puede aceptarla ahí en vez de retroceder hasta un borde malo.

Hasta donde puedo buscar, es tablas. Todavía queda mucho terreno por cubrir: mi búsqueda solo mira 8 fotogramas por delante y con un conjunto limitado de acciones. Hay más detalles de los experimentos en la [página de Brute](https://melee.m19182.dev/brute). Puede que se me escape algo, así que si tienes alguna idea, ¡escríbeme!

</details>

### Volviendo a la historia

En 2017, Vlad Firoiu publicó [Phillip](https://arxiv.org/abs/1702.06230), entrenado de principio a fin con RL asíncrono. Entrenó una red por personaje y usó una recompensa ingenua (KOs + daño hecho*peso) con [actor-crítico](https://en.wikipedia.org/wiki/Actor-critic_algorithm) y juego contra sí mismo. Llegó a ganar a algunos jugadores profesionales, aunque sobre todo porque podía reaccionar en unos 2 fotogramas cuando un humano necesita unos 12. Aun así era bastante explotable: algunos jugadores descubrieron que con solo agacharse en el borde acababa suicidándose.

Ese mismo año, [Sharma y Friedman](https://www.yash-sharma.com/files/learning-play-super%20(3).pdf) entrenaron una DQN recurrente que tenía que actuar con 12 fotogramas de retraso, más parecido a un humano. El propio [seguimiento](https://arxiv.org/abs/1810.07286) de Vlad en 2018 ("At Human Speed") hizo lo mismo con Phillip: el RL a secas se hundía con el retraso, y añadir un modelo aprendido que predice el juego lo recuperaba.

En los años siguientes [Slippi](https://slippi.gg/) se hizo popular, con archivos de repetición, netplay con rollback, una clasificatoria... Acumular cientos de miles de partidas humanas grabadas de las que aprender cambió la receta: primero copiar a humanos, luego mejorar con RL. [Project Nabla](https://web.archive.org/web/20221013224436/https://bycn.github.io/2022/08/19/project-nabla-writeup.html) (Bryan Chen, 2022) fue un ejemplo temprano: una red recurrente pequeña clonada de unas 100k repeticiones de torneo, y luego PPO, jugando con 2 fotogramas de retraso.

Ninguno de estos bots mira la pantalla. Leen la memoria del juego en cada fotograma (posiciones, velocidades, animación y en qué punto va, daño) y responden con el estado completo de un mando. [AlphaStar de DeepMind para StarCraft II](https://deepmind.google/blog/alphastar-mastering-the-real-time-strategy-game-starcraft-ii/) siguió la misma receta: tiempo real, clonado de repeticiones humanas, y luego juego contra sí mismo con una penalización por alejarse del juego humano.

El gordo es el segundo Phillip de Vlad, [slippi-ai](https://github.com/vladfi1/slippi-ai): en desarrollo desde 2020 y jugando contra jugadores top en 2024, primero copió a humanos a partir de repeticiones de ranked y de profesionales, y luego mejoró jugando contra sí mismo, con un retraso de reacción humano incorporado: ve el juego con 18 a 24 fotogramas de retraso. Es una red recurrente que elige el mando en dos pasos, una de 728 combinaciones de botones, gatillos y C-stick, y luego una de 85 posiciones del stick principal.

No mucho después, en 2025, Eric Gu publicó [HAL](https://ericyuegu.com/behavior-cloning-melee/) (solo Fox): un transformer de 20M clonado de partidas de Fox de profesionales por unos 5 $ de cómputo, que ganaba a la CPU de nivel 9 el 95% de las veces. erickfm llevó la misma receta a [MIMIC](https://github.com/erickfm/MIMIC), un modelo de unos 20M por personaje, con una cabeza dedicada a los botones para poder hacer wavedash y un poco de RL sobre cosas como el porcentaje de L-cancel. Luego llegó un [HAL escalado](https://ericyuegu.com/hillclimbing-melee/): 247M de parámetros con 256 fotogramas de contexto, dirigido pidiéndole un nivel de juego o el estilo de un jugador. Predice 4 fotogramas de entradas a la vez para esconder su tiempo de cómputo.

Ahora, a finales de 2026, Frisson Labs publicó [Faynt](https://www.frisson-labs.com/faynt) ([artículo](https://arxiv.org/abs/2610.02144)), un solo transformer de 10M de parámetros que juega con los 26 personajes. Se entrena en tres fases: clonación de comportamiento con unas 840.000 repeticiones de ranked, un "currículo de ganadores" que acaba en partidas ganadas por jugadores de rango Master (destilado de un hermano de 75M), y luego RL jugando contra sí mismo en espejos de Fox con 96 emuladores en una GPU. Juega con retraso de reacción cero y ganó 240 de 244 partidas contra las versiones públicas de Phillip. Le siguió [Reyn](https://www.frisson-labs.com/reyn), un bot que diriges con órdenes en inglés, pero sin ningún LLM dentro: Frisson etiquetó repeticiones humanas con instrucciones generadas por reglas ("esto es un agarre"), entrenó la política para seguirlas, y luego la congeló y entrenó pequeños adaptadores con RL. Un enrutador traduce lo que escribas a un menú fijo de unas 100 órdenes, o lo rechaza. Ese detalle importa más adelante.

![Una partida del benchmark redibujada desde su repetición: Faynt (azul) le quita una vida a Phillip (rojo), los dos con Fox en Final Destination](/data/melee/replay-2d.webp)

*14 segundos de una partida del benchmark, redibujados desde el archivo de repetición: Faynt (azul) le quita una vida a Phillip (rojo), los dos con Fox.*

Todo este trabajo tan chulo lo hace posible la comunidad (como la recién abierta [stomped.dev](https://stomped.dev), una clasificatoria solo para bots con una comunidad de discord muy maja), que ha construido con el tiempo las herramientas abiertas que permiten este tipo de experimentos, y que hace poco usó IA para completar la [descompilación](https://github.com/doldecomp/melee) de todo el código de Melee, de la que también salió [melee-sim-light](https://github.com/kyhavlov/melee-sim-light), que ejecuta el juego descompilado sin emulador, unas 100 veces más rápido que Dolphin sin interfaz.

### TAS

Junto a los bots también hay una escena de juego asistido por herramientas (TAS), en la que se construye una secuencia fotograma a fotograma en un emulador. Se usa sobre todo para enseñar los límites del juego. Tengo la sensación de que mi fork podría ser útil aquí, pero nunca me metí, así que no estoy seguro.

Empezó en 2005 con vídeos de [Action Replay](https://www.supercheats.com/gamecube/supersmashbrosmeleeactionreplaycodes.htm) hechos en el modo de depuración oculto del juego, que avanza fotograma a fotograma. Hacia 2010 Dolphin tuvo herramientas TAS de verdad (estados guardados, avance por fotograma, películas de entradas), y más tarde scripts en Lua encima, como [ssbm-lua-core](https://github.com/practicaltas/ssbm-lua-core) de PracticalTAS. Algunas obras chulas: [combos que acaban todos en exactamente 69 golpes](https://www.youtube.com/watch?v=F-mUcQXeSSc), y [Target Test con los 25 personajes](https://tasvideos.org/7174S). Muchos hallazgos vuelven al juego humano.


## Benchmark

Usando el emulador Dolphin de Slippi, Fox contra Fox en FD y Battlefield, metí todos los bots relevantes que encontré y un par de experimentos míos. Todo entra en un [único ajuste Elo](https://github.com/mateo19182/melee-llm/tree/main/melee_llm/bench) con la CPU de nivel 9 fijada en 1500. Luego lo dejé toda la noche jugando miles de partidas.

Los LLM son un caso especial, porque son demasiado lentos para pulsar botones en cada fotograma (16,7 ms), así que cada montaje les da una tarea de más alto nivel y deja los fotogramas a algo más rápido. Leen unos 500 tokens de [estado del juego](https://github.com/mateo19182/melee-llm/blob/main/melee_llm/state.py) con una ventana de contexto deslizante.

- [Juegan, sin límite de tiempo](https://github.com/mateo19182/melee-llm/blob/main/melee_llm/agents/llm_paused.py): eligen un movimiento y el juego se pausa mientras piensan. Esto mide lo buenas que son sus decisiones.
- [Juegan, en directo](https://github.com/mateo19182/melee-llm/blob/main/melee_llm/agents/llm_live.py): lo mismo pero sin pausas.
- [Reyn con coach](https://github.com/mateo19182/melee-llm/blob/main/melee_llm/agents/coach.py): Reyn juega cada fotograma, y cada 5 segundos el LLM coach usa texto para condicionar su estilo de juego.
- [Escriben un bot](https://github.com/mateo19182/melee-llm/tree/main/melee_llm/botwriter): un agente de programación tiene 30 minutos, un sandbox y una herramienta de práctica para escribir un bot en Python que luego juega como cualquier otro participante.

![Clasificación en tiempo real: bots aprendidos, coaches, el mejor bot que escribió cada modelo con esfuerzo alto, CPU y LLM jugando en directo, cada uno con su intervalo del 95%, coloreados por tipo](/data/melee/leaderboard-realtime-light.svg "wide")

¡Los bots aprendidos van muy por delante!

### LLM

#### Jugando

![Elo sin límite de tiempo frente a Elo en tiempo real para cada modelo, con el porcentaje de respuestas en directo descartadas por llegar tarde](/data/melee/latency-tax-light.svg "wide")

Con tiempo para pensar, GPT-6.1 Sol gana a la CPU de nivel 9 (1729). En directo, todo eso desaparece: todos los modelos caen de 492 a 851 puntos, por debajo de la CPU de nivel 1 (de 762 a 878).

Las capturas de pantalla tampoco ayudan: con una imagen en lugar del texto, los modelos rindieron en general peor. [LLM Colosseum](https://github.com/OpenGenerativeAI/llm-colosseum) vio algo parecido en Street Fighter.


#### Como coach

![Puntuación de Reyn sin coach, con un coach al azar, con cada LLM y Jev como coach, y manteniendo "Don't die." toda la partida](/data/melee/coaching-light.svg "wide")

Reyn solo puntúa 1846. Con un LLM eligiendo una de sus ~100 órdenes cada 5 segundos, sube a unos 2300, el nivel de HAL. Sorprendentemente, Reyn manteniendo "Don't die." ("no te mueras") toda la partida, sin ningún coach, llega a 2452, por encima de todos los LLM.

#### Programando

Le di a Claude Code 30 minutos, un sandbox y una herramienta de práctica para escribir un bot en Python, partiendo de un bot de 60 líneas que va a por el rival y hace up-smash. Resulta que ese bot inicial ya está por encima de la CPU de nivel 9.

![Bots escritos por Opus, Haiku y Sonnet en sesiones de 30 minutos: cinco de cada uno, con la media de cada modelo, junto a la CPU de nivel 9, el bot inicial y MIMIC](/data/melee/bot-writer-light.svg "wide")

Los tres acaban al nivel del bot inicial: Opus 1699 de media, Haiku 1686, Sonnet 1660. Las sesiones del mismo modelo difieren en cientos de puntos.

## Entrenando mi propio bot

Después de encontrar un cruce entre aficiones mías como Melee y entrenar redes neuronales, lo natural era entrenar mis propios bots de IA. Estos han sido mis primeros pasos, apenas estoy entrando en la comunidad y entendiendo el estado del arte, ¡así que puede que haga una actualización más adelante!

Mi objetivo era hacer el mejor Yoshi (mi main) que pudiera. Empecé entrenando mi propio transformer pequeño con repeticiones humanas de Yoshi, como hace HAL. El mejor ganaba a la CPU de nivel 9, pero perdía todas las partidas contra los bots serios, y el RL jugando contra sí mismo en el simulador lo empeoraba en el juego real. Para comprobar mi pipeline reentrené con él el Fox de 20M de HAL y encontré un montón de bugs... También probé a hacer algunas primitivas para técnicas concretas de Yoshi y etiquetarlas en los datos de entrenamiento, pero no pareció servir de mucho.

El retraso parece uno de los mayores problemas por resolver. En stomped.dev el bot ve el juego con 10 fotogramas de retraso si juega desde mi servidor[^6], lo que afecta mucho a su rendimiento. Sigue haciendo double-jump cancel y L-cancel, pero los parries, que tienen que caer en los 6 fotogramas de arranque del escudo de Yoshi, pasan de 0,17 por minuto a casi ninguno (0,02).

Al final cambié la base al modelo de 10M de Faynt, que juega con Yoshi mejor que HAL de serie, y monté RL contra los bots anti-Yoshi de Phillip dentro de melee-sim-light (60 veces más rápido que Dolphin). Tras 1.000 pasos (más o menos un día en mi 3090) ganó 85 de 88 partidas en Dolphin, de lejos mi mejor Yoshi, pero solo sin retraso. Ahora lo estoy entrenando más, subiendo el retraso poco a poco hasta 10 fotogramas; ya veremos cómo sale.

![Porcentaje de victorias durante el RL contra cuatro rivales, que llega al 100% en el paso 1000; el mismo bot con 1 fotograma de retraso gana 0 de 48](/data/melee/yoshi-rl-light.svg "wide")

### Actualización (diciembre de 2026): primero en stomped.dev

Un mes después, ¡m19182-yoshi es primero en la clasificación de [stomped.dev](https://stomped.dev)!

![La clasificación de stomped.dev: m19182-yoshi primero con 56,2 de rating, empatado con nescio-fox1](/data/melee/stomped-leaderboard.webp)

La vía de Faynt se agotó primero. Subir el retraso fotograma a fotograma durante el RL funcionaba, pero a unos 450 pasos por fotograma extra, y con 10 fotogramas seguía perdiendo casi todas las partidas contra los bots de Phillip.

Así que entrené mi propio modelo desde cero, con la arquitectura de Faynt pero con mi propio código:

- Un transformer de 10M preentrenado con todos los personajes: 6.500 millones de fotogramas del dataset de repeticiones de HAL (unos 1,3M de partidas), unas 18 horas en la 3090 una vez copié los ajustes del optimizador de Faynt. Mi primera receta también llegó, pero el resultado era demasiado frágil para el RL.
- Un fine-tune con las ~74k partidas de Yoshi, otros mil millones de fotogramas.
- El retraso como entrada, para que un mismo modelo pueda jugar con entre 0 y 4 fotogramas de retraso.

Luego renuncié al reto de la nota al pie y moví el bot a un servidor pequeño en us-east-1, al lado del de stomped. El ida y vuelta es de 2 a 6 ms, así que juega con 2 fotogramas de retraso en vez de 10. Un intento con 12 fotogramas, más cerca del tiempo de reacción humano, dejó de mejorar tras 1.500 pasos de RL, así que de momento está aparcado.

El RL con retraso empeoraba cuanto más duraba, con mi modelo y con el de Faynt. La causa era una línea. Como Phillip y el paper de 2018, atribuía a cada acción lo que pasaba d fotogramas después, que es cuando llega al juego. Pero mi política también lee las entradas que ya ha enviado, así que el crédito ya estaba en su sitio, y desplazarlo emparejaba cada decisión con ruido. Sin el desplazamiento, 150 pasos lo llevaron de 34 a 47 de 48 partidas contra el Fox anti-Yoshi de Phillip.

Lo que acabó funcionando:

1. 2.000 pasos de RL sin retraso contra un grupo formado por sí mismo, sus checkpoints anteriores y los rivales contra los que aún perdía. El mejor checkpoint quedó primero en mi liga de Dolphin.
2. Un RL corto con 2 fotogramas encima, con el crédito sin desplazar.
3. Mirar sus partidas en stomped: casi todas las derrotas eran contra el Fox y el Falco de nescio, así que Fox y Falco ganaron más puestos en el grupo de entrenamiento.

En local ahora gana entre 46 y 48 de 48 partidas contra todos los bots que tengo, así que los únicos sparrings que quedan están en stomped. El historial de allí incluye todas las versiones anteriores que subí, por eso el porcentaje de victorias parece bajo para un primer puesto. Lo siguiente es ganarle de verdad al Fox de nescio, y luego el bot con 12 fotogramas.


## Otras cosas

Una [web](https://github.com/mateo19182/melee-llm/tree/main/melee_llm/web) donde fui apuntando mis investigaciones y experimentos, con cada partida que se juega en directo en 2D y mis entrenamientos de modelos en directo, entre otras cosas.

Una [cabina de comentarios con IA](https://github.com/mateo19182/melee-llm/blob/main/melee_llm/commentary.py) con dos comentaristas. Un LLM rápido sigue los eventos de la partida y ElevenLabs les pone voz.

También estoy buscando cosas interesantes que hacer con [melee-brute](https://github.com/mateo19182/melee-brute). A su velocidad actual, solo puede llegar a una conclusión en situaciones muy restringidas, pero para preguntas como "¿había alguna forma posible de sobrevivir a este edgeguard concreto?" puede funcionar.

También estoy pensando en habilitar una forma de jugar contra mis bots en directo por netplay si hay interés. ¡Háblame!

[^1]: Si te interesa saber más, ¡recomiendo mucho [AsumSaus](https://www.youtube.com/@AsumSaus/videos) y [PracticalTAS](https://youtube.com/@practicaltas)!

[^2]: Si los dos hacen shine en el mismo fotograma en el suelo, no se anulan en una guerra de multishines: las hitboxes chocan y los dos se congelan 4 fotogramas.

[^3]: Sería prácticamente imposible que el bot controlase el RNG, porque los movimientos del rival también lo hacen avanzar. Además, con las reglas de torneo no hay Muerte Súbita: si se acaba el tiempo gana quien tenga menos porcentaje, y un empate a porcentaje se repite como una partida a una sola vida de 2 o 3 minutos, que se quedaría en punto muerto igual.

[^4]: Porque es lo más cerca que cualquier personaje puede ponerse de él en las mejores circunstancias.

[^5]: Más o menos, Melee es un juego raro; por ejemplo, algunos empates exactos se [resuelven por orden de puerto](https://www.ssbwiki.com/Port_priority). Aun así, que los dos ataquen en el mismo fotograma sí acaba igualado, y a distancia de shine un agarre pierde contra el shine, así que esto no rompe el punto muerto, que yo sepa.

[^6]: Serían solo 2 si alquilase una máquina al lado de su servidor, pero me apetece un poco el reto
