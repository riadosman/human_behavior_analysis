# Human Behavior and Wellbeing Analysis System

## 1. Project Overview

This project is a web-based data analytics system that examines the relationship between digital behavior, device usage, sleep, daily activities, and wellbeing.

The application consists of:

- A frontend built with HTML, CSS, and JavaScript
- A backend built with Node.js and Express
- A Microsoft SQL Server database
- A Python helper script for importing CSV data
- Chart.js visualizations for dashboard analysis

The system includes a project introduction page, analytics dashboard, SQL analysis panel, CRUD data management, business-rule testing, and database structure information.

The database contains relational tables such as `Kullanicilar`, `Gunluk_Oturumlar`, `Cihaz_Kullanim_Detaylari`, `Oturum_Aktiviteleri`, and `Uyku_Ve_Wellbeing`.

The project was reviewed against the course requirements in `Requirments.docx`. The requirements emphasize a real-world problem, at least 10 related tables, database integrity, automated data loading, meaningful SQL analysis, a dynamic web application, at least 5 KPIs, at least 5 visualizations, 10 business rules, 10 test scenarios, and complete delivery documentation.

## 2. Requirement Compliance Summary

### 2.1 Requirements currently addressed

- The selected problem is relevant: analyzing digital behavior, sleep, device usage, activities, and wellbeing.
- The project is web-based and uses SQL Server, Node.js, Express, HTML, CSS, JavaScript, Python, Pandas, PyODBC, and Chart.js.
- The schema contains 10 related tables, satisfying the minimum table count in the requirements.
- Primary-key and foreign-key relationships are documented in `sql_schema.txt`.
- The application includes dashboard KPIs, dynamic filters, charts, SQL analysis, CRUD screens, business-rule screens, and user feedback messages.
- The dashboard provides at least 5 KPI cards and at least 5 visualizations.
- The CSV contains 150,000 data rows, which is above the minimum requirement of 1,000 realistic records.
- The import script performs cleaning and converts the CSV into normalized relational records.
- The SQL analysis panel uses predefined queries rather than uncontrolled SQL input, which follows the requirement that uncontrolled SQL commands must not be executed.

### 2.2 Requirements that need evidence or improvement

- The project does not currently include a complete README file.
- There is no visible `TumKodlar.sql` file containing database creation, constraints, inserts, updates, deletes, views, and documented analysis queries.
- There is no visible ER diagram file such as `ER_Diagram.pdf`.
- There is no visible database backup file such as `.bak`.
- The report does not yet identify group members, task distribution, repository URL, data-source URL, or bibliography.
- The exact counts for INSERT, UPDATE, DELETE, JOIN, subquery, CASE, VIEW, GROUP BY, HAVING, and other required SQL techniques are not documented in one place.
- The application lists business rules and provides test actions, but a formal table of 10 test scenarios with purpose, steps, expected result, actual result, and pass/fail status is not included.
- The requirements ask for at least 10 advanced SQL analysis problems. The project contains many analysis queries, but their mapping to the required problem categories should be documented.
- The schema documentation should explicitly show NOT NULL, UNIQUE, CHECK, and DEFAULT constraints and explain how the design satisfies 3NF.
- Source and update dates for imported data are not clearly documented in the application or report.

## 3. Existing Problems

### 2.1 Hardcoded database connection

The SQL Server connection settings are directly written in `backend/server.js`. The database name, server path, ODBC driver, and authentication method are fixed.

This makes the application difficult to move to another computer or deployment environment.

**Recommended solution:** Move database settings to environment variables and use separate development, test, and production configurations.

### 2.2 Weak database connection failure handling

The connection error is logged, but the server can continue running without a valid database pool. Later requests may fail with unclear errors.

**Recommended solution:** Stop startup when the initial database connection is required but unavailable, return HTTP 503 for temporary database failures, and add a database health-check endpoint.

### 2.3 Open CORS configuration

The backend uses an unrestricted CORS configuration. Any origin can potentially send requests to the API.

**Recommended solution:** Allow only the approved frontend origins and use different settings for development and production.

### 2.4 No authentication or authorization

The project exposes SQL execution, insert, update, and delete operations without visible login or role control.

This creates a significant risk if the application is accessible outside the local machine.

**Recommended solution:** Add authentication and roles such as administrator, analyst, and read-only user. Protect CRUD and SQL endpoints with authorization middleware.

### 2.5 SQL analysis endpoint requires protection

The SQL endpoint appears to execute predefined queries, which is safer than accepting arbitrary SQL. However, it still needs strict validation and authorization.

**Recommended solution:** Allow only approved query IDs, keep queries read-only, limit execution time and result size, and restrict access to authorized users.

### 2.6 CRUD validation should be stronger

CRUD requests receive table names and record data from the client. Table names and columns must be strictly controlled.

**Recommended solution:** Use a table whitelist, define allowed columns for each table, validate data types and required fields, and use transactions for multi-step operations.

### 2.7 No automated tests

The backend test command currently reports that no tests are specified. There are no visible unit, integration, or end-to-end tests.

**Recommended solution:** Add tests for filter validation, API endpoints, CRUD operations, SQL results, and important frontend behavior. Use a separate test database or controlled test data.

### 2.8 Inconsistent error handling

Some endpoints return raw database error messages to the client.

**Recommended solution:** Log detailed errors on the server but return safe, user-friendly messages to the frontend. Use a consistent error-response format.

### 2.9 Limited in-memory cache

The backend uses a JavaScript `Map` as a cache. The cache disappears after a restart, is not shared between server instances, and may show stale dashboard data after CRUD operations.

**Recommended solution:** Clear related cache entries after data changes, limit cache size, and use Redis or another shared cache for production deployments.

### 2.10 Hardcoded frontend API URLs

The frontend repeatedly uses `http://localhost:3000`.

This prevents easy deployment to another host or port.

**Recommended solution:** Centralize the API URL and load it from environment-specific configuration.

### 2.11 Global JavaScript variable

`API_BASE_URL` is assigned without `const` or `let`, creating a global variable.

**Recommended solution:** Declare it explicitly and organize the frontend code into modules or a namespace.

### 2.12 Limited frontend error feedback

Several frontend functions only write errors to the browser console. Users may see empty charts without an explanation.

**Recommended solution:** Add loading indicators, visible error messages, retry controls, and a database connection status indicator.

### 2.13 Possible XSS risk from dynamic HTML

The frontend uses multiple `innerHTML` assignments. If database values are inserted without escaping, unexpected content could be interpreted as HTML or JavaScript.

**Recommended solution:** Escape database-derived values, prefer `textContent` and DOM APIs, and apply a suitable Content Security Policy.

### 2.14 CSV import reliability problems

The import script inserts records row by row and commits at the end. Re-running it may create duplicate session, activity, device, and wellbeing records. The generated user ID also depends on CSV row order.

**Recommended solution:** Use stable source identifiers, make the import idempotent, validate rows before insertion, use controlled transactions, and report inserted, skipped, and failed rows.

### 2.15 Data quality and semantic consistency

The CSV includes fields that are not all represented in the database. Some source information may therefore be lost during import.

**Recommended solution:** Document the CSV-to-database mapping, explain intentionally excluded fields, and add missing fields or analytical views where needed.

### 2.16 Large and tightly coupled source files

The backend and frontend are concentrated in very large JavaScript files. This makes maintenance, testing, and debugging more difficult.

**Recommended solution:** Separate database configuration, middleware, routes, validation, charts, CRUD logic, and business-rule logic into modules.

### 2.17 Limited documentation

The project does not visibly include a complete README with installation, database setup, import, startup, and troubleshooting instructions.

**Recommended solution:** Add project documentation, required software versions, environment-variable instructions, database setup steps, and troubleshooting guidance.

## 4. Positive Aspects

- The database uses a relational structure and foreign keys.
- Dashboard filter validation is shared across several endpoints.
- Dashboard filters use parameterized values.
- The application contains meaningful KPIs and visualizations.
- CRUD and business-rule features are included.
- The project provides a Python data-import utility.
- Caching can improve repeated dashboard performance.

## 5. Recommended Improvement Plan

### Phase 1: Stability

1. Improve database startup and failure handling.
2. Add visible frontend error messages.
3. Add a README and startup instructions.
4. Add basic API tests.
5. Validate all CRUD inputs.

### Phase 2: Security

1. Restrict CORS.
2. Add authentication and authorization.
3. Protect SQL and CRUD endpoints.
4. Escape dynamic frontend content.
5. Avoid exposing raw database errors.

### Phase 3: Data quality

1. Document CSV-to-database mappings.
2. Make imports repeatable and safe.
3. Add validation and rejected-row reporting.
4. Define consistent formulas for wellbeing and digital-dependency metrics.

### Phase 4: Maintainability

1. Split large source files into modules.
2. Centralize configuration.
3. Add logging and health checks.
4. Improve or replace the in-memory cache.
5. Add integration and end-to-end tests.

## 6. Delivery Checklist Based on the Requirements

Before submission, the following items should be completed:

1. Add a `README.md` containing the project name, group members, technologies, data source, installation steps, database setup, import instructions, screenshots, and repository link.
2. Prepare `TumKodlar.sql` with numbered comments for database creation, tables, keys, constraints, data operations, views, dashboard queries, and advanced analyses.
3. Create and export an ER diagram showing all tables, primary keys, foreign keys, and relationship cardinalities.
4. Add a SQL Server `.bak` backup or another valid database backup format.
5. Document at least 10 business rules and 10 formal test scenarios.
6. Create a SQL requirement matrix showing how each required technique is satisfied and which query demonstrates it.
7. Document the CSV source, license or permission status, cleaning steps, duplicate handling, missing-value handling, and import date.
8. Add screenshots of the dashboard, CRUD panel, SQL panel, business-rule tests, and schema documentation to the final report.
9. Add group-member responsibilities, GitHub repository information, and references.
10. Remove environment-specific settings, passwords, API keys, and personal data before publishing the repository.

## 7. Conclusion

The project is a functional academic analytics system with a clear purpose and a solid relational database foundation. Its main weaknesses are deployment flexibility, security, testing, error handling, import reliability, and maintainability.

The highest-priority improvements are protecting SQL and CRUD endpoints, removing hardcoded configuration, improving database failure handling, adding automated tests, making data import repeatable, and separating the large source files into maintainable modules.

These improvements would make the application more reliable, secure, portable, and suitable for use beyond a single local development computer.
