ALTER TABLE user_account ADD COLUMN display_name varchar(80);
ALTER TABLE user_account ADD COLUMN email_verified_at timestamptz;
-- No row means registration is closed. Configure only after Resend verifies the domain.
CREATE TABLE signup_sender (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    sender_email varchar(254) NOT NULL
);
