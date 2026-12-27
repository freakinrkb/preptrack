-- Match the per-question metadata lookup, including its ordering.
CREATE INDEX source_item_active_question_idx
    ON source_item (content_item_id, external_key) WHERE active;
