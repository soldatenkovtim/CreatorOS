import { languages, type Language } from "../i18n/locale";
const copy = {
  channel: "Разрешения канала Twitch|Twitch channel permissions|Permisos del canal de Twitch|Autorisations de la chaîne Twitch|Berechtigungen des Twitch-Kanals|Permissões do canal Twitch",
  reviewChannel: "Настроить интеграцию канала|Manage channel integration|Gestionar la integración del canal|Gérer l’intégration de la chaîne|Kanalintegration verwalten|Gerir integração do canal",
  checkMail: "Откройте ссылку из письма в браузере, где вы вошли в Backstage.|Open the email link in the browser where you signed in to Backstage.|Abre el enlace en el navegador donde iniciaste sesión en Backstage.|Ouvrez le lien dans le navigateur où vous êtes connecté à Backstage.|Öffne den E-Mail-Link in dem Browser, in dem du bei Backstage angemeldet bist.|Abra o link no navegador em que entrou no Backstage.",
  login:
    "Войти в Backstage|Welcome back|Te damos la bienvenida|Bon retour|Willkommen zurück|Boas-vindas de volta",
  register:
    "Создать аккаунт|Create an account|Crear una cuenta|Créer un compte|Konto erstellen|Criar conta",
  twitch:
    "Продолжить с Twitch|Continue with Twitch|Continuar con Twitch|Continuer avec Twitch|Mit Twitch fortfahren|Continuar com Twitch",
  unavailable:
    "Вход через Twitch временно недоступен|Twitch sign-in is currently unavailable|El acceso con Twitch no está disponible|La connexion Twitch est indisponible|Twitch-Anmeldung derzeit nicht verfügbar|O acesso com Twitch está indisponível",
  or: "или по email|or with email|o con tu correo|ou par e-mail|oder per E-Mail|ou por e-mail",
  email:
    "Электронная почта|Email address|Correo electrónico|Adresse e-mail|E-Mail-Adresse|E-mail",
  password: "Пароль|Password|Contraseña|Mot de passe|Passwort|Senha",
  nickname:
    "Как вас называть?|Display name|Nombre visible|Nom affiché|Anzeigename|Nome de exibição",
  newPassword:
    "Новый пароль · от 10 символов|New password · at least 10 characters|Nueva contraseña · mínimo 10 caracteres|Nouveau mot de passe · 10 caractères minimum|Neues Passwort · mindestens 10 Zeichen|Nova senha · mínimo de 10 caracteres",
  show: "Показать пароль|Show password|Mostrar contraseña|Afficher le mot de passe|Passwort anzeigen|Mostrar senha",
  hide: "Скрыть пароль|Hide password|Ocultar contraseña|Masquer le mot de passe|Passwort verbergen|Ocultar senha",
  forgot:
    "Забыли пароль?|Forgot password?|¿Olvidaste tu contraseña?|Mot de passe oublié ?|Passwort vergessen?|Esqueceu a senha?",
  enter: "Войти|Sign in|Iniciar sesión|Se connecter|Anmelden|Entrar",
  back: "Вернуться ко входу|Back to sign-in|Volver al inicio de sesión|Retour à la connexion|Zurück zur Anmeldung|Voltar para o login",
  noAccount:
    "Впервые здесь?|New here?|¿Primera vez aquí?|Première visite ?|Neu hier?|Primeira vez aqui?",
  hasAccount:
    "Уже есть аккаунт?|Already have an account?|¿Ya tienes cuenta?|Déjà un compte ?|Schon registriert?|Já tem uma conta?",
  resetTitle:
    "Восстановить пароль|Reset password|Restablecer contraseña|Réinitialiser le mot de passe|Passwort zurücksetzen|Redefinir senha",
  send: "Отправить ссылку|Send link|Enviar enlace|Envoyer le lien|Link senden|Enviar link",
  sent: "Если адрес подходит, на него придёт письмо со ссылкой.|If the address is eligible, a link will arrive by email.|Si la dirección corresponde, recibirás un enlace por correo.|Si l’adresse est éligible, vous recevrez un lien par e-mail.|Wenn die Adresse berechtigt ist, kommt der Link per E-Mail.|Se o endereço for elegível, você receberá um link por e-mail.",
  mailBody:
    "Откройте ссылку в течение 30 минут. Если вы её не запрашивали, проигнорируйте письмо.|Open this link within 30 minutes. If you did not request it, ignore this email.|Abre el enlace en 30 minutos. Si no lo solicitaste, ignora el correo.|Ouvrez ce lien sous 30 minutes. Ignorez ce message si vous ne l’avez pas demandé.|Öffne diesen Link innerhalb von 30 Minuten. Falls du ihn nicht angefordert hast, ignoriere die E-Mail.|Abra o link em até 30 minutos. Se não o solicitou, ignore este e-mail.",
  mailOff:
    "Доставка писем временно недоступна.|Email delivery is currently unavailable.|El envío de correo no está disponible.|L’envoi d’e-mails est indisponible.|E-Mail-Versand momentan nicht verfügbar.|O envio de e-mail está indisponível.",
  verify:
    "Подтвердить почту|Verify email|Verificar correo|Confirmer l’adresse|E-Mail bestätigen|Confirmar e-mail",
  verified:
    "Адрес подтверждён|Email verified|Correo verificado|Adresse confirmée|E-Mail bestätigt|E-mail confirmado",
  unverified:
    "Адрес не подтверждён|Email unverified|Correo sin verificar|Adresse non confirmée|E-Mail unbestätigt|E-mail não confirmado",
  invalid:
    "Ссылка недействительна или истекла. Запросите новую.|This link is invalid or expired. Request a new one.|El enlace no es válido o ha caducado. Solicita otro.|Ce lien est invalide ou expiré. Demandez-en un autre.|Link ungültig oder abgelaufen. Fordere einen neuen an.|O link é inválido ou expirou. Solicite outro.",
  security:
    "Вход и безопасность|Sign-in and security|Acceso y seguridad|Connexion et sécurité|Anmeldung und Sicherheit|Acesso e segurança",
  change:
    "Изменить пароль|Change password|Cambiar contraseña|Changer le mot de passe|Passwort ändern|Alterar senha",
  link: "Подключить Twitch|Link Twitch|Vincular Twitch|Associer Twitch|Twitch verknüpfen|Vincular Twitch",
  unlink:
    "Отвязать Twitch|Unlink Twitch|Desvincular Twitch|Dissocier Twitch|Twitch trennen|Desvincular Twitch",
  add: "Добавить вход по почте|Add email sign-in|Añadir acceso por correo|Ajouter la connexion par e-mail|E-Mail-Anmeldung hinzufügen|Adicionar acesso por e-mail",
  unlinkHint:
    "Для отключения подтвердите почту и введите пароль.|Verify your email and enter your password to unlink.|Verifica tu correo e introduce tu contraseña para desvincular.|Confirmez votre adresse et saisissez votre mot de passe pour dissocier Twitch.|Bestätige deine E-Mail und gib zum Trennen dein Passwort ein.|Confirme seu e-mail e digite a senha para desvincular.",
  scope:
    "Только подтверждение личности. Доступ к чату настраивается в интеграциях канала.|Identity only. Chat permissions are managed in channel integrations.|Solo identidad. Los permisos de chat se gestionan en las integraciones del canal.|Identité uniquement. Les droits du chat se gèrent dans les intégrations de la chaîne.|Nur Identität. Chat-Rechte werden in den Kanalintegrationen verwaltet.|Apenas identidade. As permissões de chat são geridas nas integrações do canal.",
  sessions:
    "Активные сессии|Active sessions|Sesiones activas|Sessions actives|Aktive Sitzungen|Sessões ativas",
  revoke:
    "Завершить другие сессии|Sign out other sessions|Cerrar otras sesiones|Fermer les autres sessions|Andere Sitzungen beenden|Encerrar outras sessões",
  done: "Готово|Done|Listo|Terminé|Erledigt|Concluído",
  wait: "Подождите…|Please wait…|Espera…|Patientez…|Bitte warten…|Aguarde…",
  failed:
    "Не удалось выполнить действие. Попробуйте ещё раз.|Could not complete the request. Try again.|No se pudo completar. Inténtalo de nuevo.|Impossible de terminer. Réessayez.|Vorgang fehlgeschlagen. Bitte erneut versuchen.|Não foi possível concluir. Tente novamente.",
  wrong:
    "Проверьте адрес и пароль.|Check your email and password.|Comprueba el correo y la contraseña.|Vérifiez votre adresse et votre mot de passe.|Prüfe E-Mail-Adresse und Passwort.|Confira o e-mail e a senha.",
  busy: "Слишком много попыток. Попробуйте позже.|Too many attempts. Try later.|Demasiados intentos. Inténtalo luego.|Trop de tentatives. Réessayez plus tard.|Zu viele Versuche. Bitte später versuchen.|Muitas tentativas. Tente mais tarde.",
  cancelled:
    "Вход через Twitch отменён.|Twitch sign-in was cancelled.|Se canceló el acceso con Twitch.|Connexion Twitch annulée.|Twitch-Anmeldung abgebrochen.|O acesso com Twitch foi cancelado.",
  conflict:
    "Эта привязка уже используется. Войдите в исходный аккаунт, подтвердите запасной способ входа и отключите Twitch перед новой привязкой.|This connection is in use. Sign in to the original account, verify another sign-in method and unlink Twitch before linking again.|Esta conexión está en uso. Accede a la cuenta original, verifica otro método y desvincula Twitch antes de continuar.|Cette liaison est utilisée. Connectez-vous au compte d’origine, vérifiez un autre accès et dissociez Twitch avant de le réassocier.|Diese Verbindung wird verwendet. Melde dich im ursprünglichen Konto an, bestätige eine weitere Anmeldemethode und trenne Twitch vor dem erneuten Verknüpfen.|Esta conexão está em uso. Entre na conta original, verifique outro método de acesso e desvincule Twitch antes de vincular novamente.",
  welcome:
    "Куда отправимся?|Where to next?|¿Adónde vamos?|Où souhaitez-vous aller ?|Wohin geht’s?|Para onde vamos?",
  creator:
    "Я стример · открыть Creator Workspace|I stream · open Creator Workspace|Transmito · abrir Creator Workspace|Je streame · ouvrir Creator Workspace|Ich streame · Creator Workspace öffnen|Faço lives · abrir Creator Workspace",
  viewer:
    "Я зритель · открыть Viewer Hub|I watch · open Viewer Hub|Soy espectador · abrir Viewer Hub|Je regarde · ouvrir Viewer Hub|Ich schaue zu · Viewer Hub öffnen|Sou espectador · abrir Viewer Hub",
  language: "Язык|Language|Idioma|Langue|Sprache|Idioma",
  privacy:
    "Конфиденциальность|Privacy|Privacidad|Confidentialité|Datenschutz|Privacidade",
} as const;
export type AuthKey = keyof typeof copy;
export const authText = (lang: Language) => (k: AuthKey) =>
  copy[k].split("|")[languages.indexOf(lang)];
