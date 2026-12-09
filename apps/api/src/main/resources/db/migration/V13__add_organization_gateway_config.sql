ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS gateway_provider VARCHAR(30),
    ADD COLUMN IF NOT EXISTS gateway_config_encrypted TEXT;
