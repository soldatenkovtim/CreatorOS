-- Erase the viewer's identifying data without breaking the historical result/award links.
CREATE FUNCTION anonymize_live_participation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE live_entry SET name='Удалённый участник', account_id=NULL,
 identity_key='removed:' || id, status='rejected',reason='Аккаунт удалён'
 WHERE identity_key='twitch:' || OLD.twitch_id;
 RETURN OLD;
END $$;
CREATE TRIGGER erase_live_twitch_identity BEFORE DELETE ON twitch_identity
 FOR EACH ROW EXECUTE FUNCTION anonymize_live_participation();
CREATE INDEX live_entry_control_list ON live_entry(session_id,created DESC,id);
