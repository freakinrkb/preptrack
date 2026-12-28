package dev.preptrack.identity;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties={"PREPTRACK_SIGNUP=true","RESEND_API_KEY=test-key","LECTURE_INBOX=owner@example.test","SPRING_DATASOURCE_PASSWORD=test-only-root-secret"})
@AutoConfigureMockMvc
class IdentityIsolationTest {
    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv().getOrDefault("PREPTRACK_TEST_DB_URL", "jdbc:postgresql://localhost:5432/preptrack_test"));
        registry.add("spring.datasource.username", () -> System.getenv().getOrDefault("PREPTRACK_TEST_DB_USER", "freakinrkb"));
        registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("PREPTRACK_TEST_DB_PASSWORD", ""));
    }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired SignupCodes codes;
    @Autowired PasswordEncoder encoder;

    @BeforeEach
    void seedAccounts() {
        jdbc.update("DELETE FROM design_workspace");
        jdbc.update("DELETE FROM learning_attempt");
        jdbc.update("DELETE FROM learning_state");
        jdbc.update("DELETE FROM bookmark");
        jdbc.update("DELETE FROM content_topic");
        jdbc.update("DELETE FROM content_company");
        jdbc.update("DELETE FROM source_item");
        jdbc.update("DELETE FROM content_item");
        jdbc.update("DELETE FROM topic");
        jdbc.update("DELETE FROM company");
        jdbc.update("DELETE FROM lecture_access");
        jdbc.update("DELETE FROM audit_event");
        jdbc.update("DELETE FROM signup_sender");
        jdbc.update("DELETE FROM invite");
        jdbc.update("DELETE FROM user_preference");
        jdbc.update("DELETE FROM user_account");
        createAccount("one@example.test", "first-password-123", "USER");
        createAccount("two@example.test", "second-password-456", "USER");
        jdbc.update("INSERT INTO content_item(track,kind,canonical_title,canonical_url) VALUES ('DSA','QUESTION','Two Sum','https://leetcode.com/problems/two-sum')");
        jdbc.update("INSERT INTO company(name,slug) VALUES ('Amazon','amazon')");
        UUIDs ids=jdbc.query("SELECT id FROM content_item WHERE canonical_url='https://leetcode.com/problems/two-sum'",rs->{rs.next();return new UUIDs(rs.getObject(1,java.util.UUID.class));});
        var sourceId=jdbc.queryForObject("SELECT id FROM source WHERE slug='leetcode-company-wise-problems'",java.util.UUID.class);
        var companyId=jdbc.queryForObject("SELECT id FROM company WHERE slug='amazon'",java.util.UUID.class);
        var sourceItemId=jdbc.queryForObject("INSERT INTO source_item(source_id,external_key,content_item_id,raw_metadata_json) VALUES (?, 'Amazon/5. All.csv/two-sum', ?, '{\"difficulty\":\"EASY\",\"topics\":[\"Array\",\"Hash Table\"]}'::jsonb) RETURNING id",java.util.UUID.class,sourceId,ids.contentId());
        jdbc.update("INSERT INTO content_company(content_item_id,company_id,evidence_source_item_id) VALUES (?,?,?)",ids.contentId(),companyId,sourceItemId);
        jdbc.update("INSERT INTO topic(name,slug) VALUES ('Array','array'),('Hash Table','hash-table')");
        jdbc.update("INSERT INTO content_topic(content_item_id,topic_id) SELECT ?,id FROM topic",ids.contentId());
    }

    @Test
    void privateEndpointsRejectAnonymousRequests() throws Exception {
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/preferences").with(csrf())
            .contentType("application/json")
            .content("{\"showDifficulty\":true,\"timezone\":\"Asia/Kolkata\",\"theme\":\"dark\"}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void eachSessionReadsAndChangesOnlyItsOwnPreferences() throws Exception {
        MvcResult one = login("one@example.test", "first-password-123");
        MvcResult two = login("two@example.test", "second-password-456");

        mvc.perform(withSession(one, get("/api/auth/me")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.email").value("one@example.test"));
        mvc.perform(withSession(two, get("/api/auth/me")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.email").value("two@example.test"));

        mvc.perform(withSession(one, post("/api/auth/preferences"))
            .with(csrf()).contentType("application/json")
            .content("{\"showDifficulty\":true,\"timezone\":\"Asia/Kolkata\",\"theme\":\"dark\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.showDifficulty").value(true));

        mvc.perform(withSession(two, get("/api/auth/me")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.showDifficulty").value(false));
    }

    @Test
    void anonymousBootstrapAndAuthenticatedOverviewAreSeparated() throws Exception {
        mvc.perform(get("/api/auth/session")).andExpect(status().isOk())
            .andExpect(jsonPath("$.csrf.token").isNotEmpty())
            .andExpect(jsonPath("$.user").doesNotExist())
            .andExpect(jsonPath("$.signupEnabled").value(false));
        mvc.perform(get("/api/learning/overview")).andExpect(status().isUnauthorized());
        var result=mvc.perform(post("/api/auth/login?start=true").with(csrf()).contentType("application/json")
            .content("""
                {"email":"one@example.test","password":"first-password-123"}
                """)).andExpect(status().isOk())
            .andExpect(jsonPath("$.firstQuestions[0].title").value("Two Sum")).andReturn();
        mvc.perform(withSession(result,get("/api/auth/session")))
            .andExpect(jsonPath("$.user.email").value("one@example.test"));
        mvc.perform(withSession(result,get("/api/learning/overview")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.counts.completed").value(0))
            .andExpect(jsonPath("$.companies[0].total").value(1))
            .andExpect(jsonPath("$.activity.days.length()").value(7));
    }

    @Test
    void adminInviteEndpointRejectsRegularUsers() throws Exception {
        MvcResult user = login("one@example.test", "first-password-123");
        mvc.perform(withSession(user, post("/api/auth/admin/invites"))
            .with(csrf()).contentType("application/json").content("{\"email\":\"new@example.test\"}"))
            .andExpect(status().isForbidden());
    }

    @Test
    void learnerCanToggleMetadataWithoutChangingTheSavedPreference() throws Exception {
        var learner=login("two@example.test","second-password-456");
        mvc.perform(withSession(learner,get("/api/catalog/questions?includeDifficulty=true&company=amazon&status=NOT_STARTED")))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].difficulty").value("EASY"));
        mvc.perform(withSession(learner,get("/api/catalog/questions?company=amazon")))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].difficulty").doesNotExist());
    }

    @Test
    void designDraftsCompletionAndReviewsArePrivateAcrossTracks() throws Exception {
        var learner = login("one@example.test","first-password-123");
        var peer = login("two@example.test","second-password-456");
        for (String track : java.util.List.of("SYSTEM_DESIGN", "LLD")) {
            var id = jdbc.queryForObject("""
                INSERT INTO content_item(track,kind,canonical_title,canonical_url)
                VALUES (?,?,'Sample design',?) RETURNING id
                """, java.util.UUID.class,track,track.equals("LLD")?"CASE_STUDY":"EXERCISE","https://example.test/"+track);
            jdbc.update("""
                INSERT INTO source_item(source_id,external_key,content_item_id,raw_metadata_json)
                SELECT id,?,?,'{}'::jsonb FROM source WHERE slug=?
                """,track,id,track.equals("LLD")?"the-weekend-dev-lld":"system-design-primer");
            String library = "/api/design/library?track="+track;
            String workspace = "/api/design/items/"+id+"/workspace";
            String reviews = "/api/learning/reviews?track="+track;
            mvc.perform(withSession(learner,get(library))).andExpect(jsonPath("$[0].status").value("NOT_STARTED"));
            for (int step=0; step<3; step++) {
                boolean complete = step==1;
                mvc.perform(withSession(learner,put(workspace)).with(csrf()).contentType("application/json")
                    .content("""
                        {"responses":{"requirements":"Private notes"},"complete":%s,"confidence":4}
                        """.formatted(complete))).andExpect(status().isOk());
                if (complete) {
                    mvc.perform(withSession(learner,get(workspace)))
                        .andExpect(jsonPath("$.response.requirements").value("Private notes"))
                        .andExpect(jsonPath("$.confidence").value(4))
                        .andExpect(jsonPath("$.nextReviewAt").isNotEmpty());
                } else if (step==0) {
                    mvc.perform(withSession(learner,get(library))).andExpect(jsonPath("$[0].status").value("IN_PROGRESS"));
                }
            }
            mvc.perform(withSession(learner,get(library))).andExpect(jsonPath("$[0].status").value("COMPLETED"));
            mvc.perform(withSession(peer,get(library))).andExpect(jsonPath("$[0].status").value("NOT_STARTED"));
            mvc.perform(withSession(peer,get(workspace))).andExpect(jsonPath("$.response").isEmpty());
            mvc.perform(withSession(learner,get(reviews))).andExpect(jsonPath("$").isEmpty());
            jdbc.update("UPDATE learning_state SET next_review_at=now() WHERE content_item_id=?",id);
            mvc.perform(withSession(learner,get(reviews))).andExpect(jsonPath("$[0].id").value(id.toString()));
            mvc.perform(withSession(peer,get(reviews))).andExpect(jsonPath("$").isEmpty());
            mvc.perform(withSession(learner,post("/api/learning/items/"+id+"/review-date"))
                .with(csrf()).contentType("application/json").content("{\"days\":3}")).andExpect(status().isOk());
            mvc.perform(withSession(learner,get(reviews))).andExpect(jsonPath("$").isEmpty());
            jdbc.update("DELETE FROM design_workspace WHERE content_item_id=?",id);
        }
    }

    @Test
    void sortsBeforePagingAndCombinesDifficultyAndTopicFilters() throws Exception {
        var learner=login("one@example.test","first-password-123");
        for (String level : java.util.List.of("HARD","MEDIUM","UNKNOWN")) {
            var id=jdbc.queryForObject("""
                INSERT INTO content_item(track,kind,canonical_title,canonical_url)
                VALUES ('DSA','QUESTION',?,?) RETURNING id
                """,java.util.UUID.class,level,"https://example.test/"+level);
            jdbc.update("""
                INSERT INTO source_item(source_id,external_key,content_item_id,raw_metadata_json)
                SELECT id,?,?,jsonb_build_object('difficulty',?::text) FROM source WHERE slug='leetcode-company-wise-problems'
                """,level,id,level);
            jdbc.update("INSERT INTO content_topic(content_item_id,topic_id) SELECT ?,id FROM topic WHERE slug='hash-table'",id);
        }
        String url="/api/catalog/questions?includeDifficulty=true&";
        mvc.perform(withSession(learner,get(url+"sort=EASY_FIRST&size=2")))
            .andExpect(jsonPath("$[0].title").value("Two Sum")).andExpect(jsonPath("$[1].title").value("MEDIUM"));
        mvc.perform(withSession(learner,get(url+"sort=EASY_FIRST&size=2&page=1")))
            .andExpect(jsonPath("$[0].title").value("HARD")).andExpect(jsonPath("$[1].title").value("UNKNOWN"));
        mvc.perform(withSession(learner,get(url+"sort=HARD_FIRST")))
            .andExpect(jsonPath("$[0].title").value("HARD")).andExpect(jsonPath("$[3].title").value("UNKNOWN"));
        mvc.perform(withSession(learner,get(url+"sort=TOPIC"))).andExpect(jsonPath("$[0].title").value("Two Sum"));
        mvc.perform(withSession(learner,get(url+"difficulty=MEDIUM&topic=hash-table&status=NOT_STARTED")))
            .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].title").value("MEDIUM"));
        mvc.perform(withSession(learner,get(url+"difficulty=HARD&topic=array"))).andExpect(jsonPath("$").isEmpty());
        mvc.perform(withSession(learner,get("/api/catalog/topics"))).andExpect(jsonPath("$[1].slug").value("hash-table"));
        mvc.perform(withSession(learner,get(url+"sort=invalid"))).andExpect(status().isBadRequest());
    }

    @Test
    void topicBreakdownUsesLatestRatingOnceAndOnlyShowsMyCompletions() throws Exception {
        var one=login("one@example.test","first-password-123");
        var two=login("two@example.test","second-password-456");
        var first=jdbc.queryForObject("SELECT id FROM content_item WHERE canonical_title='Two Sum'",java.util.UUID.class);
        var second=jdbc.queryForObject("""
            INSERT INTO content_item(track,kind,canonical_title,canonical_url)
            VALUES ('DSA','QUESTION','Three Sum','https://example.test/three') RETURNING id
            """,java.util.UUID.class);
        jdbc.update("INSERT INTO content_topic(content_item_id,topic_id) SELECT ?,id FROM topic WHERE slug='array'",second);
        for (int rating : new int[]{1,2,4}) {
            var id=rating==4?second:first;
            mvc.perform(withSession(one,post("/api/learning/items/"+id+"/attempts")).with(csrf())
                .contentType("application/json").content("{\"completed\":true,\"independenceRating\":"+rating+"}"))
                .andExpect(status().isOk());
        }
        String path="/api/learning/insights";
        String details=path+"/completed?track=DSA&topic=array";
        mvc.perform(withSession(one,get(path+"?track=DSA&topic=array")))
            .andExpect(jsonPath("$.summary.averageRating").value(3.0))
            .andExpect(jsonPath("$.summary.ratedSampleSize").value(2));
        mvc.perform(withSession(one,get(details))).andExpect(jsonPath("$.length()").value(2))
            .andExpect(jsonPath("$[0].title").value("Three Sum")).andExpect(jsonPath("$[0].rating").value(4))
            .andExpect(jsonPath("$[1].title").value("Two Sum")).andExpect(jsonPath("$[1].rating").value(2));
        mvc.perform(withSession(two,get(details))).andExpect(jsonPath("$").isEmpty());
        mvc.perform(withSession(one,get(details+"&page=1"))).andExpect(jsonPath("$").isEmpty());
        mvc.perform(withSession(one,get(path+"/completed?track=DSA&topic=hash-table")))
            .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void dsaAttemptsRemainPrivateToTheirOwner() throws Exception {
        MvcResult one=login("one@example.test","first-password-123");
        MvcResult two=login("two@example.test","second-password-456");
        var itemId=jdbc.queryForObject("SELECT id FROM content_item WHERE canonical_title='Two Sum'",java.util.UUID.class);
        mvc.perform(withSession(one, post("/api/learning/items/"+itemId+"/attempts"))
            .with(csrf()).contentType("application/json").content("{\"completed\":true,\"independenceRating\":5}"))
            .andExpect(status().isOk());
        mvc.perform(withSession(one, get("/api/catalog/questions?company=amazon")))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("COMPLETED"));
        mvc.perform(withSession(one, get("/api/catalog/questions?company=amazon&status=NOT_STARTED")))
            .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());
        mvc.perform(withSession(two, get("/api/catalog/questions?company=amazon&status=NOT_STARTED")))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("NOT_STARTED"));
    }

    @Test
    void publicSignupRequiresOwnerAndCannotSelfApprove() throws Exception {
        String signup = "{\"displayName\":\"New Learner\",\"code\":\"125867\",\"email\":\"New@example.test\",\"password\":\"example-password-123\",\"role\":\"ADMIN\"}";
        mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json").content(signup))
            .andExpect(status().isForbidden());
        createAccount("owner@example.test","owner-password-789","ADMIN");
        mvc.perform(post("/api/auth/signup").contentType("application/json").content(signup))
            .andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json").content(signup))
            .andExpect(status().isForbidden());
        jdbc.update("INSERT INTO signup_sender(sender_email) VALUES ('learn@example.test')");
        codes.remember("new@example.test","125867");
        mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json").content(signup.replace("125867","111111")))
            .andExpect(status().isUnprocessableEntity());
        var learner=mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json").content(signup))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("USER")).andReturn();
        mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json").content(signup))
            .andExpect(status().isUnprocessableEntity());
        var id=jdbc.queryForObject("SELECT id FROM user_account WHERE email='new@example.test'",java.util.UUID.class);
        String admin="/api/admin/lectures/"+id;
        String stream="/api/media/videos/"+id+"/stream";
        mvc.perform(get("/api/public/videos")).andExpect(status().isUnauthorized());
        mvc.perform(get(stream)).andExpect(status().isUnauthorized());
        mvc.perform(withSession(learner,get("/api/public/videos/"+id+"/stream"))).andExpect(status().isForbidden());
        mvc.perform(withSession(learner,get("/api/media/videos"))).andExpect(status().isForbidden());
        for(int i=0;i<2;i++) mvc.perform(withSession(learner,post("/api/lectures/access")).with(csrf()))
            .andExpect(jsonPath("$.status").value("PENDING"));
        mvc.perform(withSession(learner,post(admin+"/APPROVED")).with(csrf())).andExpect(status().isForbidden());
        mvc.perform(withSession(learner,get(stream))).andExpect(status().isForbidden());
        var mailer=new dev.preptrack.media.RequestMailer(jdbc,new tools.jackson.databind.ObjectMapper(),
            "test-only","inbox@example.test","https://example.test/videos") {
            int count;
            @Override public void send(String account,String email) {
                org.junit.jupiter.api.Assertions.assertEquals("new@example.test",email);
                count++;
            }
        };
        mailer.deliver();
        mailer.deliver();
        org.junit.jupiter.api.Assertions.assertEquals(1,mailer.count);
        var owner=login("owner@example.test","owner-password-789");
        mvc.perform(withSession(owner,get("/api/admin/lectures"))).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(withSession(owner,post(admin+"/APPROVED")).with(csrf())).andExpect(status().isOk());
        mvc.perform(withSession(learner,get("/api/media/videos"))).andExpect(status().isOk());
        mvc.perform(withSession(learner,get(stream))).andExpect(status().isNotFound());
        mvc.perform(withSession(owner,post(admin+"/REVOKED")).with(csrf())).andExpect(status().isOk());
        mvc.perform(withSession(learner,get(stream))).andExpect(status().isForbidden());
        mvc.perform(withSession(learner,post("/api/lectures/access")).with(csrf()))
            .andExpect(jsonPath("$.status").value("REVOKED"));
    }

    private MvcResult login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType("application/json")
            .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
            .andExpect(status().isOk()).andReturn();
    }

    private MockHttpServletRequestBuilder withSession(MvcResult login, MockHttpServletRequestBuilder request) {
        return request.cookie(login.getResponse().getCookies());
    }

    private void createAccount(String email, String password, String role) {
        jdbc.update("INSERT INTO user_account(email,password_hash,role) VALUES (?,?,?)", email, encoder.encode(password), role);
        jdbc.update("INSERT INTO user_preference(user_id) SELECT id FROM user_account WHERE email=?", email);
    }

    private record UUIDs(java.util.UUID contentId){}
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean SignupMail signupMail;

    @Test
    void privateMailTestGatesRegistrationAndDoesNotExposeCredential() throws Exception {
        var api="/api/admin/signup-mail";
        var key="test-credential-never-delivered";
        var setup="{\"sender\":\"sender@example.test\",\"key\":\""+key+"\"}";
        var learner=login("one@example.test","first-password-123");
        mvc.perform(withSession(learner,get(api))).andExpect(status().isForbidden());
        mvc.perform(withSession(learner,post(api+"/test")).with(csrf()).contentType("application/json").content(setup))
            .andExpect(status().isForbidden());
        createAccount("admin@example.test","admin-password-123","ADMIN");
        var admin=login("admin@example.test","admin-password-123");
        var otp=new java.util.concurrent.atomic.AtomicReference<String>();
        org.mockito.Mockito.doAnswer(invocation->{
            java.util.Map<?,?> body=invocation.getArgument(3);
            org.junit.jupiter.api.Assertions.assertEquals("https://api.brevo.com/v3/smtp/email",invocation.getArgument(0,String.class));
            org.junit.jupiter.api.Assertions.assertEquals(key,invocation.getArgument(2,String.class));
            var matcher=java.util.regex.Pattern.compile("[0-9]{6}").matcher(body.get("textContent").toString());
            org.junit.jupiter.api.Assertions.assertTrue(matcher.find());
            otp.set(matcher.group());
            return null;
        }).when(signupMail).send(org.mockito.Mockito.anyString(),org.mockito.Mockito.anyString(),org.mockito.Mockito.anyString(),org.mockito.Mockito.anyMap());
        mvc.perform(withSession(admin,post(api+"/test")).with(csrf()).contentType("application/json").content(setup))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/signup")).andExpect(jsonPath("$.acceptingRegistrations").value(false));
        mvc.perform(withSession(admin,post(api+"/confirm")).with(csrf()).contentType("application/json").content("{\"code\":\"bad\"}"))
            .andExpect(status().isUnprocessableEntity());
        var confirmation="{\"code\":\""+otp.get()+"\"}";
        mvc.perform(withSession(admin,post(api+"/confirm")).with(csrf()).contentType("application/json").content(confirmation))
            .andExpect(status().isNoContent());
        mvc.perform(withSession(admin,post(api+"/confirm")).with(csrf()).contentType("application/json").content(confirmation))
            .andExpect(status().isUnprocessableEntity());
        org.junit.jupiter.api.Assertions.assertNotEquals(key,jdbc.queryForObject("SELECT brevo_credential FROM signup_sender",String.class));
        mvc.perform(get("/api/auth/signup")).andExpect(jsonPath("$.acceptingRegistrations").value(true));
        mvc.perform(post("/api/auth/signup/code").with(csrf()).contentType("application/json").content("{\"email\":\"test-learner@example.test\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/signup").with(csrf()).contentType("application/json")
            .content("{\"email\":\"test-learner@example.test\",\"password\":\"test-strong-pass\",\"displayName\":\"Test\",\"code\":\""+otp.get()+"\"}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("USER"));
        mvc.perform(withSession(admin,post(api+"/pause")).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/signup")).andExpect(jsonPath("$.acceptingRegistrations").value(false));
    }
}
