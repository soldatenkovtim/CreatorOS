import { languages, type Language } from "../i18n/locale";
const words = {
  search:
    "Поиск и команды|Search and commands|Buscar y ejecutar|Recherche et commandes|Suche und Befehle|Pesquisa e comandos",
  empty:
    "Ничего не найдено|No results|Sin resultados|Aucun résultat|Keine Ergebnisse|Sem resultados",
  actions: "Действия|Actions|Acciones|Actions|Aktionen|Ações",
  close: "Закрыть|Close|Cerrar|Fermer|Schließen|Fechar",
  recent:
    "Недавно открытые|Recently opened|Recientes|Récemment ouverts|Zuletzt geöffnet|Recentes",
  you: "Вы|You|Tú|Vous|Du|Você",
  demo: "Демонстрация|Demo|Demostración|Démonstration|Demo|Demonstração",
  sandbox:
    "Изменения видны только в этой вкладке.|Changes stay in this tab.|Los cambios solo se ven en esta pestaña.|Les changements restent dans cet onglet.|Änderungen bleiben in diesem Tab.|As alterações ficam nesta aba.",
  creator:
    "Я веду эфир|I host|Soy creador|Je présente|Ich moderiere|Eu apresento",
  viewer:
    "Я зритель|I watch|Soy espectador|Je regarde|Ich schaue zu|Eu assisto",
  poll: "Голосование|Poll|Encuesta|Sondage|Umfrage|Enquete",
  question:
    "Как продолжить эфир?|What should we play next?|¿Cómo seguimos?|Que jouer ensuite ?|Was spielen wir als Nächstes?|Como seguimos?",
  a: "Живой сет|Live set|Set en vivo|Set live|Live-Set|Set ao vivo",
  b: "Записи слушателей|Listener tracks|Temas de oyentes|Titres des auditeurs|Tracks der Zuhörer|Faixas dos ouvintes",
  launch:
    "Начать голосование|Start poll|Abrir encuesta|Ouvrir le sondage|Umfrage starten|Abrir enquete",
  vote: "Проголосовать|Vote|Votar|Voter|Abstimmen|Votar",
  voted:
    "Голос учтён|Vote counted|Voto registrado|Vote enregistré|Stimme gezählt|Voto registrado",
  end: "Завершить голосование|End poll|Cerrar encuesta|Clore le sondage|Umfrage beenden|Encerrar enquete",
  reset: "Начать заново|Start over|Reiniciar|Recommencer|Neu starten|Reiniciar",
  draft: "Черновик|Draft|Borrador|Brouillon|Entwurf|Rascunho",
  open: "Идёт эфир|Live now|En directo|En direct|Live|Ao vivo",
  ended: "Завершено|Completed|Finalizado|Terminé|Beendet|Encerrado",
  join: "Создать аккаунт|Create account|Crear cuenta|Créer un compte|Konto erstellen|Criar conta",
  device:
    "Уведомления на этом устройстве|Notifications on this device|Notificaciones en este dispositivo|Notifications sur cet appareil|Mitteilungen auf diesem Gerät|Notificações neste dispositivo",
  pushBody:
    "Получайте уведомления о выигрыше и вызове из очереди.|Get notified about awards and queue calls.|Recibe avisos de premios y turnos.|Recevez les avis de gain et de passage en file.|Erhalte Mitteilungen über Gewinne und Aufrufe.|Receba avisos de prêmios e chamadas da fila.",
  off: "Недоступно в этой среде|Unavailable in this environment|No disponible en este entorno|Indisponible dans cet environnement|In dieser Umgebung nicht verfügbar|Indisponível neste ambiente",
  enable: "Включить|Enable|Activar|Activer|Aktivieren|Ativar",
  disable: "Выключить|Disable|Desactivar|Désactiver|Deaktivieren|Desativar",
  reward: "Награды|Awards|Premios|Récompenses|Gewinne|Prêmios",
  queue: "Очередь|Queue|Cola|File|Warteschlange|Fila",
  fail: "Не удалось сохранить. Проверьте разрешения браузера.|Could not save. Check browser permissions.|No se pudo guardar. Revisa los permisos.|Échec de l’enregistrement. Vérifiez les autorisations.|Speichern fehlgeschlagen. Browserrechte prüfen.|Falha ao salvar. Verifique as permissões.",
  diag: "Диагностика подключения|Connection diagnostics|Diagnóstico de conexión|Diagnostic de connexion|Verbindungsdiagnose|Diagnóstico da conexão",
  checked:
    "Последняя проверка|Last checked|Última comprobación|Dernière vérification|Zuletzt geprüft|Última verificação",
  retry: "Обновить|Refresh|Actualizar|Actualiser|Aktualisieren|Atualizar",
  share: "Поделиться|Share|Compartir|Partager|Teilen|Compartilhar",
  copied:
    "Ссылка скопирована|Link copied|Enlace copiado|Lien copié|Link kopiert|Link copiado",
} as const;
export type Word = keyof typeof words;
export function expText(lang: Language) {
  return (k: Word) => words[k].split("|")[languages.indexOf(lang)];
}
