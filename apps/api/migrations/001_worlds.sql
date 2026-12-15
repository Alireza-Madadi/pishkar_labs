CREATE TABLE IF NOT EXISTS labs_worlds (
  owner text NOT NULL,
  world_id varchar(64) NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  snapshot jsonb NOT NULL,
  PRIMARY KEY (owner, world_id)
);
