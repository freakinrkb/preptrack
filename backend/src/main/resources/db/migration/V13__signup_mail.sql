-- Existing senders without a second credential continue using Resend.
ALTER TABLE signup_sender ADD COLUMN brevo_credential text;
CREATE TABLE signup_mail_budget (
    day date PRIMARY KEY,
    sent integer NOT NULL
);
