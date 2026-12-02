-- Creates the databases used by the automated tests.
-- crowdchain_test: Pest (phpunit.xml). crowdchain_e2e: Playwright (.env.e2e, Q94).
-- These scripts run only when the Docker volume is first created; on an
-- existing volume create crowdchain_e2e by hand (see README).
CREATE DATABASE crowdchain_test;
CREATE DATABASE crowdchain_e2e;
