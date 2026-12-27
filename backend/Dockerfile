# Match gradle/wrapper/gradle-wrapper.properties without downloading Gradle on each edit.
FROM gradle:9.6.1-jdk21@sha256:a91a96d5f8530b4a6766f6502f563510bb5df157dc864ef50659c4214611a3d9 AS build
WORKDIR /workspace
COPY settings.gradle build.gradle ./
COPY gradle ./gradle
COPY src ./src
RUN --mount=type=cache,id=preptrack-gradle,target=/var/cache/preptrack-gradle,sharing=locked \
    grep -Fq "gradle-9.6.1-bin.zip" gradle/wrapper/gradle-wrapper.properties && \
    gradle --gradle-user-home /var/cache/preptrack-gradle --no-daemon --max-workers=2 bootJar

FROM eclipse-temurin:21-jre-alpine
RUN apk add --no-cache curl && addgroup -S preptrack && adduser -S -G preptrack preptrack
WORKDIR /app
COPY --from=build --chown=preptrack:preptrack /workspace/build/libs/*-0.1.0.jar /app/preptrack.jar
USER preptrack
ENV JAVA_TOOL_OPTIONS="-XX:InitialRAMPercentage=20 -XX:MaxRAMPercentage=60 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=4s --start-period=30s --retries=3 CMD curl --fail --silent http://127.0.0.1:8080/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "-jar", "/app/preptrack.jar"]
