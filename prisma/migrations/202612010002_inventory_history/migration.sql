ALTER TABLE prize ALTER COLUMN reward_id DROP NOT NULL;
ALTER TABLE prize ADD COLUMN original_title text;
ALTER TABLE prize ADD COLUMN original_kind text;
ALTER TABLE prize DROP CONSTRAINT prize_reward_id_fkey;
ALTER TABLE prize ADD CONSTRAINT prize_reward_id_fkey FOREIGN KEY (reward_id) REFERENCES reward(id) ON DELETE SET NULL;

-- The creator can delete the workspace while winners retain their own inventory.
CREATE FUNCTION preserve_awarded_inventory() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM prize WHERE reward_id=OLD.id AND awarded IS NULL;
  UPDATE prize SET original_title=OLD.title, original_kind=OLD.kind WHERE reward_id=OLD.id;
  RETURN OLD;
END $$;
CREATE TRIGGER reward_inventory_history BEFORE DELETE ON reward
FOR EACH ROW EXECUTE FUNCTION preserve_awarded_inventory();
