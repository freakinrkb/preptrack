package dev.preptrack.learning;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

@Service
public class QuestionPages {
    enum Sort { TITLE, TOPIC, EASY_FIRST, HARD_FIRST }
    enum Level { EASY, MEDIUM, HARD }

    private final JdbcTemplate jdbc;

    public QuestionPages(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    public List<Map<String,Object>> firstPage(String email) {
        return page(email,true,null,null,null,null,0,50,Sort.TITLE,null);
    }

    List<Map<String,Object>> page(String email, boolean includeDifficulty, String status,
                                  String company, String topic, String q, int page, int size, Sort sort, Level difficulty) {
        // Only build ranking expressions from constants. Bind all filter values separately.
        String level = """
            (SELECT upper(trim(src.raw_metadata_json->>'difficulty')) FROM source_item src
              WHERE src.content_item_id=ci.id AND src.active ORDER BY src.external_key LIMIT 1)
            """;
        String rank = switch (sort) {
            case TITLE -> "0::int";
            case TOPIC -> "(SELECT min(t.name) FROM content_topic ct JOIN topic t ON t.id=ct.topic_id WHERE ct.content_item_id=ci.id)";
            case EASY_FIRST -> "CASE "+level+" WHEN 'EASY' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'HARD' THEN 3 ELSE 4 END";
            case HARD_FIRST -> "CASE "+level+" WHEN 'HARD' THEN 1 WHEN 'MEDIUM' THEN 2 WHEN 'EASY' THEN 3 ELSE 4 END";
        };
        // Page the matching IDs before fetching source JSON, company names and topic tags.
        String sql="""
            WITH page_items AS MATERIALIZED (
                SELECT %s AS sort_key, ci.id, ci.display_title, ci.canonical_url, u.id AS uid,
                       pref.show_difficulty, coalesce(ls.status,'NOT_STARTED') AS status
                FROM catalogue_item ci
                JOIN user_account u ON u.email=?
                JOIN user_preference pref ON pref.user_id=u.id
                LEFT JOIN learning_state ls ON ls.content_item_id=ci.id AND ls.user_id=u.id
                WHERE ci.lifecycle='ACTIVE' AND ci.track='DSA'
                  AND EXISTS (SELECT 1 FROM source_item src WHERE src.content_item_id=ci.id AND src.active)
                  AND (CAST(? AS text) IS NULL OR EXISTS(SELECT 1 FROM content_company cc JOIN company c ON c.id=cc.company_id WHERE cc.content_item_id=ci.id AND c.slug=?))
                  AND (CAST(? AS text) IS NULL OR EXISTS(SELECT 1 FROM content_topic ct JOIN topic t ON t.id=ct.topic_id WHERE ct.content_item_id=ci.id AND t.slug=?))
                  AND (CAST(? AS text) IS NULL OR ci.display_title ILIKE ? OR ci.canonical_url ILIKE ?)
                  AND (CAST(? AS text) IS NULL OR coalesce(ls.status,'NOT_STARTED')=?)
                %s
                ORDER BY sort_key NULLS LAST,ci.display_title,ci.id LIMIT ? OFFSET ?
            )
            SELECT p.id, p.display_title AS title, p.canonical_url AS url, p.status,
                   CASE WHEN ? OR p.show_difficulty THEN si.raw_metadata_json->>'difficulty' END AS difficulty,
                   si.raw_metadata_json->>'frequency' AS frequency,
                   coalesce((SELECT json_agg(t.name ORDER BY t.name)::text FROM content_topic ct JOIN topic t ON t.id=ct.topic_id WHERE ct.content_item_id=p.id),'[]') AS topics,
                   coalesce((SELECT json_agg(c.name ORDER BY c.name)::text FROM content_company cc JOIN company c ON c.id=cc.company_id WHERE cc.content_item_id=p.id),'[]') AS companies,
                   EXISTS(SELECT 1 FROM bookmark b WHERE b.content_item_id=p.id AND b.user_id=p.uid) AS bookmarked
            FROM page_items p
            JOIN LATERAL (SELECT raw_metadata_json FROM source_item WHERE content_item_id=p.id AND active ORDER BY external_key LIMIT 1) si ON true
            ORDER BY p.sort_key NULLS LAST,p.display_title,p.id
            """.formatted(rank, difficulty==null ? "" : "AND "+level+"=?");
        String term=q==null||q.isBlank()?null:"%"+q.trim()+"%";
        var params = new java.util.ArrayList<Object>(java.util.Arrays.asList(email,company,company,topic,topic,term,term,term,status,status));
        if(difficulty!=null) params.add(difficulty.name());
        java.util.Collections.addAll(params,size,page*size,includeDifficulty);
        return jdbc.queryForList(sql,params.toArray());
    }

 }
