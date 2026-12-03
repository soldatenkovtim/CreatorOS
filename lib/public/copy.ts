import { languages, type Language } from "@/lib/i18n/locale";

const labels = {
  featuresDesc:
    "От подготовки страницы сообщества до выдачи последней награды — у каждого этапа эфира есть свой инструмент.|From preparing your community page to delivering the last reward, each stage of the stream has a dedicated tool.|Desde preparar tu página hasta entregar el último premio, cada etapa del directo tiene su herramienta.|De la préparation de votre page à la remise de la dernière récompense, chaque étape du direct dispose de son outil.|Von der Einrichtung deiner Community-Seite bis zur letzten Preisvergabe gibt es für jede Phase ein passendes Werkzeug.|Da preparação da página até a entrega do último prêmio, cada etapa da live tem sua ferramenta.",
  integrationsDesc:
    "Подключите канал к рабочему пространству и добавьте активность в сцену трансляции.|Connect your channel to your workspace and bring live activities into your stream scene.|Conecta el canal a tu espacio y añade la actividad a la escena de emisión.|Reliez votre chaîne à votre espace et intégrez une activité à votre scène de diffusion.|Verbinde deinen Kanal mit deinem Bereich und füge eine Aktivität zur Streamszene hinzu.|Conecte o canal ao seu espaço e adicione uma atividade à cena da transmissão.",
  helpDesc:
    "Выберите задачу, чтобы открыть соответствующий раздел Backstage.|Choose what you need to do, then open the corresponding area of Backstage.|Elige una tarea para abrir el apartado correspondiente de Backstage.|Choisissez une tâche pour ouvrir la rubrique correspondante de Backstage.|Wähle eine Aufgabe, um den passenden Backstage-Bereich zu öffnen.|Escolha uma tarefa para abrir a seção correspondente do Backstage.",
  statusDesc:
    "Доступность хранилища данных на этом экземпляре Backstage.|Data storage availability for this Backstage instance.|Disponibilidad del almacenamiento de datos en esta instancia de Backstage.|Disponibilité du stockage de données de cette instance Backstage.|Verfügbarkeit des Datenspeichers dieser Backstage-Instanz.|Disponibilidade do armazenamento de dados desta instância do Backstage.",
  queueDesc:
    "Когда ведущий вызовет вас из очереди, откройте ссылку и подтвердите готовность. После обновления страницы ваше место сохраняется.|When the host calls you from the queue, open the link and confirm you are ready. Your place survives a page refresh.|Cuando te llame el anfitrión, abre el enlace y confirma que estás listo. Tu puesto se conserva al recargar la página.|Quand l’animateur vous appelle, ouvrez le lien et confirmez votre disponibilité. Votre place est conservée au rechargement de la page.|Wenn du aufgerufen wirst, öffne den Link und bestätige deine Bereitschaft. Beim Neuladen bleibt dein Platz erhalten.|Quando o apresentador chamar você, abra o link e confirme que está pronto. Sua posição é mantida ao recarregar a página.",
  controlDesc:
    "Пока идёт эфир, следите за количеством голосов и заявок. Можно приостановить приём или вызвать следующего участника очереди.|Follow the vote and entry counts during the stream. Pause submissions or call the next person in the queue.|Sigue los votos y las solicitudes en directo. Pausa la recepción o llama al siguiente participante.|Suivez les votes et les inscriptions en direct. Mettez les inscriptions en pause ou appelez la personne suivante.|Verfolge Stimmen und Anmeldungen im Stream. Pausiere die Teilnahme oder rufe die nächste Person auf.|Acompanhe os votos e as inscrições durante a live. Pause as entradas ou chame a próxima pessoa da fila.",
  creators:
    "Стримерам|For creators|Para creadores|Pour les créateurs|Für Creator|Para criadores",
  viewers:
    "Зрителям|For viewers|Para espectadores|Pour le public|Für Zuschauer|Para espectadores",
  features:
    "Возможности|Features|Funciones|Fonctionnalités|Funktionen|Recursos",
  pricing: "Тарифы|Plans|Planes|Offres|Tarife|Planos",
  integrations:
    "Интеграции|Integrations|Integraciones|Intégrations|Integrationen|Integrações",
  discover:
    "Найти сообщество|Find a community|Buscar una comunidad|Trouver une communauté|Community finden|Encontrar comunidade",
  demo: "Открыть демо|Explore the demo|Explorar la demo|Explorer la démo|Demo ansehen|Explorar a demo",
  about:
    "О Backstage|About Backstage|Acerca de Backstage|À propos de Backstage|Über Backstage|Sobre o Backstage",
  help: "Помощь|Help|Ayuda|Aide|Hilfe|Ajuda",
  status:
    "Состояние сервисов|Service status|Estado del servicio|État des services|Dienststatus|Estado dos serviços",
  login: "Войти|Sign in|Iniciar sesión|Se connecter|Anmelden|Entrar",
  register: "Начать работу|Get started|Empezar|Commencer|Loslegen|Começar",
  workspace:
    "Моё пространство|My workspace|Mi espacio|Mon espace|Mein Bereich|Meu espaço",
  menu: "Меню|Menu|Menú|Menu|Menü|Menu",
  hero: "Пульт для стримера. Место встречи для зрителей. Запускайте голосования, собирайте очередь и разыгрывайте награды прямо в эфире.|A console for creators. A meeting place for viewers. Run polls, line up players and give away rewards during your stream.|Una consola para creadores y un punto de encuentro para espectadores. Lanza encuestas, organiza colas y sortea premios en directo.|Une régie pour les créateurs et un lieu de rencontre pour le public. Lancez des votes, organisez les files et distribuez des récompenses en direct.|Ein Pult für Creator und ein Treffpunkt fürs Publikum. Starte Abstimmungen, organisiere Warteschlangen und verlose Preise im Stream.|Um painel para criadores e um ponto de encontro para o público. Faça enquetes, organize filas e sorteie prêmios ao vivo.",
  creatorTitle:
    "Ваш эфир под рукой.|Your stream at your fingertips.|Tu directo bajo control.|Votre direct à portée de main.|Dein Stream im Griff.|Sua live nas suas mãos.",
  viewerTitle:
    "Найдите свой эфир.|Find your next stream.|Encuentra tu próximo directo.|Trouvez votre prochain direct.|Finde deinen nächsten Stream.|Encontre sua próxima live.",
  featuresTitle:
    "Что происходит во время эфира|Inside a live session|Dentro de un directo|Au cœur du direct|Während eines Streams|Por dentro de uma live",
  creatorsDesc:
    "Откройте голосование в Live Console, отправьте зрителям ссылку и выведите результаты в OBS. Всё это привязано к вашему пространству.|Open a poll in Live Console, share its link with your audience and show the result in OBS, all from your workspace.|Abre una encuesta en Live Console, comparte el enlace y muestra el resultado en OBS desde tu espacio.|Lancez un vote dans Live Console, partagez le lien et affichez le résultat dans OBS depuis votre espace.|Starte eine Abstimmung in der Live Console, teile den Link und zeige das Ergebnis in OBS – direkt aus deinem Bereich.|Abra uma enquete no Live Console, compartilhe o link e mostre o resultado no OBS a partir do seu espaço.",
  viewersDesc:
    "Следите за любимыми сообществами. По ссылке стримера можно проголосовать, встать в очередь или участвовать в розыгрыше. После входа вы вернётесь к той же активности.|Follow your communities. Use the creator’s link to vote, join a queue or enter a draw. Signing in brings you back to the same activity.|Sigue tus comunidades. Usa el enlace del creador para votar, unirte a una cola o entrar en un sorteo. Tras iniciar sesión volverás a la actividad.|Suivez vos communautés. Le lien du créateur permet de voter, de rejoindre une file ou de participer à un tirage. Après la connexion, vous revenez à l’activité.|Folge deinen Communitys. Über den Link des Creators kannst du abstimmen, einer Warteschlange beitreten oder am Gewinnspiel teilnehmen. Nach der Anmeldung kehrst du zur Aktivität zurück.|Acompanhe suas comunidades. Use o link do criador para votar, entrar na fila ou participar de um sorteio. Após o login, você volta à atividade.",
  live: "В эфире|During the stream|Durante el directo|Pendant le direct|Während des Streams|Durante a live",
  after:
    "После эфира|After the stream|Tras el directo|Après le direct|Nach dem Stream|Depois da live",
  results:
    "Авторы видят подтверждённые участия в аналитике аудитории. Зрители получают выданные им награды в личном инвентаре.|Creators see confirmed participation in audience analytics. Viewers find their awarded items in their personal inventory.|Los creadores ven las participaciones confirmadas en sus informes. Los espectadores encuentran los premios asignados en su inventario.|Les créateurs retrouvent les participations confirmées dans leurs statistiques. Les spectateurs retrouvent leurs récompenses dans leur inventaire.|Creator sehen bestätigte Teilnahmen in der Analyse. Zuschauer finden ihre zugeteilten Preise im persönlichen Inventar.|Os criadores acompanham as participações confirmadas na análise de público. Os espectadores encontram os prêmios recebidos no inventário.",
  before:
    "До эфира|Before you go live|Antes del directo|Avant le direct|Vor dem Stream|Antes da live",
  prep: "Оформите страницу сообщества в Creator Studio. Подключите Twitch в своём пространстве, если планируете использовать чат.|Set up your community page in Creator Studio. Connect Twitch in your workspace to use chat features.|Prepara tu página en Creator Studio. Conecta Twitch en tu espacio para usar el chat.|Préparez votre page dans Creator Studio. Connectez Twitch à votre espace pour utiliser le chat.|Gestalte deine Community-Seite in Creator Studio. Verbinde Twitch in deinem Bereich, um den Chat zu nutzen.|Configure a página da comunidade no Creator Studio. Conecte a Twitch no seu espaço para usar o chat.",
  trust:
    "Проверка заявок|Entry review|Revisión de solicitudes|Vérification des demandes|Teilnahmen prüfen|Revisão de inscrições",
  trustDesc:
    "Protect показывает сигналы для проверки заявок. Решение о допуске остаётся за командой сообщества.|Protect surfaces signals for entry review. The community team makes the admission decision.|Protect muestra señales para revisar solicitudes. El equipo de la comunidad decide la admisión.|Protect signale les demandes à examiner. La décision revient à l’équipe de la communauté.|Protect zeigt Hinweise zur Prüfung von Teilnahmen. Das Community-Team entscheidet über die Zulassung.|O Protect mostra sinais para revisar inscrições. A equipe da comunidade decide quem participa.",
  preview:
    "Экран тестового сообщества|Test community screen|Pantalla de comunidad de prueba|Écran d’une communauté de test|Ansicht einer Test-Community|Tela de uma comunidade de teste",
  priceDesc:
    "Лимиты действуют для одного пространства. Платные тарифы показаны по каталогу тестовой оплаты. Коммерческие платежи пока недоступны.|Limits apply to one workspace. Paid prices come from the sandbox catalog. Live payments are currently unavailable.|Los límites se aplican por espacio. Los precios proceden del catálogo de pruebas. Los pagos reales aún no están disponibles.|Les limites s’appliquent par espace. Les prix proviennent du catalogue de test. Les paiements réels sont indisponibles.|Die Limits gelten pro Bereich. Die Preise stammen aus dem Testkatalog. Echte Zahlungen sind derzeit nicht verfügbar.|Os limites valem por espaço. Os preços vêm do catálogo de teste. Os pagamentos reais ainda não estão disponíveis.",
  plan: "Тариф|Plan|Plan|Offre|Tarif|Plano",
  monthly:
    "Цена в месяц|Monthly price|Precio mensual|Prix mensuel|Monatspreis|Preço mensal",
  activities:
    "Активности в месяц|Activities per month|Actividades al mes|Activités par mois|Aktivitäten pro Monat|Atividades por mês",
  seats:
    "Места в команде|Team seats|Miembros del equipo|Places dans l’équipe|Teamplätze|Vagas na equipe",
  reports:
    "Расширенные отчёты|Advanced reports|Informes avanzados|Rapports avancés|Erweiterte Berichte|Relatórios avançados",
  yes: "Включено|Included|Incluido|Inclus|Enthalten|Incluído",
  no: "Базовые|Basic|Básicos|De base|Basis|Básicos",
  unset:
    "Не задано|Unspecified|Sin definir|Non défini|Nicht festgelegt|Não definido",
  twitch:
    "Вход через Twitch подтверждает профиль зрителя. Разрешения для чтения и отправки сообщений запрашиваются отдельно в интеграциях канала.|Twitch sign-in confirms the viewer’s profile. Channel integrations request permission to read and send chat messages separately.|El acceso con Twitch confirma el perfil. Los permisos de chat se solicitan por separado en las integraciones del canal.|La connexion Twitch confirme le profil du spectateur. Les droits de lecture et d’envoi de messages sont demandés séparément dans les intégrations.|Die Twitch-Anmeldung bestätigt das Zuschauerprofil. Lese- und Schreibrechte für den Chat werden separat in den Kanalintegrationen angefragt.|O login com a Twitch confirma o perfil do espectador. As permissões de chat são solicitadas separadamente nas integrações do canal.",
  obs: "Добавьте ссылку оверлея как источник «Браузер» в OBS, чтобы показывать ход активности в эфире.|Add your overlay URL as a Browser Source in OBS to show activity progress on stream.|Añade el enlace del overlay como fuente de navegador en OBS para mostrar la actividad en directo.|Ajoutez l’URL de l’overlay comme source navigateur dans OBS pour afficher l’activité en direct.|Füge die Overlay-URL als Browserquelle in OBS hinzu, um die Aktivität im Stream zu zeigen.|Adicione o link do overlay como fonte de navegador no OBS para exibir a atividade na live.",
  aboutDesc:
    "Backstage объединяет рабочее пространство стримера и зрительские сообщества. Один аккаунт позволяет вести собственный эфир и участвовать в активностях других авторов.|Backstage connects a creator’s workspace with viewer communities. One account lets you host your own stream and take part in other creators’ activities.|Backstage conecta el espacio del creador con sus comunidades. Con una cuenta puedes organizar tu directo y participar en las actividades de otros creadores.|Backstage relie l’espace des créateurs à leurs communautés. Un seul compte permet d’animer son direct et de participer aux activités d’autres créateurs.|Backstage verbindet den Arbeitsbereich von Creatorn mit ihren Communitys. Mit einem Konto kannst du eigene Streams moderieren und bei anderen teilnehmen.|O Backstage conecta o espaço do criador às comunidades. Com uma conta você organiza sua live e participa das atividades de outros criadores.",
  reset:
    "Восстановить пароль|Reset password|Restablecer contraseña|Réinitialiser le mot de passe|Passwort zurücksetzen|Redefinir senha",
  security:
    "Управлять способами входа|Manage sign-in methods|Gestionar métodos de acceso|Gérer les modes de connexion|Anmeldemethoden verwalten|Gerir formas de acesso",
  sources:
    "Настроить интеграции|Set up integrations|Configurar integraciones|Configurer les intégrations|Integrationen einrichten|Configurar integrações",
  db: "Подключение к базе данных|Database connection|Conexión a la base de datos|Connexion à la base de données|Datenbankverbindung|Conexão com o banco de dados",
  up: "Отвечает|Responding|Responde|Répond|Antwortet|Respondendo",
  down: "Нет ответа|No response|Sin respuesta|Aucune réponse|Keine Antwort|Sem resposta",
  now: "Проверено при открытии страницы|Checked when this page opened|Comprobado al abrir la página|Vérifié à l’ouverture de la page|Beim Öffnen der Seite geprüft|Verificado ao abrir a página",
  skip: "К содержанию|Skip to content|Saltar al contenido|Aller au contenu|Zum Inhalt|Ir para o conteúdo",
} as const;

export type PublicKey = keyof typeof labels;
export const publicText = (lang: Language) => (key: PublicKey) =>
  labels[key].split("|")[languages.indexOf(lang)];
