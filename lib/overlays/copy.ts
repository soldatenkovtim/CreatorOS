import { languages, type Language } from "../i18n/locale";
const strings = {
  paused: "Пауза|Paused|En pausa|En pause|Pausiert|Em pausa",
  scheduled: "Запланировано|Scheduled|Programado|Programmé|Geplant|Agendado",
  closed:
    "Приём закрыт|Entries closed|Entradas cerradas|Inscriptions closes|Teilnahme geschlossen|Inscrições encerradas",
  resolving:
    "Выбор победителя|Drawing|Sorteando|Tirage en cours|Auslosung|Sorteando",

  advanced:
    "Дополнительные настройки|Advanced settings|Ajustes avanzados|Réglages avancés|Erweiterte Einstellungen|Opções avançadas",
  sources: "Источники|Sources|Fuentes|Sources|Quellen|Fontes",
  add: "Новый источник|New source|Nueva fuente|Nouvelle source|Neue Quelle|Nova fonte",
  publish: "Опубликовать|Publish|Publicar|Publier|Veröffentlichen|Publicar",
  live: "Опубликовано|Published|Publicado|Publié|Veröffentlicht|Publicado",
  changed:
    "Изменено в другой вкладке. Обновите редактор.|Changed in another tab. Reload the editor.|Actualizado en otra pestaña. Recarga el editor.|Modifié dans un autre onglet. Rechargez la page.|In einem anderen Tab geändert. Editor neu laden.|Alterado em outra aba. Recarregue o editor.",
  unavailable:
    "Не удалось сохранить. Проверьте соединение и права доступа.|Could not save. Check your connection and permissions.|No se pudo guardar. Comprueba tu conexión y permisos.|Échec de l’enregistrement. Vérifiez la connexion et les droits.|Speichern fehlgeschlagen. Verbindung und Rechte prüfen.|Falha ao salvar. Confira a conexão e o acesso.",
  revoke:
    "Отозвать ссылку|Revoke link|Revocar enlace|Révoquer le lien|Link widerrufen|Revogar link",
  confirm:
    "Удалить источник и отключить его адрес в OBS?|Delete the source and disable its OBS link?|¿Eliminar la fuente y desactivar su enlace OBS?|Supprimer la source et désactiver son lien OBS ?|Quelle löschen und ihren OBS-Link deaktivieren?|Excluir a fonte e desativar seu link do OBS?",
  title:
    "Имя источника|Source name|Nombre de fuente|Nom de la source|Quellenname|Nome da fonte",
  bind: "Привязка|Binding|Vinculación|Association|Bindung|Vínculo",
  kind: "Тип активности|Activity type|Tipo de actividad|Type d’activité|Aktivitätstyp|Tipo de atividade",
  activity: "Активность|Activity|Actividad|Activité|Aktivität|Atividade",
  auto: "Текущая активность|Current activity|Actividad actual|Activité en cours|Aktuelle Aktivität|Atividade atual",
  poll: "Голосование|Poll|Encuesta|Sondage|Umfrage|Enquete",
  queue: "Очередь|Queue|Cola|File|Warteschlange|Fila",
  roulette: "Рулетка|Roulette|Ruleta|Roulette|Roulette|Roleta",
  giveaway: "Розыгрыш|Giveaway|Sorteo|Tirage|Verlosung|Sorteio",
  format: "Холст|Canvas|Lienzo|Canevas|Leinwand|Tela",
  theme: "Тема|Theme|Tema|Thème|Thema|Tema",
  position: "Положение|Placement|Posición|Position|Position|Posição",
  top: "Сверху|Top|Arriba|Haut|Oben|Topo",
  center: "По центру|Centre|Centro|Centre|Mitte|Centro",
  bottom: "Снизу|Bottom|Abajo|Bas|Unten|Base",
  accent: "Акцент|Accent|Acento|Accent|Akzent|Destaque",
  style: "Оформление|Appearance|Apariencia|Apparence|Darstellung|Aparência",
  scale:
    "Размер текста|Text size|Tamaño del texto|Taille du texte|Textgröße|Tamanho do texto",
  opacity:
    "Плотность фона|Background opacity|Opacidad del fondo|Opacité du fond|Deckkraft|Opacidade do fundo",
  padding: "Поля|Inset|Margen|Marge|Innenabstand|Margem",
  timer: "Таймер|Timer|Temporizador|Minuteur|Timer|Temporizador",
  brand:
    "Логотип канала|Channel logo|Logo del canal|Logo de la chaîne|Kanallogo|Logo do canal",
  wheel: "Колесо|Wheel|Rueda|Roue|Rad|Roda",
  strip: "Лента|Strip|Cinta|Bande|Band|Faixa",
  preview: "Предпросмотр|Preview|Vista previa|Aperçu|Vorschau|Prévia",
  waiting: "Ожидание|Waiting|Espera|Attente|Warten|Aguardando",
  active: "В эфире|Live|En directo|En direct|Live|Ao vivo",
  result: "Результат|Result|Resultado|Résultat|Ergebnis|Resultado",
  voteTitle:
    "Что слушаем дальше?|What should we play next?|¿Qué escuchamos ahora?|Que joue-t-on ensuite ?|Was spielen wir als Nächstes?|O que vamos ouvir agora?",
  people:
    "Участники|Participants|Participantes|Participants|Teilnehmer|Participantes",
  background:
    "Тестовый фон|Test background|Fondo de prueba|Fond de test|Testhintergrund|Fundo de teste",
  sample:
    "Тестовые данные|Sample data|Datos de prueba|Données de test|Testdaten|Dados de teste",
  copy: "Копировать ссылку|Copy link|Copiar enlace|Copier le lien|Link kopieren|Copiar link",
  copied:
    "Ссылка скопирована|Link copied|Enlace copiado|Lien copié|Link kopiert|Link copiado",
  instructions:
    "Добавьте в OBS источник «Браузер», вставьте ссылку и укажите размер холста.|Add a Browser Source in OBS, paste the URL and set the canvas dimensions.|Añade una fuente de navegador en OBS, pega la URL y ajusta el tamaño.|Ajoutez une source Navigateur dans OBS, collez le lien et réglez les dimensions.|Browserquelle in OBS hinzufügen, URL einfügen und Leinwandgröße einstellen.|Adicione uma fonte de navegador no OBS, cole o link e ajuste as dimensões.",
  clock:
    "Формат таймера|Clock format|Formato de tiempo|Format du minuteur|Zeitformat|Formato do tempo",
  motion: "Анимация|Motion|Animación|Animation|Animation|Animação",
  font: "Шрифт|Typeface|Tipografía|Police|Schrift|Fonte",
  zoom: "Масштаб|Zoom|Zoom|Zoom|Zoom|Zoom",
  play: "Проверить анимацию|Test animation|Probar animación|Tester l’animation|Animation testen|Testar animação",
  empty:
    "Активность ещё не началась|Waiting for an activity|Esperando una actividad|En attente d’une activité|Warten auf eine Aktivität|Aguardando atividade",
  winner: "Победители|Winners|Ganadores|Gagnants|Gewinner|Vencedores",
  usage:
    "Опубликованные источники|Published sources|Fuentes publicadas|Sources publiées|Veröffentlichte Quellen|Fontes publicadas",
  choose:
    "Отменить неопубликованные изменения и сменить источник?|Discard unpublished changes and switch sources?|¿Descartar cambios y cambiar de fuente?|Abandonner les modifications et changer de source ?|Unveröffentlichte Änderungen verwerfen und Quelle wechseln?|Descartar alterações e trocar de fonte?",
} as const;
export type Word = keyof typeof strings;
export function words(lang: Language) {
  return (k: Word) => strings[k].split("|")[languages.indexOf(lang)];
}
